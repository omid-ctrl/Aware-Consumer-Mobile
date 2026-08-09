import { createHash } from 'node:crypto';
import { lstat, readFile, readdir, realpath } from 'node:fs/promises';
import { extname, posix, relative, resolve, sep } from 'node:path';

const allowedMediaTypes = new Map([
  ['.json', 'application/json'],
  ['.png', 'image/png'],
  ['.svg', 'image/svg+xml'],
]);
const explicitlyRejectedExtensions = new Set(['.heic', '.heif', '.icns', '.jxl']);
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function normalizedAssetPath(value) {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    value.includes('\\') ||
    value.includes('\0') ||
    value.startsWith('/') ||
    /^[A-Za-z]:/.test(value) ||
    posix.normalize(value) !== value ||
    value.split('/').some((segment) => segment === '' || segment === '.' || segment === '..') ||
    !value.startsWith('assets/')
  ) {
    return null;
  }
  return value;
}

async function readRegularContainedFile(repositoryRoot, relativePath) {
  const repositoryRealPath = await realpath(repositoryRoot);
  const segments = relativePath.split('/');
  let current = repositoryRealPath;
  for (const segment of segments) {
    current = resolve(current, segment);
    const stats = await lstat(current);
    if (stats.isSymbolicLink()) throw new Error('symlink');
  }
  const finalStats = await lstat(current);
  if (!finalStats.isFile()) throw new Error('not_regular_file');
  const finalRealPath = await realpath(current);
  if (!finalRealPath.startsWith(`${repositoryRealPath}${sep}`)) throw new Error('outside_root');
  return { bytes: await readFile(current), stats: finalStats };
}

async function inventory(directory, repositoryRoot, findings) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const absolutePath = resolve(directory, entry.name);
    const relativePath = relative(repositoryRoot, absolutePath).split(sep).join('/');
    const stats = await lstat(absolutePath);
    if (stats.isSymbolicLink()) {
      findings.push({ code: 'assets.symlink_forbidden', path: relativePath });
      continue;
    }
    if (entry.isDirectory())
      files.push(...(await inventory(absolutePath, repositoryRoot, findings)));
    else if (entry.isFile()) files.push(relativePath);
    else findings.push({ code: 'assets.non_regular_entry', path: relativePath });
  }
  return files;
}

function decodeUtf8(bytes) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  if (text.codePointAt(0) === 0xfeff) throw new Error('bom');
  return text;
}

function validatePng(entry, bytes, findings) {
  if (bytes.length < 24 || !bytes.subarray(0, 8).equals(pngSignature)) {
    findings.push({ code: 'assets.png_signature_invalid', path: entry.path });
    return;
  }
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  if (entry.width !== width || entry.height !== height) {
    findings.push({
      code: 'assets.png_dimensions_drift',
      path: entry.path,
      expected: [entry.width, entry.height],
      actual: [width, height],
    });
  }
}

function validateSvg(entry, bytes, findings) {
  let content;
  try {
    content = decodeUtf8(bytes);
  } catch {
    findings.push({ code: 'assets.svg_utf8_invalid', path: entry.path });
    return;
  }
  if (!/^\s*<svg\b/i.test(content)) {
    findings.push({ code: 'assets.svg_root_invalid', path: entry.path });
  }
  if (/<(?:script|foreignObject|iframe|object|embed|audio|video)\b|<!DOCTYPE/i.test(content)) {
    findings.push({ code: 'assets.svg_active_content_forbidden', path: entry.path });
  }
  if (/\b(?:href|xlink:href)\s*=\s*["'](?!#|data:image\/)/i.test(content)) {
    findings.push({ code: 'assets.svg_external_reference_forbidden', path: entry.path });
  }
}

function validateJson(entry, bytes, findings) {
  let value;
  try {
    value = JSON.parse(decodeUtf8(bytes));
  } catch {
    findings.push({ code: 'assets.json_invalid', path: entry.path });
    return;
  }
  if (entry.path === 'assets/expo.icon/icon.json') {
    const imageNames = value?.groups?.flatMap((group) =>
      (group.layers ?? []).map((layer) => layer['image-name'])
    );
    if (
      !Array.isArray(imageNames) ||
      imageNames.length !== 2 ||
      imageNames.some(
        (name) =>
          typeof name !== 'string' ||
          name.includes('/') ||
          name.includes('\\') ||
          name === '.' ||
          name === '..'
      )
    ) {
      findings.push({ code: 'assets.icon_manifest_reference_invalid', path: entry.path });
    }
  }
}

export async function validateScaffoldAssets({ repositoryRoot, manifestPath }) {
  const findings = [];
  let manifest;
  try {
    manifest = JSON.parse(decodeUtf8(await readFile(manifestPath)));
  } catch {
    return {
      ok: false,
      status: 'INVALID',
      scaffoldAssetsValid: false,
      assetSetReadyForRelease: false,
      findings: [{ code: 'assets.manifest_invalid', path: manifestPath }],
    };
  }

  if (
    manifest.schemaVersion !== 1 ||
    manifest.status !== 'TEMPORARY_SCAFFOLD_PLACEHOLDERS' ||
    manifest.approvedForRelease !== false ||
    !Number.isSafeInteger(manifest.maximumAssetBytes) ||
    manifest.maximumAssetBytes <= 0 ||
    !Array.isArray(manifest.assets)
  ) {
    findings.push({ code: 'assets.manifest_contract_invalid' });
  }

  const assetsRoot = resolve(repositoryRoot, 'assets');
  let diskFiles = [];
  try {
    diskFiles = await inventory(assetsRoot, repositoryRoot, findings);
  } catch (error) {
    findings.push({ code: 'assets.inventory_failed', detail: error.message });
  }

  const manifestPaths = new Set();
  for (const entry of manifest.assets ?? []) {
    const path = normalizedAssetPath(entry.path);
    if (!path || manifestPaths.has(path)) {
      findings.push({ code: 'assets.path_invalid_or_duplicate', path: entry.path ?? null });
      continue;
    }
    manifestPaths.add(path);
    const extension = extname(path).toLowerCase();
    if (explicitlyRejectedExtensions.has(extension) || !allowedMediaTypes.has(extension)) {
      findings.push({ code: 'assets.extension_forbidden', path });
      continue;
    }
    if (allowedMediaTypes.get(extension) !== entry.mediaType) {
      findings.push({ code: 'assets.media_type_mismatch', path });
    }

    let file;
    try {
      file = await readRegularContainedFile(repositoryRoot, path);
    } catch (error) {
      findings.push({ code: 'assets.file_unreadable_or_unsafe', path, detail: error.message });
      continue;
    }
    const bytes = file.bytes;
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    if (
      bytes.length === 0 ||
      bytes.length !== entry.bytes ||
      bytes.length > manifest.maximumAssetBytes ||
      sha256 !== entry.sha256
    ) {
      findings.push({
        code: 'assets.descriptor_drift',
        path,
        expected: { bytes: entry.bytes, sha256: entry.sha256 },
        actual: { bytes: bytes.length, sha256 },
      });
    }

    if (extension === '.png') validatePng(entry, bytes, findings);
    else if (extension === '.svg') validateSvg(entry, bytes, findings);
    else if (extension === '.json') validateJson(entry, bytes, findings);
  }

  for (const path of diskFiles) {
    const extension = extname(path).toLowerCase();
    if (explicitlyRejectedExtensions.has(extension)) {
      findings.push({ code: 'assets.vulnerable_format_forbidden', path });
    }
    if (!manifestPaths.has(path)) findings.push({ code: 'assets.unmanifested_file', path });
  }
  for (const path of manifestPaths) {
    if (!diskFiles.includes(path)) findings.push({ code: 'assets.manifest_file_missing', path });
  }

  return {
    ok: findings.length === 0,
    status: findings.length === 0 ? 'BLOCKED' : 'INVALID',
    scaffoldAssetsValid: findings.length === 0,
    assetSetReadyForRelease: false,
    assetCount: manifestPaths.size,
    findings,
  };
}
