import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';

const repositoryRoot = resolve(__dirname, '../..');
const runner = resolve(repositoryRoot, 'tests/support/run-client-boundary-validation.mjs');
const temporaryRoots: string[] = [];

async function fixtureRoot(): Promise<string> {
  const root = await mkdtemp(resolve(tmpdir(), 'aware-client-boundary-'));
  temporaryRoots.push(root);
  await mkdir(resolve(root, 'src/features'), { recursive: true });
  await writeFile(resolve(root, 'package.json'), '{"dependencies":{},"devDependencies":{}}');
  await writeFile(resolve(root, 'src/features/safe.ts'), 'export const safe = true;\n');
  return root;
}

function validate(root: string) {
  const result = spawnSync(process.execPath, [runner, root], { encoding: 'utf8' });
  return JSON.parse(result.stdout) as {
    ok: boolean;
    findings: { code: string; name?: string }[];
  };
}

afterEach(async () => {
  await Promise.all(temporaryRoots.splice(0).map((root) => rm(root, { recursive: true })));
});

test('X-021-S-005_current_client_boundary_is_clean', () => {
  expect(validate(repositoryRoot)).toEqual({ ok: true, findings: [] });
});

test('X-021-S-006_raw_fetch_outside_the_transport_layer_is_rejected', async () => {
  const root = await fixtureRoot();
  await writeFile(resolve(root, 'src/features/unsafe.ts'), "fetch('https://example.test');\n");
  expect(validate(root).findings).toContainEqual(
    expect.objectContaining({ code: 'security.raw_fetch_outside_transport' })
  );
});

test('X-021-S-007_raw_supabase_import_outside_the_transport_layer_is_rejected', async () => {
  const root = await fixtureRoot();
  await writeFile(
    resolve(root, 'src/features/unsafe.ts'),
    "import { createClient } from '@supabase/supabase-js';\nvoid createClient;\n"
  );
  expect(validate(root).findings).toContainEqual(
    expect.objectContaining({ code: 'security.raw_supabase_import_outside_transport' })
  );
});

test('X-021-S-008_async_storage_session_fallback_is_rejected', async () => {
  const root = await fixtureRoot();
  await writeFile(
    resolve(root, 'src/features/unsafe.ts'),
    "import storage from '@react-native-async-storage/async-storage';\nvoid storage;\n"
  );
  expect(validate(root).findings).toContainEqual(
    expect.objectContaining({ code: 'security.insecure_session_storage_dependency' })
  );
});

test('X-021-S-009_unapproved_public_environment_names_are_rejected_in_source', async () => {
  const root = await fixtureRoot();
  await writeFile(
    resolve(root, 'src/features/unsafe.ts'),
    'export const key = process.env.EXPO_PUBLIC_ADMIN_KEY;\n'
  );
  expect(validate(root).findings).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ code: 'security.forbidden_client_capability' }),
      expect.objectContaining({ code: 'security.public_environment_name_forbidden' }),
    ])
  );
});

test('X-021-S-010_forbidden_client_dependencies_are_rejected', async () => {
  const root = await fixtureRoot();
  await writeFile(
    resolve(root, 'package.json'),
    JSON.stringify({ dependencies: { 'posthog-react-native-session-replay': '1.0.0' } })
  );
  expect(validate(root).findings).toContainEqual(
    expect.objectContaining({
      code: 'security.forbidden_client_dependency',
      name: 'posthog-react-native-session-replay',
    })
  );
});

test('X-021-S-011_source_symlinks_are_rejected_without_following_them', async () => {
  const root = await fixtureRoot();
  const outside = resolve(root, 'outside.ts');
  await writeFile(outside, "fetch('https://example.test');\n");
  await symlink(outside, resolve(root, 'src/features/link.ts'));
  expect(validate(root).findings).toContainEqual(
    expect.objectContaining({ code: 'security.source_inventory_invalid' })
  );
});
