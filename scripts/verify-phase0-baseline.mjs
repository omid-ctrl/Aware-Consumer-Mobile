#!/usr/bin/env node

import { createHash } from 'node:crypto';
import { lstat, open, readFile, realpath } from 'node:fs/promises';
import { dirname, isAbsolute, normalize, posix, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  validateLedgerSchema,
  verifyParityLedger
} from './verify-parity-ledger.mjs';
import {
  loadSourceLock,
  verifySourceLockDefinition,
  verifySourceLock
} from './verify-source-lock.mjs';
import { verifyContractEvidence } from './contracts/verify-contract-evidence.mjs';
import { verifyEvidenceReadiness } from './evidence/verify-evidence-readiness.mjs';

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(scriptDirectory, '..');

const defaultPaths = Object.freeze({
  baselinePath: resolve(repositoryRoot, 'docs/phase0-baseline.json'),
  baselineSchemaPath: resolve(repositoryRoot, 'docs/schemas/phase0-baseline.schema.json'),
  ledgerMarkdownPath: resolve(repositoryRoot, 'docs/PARITY_LEDGER.md'),
  machineLedgerPath: resolve(repositoryRoot, 'docs/parity-ledger.json'),
  paritySchemaPath: resolve(repositoryRoot, 'docs/schemas/parity-ledger.schema.json'),
  sourceLockPath: resolve(repositoryRoot, 'source-lock.json'),
  backendSecurityChecklistMarkdownPath: resolve(
    repositoryRoot,
    'docs/BACKEND_SECURITY_RELEASE_CHECKLIST.md'
  ),
  backendSecurityChecklistPath: resolve(
    repositoryRoot,
    'docs/backend-security-release-checklist.json'
  ),
  backendSecurityChecklistSchemaPath: resolve(
    repositoryRoot,
    'docs/schemas/backend-security-release-checklist.schema.json'
  ),
  adrIndexPath: resolve(repositoryRoot, 'docs/adr/README.md'),
  adrDirectoryPath: resolve(repositoryRoot, 'docs/adr')
});

const adrDefinitions = Object.freeze([
  ['ADR-001', 'ADR-001-platform-baseline.md', 'Accepted'],
  ['ADR-002', 'ADR-002-secure-session-storage.md', 'Accepted'],
  ['ADR-003', 'ADR-003-cache-and-offline-policy.md', 'Accepted'],
  ['ADR-004', 'ADR-004-assets-and-icons.md', 'Accepted'],
  ['ADR-005', 'ADR-005-auth-provider-policy.md', 'Proposed'],
  ['ADR-006', 'ADR-006-release-scope-fixtures-and-push.md', 'Proposed'],
  ['ADR-007', 'ADR-007-backend-hardening-boundary.md', 'Accepted'],
  ['ADR-008', 'ADR-008-navigation-and-access.md', 'Proposed'],
  ['ADR-009', 'ADR-009-analytics-and-diagnostics.md', 'Accepted'],
  ['ADR-010', 'ADR-010-platform-and-store-positioning.md', 'Proposed']
]);

const materialProposedAdrIds = Object.freeze([
  'ADR-005',
  'ADR-006',
  'ADR-008',
  'ADR-010'
]);

const backendSecurityChecklistMarkdownReference = 'docs/BACKEND_SECURITY_RELEASE_CHECKLIST.md';
const backendSecurityChecklistMachineReference = 'docs/backend-security-release-checklist.json';
const expectedBackendSecurityChecklistSha256 =
  '5d07f51a1b48d08c77f90ddae2fe80d9f947cf795702b6949a95f40233b3e778';
const expectedBackendSecurityChecklistMarkdownSha256 =
  '52011f978749a0e295cdd225474f9c1bf1879ad297d80fa440e27b2df5ed8d37';
const expectedBackendSecurityChecklistIds = Object.freeze([
  'BSR-001',
  'BSR-002',
  'BSR-003',
  'BSR-004',
  'BSR-005',
  'BSR-006',
  'BSR-007',
  'BSR-008',
  'BSR-009',
  'BSR-010',
  'BSR-011',
  'BSR-012'
]);

const expectedContractInventory = Object.freeze([
  {
    id: 'CF-AUTH-001',
    surface: 'Supabase Auth',
    auditProvenance: 'docs/CONTRACT_SURFACE_AUDIT.md AC-AUTH-001 and AC-AUTH-002',
    operations: [
      'email-sign-up',
      'email-sign-in',
      'oauth-pkce',
      'password-recovery',
      'refresh',
      'logout'
    ]
  },
  {
    id: 'CF-DATA-001',
    surface: 'Supabase PostgREST and RPC',
    auditProvenance:
      'docs/CONTRACT_SURFACE_AUDIT.md AC-USR-001 through AC-USR-003 and AC-DB-001 through AC-DB-002',
    operations: [
      'profile',
      'onboarding',
      'zip-lookup',
      'settings',
      'visibility',
      'tracking'
    ]
  },
  {
    id: 'CF-EDGE-001',
    surface: 'Supabase Edge Functions',
    auditProvenance:
      'docs/CONTRACT_SURFACE_AUDIT.md AC-PUB-001 through AC-PUB-004, AC-USR-002, AC-DEL-001, AC-FIX-001, AC-ADM-001, and AC-UNK-001',
    operations: [
      'feeds',
      'documents',
      'politicians',
      'search',
      'tracking',
      'rankings',
      'account-deletion'
    ]
  },
  {
    id: 'CF-STORAGE-001',
    surface: 'Supabase Storage',
    auditProvenance: 'docs/CONTRACT_SURFACE_AUDIT.md AC-STO-001',
    operations: ['avatar-upload', 'avatar-read', 'avatar-delete']
  },
  {
    id: 'CF-REALTIME-001',
    surface: 'Supabase Realtime',
    auditProvenance: 'docs/CONTRACT_SURFACE_AUDIT.md AC-RT-001 and AC-RT-002',
    operations: ['personal-analysis-completion', 'contact-email-completion']
  },
  {
    id: 'CF-FASTAPI-001',
    surface: 'FastAPI user routes',
    auditProvenance:
      'docs/CONTRACT_SURFACE_AUDIT.md AC-RT-001, AC-RT-002, AC-API-001, and AC-PRV-001 through AC-PRV-005',
    operations: [
      'personal-analysis',
      'contact-reasons',
      'contact-email',
      'impact-and-vote-helpers'
    ]
  }
]);

const expectedVisualPrecedence = Object.freeze([
  'figma',
  'frontend-design-record',
  'deployed-behavior',
  'source-code'
]);

const expectedVisualVariants = Object.freeze([
  'compact-phone',
  'standard-or-large-phone',
  'light',
  'dark',
  '100-percent-text',
  '200-percent-text',
  'loading',
  'populated',
  'empty',
  'error',
  'offline'
]);

function findingSortKey(finding) {
  return `${finding.code ?? ''}\u0000${finding.path ?? ''}\u0000${finding.message ?? ''}`;
}

export class Phase0BaselineError extends Error {
  constructor(findings) {
    super('Phase 0 baseline verification failed');
    this.name = 'Phase0BaselineError';
    this.findings = [...findings].sort((left, right) =>
      findingSortKey(left).localeCompare(findingSortKey(right), 'en')
    );
  }
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function sameValue(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function list(value) {
  return Array.isArray(value) ? value : [];
}

function addFinding(findings, code, path, message, details = {}) {
  findings.push({ code, path, message, ...details });
}

function addDuplicateIdFindings(items, path, findings) {
  const seen = new Set();
  for (const item of items) {
    const id = item?.id;
    if (seen.has(id)) {
      addFinding(findings, 'inventory.duplicate_id', path, `Duplicate ID ${String(id)}`, {
        actual: id
      });
    }
    seen.add(id);
  }
}

function compareIdInventory(actualItems, expectedItems, path, findings) {
  const actualIds = actualItems.map((item) => item?.id);
  const expectedIds = expectedItems.map((item) => item?.id);
  addDuplicateIdFindings(actualItems, path, findings);

  const actualSet = new Set(actualIds);
  const expectedSet = new Set(expectedIds);
  const missing = expectedIds.filter((id) => !actualSet.has(id));
  const extra = actualIds.filter((id) => !expectedSet.has(id));
  if (missing.length > 0 || extra.length > 0) {
    addFinding(findings, 'inventory.coverage_mismatch', path, 'ID inventory is not exact', {
      missing,
      extra
    });
  }
  if (missing.length === 0 && extra.length === 0 && !sameValue(actualIds, expectedIds)) {
    addFinding(findings, 'inventory.order_mismatch', path, 'ID inventory order changed', {
      expected: expectedIds,
      actual: actualIds
    });
  }
}

function machineSection(machineLedger, key, findings) {
  const matches = list(machineLedger?.sections).filter((section) => section?.key === key);
  if (matches.length !== 1) {
    addFinding(
      findings,
      'ledger.section_count',
      `machineLedger.sections.${key}`,
      `Expected exactly one ${key} section`,
      { actual: matches.length }
    );
  }
  return matches[0] ?? { key, columns: [], rows: [] };
}

function validateAffectedLedgerIds(items, allLedgerIds, origin, findings) {
  for (const item of items) {
    const affected = list(item?.affectedLedgerIds);
    if (new Set(affected).size !== affected.length) {
      addFinding(
        findings,
        'ledger.duplicate_affected_id',
        `${origin}.${item?.id}.affectedLedgerIds`,
        'Affected ledger IDs must be unique',
        { actual: affected }
      );
    }
    for (const id of affected) {
      if (!allLedgerIds.has(id)) {
        addFinding(
          findings,
          'ledger.unknown_affected_id',
          `${origin}.${item?.id}.affectedLedgerIds`,
          `Unknown parity-ledger ID ${String(id)}`,
          { actual: id }
        );
      }
    }
  }
}

function validateLedgerContent(baseline, machineLedger, findings) {
  const machineSections = list(machineLedger?.sections);
  const machineRows = machineSections.flatMap((section) => list(section?.rows));
  addDuplicateIdFindings(machineRows, 'machineLedger.sections', findings);
  const allLedgerIds = new Set(machineRows.map((row) => row?.id));

  const routeRows = list(machineSection(machineLedger, 'routes', findings).rows);
  const visualBaselines = list(baseline?.visualBaselines);
  compareIdInventory(visualBaselines, routeRows, 'visualBaselines', findings);
  const visualById = new Map(visualBaselines.map((visual) => [visual?.id, visual]));

  for (const row of routeRows) {
    const visual = visualById.get(row?.id);
    if (!visual) continue;
    const routeAndSource = row?.values?.[0];
    if (typeof routeAndSource !== 'string' || !routeAndSource.includes(';')) {
      addFinding(
        findings,
        'ledger.invalid_route_source',
        `machineLedger.routes.${row?.id}`,
        'Route ledger value must contain a route and source separated by a semicolon',
        { actual: routeAndSource }
      );
      continue;
    }
    const [routePart, ...sourceParts] = routeAndSource.split(';');
    const expectedRoute = routePart.trim();
    const expectedSource = sourceParts.join(';').trim();
    if (visual.webRoute !== expectedRoute) {
      addFinding(
        findings,
        'ledger.route_drift',
        `visualBaselines.${row.id}.webRoute`,
        'Web route does not mirror the parity ledger',
        { expected: expectedRoute, actual: visual.webRoute }
      );
    }
    if (
      visual.sourceReference !== expectedSource &&
      !visual.sourceReference?.startsWith(`${expectedSource}; `)
    ) {
      addFinding(
        findings,
        'ledger.source_reference_drift',
        `visualBaselines.${row.id}.sourceReference`,
        'Source reference must retain the parity-ledger source prefix exactly',
        { expectedPrefix: expectedSource, actual: visual.sourceReference }
      );
    }
  }

  const debtRows = list(machineSection(machineLedger, 'webDebt', findings).rows);
  const knownWebDebt = list(baseline?.knownWebDebt);
  compareIdInventory(knownWebDebt, debtRows, 'knownWebDebt', findings);
  const debtById = new Map(knownWebDebt.map((debt) => [debt?.id, debt]));
  for (const row of debtRows) {
    const debt = debtById.get(row?.id);
    if (!debt) continue;
    const expectedCurrentEvidence = row?.values?.[0];
    const expectedNativeRequirement = row?.values?.[1];
    if (debt.currentEvidence !== expectedCurrentEvidence) {
      addFinding(
        findings,
        'ledger.debt_meaning_drift',
        `knownWebDebt.${row.id}.currentEvidence`,
        'Web-debt evidence changed meaning relative to the parity ledger',
        { expected: expectedCurrentEvidence, actual: debt.currentEvidence }
      );
    }
    if (debt.nativeRequirement !== expectedNativeRequirement) {
      addFinding(
        findings,
        'ledger.debt_meaning_drift',
        `knownWebDebt.${row.id}.nativeRequirement`,
        'Native debt requirement changed meaning relative to the parity ledger',
        { expected: expectedNativeRequirement, actual: debt.nativeRequirement }
      );
    }
    if (debt.status !== 'OPEN') {
      addFinding(
        findings,
        'debt.status_not_open',
        `knownWebDebt.${row.id}.status`,
        'Phase 0 web debt must remain OPEN until an explicit closure-evidence schema exists',
        { expected: 'OPEN', actual: debt.status }
      );
    }
  }

  validateAffectedLedgerIds(knownWebDebt, allLedgerIds, 'knownWebDebt', findings);
  validateAffectedLedgerIds(list(baseline?.blockers), allLedgerIds, 'blockers', findings);
  return allLedgerIds;
}

function validateSourceIdentity(baseline, sourceLock, findings) {
  if (baseline?.sourceLockVersion !== sourceLock?.version) {
    addFinding(
      findings,
      'source_lock.version_mismatch',
      'sourceLockVersion',
      'Baseline source-lock version does not match source-lock.json',
      { expected: sourceLock?.version, actual: baseline?.sourceLockVersion }
    );
  }

  const repositories = list(sourceLock?.repositories);
  const repositoryIds = repositories.map((repository) => repository?.id);
  if (!sameValue(repositoryIds, ['frontend', 'backend'])) {
    addFinding(
      findings,
      'source_lock.repository_inventory',
      'sourceLock.repositories',
      'Source lock must contain exactly frontend then backend',
      { expected: ['frontend', 'backend'], actual: repositoryIds }
    );
  }
  for (const id of ['frontend', 'backend']) {
    const repository = repositories.find((candidate) => candidate?.id === id);
    if (baseline?.sourceCommits?.[id] !== repository?.commit) {
      addFinding(
        findings,
        'source_lock.commit_mismatch',
        `sourceCommits.${id}`,
        `Baseline ${id} commit does not match source-lock.json`,
        { expected: repository?.commit, actual: baseline?.sourceCommits?.[id] }
      );
    }
  }
}

function validateContractInventory(contractFixtures, findings) {
  compareIdInventory(
    contractFixtures,
    expectedContractInventory,
    'contractFixtures',
    findings
  );
  const fixtureById = new Map(contractFixtures.map((fixture) => [fixture?.id, fixture]));
  for (const expected of expectedContractInventory) {
    const actual = fixtureById.get(expected.id);
    if (!actual) continue;
    if (actual.surface !== expected.surface) {
      addFinding(
        findings,
        'contract.surface_drift',
        `contractFixtures.${expected.id}.surface`,
        'Contract surface changed from the Phase 0 inventory',
        { expected: expected.surface, actual: actual.surface }
      );
    }
    if (!sameValue(actual.operations, expected.operations)) {
      addFinding(
        findings,
        'contract.operations_drift',
        `contractFixtures.${expected.id}.operations`,
        'Contract operations must be the exact non-empty Phase 0 inventory',
        { expected: expected.operations, actual: actual.operations }
      );
    }
    if (!list(actual.provenance).includes(expected.auditProvenance)) {
      addFinding(
        findings,
        'contract.audit_provenance_missing',
        `contractFixtures.${expected.id}.provenance`,
        'Contract inventory must retain its CONTRACT_SURFACE_AUDIT provenance',
        { expected: expected.auditProvenance, actual: actual.provenance }
      );
    }
  }
}

function validateVisualPolicy(policy, findings) {
  if (policy?.figmaFileKey !== '2OTY9cn6WwQM5j7cL3xnTj') {
    addFinding(
      findings,
      'policy.figma_key_drift',
      'visualBaselinePolicy.figmaFileKey',
      'Figma file key changed from the governed design reference',
      { expected: '2OTY9cn6WwQM5j7cL3xnTj', actual: policy?.figmaFileKey }
    );
  }
  if (policy?.figmaFileName !== 'Ryusei-Otsuka') {
    addFinding(
      findings,
      'policy.figma_name_drift',
      'visualBaselinePolicy.figmaFileName',
      'Figma file name changed from the governed design reference',
      { expected: 'Ryusei-Otsuka', actual: policy?.figmaFileName }
    );
  }
  if (!sameValue(policy?.precedence, expectedVisualPrecedence)) {
    addFinding(
      findings,
      'policy.precedence_drift',
      'visualBaselinePolicy.precedence',
      'Visual reference precedence changed',
      { expected: expectedVisualPrecedence, actual: policy?.precedence }
    );
  }
  if (!sameValue(policy?.requiredVariants, expectedVisualVariants)) {
    addFinding(
      findings,
      'policy.variant_drift',
      'visualBaselinePolicy.requiredVariants',
      'Required visual variants changed',
      { expected: expectedVisualVariants, actual: policy?.requiredVariants }
    );
  }
  if (
    typeof policy?.unknownEvidencePolicy !== 'string' ||
    !/\bnull\b/i.test(policy.unknownEvidencePolicy) ||
    !/\b(?:BLOCKED|INCONCLUSIVE)\b/.test(policy.unknownEvidencePolicy) ||
    !/\bREADY\b/.test(policy.unknownEvidencePolicy)
  ) {
    addFinding(
      findings,
      'policy.unknown_evidence_not_fail_closed',
      'visualBaselinePolicy.unknownEvidencePolicy',
      'Unknown-evidence policy must keep null evidence non-ready and explicitly blocked or inconclusive'
    );
  }
  if (
    typeof policy?.copyPolicy !== 'string' ||
    !/sanitiz/i.test(policy.copyPolicy) ||
    !/read-only/i.test(policy.copyPolicy)
  ) {
    addFinding(
      findings,
      'policy.copy_policy_incomplete',
      'visualBaselinePolicy.copyPolicy',
      'Copy policy must require sanitization and preserve source paths as read-only references'
    );
  }
}

function validIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
}

function validIsoTimestamp(value) {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value)
  ) {
    return false;
  }
  const timestamp = Date.parse(value);
  return (
    !Number.isNaN(timestamp) &&
    new Date(timestamp).toISOString().slice(0, 19) === value.slice(0, 19)
  );
}

function validateNonBlankList(value, path, findings) {
  if (!Array.isArray(value)) return;
  value.forEach((item, index) => {
    if (typeof item === 'string' && item.trim().length === 0) {
      addFinding(
        findings,
        'evidence.blank_value',
        `${path}[${index}]`,
        'Evidence values must contain non-whitespace text'
      );
    }
  });
}

function pathIsInside(candidatePath, rootPath) {
  return candidatePath === rootPath || candidatePath.startsWith(`${rootPath}${sep}`);
}

async function existingRealRoots(rootPaths) {
  const roots = [];
  for (const rootPath of rootPaths) {
    try {
      roots.push(await realpath(rootPath));
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
  }
  return [...new Set(roots)];
}

async function validateImageReference(
  capture,
  capturePath,
  allowedRealRoots,
  imageHashCache,
  findings,
  verifyExternalFiles
) {
  const hasPath = typeof capture?.imagePath === 'string';
  const hasHash = typeof capture?.imageSha256 === 'string';
  if (hasPath !== hasHash) {
    addFinding(
      findings,
      'capture.image_pair',
      capturePath,
      'Image path and SHA-256 must either both be present or both be null'
    );
  }
  if (!hasPath) return;
  if (!isAbsolute(capture.imagePath)) {
    addFinding(
      findings,
      'capture.image_path_not_absolute',
      `${capturePath}.imagePath`,
      'Referenced image path must be absolute',
      { actual: capture.imagePath }
    );
    return;
  }
  if (!verifyExternalFiles) return;

  let realImagePath;
  try {
    realImagePath = await realpath(capture.imagePath);
  } catch (error) {
    addFinding(
      findings,
      'capture.image_read_failed',
      `${capturePath}.imagePath`,
      'Referenced image does not exist or cannot be read',
      { actual: capture.imagePath, error: error instanceof Error ? error.message : String(error) }
    );
    return;
  }

  let imagePathStatus;
  try {
    imagePathStatus = await lstat(capture.imagePath);
  } catch (error) {
    addFinding(
      findings,
      'capture.image_probe_failed',
      `${capturePath}.imagePath`,
      'Referenced image could not be inspected',
      { actual: capture.imagePath, error: error instanceof Error ? error.message : String(error) }
    );
    return;
  }
  if (imagePathStatus.isSymbolicLink() || normalize(capture.imagePath) !== realImagePath) {
    addFinding(
      findings,
      'capture.image_symlink_path',
      `${capturePath}.imagePath`,
      'Referenced image and its path components must not be symbolic links',
      { actual: capture.imagePath }
    );
    return;
  }
  if (!imagePathStatus.isFile()) {
    addFinding(
      findings,
      'capture.image_not_regular',
      `${capturePath}.imagePath`,
      'Referenced image must be a regular file',
      { actual: capture.imagePath }
    );
    return;
  }

  if (!allowedRealRoots.some((rootPath) => pathIsInside(realImagePath, rootPath))) {
    addFinding(
      findings,
      'capture.image_outside_allowed_roots',
      `${capturePath}.imagePath`,
      'Referenced image resolves outside the immutable frontend or mobile evidence roots',
      { actual: realImagePath }
    );
    return;
  }

  if (!imageHashCache.has(realImagePath)) {
    imageHashCache.set(
      realImagePath,
      readFile(realImagePath).then((contents) =>
        createHash('sha256').update(contents).digest('hex')
      )
    );
  }
  let actualHash;
  try {
    actualHash = await imageHashCache.get(realImagePath);
  } catch (error) {
    addFinding(
      findings,
      'capture.image_read_failed',
      `${capturePath}.imagePath`,
      'Referenced image cannot be hashed',
      { actual: realImagePath, error: error instanceof Error ? error.message : String(error) }
    );
    return;
  }
  if (actualHash !== capture.imageSha256) {
    addFinding(
      findings,
      'capture.image_hash_mismatch',
      `${capturePath}.imageSha256`,
      'Referenced image SHA-256 does not match the file',
      { expected: capture.imageSha256, actual: actualHash }
    );
  }
}

function requireOpenBlocker(item, itemPath, blockerById, findings) {
  if (item?.status === 'READY') {
    if (item.blockerId !== null) {
      addFinding(
        findings,
        'status.ready_has_blocker',
        `${itemPath}.blockerId`,
        'READY evidence cannot retain a blocker reference',
        { actual: item.blockerId }
      );
    }
    return;
  }

  if (typeof item?.blockerId !== 'string') {
    addFinding(
      findings,
      'status.missing_blocker',
      `${itemPath}.blockerId`,
      'BLOCKED or INCONCLUSIVE evidence must reference an OPEN blocker'
    );
    return;
  }
  const blocker = blockerById.get(item.blockerId);
  if (!blocker) {
    addFinding(
      findings,
      'status.unknown_blocker',
      `${itemPath}.blockerId`,
      `Unknown blocker ${item.blockerId}`,
      { actual: item.blockerId }
    );
  } else if (blocker.status !== 'OPEN') {
    addFinding(
      findings,
      'status.resolved_blocker_reference',
      `${itemPath}.blockerId`,
      `Evidence cannot reference ${blocker.status} blocker ${item.blockerId}`,
      { actual: blocker.status }
    );
  }
}

async function validateVisualEvidence(
  visualBaselines,
  blockerById,
  allowedRealRoots,
  findings,
  verifyExternalFiles
) {
  const imageHashCache = new Map();
  for (const visual of visualBaselines) {
    const visualPath = `visualBaselines.${visual?.id}`;
    requireOpenBlocker(visual, visualPath, blockerById, findings);
    const captures = list(visual?.captures);

    if (visual?.status === 'READY') {
      if (visual.fixtureLabel === 'UNAVAILABLE') {
        addFinding(
          findings,
          'visual.ready_unavailable',
          `${visualPath}.fixtureLabel`,
          'READY visual evidence cannot be UNAVAILABLE'
        );
      }
      if (visual.sanitizationStatus !== 'SANITIZED') {
        addFinding(
          findings,
          'visual.ready_unsanitized',
          `${visualPath}.sanitizationStatus`,
          'READY visual evidence must be SANITIZED',
          { actual: visual.sanitizationStatus }
        );
      }
      if (captures.length === 0 || captures.some((capture) => capture?.status !== 'READY')) {
        addFinding(
          findings,
          'visual.ready_incomplete_capture',
          `${visualPath}.captures`,
          'READY route evidence requires every retained capture to be READY'
        );
      }
    }

    for (let index = 0; index < captures.length; index += 1) {
      const capture = captures[index];
      const capturePath = `${visualPath}.captures[${index}]`;
      const evidenceFields = [
        'imagePath',
        'imageSha256',
        'figmaNodeId',
        'viewport',
        'state',
        'theme',
        'fontScale',
        'captureDate',
        'fixtureId'
      ];
      const presentFields = evidenceFields.filter((field) => capture?.[field] !== null);
      if (capture?.status === 'READY') {
        const missingFields = evidenceFields.filter((field) => capture?.[field] === null);
        if (missingFields.length > 0) {
          addFinding(
            findings,
            'capture.ready_missing_evidence',
            capturePath,
            'READY capture is missing required evidence',
            { missing: missingFields }
          );
        }
        for (const field of ['state', 'fixtureId']) {
          if (typeof capture?.[field] === 'string' && capture[field].trim().length === 0) {
            addFinding(
              findings,
              'capture.ready_blank_evidence',
              `${capturePath}.${field}`,
              `READY capture ${field} must contain non-whitespace text`
            );
          }
        }
      } else if (capture?.status === 'UNAVAILABLE') {
        if (presentFields.length > 0) {
          addFinding(
            findings,
            'capture.unavailable_has_evidence',
            capturePath,
            'UNAVAILABLE capture must represent unknown evidence with null fields',
            { actual: presentFields }
          );
        }
      } else if (capture?.status === 'INCONCLUSIVE' && presentFields.length === 0) {
        addFinding(
          findings,
          'capture.inconclusive_without_evidence',
          capturePath,
          'A capture with no retained evidence must be UNAVAILABLE, not INCONCLUSIVE'
        );
      }

      if (
        capture?.figmaNodeId !== null &&
        !list(visual?.figmaNodeIds).includes(capture?.figmaNodeId)
      ) {
        addFinding(
          findings,
          'capture.unknown_figma_node',
          `${capturePath}.figmaNodeId`,
          'Capture Figma node must be listed on its route baseline',
          { actual: capture?.figmaNodeId }
        );
      }
      if (
        capture?.viewport !== null &&
        (!Number.isInteger(capture?.viewport?.width) ||
          capture.viewport.width <= 0 ||
          !Number.isInteger(capture?.viewport?.height) ||
          capture.viewport.height <= 0)
      ) {
        addFinding(
          findings,
          'capture.invalid_viewport',
          `${capturePath}.viewport`,
          'Viewport width and height must be positive integers'
        );
      }
      if (
        capture?.fontScale !== null &&
        (typeof capture?.fontScale !== 'number' ||
          !Number.isFinite(capture.fontScale) ||
          capture.fontScale <= 0)
      ) {
        addFinding(
          findings,
          'capture.invalid_font_scale',
          `${capturePath}.fontScale`,
          'Font scale must be a positive finite number',
          { actual: capture?.fontScale }
        );
      }
      if (capture?.captureDate !== null && !validIsoDate(capture.captureDate)) {
        addFinding(
          findings,
          'capture.invalid_capture_date',
          `${capturePath}.captureDate`,
          'Capture date must be a real YYYY-MM-DD calendar date',
          { actual: capture?.captureDate }
        );
      }

      await validateImageReference(
        capture,
        capturePath,
        allowedRealRoots,
        imageHashCache,
        findings,
        verifyExternalFiles
      );
    }
  }
}

function contractFixtureCases(fixturePath) {
  const tokens = fixturePath.split(/[/._-]+/u);
  return {
    positive: tokens.includes('positive'),
    negative: tokens.includes('negative')
  };
}

async function validateContractFixturePath({
  fixturePath,
  findingPath,
  repositoryRootPath,
  realRepositoryRoot,
  findings,
  verifyExternalFiles
}) {
  if (typeof fixturePath !== 'string') return { valid: false };

  const windowsAbsolute = /^[A-Za-z]:[\\/]/u.test(fixturePath) || /^\\\\/u.test(fixturePath);
  if (isAbsolute(fixturePath) || windowsAbsolute) {
    addFinding(
      findings,
      'contract.fixture_absolute',
      findingPath,
      'Contract fixture path must be repository-relative',
      { actual: fixturePath }
    );
    return { valid: false };
  }

  const segments = fixturePath.split('/');
  if (
    fixturePath.includes('\\') ||
    /[\u0000-\u001f\u007f]/u.test(fixturePath) ||
    posix.normalize(fixturePath) !== fixturePath ||
    segments.some((segment) => segment === '' || segment === '.' || segment === '..')
  ) {
    addFinding(
      findings,
      'contract.fixture_not_normalized',
      findingPath,
      'Contract fixture path must be a normalized portable repository-relative path',
      { actual: fixturePath }
    );
    return { valid: false };
  }

  if (
    segments.length < 2 ||
    (segments[0] !== 'artifacts' && segments[0] !== 'test-results')
  ) {
    addFinding(
      findings,
      'contract.fixture_root_not_allowed',
      findingPath,
      'Contract fixtures must be retained under artifacts/ or test-results/',
      { actual: fixturePath }
    );
    return { valid: false };
  }

  const resolvedRepositoryRoot = resolve(repositoryRootPath);
  const candidatePath = resolve(resolvedRepositoryRoot, fixturePath);
  if (!pathIsInside(candidatePath, resolvedRepositoryRoot)) {
    addFinding(
      findings,
      'contract.fixture_outside_repository',
      findingPath,
      'Contract fixture path resolves outside the mobile repository',
      { actual: fixturePath }
    );
    return { valid: false };
  }

  if (!verifyExternalFiles) {
    return {
      valid: true,
      path: fixturePath,
      externalVerified: false,
      ...contractFixtureCases(fixturePath)
    };
  }

  let currentPath = resolvedRepositoryRoot;
  for (let index = 0; index < segments.length; index += 1) {
    currentPath = resolve(currentPath, segments[index]);
    let pathStatus;
    try {
      pathStatus = await lstat(currentPath);
    } catch (error) {
      if (error?.code === 'ENOENT') {
        addFinding(
          findings,
          'contract.fixture_missing',
          findingPath,
          'Referenced contract fixture does not exist',
          { actual: fixturePath }
        );
      } else {
        addFinding(
          findings,
          'contract.fixture_probe_failed',
          findingPath,
          'Referenced contract fixture could not be inspected',
          {
            actual: fixturePath,
            error: error instanceof Error ? error.message : String(error)
          }
        );
      }
      return { valid: false };
    }
    if (pathStatus.isSymbolicLink()) {
      addFinding(
        findings,
        'contract.fixture_symlink',
        findingPath,
        'Contract fixture paths and their parent components must not be symbolic links',
        { actual: fixturePath }
      );
      return { valid: false };
    }
    const isLastSegment = index === segments.length - 1;
    if (!isLastSegment && !pathStatus.isDirectory()) {
      addFinding(
        findings,
        'contract.fixture_invalid_parent',
        findingPath,
        'Every contract fixture parent component must be a directory',
        { actual: fixturePath }
      );
      return { valid: false };
    }
    if (isLastSegment && !pathStatus.isFile()) {
      addFinding(
        findings,
        'contract.fixture_not_regular',
        findingPath,
        'Contract fixture must be a regular file',
        { actual: fixturePath }
      );
      return { valid: false };
    }
    if (isLastSegment && pathStatus.size === 0) {
      addFinding(
        findings,
        'contract.fixture_empty',
        findingPath,
        'Contract fixture must contain a retained positive or negative example',
        { actual: fixturePath }
      );
      return { valid: false };
    }
  }

  let realFixturePath;
  try {
    realFixturePath = await realpath(candidatePath);
  } catch (error) {
    addFinding(
      findings,
      'contract.fixture_probe_failed',
      findingPath,
      'Referenced contract fixture could not be resolved',
      {
        actual: fixturePath,
        error: error instanceof Error ? error.message : String(error)
      }
    );
    return { valid: false };
  }
  if (!pathIsInside(realFixturePath, realRepositoryRoot)) {
    addFinding(
      findings,
      'contract.fixture_outside_repository',
      findingPath,
      'Contract fixture resolves outside the mobile repository',
      { actual: fixturePath }
    );
    return { valid: false };
  }

  try {
    const fixtureHandle = await open(realFixturePath, 'r');
    await fixtureHandle.close();
  } catch (error) {
    addFinding(
      findings,
      'contract.fixture_unreadable',
      findingPath,
      'Contract fixture must be readable at verification time',
      {
        actual: fixturePath,
        error: error instanceof Error ? error.message : String(error)
      }
    );
    return { valid: false };
  }

  return { valid: true, path: fixturePath, ...contractFixtureCases(fixturePath) };
}

async function validateContractEvidence(
  contractFixtures,
  blockerById,
  repositoryRootPath,
  findings,
  verifyExternalFiles
) {
  let realRepositoryRoot;
  if (verifyExternalFiles) {
    try {
      realRepositoryRoot = await realpath(resolve(repositoryRootPath));
    } catch (error) {
      addFinding(
        findings,
        'contract.repository_root_unavailable',
        'repositoryRootPath',
        'Mobile repository root could not be resolved for contract fixture verification',
        { error: error instanceof Error ? error.message : String(error) }
      );
    }
  }

  for (const fixture of contractFixtures) {
    const fixturePath = `contractFixtures.${fixture?.id}`;
    validateNonBlankList(fixture?.operations, `${fixturePath}.operations`, findings);
    validateNonBlankList(fixture?.provenance, `${fixturePath}.provenance`, findings);
    validateNonBlankList(fixture?.fixturePaths, `${fixturePath}.fixturePaths`, findings);
    requireOpenBlocker(fixture, fixturePath, blockerById, findings);

    const verifiedPaths = [];
    if (!verifyExternalFiles || realRepositoryRoot) {
      for (let index = 0; index < list(fixture?.fixturePaths).length; index += 1) {
        verifiedPaths.push(
          await validateContractFixturePath({
            fixturePath: fixture.fixturePaths[index],
            findingPath: `${fixturePath}.fixturePaths[${index}]`,
            repositoryRootPath,
            realRepositoryRoot,
            findings,
            verifyExternalFiles
          })
        );
      }
    }

    if (fixture?.status !== 'READY') continue;
    if (fixture.truth === 'UNAVAILABLE') {
      addFinding(
        findings,
        'contract.ready_unavailable',
        `${fixturePath}.truth`,
        'READY contract evidence cannot be UNAVAILABLE'
      );
    }
    if (list(fixture.fixturePaths).length === 0) {
      addFinding(
        findings,
        'contract.ready_missing_fixture',
        `${fixturePath}.fixturePaths`,
        'READY contract evidence requires at least one retained fixture path'
      );
    }
    if (fixture.sanitizationStatus !== 'SANITIZED') {
      addFinding(
        findings,
        'contract.ready_unsanitized',
        `${fixturePath}.sanitizationStatus`,
        'READY contract evidence must be SANITIZED',
        { actual: fixture.sanitizationStatus }
      );
    }
    addFinding(
      findings,
      'contract.semantic_evidence_gate_unimplemented',
      `${fixturePath}.status`,
      'READY remains blocked until a versioned operation-specific fixture and provenance schema validates contract payloads'
    );

    const positivePaths = new Set();
    const negativePaths = new Set();
    for (let index = 0; index < verifiedPaths.length; index += 1) {
      const verified = verifiedPaths[index];
      if (!verified.valid) continue;
      if (verified.positive && verified.negative) {
        addFinding(
          findings,
          'contract.fixture_case_ambiguous',
          `${fixturePath}.fixturePaths[${index}]`,
          'A contract fixture path cannot be classified as both positive and negative',
          { actual: verified.path }
        );
        continue;
      }
      if (verified.positive) positivePaths.add(verified.path);
      if (verified.negative) negativePaths.add(verified.path);
    }
    if (positivePaths.size === 0) {
      addFinding(
        findings,
        'contract.ready_missing_positive_fixture',
        `${fixturePath}.fixturePaths`,
        'READY contract evidence requires a retained path with a lowercase positive token'
      );
    }
    if (negativePaths.size === 0) {
      addFinding(
        findings,
        'contract.ready_missing_negative_fixture',
        `${fixturePath}.fixturePaths`,
        'READY contract evidence requires a retained path with a lowercase negative token'
      );
    }
    if (
      positivePaths.size > 0 &&
      negativePaths.size > 0 &&
      ![...positivePaths].some((positivePath) =>
        [...negativePaths].some((negativePath) => negativePath !== positivePath)
      )
    ) {
      addFinding(
        findings,
        'contract.ready_fixture_cases_not_distinct',
        `${fixturePath}.fixturePaths`,
        'READY positive and negative contract examples must be distinct files'
      );
    }
  }
}

function statusClass(value) {
  if (typeof value !== 'string') return null;
  if (/^Accepted(?:\b|;)/.test(value)) return 'Accepted';
  if (/^Proposed(?:\b|;)/.test(value)) return 'Proposed';
  return null;
}

function parseAdrIndex(adrIndexMarkdown, findings) {
  const rows = new Map();
  const rowPattern = /^\|\s*(ADR-[0-9]{3})\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*$/gm;
  for (const match of adrIndexMarkdown.matchAll(rowPattern)) {
    const [, id, decision, status] = match;
    if (rows.has(id)) {
      addFinding(
        findings,
        'adr.index_duplicate',
        `adrIndex.${id}`,
        `ADR index contains duplicate row ${id}`
      );
    }
    rows.set(id, { decision, status });
  }
  if (!/Owners[^\n]*responsibility[^\n]*not approval provenance/i.test(adrIndexMarkdown)) {
    addFinding(
      findings,
      'adr.owner_policy_missing',
      'adrIndex',
      'ADR index must state that owner metadata is responsibility, not approval provenance'
    );
  }
  return rows;
}

function validateAdrState(
  baseline,
  adrIndexMarkdown,
  adrDocuments,
  allLedgerIds,
  findings
) {
  const indexRows = parseAdrIndex(adrIndexMarkdown, findings);
  const affectedByAdr = new Map();

  for (const [id, filename, expectedStatus] of adrDefinitions) {
    const indexRow = indexRows.get(id);
    if (!indexRow) {
      addFinding(
        findings,
        'adr.index_missing',
        `adrIndex.${id}`,
        `ADR index is missing ${id}`
      );
    } else if (statusClass(indexRow.status) !== expectedStatus) {
      addFinding(
        findings,
        'adr.index_status_contradiction',
        `adrIndex.${id}.status`,
        `${id} index status contradicts the frozen Phase 0 approval stance`,
        { expected: expectedStatus, actual: indexRow.status }
      );
    }

    const document = adrDocuments?.[id];
    if (typeof document !== 'string') {
      addFinding(
        findings,
        'adr.document_missing',
        `adrDocuments.${id}`,
        `Required ADR file is missing: ${filename}`
      );
      continue;
    }
    const statusLines = [...document.matchAll(/^- Status:\s*(.+)$/gm)].map((match) => match[1]);
    if (statusLines.length !== 1) {
      addFinding(
        findings,
        'adr.document_status_count',
        `adrDocuments.${id}.status`,
        `${id} must contain exactly one status line`,
        { actual: statusLines }
      );
    }
    const documentStatus = statusLines[0];
    if (statusClass(documentStatus) !== expectedStatus) {
      addFinding(
        findings,
        'adr.document_status_contradiction',
        `adrDocuments.${id}.status`,
        `${id} file status contradicts the frozen Phase 0 approval stance`,
        { expected: expectedStatus, actual: documentStatus }
      );
    }
    if (indexRow && statusClass(indexRow.status) !== statusClass(documentStatus)) {
      addFinding(
        findings,
        'adr.index_document_mismatch',
        `adrDocuments.${id}.status`,
        `${id} index and file status classes do not match`,
        { expected: statusClass(indexRow.status), actual: statusClass(documentStatus) }
      );
    }

    const affectedLines = [...document.matchAll(/^- Affected ledger:\s*(.+)$/gm)].map(
      (match) => match[1]
    );
    if (affectedLines.length !== 1) {
      addFinding(
        findings,
        'adr.affected_ledger_count',
        `adrDocuments.${id}.affectedLedger`,
        `${id} must contain exactly one affected-ledger line`,
        { actual: affectedLines }
      );
      continue;
    }
    const affectedIds = affectedLines[0]
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
    affectedByAdr.set(id, affectedIds);
    if (affectedIds.length === 0 || new Set(affectedIds).size !== affectedIds.length) {
      addFinding(
        findings,
        'adr.invalid_affected_ledger',
        `adrDocuments.${id}.affectedLedger`,
        `${id} affected-ledger list must be non-empty and unique`,
        { actual: affectedIds }
      );
    }
    for (const ledgerId of affectedIds) {
      if (!allLedgerIds.has(ledgerId)) {
        addFinding(
          findings,
          'adr.unknown_affected_id',
          `adrDocuments.${id}.affectedLedger`,
          `${id} references unknown parity-ledger ID ${ledgerId}`,
          { actual: ledgerId }
        );
      }
    }
  }

  const blockers = list(baseline?.blockers);
  const decisionBlocker = blockers.find((blocker) => blocker?.id === 'BL-P0-010');
  if (!decisionBlocker) {
    addFinding(
      findings,
      'adr.decision_blocker_missing',
      'blockers.BL-P0-010',
      'Material Proposed ADRs require BL-P0-010'
    );
  } else {
    if (decisionBlocker.status !== 'OPEN') {
      addFinding(
        findings,
        'adr.proposed_decision_blocker_closed',
        'blockers.BL-P0-010.status',
        'BL-P0-010 must remain OPEN while material ADRs are Proposed; owner metadata is not approval',
        { expected: 'OPEN', actual: decisionBlocker.status }
      );
    }
    const decisionEvidence = [
      decisionBlocker.dependency,
      decisionBlocker.smallestOperatorAction,
      ...list(decisionBlocker.evidence),
      ...list(decisionBlocker.workCompleted),
      ...list(decisionBlocker.safeAlternativesExhausted)
    ].join(' ');
    const blockerAffectedIds = new Set(list(decisionBlocker.affectedLedgerIds));
    const proposedAffectedIds = new Set();
    for (const adrId of materialProposedAdrIds) {
      if (!decisionEvidence.includes(adrId)) {
        addFinding(
          findings,
          'adr.proposed_decision_not_recorded',
          'blockers.BL-P0-010',
          `BL-P0-010 must explicitly record Proposed decision ${adrId}`
        );
      }
      for (const ledgerId of affectedByAdr.get(adrId) ?? []) {
        proposedAffectedIds.add(ledgerId);
        if (!blockerAffectedIds.has(ledgerId)) {
          addFinding(
            findings,
            'adr.decision_blocker_mapping_missing',
            'blockers.BL-P0-010.affectedLedgerIds',
            `BL-P0-010 is missing ${ledgerId} affected by ${adrId}`,
            { actual: ledgerId }
          );
        }
      }
      if (new RegExp(`${adrId}[^.]{0,80}\\bAccepted\\b`, 'i').test(decisionEvidence)) {
        addFinding(
          findings,
          'adr.proposed_decision_claimed_accepted',
          'blockers.BL-P0-010',
          `${adrId} is Proposed and cannot be described as Accepted`
        );
      }
    }
    for (const ledgerId of blockerAffectedIds) {
      if (!proposedAffectedIds.has(ledgerId)) {
        addFinding(
          findings,
          'adr.decision_blocker_mapping_orphan',
          'blockers.BL-P0-010.affectedLedgerIds',
          `BL-P0-010 contains ${ledgerId}, which is not mapped by a material Proposed ADR`,
          { actual: ledgerId }
        );
      }
    }
  }

  const backendBlocker = blockers.find((blocker) => blocker?.id === 'BL-P0-007');
  if (!backendBlocker) {
    addFinding(
      findings,
      'adr.backend_blocker_missing',
      'blockers.BL-P0-007',
      'Accepted ADR-007 boundary still requires its external blocker mapping'
    );
  } else {
    const backendAffectedIds = new Set(list(backendBlocker.affectedLedgerIds));
    for (const ledgerId of affectedByAdr.get('ADR-007') ?? []) {
      if (!backendAffectedIds.has(ledgerId)) {
        addFinding(
          findings,
          'adr.backend_blocker_mapping_missing',
          'blockers.BL-P0-007.affectedLedgerIds',
          `BL-P0-007 is missing ${ledgerId} affected by ADR-007`,
          { actual: ledgerId }
        );
      }
    }
    if (backendBlocker.status !== 'OPEN') {
      addFinding(
        findings,
        'adr.backend_blocker_closed',
        'blockers.BL-P0-007.status',
        'Accepted ADR-007 records a boundary, not proof that external backend work is complete',
        { expected: 'OPEN', actual: backendBlocker.status }
      );
    }
  }
}

function validateBackendSecurityChecklist(
  checklistBytes,
  checklistSchema,
  checklistMarkdownBytes,
  backendBlocker,
  adr007Markdown,
  findings
) {
  const checklistPath = 'backendSecurityChecklist';
  let checklist;
  try {
    const checklistText = new TextDecoder('utf-8', { fatal: true }).decode(checklistBytes);
    checklist = JSON.parse(checklistText);
  } catch (error) {
    addFinding(
      findings,
      'backend_checklist.machine_document_invalid',
      checklistPath,
      'The machine backend security checklist must be valid UTF-8 JSON',
      { error: error instanceof Error ? error.message : String(error) }
    );
    return;
  }

  for (const finding of validateLedgerSchema(checklist, checklistSchema)) {
    addFinding(
      findings,
      `backend_checklist.${finding.code}`,
      `${checklistPath}.${finding.path}`,
      finding.message,
      {
        ...(Object.hasOwn(finding, 'expected') ? { expected: finding.expected } : {}),
        ...(Object.hasOwn(finding, 'actual') ? { actual: finding.actual } : {})
      }
    );
  }

  const checklistDigest = createHash('sha256').update(checklistBytes).digest('hex');
  if (checklistDigest !== expectedBackendSecurityChecklistSha256) {
    addFinding(
      findings,
      'backend_checklist.definition_drift',
      checklistPath,
      'Backend checklist semantics or fail-closed preparation state changed without a reviewed validator version',
      { expected: expectedBackendSecurityChecklistSha256, actual: checklistDigest }
    );
  }

  const itemIds = list(checklist?.items).map((item) => item?.id);
  for (const id of expectedBackendSecurityChecklistIds) {
    if (!itemIds.includes(id)) {
      addFinding(
        findings,
        'backend_checklist.entry_missing',
        `${checklistPath}.${id}`,
        `Backend checklist is missing required stop-ship entry ${id}`
      );
    }
  }
  for (const id of itemIds) {
    if (!expectedBackendSecurityChecklistIds.includes(id)) {
      addFinding(
        findings,
        'backend_checklist.entry_unexpected',
        `${checklistPath}.${id}`,
        `Backend checklist contains ungoverned stop-ship entry ${id}`
      );
    }
  }
  addDuplicateIdFindings(list(checklist?.items), checklistPath, findings);
  addDuplicateIdFindings(
    list(checklist?.evidenceRequirements),
    `${checklistPath}.evidenceRequirements`,
    findings
  );

  let checklistMarkdown;
  try {
    checklistMarkdown = new TextDecoder('utf-8', { fatal: true }).decode(
      checklistMarkdownBytes
    );
  } catch (error) {
    addFinding(
      findings,
      'backend_checklist.markdown_invalid',
      'backendSecurityChecklistMarkdown',
      'The human backend security checklist mirror must be valid UTF-8',
      { error: error instanceof Error ? error.message : String(error) }
    );
    checklistMarkdown = '';
  }
  const checklistMarkdownDigest = createHash('sha256')
    .update(checklistMarkdownBytes)
    .digest('hex');
  if (checklistMarkdownDigest !== expectedBackendSecurityChecklistMarkdownSha256) {
    addFinding(
      findings,
      'backend_checklist.markdown_mirror_drift',
      'backendSecurityChecklistMarkdown',
      'The human checklist mirror changed without the reviewed machine checklist and validator',
      {
        expected: expectedBackendSecurityChecklistMarkdownSha256,
        actual: checklistMarkdownDigest
      }
    );
  }
  if (checklistMarkdown.includes('<!--') || checklistMarkdown.includes('-->')) {
    addFinding(
      findings,
      'backend_checklist.markdown_comment_forbidden',
      'backendSecurityChecklistMarkdown',
      'HTML comments are forbidden in the status-bearing backend checklist mirror'
    );
  }

  const blockerEvidence = backendBlocker
    ? [
        ...list(backendBlocker.evidence),
        ...list(backendBlocker.workCompleted),
        ...list(backendBlocker.safeAlternativesExhausted)
      ].join(' ')
    : '';
  for (const reference of [
    backendSecurityChecklistMachineReference,
    backendSecurityChecklistMarkdownReference
  ]) {
    if (!blockerEvidence.includes(reference)) {
      addFinding(
        findings,
        'backend_checklist.blocker_reference_missing',
        'blockers.BL-P0-007',
        `BL-P0-007 must reference ${reference}`,
        { actual: reference }
      );
    }
  }
  for (const reference of [
    backendSecurityChecklistMachineReference,
    backendSecurityChecklistMarkdownReference
  ]) {
    if (typeof adr007Markdown !== 'string' || !adr007Markdown.includes(reference)) {
      addFinding(
        findings,
        'backend_checklist.adr_reference_missing',
        'adrDocuments.ADR-007',
        `ADR-007 exit evidence must reference ${reference}`,
        { actual: reference }
      );
    }
  }
}

function validateNoSecretFields(value, path, findings) {
  if (Array.isArray(value)) {
    value.forEach((item, index) => validateNoSecretFields(item, `${path}[${index}]`, findings));
    return;
  }
  if (!isRecord(value)) return;
  const forbiddenKeys = new Set([
    'apikey',
    'password',
    'privatekey',
    'servicerolekey',
    'session',
    'token',
    'workersecret'
  ]);
  for (const [key, child] of Object.entries(value)) {
    const normalizedKey = key.toLowerCase().replace(/[-_]/g, '');
    if (forbiddenKeys.has(normalizedKey)) {
      addFinding(
        findings,
        'security.forbidden_secret_field',
        `${path}.${key}`,
        'Phase 0 evidence must not contain credential or session fields'
      );
    }
    validateNoSecretFields(child, `${path}.${key}`, findings);
  }
}

export async function validatePhase0Baseline({
  baseline,
  schema,
  machineLedger,
  sourceLock,
  backendSecurityChecklistBytes,
  backendSecurityChecklistSchema,
  backendSecurityChecklistMarkdownBytes,
  adrIndexMarkdown,
  adrDocuments,
  repositoryRootPath = repositoryRoot,
  allowedImageRoots = [],
  verifyExternalFiles = true
}) {
  const findings = validateLedgerSchema(baseline, schema).map((finding) => ({
    ...finding,
    code: `baseline.${finding.code}`
  }));

  if (typeof baseline?.auditedAt === 'string' && !validIsoTimestamp(baseline.auditedAt)) {
    addFinding(
      findings,
      'baseline.invalid_audit_date',
      'auditedAt',
      'Audit timestamp is not a real ISO timestamp',
      { actual: baseline.auditedAt }
    );
  }

  validateSourceIdentity(baseline, sourceLock, findings);
  const allLedgerIds = validateLedgerContent(baseline, machineLedger, findings);
  validateVisualPolicy(baseline?.visualBaselinePolicy, findings);

  const blockers = list(baseline?.blockers);
  addDuplicateIdFindings(blockers, 'blockers', findings);
  for (const blocker of blockers) {
    const blockerPath = `blockers.${blocker?.id}`;
    if (blocker?.status !== 'OPEN') {
      addFinding(
        findings,
        'blocker.status_not_open',
        `${blockerPath}.status`,
        'Phase 0 blockers remain OPEN until a versioned authorization and closure-evidence transition schema is implemented',
        { expected: 'OPEN', actual: blocker?.status }
      );
    }
    for (const field of [
      'category',
      'dependency',
      'owner',
      'smallestOperatorAction'
    ]) {
      if (typeof blocker?.[field] === 'string' && blocker[field].trim().length === 0) {
        addFinding(
          findings,
          'evidence.blank_value',
          `${blockerPath}.${field}`,
          'Blocker metadata must contain non-whitespace text'
        );
      }
    }
    for (const field of ['evidence', 'workCompleted', 'safeAlternativesExhausted']) {
      validateNonBlankList(blocker?.[field], `${blockerPath}.${field}`, findings);
    }
  }
  const blockerById = new Map(blockers.map((blocker) => [blocker?.id, blocker]));

  const contractFixtures = list(baseline?.contractFixtures);
  validateContractInventory(contractFixtures, findings);
  await validateContractEvidence(
    contractFixtures,
    blockerById,
    repositoryRootPath,
    findings,
    verifyExternalFiles
  );

  let allowedRealRoots = [];
  if (verifyExternalFiles) {
    try {
      allowedRealRoots = await existingRealRoots(allowedImageRoots);
    } catch (error) {
      addFinding(
        findings,
        'capture.allowed_root_probe_failed',
        'allowedImageRoots',
        'An allowed evidence root could not be resolved',
        { error: error instanceof Error ? error.message : String(error) }
      );
    }
  }
  await validateVisualEvidence(
    list(baseline?.visualBaselines),
    blockerById,
    allowedRealRoots,
    findings,
    verifyExternalFiles
  );
  validateAdrState(
    baseline,
    adrIndexMarkdown ?? '',
    adrDocuments ?? {},
    allLedgerIds,
    findings
  );
  validateBackendSecurityChecklist(
    backendSecurityChecklistBytes,
    backendSecurityChecklistSchema,
    backendSecurityChecklistMarkdownBytes,
    blockerById.get('BL-P0-007'),
    adrDocuments?.['ADR-007'],
    findings
  );
  validateNoSecretFields(baseline, '$', findings);

  if (findings.length > 0) throw new Phase0BaselineError(findings);
  const summary = {
    artifactValid: true,
    phase0Ready: false,
    baselineStatus: 'BLOCKED',
    routeCount: baseline.visualBaselines.length,
    debtCount: baseline.knownWebDebt.length,
    contractFixtureCount: baseline.contractFixtures.length,
    blockerCount: baseline.blockers.length,
    openBlockerCount: baseline.blockers.filter((blocker) => blocker.status === 'OPEN').length,
    captureCount: baseline.visualBaselines.reduce(
      (count, visual) => count + visual.captures.length,
      0
    )
  };
  if (!verifyExternalFiles) {
    return {
      portableValidationPassed: true,
      validationScope: 'portable-baseline-structure',
      ...summary,
      externalEvidenceVerified: false,
      fullVerificationStatus: 'BLOCKED'
    };
  }
  return { ok: true, ...summary };
}

async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, 'utf8'));
}

function externalFailureFinding(code, path, error) {
  return {
    code,
    path,
    message: error instanceof Error ? error.message : String(error),
    findings: Array.isArray(error?.findings) ? error.findings : undefined
  };
}

export async function verifyPhase0Baseline(options = {}) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('Phase 0 verification options must be a plain options object');
  }
  const overrideKeys = Reflect.ownKeys(options).filter((key) => key !== 'mode');
  if (overrideKeys.length > 0) {
    throw new Phase0BaselineError(
      overrideKeys.map((key) => ({
        code: 'preflight.production_override_forbidden',
        path: `options.${String(key)}`,
        message:
          'The production Phase 0 wrapper accepts only mode; path and verifier overrides are test-only'
      }))
    );
  }
  const sanitizedOptions = Object.hasOwn(options, 'mode')
    ? { mode: options.mode }
    : {};
  return verifyPhase0BaselineCore(sanitizedOptions);
}

export async function verifyPhase0BaselineForTest(options = {}) {
  return verifyPhase0BaselineCore(options, { testOnlyOverrides: true });
}

async function verifyPhase0BaselineCore({
  baselinePath = defaultPaths.baselinePath,
  baselineSchemaPath = defaultPaths.baselineSchemaPath,
  ledgerMarkdownPath = defaultPaths.ledgerMarkdownPath,
  machineLedgerPath = defaultPaths.machineLedgerPath,
  paritySchemaPath = defaultPaths.paritySchemaPath,
  sourceLockPath = defaultPaths.sourceLockPath,
  backendSecurityChecklistPath = defaultPaths.backendSecurityChecklistPath,
  backendSecurityChecklistSchemaPath = defaultPaths.backendSecurityChecklistSchemaPath,
  backendSecurityChecklistMarkdownPath = defaultPaths.backendSecurityChecklistMarkdownPath,
  adrIndexPath = defaultPaths.adrIndexPath,
  adrDirectoryPath = defaultPaths.adrDirectoryPath,
  repositoryRootPath = repositoryRoot,
  allowedImageRoots,
  mode = 'full',
  sourceLockVerifier = verifySourceLock,
  sourceLockDefinitionVerifier = verifySourceLockDefinition,
  parityLedgerVerifier = verifyParityLedger,
  contractEvidenceVerifier = verifyContractEvidence,
  evidenceReadinessVerifier = verifyEvidenceReadiness
} = {}, { testOnlyOverrides = false } = {}) {
  if (mode !== 'full' && mode !== 'portable') {
    throw new TypeError(`Unknown Phase 0 verification mode: ${mode}`);
  }
  const inputDefinitions = [
    ['baseline', baselinePath, () => readJson(baselinePath)],
    ['baselineSchema', baselineSchemaPath, () => readJson(baselineSchemaPath)],
    ['ledgerMarkdown', ledgerMarkdownPath, () => readFile(ledgerMarkdownPath, 'utf8')],
    ['machineLedger', machineLedgerPath, () => readJson(machineLedgerPath)],
    ['paritySchema', paritySchemaPath, () => readJson(paritySchemaPath)],
    ['sourceLock', sourceLockPath, () => loadSourceLock(sourceLockPath)],
    ['sourceLockBytes', sourceLockPath, () => readFile(sourceLockPath)],
    [
      'backendSecurityChecklistBytes',
      backendSecurityChecklistPath,
      () => readFile(backendSecurityChecklistPath)
    ],
    [
      'backendSecurityChecklistSchema',
      backendSecurityChecklistSchemaPath,
      () => readJson(backendSecurityChecklistSchemaPath)
    ],
    [
      'backendSecurityChecklistMarkdownBytes',
      backendSecurityChecklistMarkdownPath,
      () => readFile(backendSecurityChecklistMarkdownPath)
    ],
    ['adrIndex', adrIndexPath, () => readFile(adrIndexPath, 'utf8')],
    ...adrDefinitions.map(([id, filename]) => [
      id,
      resolve(adrDirectoryPath, filename),
      () => readFile(resolve(adrDirectoryPath, filename), 'utf8')
    ])
  ];
  const settledInputs = await Promise.allSettled(
    inputDefinitions.map(([, , loader]) => loader())
  );
  const inputFindings = [];
  const inputs = {};
  settledInputs.forEach((result, index) => {
    const [name, path] = inputDefinitions[index];
    if (result.status === 'fulfilled') {
      inputs[name] = result.value;
    } else {
      inputFindings.push(
        externalFailureFinding('input.read_failed', path, result.reason)
      );
    }
  });
  if (inputFindings.length > 0) throw new Phase0BaselineError(inputFindings);

  const sourceLockFilePath = await realpath(sourceLockPath);
  const sourceLockFileSha256 = createHash('sha256')
    .update(inputs.sourceLockBytes)
    .digest('hex');

  const portable = mode === 'portable';
  const unavailablePortableSourceVerifier = async () => {
    throw new TypeError(
      'portable Phase 0 verification has no authorized immutable-source provisioning'
    );
  };
  const preflightResults = await Promise.allSettled([
    portable
      ? sourceLockDefinitionVerifier({ lockFilePath: sourceLockPath })
      : sourceLockVerifier({ lockFilePath: sourceLockPath }),
    parityLedgerVerifier({
      ledger: inputs.machineLedger,
      markdown: inputs.ledgerMarkdown,
      schema: inputs.paritySchema,
      repositoryRootPath,
      sourceLockFilePath: sourceLockPath,
      sourceLockVerifier: portable
        ? unavailablePortableSourceVerifier
        : sourceLockVerifier
    }),
    contractEvidenceVerifier({ repositoryRootPath, expectedMobileCommit: null }),
    evidenceReadinessVerifier({
      repositoryRootPath,
      policyPath: resolve(repositoryRootPath, 'docs/evidence/trust-policy.v1.json')
    })
  ]);
  const preflightFindings = [];
  if (testOnlyOverrides) {
    const executedOverrides = [
      portable
        ? sourceLockDefinitionVerifier !== verifySourceLockDefinition
        : sourceLockVerifier !== verifySourceLock,
      parityLedgerVerifier !== verifyParityLedger,
      contractEvidenceVerifier !== verifyContractEvidence,
      evidenceReadinessVerifier !== verifyEvidenceReadiness
    ];
    if (executedOverrides.some(Boolean)) {
      preflightFindings.push({
        code: 'preflight.test_verifier_result_untrusted',
        path: 'options',
        message:
          'Injected verifier results may exercise rejection paths but can never produce a verified Phase 0 result'
      });
    }
  }
  if (preflightResults[0].status === 'rejected') {
    preflightFindings.push(
      externalFailureFinding(
        'preflight.source_lock_failed',
        sourceLockPath,
        preflightResults[0].reason
      )
    );
  } else {
    const sourceLockResult = preflightResults[0].value;
    const validSourceLockResult = portable
      ? sourceLockResult?.mode === 'schema-only' &&
        sourceLockResult?.definitionValid === true &&
        sourceLockResult?.lockVersion === inputs.sourceLock.version &&
        sourceLockResult?.repositoryCount === inputs.sourceLock.repositories.length &&
        sourceLockResult?.sourceLockVerified === false &&
        sourceLockResult?.fullVerificationStatus === 'BLOCKED' &&
        ['canonical-file', 'alternate-file'].includes(sourceLockResult?.inputMode) &&
        sourceLockResult?.lockFilePath === sourceLockFilePath &&
        sourceLockResult?.lockFileSha256 === sourceLockFileSha256
      : sourceLockResult?.ok === true &&
        sourceLockResult?.lockVersion === inputs.sourceLock.version &&
        sourceLockResult?.sourceLockVerified === true &&
        sourceLockResult?.fullVerificationStatus === 'PASS' &&
        sourceLockResult?.inputMode === 'canonical-file' &&
        sourceLockResult?.lockFilePath === sourceLockFilePath &&
        sourceLockResult?.lockFileSha256 === sourceLockFileSha256 &&
        Array.isArray(sourceLockResult?.repositories) &&
        sourceLockResult.repositories.length === inputs.sourceLock.repositories.length &&
        sourceLockResult.repositories.every((actualRepository, index) => {
          const expectedRepository = inputs.sourceLock.repositories[index];
          return (
            actualRepository?.id === expectedRepository.id &&
            actualRepository?.path === expectedRepository.path &&
            actualRepository?.branch === expectedRepository.branch &&
            actualRepository?.commit === expectedRepository.commit &&
            JSON.stringify(actualRepository?.statusLines) ===
              JSON.stringify(expectedRepository.allowedStatusLines)
          );
        });
    if (!validSourceLockResult) {
      preflightFindings.push({
        code: 'preflight.source_lock_invalid_result',
        path: sourceLockPath,
        message: portable
          ? 'Portable verification requires a valid definition result that explicitly leaves the full source lock BLOCKED'
          : 'Full verification requires the immutable source-lock verifier to return ok:true',
        actual: sourceLockResult
      });
    }
  }
  if (preflightResults[2].status === 'rejected') {
    preflightFindings.push(
      externalFailureFinding(
        'preflight.contract_registry_failed',
        resolve(repositoryRootPath, 'docs/contracts/operation-schema-registry.json'),
        preflightResults[2].reason
      )
    );
  } else {
    const contractResult = preflightResults[2].value;
    if (
      contractResult?.ok !== true ||
      contractResult?.artifactValid !== true ||
      contractResult?.status !== 'BLOCKED' ||
      contractResult?.readiness !== 'BLOCKED' ||
      contractResult?.contractReady !== false ||
      contractResult?.familyCount !== 6 ||
      contractResult?.inventoryGroupCount !== 28 ||
      contractResult?.unresolvedInventoryGroupCount !== 28 ||
      contractResult?.operationCount !== 0 ||
      !Array.isArray(contractResult?.blockers) ||
      contractResult.blockers.length === 0
    ) {
      preflightFindings.push({
        code: 'preflight.contract_registry_invalid_result',
        path: resolve(repositoryRootPath, 'docs/contracts/operation-schema-registry.json'),
        message:
          'Phase 0 requires an internally valid contract registry that remains fully unresolved and BLOCKED',
        actual: contractResult
      });
    }
  }
  if (preflightResults[3].status === 'rejected') {
    preflightFindings.push(
      externalFailureFinding(
        'preflight.evidence_policy_failed',
        resolve(repositoryRootPath, 'docs/evidence/trust-policy.v1.json'),
        preflightResults[3].reason
      )
    );
  } else {
    const evidenceResult = preflightResults[3].value;
    if (
      evidenceResult?.ok !== false ||
      evidenceResult?.status !== 'BLOCKED' ||
      evidenceResult?.policyStatus !== 'PROPOSED_BLOCKED' ||
      evidenceResult?.subject?.selector !== 'SELF' ||
      !Array.isArray(evidenceResult?.blockers) ||
      evidenceResult.blockers.length === 0
    ) {
      preflightFindings.push({
        code: 'preflight.evidence_policy_invalid_result',
        path: resolve(repositoryRootPath, 'docs/evidence/trust-policy.v1.json'),
        message:
          'Phase 0 requires the proposed evidence trust policy and semantic verifier to remain explicitly BLOCKED',
        actual: evidenceResult
      });
    }
  }
  if (preflightResults[1].status === 'rejected') {
    preflightFindings.push(
      externalFailureFinding(
        'preflight.parity_ledger_failed',
        ledgerMarkdownPath,
        preflightResults[1].reason
      )
    );
  } else {
    const parityResult = preflightResults[1].value;
    const expectedRowCount = inputs.machineLedger.sections.reduce(
      (count, section) => count + section.rows.length,
      0
    );
    if (
      parityResult?.ok !== true ||
      parityResult?.version !== inputs.machineLedger.version ||
      parityResult?.sectionCount !== inputs.machineLedger.sections.length ||
      parityResult?.rowCount !== expectedRowCount
    ) {
      preflightFindings.push({
        code: 'preflight.parity_ledger_invalid_result',
        path: ledgerMarkdownPath,
        message:
          'Phase 0 verification requires a successful parity-ledger result matching the loaded ledger version and inventory',
        actual: parityResult
      });
    }
  }

  let validationResult;
  try {
    validationResult = await validatePhase0Baseline({
      baseline: inputs.baseline,
      schema: inputs.baselineSchema,
      machineLedger: inputs.machineLedger,
      sourceLock: inputs.sourceLock,
      backendSecurityChecklistBytes: inputs.backendSecurityChecklistBytes,
      backendSecurityChecklistSchema: inputs.backendSecurityChecklistSchema,
      backendSecurityChecklistMarkdownBytes: inputs.backendSecurityChecklistMarkdownBytes,
      adrIndexMarkdown: inputs.adrIndex,
      adrDocuments: Object.fromEntries(
        adrDefinitions.map(([id]) => [id, inputs[id]])
      ),
      repositoryRootPath,
      allowedImageRoots:
        allowedImageRoots ?? [
          inputs.sourceLock.repositories.find((repository) => repository.id === 'frontend')?.path,
          resolve(repositoryRootPath, 'artifacts'),
          resolve(repositoryRootPath, 'test-results')
        ].filter(Boolean),
      verifyExternalFiles: !portable
    });
  } catch (error) {
    if (error instanceof Phase0BaselineError) {
      preflightFindings.push(...error.findings);
    } else {
      throw error;
    }
  }

  if (preflightFindings.length > 0) throw new Phase0BaselineError(preflightFindings);
  if (portable) {
    const {
      ok: _fullVerificationOnly,
      portableValidationPassed: _portableValidationOnly,
      validationScope: _baselineValidationScope,
      externalEvidenceVerified: _baselineExternalEvidence,
      fullVerificationStatus: _baselineFullStatus,
      ...portableValidation
    } = validationResult;
    return {
      portableChecksPassed: true,
      validationScope: 'portable-phase0-preparation',
      ...portableValidation,
      sourceLockDefinitionValid: true,
      sourceLockVerified: false,
      externalEvidenceVerified: false,
      parityLedgerVerified: true,
      adrIndexVerified: true,
      contractRegistryVerified: true,
      contractReady: false,
      evidencePolicyVerified: true,
      evidenceReady: false,
      sourceLockFilePath,
      sourceLockFileSha256,
      fullVerificationStatus: 'BLOCKED'
    };
  }
  return {
    ...validationResult,
    sourceLockVerified: true,
    parityLedgerVerified: true,
    adrIndexVerified: true,
    contractRegistryVerified: true,
    contractReady: false,
    evidencePolicyVerified: true,
    evidenceReady: false,
    sourceLockFilePath,
    sourceLockFileSha256
  };
}

function parseArguments(argv) {
  const options = { mode: 'full' };
  for (const argument of argv) {
    if (argument === '--portable') {
      options.mode = 'portable';
    } else {
      throw new TypeError(`Unknown argument: ${argument}`);
    }
  }
  return options;
}

async function main() {
  try {
    const result = await verifyPhase0Baseline(parseArguments(process.argv.slice(2)));
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } catch (error) {
    if (error instanceof Phase0BaselineError) {
      process.stderr.write(`${JSON.stringify({ ok: false, findings: error.findings }, null, 2)}\n`);
      process.exitCode = 1;
      return;
    }
    throw error;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
