import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import {
  evaluatePhase0Exit,
  Phase0ExitError,
  verifyPhase0Exit
} from '../../scripts/verify-phase0-exit.mjs';
import { parseStrictJson } from '../../scripts/evidence/canonical-json.mjs';

const recordPath = new URL('../../docs/phase0-exit.json', import.meta.url);
const schemaPath = new URL('../../docs/schemas/phase0-exit.schema.json', import.meta.url);
const baselinePath = new URL('../../docs/phase0-baseline.json', import.meta.url);
const backendChecklistPath = new URL(
  '../../docs/backend-security-release-checklist.json',
  import.meta.url
);
const readinessPath = new URL('../../docs/PHASE_0_READINESS.md', import.meta.url);

const adrFiles = Object.freeze({
  'ADR-001': 'ADR-001-platform-baseline.md',
  'ADR-002': 'ADR-002-secure-session-storage.md',
  'ADR-003': 'ADR-003-cache-and-offline-policy.md',
  'ADR-004': 'ADR-004-assets-and-icons.md',
  'ADR-005': 'ADR-005-auth-provider-policy.md',
  'ADR-006': 'ADR-006-release-scope-fixtures-and-push.md',
  'ADR-007': 'ADR-007-backend-hardening-boundary.md',
  'ADR-008': 'ADR-008-navigation-and-access.md',
  'ADR-009': 'ADR-009-analytics-and-diagnostics.md',
  'ADR-010': 'ADR-010-platform-and-store-positioning.md'
});

async function fixture() {
  const [record, schema, baseline, backendChecklist, readinessDocument] = await Promise.all([
    readFile(recordPath, 'utf8').then(JSON.parse),
    readFile(schemaPath, 'utf8').then(JSON.parse),
    readFile(baselinePath, 'utf8').then(JSON.parse),
    readFile(backendChecklistPath, 'utf8').then(JSON.parse),
    readFile(readinessPath, 'utf8')
  ]);
  const adrDocuments = Object.fromEntries(
    await Promise.all(
      Object.entries(adrFiles).map(async ([id, filename]) => [
        id,
        await readFile(new URL(`../../docs/adr/${filename}`, import.meta.url), 'utf8')
      ])
    )
  );
  return {
    record,
    schema,
    baseline,
    backendChecklist,
    readinessDocument,
    adrDocuments,
    preparationResult: {
      ok: true,
      artifactValid: true,
      sourceLockVerified: true,
      contractRegistryVerified: true,
      contractReady: false,
      sourceLockFilePath: '/synthetic/source-lock.json',
      sourceLockFileSha256: 'a'.repeat(64)
    },
    toolchainResult: {
      ok: true,
      definitionValid: true,
      status: 'BLOCKED',
      phase0ToolchainBaselineReady: false,
      fullVerificationStatus: 'BLOCKED',
      artifactValid: true,
      localArtifactsVerified: true,
      independentlyReady: {
        node: true,
        npm: true,
        jdk: true,
        maestro: true
      },
      androidSdkReady: false,
      operatorBlocked: true,
      blockerKind: 'ANDROID_SDK_LICENSE_ACCEPTANCE_REQUIRED',
      androidComponentCount: 6
    },
    mode: 'full'
  };
}

async function expectFinding(run, expected) {
  let caught;
  try {
    await run();
  } catch (error) {
    caught = error;
  }
  assert.ok(caught instanceof Phase0ExitError, 'expected Phase0ExitError');
  assert.ok(
    caught.findings.some(
      (finding) =>
        finding.code === expected.code &&
        (!expected.path || finding.path === expected.path)
    ),
    `missing finding ${JSON.stringify(expected)} in ${JSON.stringify(caught.findings)}`
  );
}

function criterion(record, id) {
  return record.criteria.find((candidate) => candidate.id === id);
}

test('X-001-U-137_phase0_exit_full_evaluator_is_valid_but_currently_blocked', {
  skip: process.env.AWARE_CI_PORTABLE === '1'
}, async () => {
  const result = await verifyPhase0Exit();
  assert.equal(result.ok, true);
  assert.equal(result.evaluatorValid, true);
  assert.equal(result.phase0ExitReady, false);
  assert.equal(result.productionInvocationTrusted, true);
  assert.equal(result.status, 'BLOCKED');
  assert.equal(result.sourceLockVerified, true);
  assert.deepEqual(result.unmetCriteria, [
    'P0-EXIT-001',
    'P0-EXIT-004',
    'P0-EXIT-006',
    'P0-EXIT-007'
  ]);
  assert.equal(
    result.criteria.find((entry) => entry.id === 'P0-EXIT-003').satisfied,
    true
  );
  assert.match(result.sourceLockFileSha256, /^[0-9a-f]{64}$/);
  assert.equal(result.preparationSemanticLocksRemain, true);
  assert.equal(result.toolchainDefinitionValid, true);
  assert.equal(result.toolchainLocalArtifactsVerified, true);
  assert.equal(result.inputProvenance.length, 15);
  assert.equal(new Set(result.inputProvenance.map((entry) => entry.label)).size, 15);
  assert.deepEqual(result.inputProvenance.map((entry) => entry.label), [
    'phase0-exit-record',
    'phase0-exit-schema',
    'phase0-baseline',
    'backend-security-release-checklist',
    'phase0-readiness',
    ...Object.keys(adrFiles)
  ]);
  assert.ok(
    result.inputProvenance.every(
      (entry) =>
        entry.path.startsWith(new URL('../../', import.meta.url).pathname) &&
        /^[0-9a-f]{64}$/.test(entry.sha256)
    )
  );
});

test('X-001-U-138_phase0_exit_portable_mode_never_claims_source_or_exit_readiness', async () => {
  const result = await verifyPhase0Exit({ mode: 'portable' });
  assert.equal(result.ok, true);
  assert.equal(result.phase0ExitReady, false);
  assert.equal(result.productionInvocationTrusted, true);
  assert.equal(result.sourceLockVerified, false);
  assert.equal(result.fullVerificationStatus, 'BLOCKED');
  assert.equal(result.toolchainDefinitionValid, true);
  assert.equal(result.toolchainLocalArtifactsVerified, false);
  assert.equal(result.androidToolchainOperatorBlocked, true);
  assert.equal(result.inputProvenance.length, 15);
  assert.ok(
    result.inputProvenance.every((entry) => /^[0-9a-f]{64}$/.test(entry.sha256))
  );
  assert.deepEqual(result.unmetCriteria, [
    'P0-EXIT-001',
    'P0-EXIT-004',
    'P0-EXIT-005',
    'P0-EXIT-006',
    'P0-EXIT-007'
  ]);
  assert.deepEqual(
    result.criteria.map(({ id, satisfied }) => ({ id, satisfied })),
    [
      { id: 'P0-EXIT-001', satisfied: false },
      { id: 'P0-EXIT-002', satisfied: true },
      { id: 'P0-EXIT-003', satisfied: true },
      { id: 'P0-EXIT-004', satisfied: false },
      { id: 'P0-EXIT-005', satisfied: false },
      { id: 'P0-EXIT-006', satisfied: false },
      { id: 'P0-EXIT-007', satisfied: false }
    ]
  );
});

test('X-001-U-139_phase0_exit_rejects_unvalidated_synthetic_positive_transitions', async () => {
  const value = await fixture();
  for (const id of [
    'BL-P0-001',
    'BL-P0-002',
    'BL-P0-003',
    'BL-P0-004',
    'BL-P0-005',
    'BL-P0-008'
  ]) {
    value.baseline.blockers.find((blocker) => blocker.id === id).status = 'RESOLVED';
  }
  for (const id of ['ADR-005', 'ADR-006', 'ADR-008', 'ADR-010']) {
    value.adrDocuments[id] = value.adrDocuments[id].replace(
      /^- Status: Proposed[^\n]*$/m,
      '- Status: Accepted by synthetic exit-evaluator fixture'
    );
  }
  value.backendChecklist.namedBackendOwner = 'backend-owner';
  value.backendChecklist.separateAuthorization = {
    status: 'AUTHORIZED',
    reference: 'synthetic-operator-authorization'
  };
  value.backendChecklist.authorizedStagingRevision = 'synthetic-staging-revision';
  criterion(value.record, 'P0-EXIT-001').disposition = 'PASS';
  criterion(value.record, 'P0-EXIT-004').disposition = 'PASS';
  criterion(value.record, 'P0-EXIT-006').disposition = 'PASS';

  let caught;
  try {
    evaluatePhase0Exit(value);
  } catch (error) {
    caught = error;
  }
  assert.ok(caught instanceof Phase0ExitError);
  assert.deepEqual(
    new Set(caught.findings.map((finding) => finding.code)),
    new Set([
      'exit_record.identity_resolution_evidence_gate_unimplemented',
      'exit_record.decision_approval_evidence_gate_unimplemented',
      'exit_record.backend_ownership_evidence_gate_unimplemented'
    ])
  );
});

test('X-001-U-140_phase0_exit_rejects_a_false_identity_pass', async () => {
  const value = await fixture();
  criterion(value.record, 'P0-EXIT-001').disposition = 'PASS';
  await expectFinding(() => evaluatePhase0Exit(value), {
    code: 'exit_record.disposition_stale',
    path: 'criteria.P0-EXIT-001.disposition'
  });
});

test('X-001-U-141_phase0_exit_rejects_a_false_decision_pass', async () => {
  const value = await fixture();
  criterion(value.record, 'P0-EXIT-004').disposition = 'PASS';
  await expectFinding(() => evaluatePhase0Exit(value), {
    code: 'exit_record.disposition_stale',
    path: 'criteria.P0-EXIT-004.disposition'
  });
});

test('X-001-U-142_phase0_exit_rejects_an_unsubstantiated_operator_platform_blocker', async () => {
  const value = await fixture();
  const ios = criterion(value.record, 'P0-EXIT-002');
  ios.externalBlockerKind = null;
  await expectFinding(() => evaluatePhase0Exit(value), {
    code: 'exit_record.operator_blocker_unsubstantiated',
    path: 'criteria.P0-EXIT-002'
  });
});

test('X-001-U-143_phase0_exit_rejects_criterion_inventory_drift', async () => {
  const value = await fixture();
  value.record.criteria = value.record.criteria.filter(
    (candidate) => candidate.id !== 'P0-EXIT-006'
  );
  await expectFinding(() => evaluatePhase0Exit(value), {
    code: 'exit_record.criterion_missing',
    path: 'criteria.P0-EXIT-006'
  });
});

test('X-001-U-144_phase0_exit_rejects_backend_ownership_claim_without_machine_state', async () => {
  const value = await fixture();
  criterion(value.record, 'P0-EXIT-006').disposition = 'PASS';
  await expectFinding(() => evaluatePhase0Exit(value), {
    code: 'exit_record.disposition_stale',
    path: 'criteria.P0-EXIT-006.disposition'
  });
});

test('X-001-U-145_phase0_exit_production_wrapper_rejects_input_or_verifier_overrides', async () => {
  await expectFinding(
    () => verifyPhase0Exit({ recordPath: '/tmp/untrusted-phase0-exit.json' }),
    {
      code: 'exit_record.production_override_forbidden',
      path: 'options.recordPath'
    }
  );
});

test('X-001-U-146_phase0_exit_rejects_the_wrong_android_operator_blocker_kind', async () => {
  const value = await fixture();
  const android = criterion(value.record, 'P0-EXIT-003');
  android.externalBlockerKind = 'PHYSICAL_DEVICE_REQUIRED';
  await expectFinding(() => evaluatePhase0Exit(value), {
    code: 'exit_record.operator_blocker_unsubstantiated',
    path: 'criteria.P0-EXIT-003'
  });
});

test('X-001-U-147_phase0_exit_reports_canonical_source_lock_provenance', async () => {
  const result = await verifyPhase0Exit({ mode: 'portable' });
  assert.match(result.sourceLockFilePath, /\/source-lock\.json$/);
  assert.match(result.sourceLockFileSha256, /^[0-9a-f]{64}$/);
});

test('X-001-U-148_phase0_exit_rejects_unverified_platform_runnable_claims', async () => {
  const value = await fixture();
  const android = criterion(value.record, 'P0-EXIT-003');
  android.disposition = 'RUNNABLE';
  android.externalBlockerKind = null;
  await expectFinding(() => evaluatePhase0Exit(value), {
    code: 'exit_record.platform_runnable_evidence_gate_unimplemented',
    path: 'criteria.P0-EXIT-003.evidence'
  });
});

test('X-001-U-149_phase0_exit_rejects_owner_substring_attestation', async () => {
  const value = await fixture();
  criterion(value.record, 'P0-EXIT-002').owner = 'not-an-operator-attestation';
  await expectFinding(() => evaluatePhase0Exit(value), {
    code: 'exit_record.operator_blocker_unsubstantiated',
    path: 'criteria.P0-EXIT-002'
  });
});

test('X-001-U-150_phase0_exit_rejects_fabricated_operator_blocker_evidence', async () => {
  const value = await fixture();
  criterion(value.record, 'P0-EXIT-003').evidence = ['fabricated'];
  await expectFinding(() => evaluatePhase0Exit(value), {
    code: 'exit_record.operator_blocker_unsubstantiated',
    path: 'criteria.P0-EXIT-003'
  });
});

test('X-001-U-151_phase0_exit_rejects_non_plain_production_options', async () => {
  await assert.rejects(
    () => verifyPhase0Exit(Object.create({ mode: 'portable' })),
    /plain options object/
  );
});

test('X-001-U-152_strict_json_keeps_proto_as_an_own_data_property', () => {
  const value = parseStrictJson('{"__proto__":{"injected":true}}');
  assert.equal(Object.hasOwn(value, '__proto__'), true);
  assert.equal(value.__proto__.injected, true);
  assert.equal(Object.getPrototypeOf(value), Object.prototype);
  assert.equal({}.injected, undefined);
});

test('X-001-U-153_phase0_exit_rejects_impossible_or_unreviewed_snapshot_dates', async () => {
  const value = await fixture();
  value.record.evaluatedAt = '2026-02-31';
  await expectFinding(() => evaluatePhase0Exit(value), {
    code: 'exit_record.evaluated_at_drift',
    path: 'evaluatedAt'
  });
});

test('X-001-U-154_phase0_exit_core_results_are_never_trusted_production_results', async () => {
  const value = await fixture();
  const result = evaluatePhase0Exit(value);
  assert.equal(result.productionInvocationTrusted, false);
  assert.equal(result.phase0ExitReady, false);
  assert.equal(result.fullVerificationStatus, 'BLOCKED');
});

test('X-001-U-155_phase0_exit_rejects_fabricated_android_toolchain_results', async () => {
  const value = await fixture();
  value.toolchainResult.blockerKind = 'FABRICATED';
  await expectFinding(() => evaluatePhase0Exit(value), {
    code: 'exit_record.toolchain_result_untrusted',
    path: 'criteria.P0-EXIT-003'
  });
});

test('X-001-U-157_phase0_exit_schema_rejects_proto_as_an_additional_field', async () => {
  const value = await fixture();
  Object.defineProperty(value.record, '__proto__', {
    value: { injected: true },
    enumerable: true,
    configurable: true,
    writable: true
  });
  await expectFinding(() => evaluatePhase0Exit(value), {
    code: 'exit_record.schema.additional_property',
    path: '$.__proto__'
  });
});

test('X-001-U-158_phase0_exit_rejects_readiness_evidence_drift', async () => {
  const value = await fixture();
  value.readinessDocument += '\nContradictory unreviewed platform claim.\n';
  await expectFinding(() => evaluatePhase0Exit(value), {
    code: 'exit_record.readiness_evidence_drift',
    path: 'criteria.P0-EXIT-002.evidence'
  });
});

test('X-001-U-159_phase0_exit_schema_rejects_non_scalar_external_blocker_kind', async () => {
  const value = await fixture();
  criterion(value.record, 'P0-EXIT-001').externalBlockerKind = { fabricated: true };
  await expectFinding(() => evaluatePhase0Exit(value), {
    code: 'exit_record.schema.enum',
    path: '$.criteria[0].externalBlockerKind'
  });
});

test('X-001-U-160_phase0_exit_rejects_a_false_design_contract_pass', async () => {
  const value = await fixture();
  criterion(value.record, 'P0-EXIT-007').disposition = 'PASS';
  await expectFinding(() => evaluatePhase0Exit(value), {
    code: 'exit_record.disposition_stale',
    path: 'criteria.P0-EXIT-007.disposition'
  });
});
