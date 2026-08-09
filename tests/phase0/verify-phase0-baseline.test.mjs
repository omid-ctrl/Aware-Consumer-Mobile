import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  chmod,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rm,
  rmdir,
  symlink,
  writeFile
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  Phase0BaselineError,
  validatePhase0Baseline,
  verifyPhase0Baseline,
  verifyPhase0BaselineForTest
} from '../../scripts/verify-phase0-baseline.mjs';

const baselinePath = new URL('../../docs/phase0-baseline.json', import.meta.url);
const schemaPath = new URL('../../docs/schemas/phase0-baseline.schema.json', import.meta.url);
const ledgerMarkdownPath = new URL('../../docs/PARITY_LEDGER.md', import.meta.url);
const machineLedgerPath = new URL('../../docs/parity-ledger.json', import.meta.url);
const sourceLockPath = new URL('../../source-lock.json', import.meta.url);
const backendSecurityChecklistPath = new URL(
  '../../docs/backend-security-release-checklist.json',
  import.meta.url
);
const backendSecurityChecklistSchemaPath = new URL(
  '../../docs/schemas/backend-security-release-checklist.schema.json',
  import.meta.url
);
const backendSecurityChecklistMarkdownPath = new URL(
  '../../docs/BACKEND_SECURITY_RELEASE_CHECKLIST.md',
  import.meta.url
);
const adrIndexPath = new URL('../../docs/adr/README.md', import.meta.url);
const repositoryRootPath = resolve(fileURLToPath(new URL('../../', import.meta.url)));
const artifactsRootPath = join(repositoryRootPath, 'artifacts');
const syntheticVisualPath = fileURLToPath(
  new URL('../fixtures/visual/reference.fixture', import.meta.url)
);
const syntheticVisualRootPath = dirname(syntheticVisualPath);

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
  const [
    baseline,
    schema,
    ledgerMarkdown,
    machineLedger,
    sourceLock,
    backendSecurityChecklistBytes,
    backendSecurityChecklistSchema,
    backendSecurityChecklistMarkdownBytes,
    adrIndexMarkdown
  ] =
    await Promise.all([
      readFile(baselinePath, 'utf8').then(JSON.parse),
      readFile(schemaPath, 'utf8').then(JSON.parse),
      readFile(ledgerMarkdownPath, 'utf8'),
      readFile(machineLedgerPath, 'utf8').then(JSON.parse),
      readFile(sourceLockPath, 'utf8').then(JSON.parse),
      readFile(backendSecurityChecklistPath),
      readFile(backendSecurityChecklistSchemaPath, 'utf8').then(JSON.parse),
      readFile(backendSecurityChecklistMarkdownPath),
      readFile(adrIndexPath, 'utf8')
    ]);
  const adrDocuments = Object.fromEntries(
    await Promise.all(
      Object.entries(adrFiles).map(async ([id, filename]) => [
        id,
        await readFile(new URL(`../../docs/adr/${filename}`, import.meta.url), 'utf8')
      ])
    )
  );
  const syntheticVisualHash = createHash('sha256')
    .update(await readFile(syntheticVisualPath))
    .digest('hex');
  for (const visual of baseline.visualBaselines) {
    for (const capture of visual.captures) {
      if (capture.imagePath === null) continue;
      capture.imagePath = syntheticVisualPath;
      capture.imageSha256 = syntheticVisualHash;
    }
  }
  return {
    baseline,
    schema,
    ledgerMarkdown,
    machineLedger,
    sourceLock,
    backendSecurityChecklistBytes,
    backendSecurityChecklistSchema,
    backendSecurityChecklistMarkdownBytes,
    adrIndexMarkdown,
    adrDocuments,
    repositoryRootPath,
    allowedImageRoots: [syntheticVisualRootPath]
  };
}

async function validateFixture(value) {
  return validatePhase0Baseline(value);
}

async function expectedSourceLockProvenance() {
  const bytes = await readFile(sourceLockPath);
  return {
    sourceLockFilePath: await realpath(fileURLToPath(sourceLockPath)),
    sourceLockFileSha256: createHash('sha256').update(bytes).digest('hex')
  };
}

async function expectFindings(run, expectations) {
  let caught;
  try {
    await run();
  } catch (error) {
    caught = error;
  }
  assert.ok(caught instanceof Phase0BaselineError, 'expected Phase0BaselineError');
  for (const expectation of expectations) {
    assert.ok(
      caught.findings.some(
        (finding) =>
          (!expectation.code || finding.code === expectation.code) &&
          (!expectation.path || finding.path === expectation.path) &&
          (!Object.hasOwn(expectation, 'actual') || finding.actual === expectation.actual)
      ),
      `missing finding ${JSON.stringify(expectation)} in ${JSON.stringify(caught.findings)}`
    );
  }
}

function firstRetainedCapture(baseline) {
  for (const visual of baseline.visualBaselines) {
    const capture = visual.captures.find((candidate) => candidate.imagePath !== null);
    if (capture) return { visual, capture };
  }
  throw new TypeError('Fixture has no retained capture');
}

function makeContractReady(baseline, fixturePaths) {
  const contract = baseline.contractFixtures[0];
  contract.truth = 'FIXTURE';
  contract.fixturePaths = fixturePaths;
  contract.sanitizationStatus = 'SANITIZED';
  contract.status = 'READY';
  contract.blockerId = null;
  return contract;
}

function portableRelativePath(filePath) {
  return relative(repositoryRootPath, filePath).split(sep).join('/');
}

async function withContractFixtureDirectory(run) {
  let createdArtifactsRoot = false;
  try {
    await lstat(artifactsRootPath);
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
    await mkdir(artifactsRootPath, { recursive: true });
    createdArtifactsRoot = true;
  }
  const directoryPath = await mkdtemp(join(artifactsRootPath, 'phase0-contract-'));
  try {
    await run({
      directoryPath,
      absolutePath: (name) => join(directoryPath, name),
      fixturePath: (name) => portableRelativePath(join(directoryPath, name))
    });
  } finally {
    await rm(directoryPath, { recursive: true, force: true });
    if (createdArtifactsRoot) {
      try {
        await rmdir(artifactsRootPath);
      } catch (error) {
        if (error?.code !== 'ENOENT' && error?.code !== 'ENOTEMPTY') throw error;
      }
    }
  }
}

test('X-001-U-074_phase0_baseline_passes_but_never_claims_phase0_ready', {
  skip: process.env.AWARE_CI_PORTABLE === '1'
}, async () => {
  const result = await verifyPhase0Baseline();
  const sourceLockProvenance = await expectedSourceLockProvenance();
  assert.deepEqual(result, {
    ok: true,
    artifactValid: true,
    phase0Ready: false,
    baselineStatus: 'BLOCKED',
    routeCount: 23,
    debtCount: 10,
    contractFixtureCount: 6,
    blockerCount: 10,
    openBlockerCount: 10,
    captureCount: 32,
    sourceLockVerified: true,
    parityLedgerVerified: true,
    adrIndexVerified: true,
    contractRegistryVerified: true,
    contractReady: false,
    evidencePolicyVerified: true,
    evidenceReady: false,
    ...sourceLockProvenance
  });
});

test('X-001-U-020_phase0_baseline_rejects_missing_route', async () => {
  const value = await fixture();
  value.baseline.visualBaselines.pop();
  await expectFindings(() => validateFixture(value), [
    { code: 'inventory.coverage_mismatch', path: 'visualBaselines' }
  ]);
});

test('X-001-U-021_phase0_baseline_rejects_unknown_blocker_reference', async () => {
  const value = await fixture();
  value.baseline.visualBaselines[0].blockerId = 'BL-P0-999';
  await expectFindings(() => validateFixture(value), [
    { code: 'status.unknown_blocker', path: 'visualBaselines.R-001.blockerId' }
  ]);
});

test('X-001-U-022_phase0_baseline_rejects_invalid_status_and_evidence_vocabularies', async () => {
  const value = await fixture();
  value.baseline.visualBaselines[0].status = 'PASS';
  value.baseline.visualBaselines[0].fixtureLabel = 'SOURCE_SCREENSHOT';
  value.baseline.visualBaselines[0].captures[0].status = 'VERIFIED';
  await expectFindings(() => validateFixture(value), [
    { code: 'baseline.schema.enum', path: '$.visualBaselines[0].status' },
    { code: 'baseline.schema.enum', path: '$.visualBaselines[0].fixtureLabel' },
    { code: 'baseline.schema.enum', path: '$.visualBaselines[0].captures[0].status' }
  ]);
});

test('X-001-U-023_phase0_baseline_rejects_duplicate_ids', async () => {
  const value = await fixture();
  value.baseline.visualBaselines.push(
    structuredClone(value.baseline.visualBaselines[0])
  );
  await expectFindings(() => validateFixture(value), [
    { code: 'inventory.duplicate_id', path: 'visualBaselines' }
  ]);
});

test('X-001-U-024_phase0_schema_rejects_missing_policy_and_blocker_evidence_fields', async () => {
  const value = await fixture();
  delete value.baseline.visualBaselinePolicy.copyPolicy;
  delete value.baseline.blockers[0].evidence;
  value.baseline.blockers[0].workCompleted = ['   '];
  await expectFindings(() => validateFixture(value), [
    {
      code: 'baseline.schema.required',
      path: '$.visualBaselinePolicy.copyPolicy'
    },
    { code: 'baseline.schema.required', path: '$.blockers[0].evidence' },
    {
      code: 'evidence.blank_value',
      path: 'blockers.BL-P0-001.workCompleted[0]'
    }
  ]);
});

test('X-001-U-025_phase0_baseline_rejects_source_lock_version_and_commit_drift', async () => {
  const value = await fixture();
  value.baseline.sourceLockVersion = 99;
  value.baseline.sourceCommits.frontend = '0'.repeat(40);
  await expectFindings(() => validateFixture(value), [
    { code: 'source_lock.version_mismatch', path: 'sourceLockVersion' },
    { code: 'source_lock.commit_mismatch', path: 'sourceCommits.frontend' }
  ]);
});

test('X-001-U-026_phase0_baseline_rejects_duplicate_or_empty_contract_inventory', async () => {
  const value = await fixture();
  value.baseline.contractFixtures[1].id = 'CF-AUTH-001';
  value.baseline.contractFixtures[1].operations = [];
  value.baseline.contractFixtures[2].provenance = ['frontend invoke call sites'];
  await expectFindings(() => validateFixture(value), [
    { code: 'inventory.duplicate_id', path: 'contractFixtures' },
    {
      code: 'baseline.schema.min_items',
      path: '$.contractFixtures[1].operations'
    },
    {
      code: 'contract.audit_provenance_missing',
      path: 'contractFixtures.CF-EDGE-001.provenance'
    }
  ]);
});

test('X-001-U-027_phase0_baseline_rejects_ready_visual_marked_unavailable', async () => {
  const value = await fixture();
  const visual = value.baseline.visualBaselines[0];
  visual.status = 'READY';
  visual.blockerId = null;
  await expectFindings(() => validateFixture(value), [
    { code: 'visual.ready_unavailable', path: 'visualBaselines.R-001.fixtureLabel' }
  ]);
});

test('X-001-U-028_phase0_baseline_rejects_ready_contract_marked_unavailable', async () => {
  const value = await fixture();
  const contract = value.baseline.contractFixtures[0];
  contract.status = 'READY';
  contract.blockerId = null;
  await expectFindings(() => validateFixture(value), [
    { code: 'contract.ready_unavailable', path: 'contractFixtures.CF-AUTH-001.truth' }
  ]);
});

test('X-001-U-029_phase0_baseline_rejects_references_to_resolved_blockers', async () => {
  const value = await fixture();
  value.baseline.blockers.find((blocker) => blocker.id === 'BL-P0-006').status = 'RESOLVED';
  await expectFindings(() => validateFixture(value), [
    {
      code: 'status.resolved_blocker_reference',
      path: 'visualBaselines.R-001.blockerId'
    }
  ]);
});

test('X-001-U-030_phase0_baseline_rejects_fake_image_hash', async () => {
  const value = await fixture();
  const { visual, capture } = firstRetainedCapture(value.baseline);
  capture.imageSha256 = '0'.repeat(64);
  await expectFindings(() => validateFixture(value), [
    {
      code: 'capture.image_hash_mismatch',
      path: `visualBaselines.${visual.id}.captures[0].imageSha256`
    }
  ]);
});

test('X-001-U-031_phase0_baseline_rejects_missing_referenced_image', async () => {
  const value = await fixture();
  const { visual, capture } = firstRetainedCapture(value.baseline);
  capture.imagePath = join(syntheticVisualRootPath, 'definitely-missing-phase0-image.png');
  await expectFindings(() => validateFixture(value), [
    {
      code: 'capture.image_read_failed',
      path: `visualBaselines.${visual.id}.captures[0].imagePath`
    }
  ]);
});

test('X-001-U-032_phase0_baseline_rejects_changed_web_debt_meaning', async () => {
  const value = await fixture();
  value.baseline.knownWebDebt[0].nativeRequirement = 'Treat the web debt as native parity.';
  await expectFindings(() => validateFixture(value), [
    {
      code: 'ledger.debt_meaning_drift',
      path: 'knownWebDebt.WD-001.nativeRequirement'
    }
  ]);
});

test('X-001-U-033_phase0_baseline_rejects_unknown_affected_ledger_id', async () => {
  const value = await fixture();
  value.baseline.blockers[0].affectedLedgerIds.push('X-999');
  await expectFindings(() => validateFixture(value), [
    {
      code: 'ledger.unknown_affected_id',
      path: 'blockers.BL-P0-001.affectedLedgerIds'
    }
  ]);
});

test('X-001-U-034_phase0_verifier_rejects_markdown_drift_before_baseline_validation', async () => {
  const temporaryDirectory = await mkdtemp(join(tmpdir(), 'phase0-markdown-drift-'));
  const driftedLedgerPath = join(temporaryDirectory, 'PARITY_LEDGER.md');
  try {
    const markdown = await readFile(ledgerMarkdownPath, 'utf8');
    await writeFile(
      driftedLedgerPath,
      markdown.replace('/; src/app/page.tsx, LandingView.tsx', '/drift; src/app/page.tsx, LandingView.tsx'),
      'utf8'
    );
    await expectFindings(
      () => verifyPhase0BaselineForTest({ ledgerMarkdownPath: driftedLedgerPath, mode: 'portable' }),
      [{ code: 'preflight.parity_ledger_failed', path: driftedLedgerPath }]
    );
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
});

test('X-001-U-035_phase0_baseline_keeps_material_proposed_adr_blocker_open', async () => {
  const value = await fixture();
  value.baseline.blockers.find((blocker) => blocker.id === 'BL-P0-010').status = 'RESOLVED';
  await expectFindings(() => validateFixture(value), [
    {
      code: 'adr.proposed_decision_blocker_closed',
      path: 'blockers.BL-P0-010.status'
    }
  ]);
});

test('X-001-U-036_phase0_baseline_rejects_adr_index_and_file_status_mismatch', async () => {
  const value = await fixture();
  value.adrIndexMarkdown = value.adrIndexMarkdown.replace(
    '| ADR-005 | Authentication providers and native callback policy | Proposed;',
    '| ADR-005 | Authentication providers and native callback policy | Accepted;'
  );
  await expectFindings(() => validateFixture(value), [
    { code: 'adr.index_status_contradiction', path: 'adrIndex.ADR-005.status' },
    { code: 'adr.index_document_mismatch', path: 'adrDocuments.ADR-005.status' }
  ]);
});

test('X-001-U-037_phase0_baseline_requires_every_indexed_adr_file', async () => {
  const value = await fixture();
  delete value.adrDocuments['ADR-010'];
  await expectFindings(() => validateFixture(value), [
    { code: 'adr.document_missing', path: 'adrDocuments.ADR-010' }
  ]);
});

test('X-001-U-038_phase0_baseline_requires_all_adr007_backend_mappings', async () => {
  const value = await fixture();
  const blocker = value.baseline.blockers.find((candidate) => candidate.id === 'BL-P0-007');
  blocker.affectedLedgerIds = blocker.affectedLedgerIds.filter(
    (id) => id !== 'X-014' && id !== 'X-021'
  );
  await expectFindings(() => validateFixture(value), [
    {
      code: 'adr.backend_blocker_mapping_missing',
      path: 'blockers.BL-P0-007.affectedLedgerIds',
      actual: 'X-014'
    },
    {
      code: 'adr.backend_blocker_mapping_missing',
      path: 'blockers.BL-P0-007.affectedLedgerIds',
      actual: 'X-021'
    }
  ]);
});

test('X-027-U-001_phase0_baseline_requires_every_backend_stop_ship_row', async () => {
  const value = await fixture();
  const checklist = JSON.parse(value.backendSecurityChecklistBytes.toString('utf8'));
  checklist.items = checklist.items.filter((item) => item.id !== 'BSR-012');
  value.backendSecurityChecklistBytes = Buffer.from(`${JSON.stringify(checklist, null, 2)}\n`);
  await expectFindings(() => validateFixture(value), [
    {
      code: 'backend_checklist.entry_missing',
      path: 'backendSecurityChecklist.BSR-012'
    }
  ]);
});

test('X-027-U-002_phase0_baseline_freezes_backend_checklist_rows_fail_closed', async () => {
  const value = await fixture();
  const checklist = JSON.parse(value.backendSecurityChecklistBytes.toString('utf8'));
  checklist.namedBackendOwner = 'named-backend-owner';
  checklist.separateAuthorization = {
    status: 'AUTHORIZED',
    reference: 'untrusted-prose'
  };
  checklist.authorizedStagingRevision = 'staging-revision';
  checklist.items[0].status = 'PASS';
  value.backendSecurityChecklistBytes = Buffer.from(`${JSON.stringify(checklist, null, 2)}\n`);

  await expectFindings(() => validateFixture(value), [
    {
      code: 'backend_checklist.definition_drift',
      path: 'backendSecurityChecklist'
    }
  ]);
});

test('X-027-U-003_phase0_baseline_requires_backend_checklist_traceability', async () => {
  const value = await fixture();
  const blocker = value.baseline.blockers.find((candidate) => candidate.id === 'BL-P0-007');
  blocker.evidence = blocker.evidence.map((entry) =>
    entry
      .replace('docs/backend-security-release-checklist.json', 'docs/CONTRACT_SURFACE_AUDIT.md')
      .replace('docs/BACKEND_SECURITY_RELEASE_CHECKLIST.md', 'docs/CONTRACT_SURFACE_AUDIT.md')
  );
  blocker.workCompleted = blocker.workCompleted.map((entry) =>
    entry
      .replace('docs/backend-security-release-checklist.json', 'docs/CONTRACT_SURFACE_AUDIT.md')
      .replace('docs/BACKEND_SECURITY_RELEASE_CHECKLIST.md', 'docs/CONTRACT_SURFACE_AUDIT.md')
  );
  value.adrDocuments['ADR-007'] = value.adrDocuments['ADR-007']
    .replace('docs/backend-security-release-checklist.json', 'docs/CONTRACT_SURFACE_AUDIT.md')
    .replace('docs/BACKEND_SECURITY_RELEASE_CHECKLIST.md', 'docs/CONTRACT_SURFACE_AUDIT.md');

  await expectFindings(() => validateFixture(value), [
    {
      code: 'backend_checklist.blocker_reference_missing',
      path: 'blockers.BL-P0-007'
    },
    {
      code: 'backend_checklist.adr_reference_missing',
      path: 'adrDocuments.ADR-007'
    }
  ]);
});

test('X-027-U-004_phase0_preflight_requires_the_backend_checklist_file', async (context) => {
  const temporaryDirectory = await mkdtemp(join(tmpdir(), 'phase0-missing-backend-checklist-'));
  context.after(() => rm(temporaryDirectory, { recursive: true, force: true }));
  const missingPath = join(temporaryDirectory, 'backend-security-release-checklist.json');

  await expectFindings(
    () =>
      verifyPhase0BaselineForTest({
        mode: 'portable',
        backendSecurityChecklistPath: missingPath
      }),
    [{ code: 'input.read_failed', path: missingPath }]
  );
});

test('X-027-U-005_phase0_baseline_rejects_backend_checklist_semantic_erasure', async () => {
  const value = await fixture();
  const checklist = JSON.parse(value.backendSecurityChecklistBytes.toString('utf8'));
  for (const item of checklist.items) {
    item.stopShipGate = 'x';
    item.affectedContractIds = ['AC-UNK-001'];
    item.affectedLedgerIds = ['X-027'];
    item.requiredEvidenceIds = ['BE-01'];
    item.exclusionPolicy = 'ACCEPTED_SCOPE_REMOVAL_ONLY';
  }
  value.backendSecurityChecklistBytes = Buffer.from(`${JSON.stringify(checklist, null, 2)}\n`);

  await expectFindings(() => validateFixture(value), [
    {
      code: 'backend_checklist.definition_drift',
      path: 'backendSecurityChecklist'
    }
  ]);
});

test('X-027-U-006_phase0_baseline_rejects_hidden_or_conflicting_markdown_state', async () => {
  const value = await fixture();
  const markdown = value.backendSecurityChecklistMarkdownBytes.toString('utf8');
  value.backendSecurityChecklistMarkdownBytes = Buffer.from(
    markdown.replace(
      'Overall status: **BLOCKED / UNVERIFIED**',
      'Overall status: **READY**\n<!-- Overall status: **BLOCKED / UNVERIFIED** -->'
    )
  );

  await expectFindings(() => validateFixture(value), [
    {
      code: 'backend_checklist.markdown_mirror_drift',
      path: 'backendSecurityChecklistMarkdown'
    },
    {
      code: 'backend_checklist.markdown_comment_forbidden',
      path: 'backendSecurityChecklistMarkdown'
    }
  ]);
});

test('X-001-U-039_phase0_baseline_rejects_incomplete_or_invalid_capture_semantics', async () => {
  const value = await fixture();
  value.baseline.visualBaselines[0].captures[0].status = 'READY';
  const { visual, capture } = firstRetainedCapture(value.baseline);
  capture.viewport = { width: 0, height: 844, unit: 'CSS_PX' };
  capture.fontScale = 0;
  capture.captureDate = '2026-02-31';
  await expectFindings(() => validateFixture(value), [
    {
      code: 'capture.ready_missing_evidence',
      path: 'visualBaselines.R-001.captures[0]'
    },
    {
      code: 'capture.invalid_viewport',
      path: `visualBaselines.${visual.id}.captures[0].viewport`
    },
    {
      code: 'capture.invalid_font_scale',
      path: `visualBaselines.${visual.id}.captures[0].fontScale`
    },
    {
      code: 'capture.invalid_capture_date',
      path: `visualBaselines.${visual.id}.captures[0].captureDate`
    }
  ]);
});

test('X-001-U-064_phase0_ready_contract_stays_blocked_until_semantic_schema_exists', async () => {
  await withContractFixtureDirectory(async ({ absolutePath, fixturePath }) => {
    await Promise.all([
      writeFile(absolutePath('auth.positive.json'), '{"result":"allowed"}\n', 'utf8'),
      writeFile(absolutePath('auth.negative.json'), '{"error":"denied"}\n', 'utf8')
    ]);
    const value = await fixture();
    makeContractReady(value.baseline, [
      fixturePath('auth.positive.json'),
      fixturePath('auth.negative.json')
    ]);

    await expectFindings(() => validateFixture(value), [
      {
        code: 'contract.semantic_evidence_gate_unimplemented',
        path: 'contractFixtures.CF-AUTH-001.status'
      }
    ]);
  });
});

test('X-001-U-065_phase0_ready_contract_rejects_fake_prose_fixture_paths', async () => {
  const value = await fixture();
  makeContractReady(value.baseline, ['positive example retained', 'negative example retained']);
  await expectFindings(() => validateFixture(value), [
    {
      code: 'contract.fixture_root_not_allowed',
      path: 'contractFixtures.CF-AUTH-001.fixturePaths[0]'
    },
    {
      code: 'contract.fixture_root_not_allowed',
      path: 'contractFixtures.CF-AUTH-001.fixturePaths[1]'
    }
  ]);
});

test('X-001-U-066_phase0_ready_contract_rejects_absolute_fixture_path', async () => {
  await withContractFixtureDirectory(async ({ absolutePath, fixturePath }) => {
    await Promise.all([
      writeFile(absolutePath('auth.positive.json'), '{}\n', 'utf8'),
      writeFile(absolutePath('auth.negative.json'), '{}\n', 'utf8')
    ]);
    const value = await fixture();
    makeContractReady(value.baseline, [
      absolutePath('auth.positive.json'),
      fixturePath('auth.negative.json')
    ]);
    await expectFindings(() => validateFixture(value), [
      {
        code: 'contract.fixture_absolute',
        path: 'contractFixtures.CF-AUTH-001.fixturePaths[0]'
      }
    ]);
  });
});

test('X-001-U-067_phase0_contract_rejects_traversal_and_unapproved_roots', async () => {
  const value = await fixture();
  value.baseline.contractFixtures[0].fixturePaths = [
    'artifacts/../../../tmp/outside.positive.json',
    'docs/PARITY_LEDGER.md'
  ];
  await expectFindings(() => validateFixture(value), [
    {
      code: 'contract.fixture_not_normalized',
      path: 'contractFixtures.CF-AUTH-001.fixturePaths[0]'
    },
    {
      code: 'contract.fixture_root_not_allowed',
      path: 'contractFixtures.CF-AUTH-001.fixturePaths[1]'
    }
  ]);
});

test('X-001-U-068_phase0_contract_rejects_missing_repo_local_fixture', async () => {
  const value = await fixture();
  value.baseline.contractFixtures[0].fixturePaths = [
    'artifacts/definitely-missing-phase0/contract.positive.json'
  ];
  await expectFindings(() => validateFixture(value), [
    {
      code: 'contract.fixture_missing',
      path: 'contractFixtures.CF-AUTH-001.fixturePaths[0]'
    }
  ]);
});

test('X-001-U-069_phase0_ready_contract_rejects_symlink_fixture', async () => {
  await withContractFixtureDirectory(async ({ absolutePath, fixturePath }) => {
    await Promise.all([
      writeFile(absolutePath('auth-target.positive.json'), '{}\n', 'utf8'),
      writeFile(absolutePath('auth.negative.json'), '{}\n', 'utf8')
    ]);
    await symlink('auth-target.positive.json', absolutePath('auth.positive.json'));
    const value = await fixture();
    makeContractReady(value.baseline, [
      fixturePath('auth.positive.json'),
      fixturePath('auth.negative.json')
    ]);
    await expectFindings(() => validateFixture(value), [
      {
        code: 'contract.fixture_symlink',
        path: 'contractFixtures.CF-AUTH-001.fixturePaths[0]'
      }
    ]);
  });
});

test('X-001-U-070_phase0_ready_contract_rejects_non_regular_fixture', async () => {
  await withContractFixtureDirectory(async ({ absolutePath, fixturePath }) => {
    await Promise.all([
      mkdir(absolutePath('auth.positive.json')),
      writeFile(absolutePath('auth.negative.json'), '{}\n', 'utf8')
    ]);
    const value = await fixture();
    makeContractReady(value.baseline, [
      fixturePath('auth.positive.json'),
      fixturePath('auth.negative.json')
    ]);
    await expectFindings(() => validateFixture(value), [
      {
        code: 'contract.fixture_not_regular',
        path: 'contractFixtures.CF-AUTH-001.fixturePaths[0]'
      }
    ]);
  });
});

test('X-001-U-071_phase0_ready_contract_requires_negative_example', async () => {
  await withContractFixtureDirectory(async ({ absolutePath, fixturePath }) => {
    await Promise.all([
      writeFile(absolutePath('auth.positive.json'), '{}\n', 'utf8'),
      writeFile(absolutePath('refresh.positive.json'), '{}\n', 'utf8')
    ]);
    const value = await fixture();
    makeContractReady(value.baseline, [
      fixturePath('auth.positive.json'),
      fixturePath('refresh.positive.json')
    ]);
    await expectFindings(() => validateFixture(value), [
      {
        code: 'contract.ready_missing_negative_fixture',
        path: 'contractFixtures.CF-AUTH-001.fixturePaths'
      }
    ]);
  });
});

test('X-001-U-072_phase0_ready_contract_rejects_ambiguous_case_filename', async () => {
  await withContractFixtureDirectory(async ({ absolutePath, fixturePath }) => {
    await Promise.all([
      writeFile(absolutePath('auth.positive-negative.json'), '{}\n', 'utf8'),
      writeFile(absolutePath('auth.negative.json'), '{}\n', 'utf8')
    ]);
    const value = await fixture();
    makeContractReady(value.baseline, [
      fixturePath('auth.positive-negative.json'),
      fixturePath('auth.negative.json')
    ]);
    await expectFindings(() => validateFixture(value), [
      {
        code: 'contract.fixture_case_ambiguous',
        path: 'contractFixtures.CF-AUTH-001.fixturePaths[0]'
      },
      {
        code: 'contract.ready_missing_positive_fixture',
        path: 'contractFixtures.CF-AUTH-001.fixturePaths'
      }
    ]);
  });
});

test('X-001-U-073_phase0_web_debt_cannot_close_without_closure_evidence_schema', async () => {
  const value = await fixture();
  value.baseline.knownWebDebt[0].status = 'ACCEPTED';
  await expectFindings(() => validateFixture(value), [
    { code: 'baseline.schema.const', path: '$.knownWebDebt[0].status' },
    { code: 'debt.status_not_open', path: 'knownWebDebt.WD-001.status' }
  ]);
});

test('X-001-U-156_phase0_blockers_cannot_resolve_without_typed_closure_evidence', async () => {
  const value = await fixture();
  value.baseline.blockers.find((blocker) => blocker.id === 'BL-P0-001').status =
    'RESOLVED';
  await expectFindings(() => validateFixture(value), [
    {
      code: 'blocker.status_not_open',
      path: 'blockers.BL-P0-001.status'
    }
  ]);
});

test('X-001-U-075_phase0_ready_contract_rejects_zero_byte_fixture', async () => {
  await withContractFixtureDirectory(async ({ absolutePath, fixturePath }) => {
    await Promise.all([
      writeFile(absolutePath('auth.positive.json'), '', 'utf8'),
      writeFile(absolutePath('auth.negative.json'), '{}\n', 'utf8')
    ]);
    const value = await fixture();
    makeContractReady(value.baseline, [
      fixturePath('auth.positive.json'),
      fixturePath('auth.negative.json')
    ]);
    await expectFindings(() => validateFixture(value), [
      {
        code: 'contract.fixture_empty',
        path: 'contractFixtures.CF-AUTH-001.fixturePaths[0]'
      }
    ]);
  });
});

test('X-001-U-076_phase0_ready_contract_rejects_unreadable_fixture', async () => {
  await withContractFixtureDirectory(async ({ absolutePath, fixturePath }) => {
    const positivePath = absolutePath('auth.positive.json');
    await Promise.all([
      writeFile(positivePath, '{}\n', 'utf8'),
      writeFile(absolutePath('auth.negative.json'), '{}\n', 'utf8')
    ]);
    await chmod(positivePath, 0o000);
    try {
      const value = await fixture();
      makeContractReady(value.baseline, [
        fixturePath('auth.positive.json'),
        fixturePath('auth.negative.json')
      ]);
      await expectFindings(() => validateFixture(value), [
        {
          code: 'contract.fixture_unreadable',
          path: 'contractFixtures.CF-AUTH-001.fixturePaths[0]'
        }
      ]);
    } finally {
      await chmod(positivePath, 0o600);
    }
  });
});

test('X-001-U-077_phase0_rejects_orphan_product_decision_blocker_mapping', async () => {
  const value = await fixture();
  value.baseline.blockers
    .find((blocker) => blocker.id === 'BL-P0-010')
    .affectedLedgerIds.push('X-023');
  await expectFindings(() => validateFixture(value), [
    {
      code: 'adr.decision_blocker_mapping_orphan',
      path: 'blockers.BL-P0-010.affectedLedgerIds',
      actual: 'X-023'
    }
  ]);
});

test('X-001-U-078_phase0_rejects_symlinked_visual_evidence', async () => {
  await withContractFixtureDirectory(async ({ directoryPath, absolutePath }) => {
    const imageContents = Buffer.from('retained visual evidence');
    const targetPath = absolutePath('capture-target.png');
    const symlinkPath = absolutePath('capture.png');
    await writeFile(targetPath, imageContents);
    await symlink('capture-target.png', symlinkPath);

    const value = await fixture();
    const { visual, capture } = firstRetainedCapture(value.baseline);
    const captureIndex = visual.captures.indexOf(capture);
    capture.imagePath = symlinkPath;
    capture.imageSha256 = createHash('sha256').update(imageContents).digest('hex');
    value.allowedImageRoots.push(directoryPath);

    await expectFindings(() => validateFixture(value), [
      {
        code: 'capture.image_symlink_path',
        path: `visualBaselines.${visual.id}.captures[${captureIndex}].imagePath`
      }
    ]);
  });
});

test('X-001-U-088_phase0_contract_rejects_a_symlinked_parent_directory', async () => {
  await withContractFixtureDirectory(async ({ absolutePath, fixturePath }) => {
    await mkdir(absolutePath('real-contracts'));
    await Promise.all([
      writeFile(absolutePath('real-contracts/auth.positive.json'), '{}\n', 'utf8'),
      writeFile(absolutePath('real-contracts/auth.negative.json'), '{}\n', 'utf8')
    ]);
    await symlink('real-contracts', absolutePath('linked-contracts'));
    const value = await fixture();
    makeContractReady(value.baseline, [
      fixturePath('linked-contracts/auth.positive.json'),
      fixturePath('linked-contracts/auth.negative.json')
    ]);

    await expectFindings(() => validateFixture(value), [
      {
        code: 'contract.fixture_symlink',
        path: 'contractFixtures.CF-AUTH-001.fixturePaths[0]'
      },
      {
        code: 'contract.fixture_symlink',
        path: 'contractFixtures.CF-AUTH-001.fixturePaths[1]'
      }
    ]);
  });
});

test('X-001-U-089_phase0_visual_evidence_rejects_a_symlinked_parent_directory', async () => {
  await withContractFixtureDirectory(async ({ directoryPath, absolutePath }) => {
    const imageContents = Buffer.from('retained visual evidence');
    await mkdir(absolutePath('real-visuals'));
    await writeFile(absolutePath('real-visuals/capture.png'), imageContents);
    await symlink('real-visuals', absolutePath('linked-visuals'));

    const value = await fixture();
    const { visual, capture } = firstRetainedCapture(value.baseline);
    const captureIndex = visual.captures.indexOf(capture);
    capture.imagePath = absolutePath('linked-visuals/capture.png');
    capture.imageSha256 = createHash('sha256').update(imageContents).digest('hex');
    value.allowedImageRoots.push(directoryPath);

    await expectFindings(() => validateFixture(value), [
      {
        code: 'capture.image_symlink_path',
        path: `visualBaselines.${visual.id}.captures[${captureIndex}].imagePath`
      }
    ]);
  });
});

test('X-001-U-095_phase0_portable_mode_is_explicitly_blocked_and_never_probes_sources', async () => {
  let fullSourceVerifierCalled = false;
  const result = await verifyPhase0BaselineForTest({
    mode: 'portable',
    sourceLockVerifier: async () => {
      fullSourceVerifierCalled = true;
      throw new TypeError('full source verifier must not run in portable mode');
    }
  });

  assert.equal(fullSourceVerifierCalled, false);
  const sourceLockProvenance = await expectedSourceLockProvenance();
  assert.deepEqual(result, {
    portableChecksPassed: true,
    validationScope: 'portable-phase0-preparation',
    artifactValid: true,
    phase0Ready: false,
    baselineStatus: 'BLOCKED',
    routeCount: 23,
    debtCount: 10,
    contractFixtureCount: 6,
    blockerCount: 10,
    openBlockerCount: 10,
    captureCount: 32,
    sourceLockDefinitionValid: true,
    sourceLockVerified: false,
    externalEvidenceVerified: false,
    parityLedgerVerified: true,
    adrIndexVerified: true,
    contractRegistryVerified: true,
    contractReady: false,
    evidencePolicyVerified: true,
    evidenceReady: false,
    ...sourceLockProvenance,
    fullVerificationStatus: 'BLOCKED'
  });
});

test('X-001-U-096_phase0_portable_validation_never_claims_external_visual_proof', async () => {
  const value = await fixture();
  const { visual, capture } = firstRetainedCapture(value.baseline);
  const captureIndex = visual.captures.indexOf(capture);
  capture.imagePath = '/not/provisioned/aware/reference.png';
  capture.imageSha256 = 'a'.repeat(64);

  const portableResult = await validateFixture({
    ...value,
    verifyExternalFiles: false
  });
  assert.deepEqual(portableResult, {
    portableValidationPassed: true,
    validationScope: 'portable-baseline-structure',
    artifactValid: true,
    phase0Ready: false,
    baselineStatus: 'BLOCKED',
    routeCount: 23,
    debtCount: 10,
    contractFixtureCount: 6,
    blockerCount: 10,
    openBlockerCount: 10,
    captureCount: 32,
    externalEvidenceVerified: false,
    fullVerificationStatus: 'BLOCKED'
  });

  await expectFindings(() => validateFixture(value), [
    {
      code: 'capture.image_read_failed',
      path: `visualBaselines.${visual.id}.captures[${captureIndex}].imagePath`
    }
  ]);
});

test('X-001-U-097_phase0_full_preflight_rejects_a_false_source_lock_result', {
  skip: process.env.AWARE_CI_PORTABLE === '1'
}, async () => {
  await expectFindings(
    () => verifyPhase0BaselineForTest({ sourceLockVerifier: async () => ({ ok: false }) }),
    [{ code: 'preflight.source_lock_invalid_result', path: fileURLToPath(sourceLockPath) }]
  );
});

test('X-001-U-098_phase0_portable_preflight_rejects_a_misleading_source_result', async () => {
  await expectFindings(
    () =>
      verifyPhase0BaselineForTest({
        mode: 'portable',
        sourceLockDefinitionVerifier: async () => ({
          mode: 'full',
          definitionValid: true,
          lockVersion: 999,
          repositoryCount: 0,
          sourceLockVerified: false,
          fullVerificationStatus: 'BLOCKED'
        })
      }),
    [{ code: 'preflight.source_lock_invalid_result', path: fileURLToPath(sourceLockPath) }]
  );
});

test('X-001-U-099_phase0_preflight_rejects_a_false_parity_result', async () => {
  await expectFindings(
    () =>
      verifyPhase0BaselineForTest({
        mode: 'portable',
        parityLedgerVerifier: async () => ({
          ok: true,
          version: 999,
          sectionCount: 0,
          rowCount: 0
        })
      }),
    [{
      code: 'preflight.parity_ledger_invalid_result',
      path: fileURLToPath(ledgerMarkdownPath)
    }]
  );
});

test('X-001-U-121_phase0_portable_cli_path_accepts_unprovisioned_source_locations_only_as_blocked', async (context) => {
  const temporaryDirectory = await mkdtemp(join(tmpdir(), 'phase0-portable-source-lock-'));
  context.after(() => rm(temporaryDirectory, { recursive: true, force: true }));
  const portableSourceLockPath = join(temporaryDirectory, 'source-lock.json');
  const portableSourceLock = JSON.parse(await readFile(sourceLockPath, 'utf8'));
  portableSourceLock.repositories[0].path = '/not/provisioned/aware/frontend';
  portableSourceLock.repositories[1].path = '/not/provisioned/aware/backend';
  await writeFile(portableSourceLockPath, `${JSON.stringify(portableSourceLock, null, 2)}\n`, 'utf8');

  const result = await verifyPhase0BaselineForTest({
    mode: 'portable',
    sourceLockPath: portableSourceLockPath
  });
  assert.equal(result.portableChecksPassed, true);
  assert.equal(result.sourceLockVerified, false);
  assert.equal(result.externalEvidenceVerified, false);
  assert.equal(result.fullVerificationStatus, 'BLOCKED');
  assert.equal(Object.hasOwn(result, 'ok'), false);
});

test('X-001-U-122_phase0_portable_contract_validation_does_not_probe_unhydrated_paths', async () => {
  const value = await fixture();
  value.baseline.contractFixtures[0].fixturePaths = [
    'artifacts/not-hydrated/contract.positive.json'
  ];

  const portableResult = await validateFixture({
    ...value,
    verifyExternalFiles: false
  });
  assert.equal(portableResult.portableValidationPassed, true);
  assert.equal(portableResult.externalEvidenceVerified, false);
  assert.equal(Object.hasOwn(portableResult, 'ok'), false);

  await expectFindings(() => validateFixture(value), [
    {
      code: 'contract.fixture_missing',
      path: 'contractFixtures.CF-AUTH-001.fixturePaths[0]'
    }
  ]);
});

test('X-001-U-123_phase0_full_preflight_rejects_an_incomplete_success_result', {
  skip: process.env.AWARE_CI_PORTABLE === '1'
}, async () => {
  await expectFindings(
    () =>
      verifyPhase0BaselineForTest({
        sourceLockVerifier: async () => ({ ok: true, lockVersion: 2, repositories: [] })
      }),
    [{ code: 'preflight.source_lock_invalid_result', path: fileURLToPath(sourceLockPath) }]
  );
});

test('X-001-U-127_phase0_preflight_rejects_a_contract_registry_readiness_claim', async () => {
  await expectFindings(
    () =>
      verifyPhase0BaselineForTest({
        mode: 'portable',
        contractEvidenceVerifier: async () => ({
          ok: true,
          artifactValid: true,
          status: 'READY',
          readiness: 'READY',
          contractReady: true,
          familyCount: 6,
          inventoryGroupCount: 28,
          unresolvedInventoryGroupCount: 0,
          operationCount: 28,
          blockers: []
        })
      }),
    [{
      code: 'preflight.contract_registry_invalid_result',
      path: join(repositoryRootPath, 'docs/contracts/operation-schema-registry.json')
    }]
  );
});

test('X-001-U-128_phase0_preflight_rejects_an_evidence_readiness_claim', async () => {
  await expectFindings(
    () =>
      verifyPhase0BaselineForTest({
        mode: 'portable',
        evidenceReadinessVerifier: async () => ({
          ok: true,
          status: 'READY',
          policyStatus: 'ACTIVE',
          subject: { selector: 'SELF' },
          blockers: []
        })
      }),
    [{
      code: 'preflight.evidence_policy_invalid_result',
      path: join(repositoryRootPath, 'docs/evidence/trust-policy.v1.json')
    }]
  );
});

test('X-001-U-131_phase0_production_wrapper_rejects_verifier_injection', async () => {
  await expectFindings(
    () =>
      verifyPhase0Baseline({
        mode: 'portable',
        parityLedgerVerifier: async () => ({
          ok: true,
          version: 1,
          sectionCount: 8,
          rowCount: 110
        })
      }),
    [{
      code: 'preflight.production_override_forbidden',
      path: 'options.parityLedgerVerifier'
    }]
  );
});

test('X-001-U-133_phase0_test_verifier_cannot_produce_a_verified_result', async () => {
  await expectFindings(
    () =>
      verifyPhase0BaselineForTest({
        mode: 'portable',
        parityLedgerVerifier: async () => ({
          ok: true,
          version: 1,
          sectionCount: 8,
          rowCount: 110
        })
      }),
    [{ code: 'preflight.test_verifier_result_untrusted', path: 'options' }]
  );
});

test('X-001-U-136_phase0_production_wrapper_sanitizes_inherited_overrides', async () => {
  let inheritedVerifierCalled = false;
  const options = Object.create({
    sourceLockPath: '/tmp/untrusted-source-lock.json',
    parityLedgerVerifier: async () => {
      inheritedVerifierCalled = true;
      return { ok: true, version: 1, sectionCount: 8, rowCount: 110 };
    }
  });
  options.mode = 'portable';

  const result = await verifyPhase0Baseline(options);
  const sourceLockProvenance = await expectedSourceLockProvenance();
  assert.equal(inheritedVerifierCalled, false);
  assert.equal(result.portableChecksPassed, true);
  assert.equal(result.phase0Ready, false);
  assert.equal(result.sourceLockFilePath, sourceLockProvenance.sourceLockFilePath);
  assert.equal(result.sourceLockFileSha256, sourceLockProvenance.sourceLockFileSha256);
});
