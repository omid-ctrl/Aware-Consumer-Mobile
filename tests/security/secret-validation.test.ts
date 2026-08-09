import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';

const repositoryRoot = resolve(__dirname, '../..');
const runner = resolve(repositoryRoot, 'tests/support/run-secret-validation.mjs');
const temporaryRoots: string[] = [];

async function fixtureRoot(): Promise<string> {
  const root = await mkdtemp(resolve(tmpdir(), 'aware-secret-scan-'));
  temporaryRoots.push(root);
  await mkdir(resolve(root, 'src'), { recursive: true });
  await writeFile(resolve(root, 'src/safe.ts'), "export const label = 'safe';\n");
  return root;
}

function validate(root: string) {
  const result = spawnSync(process.execPath, [runner, root], { encoding: 'utf8' });
  return JSON.parse(result.stdout) as {
    ok: boolean;
    findings: { code: string; kind?: string }[];
  };
}

afterEach(async () => {
  await Promise.all(temporaryRoots.splice(0).map((root) => rm(root, { recursive: true })));
});

test('X-021-S-012_repository_secret_scan_is_clean', () => {
  expect(validate(repositoryRoot)).toEqual({ ok: true, findings: [] });
});

test('X-021-S-013_private_key_material_is_rejected', async () => {
  const root = await fixtureRoot();
  const marker = ['-----BEGIN RSA ', 'PRIVATE KEY-----'].join('');
  await writeFile(resolve(root, 'src/unsafe.txt'), marker);
  expect(validate(root).findings).toContainEqual(
    expect.objectContaining({ code: 'secrets.possible_secret', kind: 'private_key_pem' })
  );
});

test('X-021-S-014_sensitive_long_assignments_are_rejected', async () => {
  const root = await fixtureRoot();
  const name = ['SERVICE', '_ROLE_KEY'].join('');
  await writeFile(resolve(root, 'src/unsafe.env'), `${name}=not-a-real-but-long-secret-value\n`);
  expect(validate(root).findings).toContainEqual(
    expect.objectContaining({ code: 'secrets.possible_secret', kind: 'sensitive_assignment' })
  );
});

test('X-021-S-015_provider_token_shapes_are_rejected', async () => {
  const root = await fixtureRoot();
  const token = ['ghp_', 'a'.repeat(40)].join('');
  await writeFile(resolve(root, 'src/unsafe.txt'), token);
  expect(validate(root).findings).toContainEqual(
    expect.objectContaining({ code: 'secrets.possible_secret', kind: 'github_token' })
  );
});

test('X-021-S-016_text_symlinks_are_rejected_without_following_them', async () => {
  const root = await fixtureRoot();
  const outside = resolve(root, 'outside.txt');
  await writeFile(outside, 'outside');
  await symlink(outside, resolve(root, 'src/link.txt'));
  expect(validate(root).findings).toContainEqual(
    expect.objectContaining({ code: 'secrets.symlink_forbidden' })
  );
});
