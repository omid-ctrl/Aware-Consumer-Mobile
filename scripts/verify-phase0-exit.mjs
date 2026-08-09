#!/usr/bin/env node

import { createHash } from 'node:crypto';
import { lstat, readFile, realpath } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { TextDecoder } from 'node:util';
import { fileURLToPath } from 'node:url';

import { validateLedgerSchema } from './verify-parity-ledger.mjs';
import { verifyPhase0Baseline } from './verify-phase0-baseline.mjs';
import { readStrictJson } from './evidence/canonical-json.mjs';
import { verifyPhase0Toolchains } from './toolchains/verify-phase0-toolchains.mjs';

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(scriptDirectory, '..');

const defaultPaths = Object.freeze({
  recordPath: resolve(repositoryRoot, 'docs/phase0-exit.json'),
  schemaPath: resolve(repositoryRoot, 'docs/schemas/phase0-exit.schema.json'),
  baselinePath: resolve(repositoryRoot, 'docs/phase0-baseline.json'),
  backendChecklistPath: resolve(
    repositoryRoot,
    'docs/backend-security-release-checklist.json'
  ),
  readinessPath: resolve(repositoryRoot, 'docs/PHASE_0_READINESS.md'),
  adrDirectoryPath: resolve(repositoryRoot, 'docs/adr')
});

const expectedReadinessSha256 =
  '3fa54275db974c35a8d5b764bb9679c752e8bf202d072a2f8361f582df69277e';

const adrFiles = Object.freeze([
  ['ADR-001', 'ADR-001-platform-baseline.md'],
  ['ADR-002', 'ADR-002-secure-session-storage.md'],
  ['ADR-003', 'ADR-003-cache-and-offline-policy.md'],
  ['ADR-004', 'ADR-004-assets-and-icons.md'],
  ['ADR-005', 'ADR-005-auth-provider-policy.md'],
  ['ADR-006', 'ADR-006-release-scope-fixtures-and-push.md'],
  ['ADR-007', 'ADR-007-backend-hardening-boundary.md'],
  ['ADR-008', 'ADR-008-navigation-and-access.md'],
  ['ADR-009', 'ADR-009-analytics-and-diagnostics.md'],
  ['ADR-010', 'ADR-010-platform-and-store-positioning.md']
]);

const expectedCriteria = Object.freeze([
  {
    id: 'P0-EXIT-001',
    area: 'identity-accounts-environments',
    blockerIds: [
      'BL-P0-001',
      'BL-P0-002',
      'BL-P0-003',
      'BL-P0-004',
      'BL-P0-005',
      'BL-P0-008'
    ]
  },
  {
    id: 'P0-EXIT-002',
    area: 'ios-platform-path',
    blockerIds: ['BL-P0-009'],
    operatorBlockerKind: 'INTERACTIVE_XCODE_INSTALL_OR_LICENSE',
    operatorOwner: 'operator',
    operatorEvidence: [
      'docs/PHASE_0_READINESS.md records Apple Command Line Tools only, no full Xcode application, no iOS SDK, and no simulator runtime.'
    ],
    operatorNextAction:
      'Operator completes the full Xcode install, license/first-launch flow, and one supported simulator runtime.'
  },
  {
    id: 'P0-EXIT-003',
    area: 'android-platform-path',
    blockerIds: ['BL-P0-009'],
    operatorBlockerKind: 'ANDROID_SDK_LICENSE_ACCEPTANCE_REQUIRED',
    operatorOwner: 'operator-and-mobile-primary',
    operatorEvidence: [
      'Pinned Node 22.23.1, npm 10.9.8, Temurin JDK 17.0.19+10, and Maestro 2.6.1 archives were checksum-verified and their exact binaries ran from ignored artifacts/toolchains paths.',
      'Android command-line tools, API 36 platform/build tools, emulator, AVD, and adb remain absent because the operator has not accepted the Android SDK license terms; no direct-download or sdkmanager license prompt was bypassed.'
    ],
    operatorNextAction:
      'Operator reviews and accepts the Android SDK license terms; mobile-primary then installs the pinned command-line tools, API 36 platform/build-tools/emulator, creates one supported AVD, and verifies adb without writing outside the mobile workspace or a system temporary directory.'
  },
  {
    id: 'P0-EXIT-004',
    area: 'architecture-decisions',
    blockerIds: ['BL-P0-010']
  },
  {
    id: 'P0-EXIT-005',
    area: 'immutable-source-baseline',
    blockerIds: []
  },
  {
    id: 'P0-EXIT-006',
    area: 'backend-security-ownership',
    blockerIds: ['BL-P0-007']
  },
  {
    id: 'P0-EXIT-007',
    area: 'design-contract-baselines',
    blockerIds: ['BL-P0-004', 'BL-P0-006', 'BL-P0-007']
  }
]);

const acceptedPlatformDispositions = new Set(['RUNNABLE', 'OPERATOR_BLOCKED']);
const productionInvocationToken = Symbol('phase0-exit-production-invocation');

export class Phase0ExitError extends Error {
  constructor(findings) {
    super('Phase 0 exit verification failed');
    this.name = 'Phase0ExitError';
    this.findings = findings;
  }
}

function addFinding(findings, code, path, message, details = {}) {
  findings.push({ code, path, message, ...details });
}

function list(value) {
  return Array.isArray(value) ? value : [];
}

function statusClass(markdown) {
  if (typeof markdown !== 'string') return 'MISSING';
  const match = markdown.match(/^- Status:\s*(.+)$/m);
  if (!match) return 'MISSING';
  if (/^Accepted\b/.test(match[1])) return 'Accepted';
  if (/^Proposed\b/.test(match[1])) return 'Proposed';
  return 'UNKNOWN';
}

function sameStringList(actual, expected) {
  return JSON.stringify(actual) === JSON.stringify(expected);
}

function validateCriterionInventory(record, findings) {
  if (record?.evaluatedAt !== '2026-08-09') {
    addFinding(
      findings,
      'exit_record.evaluated_at_drift',
      'evaluatedAt',
      'The reviewed Phase 0 exit snapshot date changed without a versioned transition',
      { expected: '2026-08-09', actual: record?.evaluatedAt }
    );
  }
  const criteria = list(record?.criteria);
  const seen = new Set();
  for (const criterion of criteria) {
    if (seen.has(criterion?.id)) {
      addFinding(
        findings,
        'exit_record.criterion_duplicate',
        `criteria.${criterion?.id}`,
        'Every Phase 0 exit criterion must occur exactly once'
      );
    }
    seen.add(criterion?.id);
  }
  for (const expected of expectedCriteria) {
    const criterion = criteria.find((candidate) => candidate?.id === expected.id);
    if (!criterion) {
      addFinding(
        findings,
        'exit_record.criterion_missing',
        `criteria.${expected.id}`,
        `Phase 0 exit record is missing ${expected.id}`
      );
      continue;
    }
    if (criterion.area !== expected.area) {
      addFinding(
        findings,
        'exit_record.area_drift',
        `criteria.${expected.id}.area`,
        'Phase 0 exit criterion area changed',
        { expected: expected.area, actual: criterion.area }
      );
    }
    if (!sameStringList(criterion.blockerIds, expected.blockerIds)) {
      addFinding(
        findings,
        'exit_record.blocker_mapping_drift',
        `criteria.${expected.id}.blockerIds`,
        'Phase 0 exit criterion blocker mapping changed',
        { expected: expected.blockerIds, actual: criterion.blockerIds }
      );
    }
  }
  for (const criterion of criteria) {
    if (!expectedCriteria.some((expected) => expected.id === criterion?.id)) {
      addFinding(
        findings,
        'exit_record.criterion_unexpected',
        `criteria.${criterion?.id}`,
        `Phase 0 exit record contains ungoverned criterion ${criterion?.id}`
      );
    }
  }
}

function blockerMap(baseline) {
  return new Map(list(baseline?.blockers).map((blocker) => [blocker?.id, blocker]));
}

function criterionById(record, id) {
  return list(record?.criteria).find((criterion) => criterion?.id === id);
}

function platformCriterionSatisfied(criterion, expected, findings) {
  if (!acceptedPlatformDispositions.has(criterion?.disposition)) return false;
  if (criterion.disposition === 'RUNNABLE') {
    if (criterion.externalBlockerKind !== null) {
      addFinding(
        findings,
        'exit_record.runnable_has_external_blocker',
        `criteria.${criterion.id}.externalBlockerKind`,
        'A runnable platform path cannot also claim an external blocker'
      );
      return false;
    }
    addFinding(
      findings,
      'exit_record.platform_runnable_evidence_gate_unimplemented',
      `criteria.${criterion.id}.evidence`,
      'RUNNABLE remains blocked until a versioned platform-specific toolchain/build evidence validator is implemented'
    );
    return false;
  }
  if (
    criterion.externalBlockerKind === null ||
    criterion.externalBlockerKind !== expected.operatorBlockerKind ||
    criterion.owner !== expected.operatorOwner ||
    !sameStringList(criterion.evidence, expected.operatorEvidence) ||
    criterion.smallestNextAction !== expected.operatorNextAction
  ) {
    addFinding(
      findings,
      'exit_record.operator_blocker_unsubstantiated',
      `criteria.${criterion.id}`,
      'An OPERATOR_BLOCKED platform path requires its exact governed external blocker kind and operator ownership',
      {
        expected: {
          externalBlockerKind: expected.operatorBlockerKind,
          owner: expected.operatorOwner,
          evidence: expected.operatorEvidence,
          smallestNextAction: expected.operatorNextAction
        },
        actual: {
          externalBlockerKind: criterion.externalBlockerKind,
          owner: criterion.owner,
          evidence: criterion.evidence,
          smallestNextAction: criterion.smallestNextAction
        }
      }
    );
    return false;
  }
  return true;
}

function validateReadinessEvidence(readinessDocument, findings) {
  const actualSha256 =
    typeof readinessDocument === 'string'
      ? createHash('sha256').update(Buffer.from(readinessDocument, 'utf8')).digest('hex')
      : null;
  if (actualSha256 !== expectedReadinessSha256) {
    addFinding(
      findings,
      'exit_record.readiness_evidence_drift',
      'criteria.P0-EXIT-002.evidence',
      'The governed iOS operator-blocked claim must remain bound to the reviewed Phase 0 readiness snapshot',
      { expected: expectedReadinessSha256, actual: actualSha256 }
    );
  }
}

function toolchainResultTrusted(toolchainResult, mode, findings) {
  const commonValid =
    toolchainResult?.ok === true &&
    toolchainResult?.definitionValid === true &&
    toolchainResult?.status === 'BLOCKED' &&
    toolchainResult?.phase0ToolchainBaselineReady === false &&
    toolchainResult?.fullVerificationStatus === 'BLOCKED' &&
    toolchainResult?.androidSdkReady === false &&
    toolchainResult?.operatorBlocked === true &&
    toolchainResult?.blockerKind === 'ANDROID_SDK_LICENSE_ACCEPTANCE_REQUIRED' &&
    toolchainResult?.androidComponentCount === 6;
  const readiness = toolchainResult?.independentlyReady;
  const modeValid =
    mode === 'full'
      ? toolchainResult?.artifactValid === true &&
        toolchainResult?.localArtifactsVerified === true &&
        readiness?.node === true &&
        readiness?.npm === true &&
        readiness?.jdk === true &&
        readiness?.maestro === true
      : toolchainResult?.artifactValid === null &&
        toolchainResult?.localArtifactsVerified === false &&
        readiness?.node === false &&
        readiness?.npm === false &&
        readiness?.jdk === false &&
        readiness?.maestro === false;
  if (!commonValid || !modeValid) {
    addFinding(
      findings,
      'exit_record.toolchain_result_untrusted',
      'criteria.P0-EXIT-003',
      'The Android operator prerequisite must be backed by the exact fail-closed toolchain verifier result for this mode'
    );
    return false;
  }
  return true;
}

export function evaluatePhase0Exit({
  record,
  schema,
  baseline,
  adrDocuments,
  backendChecklist,
  readinessDocument,
  preparationResult,
  toolchainResult,
  mode = 'full',
  productionToken = null
}) {
  if (mode !== 'full' && mode !== 'portable') {
    throw new TypeError(`Unknown Phase 0 exit mode: ${mode}`);
  }
  const findings = validateLedgerSchema(record, schema).map((finding) => ({
    ...finding,
    code: `exit_record.${finding.code}`
  }));
  validateCriterionInventory(record, findings);

  const blockers = blockerMap(baseline);
  for (const expected of expectedCriteria) {
    for (const id of expected.blockerIds) {
      if (!blockers.has(id)) {
        addFinding(
          findings,
          'exit_record.blocker_missing_from_baseline',
          `criteria.${expected.id}.blockerIds`,
          `Mapped blocker ${id} is absent from the Phase 0 baseline`,
          { actual: id }
        );
      }
    }
  }

  const identityCriterion = criterionById(record, 'P0-EXIT-001');
  const identitySatisfied = expectedCriteria[0].blockerIds.every(
    (id) => blockers.get(id)?.status === 'RESOLVED'
  );
  const expectedIdentityDisposition = identitySatisfied ? 'PASS' : 'BLOCKED';
  if (identityCriterion?.disposition !== expectedIdentityDisposition) {
    addFinding(
      findings,
      'exit_record.disposition_stale',
      'criteria.P0-EXIT-001.disposition',
      'Identity/account/environment disposition does not match mapped blocker state',
      { expected: expectedIdentityDisposition, actual: identityCriterion?.disposition }
    );
  }
  if (identitySatisfied) {
    addFinding(
      findings,
      'exit_record.identity_resolution_evidence_gate_unimplemented',
      'criteria.P0-EXIT-001',
      'Resolved identity/account/environment blockers remain rejected until a versioned authorization and closure-evidence schema is implemented'
    );
  }

  const adrStatuses = Object.fromEntries(
    adrFiles.map(([id]) => [id, statusClass(adrDocuments?.[id])])
  );
  const decisionsSatisfied = Object.values(adrStatuses).every((status) => status === 'Accepted');
  const decisionCriterion = criterionById(record, 'P0-EXIT-004');
  const expectedDecisionDisposition = decisionsSatisfied ? 'PASS' : 'BLOCKED';
  if (decisionCriterion?.disposition !== expectedDecisionDisposition) {
    addFinding(
      findings,
      'exit_record.disposition_stale',
      'criteria.P0-EXIT-004.disposition',
      'Architecture-decision disposition does not match ADR document status',
      { expected: expectedDecisionDisposition, actual: decisionCriterion?.disposition }
    );
  }
  if (decisionsSatisfied) {
    addFinding(
      findings,
      'exit_record.decision_approval_evidence_gate_unimplemented',
      'criteria.P0-EXIT-004',
      'An all-Accepted decision transition remains rejected until versioned operator approval provenance is implemented'
    );
  }

  const securityOwnershipSatisfied =
    typeof backendChecklist?.namedBackendOwner === 'string' &&
    backendChecklist.namedBackendOwner.trim().length > 0 &&
    backendChecklist?.separateAuthorization?.status === 'AUTHORIZED' &&
    typeof backendChecklist?.separateAuthorization?.reference === 'string' &&
    backendChecklist.separateAuthorization.reference.trim().length > 0 &&
    typeof backendChecklist?.authorizedStagingRevision === 'string' &&
    backendChecklist.authorizedStagingRevision.trim().length > 0;
  const securityCriterion = criterionById(record, 'P0-EXIT-006');
  const expectedSecurityDisposition = securityOwnershipSatisfied ? 'PASS' : 'BLOCKED';
  if (securityCriterion?.disposition !== expectedSecurityDisposition) {
    addFinding(
      findings,
      'exit_record.disposition_stale',
      'criteria.P0-EXIT-006.disposition',
      'Backend-security ownership disposition does not match the machine checklist',
      { expected: expectedSecurityDisposition, actual: securityCriterion?.disposition }
    );
  }
  if (securityOwnershipSatisfied) {
    addFinding(
      findings,
      'exit_record.backend_ownership_evidence_gate_unimplemented',
      'criteria.P0-EXIT-006',
      'Backend ownership remains rejected until top-level and per-row authorization, revision, owner, and closure provenance are versioned and validated consistently'
    );
  }

  const iosCriterion = criterionById(record, 'P0-EXIT-002');
  const androidCriterion = criterionById(record, 'P0-EXIT-003');
  validateReadinessEvidence(readinessDocument, findings);
  const iosSatisfied = platformCriterionSatisfied(
    iosCriterion,
    expectedCriteria[1],
    findings
  );
  const androidSatisfied = platformCriterionSatisfied(
    androidCriterion,
    expectedCriteria[2],
    findings
  );
  const toolchainTrusted = toolchainResultTrusted(toolchainResult, mode, findings);
  const fullSourceVerified =
    mode === 'full' &&
    preparationResult?.artifactValid === true &&
    preparationResult?.sourceLockVerified === true &&
    preparationResult?.ok === true;
  const sourceCriterion = criterionById(record, 'P0-EXIT-005');
  if (sourceCriterion?.disposition !== 'PASS') {
    addFinding(
      findings,
      'exit_record.source_disposition_invalid',
      'criteria.P0-EXIT-005.disposition',
      'The recorded immutable-source criterion must remain PASS only while the live verifier confirms it',
      { expected: 'PASS', actual: sourceCriterion?.disposition }
    );
  }


  const designContractCriterion = criterionById(record, 'P0-EXIT-007');
  const visualBaselines = list(baseline?.visualBaselines);
  const contractFixtures = list(baseline?.contractFixtures);
  const designContractSatisfied =
    visualBaselines.length === 23 &&
    visualBaselines.every((visual) => visual?.status === 'READY') &&
    contractFixtures.length === 6 &&
    contractFixtures.every((fixture) => fixture?.status === 'READY') &&
    preparationResult?.contractRegistryVerified === true &&
    preparationResult?.contractReady === true;
  const expectedDesignContractDisposition = designContractSatisfied ? 'PASS' : 'BLOCKED';
  if (designContractCriterion?.disposition !== expectedDesignContractDisposition) {
    addFinding(
      findings,
      'exit_record.disposition_stale',
      'criteria.P0-EXIT-007.disposition',
      'Design and contract baseline disposition does not match validated visual and contract evidence state',
      {
        expected: expectedDesignContractDisposition,
        actual: designContractCriterion?.disposition
      }
    );
  }
  if (designContractSatisfied) {
    addFinding(
      findings,
      'exit_record.design_contract_evidence_gate_unimplemented',
      'criteria.P0-EXIT-007',
      'Design and contract baseline completion remains rejected until versioned semantic fixture, manifest, sanitization, and deployed-contract validation is implemented'
    );
  }

  if (findings.length > 0) throw new Phase0ExitError(findings);

  const criteria = [
    {
      id: 'P0-EXIT-001',
      area: identityCriterion.area,
      disposition: identityCriterion.disposition,
      satisfied: identitySatisfied
    },
    {
      id: 'P0-EXIT-002',
      area: iosCriterion.area,
      disposition: iosCriterion.disposition,
      satisfied: iosSatisfied
    },
    {
      id: 'P0-EXIT-003',
      area: androidCriterion.area,
      disposition: androidCriterion.disposition,
      satisfied: androidSatisfied && toolchainTrusted
    },
    {
      id: 'P0-EXIT-004',
      area: decisionCriterion.area,
      disposition: decisionCriterion.disposition,
      satisfied: decisionsSatisfied,
      proposedAdrs: Object.entries(adrStatuses)
        .filter(([, status]) => status !== 'Accepted')
        .map(([id]) => id)
    },
    {
      id: 'P0-EXIT-005',
      area: sourceCriterion.area,
      disposition: sourceCriterion.disposition,
      satisfied: fullSourceVerified
    },
    {
      id: 'P0-EXIT-006',
      area: securityCriterion.area,
      disposition: securityCriterion.disposition,
      satisfied: securityOwnershipSatisfied
    },
    {
      id: 'P0-EXIT-007',
      area: designContractCriterion.area,
      disposition: designContractCriterion.disposition,
      satisfied: designContractSatisfied,
      visualBaselineReadyCount: visualBaselines.filter(
        (visual) => visual?.status === 'READY'
      ).length,
      contractFixtureReadyCount: contractFixtures.filter(
        (fixture) => fixture?.status === 'READY'
      ).length,
      contractRegistryReady: preparationResult?.contractReady === true
    }
  ];
  const modeledPhase0ExitReady = criteria.every((criterion) => criterion.satisfied);
  const productionInvocationTrusted = productionToken === productionInvocationToken;
  const phase0ExitReady = modeledPhase0ExitReady && productionInvocationTrusted;
  return {
    ok: true,
    evaluatorValid: true,
    phase0ExitReady,
    modeledPhase0ExitReady,
    productionInvocationTrusted,
    status: phase0ExitReady ? 'READY' : 'BLOCKED',
    mode,
    criteria,
    unmetCriteria: criteria
      .filter((criterion) => !criterion.satisfied)
      .map((criterion) => criterion.id),
    preparationArtifactValid: preparationResult?.artifactValid === true,
    preparationSemanticLocksRemain: true,
    toolchainDefinitionValid: toolchainResult?.definitionValid === true,
    toolchainLocalArtifactsVerified: toolchainResult?.localArtifactsVerified === true,
    androidToolchainOperatorBlocked:
      toolchainResult?.operatorBlocked === true &&
      toolchainResult?.blockerKind === 'ANDROID_SDK_LICENSE_ACCEPTANCE_REQUIRED',
    sourceLockVerified: fullSourceVerified,
    sourceLockFilePath: preparationResult?.sourceLockFilePath ?? null,
    sourceLockFileSha256: preparationResult?.sourceLockFileSha256 ?? null,
    fullVerificationStatus: phase0ExitReady ? 'PASS' : 'BLOCKED'
  };
}

function pathInside(candidatePath, rootPath) {
  const fromRoot = relative(rootPath, candidatePath);
  return (
    fromRoot === '' ||
    (!fromRoot.startsWith(`..${sep}`) && fromRoot !== '..' && !isAbsolute(fromRoot))
  );
}

async function inspectTrustedInput(path, label, kind) {
  try {
    const rootStats = await lstat(repositoryRoot);
    if (rootStats.isSymbolicLink() || !rootStats.isDirectory()) {
      throw new Error('repository root is not a non-symlink directory');
    }
    const rootRealPath = await realpath(repositoryRoot);
    const relativePath = relative(repositoryRoot, path);
    if (
      relativePath === '' ||
      relativePath === '..' ||
      relativePath.startsWith(`..${sep}`) ||
      isAbsolute(relativePath)
    ) {
      throw new Error('input path is outside the canonical repository root');
    }
    let currentPath = repositoryRoot;
    let finalStats;
    for (const segment of relativePath.split(sep)) {
      currentPath = resolve(currentPath, segment);
      finalStats = await lstat(currentPath);
      if (finalStats.isSymbolicLink()) {
        throw new Error(`symbolic-link path component: ${segment}`);
      }
    }
    if (!finalStats?.isFile()) throw new Error('input is not a regular file');
    const realPath = await realpath(currentPath);
    if (!pathInside(realPath, rootRealPath)) {
      throw new Error('input realpath escapes the canonical repository root');
    }

    let bytes;
    let value;
    if (kind === 'json') {
      ({ bytes, value } = await readStrictJson(realPath));
    } else {
      bytes = await readFile(realPath);
      value = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      if (value.charCodeAt(0) === 0xfeff) {
        throw new Error('UTF-8 text input must not contain a byte-order mark');
      }
    }
    return {
      label,
      path: realPath,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      value
    };
  } catch (error) {
    throw new Phase0ExitError([
      {
        code: 'exit_record.input_untrusted',
        path: label,
        message: 'Phase 0 exit production inputs must be non-symlink regular UTF-8 files under the canonical repository root',
        cause: error?.code ?? error?.message
      }
    ]);
  }
}

export async function verifyPhase0Exit(options = {}) {
  if (
    !options ||
    typeof options !== 'object' ||
    Array.isArray(options) ||
    (Object.getPrototypeOf(options) !== Object.prototype &&
      Object.getPrototypeOf(options) !== null)
  ) {
    throw new TypeError('Phase 0 exit options must be a plain options object');
  }
  const overrideKeys = Reflect.ownKeys(options).filter((key) => key !== 'mode');
  if (overrideKeys.length > 0) {
    throw new Phase0ExitError(
      overrideKeys.map((key) => ({
        code: 'exit_record.production_override_forbidden',
        path: `options.${String(key)}`,
        message: 'The production Phase 0 exit wrapper accepts only mode'
      }))
    );
  }
  const mode = Object.hasOwn(options, 'mode') ? options.mode : 'full';
  const [
    recordInput,
    schemaInput,
    baselineInput,
    backendChecklistInput,
    readinessInput,
    preparationResult,
    toolchainResult,
    adrInputs
  ] =
    await Promise.all([
      inspectTrustedInput(defaultPaths.recordPath, 'phase0-exit-record', 'json'),
      inspectTrustedInput(defaultPaths.schemaPath, 'phase0-exit-schema', 'json'),
      inspectTrustedInput(defaultPaths.baselinePath, 'phase0-baseline', 'json'),
      inspectTrustedInput(
        defaultPaths.backendChecklistPath,
        'backend-security-release-checklist',
        'json'
      ),
      inspectTrustedInput(defaultPaths.readinessPath, 'phase0-readiness', 'text'),
      verifyPhase0Baseline({ mode }),
      verifyPhase0Toolchains({ mode }),
      Promise.all(
        adrFiles.map(async ([id, filename]) =>
          inspectTrustedInput(
            resolve(defaultPaths.adrDirectoryPath, filename),
            id,
            'text'
          )
        )
      )
    ]);
  const result = evaluatePhase0Exit({
    record: recordInput.value,
    schema: schemaInput.value,
    baseline: baselineInput.value,
    backendChecklist: backendChecklistInput.value,
    readinessDocument: readinessInput.value,
    preparationResult,
    toolchainResult,
    adrDocuments: Object.fromEntries(
      adrInputs.map((input) => [input.label, input.value])
    ),
    mode,
    productionToken: productionInvocationToken
  });
  return {
    ...result,
    inputProvenance: [
      recordInput,
      schemaInput,
      baselineInput,
      backendChecklistInput,
      readinessInput,
      ...adrInputs
    ].map(({ label, path, sha256 }) => ({ label, path, sha256 }))
  };
}

function parseArguments(argv) {
  const options = { mode: 'full' };
  for (const argument of argv) {
    if (argument === '--portable') options.mode = 'portable';
    else throw new TypeError(`Unknown argument: ${argument}`);
  }
  return options;
}

async function main() {
  try {
    const result = await verifyPhase0Exit(parseArguments(process.argv.slice(2)));
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } catch (error) {
    if (error instanceof Phase0ExitError) {
      process.stderr.write(
        `${JSON.stringify({ ok: false, status: 'INVALID', findings: error.findings }, null, 2)}\n`
      );
      process.exitCode = 1;
      return;
    }
    throw error;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
