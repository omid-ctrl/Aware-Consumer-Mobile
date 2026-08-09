import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';

const repositoryRoot = resolve(__dirname, '../..');
const runner = resolve(repositoryRoot, 'tests/support/run-asset-validation.mjs');
const temporaryRoots: string[] = [];

async function fixtureRoot(): Promise<string> {
  const root = await mkdtemp(resolve(tmpdir(), 'aware-assets-'));
  temporaryRoots.push(root);
  await mkdir(resolve(root, 'docs/provenance'), { recursive: true });
  await cp(resolve(repositoryRoot, 'assets'), resolve(root, 'assets'), { recursive: true });
  await cp(
    resolve(repositoryRoot, 'docs/provenance/scaffold-assets.json'),
    resolve(root, 'docs/provenance/scaffold-assets.json')
  );
  return root;
}

function validate(root: string) {
  const result = spawnSync(process.execPath, [runner, root], { encoding: 'utf8' });
  return {
    exitCode: result.status,
    report: JSON.parse(result.stdout) as {
      ok: boolean;
      status: string;
      assetSetReadyForRelease: boolean;
      findings: { code: string }[];
    },
  };
}

afterEach(async () => {
  await Promise.all(temporaryRoots.splice(0).map((root) => rm(root, { recursive: true })));
});

test('X-017-S-001_scaffold_asset_manifest_is_exact_but_not_release_approval', () => {
  const { exitCode, report } = validate(repositoryRoot);
  expect(exitCode).toBe(0);
  expect(report).toEqual(
    expect.objectContaining({
      ok: true,
      status: 'BLOCKED',
      assetSetReadyForRelease: false,
      findings: [],
    })
  );
});

test('X-017-S-002_unmanifested_asset_is_rejected', async () => {
  const root = await fixtureRoot();
  await writeFile(resolve(root, 'assets/rogue.png'), Buffer.from('not-an-image'));
  expect(validate(root).report.findings).toContainEqual(
    expect.objectContaining({ code: 'assets.unmanifested_file' })
  );
});

test('X-017-S-003_hash_or_byte_drift_is_rejected', async () => {
  const root = await fixtureRoot();
  const iconPath = resolve(root, 'assets/images/favicon.png');
  await writeFile(iconPath, Buffer.concat([await readFile(iconPath), Buffer.from([0])]));
  expect(validate(root).report.findings).toContainEqual(
    expect.objectContaining({ code: 'assets.descriptor_drift' })
  );
});

test('X-017-S-004_active_svg_content_is_rejected_even_when_manifested', async () => {
  const root = await fixtureRoot();
  const svgPath = resolve(root, 'assets/expo.icon/Assets/expo-symbol 2.svg');
  const manifestPath = resolve(root, 'docs/provenance/scaffold-assets.json');
  const bytes = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script /></svg>');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const entry = manifest.assets.find((asset: { path: string }) => asset.path.endsWith('.svg'));
  entry.bytes = bytes.length;
  entry.sha256 = createHash('sha256').update(bytes).digest('hex');
  await writeFile(svgPath, bytes);
  await writeFile(manifestPath, JSON.stringify(manifest));
  expect(validate(root).report.findings).toContainEqual(
    expect.objectContaining({ code: 'assets.svg_active_content_forbidden' })
  );
});

test('X-017-S-005_icns_jxl_and_heif_family_assets_are_rejected_before_metro', async () => {
  const root = await fixtureRoot();
  await writeFile(resolve(root, 'assets/untrusted.jxl'), Buffer.from('untrusted'));
  expect(validate(root).report.findings).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ code: 'assets.vulnerable_format_forbidden' }),
      expect.objectContaining({ code: 'assets.unmanifested_file' }),
    ])
  );
});

test('X-017-S-006_asset_symlinks_are_rejected_without_following_them', async () => {
  const root = await fixtureRoot();
  const outside = resolve(root, 'outside.png');
  await writeFile(outside, Buffer.from('outside'));
  await symlink(outside, resolve(root, 'assets/symlink.png'));
  expect(validate(root).report.findings).toContainEqual(
    expect.objectContaining({ code: 'assets.symlink_forbidden' })
  );
});
