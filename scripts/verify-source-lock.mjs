#!/usr/bin/env node

import { execFile as execFileCallback } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstat, readFile, realpath } from 'node:fs/promises';
import { dirname, isAbsolute, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFile = promisify(execFileCallback);
const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const defaultLockFile = resolve(scriptDirectory, '..', 'source-lock.json');

export class SourceLockMismatchError extends Error {
  constructor(findings) {
    super('Immutable source lock verification failed');
    this.name = 'SourceLockMismatchError';
    this.findings = findings;
  }
}

function lines(value) {
  return value === '' ? [] : value.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n');
}

function validIsoTimestamp(value) {
  const match = typeof value === 'string' && value.match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?Z$/
  );
  if (!match) return false;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return false;
  const [, year, month, day, hour, minute, second] = match.map(Number);
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() + 1 === month &&
    parsed.getUTCDate() === day &&
    parsed.getUTCHours() === hour &&
    parsed.getUTCMinutes() === minute &&
    parsed.getUTCSeconds() === second
  );
}

async function runGit(repositoryPath, args) {
  const { stdout } = await execFile('git', ['-C', repositoryPath, ...args], {
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_OPTIONAL_LOCKS: '0',
      LC_ALL: 'C'
    },
    maxBuffer: 1024 * 1024
  });

  return stdout.replace(/\r\n/g, '\n').replace(/\n$/, '');
}

export function validateSourceLockDefinition(lock) {
  const allowedLockKeys = new Set([
    '$schema',
    'version',
    'auditedAt',
    'statusFormat',
    'untrackedFiles',
    'deploymentContractRevision',
    'repositories'
  ]);
  if (
    lock?.version !== 2 ||
    lock.$schema !== './docs/schemas/source-lock.schema.json' ||
    !validIsoTimestamp(lock.auditedAt) ||
    lock.statusFormat !== 'porcelain-v1' ||
    lock.untrackedFiles !== 'all' ||
    !(
      lock.deploymentContractRevision === null ||
      (typeof lock.deploymentContractRevision === 'string' &&
        lock.deploymentContractRevision.length > 0)
    ) ||
    !Array.isArray(lock.repositories) ||
    lock.repositories.length !== 2 ||
    Object.keys(lock).some((key) => !allowedLockKeys.has(key))
  ) {
    throw new TypeError(
      'source-lock.json must contain the complete version 2 two-repository contract'
    );
  }

  const allowedRepositoryKeys = new Set([
    'id',
    'role',
    'path',
    'branch',
    'commit',
    'allowedStatusLines',
    'allowedFileFingerprints'
  ]);
  const ids = new Set();
  for (const repository of lock.repositories) {
    if (
      typeof repository?.id !== 'string' ||
      typeof repository?.role !== 'string' ||
      repository.role.length === 0 ||
      typeof repository?.path !== 'string' ||
      !isAbsolute(repository.path) ||
      normalize(repository.path) !== repository.path ||
      typeof repository?.branch !== 'string' ||
      repository.branch.length === 0 ||
      !/^[0-9a-f]{40}$/.test(repository?.commit ?? '') ||
      !Array.isArray(repository?.allowedStatusLines) ||
      !Array.isArray(repository?.allowedFileFingerprints) ||
      Object.keys(repository).some((key) => !allowedRepositoryKeys.has(key))
    ) {
      throw new TypeError(`Invalid source-lock repository entry: ${repository?.id ?? '<unknown>'}`);
    }
    if (ids.has(repository.id)) {
      throw new TypeError(`Duplicate source-lock repository id: ${repository.id}`);
    }
    if (
      new Set(repository.allowedStatusLines).size !== repository.allowedStatusLines.length ||
      repository.allowedStatusLines.some(
        (line) => typeof line !== 'string' || !/^(?: M|\?\?) [^\n]+$/.test(line)
      )
    ) {
      throw new TypeError(`Invalid or duplicate source-lock status line in repository: ${repository.id}`);
    }

    const fingerprintPaths = new Set();
    for (const fingerprint of repository.allowedFileFingerprints) {
      const fingerprintPath = fingerprint?.path;
      if (
        !fingerprint ||
        Object.keys(fingerprint).some((key) => !['path', 'sha256'].includes(key)) ||
        typeof fingerprintPath !== 'string' ||
        fingerprintPath.length === 0 ||
        isAbsolute(fingerprintPath) ||
        normalize(fingerprintPath) !== fingerprintPath ||
        fingerprintPath.includes('\\') ||
        fingerprintPath.split('/').includes('.') ||
        fingerprintPath.split('/').includes('..') ||
        !/^[0-9a-f]{64}$/.test(fingerprint?.sha256 ?? '')
      ) {
        throw new TypeError(`Invalid source-lock fingerprint in repository: ${repository.id}`);
      }
      if (fingerprintPaths.has(fingerprintPath)) {
        throw new TypeError(
          `Duplicate source-lock fingerprint path in repository ${repository.id}: ${fingerprintPath}`
        );
      }
      fingerprintPaths.add(fingerprintPath);
    }
    const statusPaths = repository.allowedStatusLines.map((line) => line.slice(3));
    if (
      statusPaths.length !== fingerprintPaths.size ||
      statusPaths.some((statusPath) => !fingerprintPaths.has(statusPath))
    ) {
      throw new TypeError(
        `Every allowed source-lock status path must have exactly one fingerprint: ${repository.id}`
      );
    }
    ids.add(repository.id);
  }

  if (
    lock.repositories[0].id !== 'frontend' ||
    lock.repositories[1].id !== 'backend' ||
    ids.size !== 2
  ) {
    throw new TypeError(
      'source-lock.json must contain exactly frontend then backend repository entries'
    );
  }
}

async function sha256RegularFile(repositoryPath, relativePath) {
  const pathSegments = relativePath.split('/');
  let currentPath = repositoryPath;

  for (const [index, pathSegment] of pathSegments.entries()) {
    currentPath = resolve(currentPath, pathSegment);
    const entry = await lstat(currentPath);
    if (entry.isSymbolicLink()) {
      throw new TypeError(`symbolic links are not allowed: ${relativePath}`);
    }
    if (index < pathSegments.length - 1 && !entry.isDirectory()) {
      throw new TypeError(`fingerprint parent is not a directory: ${relativePath}`);
    }
    if (index === pathSegments.length - 1 && !entry.isFile()) {
      throw new TypeError(`fingerprint target is not a regular file: ${relativePath}`);
    }
  }

  return createHash('sha256').update(await readFile(currentPath)).digest('hex');
}

export async function loadSourceLock(lockFilePath = defaultLockFile) {
  return (await resolveSourceLockInput({ lockFilePath })).expected;
}

export async function verifySourceLockDefinition({ lock, lockFilePath = defaultLockFile } = {}) {
  const { expected, provenance } = await resolveSourceLockInput({ lock, lockFilePath });

  return {
    mode: 'schema-only',
    definitionValid: true,
    lockVersion: expected.version,
    repositoryCount: expected.repositories.length,
    sourceLockVerified: false,
    fullVerificationStatus: 'BLOCKED',
    ...provenance
  };
}

export async function verifySourceLock({ lock, lockFilePath = defaultLockFile } = {}) {
  const { expected, provenance } = await resolveSourceLockInput({ lock, lockFilePath });

  const findings = [];
  const repositories = [];

  for (const repository of expected.repositories) {
    let actualPath;
    const expectedPath = repository.path;
    let actualBranch;
    let actualCommit;
    let actualStatusLines;

    try {
      actualPath = await realpath(repository.path);
      actualBranch = await runGit(actualPath, ['symbolic-ref', '--quiet', '--short', 'HEAD']);
      actualCommit = await runGit(actualPath, ['rev-parse', 'HEAD']);
      actualStatusLines = lines(
        await runGit(actualPath, ['status', '--porcelain=v1', '--untracked-files=all'])
      );
    } catch (error) {
      findings.push({
        repository: repository.id,
        field: 'probe',
        expected: 'readable Git repository',
        actual: error instanceof Error ? error.message : String(error)
      });
      continue;
    }

    const actual = {
      id: repository.id,
      path: actualPath,
      branch: actualBranch,
      commit: actualCommit,
      statusLines: actualStatusLines
    };
    repositories.push(actual);

    for (const [field, wanted, received] of [
      ['path', expectedPath, actualPath],
      ['branch', repository.branch, actualBranch],
      ['commit', repository.commit, actualCommit]
    ]) {
      if (wanted !== received) {
        findings.push({ repository: repository.id, field, expected: wanted, actual: received });
      }
    }

    if (JSON.stringify(repository.allowedStatusLines) !== JSON.stringify(actualStatusLines)) {
      findings.push({
        repository: repository.id,
        field: 'statusLines',
        expected: repository.allowedStatusLines,
        actual: actualStatusLines
      });
    }

    for (const fingerprint of repository.allowedFileFingerprints) {
      let actualSha256;
      try {
        actualSha256 = await sha256RegularFile(actualPath, fingerprint.path);
      } catch (error) {
        findings.push({
          repository: repository.id,
          field: `fileSha256:${fingerprint.path}`,
          expected: fingerprint.sha256,
          actual: error instanceof Error ? error.message : String(error)
        });
        continue;
      }
      if (actualSha256 !== fingerprint.sha256) {
        findings.push({
          repository: repository.id,
          field: `fileSha256:${fingerprint.path}`,
          expected: fingerprint.sha256,
          actual: actualSha256
        });
      }
    }
  }

  if (findings.length > 0) {
    throw new SourceLockMismatchError(findings);
  }

  return {
    ok: true,
    checkedAt: new Date().toISOString(),
    lockVersion: expected.version,
    repositories,
    sourceLockVerified: provenance.inputMode === 'canonical-file',
    fullVerificationStatus:
      provenance.inputMode === 'canonical-file' ? 'PASS' : 'BLOCKED',
    ...provenance
  };
}

async function resolveSourceLockInput({ lock, lockFilePath = defaultLockFile } = {}) {
  if (lock !== undefined) {
    validateSourceLockDefinition(lock);
    return {
      expected: lock,
      provenance: {
        inputMode: 'in-memory',
        lockFilePath: null,
        lockFileSha256: null
      }
    };
  }

  const absoluteLockFilePath = resolve(lockFilePath);
  const metadata = await lstat(absoluteLockFilePath);
  if (metadata.isSymbolicLink() || !metadata.isFile()) {
    throw new TypeError('Source-lock definition must be a non-symlink regular file');
  }
  const [canonicalLockFilePath, bytes] = await Promise.all([
    realpath(absoluteLockFilePath),
    readFile(absoluteLockFilePath)
  ]);
  const canonicalDefaultLockFilePath = await realpath(defaultLockFile);
  let contents;
  try {
    contents = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new TypeError('Source-lock definition must contain valid UTF-8 bytes');
  }
  const expected = JSON.parse(contents);
  validateSourceLockDefinition(expected);
  return {
    expected,
    provenance: {
      inputMode:
        canonicalLockFilePath === canonicalDefaultLockFilePath
          ? 'canonical-file'
          : 'alternate-file',
      lockFilePath: canonicalLockFilePath,
      lockFileSha256: createHash('sha256').update(bytes).digest('hex')
    }
  };
}

function parseArguments(argv) {
  const options = { json: false, schemaOnly: false, lockFilePath: defaultLockFile };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--json') {
      options.json = true;
    } else if (argument === '--schema-only') {
      options.schemaOnly = true;
    } else if (argument === '--lock-file') {
      throw new TypeError(
        'The standalone source-lock gate is pinned to the repository source-lock.json; alternate files are test-library inputs only'
      );
    } else {
      throw new TypeError(`Unknown argument: ${argument}`);
    }
  }

  return options;
}

async function main() {
  const options = parseArguments(process.argv.slice(2));

  try {
    const result = options.schemaOnly
      ? await verifySourceLockDefinition({ lockFilePath: options.lockFilePath })
      : await verifySourceLock({ lockFilePath: options.lockFilePath });
    if (options.json) {
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    } else if (options.schemaOnly) {
      process.stdout.write(
        `VALID source-lock definition: ${result.repositoryCount} repositories; full immutable-source verification ${result.fullVerificationStatus}\n`
      );
    } else {
      for (const repository of result.repositories) {
        process.stdout.write(
          `PASS ${repository.id}: ${repository.branch} ${repository.commit} (${repository.statusLines.length} allowed status line(s))\n`
        );
      }
    }
  } catch (error) {
    if (error instanceof SourceLockMismatchError) {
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
