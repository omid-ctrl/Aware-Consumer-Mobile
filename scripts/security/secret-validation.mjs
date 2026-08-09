import { lstat, readFile, readdir } from 'node:fs/promises';
import { basename, extname, relative, resolve, sep } from 'node:path';

const excludedDirectories = new Set([
  '.git',
  '.expo',
  'artifacts',
  'coverage',
  'dist',
  'node_modules',
  'test-results',
]);
const scannedExtensions = new Set([
  '.cjs',
  '.env',
  '.gradle',
  '.js',
  '.json',
  '.jsx',
  '.md',
  '.mjs',
  '.properties',
  '.toml',
  '.ts',
  '.tsx',
  '.txt',
  '.xml',
  '.yaml',
  '.yml',
]);
const scannedBasenames = new Set(['.env.example', '.npmrc', '.nvmrc']);
const maximumScannedBytes = 2 * 1024 * 1024;
const secretPatterns = [
  ['private_key_pem', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ['aws_access_key', /\bAKIA[0-9A-Z]{16}\b/],
  ['github_token', /\bgh[pousr]_[A-Za-z0-9]{36,}\b/],
  ['slack_token', /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/],
  ['stripe_live_key', /\bsk_live_[A-Za-z0-9]{20,}\b/],
  [
    'sensitive_assignment',
    /\b(?:SERVICE_?ROLE|WORKER|ADMIN|PRIVATE_?KEY|CLIENT_?SECRET|PASSWORD|SESSION|COOKIE|BEARER|PROVIDER_?TOKEN)[A-Z0-9_]*\s*[:=]\s*["']?(?!\s*(?:$|UNSET\b|NOT_AUTHORIZED\b|REDACTED\b|<))[^\s,"'`}]{12,}/im,
  ],
];

async function inventory(directory, repositoryRoot, findings) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.isDirectory() && excludedDirectories.has(entry.name)) continue;
    const path = resolve(directory, entry.name);
    const displayPath = relative(repositoryRoot, path).split(sep).join('/');
    const stats = await lstat(path);
    if (stats.isSymbolicLink()) {
      findings.push({ code: 'secrets.symlink_forbidden', path: displayPath });
      continue;
    }
    if (entry.isDirectory()) files.push(...(await inventory(path, repositoryRoot, findings)));
    else if (
      entry.isFile() &&
      stats.size <= maximumScannedBytes &&
      (scannedExtensions.has(extname(entry.name).toLowerCase()) || scannedBasenames.has(entry.name))
    ) {
      files.push(path);
    }
  }
  return files;
}

export async function validateRepositorySecrets({ repositoryRoot }) {
  const findings = [];
  const files = await inventory(repositoryRoot, repositoryRoot, findings);
  for (const path of files) {
    const content = await readFile(path, 'utf8');
    const displayPath = relative(repositoryRoot, path).split(sep).join('/');
    for (const [kind, pattern] of secretPatterns) {
      if (pattern.test(content))
        findings.push({ code: 'secrets.possible_secret', kind, path: displayPath });
    }
    if (
      basename(path).startsWith('.env.') &&
      basename(path) !== '.env.example' &&
      !displayPath.startsWith(`tests/`)
    ) {
      findings.push({ code: 'secrets.environment_file_in_scan_scope', path: displayPath });
    }
  }
  return findings;
}
