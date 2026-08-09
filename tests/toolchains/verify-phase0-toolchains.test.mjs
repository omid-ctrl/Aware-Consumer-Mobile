import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';

import {
  evaluatePhase0Toolchains,
  Phase0ToolchainError,
  verifyPhase0Toolchains
} from '../../scripts/toolchains/verify-phase0-toolchains.mjs';

const definitionPath = new URL('../../docs/toolchains/phase0-toolchains.json', import.meta.url);
const schemaPath = new URL(
  '../../docs/schemas/phase0-toolchains.schema.json',
  import.meta.url
);

async function fixture() {
  const [definition, schema] = await Promise.all([
    readFile(definitionPath, 'utf8').then(JSON.parse),
    readFile(schemaPath, 'utf8').then(JSON.parse)
  ]);
  return { definition, schema };
}

async function expectFinding(run, expectedCode, expectedPath) {
  let caught;
  try {
    await run();
  } catch (error) {
    caught = error;
  }
  assert.ok(caught instanceof Phase0ToolchainError, 'expected Phase0ToolchainError');
  assert.ok(
    caught.findings.some(
      (finding) =>
        finding.code === expectedCode &&
        (expectedPath === undefined || finding.path === expectedPath)
    ),
    `missing ${expectedCode}${expectedPath ? ` at ${expectedPath}` : ''}: ${JSON.stringify(caught.findings)}`
  );
}

test('X-025-U-001_full_toolchain_baseline_verifies_exact_local_preparation_but_stays_blocked', {
  skip: process.env.AWARE_CI_PORTABLE === '1'
}, async () => {
  const result = await verifyPhase0Toolchains();
  assert.equal(result.ok, true);
  assert.equal(result.definitionValid, true);
  assert.equal(result.artifactValid, true);
  assert.equal(result.localArtifactsVerified, true);
  assert.deepEqual(result.independentlyReady, {
    node: true,
    npm: true,
    jdk: true,
    maestro: true
  });
  assert.equal(result.androidSdkReady, false);
  assert.equal(result.operatorBlocked, true);
  assert.equal(result.blockerKind, 'ANDROID_SDK_LICENSE_ACCEPTANCE_REQUIRED');
  assert.equal(result.status, 'BLOCKED');
  assert.equal(result.fullVerificationStatus, 'BLOCKED');
  assert.equal(result.phase0ToolchainBaselineReady, false);
  assert.equal(result.androidComponentCount, 6);
});

test('X-025-U-002_portable_toolchain_mode_never_inspects_or_claims_local_readiness', async () => {
  const { definition, schema } = await fixture();
  const result = await evaluatePhase0Toolchains({
    definition,
    schema,
    repositoryRootPath: '/path-that-must-not-be-read-in-portable-mode',
    mode: 'portable'
  });
  assert.equal(result.ok, true);
  assert.equal(result.definitionValid, true);
  assert.equal(result.artifactValid, null);
  assert.equal(result.localArtifactsVerified, false);
  assert.deepEqual(result.independentlyReady, {
    node: false,
    npm: false,
    jdk: false,
    maestro: false
  });
  assert.equal(result.localArtifactVerificationPerformed, false);
  assert.equal(result.localArtifactVerificationStatus, 'NOT_RUN_PORTABLE');
  assert.equal(result.fullVerificationStatus, 'BLOCKED');
});

test('X-025-U-003_toolchain_definition_rejects_version_or_checksum_drift', async () => {
  const value = await fixture();
  value.definition.preparedTools[0].archive.sha256 = '0'.repeat(64);
  await expectFinding(
    () => evaluatePhase0Toolchains({ ...value, mode: 'portable' }),
    'toolchain.prepared_tool_drift',
    'preparedTools.node'
  );
});

test('X-025-U-004_toolchain_definition_rejects_executable_probe_drift', async () => {
  const value = await fixture();
  value.definition.preparedTools[1].executable.command[2] = '--help';
  await expectFinding(
    () => evaluatePhase0Toolchains({ ...value, mode: 'portable' }),
    'toolchain.prepared_tool_drift',
    'preparedTools.npm'
  );
});

test('X-025-U-005_toolchain_definition_rejects_false_android_readiness', async () => {
  const value = await fixture();
  value.definition.android.ready = true;
  await expectFinding(
    () => evaluatePhase0Toolchains({ ...value, mode: 'portable' }),
    'toolchain_definition.schema.const',
    '$.android.ready'
  );
});

test('X-025-U-006_toolchain_definition_rejects_any_android_blocker_substitution', async () => {
  const value = await fixture();
  value.definition.android.blockers[0].kind = 'PERMISSION_DENIED';
  await expectFinding(
    () => evaluatePhase0Toolchains({ ...value, mode: 'portable' }),
    'toolchain.android_baseline_drift',
    'android'
  );
});

test('X-025-U-007_toolchain_definition_rejects_non_normalized_artifact_paths', async () => {
  const value = await fixture();
  value.definition.preparedTools[0].archive.path =
    'artifacts/toolchains/downloads/../outside.tar.gz';
  await expectFinding(
    () => evaluatePhase0Toolchains({ ...value, mode: 'portable' }),
    'toolchain.path_not_normalized',
    'preparedTools.node.archive.path'
  );
});

test('X-025-U-008_toolchain_definition_rejects_prepared_tool_inventory_erasure', async () => {
  const value = await fixture();
  value.definition.preparedTools.pop();
  await expectFinding(
    () => evaluatePhase0Toolchains({ ...value, mode: 'portable' }),
    'toolchain.prepared_tool_inventory_drift',
    'preparedTools'
  );
});

test('X-025-U-009_full_toolchain_mode_fails_closed_when_local_artifacts_are_absent', async () => {
  const value = await fixture();
  const workspace = await mkdtemp(join(tmpdir(), 'aware-toolchain-missing-'));
  try {
    await expectFinding(
      () => evaluatePhase0Toolchains({ ...value, repositoryRootPath: workspace }),
      'toolchain.artifact_missing',
      'preparedTools.node.archive.path'
    );
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
});

test('X-025-U-010_full_toolchain_mode_rejects_symlinked_local_archives', async () => {
  const value = await fixture();
  const workspace = await mkdtemp(join(tmpdir(), 'aware-toolchain-symlink-'));
  try {
    const archivePath = join(
      workspace,
      value.definition.preparedTools[0].archive.path
    );
    const targetPath = join(workspace, 'untrusted-archive');
    await mkdir(dirname(archivePath), { recursive: true });
    await writeFile(targetPath, 'not the reviewed archive', 'utf8');
    await symlink(targetPath, archivePath);
    await expectFinding(
      () => evaluatePhase0Toolchains({ ...value, repositoryRootPath: workspace }),
      'toolchain.artifact_symlink',
      'preparedTools.node.archive.path'
    );
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
});

test('X-025-U-011_toolchain_production_wrapper_rejects_path_or_verifier_injection', async () => {
  await expectFinding(
    () =>
      verifyPhase0Toolchains({
        definitionPath: '/tmp/untrusted.json',
        artifactVerifier: () => true
      }),
    'toolchain.production_override_forbidden',
    'options.definitionPath'
  );
});

test('X-025-U-012_toolchain_schema_rejects_unknown_readiness_claim_fields', async () => {
  const value = await fixture();
  value.definition.claimedReady = true;
  await expectFinding(
    () => evaluatePhase0Toolchains({ ...value, mode: 'portable' }),
    'toolchain_definition.schema.additional_property',
    '$.claimedReady'
  );
});

test('X-025-U-013_full_toolchain_tree_rejects_non_regular_ignored_entries', async () => {
  const value = await fixture();
  const workspace = await mkdtemp(join(tmpdir(), 'aware-toolchain-ignored-entry-'));
  try {
    const treePath = join(
      workspace,
      value.definition.preparedTools[0].extractedTree.path
    );
    await mkdir(join(treePath, '.DS_Store'), { recursive: true });
    await expectFinding(
      () => evaluatePhase0Toolchains({ ...value, repositoryRootPath: workspace }),
      'toolchain.extracted_tree_unsafe_entry',
      'preparedTools.node.extractedTree.path'
    );
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
});
