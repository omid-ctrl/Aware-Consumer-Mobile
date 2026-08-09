import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';

import {
  validateEvidenceArtifactPayload,
  validateEvidenceBundleSemantics,
  validateEvidenceManifest
} from '../../scripts/evidence/evidence-validation.mjs';

const commit = '1'.repeat(40);
const tree = '2'.repeat(40);
const blob = '3'.repeat(40);
const digestA = 'a'.repeat(64);
const digestB = 'b'.repeat(64);
const digestC = 'c'.repeat(64);
const digestD = 'd'.repeat(64);
const sourceLockPath = '/repository/source-lock.json';

function clone(value) {
  return structuredClone(value);
}

function hasFinding(findings, code, path) {
  return findings.some(
    (entry) => entry.code === code && (path === undefined || entry.path === path)
  );
}

function redaction(reportArtifactId = 'redaction-report') {
  return {
    policySha256: digestD,
    scanner: 'trusted-redactor',
    scannerVersion: '1.0.0',
    outcome: 'PASS',
    reportArtifactId,
    secretFindings: 0,
    piiFindings: 0,
    productionDataFindings: 0
  };
}

function redactionArtifactDescriptors(manifest, reportArtifactId = 'redaction-report') {
  return manifest.artifacts
    .filter(
      (artifact) =>
        artifact.id !== reportArtifactId &&
        artifact.redaction?.reportArtifactId === reportArtifactId
    )
    .map(({ id, path, bytes, sha256 }) => ({ id, path, bytes, sha256 }));
}

function platformManifest(scope, status = 'PASS') {
  const layer = status === 'DEF-A' ? 'U' : 'U';
  const sequence = scope === 'ios' ? '201' : '202';
  const testId = `R-001-${layer}-${sequence}_${scope}`;
  const executionId = `${scope}-run`;
  const resultId = `${scope}-result`;
  const reportId = 'redaction-report';
  const buildDigest = scope === 'ios' ? digestA : digestB;
  const claim = {
    ledgerId: 'R-001',
    ledgerStatus: status,
    claimType: status === 'DEF-A' ? 'release-exclusion' : 'platform-verification',
    outcome: status === 'DEF-A' ? 'EXCLUDED' : 'PASS',
    implementationRefs: [
      { path: 'src/example.ts', gitBlob: blob, sha256: digestC }
    ],
    testIds: status === 'DEF-A' ? [] : [testId],
    evidenceCodes: status === 'DEF-A' ? [] : ['U'],
    proofIds:
      status === 'DEF-A'
        ? ['release-exclusion', 'release-review']
        : [executionId, 'coordinator-review'],
    blockerIds: [],
    deviationDecisionRefs:
      status === 'DEF-A' ? ['docs/adr/ADR-099-synthetic-deferral.md'] : []
  };
  const manifest = {
    $schema: 'docs/schemas/evidence-manifest.v1.schema.json',
    kind: 'aware-consumer-evidence-manifest',
    version: 1,
    id: `${scope}-device`,
    subject: {
      repository: 'omid-ctrl/Aware-Consumer-Mobile',
      commit,
      tree,
      ledgerSha256: digestC,
      policySha256: digestD
    },
    scope,
    target: {
      platform: scope,
      osName: scope === 'ios' ? 'iOS' : 'Android',
      osVersion: '1',
      osBuild: '1',
      deviceClass: 'phone',
      deviceModel: scope === 'ios' ? 'iPhone' : 'Pixel',
      architecture: scope === 'ios' ? 'arm64' : 'x86_64',
      executionKind: 'device-lab',
      locale: 'en-US',
      timeZone: 'UTC',
      textScalePermille: 1000,
      theme: 'light',
      reducedMotion: true,
      increasedContrast: false,
      appBuild: {
        configuration: 'release',
        artifactSha256: buildDigest,
        appVersion: '1.0.0',
        buildVersion: '1',
        runtimeVersion: '1',
        developmentClient: false,
        expoGo: false
      }
    },
    dataContext: {
      environment: 'authorized-staging',
      fixture: {
        id: 'synthetic-fixture',
        version: '1',
        sha256: digestA,
        source: 'synthetic',
        sanitizationReviewId: 'not-applicable-synthetic'
      },
      contractRevision: 'staging-1',
      disposableRunIdSha256: digestB,
      cleanupOutcome: 'PASS'
    },
    claims: [claim],
    executions: [
      {
        id: executionId,
        evidenceCodes: ['U'],
        argv: ['node', '--test'],
        cwd: 'tests',
        startedAt: '2026-08-09T12:00:00Z',
        completedAt: '2026-08-09T12:00:01Z',
        exitCode: 0,
        outcome: 'PASS',
        attempt: 1,
        retryOf: null,
        testIds: [testId],
        resultArtifactId: resultId,
        buildSha256: buildDigest
      }
    ],
    artifacts: [
      {
        id: resultId,
        path: `${scope}/device/result.json`,
        kind: 'test-result',
        mediaType: 'application/json',
        bytes: 10,
        sha256: digestA,
        producedBy: executionId,
        ledgerIds: ['R-001'],
        testIds: [testId],
        redaction: redaction(reportId)
      },
      {
        id: reportId,
        path: `${scope}/device/redaction.json`,
        kind: 'redaction-report',
        mediaType: 'application/json',
        bytes: 10,
        sha256: digestB,
        producedBy: executionId,
        ledgerIds: ['R-001'],
        testIds: [],
        redaction: redaction(reportId)
      },
      {
        id: `${scope}-build`,
        path: `${scope}/device/app-build.bin`,
        kind: 'app-build',
        mediaType: 'application/octet-stream',
        bytes: 10,
        sha256: buildDigest,
        producedBy: executionId,
        ledgerIds: ['R-001'],
        testIds: [],
        redaction: redaction(reportId)
      },
      {
        id: `${scope}-fixture`,
        path: `${scope}/device/fixture.json`,
        kind: 'fixture',
        mediaType: 'application/json',
        bytes: 10,
        sha256: digestA,
        producedBy: executionId,
        ledgerIds: ['R-001'],
        testIds: [],
        redaction: redaction(reportId)
      },
      ...(status === 'DEF-A'
        ? [
            {
              id: 'release-exclusion',
              path: `${scope}/device/release-exclusion.json`,
              kind: 'release-exclusion',
              mediaType: 'application/json',
              bytes: 10,
              sha256: digestC,
              producedBy: executionId,
              ledgerIds: ['R-001'],
              testIds: [],
              redaction: redaction(reportId)
            }
          ]
        : [])
    ],
    findings: [],
    reviews:
      status === 'DEF-A'
        ? [
            {
              id: 'release-review',
              kind: 'release',
              outcome: 'APPROVED',
              provenance: 'protected-workflow',
              reviewer: 'release-owner',
              reviewedArtifactIds: ['release-exclusion'],
              ledgerIds: ['R-001'],
              completedAt: '2026-08-09T12:00:02Z'
            }
          ]
        : [
            {
              id: 'coordinator-review',
              kind: 'coordinator',
              outcome: 'APPROVED',
              provenance: 'protected-workflow',
              reviewer: 'parity-coordinator',
              reviewedArtifactIds: [resultId],
              ledgerIds: ['R-001'],
              completedAt: '2026-08-09T12:00:02Z'
            }
          ],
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
  return {
    descriptor: {
      id: manifest.id,
      scope,
      path: `${scope}/os/device/manifest.json`,
      sha256: digestA,
      bytes: 1
    },
    manifest
  };
}

function sourceLockDefinition() {
  return {
    version: 2,
    repositories: [
      {
        id: 'frontend',
        path: '/reference/frontend',
        branch: 'main',
        commit,
        allowedStatusLines: []
      },
      {
        id: 'backend',
        path: '/reference/backend',
        branch: 'main',
        commit: tree,
        allowedStatusLines: []
      }
    ]
  };
}

function evidenceIndex() {
  return {
    subject: { commit },
    materials: { sourceLock: { sha256: digestA } },
    producer: {
      startedAt: '2026-08-09T12:00:00Z',
      completedAt: '2026-08-09T12:00:02Z'
    },
    sourceLockVerification: { checkedAt: '2026-08-09T12:00:01Z' }
  };
}

function sourceLockResult(definition = sourceLockDefinition()) {
  return {
    ok: true,
    checkedAt: '2026-08-09T12:00:01Z',
    lockVersion: 2,
    repositories: definition.repositories.map((repository) => ({
      id: repository.id,
      path: repository.path,
      branch: repository.branch,
      commit: repository.commit,
      statusLines: repository.allowedStatusLines
    })),
    sourceLockVerified: true,
    fullVerificationStatus: 'PASS',
    inputMode: 'canonical-file',
    lockFilePath: sourceLockPath,
    lockFileSha256: digestA
  };
}

function parityLedger(status = 'PASS') {
  const iosTestId = 'R-001-U-201_ios';
  const androidTestId = 'R-001-U-202_android';
  return {
    sections: [
      {
        key: 'routes',
        columns: ['Minimum evidence', 'Status'],
        rows: [
          {
            id: 'R-001',
            values: ['U', status],
            closureEvidence: {
              mobileImplementationRefs: ['src/example.ts'],
              testIds: status === 'DEF-A' ? [] : [iosTestId, androidTestId],
              iosEvidence: [`artifacts/${commit}/ios/os/device/manifest.json`],
              androidEvidence: [`artifacts/${commit}/android/os/device/manifest.json`],
              owner: 'parity-coordinator',
              deviationDecisionRefs:
                status === 'DEF-A'
                  ? ['docs/adr/ADR-099-synthetic-deferral.md']
                  : [],
              sourceLockResult: 'source-lock.json'
            }
          }
        ]
      }
    ]
  };
}

function passBundle() {
  const definition = sourceLockDefinition();
  return {
    index: evidenceIndex(),
    manifests: [platformManifest('ios'), platformManifest('android')],
    ledger: parityLedger('PASS'),
    sourceLockDefinition: definition,
    sourceLockResult: sourceLockResult(definition),
    canonicalSourceLockPath: sourceLockPath,
    approvalRecords: []
  };
}

function deferralBundle({ authorize = true } = {}) {
  const bundle = passBundle();
  bundle.manifests = [
    platformManifest('ios', 'DEF-A'),
    platformManifest('android', 'DEF-A')
  ];
  bundle.ledger = parityLedger('DEF-A');
  const contents = [
    '# ADR-099: Synthetic deferral',
    '',
    '- Status: Accepted',
    '- Affected ledger: R-001',
    ...(authorize ? ['- Authorized deferrals: R-001'] : []),
    ''
  ].join('\n');
  const sha256 = createHash('sha256').update(contents).digest('hex');
  bundle.approvalRecords = [
    {
      record: {
        id: 'synthetic-deferral',
        kind: 'release',
        path: 'docs/adr/ADR-099-synthetic-deferral.md',
        sha256
      },
      contents,
      repositoryContents: contents
    }
  ];
  return bundle;
}

test('X-001-U-200_complete_pass_shape_remains_blocked_on_unimplemented_trust_adapters', () => {
  const bundle = passBundle();
  assert.deepEqual(validateEvidenceManifest(bundle.manifests[0].manifest), []);
  assert.deepEqual(validateEvidenceManifest(bundle.manifests[1].manifest), []);
  const findings = validateEvidenceBundleSemantics(bundle);
  for (const code of [
    'evidence.app_build_inspector_unimplemented',
    'evidence.fixture_payload_validator_unimplemented',
    'evidence.redaction_scanner_adapter_unimplemented',
    'evidence.review_provenance_adapter_unimplemented',
    'evidence.source_provisioning_adapter_unimplemented',
    'evidence.test_runner_adapter_unimplemented'
  ]) {
    assert.ok(hasFinding(findings, code));
  }
});

test('X-001-U-201_pass_bundle_rejects_missing_android_aggregation', () => {
  const bundle = passBundle();
  bundle.manifests.pop();
  const findings = validateEvidenceBundleSemantics(bundle);
  assert.ok(hasFinding(findings, 'evidence.platform_aggregation_incomplete', 'ledger.R-001'));
});

test('X-001-U-202_bundle_rejects_claim_status_that_drifted_from_hashed_ledger', () => {
  const bundle = passBundle();
  bundle.manifests[0].manifest.claims[0].ledgerStatus = 'VI';
  const findings = validateEvidenceBundleSemantics(bundle);
  assert.ok(hasFinding(findings, 'evidence.ledger_status_mismatch'));
});

test('X-001-U-203_verified_claim_rejects_missing_ledger_evidence_code', () => {
  const bundle = passBundle();
  bundle.manifests[0].manifest.claims[0].evidenceCodes = [];
  const findings = validateEvidenceBundleSemantics(bundle);
  assert.ok(hasFinding(findings, 'evidence.required_ledger_proof_missing'));
});

test('X-001-U-204_manifest_reconciles_failed_execution_count_with_summary', () => {
  const manifest = platformManifest('ios').manifest;
  manifest.executions[0].outcome = 'FAIL';
  manifest.executions[0].exitCode = 1;
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.execution_count_mismatch', '$.summary.failed'));
});

test('X-001-U-243_open_p2_finding_blocks_the_affected_claim', () => {
  const manifest = platformManifest('ios').manifest;
  manifest.findings.push({
    id: 'known-p2-defect',
    severity: 'P2',
    status: 'OPEN',
    ledgerIds: ['R-001'],
    owner: 'parity-coordinator',
    expiresAt: null
  });
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.open_release_finding'));
});

test('X-001-U-244_blocked_cleanup_cannot_support_a_passing_manifest', () => {
  const manifest = platformManifest('ios').manifest;
  manifest.dataContext.cleanupOutcome = 'BLOCKED';
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.cleanup_blocked'));
});

test('X-001-U-205_platform_execution_rejects_unbound_build_digest', () => {
  const manifest = platformManifest('ios').manifest;
  manifest.executions[0].buildSha256 = digestB;
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.execution_build_mismatch'));
});

test('X-001-U-231_execution_result_must_be_a_typed_test_result_artifact', () => {
  const manifest = platformManifest('ios').manifest;
  manifest.artifacts[0].kind = 'fixture';
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.invalid_result_artifact_kind'));
});

test('X-001-U-206_visual_evidence_requires_a_visual_review_not_only_an_execution', () => {
  const manifest = platformManifest('ios').manifest;
  manifest.claims[0].testIds = ['R-001-V-201_ios'];
  manifest.claims[0].evidenceCodes = ['V'];
  manifest.executions[0].testIds = ['R-001-V-201_ios'];
  manifest.executions[0].evidenceCodes = ['V'];
  manifest.artifacts[0].testIds = ['R-001-V-201_ios'];
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.missing_required_review'));
});

test('X-001-U-207_artifact_redaction_must_bind_policy_and_report_kind', () => {
  const manifest = platformManifest('ios').manifest;
  manifest.artifacts[0].redaction.policySha256 = digestA;
  manifest.artifacts[1].kind = 'test-result';
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.redaction_policy_mismatch'));
  assert.ok(hasFinding(findings, 'evidence.invalid_redaction_report_kind'));
});

test('X-001-U-208_bundle_rejects_prose_like_source_lock_success_without_full_payload', () => {
  const bundle = passBundle();
  bundle.sourceLockResult = { ok: true };
  const findings = validateEvidenceBundleSemantics(bundle);
  assert.ok(hasFinding(findings, 'evidence.required_field', 'sourceLockResult.sourceLockVerified'));
});

test('X-001-U-209_bundle_rejects_ledger_platform_path_drift', () => {
  const bundle = passBundle();
  bundle.ledger.sections[0].rows[0].closureEvidence.iosEvidence = [
    `artifacts/${commit}/ios/fabricated/manifest.json`
  ];
  const findings = validateEvidenceBundleSemantics(bundle);
  assert.ok(hasFinding(findings, 'evidence.ledger_platform_refs_drift'));
});

test('X-001-U-210_accepted_adr_without_explicit_authorization_cannot_defer', () => {
  const findings = validateEvidenceBundleSemantics(deferralBundle({ authorize: false }));
  assert.ok(hasFinding(findings, 'evidence.unauthorized_deferral'));
});

test('X-001-U-211_complete_deferral_shape_still_requires_unimplemented_trust_adapters', () => {
  const bundle = deferralBundle();
  assert.deepEqual(validateEvidenceManifest(bundle.manifests[0].manifest), []);
  assert.deepEqual(validateEvidenceManifest(bundle.manifests[1].manifest), []);
  const findings = validateEvidenceBundleSemantics(bundle);
  assert.ok(hasFinding(findings, 'evidence.release_exclusion_validator_unimplemented'));
  assert.ok(hasFinding(findings, 'evidence.review_provenance_adapter_unimplemented'));
  assert.ok(hasFinding(findings, 'evidence.source_provisioning_adapter_unimplemented'));
});

test('X-001-U-212_review_rejects_nonexistent_reviewed_artifact', () => {
  const manifest = platformManifest('ios', 'DEF-A').manifest;
  manifest.reviews[0].reviewedArtifactIds = ['fabricated-artifact'];
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.unknown_reviewed_artifact'));
});

test('X-001-U-213_manifest_rejects_duplicate_claims_for_one_ledger_row', () => {
  const manifest = platformManifest('ios').manifest;
  manifest.claims.push(clone(manifest.claims[0]));
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.duplicate_ledger_claim'));
});

test('X-001-U-214_sanitized_fixture_requires_bound_security_or_coordinator_review', () => {
  const manifest = platformManifest('ios').manifest;
  manifest.dataContext.fixture.source = 'sanitized';
  manifest.dataContext.fixture.sanitizationReviewId = 'fabricated-review';
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.missing_sanitization_review'));
});

test('X-001-U-215_code_fenced_authorization_cannot_approve_a_deferral', () => {
  const bundle = deferralBundle({ authorize: false });
  const contents = [
    '# ADR-099: Synthetic deferral',
    '',
    '- Status: Accepted',
    '- Affected ledger: R-001',
    '',
    '```text',
    '- Authorized deferrals: R-001',
    '```',
    ''
  ].join('\n');
  const sha256 = createHash('sha256').update(contents).digest('hex');
  bundle.approvalRecords[0] = {
    record: { ...bundle.approvalRecords[0].record, sha256 },
    contents,
    repositoryContents: contents
  };
  const findings = validateEvidenceBundleSemantics(bundle);
  assert.ok(hasFinding(findings, 'evidence.unauthorized_deferral'));
});

test('X-001-U-239_four_backtick_fence_cannot_smuggle_deferral_authorization', () => {
  const bundle = deferralBundle({ authorize: false });
  const contents = [
    '# ADR-099: Synthetic deferral',
    '',
    '- Status: Accepted',
    '- Affected ledger: R-001',
    '',
    '````text',
    '```',
    '- Authorized deferrals: R-001',
    '```',
    '````',
    ''
  ].join('\n');
  const sha256 = createHash('sha256').update(contents).digest('hex');
  bundle.approvalRecords[0] = {
    record: { ...bundle.approvalRecords[0].record, sha256 },
    contents,
    repositoryContents: contents
  };
  const findings = validateEvidenceBundleSemantics(bundle);
  assert.ok(hasFinding(findings, 'evidence.unauthorized_deferral'));
});

test('X-001-U-240_raw_html_code_block_cannot_smuggle_deferral_authorization', () => {
  const bundle = deferralBundle({ authorize: false });
  const contents = [
    '# ADR-099: Synthetic deferral',
    '',
    '- Status: Accepted',
    '- Affected ledger: R-001',
    '<pre>',
    '- Authorized deferrals: R-001',
    '</pre>',
    ''
  ].join('\n');
  const sha256 = createHash('sha256').update(contents).digest('hex');
  bundle.approvalRecords[0] = {
    record: { ...bundle.approvalRecords[0].record, sha256 },
    contents,
    repositoryContents: contents
  };
  const findings = validateEvidenceBundleSemantics(bundle);
  assert.ok(hasFinding(findings, 'evidence.unauthorized_deferral'));
});

test('X-001-U-216_signed_review_cannot_pass_without_a_fixed_signature_adapter', () => {
  const manifest = platformManifest('ios', 'DEF-A').manifest;
  manifest.reviews[0].provenance = 'signed-review';
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.signed_review_adapter_unimplemented'));
});

test('X-001-U-217_sanitization_review_must_cover_every_manifest_claim', () => {
  const manifest = platformManifest('ios').manifest;
  manifest.dataContext.fixture.source = 'sanitized';
  manifest.dataContext.fixture.sanitizationReviewId = 'fixture-review';
  manifest.reviews.push({
    id: 'fixture-review',
    kind: 'security',
    outcome: 'APPROVED',
    provenance: 'protected-workflow',
    reviewer: 'security-owner',
    reviewedArtifactIds: ['ios-result'],
    ledgerIds: ['R-002'],
    completedAt: '2026-08-09T12:00:02Z'
  });
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.missing_sanitization_review'));
});

test('X-001-U-218_pass_requires_an_independent_coordinator_review', () => {
  const manifest = platformManifest('ios').manifest;
  manifest.claims[0].proofIds = ['ios-run'];
  manifest.reviews = [];
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.missing_status_review'));
});

test('X-001-U-229_status_review_must_cover_the_claims_proof_result', () => {
  const manifest = platformManifest('ios').manifest;
  manifest.reviews[0].reviewedArtifactIds = ['ios-build'];
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.missing_status_review'));
});

test('X-001-U-230_deferral_review_must_cover_release_exclusion_evidence', () => {
  const manifest = platformManifest('ios', 'DEF-A').manifest;
  manifest.reviews[0].reviewedArtifactIds = ['ios-build'];
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.missing_deferral_review'));
});

test('X-001-U-219_visual_review_must_cover_a_screenshot_or_visual_diff', () => {
  const manifest = platformManifest('ios').manifest;
  manifest.claims[0].testIds = ['R-001-V-201_ios'];
  manifest.claims[0].evidenceCodes = ['V'];
  manifest.claims[0].proofIds.push('visual-review');
  manifest.executions[0].testIds = ['R-001-V-201_ios'];
  manifest.executions[0].evidenceCodes = ['V'];
  manifest.artifacts[0].testIds = ['R-001-V-201_ios'];
  manifest.reviews.push({
    id: 'visual-review',
    kind: 'visual',
    outcome: 'APPROVED',
    provenance: 'protected-workflow',
    reviewer: 'visual-owner',
    reviewedArtifactIds: ['ios-result'],
    ledgerIds: ['R-001'],
    completedAt: '2026-08-09T12:00:02Z'
  });
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.missing_required_review'));
});

test('X-001-U-220_review_cannot_predate_the_artifact_it_approves', () => {
  const manifest = platformManifest('ios').manifest;
  manifest.reviews[0].completedAt = '2026-08-09T11:59:59Z';
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.review_precedes_artifact'));
});

test('X-001-U-221_test_result_payload_must_reconcile_with_its_execution', () => {
  const manifest = platformManifest('ios').manifest;
  const artifact = manifest.artifacts.find((entry) => entry.id === 'ios-result');
  const payload = {
    $schema: 'docs/schemas/evidence-test-result.v1.schema.json',
    kind: 'aware-consumer-evidence-test-result',
    version: 1,
    executionId: 'ios-run',
    outcome: 'PASS',
    exitCode: 0,
    testIds: ['R-001-U-201_ios'],
    evidenceCodes: ['U'],
    buildSha256: digestA
  };
  assert.deepEqual(validateEvidenceArtifactPayload(artifact, payload, { manifest }), []);
  payload.testIds = ['R-001-U-999_fabricated'];
  const findings = validateEvidenceArtifactPayload(artifact, payload, { manifest });
  assert.ok(hasFinding(findings, 'evidence.test_result_ids_mismatch'));
});

test('X-001-U-222_test_result_rejects_text_payload_media_type', () => {
  const manifest = platformManifest('ios').manifest;
  const artifact = manifest.artifacts.find((entry) => entry.id === 'ios-result');
  artifact.mediaType = 'text/plain';
  const payload = {
    $schema: 'docs/schemas/evidence-test-result.v1.schema.json',
    kind: 'aware-consumer-evidence-test-result',
    version: 1,
    executionId: 'ios-run',
    outcome: 'PASS',
    exitCode: 0,
    testIds: ['R-001-U-201_ios'],
    evidenceCodes: ['U'],
    buildSha256: digestA
  };
  const findings = validateEvidenceArtifactPayload(artifact, payload, { manifest });
  assert.ok(hasFinding(findings, 'evidence.test_result_media_type'));
});

test('X-001-U-223_redaction_report_payload_must_cover_every_citing_artifact', () => {
  const manifest = platformManifest('ios').manifest;
  const artifact = manifest.artifacts.find((entry) => entry.id === 'redaction-report');
  const payload = {
    $schema: 'docs/schemas/evidence-redaction-report.v1.schema.json',
    kind: 'aware-consumer-evidence-redaction-report',
    version: 1,
    policySha256: digestD,
    scanner: 'trusted-redactor',
    scannerVersion: '1.0.0',
    outcome: 'PASS',
    artifacts: redactionArtifactDescriptors(manifest),
    secretFindings: 0,
    piiFindings: 0,
    productionDataFindings: 0
  };
  assert.deepEqual(validateEvidenceArtifactPayload(artifact, payload, { manifest }), []);
  payload.artifacts.pop();
  const findings = validateEvidenceArtifactPayload(artifact, payload, { manifest });
  assert.ok(hasFinding(findings, 'evidence.redaction_report_scope_mismatch'));
});

test('X-001-U-245_redaction_report_cannot_predate_scanned_artifacts', () => {
  const manifest = platformManifest('ios').manifest;
  const artifact = manifest.artifacts.find((entry) => entry.id === 'redaction-report');
  manifest.executions.push({
    ...clone(manifest.executions[0]),
    id: 'redaction-scan',
    startedAt: '2026-08-09T11:59:58Z',
    completedAt: '2026-08-09T11:59:59Z'
  });
  artifact.producedBy = 'redaction-scan';
  const payload = {
    $schema: 'docs/schemas/evidence-redaction-report.v1.schema.json',
    kind: 'aware-consumer-evidence-redaction-report',
    version: 1,
    policySha256: digestD,
    scanner: 'trusted-redactor',
    scannerVersion: '1.0.0',
    outcome: 'PASS',
    artifacts: redactionArtifactDescriptors(manifest),
    secretFindings: 0,
    piiFindings: 0,
    productionDataFindings: 0
  };
  const findings = validateEvidenceArtifactPayload(artifact, payload, { manifest });
  assert.ok(hasFinding(findings, 'evidence.redaction_report_predates_artifact'));
});

test('X-001-U-228_redaction_report_binds_scanned_artifact_hash_and_size', () => {
  const manifest = platformManifest('ios').manifest;
  const artifact = manifest.artifacts.find((entry) => entry.id === 'redaction-report');
  const payload = {
    $schema: 'docs/schemas/evidence-redaction-report.v1.schema.json',
    kind: 'aware-consumer-evidence-redaction-report',
    version: 1,
    policySha256: digestD,
    scanner: 'trusted-redactor',
    scannerVersion: '1.0.0',
    outcome: 'PASS',
    artifacts: redactionArtifactDescriptors(manifest),
    secretFindings: 0,
    piiFindings: 0,
    productionDataFindings: 0
  };
  manifest.artifacts[0].bytes += 1;
  manifest.artifacts[0].sha256 = digestB;
  const findings = validateEvidenceArtifactPayload(artifact, payload, { manifest });
  assert.ok(hasFinding(findings, 'evidence.redaction_report_artifact_mismatch'));
});

test('X-001-U-224_platform_artifacts_cannot_reuse_common_paths', () => {
  const manifest = platformManifest('ios').manifest;
  manifest.artifacts[0].path = 'common/shared/result.json';
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.artifact_scope_path_mismatch'));
});

test('X-001-U-232_app_build_artifact_rejects_arbitrary_text_media', () => {
  const manifest = platformManifest('ios').manifest;
  manifest.artifacts.find((artifact) => artifact.kind === 'app-build').mediaType =
    'text/plain';
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.artifact_media_type_mismatch'));
});

test('X-001-U-233_fixture_artifact_rejects_arbitrary_text_media', () => {
  const manifest = platformManifest('ios').manifest;
  manifest.artifacts.find((artifact) => artifact.kind === 'fixture').mediaType =
    'text/plain';
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.artifact_media_type_mismatch'));
});

test('X-001-U-234_sanitization_report_rejects_arbitrary_text_media', () => {
  const manifest = platformManifest('ios').manifest;
  manifest.artifacts.push({
    id: 'sanitization-report',
    path: 'ios/device/sanitization.txt',
    kind: 'sanitization-report',
    mediaType: 'text/plain',
    bytes: 10,
    sha256: digestC,
    producedBy: 'ios-run',
    ledgerIds: ['R-001'],
    testIds: [],
    redaction: redaction()
  });
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.artifact_media_type_mismatch'));
});

test('X-001-U-246_visual_artifact_kind_requires_image_media_and_extension', () => {
  const manifest = platformManifest('ios').manifest;
  manifest.artifacts.push({
    id: 'visual-screenshot',
    path: 'ios/device/screenshot.json',
    kind: 'screenshot',
    mediaType: 'application/json',
    bytes: 10,
    sha256: digestC,
    producedBy: 'ios-run',
    ledgerIds: ['R-001'],
    testIds: [],
    redaction: redaction()
  });
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.artifact_media_type_mismatch'));
  assert.ok(hasFinding(findings, 'evidence.artifact_extension_mismatch'));
});

test('X-001-U-225_ios_target_rejects_android_os_and_device_identity', () => {
  const manifest = platformManifest('ios').manifest;
  manifest.target.osName = 'Android';
  manifest.target.deviceModel = 'Pixel 10';
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.constant_mismatch', '$.target.osName'));
  assert.ok(hasFinding(findings, 'evidence.ios_device_model_invalid'));
});

test('X-001-U-226_each_claimed_evidence_code_requires_a_test_in_that_layer', () => {
  const manifest = platformManifest('ios').manifest;
  manifest.claims[0].evidenceCodes = ['U', 'E'];
  manifest.executions[0].evidenceCodes = ['U', 'E'];
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.evidence_code_without_test_id'));
});

test('X-001-U-247_test_result_descriptor_ids_must_exactly_match_execution_and_payload', () => {
  const manifest = platformManifest('ios').manifest;
  const artifact = manifest.artifacts.find((entry) => entry.id === 'ios-result');
  artifact.testIds.push('R-001-U-999_fabricated');
  const manifestFindings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(manifestFindings, 'evidence.result_test_ids_mismatch'));
  const payload = {
    $schema: 'docs/schemas/evidence-test-result.v1.schema.json',
    kind: 'aware-consumer-evidence-test-result',
    version: 1,
    executionId: 'ios-run',
    outcome: 'PASS',
    exitCode: 0,
    testIds: ['R-001-U-201_ios'],
    evidenceCodes: ['U'],
    buildSha256: digestA
  };
  const payloadFindings = validateEvidenceArtifactPayload(artifact, payload, { manifest });
  assert.ok(hasFinding(payloadFindings, 'evidence.test_result_descriptor_ids_mismatch'));
});

test('X-001-U-248_performance_evidence_rejects_a_development_client_release_label', () => {
  const manifest = platformManifest('ios').manifest;
  manifest.claims[0].testIds = ['R-001-P-201_ios'];
  manifest.claims[0].evidenceCodes = ['P'];
  manifest.executions[0].testIds = ['R-001-P-201_ios'];
  manifest.executions[0].evidenceCodes = ['P'];
  manifest.artifacts[0].testIds = ['R-001-P-201_ios'];
  manifest.target.appBuild.configuration = 'release';
  manifest.target.appBuild.developmentClient = true;
  const findings = validateEvidenceManifest(manifest);
  assert.ok(hasFinding(findings, 'evidence.performance_not_release_build'));
});

test('X-001-U-235_self_consistent_test_labels_stay_blocked_without_runner_adapter', () => {
  const bundle = passBundle();
  const manifest = bundle.manifests[0].manifest;
  const fabricated = 'R-001-U-999_fabricated';
  manifest.claims[0].testIds = [fabricated];
  manifest.executions[0].testIds = [fabricated];
  manifest.artifacts[0].testIds = [fabricated];
  const findings = validateEvidenceBundleSemantics(bundle);
  assert.ok(hasFinding(findings, 'evidence.test_runner_adapter_unimplemented'));
});

test('X-001-U-236_protected_workflow_review_label_stays_adapter_blocked', () => {
  const findings = validateEvidenceBundleSemantics(passBundle());
  assert.ok(hasFinding(findings, 'evidence.review_provenance_adapter_unimplemented'));
});

test('X-001-U-237_source_lock_pass_label_stays_provisioning_adapter_blocked', () => {
  const findings = validateEvidenceBundleSemantics(passBundle());
  assert.ok(hasFinding(findings, 'evidence.source_provisioning_adapter_unimplemented'));
});

test('X-001-U-241_source_result_remains_portable_across_checkout_paths', () => {
  const bundle = passBundle();
  bundle.sourceLockResult.lockFilePath = '/producer/work/Aware-Consumer-Mobile/source-lock.json';
  const findings = validateEvidenceBundleSemantics(bundle);
  assert.equal(hasFinding(findings, 'evidence.source_lock_report_path_invalid'), false);
  assert.equal(
    hasFinding(findings, 'evidence.constant_mismatch', 'sourceLockResult.lockFilePath'),
    false
  );
});

test('X-001-U-238_release_exclusion_stays_blocked_without_typed_validator', () => {
  const findings = validateEvidenceBundleSemantics(deferralBundle());
  assert.ok(hasFinding(findings, 'evidence.release_exclusion_validator_unimplemented'));
});
