import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import {
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rm,
  symlink,
  writeFile
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  EvidenceJsonError,
  parseStrictJson,
  readCanonicalJson,
  serializeCanonicalJson
} from '../../scripts/evidence/canonical-json.mjs';
import {
  validateEvidenceBundleSemantics,
  validateEvidenceIndex,
  validateEvidenceManifest,
  validateRegularFilePath,
  validateTrustPolicy,
  verifyFileDescriptor
} from '../../scripts/evidence/evidence-validation.mjs';
import {
  inspectMobileGit,
  verifyEvidenceReadiness
} from '../../scripts/evidence/verify-evidence-readiness.mjs';
import {
  parseMarkdownLedger,
  validateLedgerSemanticMirror
} from '../../scripts/verify-parity-ledger.mjs';

const execFileAsync = promisify(execFile);
const testDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(testDirectory, '../..');
const sourcePolicyPath = resolve(repositoryRoot, 'docs/evidence/trust-policy.v1.json');
const commitOne = '1'.repeat(40);
const treeTwo = '2'.repeat(40);
const workflowThree = '3'.repeat(40);
const blobFour = '4'.repeat(40);
const digestA = 'a'.repeat(64);
const digestB = 'b'.repeat(64);
const digestC = 'c'.repeat(64);
const digestD = 'd'.repeat(64);

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function clone(value) {
  return structuredClone(value);
}

function hasFinding(findings, code, path) {
  return findings.some(
    (finding) => finding.code === code && (path === undefined || finding.path === path)
  );
}

async function readProposedPolicy() {
  return JSON.parse(await readFile(sourcePolicyPath, 'utf8'));
}

async function activePolicy() {
  const policy = await readProposedPolicy();
  policy.status = 'ACTIVE';
  policy.attestation.signerRepository = 'omid-ctrl/Aware-Consumer-Evidence';
  policy.attestation.signerWorkflow =
    'omid-ctrl/Aware-Consumer-Evidence/.github/workflows/mobile-evidence.yml';
  policy.attestation.signerWorkflowCommit = workflowThree;
  policy.attestation.protectedEnvironment = 'mobile-evidence';
  policy.attestation.allowedEvents = ['push'];
  policy.attestation.allowedRefs = ['refs/heads/main'];
  policy.attestation.requireTransparencyLog = true;
  policy.attestation.verifier.command = 'gh attestation verify';
  policy.attestation.verifier.version = 'fixture-version';
  policy.attestation.verifier.sha256ByPlatform = { 'darwin-arm64': digestA };
  policy.sourceLock.provisioning = 'AUTHORIZED_READ_ONLY';
  policy.readinessBlockers = policy.readinessBlockers.map((blocker) => ({
    ...blocker,
    status: 'CLOSED'
  }));
  return policy;
}

function validIndex(policy) {
  return {
    $schema: 'docs/schemas/evidence-index.v1.schema.json',
    kind: 'aware-consumer-evidence-index',
    version: 1,
    generatedAt: '2026-08-09T12:00:03Z',
    subject: {
      repository: policy.subject.repository,
      commit: commitOne,
      tree: treeTwo,
      ref: 'refs/heads/main',
      worktree: 'CLEAN'
    },
    materials: {
      dependencyLock: { path: 'package-lock.json', sha256: digestA },
      sourceLock: { path: 'source-lock.json', version: 2, sha256: digestB },
      parityLedger: { path: 'docs/parity-ledger.json', version: 1, sha256: digestC },
      evidencePolicy: {
        path: 'docs/evidence/trust-policy.v1.json',
        version: 1,
        sha256: digestD
      }
    },
    producer: {
      provider: 'github-actions',
      runId: '123456',
      runAttempt: 1,
      event: 'push',
      workflow: policy.attestation.signerWorkflow,
      workflowCommit: policy.attestation.signerWorkflowCommit,
      job: 'trusted-finalizer',
      environment: policy.attestation.protectedEnvironment,
      startedAt: '2026-08-09T12:00:00Z',
      completedAt: '2026-08-09T12:00:02Z'
    },
    sourceLockVerification: {
      outcome: 'PASS',
      mode: 'live-read-only-provisioned',
      checkedAt: '2026-08-09T12:00:01Z',
      resultPath: 'common/source-lock-result.json',
      resultSha256: digestA
    },
    manifests: [
      {
        id: 'common-ci',
        scope: 'common',
        path: 'common/ci/manifest.json',
        sha256: digestB,
        bytes: 100
      }
    ],
    approvalRecords: [],
    summary: {
      outcome: 'PASS',
      failed: 0,
      blocked: 0,
      inconclusive: 0,
      hiddenRetries: 0
    }
  };
}

function redaction(reportArtifactId = 'redaction-report') {
  return {
    policySha256: digestD,
    scanner: 'fixture-redactor',
    scannerVersion: '1.0.0',
    outcome: 'PASS',
    reportArtifactId,
    secretFindings: 0,
    piiFindings: 0,
    productionDataFindings: 0
  };
}

function validManifest() {
  return {
    $schema: 'docs/schemas/evidence-manifest.v1.schema.json',
    kind: 'aware-consumer-evidence-manifest',
    version: 1,
    id: 'common-ci',
    subject: {
      repository: 'omid-ctrl/Aware-Consumer-Mobile',
      commit: commitOne,
      tree: treeTwo,
      ledgerSha256: digestC,
      policySha256: digestD
    },
    scope: 'common',
    target: {
      platform: null,
      osName: null,
      osVersion: null,
      osBuild: null,
      deviceClass: null,
      deviceModel: null,
      architecture: null,
      executionKind: 'ci',
      locale: 'en-US',
      timeZone: 'UTC',
      textScalePermille: 1000,
      theme: 'light',
      reducedMotion: true,
      increasedContrast: false,
      appBuild: null
    },
    dataContext: {
      environment: 'deterministic-mock',
      fixture: {
        id: 'synthetic-fixture',
        version: '1',
        sha256: digestA,
        source: 'synthetic',
        sanitizationReviewId: 'synthetic-fixture-review'
      },
      contractRevision: null,
      disposableRunIdSha256: null,
      cleanupOutcome: 'NOT_APPLICABLE'
    },
    claims: [
      {
        ledgerId: 'R-001',
        ledgerStatus: 'IMP',
        claimType: 'implementation',
        outcome: 'IMPLEMENTED',
        implementationRefs: [
          { path: 'src/example.ts', gitBlob: blobFour, sha256: digestB }
        ],
        testIds: ['R-001-U-001_example'],
        evidenceCodes: ['U'],
        proofIds: ['unit-run'],
        blockerIds: ['android-and-ios-unverified'],
        deviationDecisionRefs: []
      }
    ],
    executions: [
      {
        id: 'unit-run',
        evidenceCodes: ['U'],
        argv: ['npm', 'run', 'test:unit'],
        cwd: 'src',
        startedAt: '2026-08-09T12:00:00Z',
        completedAt: '2026-08-09T12:00:01Z',
        exitCode: 0,
        outcome: 'PASS',
        attempt: 1,
        retryOf: null,
        testIds: ['R-001-U-001_example'],
        resultArtifactId: 'unit-result',
        buildSha256: null
      }
    ],
    artifacts: [
      {
        id: 'unit-result',
        path: 'common/ci/unit-result.json',
        kind: 'test-result',
        mediaType: 'application/json',
        bytes: 20,
        sha256: digestA,
        producedBy: 'unit-run',
        ledgerIds: ['R-001'],
        testIds: ['R-001-U-001_example'],
        redaction: redaction()
      },
      {
        id: 'redaction-report',
        path: 'common/ci/redaction-report.json',
        kind: 'redaction-report',
        mediaType: 'application/json',
        bytes: 20,
        sha256: digestB,
        producedBy: 'unit-run',
        ledgerIds: ['R-001'],
        testIds: [],
        redaction: redaction()
      },
      {
        id: 'fixture-artifact',
        path: 'common/ci/fixture.json',
        kind: 'fixture',
        mediaType: 'application/json',
        bytes: 20,
        sha256: digestA,
        producedBy: 'unit-run',
        ledgerIds: ['R-001'],
        testIds: [],
        redaction: redaction()
      }
    ],
    findings: [],
    reviews: [],
    summary: {
      outcome: 'PASS',
      passed: 1,
      failed: 0,
      blocked: 0,
      inconclusive: 0,
      skipped: 0,
      retryCount: 0,
      openP0: 0,
      openP1: 0
    }
  };
}

async function runGit(root, args) {
  const { stdout } = await execFileAsync('git', ['-C', root, ...args], { encoding: 'utf8' });
  return stdout.trim();
}

async function writePath(root, path, contents) {
  const absolute = join(root, path);
  await mkdir(dirname(absolute), { recursive: true });
  await writeFile(absolute, contents);
  return absolute;
}

async function createSyntheticRepository(context) {
  const root = await mkdtemp(join(tmpdir(), 'aware-evidence-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  await execFileAsync('git', ['init', '-b', 'main', root]);
  await runGit(root, ['config', 'user.name', 'Evidence Fixture']);
  await runGit(root, ['config', 'user.email', 'evidence@example.invalid']);
  await runGit(root, [
    'remote',
    'add',
    'origin',
    'https://github.com/omid-ctrl/Aware-Consumer-Mobile.git'
  ]);

  const policy = await activePolicy();
  const sourceLockDefinition = {
    $schema: './docs/schemas/source-lock.schema.json',
    version: 2,
    auditedAt: '2026-08-09T11:59:59Z',
    statusFormat: 'porcelain-v1',
    untrackedFiles: 'all',
    deploymentContractRevision: null,
    repositories: [
      {
        id: 'frontend',
        role: 'synthetic immutable frontend reference',
        path: join(root, 'frontend-reference'),
        branch: 'main',
        commit: commitOne,
        allowedStatusLines: [],
        allowedFileFingerprints: []
      },
      {
        id: 'backend',
        role: 'synthetic immutable backend reference',
        path: join(root, 'backend-reference'),
        branch: 'main',
        commit: treeTwo,
        allowedStatusLines: [],
        allowedFileFingerprints: []
      }
    ]
  };
  const parityLedger = JSON.parse(
    await readFile(join(repositoryRoot, 'docs/parity-ledger.json'), 'utf8')
  );
  const parityMarkdown = (
    await readFile(join(repositoryRoot, 'docs/PARITY_LEDGER.md'), 'utf8')
  ).replace(/^(\| R-001 \|.*\|) NS \|$/m, '$1 IMP |');
  const routeSection = parityLedger.sections.find((section) => section.key === 'routes');
  const routeStatusIndex = routeSection.columns.indexOf('Status');
  const route = routeSection.rows.find((row) => row.id === 'R-001');
  route.values[routeStatusIndex] = 'IMP';
  route.closureEvidence = {
    mobileImplementationRefs: ['src/example.ts'],
    testIds: ['R-001-U-001_example'],
    iosEvidence: [],
    androidEvidence: [],
    owner: 'synthetic-coordinator',
    deviationDecisionRefs: [],
    sourceLockResult: 'source-lock.json'
  };
  const files = {
    '.gitignore': 'artifacts/\ntest-results/\n',
    'package-lock.json': '{"lockfileVersion":3}\n',
    'source-lock.json': `${JSON.stringify(sourceLockDefinition, null, 2)}\n`,
    'docs/parity-ledger.json': `${JSON.stringify(parityLedger, null, 2)}\n`,
    'docs/PARITY_LEDGER.md': parityMarkdown,
    'docs/schemas/parity-ledger.schema.json': await readFile(
      join(repositoryRoot, 'docs/schemas/parity-ledger.schema.json'),
      'utf8'
    ),
    'docs/evidence/trust-policy.v1.json': `${JSON.stringify(policy, null, 2)}\n`,
    'src/example.ts': 'export const example = true;\n'
  };
  for (const [path, contents] of Object.entries(files)) await writePath(root, path, contents);
  await runGit(root, ['add', '.']);
  await runGit(root, ['commit', '-m', 'synthetic evidence subject']);
  const [commit, tree, blob] = await Promise.all([
    runGit(root, ['rev-parse', 'HEAD']),
    runGit(root, ['rev-parse', 'HEAD^{tree}']),
    runGit(root, ['rev-parse', 'HEAD:src/example.ts'])
  ]);

  const evidenceRoot = join(root, 'artifacts', commit);
  const sourceLockResult = {
    ok: true,
    checkedAt: '2026-08-09T12:00:01Z',
    lockVersion: 2,
    repositories: sourceLockDefinition.repositories.map((repository) => ({
      id: repository.id,
      path: repository.path,
      branch: repository.branch,
      commit: repository.commit,
      statusLines: repository.allowedStatusLines
    })),
    sourceLockVerified: true,
    fullVerificationStatus: 'PASS',
    inputMode: 'canonical-file',
    lockFilePath: await realpath(join(root, 'source-lock.json')),
    lockFileSha256: sha256(files['source-lock.json'])
  };
  const artifactContents = {
    'common/ci/fixture.json': '{"fixture":true}\n',
    'common/source-lock-result.json': `${JSON.stringify(sourceLockResult, null, 2)}\n`
  };

  const policyBytes = await readFile(join(root, 'docs/evidence/trust-policy.v1.json'));
  const ledgerBytes = await readFile(join(root, 'docs/parity-ledger.json'));
  const manifest = validManifest();
  manifest.subject.commit = commit;
  manifest.subject.tree = tree;
  manifest.subject.ledgerSha256 = sha256(ledgerBytes);
  manifest.subject.policySha256 = sha256(policyBytes);
  manifest.claims[0].implementationRefs[0].gitBlob = blob;
  manifest.claims[0].implementationRefs[0].sha256 = sha256(files['src/example.ts']);
  artifactContents['common/ci/unit-result.json'] = `${JSON.stringify(
    {
      $schema: 'docs/schemas/evidence-test-result.v1.schema.json',
      kind: 'aware-consumer-evidence-test-result',
      version: 1,
      executionId: 'unit-run',
      outcome: 'PASS',
      exitCode: 0,
      testIds: ['R-001-U-001_example'],
      evidenceCodes: ['U'],
      buildSha256: null
    },
    null,
    2
  )}\n`;
  for (const artifact of manifest.artifacts) {
    artifact.redaction.policySha256 = sha256(policyBytes);
    if (artifact.kind === 'redaction-report') continue;
    const contents = Buffer.from(artifactContents[artifact.path]);
    artifact.bytes = contents.length;
    artifact.sha256 = sha256(contents);
  }
  artifactContents['common/ci/redaction-report.json'] = `${JSON.stringify(
    {
      $schema: 'docs/schemas/evidence-redaction-report.v1.schema.json',
      kind: 'aware-consumer-evidence-redaction-report',
      version: 1,
      policySha256: sha256(policyBytes),
      scanner: 'fixture-redactor',
      scannerVersion: '1.0.0',
      outcome: 'PASS',
      artifacts: manifest.artifacts
        .filter((artifact) => artifact.kind !== 'redaction-report')
        .map(({ id, path, bytes, sha256 }) => ({ id, path, bytes, sha256 })),
      secretFindings: 0,
      piiFindings: 0,
      productionDataFindings: 0
    },
    null,
    2
  )}\n`;
  for (const [path, contents] of Object.entries(artifactContents)) {
    await writePath(evidenceRoot, path, contents);
  }
  for (const artifact of manifest.artifacts) {
    const contents = Buffer.from(artifactContents[artifact.path]);
    artifact.bytes = contents.length;
    artifact.sha256 = sha256(contents);
  }
  const manifestBytes = serializeCanonicalJson(manifest);
  await writePath(evidenceRoot, 'common/ci/manifest.json', manifestBytes);

  const index = validIndex(policy);
  index.subject.commit = commit;
  index.subject.tree = tree;
  index.materials.dependencyLock.sha256 = sha256(
    await readFile(join(root, 'package-lock.json'))
  );
  index.materials.sourceLock.sha256 = sha256(await readFile(join(root, 'source-lock.json')));
  index.materials.parityLedger.sha256 = sha256(ledgerBytes);
  index.materials.evidencePolicy.sha256 = sha256(policyBytes);
  index.sourceLockVerification.resultSha256 = sha256(
    Buffer.from(artifactContents['common/source-lock-result.json'])
  );
  index.manifests[0].sha256 = sha256(manifestBytes);
  index.manifests[0].bytes = Buffer.byteLength(manifestBytes);
  const indexBytes = serializeCanonicalJson(index);
  await writePath(evidenceRoot, 'evidence-index.json', indexBytes);
  await writePath(evidenceRoot, 'evidence-index.attestation.jsonl', '{"fixture":true}\n');

  return { root, policy, index, manifest, commit, tree, indexBytes, evidenceRoot };
}

test('X-001-U-100_proposed_evidence_policy_keeps_all_trust_and_semantic_blockers_open', async () => {
  const policy = await readProposedPolicy();
  assert.deepEqual(validateTrustPolicy(policy), []);
  assert.equal(policy.status, 'PROPOSED_BLOCKED');
  assert.ok(policy.readinessBlockers.every((blocker) => blocker.status === 'OPEN'));
});

test('X-001-U-101_self_subject_rejects_an_unborn_repository', async (context) => {
  const root = await mkdtemp(join(tmpdir(), 'aware-evidence-unborn-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  await execFileAsync('git', ['init', '-b', 'main', root]);
  await writePath(root, 'docs/evidence/trust-policy.v1.json', await readFile(sourcePolicyPath));
  const result = await verifyEvidenceReadiness({
    repositoryRootPath: root,
    policyPath: join(root, 'docs/evidence/trust-policy.v1.json')
  });
  assert.equal(result.status, 'BLOCKED');
  assert.equal(result.subject.commit, null);
  assert.ok(hasFinding(result.blockers, 'evidence.mobile_repository_unborn'));
});

test('X-001-U-102_strict_json_rejects_duplicate_object_keys', () => {
  assert.throws(
    () => parseStrictJson('{"version":1,"version":2}'),
    (error) => error instanceof EvidenceJsonError && error.code === 'evidence.duplicate_json_key'
  );
});

test('X-001-U-103_canonical_reader_rejects_pretty_or_reordered_json', async (context) => {
  const root = await mkdtemp(join(tmpdir(), 'aware-evidence-json-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  const path = await writePath(root, 'manifest.json', '{\n  "b": 2,\n  "a": 1\n}\n');
  await assert.rejects(
    readCanonicalJson(path),
    (error) => error instanceof EvidenceJsonError && error.code === 'evidence.noncanonical_json'
  );
});

test('X-001-U-104_trust_policy_rejects_unknown_fields', async () => {
  const policy = await readProposedPolicy();
  policy.localTrust = true;
  const findings = validateTrustPolicy(policy);
  assert.ok(hasFinding(findings, 'evidence.additional_field', '$.localTrust'));
});

test('X-001-U-105_active_policy_requires_signer_pins_and_closed_blockers', async () => {
  const policy = await readProposedPolicy();
  policy.status = 'ACTIVE';
  const findings = validateTrustPolicy(policy);
  assert.ok(hasFinding(findings, 'evidence.active_policy_incomplete'));
  assert.ok(hasFinding(findings, 'evidence.active_policy_open_blocker'));
});

test('X-001-U-106_evidence_index_rejects_an_all_zero_subject', async () => {
  const policy = await activePolicy();
  const index = validIndex(policy);
  index.subject.commit = '0'.repeat(40);
  const findings = validateEvidenceIndex(index, { policy });
  assert.ok(hasFinding(findings, 'evidence.zero_digest', '$.subject.commit'));
});

test('X-001-U-107_evidence_index_subject_must_equal_resolved_self', async () => {
  const policy = await activePolicy();
  const index = validIndex(policy);
  const findings = validateEvidenceIndex(index, {
    policy,
    commit: 'f'.repeat(40),
    tree: treeTwo,
    ref: 'refs/heads/main'
  });
  assert.ok(hasFinding(findings, 'evidence.constant_mismatch', '$.subject.commit'));
});

test('X-001-U-108_evidence_index_rejects_unsafe_manifest_paths', async () => {
  const policy = await activePolicy();
  const index = validIndex(policy);
  index.manifests[0].path = '../outside/manifest.json';
  const findings = validateEvidenceIndex(index, { policy });
  assert.ok(hasFinding(findings, 'evidence.string_pattern', '$.manifests[0].path'));
});

test('X-001-U-109_platform_manifest_scope_must_match_target_platform', () => {
  const manifest = validManifest();
  manifest.scope = 'ios';
  manifest.target.platform = 'android';
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.constant_mismatch', '$.target.platform'));
});

test('X-001-U-110_claimed_test_id_must_pass_exactly_once', () => {
  const manifest = validManifest();
  manifest.executions[0].testIds = [];
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.unexecuted_test_id', '$.claims[0].testIds'));
});

test('X-001-U-111_mock_contract_cannot_prove_verified_k_evidence', () => {
  const manifest = validManifest();
  Object.assign(manifest.claims[0], {
    ledgerStatus: 'PASS',
    claimType: 'platform-verification',
    outcome: 'PASS',
    evidenceCodes: ['K'],
    blockerIds: []
  });
  manifest.executions[0].evidenceCodes = ['K'];
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.mock_contract_not_deployed_proof'));
});

test('X-001-U-112_device_evidence_rejects_ci_and_simulator_execution', () => {
  const manifest = validManifest();
  manifest.claims[0].evidenceCodes = ['D'];
  manifest.executions[0].evidenceCodes = ['D'];
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.device_proof_not_physical', '$.target.executionKind'));
});

test('X-001-U-113_performance_evidence_requires_a_release_build', () => {
  const manifest = validManifest();
  manifest.claims[0].evidenceCodes = ['P'];
  manifest.executions[0].evidenceCodes = ['P'];
  manifest.target.appBuild = {
    configuration: 'development',
    artifactSha256: digestA,
    appVersion: '1.0.0',
    buildVersion: '1',
    runtimeVersion: '1',
    developmentClient: true,
    expoGo: false
  };
  const findings = validateEvidenceManifest(manifest);
  assert.ok(
    hasFinding(findings, 'evidence.performance_not_release_build', '$.target.appBuild.configuration')
  );
});

test('X-001-U-114_nonzero_redaction_findings_are_rejected', () => {
  const manifest = validManifest();
  manifest.artifacts[0].redaction.secretFindings = 1;
  const findings = validateEvidenceManifest(manifest);
  assert.ok(
    hasFinding(
      findings,
      'evidence.constant_mismatch',
      '$.artifacts[0].redaction.secretFindings'
    )
  );
});

test('X-001-U-115_evidence_file_rejects_a_symlinked_parent', async (context) => {
  const root = await mkdtemp(join(tmpdir(), 'aware-evidence-symlink-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  await writePath(root, 'real/result.json', '{}\n');
  await symlink('real', join(root, 'linked'));
  const findings = [];
  const result = await validateRegularFilePath(root, 'linked/result.json', 'fixture.path', findings);
  assert.equal(result, null);
  assert.ok(hasFinding(findings, 'evidence.non_regular_file', 'fixture.path'));
});

test('X-001-U-116_evidence_file_hash_and_byte_count_are_verified', async (context) => {
  const root = await mkdtemp(join(tmpdir(), 'aware-evidence-hash-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  await writePath(root, 'result.json', '{}\n');
  const findings = [];
  await verifyFileDescriptor(
    root,
    { path: 'result.json', bytes: 999, sha256: digestA },
    'fixture',
    findings
  );
  assert.ok(hasFinding(findings, 'evidence.byte_count_mismatch', 'fixture.bytes'));
  assert.ok(hasFinding(findings, 'evidence.digest_mismatch', 'fixture.sha256'));
});

test('X-001-U-242_verified_material_digest_and_parser_bytes_share_one_snapshot', async (context) => {
  const root = await mkdtemp(join(tmpdir(), 'aware-evidence-snapshot-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  const original = '{"sourceLockVerified":false}\n';
  const replacement = '{"sourceLockVerified":true}\n';
  await writePath(root, 'result.json', original);
  const findings = [];
  const verified = await verifyFileDescriptor(
    root,
    { path: 'result.json', bytes: Buffer.byteLength(original), sha256: sha256(original) },
    'fixture',
    findings
  );
  await writePath(root, 'result.json', replacement);
  assert.deepEqual(findings, []);
  assert.equal(verified.digest, sha256(original));
  assert.equal(verified.contents.toString('utf8'), original);
  assert.notEqual(verified.digest, sha256(await readFile(join(root, 'result.json'))));
});

test('X-001-U-117_hydrated_json_stays_blocked_on_semantic_and_attestation_adapters', async (context) => {
  const fixture = await createSyntheticRepository(context);
  const result = await verifyEvidenceReadiness({
    repositoryRootPath: fixture.root,
    policyPath: join(fixture.root, 'docs/evidence/trust-policy.v1.json')
  });
  assert.equal(result.status, 'BLOCKED');
  assert.ok(hasFinding(result.blockers, 'evidence.attestation_adapter_unimplemented'));
  assert.ok(hasFinding(result.blockers, 'evidence.test_runner_adapter_unimplemented'));
  assert.ok(hasFinding(result.blockers, 'evidence.redaction_scanner_adapter_unimplemented'));
  assert.ok(hasFinding(result.blockers, 'evidence.fixture_payload_validator_unimplemented'));
  assert.ok(hasFinding(result.blockers, 'evidence.source_provisioning_adapter_unimplemented'));
});

test('X-001-U-118_injected_attestation_closure_cannot_bypass_production_block', async (context) => {
  const fixture = await createSyntheticRepository(context);
  let injectedVerifierCalled = false;
  const result = await verifyEvidenceReadiness({
    repositoryRootPath: fixture.root,
    policyPath: join(fixture.root, 'docs/evidence/trust-policy.v1.json'),
    trustedAttestationVerifier: async () => {
      injectedVerifierCalled = true;
      return { ok: true };
    }
  });
  assert.equal(injectedVerifierCalled, false);
  assert.equal(result.status, 'BLOCKED');
  assert.ok(hasFinding(result.blockers, 'evidence.attestation_adapter_unimplemented'));
});

test('X-001-U-119_synthetic_bundle_cannot_bypass_semantic_or_trust_adapters', async (context) => {
  const fixture = await createSyntheticRepository(context);
  const gitState = await inspectMobileGit(fixture.root);
  assert.equal(gitState.ok, true);
  const result = await verifyEvidenceReadiness({
    repositoryRootPath: fixture.root,
    policyPath: join(fixture.root, 'docs/evidence/trust-policy.v1.json')
  });
  assert.equal(result.ok, false);
  assert.equal(result.status, 'BLOCKED');
  assert.ok(hasFinding(result.blockers, 'evidence.attestation_adapter_unimplemented'));
  assert.ok(hasFinding(result.blockers, 'evidence.test_runner_adapter_unimplemented'));
  assert.ok(hasFinding(result.blockers, 'evidence.redaction_scanner_adapter_unimplemented'));
  assert.ok(hasFinding(result.blockers, 'evidence.fixture_payload_validator_unimplemented'));
  assert.ok(hasFinding(result.blockers, 'evidence.source_provisioning_adapter_unimplemented'));
});

test('X-001-U-124_verified_status_rejects_empty_test_code_and_proof_lists', () => {
  const manifest = validManifest();
  Object.assign(manifest.claims[0], {
    ledgerStatus: 'PASS',
    claimType: 'platform-verification',
    outcome: 'PASS',
    testIds: [],
    evidenceCodes: [],
    proofIds: [],
    blockerIds: []
  });
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.array_minimum', '$.claims[0].testIds'));
  assert.ok(hasFinding(findings, 'evidence.array_minimum', '$.claims[0].evidenceCodes'));
  assert.ok(hasFinding(findings, 'evidence.array_minimum', '$.claims[0].proofIds'));
});

test('X-001-U-125_evidence_timestamps_reject_impossible_calendar_dates', async () => {
  const policy = await activePolicy();
  const index = validIndex(policy);
  index.generatedAt = '2026-02-31T12:00:00Z';
  const findings = validateEvidenceIndex(index, { policy });
  assert.ok(hasFinding(findings, 'evidence.invalid_timestamp', '$.generatedAt'));
});

test('X-001-U-126_canonical_reader_rejects_invalid_utf8_bytes', async (context) => {
  const root = await mkdtemp(join(tmpdir(), 'aware-evidence-invalid-utf8-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  const path = await writePath(
    root,
    'manifest.json',
    Buffer.from([0x7b, 0x22, 0x78, 0x22, 0x3a, 0x22, 0xff, 0x22, 0x7d, 0x0a])
  );
  await assert.rejects(
    readCanonicalJson(path),
    (error) => error instanceof EvidenceJsonError && error.code === 'evidence.invalid_utf8'
  );
});

test('X-001-U-132_hydrated_manifest_rejects_invalid_utf8_bytes', async (context) => {
  const fixture = await createSyntheticRepository(context);
  const manifest = clone(fixture.manifest);
  manifest.dataContext.fixture.id = '\uFFFD';
  const canonicalBytes = Buffer.from(serializeCanonicalJson(manifest), 'utf8');
  const replacementBytes = Buffer.from([0xef, 0xbf, 0xbd]);
  const replacementOffset = canonicalBytes.indexOf(replacementBytes);
  assert.notEqual(replacementOffset, -1);
  const invalidBytes = Buffer.concat([
    canonicalBytes.subarray(0, replacementOffset),
    Buffer.from([0xff]),
    canonicalBytes.subarray(replacementOffset + replacementBytes.length)
  ]);
  await writePath(fixture.evidenceRoot, 'common/ci/manifest.json', invalidBytes);
  fixture.index.manifests[0].bytes = invalidBytes.length;
  fixture.index.manifests[0].sha256 = sha256(invalidBytes);
  await writePath(
    fixture.evidenceRoot,
    'evidence-index.json',
    serializeCanonicalJson(fixture.index)
  );

  const result = await verifyEvidenceReadiness({
    repositoryRootPath: fixture.root,
    policyPath: join(fixture.root, 'docs/evidence/trust-policy.v1.json')
  });
  assert.ok(hasFinding(result.blockers, 'evidence.invalid_utf8'));
});

test('X-001-U-129_evidence_index_binds_the_actual_parity_ledger_version', async () => {
  const policy = await activePolicy();
  const index = validIndex(policy);
  const currentLedger = JSON.parse(
    await readFile(join(repositoryRoot, 'docs/parity-ledger.json'), 'utf8')
  );
  assert.equal(currentLedger.version, 1);
  assert.equal(index.materials.parityLedger.version, currentLedger.version);
  assert.equal(
    hasFinding(validateEvidenceIndex(index, { policy }), 'evidence.constant_mismatch', '$.materials.parityLedger.version'),
    false
  );
});

test('X-001-U-227_evidence_semantics_rejects_parity_inventory_shrink', async () => {
  const [ledgerSource, markdownSource, schemaSource] = await Promise.all([
    readFile(join(repositoryRoot, 'docs/parity-ledger.json'), 'utf8'),
    readFile(join(repositoryRoot, 'docs/PARITY_LEDGER.md'), 'utf8'),
    readFile(join(repositoryRoot, 'docs/schemas/parity-ledger.schema.json'), 'utf8')
  ]);
  const ledger = JSON.parse(ledgerSource);
  ledger.sections[0].rows.pop();
  const findings = validateLedgerSemanticMirror(
    ledger,
    parseMarkdownLedger(markdownSource),
    JSON.parse(schemaSource)
  );
  assert.ok(hasFinding(findings, 'ledger.missing_id'));
});
