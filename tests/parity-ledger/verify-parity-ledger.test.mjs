import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  symlink,
  writeFile
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  ParityLedgerValidationError,
  verifyParityLedger
} from '../../scripts/verify-parity-ledger.mjs';

const testDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(testDirectory, '../..');
const sourcePaths = {
  ledger: resolve(repositoryRoot, 'docs/parity-ledger.json'),
  markdown: resolve(repositoryRoot, 'docs/PARITY_LEDGER.md'),
  schema: resolve(repositoryRoot, 'docs/schemas/parity-ledger.schema.json'),
  adrDirectory: resolve(repositoryRoot, 'docs/adr')
};
const fixtureMobileSha = '0'.repeat(40);

async function createFixture(context) {
  const fixtureDirectory = await mkdtemp(join(tmpdir(), 'aware-parity-ledger-'));
  context.after(() => rm(fixtureDirectory, { recursive: true, force: true }));

  const paths = {
    ledgerFilePath: join(fixtureDirectory, 'parity-ledger.json'),
    markdownFilePath: join(fixtureDirectory, 'PARITY_LEDGER.md'),
    schemaFilePath: join(fixtureDirectory, 'parity-ledger.schema.json'),
    repositoryRootPath: fixtureDirectory,
    sourceLockFilePath: join(fixtureDirectory, 'source-lock.json'),
    sourceLockVerifier: async ({ lockFilePath }) => {
      assert.equal(lockFilePath, join(fixtureDirectory, 'source-lock.json'));
      const bytes = await readFile(lockFilePath);
      return {
        ok: true,
        sourceLockVerified: true,
        fullVerificationStatus: 'PASS',
        inputMode: 'canonical-file',
        lockFilePath: await realpath(lockFilePath),
        lockFileSha256: createHash('sha256').update(bytes).digest('hex')
      };
    }
  };
  const [ledger, markdown, schema] = await Promise.all([
    readFile(sourcePaths.ledger, 'utf8'),
    readFile(sourcePaths.markdown, 'utf8'),
    readFile(sourcePaths.schema, 'utf8')
  ]);
  await Promise.all([
    writeFile(paths.ledgerFilePath, ledger, 'utf8'),
    writeFile(paths.markdownFilePath, markdown, 'utf8'),
    writeFile(paths.schemaFilePath, schema, 'utf8'),
    writeFile(paths.sourceLockFilePath, '{"fixture":"source-lock"}\n', 'utf8')
  ]);
  const fixtureAdrDirectory = join(fixtureDirectory, 'docs/adr');
  await mkdir(fixtureAdrDirectory, { recursive: true });
  const adrFiles = (await readdir(sourcePaths.adrDirectory)).filter((name) =>
    /^ADR-[0-9]{3}-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/.test(name)
  );
  await Promise.all(
    adrFiles.map((name) =>
      copyFile(join(sourcePaths.adrDirectory, name), join(fixtureAdrDirectory, name))
    )
  );
  await writeFile(
    join(fixtureAdrDirectory, 'ADR-998-proposed-test.md'),
    '# ADR-998: Proposed test fixture\n\n- Status: Proposed\n- Affected ledger: R-001\n',
    'utf8'
  );
  await writeFile(
    join(fixtureAdrDirectory, 'ADR-997-accepted-unmapped-test.md'),
    '# ADR-997: Accepted unmapped test fixture\n\n- Status: Accepted\n- Affected ledger: X-001\n',
    'utf8'
  );
  await writeFile(
    join(fixtureAdrDirectory, 'ADR-996-accepted-mapped-test.md'),
    '# ADR-996: Accepted mapped test fixture\n\n- Status: Accepted\n- Affected ledger: R-001\n- Authorized deferrals: R-001\n',
    'utf8'
  );
  await writeFile(
    join(fixtureAdrDirectory, 'ADR-995-accepted-relevant-only-test.md'),
    '# ADR-995: Accepted relevant-only test fixture\n\n- Status: Accepted\n- Affected ledger: R-001\n',
    'utf8'
  );
  const implementationPath = join(fixtureDirectory, 'docs/release-exclusions/R-001.md');
  const iosEvidencePath = join(
    fixtureDirectory,
    `artifacts/${fixtureMobileSha}/ios/iOS-26/iPhone/manifest.json`
  );
  const androidEvidencePath = join(
    fixtureDirectory,
    `artifacts/${fixtureMobileSha}/android/API-36/Pixel/manifest.json`
  );
  const closureTestPath = join(fixtureDirectory, 'tests/closure-evidence.test.mjs');
  await Promise.all([
    mkdir(dirname(implementationPath), { recursive: true }),
    mkdir(dirname(iosEvidencePath), { recursive: true }),
    mkdir(dirname(androidEvidencePath), { recursive: true }),
    mkdir(dirname(closureTestPath), { recursive: true })
  ]);
  await Promise.all([
    writeFile(implementationPath, '# R-001 release exclusion\n', 'utf8'),
    writeFile(iosEvidencePath, '{"platform":"ios"}\n', 'utf8'),
    writeFile(androidEvidencePath, '{"platform":"android"}\n', 'utf8'),
    writeFile(closureTestPath, 'test("R-001-U-001", () => {});\n', 'utf8'),
    writeFile(paths.sourceLockFilePath, '{}\n', 'utf8')
  ]);
  return paths;
}

async function mutateLedger(paths, mutate) {
  const ledger = JSON.parse(await readFile(paths.ledgerFilePath, 'utf8'));
  mutate(ledger);
  await writeFile(paths.ledgerFilePath, `${JSON.stringify(ledger, null, 2)}\n`, 'utf8');
}

function section(ledger, key) {
  return ledger.sections.find((candidate) => candidate.key === key);
}

function rowById(ledger, id) {
  for (const candidateSection of ledger.sections) {
    const row = candidateSection.rows.find((candidate) => candidate.id === id);
    if (row) return { row, section: candidateSection };
  }
  throw new Error(`Missing fixture row ${id}`);
}

function configureDeferral(ledger, id, evidenceOverrides = {}) {
  const { row, section: candidateSection } = rowById(ledger, id);
  const statusIndex = candidateSection.columns.indexOf('Status');
  assert.notEqual(statusIndex, -1, `${id} fixture row must have a Status column`);
  row.values[statusIndex] = 'DEF-A';
  row.closureEvidence = {
    mobileImplementationRefs: ['docs/release-exclusions/R-001.md'],
    testIds: ['R-001-U-001'],
    iosEvidence: [`artifacts/${fixtureMobileSha}/ios/iOS-26/iPhone/manifest.json`],
    androidEvidence: [`artifacts/${fixtureMobileSha}/android/API-36/Pixel/manifest.json`],
    owner: 'mobile-primary',
    deviationDecisionRefs: ['docs/adr/ADR-996-accepted-mapped-test.md'],
    sourceLockResult: 'source-lock.json',
    ...evidenceOverrides
  };
}

async function setMarkdownStatus(paths, id, status) {
  const markdown = await readFile(paths.markdownFilePath, 'utf8');
  const lines = markdown.split('\n');
  const rowIndex = lines.findIndex((line) => line.startsWith(`| ${id} |`));
  assert.notEqual(rowIndex, -1, `Markdown fixture must contain ${id}`);
  const updated = lines[rowIndex].replace(
    /\| (?:NS|IMP|VI|VA|BL-BE|DEF-A|PASS) \|$/,
    `| ${status} |`
  );
  assert.notEqual(updated, lines[rowIndex], `${id} fixture status must be replaceable`);
  lines[rowIndex] = updated;
  await writeFile(paths.markdownFilePath, lines.join('\n'), 'utf8');
}

function rejectsWith(code, path) {
  return (error) =>
    error instanceof ParityLedgerValidationError &&
    error.findings.some(
      (finding) => finding.code === code && (path === undefined || finding.path === path)
    );
}

function rejectsOnly(code, path) {
  return (error) =>
    error instanceof ParityLedgerValidationError &&
    error.findings.length === 1 &&
    error.findings[0].code === code &&
    (path === undefined || error.findings[0].path === path);
}

test('X-001-U-005_parity_ledger_accepts_exact_markdown_mirror', async (context) => {
  const paths = await createFixture(context);
  const result = await verifyParityLedger(paths);

  assert.deepEqual(result, {
    ok: true,
    version: 1,
    sectionCount: 8,
    rowCount: 110
  });
});

test('X-001-U-006_parity_ledger_rejects_missing_id', async (context) => {
  const paths = await createFixture(context);
  await mutateLedger(paths, (ledger) => {
    const routes = section(ledger, 'routes');
    routes.rows = routes.rows.filter((row) => row.id !== 'R-001');
  });

  await assert.rejects(verifyParityLedger(paths), rejectsWith('ledger.missing_id', 'R-001'));
});

test('X-001-U-007_parity_ledger_rejects_duplicate_id', async (context) => {
  const paths = await createFixture(context);
  await mutateLedger(paths, (ledger) => {
    const routes = section(ledger, 'routes');
    routes.rows.push(structuredClone(routes.rows[0]));
  });

  await assert.rejects(verifyParityLedger(paths), rejectsWith('ledger.duplicate_id', 'R-001'));
});

test('X-001-U-008_parity_ledger_rejects_invalid_status', async (context) => {
  const paths = await createFixture(context);
  await mutateLedger(paths, (ledger) => {
    const routes = section(ledger, 'routes');
    const statusIndex = routes.columns.indexOf('Status');
    routes.rows[0].values[statusIndex] = 'READY';
  });

  await assert.rejects(verifyParityLedger(paths), rejectsWith('ledger.invalid_status', 'R-001'));
});

test('X-001-U-009_parity_ledger_rejects_invalid_evidence_code', async (context) => {
  const paths = await createFixture(context);
  await mutateLedger(paths, (ledger) => {
    const routes = section(ledger, 'routes');
    const evidenceIndex = routes.columns.indexOf('Minimum evidence');
    routes.rows[0].values[evidenceIndex] = 'U,Z';
  });

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith('ledger.invalid_evidence', 'R-001')
  );
});

test('X-001-U-010_parity_ledger_rejects_markdown_cell_drift', async (context) => {
  const paths = await createFixture(context);
  const markdown = await readFile(paths.markdownFilePath, 'utf8');
  const baseline = '| R-001 | /; src/app/page.tsx, LandingView.tsx | public/index |';
  const drifted = '| R-001 | /; src/app/page.tsx, LandingView.tsx | public/changed-index |';
  assert.ok(markdown.includes(baseline), 'test fixture must contain the R-001 baseline row');
  await writeFile(paths.markdownFilePath, markdown.replace(baseline, drifted), 'utf8');

  await assert.rejects(verifyParityLedger(paths), rejectsWith('markdown.row_drift', 'R-001'));
});

test('X-001-U-011_parity_ledger_schema_requires_every_closure_placeholder', async (context) => {
  const paths = await createFixture(context);
  await mutateLedger(paths, (ledger) => {
    delete section(ledger, 'routes').rows[0].closureEvidence.sourceLockResult;
  });

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith(
      'schema.required',
      '$.sections[0].rows[0].closureEvidence.sourceLockResult'
    )
  );
});

test('X-001-U-012_parity_ledger_rejects_extra_id', async (context) => {
  const paths = await createFixture(context);
  await mutateLedger(paths, (ledger) => {
    const routes = section(ledger, 'routes');
    const extraRow = structuredClone(routes.rows[0]);
    extraRow.id = 'R-999';
    routes.rows.push(extraRow);
  });

  await assert.rejects(verifyParityLedger(paths), rejectsWith('ledger.extra_id', 'R-999'));
});

test('X-001-U-040_deferral_requires_implementation_or_release_exclusion_ref', async (context) => {
  const paths = await createFixture(context);
  await mutateLedger(paths, (ledger) => {
    configureDeferral(ledger, 'R-001', { mobileImplementationRefs: [] });
  });
  await setMarkdownStatus(paths, 'R-001', 'DEF-A');

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith(
      'ledger.incomplete_deferral_evidence',
      'R-001.closureEvidence.mobileImplementationRefs'
    )
  );
});

test('X-001-U-041_deferral_requires_test_ids', async (context) => {
  const paths = await createFixture(context);
  await mutateLedger(paths, (ledger) => {
    configureDeferral(ledger, 'R-001', { testIds: [] });
  });
  await setMarkdownStatus(paths, 'R-001', 'DEF-A');

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith('ledger.incomplete_deferral_evidence', 'R-001.closureEvidence.testIds')
  );
});

test('X-001-U-042_deferral_requires_ios_evidence', async (context) => {
  const paths = await createFixture(context);
  await mutateLedger(paths, (ledger) => {
    configureDeferral(ledger, 'R-001', { iosEvidence: [] });
  });
  await setMarkdownStatus(paths, 'R-001', 'DEF-A');

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith('ledger.incomplete_deferral_evidence', 'R-001.closureEvidence.iosEvidence')
  );
});

test('X-001-U-043_deferral_requires_android_evidence', async (context) => {
  const paths = await createFixture(context);
  await mutateLedger(paths, (ledger) => {
    configureDeferral(ledger, 'R-001', { androidEvidence: [] });
  });
  await setMarkdownStatus(paths, 'R-001', 'DEF-A');

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith(
      'ledger.incomplete_deferral_evidence',
      'R-001.closureEvidence.androidEvidence'
    )
  );
});

test('X-001-U-044_deferral_requires_owner', async (context) => {
  const paths = await createFixture(context);
  await mutateLedger(paths, (ledger) => {
    configureDeferral(ledger, 'R-001', { owner: null });
  });
  await setMarkdownStatus(paths, 'R-001', 'DEF-A');

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith('ledger.incomplete_deferral_evidence', 'R-001.closureEvidence.owner')
  );
});

test('X-001-U-045_deferral_requires_source_lock_result', async (context) => {
  const paths = await createFixture(context);
  await mutateLedger(paths, (ledger) => {
    configureDeferral(ledger, 'R-001', { sourceLockResult: null });
  });
  await setMarkdownStatus(paths, 'R-001', 'DEF-A');

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith(
      'ledger.incomplete_deferral_evidence',
      'R-001.closureEvidence.sourceLockResult'
    )
  );
});

test('X-001-U-046_deferral_requires_deviation_decision_ref', async (context) => {
  const paths = await createFixture(context);
  await mutateLedger(paths, (ledger) => {
    configureDeferral(ledger, 'R-001', { deviationDecisionRefs: [] });
  });
  await setMarkdownStatus(paths, 'R-001', 'DEF-A');

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith(
      'ledger.incomplete_deferral_evidence',
      'R-001.closureEvidence.deviationDecisionRefs'
    )
  );
});

test('X-001-U-047_decision_ref_must_be_repo_local_adr_path', async (context) => {
  const paths = await createFixture(context);
  await mutateLedger(paths, (ledger) => {
    rowById(ledger, 'R-001').row.closureEvidence.deviationDecisionRefs = [
      '../ADR-005-auth-provider-policy.md'
    ];
  });

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith(
      'ledger.invalid_decision_ref',
      'R-001.closureEvidence.deviationDecisionRefs'
    )
  );
});

test('X-001-U-048_decision_ref_must_exist', async (context) => {
  const paths = await createFixture(context);
  await mutateLedger(paths, (ledger) => {
    rowById(ledger, 'R-001').row.closureEvidence.deviationDecisionRefs = [
      'docs/adr/ADR-999-missing.md'
    ];
  });

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith(
      'ledger.missing_decision_ref',
      'R-001.closureEvidence.deviationDecisionRefs'
    )
  );
});

test('X-001-U-049_decision_ref_must_be_accepted_not_proposed', async (context) => {
  const paths = await createFixture(context);
  await mutateLedger(paths, (ledger) => {
    rowById(ledger, 'R-001').row.closureEvidence.deviationDecisionRefs = [
      'docs/adr/ADR-998-proposed-test.md'
    ];
  });

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith(
      'ledger.unaccepted_decision_ref',
      'R-001.closureEvidence.deviationDecisionRefs'
    )
  );
});

test('X-001-U-050_deferral_stays_blocked_until_semantic_evidence_validation_exists', async (context) => {
  const paths = await createFixture(context);
  await mutateLedger(paths, (ledger) => {
    configureDeferral(ledger, 'R-001');
  });
  await setMarkdownStatus(paths, 'R-001', 'DEF-A');

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsOnly('ledger.semantic_evidence_gate_unimplemented', 'R-001.closureEvidence')
  );
});

test('X-001-U-051_schema_condition_rejects_incomplete_deferral', async (context) => {
  const paths = await createFixture(context);
  await mutateLedger(paths, (ledger) => {
    configureDeferral(ledger, 'R-001', { mobileImplementationRefs: [] });
  });
  await setMarkdownStatus(paths, 'R-001', 'DEF-A');

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith(
      'schema.min_items',
      '$.sections[0].rows[0].closureEvidence.mobileImplementationRefs'
    )
  );
});

test('X-001-U-052_decision_ref_must_name_the_referencing_ledger_row', async (context) => {
  const paths = await createFixture(context);
  await mutateLedger(paths, (ledger) => {
    rowById(ledger, 'R-001').row.closureEvidence.deviationDecisionRefs = [
      'docs/adr/ADR-997-accepted-unmapped-test.md'
    ];
  });

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith(
      'ledger.unmapped_decision_ref',
      'R-001.closureEvidence.deviationDecisionRefs'
    )
  );
});

test('X-001-U-053_deferral_requires_explicit_authorization_not_only_relevance', async (context) => {
  const paths = await createFixture(context);
  await mutateLedger(paths, (ledger) => {
    configureDeferral(ledger, 'R-001', {
      deviationDecisionRefs: ['docs/adr/ADR-995-accepted-relevant-only-test.md']
    });
  });
  await setMarkdownStatus(paths, 'R-001', 'DEF-A');

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith(
      'ledger.unauthorized_deferral_ref',
      'R-001.closureEvidence.deviationDecisionRefs'
    )
  );
});

test('X-001-U-054_closed_row_rejects_missing_implementation_file', async (context) => {
  const paths = await createFixture(context);
  await mutateLedger(paths, (ledger) => {
    configureDeferral(ledger, 'R-001', {
      mobileImplementationRefs: ['docs/release-exclusions/missing.md']
    });
  });
  await setMarkdownStatus(paths, 'R-001', 'DEF-A');

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith(
      'ledger.missing_closure_ref',
      'R-001.closureEvidence.mobileImplementationRefs[0]'
    )
  );
});

test('X-001-U-055_closed_row_rejects_traversal_reference', async (context) => {
  const paths = await createFixture(context);
  await mutateLedger(paths, (ledger) => {
    configureDeferral(ledger, 'R-001', { mobileImplementationRefs: ['../outside.md'] });
  });
  await setMarkdownStatus(paths, 'R-001', 'DEF-A');

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith(
      'ledger.invalid_closure_ref',
      'R-001.closureEvidence.mobileImplementationRefs[0]'
    )
  );
});

test('X-001-U-056_closed_row_rejects_symlink_reference', async (context) => {
  const paths = await createFixture(context);
  const targetPath = join(paths.repositoryRootPath, 'docs/release-exclusions/target.md');
  const linkPath = join(paths.repositoryRootPath, 'docs/release-exclusions/link.md');
  await writeFile(targetPath, '# target\n', 'utf8');
  await symlink(targetPath, linkPath);
  await mutateLedger(paths, (ledger) => {
    configureDeferral(ledger, 'R-001', {
      mobileImplementationRefs: ['docs/release-exclusions/link.md']
    });
  });
  await setMarkdownStatus(paths, 'R-001', 'DEF-A');

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith(
      'ledger.non_file_closure_ref',
      'R-001.closureEvidence.mobileImplementationRefs[0]'
    )
  );
});

test('X-001-U-057_closed_row_rejects_missing_test_id', async (context) => {
  const paths = await createFixture(context);
  await mutateLedger(paths, (ledger) => {
    configureDeferral(ledger, 'R-001', { testIds: ['R-001-U-999'] });
  });
  await setMarkdownStatus(paths, 'R-001', 'DEF-A');

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith('ledger.unverified_test_id', 'R-001.closureEvidence.testIds[0]')
  );
});

test('X-001-U-058_closed_row_rejects_duplicate_test_id', async (context) => {
  const paths = await createFixture(context);
  await writeFile(
    join(paths.repositoryRootPath, 'tests/duplicate.test.ts'),
    'const duplicate = "R-001-U-001";\n',
    'utf8'
  );
  await mutateLedger(paths, (ledger) => {
    configureDeferral(ledger, 'R-001');
  });
  await setMarkdownStatus(paths, 'R-001', 'DEF-A');

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith('ledger.unverified_test_id', 'R-001.closureEvidence.testIds[0]')
  );
});

test('X-001-U-059_closed_row_rejects_cross_platform_evidence_reuse', async (context) => {
  const paths = await createFixture(context);
  const sharedEvidence = `artifacts/${fixtureMobileSha}/ios/iOS-26/iPhone/manifest.json`;
  await mutateLedger(paths, (ledger) => {
    configureDeferral(ledger, 'R-001', {
      iosEvidence: [sharedEvidence],
      androidEvidence: [sharedEvidence]
    });
  });
  await setMarkdownStatus(paths, 'R-001', 'DEF-A');

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith(
      'ledger.cross_platform_evidence_reuse',
      'R-001.closureEvidence.androidEvidence'
    )
  );
});

test('X-001-U-060_closed_row_rejects_prose_source_lock_claim', async (context) => {
  const paths = await createFixture(context);
  await mutateLedger(paths, (ledger) => {
    configureDeferral(ledger, 'R-001', { sourceLockResult: 'claimed pass' });
  });
  await setMarkdownStatus(paths, 'R-001', 'DEF-A');

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith(
      'ledger.invalid_source_lock_result',
      'R-001.closureEvidence.sourceLockResult'
    )
  );
});

test('X-001-U-061_closed_row_requires_live_source_lock_pass', async (context) => {
  const paths = await createFixture(context);
  paths.sourceLockVerifier = async () => {
    throw new Error('simulated source drift');
  };
  await mutateLedger(paths, (ledger) => {
    configureDeferral(ledger, 'R-001');
  });
  await setMarkdownStatus(paths, 'R-001', 'DEF-A');

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith('ledger.source_lock_verification_failed', 'source-lock.json')
  );
});

test('X-001-U-135_closed_row_rejects_unbound_source_lock_success', async (context) => {
  const paths = await createFixture(context);
  paths.sourceLockVerifier = async () => ({ ok: true });
  await mutateLedger(paths, (ledger) => {
    configureDeferral(ledger, 'R-001');
  });
  await setMarkdownStatus(paths, 'R-001', 'DEF-A');

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith('ledger.source_lock_verification_failed', 'source-lock.json')
  );
});

test('X-001-U-062_closed_row_requires_platform_manifest_path', async (context) => {
  const paths = await createFixture(context);
  const invalidPath = 'artifacts/ios/R-001.png';
  await mkdir(dirname(join(paths.repositoryRootPath, invalidPath)), { recursive: true });
  await writeFile(join(paths.repositoryRootPath, invalidPath), 'fixture\n', 'utf8');
  await mutateLedger(paths, (ledger) => {
    configureDeferral(ledger, 'R-001', { iosEvidence: [invalidPath] });
  });
  await setMarkdownStatus(paths, 'R-001', 'DEF-A');

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith(
      'ledger.invalid_platform_evidence_ref',
      'R-001.closureEvidence.iosEvidence[0]'
    )
  );
});

test('X-001-U-063_pass_stays_blocked_until_semantic_evidence_validation_exists', async (context) => {
  const paths = await createFixture(context);
  await mutateLedger(paths, (ledger) => {
    configureDeferral(ledger, 'R-001', { deviationDecisionRefs: [] });
    const { row, section: candidateSection } = rowById(ledger, 'R-001');
    row.values[candidateSection.columns.indexOf('Status')] = 'PASS';
  });
  await setMarkdownStatus(paths, 'R-001', 'PASS');

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsOnly('ledger.semantic_evidence_gate_unimplemented', 'R-001.closureEvidence')
  );
});

test('X-001-U-080_closed_row_test_id_must_match_its_row', async (context) => {
  const paths = await createFixture(context);
  await writeFile(
    join(paths.repositoryRootPath, 'tests/other-row.test.ts'),
    'test("X-001-U-001", () => {});\n',
    'utf8'
  );
  await mutateLedger(paths, (ledger) => {
    configureDeferral(ledger, 'R-001', { testIds: ['X-001-U-001'] });
  });
  await setMarkdownStatus(paths, 'R-001', 'DEF-A');

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith('ledger.mismatched_test_id', 'R-001.closureEvidence.testIds[0]')
  );
});

test('X-001-U-081_longer_test_id_does_not_satisfy_shorter_reference', async (context) => {
  const paths = await createFixture(context);
  await writeFile(
    join(paths.repositoryRootPath, 'tests/longer-id.test.ts'),
    'test("R-001-U-002_extra", () => {});\n',
    'utf8'
  );
  await mutateLedger(paths, (ledger) => {
    configureDeferral(ledger, 'R-001', { testIds: ['R-001-U-002'] });
  });
  await setMarkdownStatus(paths, 'R-001', 'DEF-A');

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith('ledger.unverified_test_id', 'R-001.closureEvidence.testIds[0]')
  );
});

test('X-001-U-082_adr_affected_ids_must_exist_in_the_ledger', async (context) => {
  const paths = await createFixture(context);
  const reference = 'docs/adr/ADR-994-unknown-ledger-test.md';
  await writeFile(
    join(paths.repositoryRootPath, reference),
    '# ADR-994\n\n- Status: Accepted\n- Affected ledger: R-999\n',
    'utf8'
  );
  await mutateLedger(paths, (ledger) => {
    rowById(ledger, 'R-001').row.closureEvidence.deviationDecisionRefs = [reference];
  });

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith('ledger.invalid_decision_ref', 'R-001.closureEvidence.deviationDecisionRefs')
  );
});

test('X-001-U-083_authorized_deferrals_must_be_a_subset_of_affected_rows', async (context) => {
  const paths = await createFixture(context);
  const reference = 'docs/adr/ADR-993-invalid-deferral-map-test.md';
  await writeFile(
    join(paths.repositoryRootPath, reference),
    '# ADR-993\n\n- Status: Accepted\n- Affected ledger: R-001\n- Authorized deferrals: X-001\n',
    'utf8'
  );
  await mutateLedger(paths, (ledger) => {
    configureDeferral(ledger, 'R-001', { deviationDecisionRefs: [reference] });
  });
  await setMarkdownStatus(paths, 'R-001', 'DEF-A');

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith('ledger.invalid_decision_ref', 'R-001.closureEvidence.deviationDecisionRefs')
  );
});

test('X-001-U-084_decision_ref_must_not_be_a_symlink', async (context) => {
  const paths = await createFixture(context);
  const reference = 'docs/adr/ADR-992-symlink-test.md';
  await symlink(
    join(paths.repositoryRootPath, 'docs/adr/ADR-996-accepted-mapped-test.md'),
    join(paths.repositoryRootPath, reference)
  );
  await mutateLedger(paths, (ledger) => {
    rowById(ledger, 'R-001').row.closureEvidence.deviationDecisionRefs = [reference];
  });

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith('ledger.invalid_decision_ref', 'R-001.closureEvidence.deviationDecisionRefs')
  );
});

test('X-001-U-085_one_authorizer_allows_supporting_adrs_before_semantic_gate', async (context) => {
  const paths = await createFixture(context);
  await mutateLedger(paths, (ledger) => {
    configureDeferral(ledger, 'R-001', {
      deviationDecisionRefs: [
        'docs/adr/ADR-995-accepted-relevant-only-test.md',
        'docs/adr/ADR-996-accepted-mapped-test.md'
      ]
    });
  });
  await setMarkdownStatus(paths, 'R-001', 'DEF-A');

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsOnly('ledger.semantic_evidence_gate_unimplemented', 'R-001.closureEvidence')
  );
});

test('X-001-U-086_closure_ref_rejects_a_symlinked_parent_directory', async (context) => {
  const paths = await createFixture(context);
  const realParent = join(paths.repositoryRootPath, 'docs/real-release-evidence');
  const linkedParent = join(paths.repositoryRootPath, 'docs/linked-release-evidence');
  await mkdir(realParent, { recursive: true });
  await writeFile(join(realParent, 'R-001.md'), '# R-001 evidence\n', 'utf8');
  await symlink('real-release-evidence', linkedParent);
  await mutateLedger(paths, (ledger) => {
    configureDeferral(ledger, 'R-001', {
      mobileImplementationRefs: ['docs/linked-release-evidence/R-001.md']
    });
  });
  await setMarkdownStatus(paths, 'R-001', 'DEF-A');

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith('ledger.non_file_closure_ref', 'R-001.closureEvidence.mobileImplementationRefs[0]')
  );
});

test('X-001-U-087_decision_ref_rejects_a_symlinked_parent_directory', async (context) => {
  const paths = await createFixture(context);
  const adrDirectory = join(paths.repositoryRootPath, 'docs/adr');
  const realAdrDirectory = join(paths.repositoryRootPath, 'docs/real-adr');
  await rename(adrDirectory, realAdrDirectory);
  await symlink('real-adr', adrDirectory);
  await mutateLedger(paths, (ledger) => {
    rowById(ledger, 'R-001').row.closureEvidence.deviationDecisionRefs = [
      'docs/adr/ADR-996-accepted-mapped-test.md'
    ];
  });

  await assert.rejects(
    verifyParityLedger(paths),
    rejectsWith('ledger.invalid_decision_ref', 'R-001.closureEvidence.deviationDecisionRefs')
  );
});

for (const [testId, status] of [
  ['X-001-U-091', 'IMP'],
  ['X-001-U-092', 'VI'],
  ['X-001-U-093', 'VA']
]) {
  test(`${testId}_${status.toLowerCase()}_stays_blocked_until_status_specific_semantic_validation_exists`, async (context) => {
    const paths = await createFixture(context);
    await mutateLedger(paths, (ledger) => {
      const { row, section: candidateSection } = rowById(ledger, 'R-001');
      row.values[candidateSection.columns.indexOf('Status')] = status;
    });
    await setMarkdownStatus(paths, 'R-001', status);

    await assert.rejects(
      verifyParityLedger(paths),
      rejectsOnly(
        'ledger.intermediate_semantic_evidence_gate_unimplemented',
        'R-001.closureEvidence'
      )
    );
  });
}
