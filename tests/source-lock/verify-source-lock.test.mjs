import assert from 'node:assert/strict';
import { execFile as execFileCallback } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

import {
  SourceLockMismatchError,
  verifySourceLockDefinition,
  verifySourceLock
} from '../../scripts/verify-source-lock.mjs';

const execFile = promisify(execFileCallback);

async function sha256(filePath) {
  return createHash('sha256').update(await readFile(filePath)).digest('hex');
}

async function git(repositoryPath, args) {
  const { stdout } = await execFile('git', ['-C', repositoryPath, ...args], {
    encoding: 'utf8',
    env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', LC_ALL: 'C' }
  });
  return stdout.trim();
}

async function createFixture() {
  const fixtureRoot = await realpath(await mkdtemp(join(tmpdir(), 'aware-source-lock-')));
  const entries = [];
  for (const id of ['frontend', 'backend']) {
    const repositoryPath = join(fixtureRoot, id);
    await mkdir(repositoryPath);
    await git(repositoryPath, ['init', '--initial-branch=main']);
    await writeFile(join(repositoryPath, 'fixture.txt'), 'baseline\n', 'utf8');
    await git(repositoryPath, ['add', 'fixture.txt']);
    await git(repositoryPath, [
      '-c',
      'user.name=Aware Source Lock Test',
      '-c',
      'user.email=source-lock@example.invalid',
      'commit',
      '-m',
      `${id} fixture baseline`
    ]);
    entries.push({
      id,
      role: `immutable ${id} fixture`,
      path: repositoryPath,
      branch: 'main',
      commit: await git(repositoryPath, ['rev-parse', 'HEAD']),
      allowedStatusLines: [],
      allowedFileFingerprints: []
    });
  }

  return {
    fixtureRoot,
    repositoryPath: entries[0].path,
    lock: {
      $schema: './docs/schemas/source-lock.schema.json',
      version: 2,
      auditedAt: '2026-08-09T00:00:00Z',
      statusFormat: 'porcelain-v1',
      untrackedFiles: 'all',
      deploymentContractRevision: null,
      repositories: entries
    }
  };
}

test('X-001-U-001_source_lock_accepts_exact_baseline', async (context) => {
  const fixture = await createFixture();
  context.after(() => rm(fixture.fixtureRoot, { recursive: true, force: true }));

  const result = await verifySourceLock({ lock: fixture.lock });
  assert.equal(result.ok, true);
  assert.equal(result.sourceLockVerified, false);
  assert.equal(result.fullVerificationStatus, 'BLOCKED');
  assert.equal(result.inputMode, 'in-memory');
  assert.equal(result.repositories[0].commit, fixture.lock.repositories[0].commit);
});

test('X-001-U-002_source_lock_rejects_status_drift', async (context) => {
  const fixture = await createFixture();
  context.after(() => rm(fixture.fixtureRoot, { recursive: true, force: true }));
  await writeFile(join(fixture.repositoryPath, 'fixture.txt'), 'unexpected change\n', 'utf8');

  await assert.rejects(
    verifySourceLock({ lock: fixture.lock }),
    (error) =>
      error instanceof SourceLockMismatchError &&
      error.findings.some(
        (finding) => finding.field === 'statusLines' && finding.actual.includes(' M fixture.txt')
      )
  );
});

test('X-001-U-003_source_lock_rejects_commit_drift', async (context) => {
  const fixture = await createFixture();
  context.after(() => rm(fixture.fixtureRoot, { recursive: true, force: true }));
  const mismatchedLock = structuredClone(fixture.lock);
  mismatchedLock.repositories[0].commit = '0000000000000000000000000000000000000000';

  await assert.rejects(
    verifySourceLock({ lock: mismatchedLock }),
    (error) =>
      error instanceof SourceLockMismatchError &&
      error.findings.some((finding) => finding.field === 'commit')
  );
});

test('X-001-U-004_source_lock_rejects_content_drift_with_same_status_line', async (context) => {
  const fixture = await createFixture();
  context.after(() => rm(fixture.fixtureRoot, { recursive: true, force: true }));
  const fixturePath = join(fixture.repositoryPath, 'fixture.txt');
  await writeFile(fixturePath, 'allowed working-tree content\n', 'utf8');

  fixture.lock.repositories[0].allowedStatusLines = [' M fixture.txt'];
  fixture.lock.repositories[0].allowedFileFingerprints = [
    { path: 'fixture.txt', sha256: await sha256(fixturePath) }
  ];
  const accepted = await verifySourceLock({ lock: fixture.lock });
  assert.equal(accepted.ok, true);

  await writeFile(fixturePath, 'different working-tree content\n', 'utf8');
  await assert.rejects(
    verifySourceLock({ lock: fixture.lock }),
    (error) =>
      error instanceof SourceLockMismatchError &&
      error.findings.some((finding) => finding.field === 'fileSha256:fixture.txt')
  );
});

test('X-001-U-017_source_lock_requires_a_fingerprint_for_every_allowed_status_path', async (context) => {
  const fixture = await createFixture();
  context.after(() => rm(fixture.fixtureRoot, { recursive: true, force: true }));
  await writeFile(join(fixture.repositoryPath, 'fixture.txt'), 'allowed but unfingerprinted\n', 'utf8');
  fixture.lock.repositories[0].allowedStatusLines = [' M fixture.txt'];

  await assert.rejects(
    verifySourceLock({ lock: fixture.lock }),
    (error) =>
      error instanceof TypeError &&
      error.message.includes('Every allowed source-lock status path must have exactly one fingerprint')
  );
});

test('X-001-U-018_source_lock_requires_both_immutable_repositories', async (context) => {
  const fixture = await createFixture();
  context.after(() => rm(fixture.fixtureRoot, { recursive: true, force: true }));
  fixture.lock.repositories.pop();

  await assert.rejects(
    verifySourceLock({ lock: fixture.lock }),
    (error) =>
      error instanceof TypeError &&
      error.message.includes('complete version 2 two-repository contract')
  );
});

test('X-001-U-019_source_lock_rejects_a_fingerprinted_symbolic_link', async (context) => {
  const fixture = await createFixture();
  context.after(() => rm(fixture.fixtureRoot, { recursive: true, force: true }));
  const fingerprintPath = join(fixture.repositoryPath, 'allowed.txt');
  const sameContentPath = join(fixture.fixtureRoot, 'same-content.txt');
  await writeFile(fingerprintPath, 'approved untracked content\n', 'utf8');
  await writeFile(sameContentPath, 'approved untracked content\n', 'utf8');

  fixture.lock.repositories[0].allowedStatusLines = ['?? allowed.txt'];
  fixture.lock.repositories[0].allowedFileFingerprints = [
    { path: 'allowed.txt', sha256: await sha256(fingerprintPath) }
  ];
  const accepted = await verifySourceLock({ lock: fixture.lock });
  assert.equal(accepted.ok, true);

  await rm(fingerprintPath);
  await symlink(sameContentPath, fingerprintPath);
  await assert.rejects(
    verifySourceLock({ lock: fixture.lock }),
    (error) =>
      error instanceof SourceLockMismatchError &&
      error.findings.some(
        (finding) =>
          finding.field === 'fileSha256:allowed.txt' &&
          finding.actual.includes('symbolic links are not allowed')
      )
  );
});

test('X-001-U-090_source_lock_rejects_incomplete_audit_metadata', async (context) => {
  const fixture = await createFixture();
  context.after(() => rm(fixture.fixtureRoot, { recursive: true, force: true }));
  fixture.lock.statusFormat = 'short';

  await assert.rejects(
    verifySourceLock({ lock: fixture.lock }),
    (error) =>
      error instanceof TypeError &&
      error.message.includes('complete version 2 two-repository contract')
  );
});

test('X-001-U-094_source_lock_schema_only_validates_definition_without_probing_sources', async (context) => {
  const fixture = await createFixture();
  context.after(() => rm(fixture.fixtureRoot, { recursive: true, force: true }));
  fixture.lock.repositories[0].path = '/definitely/not/provisioned/aware/frontend';
  fixture.lock.repositories[1].path = '/definitely/not/provisioned/aware/backend';

  const result = await verifySourceLockDefinition({ lock: fixture.lock });
  assert.deepEqual(result, {
    mode: 'schema-only',
    definitionValid: true,
    lockVersion: 2,
    repositoryCount: 2,
    sourceLockVerified: false,
    fullVerificationStatus: 'BLOCKED',
    inputMode: 'in-memory',
    lockFilePath: null,
    lockFileSha256: null
  });
});

test('X-001-U-120_source_lock_schema_only_rejects_an_impossible_audit_date', async (context) => {
  const fixture = await createFixture();
  context.after(() => rm(fixture.fixtureRoot, { recursive: true, force: true }));
  fixture.lock.auditedAt = '2026-02-30T00:00:00Z';

  await assert.rejects(
    verifySourceLockDefinition({ lock: fixture.lock }),
    (error) =>
      error instanceof TypeError &&
      error.message.includes('complete version 2 two-repository contract')
  );
});

test('X-001-U-130_source_lock_cli_rejects_an_alternate_lock_file', async () => {
  const scriptPath = fileURLToPath(
    new URL('../../scripts/verify-source-lock.mjs', import.meta.url)
  );
  await assert.rejects(
    execFile(process.execPath, [
      scriptPath,
      '--json',
      '--lock-file',
      '/tmp/untrusted-source-lock.json'
    ]),
    (error) =>
      error?.code === 1 &&
      error?.stderr?.includes('standalone source-lock gate is pinned')
  );
});

test('X-001-U-134_source_lock_library_marks_alternate_file_as_blocked', async (context) => {
  const fixture = await createFixture();
  context.after(() => rm(fixture.fixtureRoot, { recursive: true, force: true }));
  const alternateLockPath = join(fixture.fixtureRoot, 'alternate-source-lock.json');
  await writeFile(
    alternateLockPath,
    `${JSON.stringify(fixture.lock, null, 2)}\n`,
    'utf8'
  );

  const result = await verifySourceLock({ lockFilePath: alternateLockPath });
  assert.equal(result.ok, true);
  assert.equal(result.inputMode, 'alternate-file');
  assert.equal(result.sourceLockVerified, false);
  assert.equal(result.fullVerificationStatus, 'BLOCKED');
  assert.match(result.lockFileSha256, /^[0-9a-f]{64}$/);
});
