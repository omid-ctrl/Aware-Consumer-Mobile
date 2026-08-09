#!/usr/bin/env node

import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { lstat, mkdir, mkdtemp, readdir, readlink, realpath, rm } from 'node:fs/promises';
import {
  dirname,
  isAbsolute,
  posix,
  relative,
  resolve,
  sep
} from 'node:path';
import { fileURLToPath } from 'node:url';

import { validateLedgerSchema } from '../verify-parity-ledger.mjs';
import { readStrictJson } from '../evidence/canonical-json.mjs';

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(scriptDirectory, '../..');

const defaultPaths = Object.freeze({
  definitionPath: resolve(repositoryRoot, 'docs/toolchains/phase0-toolchains.json'),
  schemaPath: resolve(repositoryRoot, 'docs/schemas/phase0-toolchains.schema.json')
});

const expectedPolicy = Object.freeze({
  fullModeRequiresLocalArtifacts: true,
  fullModeRequiresVersionProbes: true,
  portableModeClaimsLocalReadiness: false,
  preparedArchiveClaimsRunnableToolchain: false,
  androidLicenseAcceptanceMayBeAutomated: false
});

const expectedPreparedTools = Object.freeze([
  {
    id: 'node',
    name: 'Node.js',
    version: '22.23.1',
    state: 'ARCHIVE_PREPARED',
    archive: {
      path: 'artifacts/toolchains/downloads/node-v22.23.1-darwin-arm64.tar.gz',
      url: 'https://nodejs.org/dist/v22.23.1/node-v22.23.1-darwin-arm64.tar.gz',
      checksumUrl: 'https://nodejs.org/dist/v22.23.1/SHASUMS256.txt',
      sha256: 'ef28d8fab2c0e4314522d4bb1b7173270aa3937e93b92cb7de79c112ac1fa953',
      sizeBytes: 50067502,
      format: 'tar.gz'
    },
    extractedTree: {
      path: 'artifacts/toolchains/node/node-v22.23.1-darwin-arm64',
      algorithm: 'AWARE_TOOLCHAIN_TREE_SHA256_V1',
      ignoredBasenames: ['.DS_Store'],
      entryCount: 5865,
      sha256: '61d698d7a03056ad73331ea0a72586009f4b1d602db122313a37d6c1fbd10736'
    },
    executable: {
      path: 'artifacts/toolchains/node/node-v22.23.1-darwin-arm64/bin/node',
      command: [
        'artifacts/toolchains/node/node-v22.23.1-darwin-arm64/bin/node',
        '--version'
      ],
      expectedOutputStream: 'stdout',
      expectedOutput: 'v22.23.1',
      runtimeProfile: null
    },
    verification: {
      method: 'ARCHIVE_SHA256_SIZE_TREE_DIGEST_AND_VERSION',
      requiredInFullMode: true
    },
    runnableReady: false
  },
  {
    id: 'npm',
    name: 'npm',
    version: '10.9.8',
    state: 'ARCHIVE_PREPARED',
    archive: {
      path: 'artifacts/toolchains/downloads/npm-10.9.8.tgz',
      url: 'https://registry.npmjs.org/npm/-/npm-10.9.8.tgz',
      checksumUrl: null,
      sha256: '3e68f9b5fcaf1a94ba0e37e6a565c920b2be6bd98998c50970385d6a692af780',
      sizeBytes: 2973275,
      format: 'tgz'
    },
    extractedTree: {
      path: 'artifacts/toolchains/npm/package',
      algorithm: 'AWARE_TOOLCHAIN_TREE_SHA256_V1',
      ignoredBasenames: ['.DS_Store'],
      entryCount: 2523,
      sha256: '69a3acbc1c43b4585cf48ce2ad0bfc1deea1fec5b79619d3095cd960f098ea0f'
    },
    executable: {
      path: 'artifacts/toolchains/npm/package/bin/npm-cli.js',
      command: [
        'artifacts/toolchains/node/node-v22.23.1-darwin-arm64/bin/node',
        'artifacts/toolchains/npm/package/bin/npm-cli.js',
        '--version'
      ],
      expectedOutputStream: 'stdout',
      expectedOutput: '10.9.8',
      runtimeProfile: null
    },
    verification: {
      method: 'ARCHIVE_SHA256_SIZE_TREE_DIGEST_AND_VERSION',
      requiredInFullMode: true
    },
    runnableReady: false
  },
  {
    id: 'temurin-jdk',
    name: 'Eclipse Temurin JDK',
    version: '17.0.19+10',
    state: 'ARCHIVE_PREPARED',
    archive: {
      path: 'artifacts/toolchains/downloads/OpenJDK17U-jdk_aarch64_mac_hotspot_17.0.19_10.tar.gz',
      url: 'https://github.com/adoptium/temurin17-binaries/releases/download/jdk-17.0.19%2B10/OpenJDK17U-jdk_aarch64_mac_hotspot_17.0.19_10.tar.gz',
      checksumUrl: 'https://github.com/adoptium/temurin17-binaries/releases/download/jdk-17.0.19%2B10/OpenJDK17U-jdk_aarch64_mac_hotspot_17.0.19_10.tar.gz.sha256.txt',
      sha256: '8fa1eff40bb637a33613b2ccb8b12c70dc3661cc22cf8e784943715769a05336',
      sizeBytes: 185818964,
      format: 'tar.gz'
    },
    extractedTree: {
      path: 'artifacts/toolchains/jdk/jdk-17.0.19+10',
      algorithm: 'AWARE_TOOLCHAIN_TREE_SHA256_V1',
      ignoredBasenames: ['.DS_Store'],
      entryCount: 550,
      sha256: '677a0cff02784320864ce9365f5c513ca459ede4f55550ea2ce660826582faa8'
    },
    executable: {
      path: 'artifacts/toolchains/jdk/jdk-17.0.19+10/Contents/Home/bin/java',
      command: [
        'artifacts/toolchains/jdk/jdk-17.0.19+10/Contents/Home/bin/java',
        '-version'
      ],
      expectedOutputStream: 'stderr',
      expectedOutput:
        'openjdk version "17.0.19" 2026-04-21\nOpenJDK Runtime Environment Temurin-17.0.19+10 (build 17.0.19+10)\nOpenJDK 64-Bit Server VM Temurin-17.0.19+10 (build 17.0.19+10, mixed mode, sharing)',
      runtimeProfile: null
    },
    verification: {
      method: 'ARCHIVE_SHA256_SIZE_TREE_DIGEST_AND_VERSION',
      requiredInFullMode: true
    },
    runnableReady: false
  },
  {
    id: 'maestro',
    name: 'Maestro CLI',
    version: '2.6.1',
    state: 'ARCHIVE_PREPARED',
    archive: {
      path: 'artifacts/toolchains/downloads/maestro-2.6.1.zip',
      url: 'https://github.com/mobile-dev-inc/Maestro/releases/download/cli-2.6.1/maestro.zip',
      checksumUrl: 'https://github.com/mobile-dev-inc/Maestro/releases/download/cli-2.6.1/checksums_sha256.txt',
      sha256: '3440825f514f537c6a96bcf5de995780c2a4a7f83a43208fdc95d4f1fecfad3b',
      sizeBytes: 313458713,
      format: 'zip'
    },
    extractedTree: {
      path: 'artifacts/toolchains/maestro/maestro',
      algorithm: 'AWARE_TOOLCHAIN_TREE_SHA256_V1',
      ignoredBasenames: ['.DS_Store'],
      entryCount: 198,
      sha256: '6672b640a2cb0de0dcb296e003bc9c20a85d29b707b24fa678dfd96caac0d0fb'
    },
    executable: {
      path: 'artifacts/toolchains/maestro/maestro/bin/maestro',
      command: [
        'artifacts/toolchains/maestro/maestro/bin/maestro',
        '--version'
      ],
      expectedOutputStream: 'stdout',
      expectedOutput: '2.6.1',
      runtimeProfile: 'MAESTRO_REPOSITORY_IGNORED_RUNTIME'
    },
    verification: {
      method: 'ARCHIVE_SHA256_SIZE_TREE_DIGEST_AND_VERSION',
      requiredInFullMode: true
    },
    runnableReady: false
  }
]);

const expectedAndroid = Object.freeze({
  status: 'OPERATOR_BLOCKED',
  installed: false,
  ready: false,
  license: {
    status: 'NOT_ACCEPTED',
    acceptanceMode: 'INTERACTIVE_OPERATOR_ONLY',
    acceptedBy: null,
    acceptedAt: null,
    evidencePath: null,
    blockerId: 'P0-TC-BLOCK-001'
  },
  components: [
    {
      id: 'android-command-line-tools',
      requestedVersion: '15859902',
      sdkPackage: null,
      status: 'OPERATOR_BLOCKED',
      installed: false,
      ready: false,
      artifactPath: null,
      installPath: null,
      distribution: {
        url: 'https://dl.google.com/android/repository/commandlinetools-mac_arm64-15859902_latest.zip',
        sha256: '835b62a26162b229b441d1f6d4680383815a270809eb33522c0d480fa5002c4e',
        sizeBytes: 156083281,
        format: 'zip'
      },
      blockerIds: ['P0-TC-BLOCK-001']
    },
    {
      id: 'android-platform-api-36',
      requestedVersion: 'API_36',
      sdkPackage: 'platforms;android-36',
      status: 'OPERATOR_BLOCKED',
      installed: false,
      ready: false,
      artifactPath: null,
      installPath: null,
      distribution: null,
      blockerIds: ['P0-TC-BLOCK-001']
    },
    {
      id: 'android-build-tools-36',
      requestedVersion: '36.0.0',
      sdkPackage: 'build-tools;36.0.0',
      status: 'OPERATOR_BLOCKED',
      installed: false,
      ready: false,
      artifactPath: null,
      installPath: null,
      distribution: null,
      blockerIds: ['P0-TC-BLOCK-001']
    },
    {
      id: 'android-emulator',
      requestedVersion: null,
      sdkPackage: 'emulator',
      status: 'OPERATOR_BLOCKED',
      installed: false,
      ready: false,
      artifactPath: null,
      installPath: null,
      distribution: null,
      blockerIds: ['P0-TC-BLOCK-001']
    },
    {
      id: 'android-avd-system-image',
      requestedVersion: 'API_36_ARM64',
      sdkPackage: 'system-images;android-36;google_apis;arm64-v8a',
      status: 'OPERATOR_BLOCKED',
      installed: false,
      ready: false,
      artifactPath: null,
      installPath: null,
      distribution: null,
      blockerIds: ['P0-TC-BLOCK-001']
    },
    {
      id: 'android-platform-tools-adb',
      requestedVersion: null,
      sdkPackage: 'platform-tools',
      status: 'OPERATOR_BLOCKED',
      installed: false,
      ready: false,
      artifactPath: null,
      installPath: null,
      distribution: null,
      blockerIds: ['P0-TC-BLOCK-001']
    }
  ],
  blockers: [
    {
      id: 'P0-TC-BLOCK-001',
      kind: 'ANDROID_SDK_LICENSE_ACCEPTANCE_REQUIRED',
      owner: 'operator',
      status: 'OPEN',
      soleBlocker: true,
      smallestNextAction:
        'Review and accept the applicable Android SDK license terms through the official interactive operator flow; automation must not answer the prompts.',
      referenceUrl: 'https://developer.android.com/tools/sdkmanager'
    }
  ]
});

export class Phase0ToolchainError extends Error {
  constructor(findings) {
    super('Phase 0 toolchain verification failed');
    this.name = 'Phase0ToolchainError';
    this.findings = [...findings].sort((left, right) => {
      const leftKey = `${left.code ?? ''}\u0000${left.path ?? ''}\u0000${left.message ?? ''}`;
      const rightKey = `${right.code ?? ''}\u0000${right.path ?? ''}\u0000${right.message ?? ''}`;
      return leftKey.localeCompare(rightKey, 'en');
    });
  }
}

function addFinding(findings, code, path, message, details = {}) {
  findings.push({ code, path, message, ...details });
}

function sameValue(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function list(value) {
  return Array.isArray(value) ? value : [];
}

function validateNormalizedToolchainPath(
  reference,
  findingPath,
  findings,
  allowedRoot = 'artifacts/toolchains/downloads/'
) {
  if (typeof reference !== 'string') return false;
  const windowsAbsolute = /^[A-Za-z]:[\\/]/u.test(reference) || /^\\\\/u.test(reference);
  const segments = reference.split('/');
  if (isAbsolute(reference) || windowsAbsolute) {
    addFinding(
      findings,
      'toolchain.path_absolute',
      findingPath,
      'Toolchain artifact paths must be repository-relative',
      { actual: reference }
    );
    return false;
  }
  if (
    reference.includes('\\') ||
    /[\u0000-\u001f\u007f]/u.test(reference) ||
    posix.normalize(reference) !== reference ||
    segments.some((segment) => segment === '' || segment === '.' || segment === '..')
  ) {
    addFinding(
      findings,
      'toolchain.path_not_normalized',
      findingPath,
      'Toolchain artifact paths must be normalized portable repository-relative paths',
      { actual: reference }
    );
    return false;
  }
  if (!reference.startsWith(allowedRoot)) {
    addFinding(
      findings,
      'toolchain.path_outside_download_root',
      findingPath,
      `Toolchain paths must remain under ${allowedRoot.slice(0, -1)}`,
      { actual: reference }
    );
    return false;
  }
  return true;
}

function validateDefinition(definition, schema) {
  const findings = validateLedgerSchema(definition, schema).map((finding) => ({
    ...finding,
    code: `toolchain_definition.${finding.code}`
  }));

  if (definition?.recordedAt !== '2026-08-09') {
    addFinding(
      findings,
      'toolchain.definition_record_date_drift',
      'recordedAt',
      'The reviewed Phase 0 toolchain record date changed',
      { expected: '2026-08-09', actual: definition?.recordedAt }
    );
  }
  if (!sameValue(definition?.host, { operatingSystem: 'darwin', architecture: 'arm64' })) {
    addFinding(
      findings,
      'toolchain.host_drift',
      'host',
      'The prepared artifacts are pinned to the reviewed Darwin arm64 host'
    );
  }
  if (!sameValue(definition?.policy, expectedPolicy)) {
    addFinding(
      findings,
      'toolchain.policy_drift',
      'policy',
      'Toolchain verification policy changed without a reviewed verifier update'
    );
  }

  const tools = list(definition?.preparedTools);
  const actualToolIds = tools.map((tool) => tool?.id);
  const expectedToolIds = expectedPreparedTools.map((tool) => tool.id);
  if (!sameValue(actualToolIds, expectedToolIds)) {
    addFinding(
      findings,
      'toolchain.prepared_tool_inventory_drift',
      'preparedTools',
      'Prepared tool IDs and order must match the reviewed inventory',
      { expected: expectedToolIds, actual: actualToolIds }
    );
  }
  for (const expected of expectedPreparedTools) {
    const matching = tools.filter((tool) => tool?.id === expected.id);
    if (matching.length !== 1) {
      addFinding(
        findings,
        'toolchain.prepared_tool_cardinality',
        `preparedTools.${expected.id}`,
        'Every reviewed prepared tool must occur exactly once',
        { expected: 1, actual: matching.length }
      );
      continue;
    }
    if (!sameValue(matching[0], expected)) {
      addFinding(
        findings,
        'toolchain.prepared_tool_drift',
        `preparedTools.${expected.id}`,
        'Prepared tool metadata changed from the reviewed version, source, or checksum',
        { expected, actual: matching[0] }
      );
    }
    validateNormalizedToolchainPath(
      matching[0]?.archive?.path,
      `preparedTools.${expected.id}.archive.path`,
      findings
    );
    validateNormalizedToolchainPath(
      matching[0]?.executable?.path,
      `preparedTools.${expected.id}.executable.path`,
      findings,
      'artifacts/toolchains/'
    );
    validateNormalizedToolchainPath(
      matching[0]?.extractedTree?.path,
      `preparedTools.${expected.id}.extractedTree.path`,
      findings,
      'artifacts/toolchains/'
    );
    for (const [index, token] of list(matching[0]?.executable?.command).entries()) {
      if (typeof token === 'string' && token.startsWith('artifacts/')) {
        validateNormalizedToolchainPath(
          token,
          `preparedTools.${expected.id}.executable.command[${index}]`,
          findings,
          'artifacts/toolchains/'
        );
      }
    }
  }

  if (!sameValue(definition?.android, expectedAndroid)) {
    addFinding(
      findings,
      'toolchain.android_baseline_drift',
      'android',
      'Android must remain uninstalled and operator-blocked solely on interactive SDK license acceptance',
      { expected: expectedAndroid, actual: definition?.android }
    );
  }

  if (findings.length > 0) throw new Phase0ToolchainError(findings);
}

function pathInside(candidatePath, rootPath) {
  const fromRoot = relative(rootPath, candidatePath);
  return fromRoot === '' || (!fromRoot.startsWith(`..${sep}`) && fromRoot !== '..' && !isAbsolute(fromRoot));
}

async function hashFile(filePath) {
  const hash = createHash('sha256');
  await new Promise((resolveStream, rejectStream) => {
    const stream = createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.once('error', rejectStream);
    stream.once('end', resolveStream);
  });
  return hash.digest('hex');
}

async function verifyExtractedTree({ tool, repositoryRootPath, findings }) {
  const reference = tool.extractedTree.path;
  const findingPath = `preparedTools.${tool.id}.extractedTree.path`;
  if (
    !validateNormalizedToolchainPath(
      reference,
      findingPath,
      findings,
      'artifacts/toolchains/'
    )
  ) {
    return false;
  }
  const rootRealPath = await realpath(repositoryRootPath);
  let currentPath = rootRealPath;
  let rootStats;
  for (const segment of reference.split('/')) {
    currentPath = resolve(currentPath, segment);
    try {
      rootStats = await lstat(currentPath);
    } catch (error) {
      addFinding(
        findings,
        error?.code === 'ENOENT' ? 'toolchain.extracted_tree_missing' : 'toolchain.extracted_tree_io_error',
        findingPath,
        'The pinned extracted tool tree could not be inspected',
        { cause: error?.code ?? error?.message }
      );
      return false;
    }
    if (rootStats.isSymbolicLink()) {
      addFinding(
        findings,
        'toolchain.extracted_tree_root_symlink',
        findingPath,
        'The extracted tree and every parent path must not be symbolic links'
      );
      return false;
    }
  }
  if (!rootStats?.isDirectory()) {
    addFinding(
      findings,
      'toolchain.extracted_tree_not_directory',
      findingPath,
      'The extracted tool tree root must be a directory'
    );
    return false;
  }
  const treeRoot = await realpath(currentPath);
  if (!pathInside(treeRoot, rootRealPath)) {
    addFinding(
      findings,
      'toolchain.extracted_tree_escape',
      findingPath,
      'The extracted tool tree resolves outside the repository'
    );
    return false;
  }

  const records = [];
  async function walk(directory, relativeDirectory) {
    const names = (await readdir(directory)).sort();
    for (const name of names) {
      const childPath = resolve(directory, name);
      const childRelative = relativeDirectory ? `${relativeDirectory}/${name}` : name;
      const stats = await lstat(childPath);
      if (name === '.DS_Store') {
        if (!stats.isFile()) {
          throw new Error(`Ignored extracted-tree entry is not a regular file: ${childRelative}`);
        }
        continue;
      }
      const mode = (stats.mode & 0o777).toString(8).padStart(3, '0');
      if (stats.isDirectory()) {
        records.push(`D\0${childRelative}\0${mode}\n`);
        await walk(childPath, childRelative);
      } else if (stats.isFile()) {
        records.push(
          `F\0${childRelative}\0${mode}\0${stats.size}\0${await hashFile(childPath)}\n`
        );
      } else if (stats.isSymbolicLink()) {
        const target = await readlink(childPath);
        const windowsAbsolute = /^[A-Za-z]:[\\/]/u.test(target) || /^\\\\/u.test(target);
        const targetPath = resolve(dirname(childPath), target);
        if (isAbsolute(target) || windowsAbsolute || !pathInside(targetPath, treeRoot)) {
          throw new Error(`Unsafe extracted-tree symlink ${childRelative}`);
        }
        records.push(`L\0${childRelative}\0${mode}\0${target}\n`);
      } else {
        throw new Error(`Unsupported extracted-tree entry ${childRelative}`);
      }
    }
  }
  try {
    await walk(treeRoot, '');
  } catch (error) {
    addFinding(
      findings,
      'toolchain.extracted_tree_unsafe_entry',
      findingPath,
      'The extracted tree contains an unsupported or escaping entry',
      { cause: error?.message }
    );
    return false;
  }
  const actualSha256 = createHash('sha256').update(records.join('')).digest('hex');
  let verified = true;
  if (records.length !== tool.extractedTree.entryCount) {
    addFinding(
      findings,
      'toolchain.extracted_tree_entry_count_mismatch',
      findingPath,
      'The extracted tree entry count changed from the reviewed extraction',
      { expected: tool.extractedTree.entryCount, actual: records.length }
    );
    verified = false;
  }
  if (actualSha256 !== tool.extractedTree.sha256) {
    addFinding(
      findings,
      'toolchain.extracted_tree_hash_mismatch',
      findingPath,
      'The full extracted tree digest changed from the reviewed extraction',
      { expected: tool.extractedTree.sha256, actual: actualSha256 }
    );
    verified = false;
  }
  return verified;
}

async function inspectArtifact({ tool, repositoryRootPath, findings }) {
  const reference = tool.archive.path;
  const findingPath = `preparedTools.${tool.id}.archive.path`;
  if (!validateNormalizedToolchainPath(reference, findingPath, findings)) return false;

  const rootRealPath = await realpath(repositoryRootPath);
  let currentPath = rootRealPath;
  let finalStats;
  for (const segment of reference.split('/')) {
    currentPath = resolve(currentPath, segment);
    try {
      finalStats = await lstat(currentPath);
    } catch (error) {
      addFinding(
        findings,
        error?.code === 'ENOENT' ? 'toolchain.artifact_missing' : 'toolchain.artifact_io_error',
        findingPath,
        error?.code === 'ENOENT'
          ? 'Required full-mode toolchain archive is missing'
          : 'Required full-mode toolchain archive could not be inspected',
        { actual: reference, cause: error?.code ?? error?.message }
      );
      return false;
    }
    if (finalStats.isSymbolicLink()) {
      addFinding(
        findings,
        'toolchain.artifact_symlink',
        findingPath,
        'Toolchain artifacts and every parent path must not be symbolic links',
        { actual: reference }
      );
      return false;
    }
  }

  if (!finalStats?.isFile()) {
    addFinding(
      findings,
      'toolchain.artifact_not_regular_file',
      findingPath,
      'The prepared toolchain archive must be a regular file',
      { actual: reference }
    );
    return false;
  }

  const artifactRealPath = await realpath(currentPath);
  if (!pathInside(artifactRealPath, rootRealPath)) {
    addFinding(
      findings,
      'toolchain.artifact_escape',
      findingPath,
      'The prepared toolchain archive resolves outside the repository',
      { actual: reference }
    );
    return false;
  }

  let verified = true;
  if (finalStats.size !== tool.archive.sizeBytes) {
    addFinding(
      findings,
      'toolchain.artifact_size_mismatch',
      findingPath,
      'Prepared toolchain archive size does not match the reviewed value',
      { expected: tool.archive.sizeBytes, actual: finalStats.size }
    );
    verified = false;
  }
  const actualSha256 = await hashFile(currentPath);
  if (actualSha256 !== tool.archive.sha256) {
    addFinding(
      findings,
      'toolchain.artifact_hash_mismatch',
      findingPath,
      'Prepared toolchain archive SHA-256 does not match the reviewed value',
      { expected: tool.archive.sha256, actual: actualSha256 }
    );
    verified = false;
  }
  return verified;
}

async function inspectExecutable({ tool, repositoryRootPath, findings }) {
  const reference = tool.executable.path;
  const findingPath = `preparedTools.${tool.id}.executable.path`;
  if (
    !validateNormalizedToolchainPath(
      reference,
      findingPath,
      findings,
      'artifacts/toolchains/'
    )
  ) {
    return false;
  }

  const rootRealPath = await realpath(repositoryRootPath);
  let currentPath = rootRealPath;
  let finalStats;
  for (const segment of reference.split('/')) {
    currentPath = resolve(currentPath, segment);
    try {
      finalStats = await lstat(currentPath);
    } catch (error) {
      addFinding(
        findings,
        error?.code === 'ENOENT' ? 'toolchain.executable_missing' : 'toolchain.executable_io_error',
        findingPath,
        error?.code === 'ENOENT'
          ? 'Required full-mode extracted executable is missing'
          : 'Required full-mode extracted executable could not be inspected',
        { actual: reference, cause: error?.code ?? error?.message }
      );
      return false;
    }
    if (finalStats.isSymbolicLink()) {
      addFinding(
        findings,
        'toolchain.executable_symlink',
        findingPath,
        'Extracted executables and every parent path must not be symbolic links',
        { actual: reference }
      );
      return false;
    }
  }
  if (!finalStats?.isFile()) {
    addFinding(
      findings,
      'toolchain.executable_not_regular_file',
      findingPath,
      'The extracted toolchain executable must be a regular file',
      { actual: reference }
    );
    return false;
  }
  if ((finalStats.mode & 0o111) === 0) {
    addFinding(
      findings,
      'toolchain.executable_not_executable',
      findingPath,
      'The extracted toolchain probe target must have an executable mode bit',
      { actual: reference }
    );
    return false;
  }
  const executableRealPath = await realpath(currentPath);
  if (!pathInside(executableRealPath, rootRealPath)) {
    addFinding(
      findings,
      'toolchain.executable_escape',
      findingPath,
      'The extracted toolchain executable resolves outside the repository',
      { actual: reference }
    );
    return false;
  }
  return true;
}

function executeVersion(program, args, options) {
  return new Promise((resolveExecution, rejectExecution) => {
    execFile(
      program,
      args,
      { encoding: 'utf8', maxBuffer: 1024 * 1024, timeout: 30000, ...options },
      (error, stdout, stderr) => {
        if (error) {
          rejectExecution(Object.assign(error, { stdout, stderr }));
          return;
        }
        resolveExecution({ stdout, stderr });
      }
    );
  });
}

async function maestroProbeEnvironment(repositoryRootPath, findings) {
  const rootRealPath = await realpath(repositoryRootPath);
  const runtimeRoot = resolve(rootRealPath, 'artifacts/toolchains/runtime');
  const runtimeParent = resolve(rootRealPath, 'artifacts/toolchains');
  const parentStats = await lstat(runtimeParent);
  if (parentStats.isSymbolicLink() || !parentStats.isDirectory()) {
    addFinding(
      findings,
      'toolchain.runtime_parent_invalid',
      'preparedTools.maestro.executable.runtimeProfile',
      'The repository-local Maestro runtime parent must be a non-symlink directory'
    );
    return null;
  }
  try {
    const runtimeStats = await lstat(runtimeRoot);
    if (runtimeStats.isSymbolicLink() || !runtimeStats.isDirectory()) {
      addFinding(
        findings,
        'toolchain.runtime_path_invalid',
        'preparedTools.maestro.executable.runtimeProfile',
        'The repository-local Maestro runtime must be a non-symlink directory'
      );
      return null;
    }
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
    await mkdir(runtimeRoot);
  }
  const probeRoot = await mkdtemp(resolve(runtimeRoot, 'probe-'));
  const directories = {
    javaHome: resolve(probeRoot, 'java-home'),
    xdgCache: resolve(probeRoot, 'xdg-cache'),
    xdgConfig: resolve(probeRoot, 'xdg-config'),
    xdgData: resolve(probeRoot, 'xdg-data')
  };
  for (const directory of Object.values(directories)) {
    await mkdir(directory, { recursive: true });
    const stats = await lstat(directory);
    const realDirectory = await realpath(directory);
    if (stats.isSymbolicLink() || !stats.isDirectory() || !pathInside(realDirectory, rootRealPath)) {
      addFinding(
        findings,
        'toolchain.runtime_path_invalid',
        'preparedTools.maestro.executable.runtimeProfile',
        'Maestro runtime paths must be real repository-local directories'
      );
      return null;
    }
  }
  return {
    cleanupPath: probeRoot,
    env: {
      PATH: '/usr/bin:/bin',
      LANG: 'C',
      CI: '1',
      JAVA_HOME: resolve(
        rootRealPath,
        'artifacts/toolchains/jdk/jdk-17.0.19+10/Contents/Home'
      ),
      MAESTRO_CLI_NO_ANALYTICS: '1',
      MAESTRO_OPTS: `-Duser.home=${directories.javaHome}`,
      XDG_CACHE_HOME: directories.xdgCache,
      XDG_CONFIG_HOME: directories.xdgConfig,
      XDG_DATA_HOME: directories.xdgData
    }
  };
}

async function probeExecutable({ tool, repositoryRootPath, findings }) {
  const rootRealPath = await realpath(repositoryRootPath);
  const command = tool.executable.command;
  const program = resolve(rootRealPath, command[0]);
  const args = command.slice(1).map((argument) =>
    argument.startsWith('artifacts/') ? resolve(rootRealPath, argument) : argument
  );
  let env = { PATH: '/usr/bin:/bin', LANG: 'C', CI: '1' };
  let cleanupPath = null;
  if (tool.executable.runtimeProfile === 'MAESTRO_REPOSITORY_IGNORED_RUNTIME') {
    const profile = await maestroProbeEnvironment(repositoryRootPath, findings);
    if (!profile) return false;
    env = profile.env;
    cleanupPath = profile.cleanupPath;
  }
  let result;
  try {
    result = await executeVersion(program, args, { cwd: rootRealPath, env });
  } catch (error) {
    addFinding(
      findings,
      'toolchain.version_probe_failed',
      `preparedTools.${tool.id}.executable.command`,
      'The exact extracted version probe did not exit successfully',
      { cause: error?.code ?? error?.message }
    );
    return false;
  } finally {
    if (cleanupPath) await rm(cleanupPath, { recursive: true, force: true });
  }
  const actual = result[tool.executable.expectedOutputStream].trim();
  if (actual !== tool.executable.expectedOutput) {
    addFinding(
      findings,
      'toolchain.version_probe_mismatch',
      `preparedTools.${tool.id}.executable.expectedOutput`,
      'The extracted tool version output does not match the reviewed value',
      { expected: tool.executable.expectedOutput, actual }
    );
    return false;
  }
  return true;
}

export async function evaluatePhase0Toolchains({
  definition,
  schema,
  repositoryRootPath = repositoryRoot,
  mode = 'full'
}) {
  if (mode !== 'full' && mode !== 'portable') {
    throw new TypeError(`Unknown Phase 0 toolchain mode: ${mode}`);
  }
  validateDefinition(definition, schema);

  const findings = [];
  const locallyVerifiedToolIds = [];
  if (mode === 'full') {
    for (const tool of expectedPreparedTools) {
      const archiveVerified = await inspectArtifact({ tool, repositoryRootPath, findings });
      const treeVerifiedBeforeProbe = await verifyExtractedTree({
        tool,
        repositoryRootPath,
        findings
      });
      const executableVerified = await inspectExecutable({
        tool,
        repositoryRootPath,
        findings
      });
      const versionVerified = archiveVerified && treeVerifiedBeforeProbe && executableVerified
        ? await probeExecutable({ tool, repositoryRootPath, findings })
        : false;
      const treeVerifiedAfterProbe = versionVerified
        ? await verifyExtractedTree({ tool, repositoryRootPath, findings })
        : false;
      if (
        archiveVerified &&
        treeVerifiedBeforeProbe &&
        executableVerified &&
        versionVerified &&
        treeVerifiedAfterProbe
      ) {
        locallyVerifiedToolIds.push(tool.id);
      }
    }
  }
  if (findings.length > 0) throw new Phase0ToolchainError(findings);

  const localPreparationVerified =
    mode === 'full' && locallyVerifiedToolIds.length === expectedPreparedTools.length;
  const independentlyReady = {
    node: locallyVerifiedToolIds.includes('node'),
    npm: locallyVerifiedToolIds.includes('npm'),
    jdk: locallyVerifiedToolIds.includes('temurin-jdk'),
    maestro: locallyVerifiedToolIds.includes('maestro')
  };
  return {
    ok: true,
    definitionValid: true,
    definitionVerificationStatus: 'PASS',
    mode,
    status: 'BLOCKED',
    phase0ToolchainBaselineReady: false,
    fullVerificationStatus: 'BLOCKED',
    artifactValid: mode === 'full' ? true : null,
    localArtifactsVerified: localPreparationVerified,
    independentlyReady,
    androidSdkReady: false,
    operatorBlocked: true,
    blockerKind: 'ANDROID_SDK_LICENSE_ACCEPTANCE_REQUIRED',
    definedPreparedToolIds: expectedPreparedTools.map((tool) => tool.id),
    locallyVerifiedToolIds,
    localArtifactVerificationPerformed: mode === 'full',
    localArtifactVerificationStatus: mode === 'full' ? 'PASS' : 'NOT_RUN_PORTABLE',
    localPreparationVerified,
    portableModeClaimsLocalReadiness: false,
    preparedArchivesClaimRunnableToolchain: false,
    androidStatus: 'OPERATOR_BLOCKED',
    androidInstalled: false,
    androidReady: false,
    androidComponentCount: expectedAndroid.components.length,
    androidInstalledComponentCount: 0,
    androidReadyComponentCount: 0,
    androidSoleBlockerId: 'P0-TC-BLOCK-001',
    androidSoleBlockerKind: 'ANDROID_SDK_LICENSE_ACCEPTANCE_REQUIRED',
    openBlockerIds: ['P0-TC-BLOCK-001']
  };
}

async function readJson(path) {
  try {
    return (await readStrictJson(path)).value;
  } catch (error) {
    throw new Phase0ToolchainError([
      {
        code: error?.code ?? 'toolchain.json_read_failed',
        path: error?.path ?? path,
        message: error?.message ?? 'Toolchain JSON could not be read strictly'
      }
    ]);
  }
}

export async function verifyPhase0Toolchains(options = {}) {
  if (
    options === null ||
    typeof options !== 'object' ||
    Array.isArray(options) ||
    (Object.getPrototypeOf(options) !== Object.prototype && Object.getPrototypeOf(options) !== null)
  ) {
    throw new TypeError('Phase 0 toolchain options must be a plain options object');
  }
  const overrideKeys = Reflect.ownKeys(options).filter((key) => key !== 'mode');
  if (overrideKeys.length > 0) {
    throw new Phase0ToolchainError(
      overrideKeys.map((key) => ({
        code: 'toolchain.production_override_forbidden',
        path: `options.${String(key)}`,
        message: 'The production Phase 0 toolchain wrapper accepts only mode'
      }))
    );
  }
  const mode = Object.hasOwn(options, 'mode') ? options.mode : 'full';
  const [definition, schema] = await Promise.all([
    readJson(defaultPaths.definitionPath),
    readJson(defaultPaths.schemaPath)
  ]);
  return evaluatePhase0Toolchains({ definition, schema, repositoryRootPath: repositoryRoot, mode });
}

function parseArguments(argv) {
  if (argv.length === 0) return { mode: 'full' };
  if (argv.length === 1 && argv[0] === '--portable') return { mode: 'portable' };
  throw new TypeError(`Unknown arguments: ${argv.join(' ')}`);
}

async function main() {
  try {
    const result = await verifyPhase0Toolchains(parseArguments(process.argv.slice(2)));
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } catch (error) {
    if (error instanceof Phase0ToolchainError) {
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
