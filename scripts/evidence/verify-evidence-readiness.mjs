#!/usr/bin/env node

import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

import {
  validateEvidenceArtifactPayload,
  validateEvidenceBundleSemantics,
  validateEvidenceIndex,
  validateEvidenceManifest,
  validateRegularFilePath,
  validateTrustPolicy,
  verifyFileDescriptor
} from './evidence-validation.mjs';
import {
  canonicalizeJson,
  EvidenceJsonError,
  parseStrictJson,
  readStrictJson
} from './canonical-json.mjs';
import { validateSourceLockDefinition } from '../verify-source-lock.mjs';
import {
  parseMarkdownLedger,
  validateLedgerSchema,
  validateLedgerSemanticMirror
} from '../verify-parity-ledger.mjs';

const execFileAsync = promisify(execFile);
const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const defaultRepositoryRoot = resolve(scriptDirectory, '../..');
const defaultPolicyPath = resolve(
  defaultRepositoryRoot,
  'docs/evidence/trust-policy.v1.json'
);

function addBlocker(blockers, code, path, message, actual) {
  const blocker = { code, path, message };
  if (actual !== undefined) blocker.actual = actual;
  blockers.push(blocker);
}

function sortedBlockers(blockers) {
  return [...blockers].sort((left, right) => {
    const leftKey = `${left.code}\u0000${left.path}\u0000${left.message}`;
    const rightKey = `${right.code}\u0000${right.path}\u0000${right.message}`;
    return leftKey.localeCompare(rightKey, 'en');
  });
}

async function runGit(repositoryRootPath, args) {
  const { stdout } = await execFileAsync('git', ['-C', repositoryRootPath, ...args], {
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024
  });
  return stdout.trim();
}

export async function inspectMobileGit(repositoryRootPath) {
  let commit;
  try {
    commit = await runGit(repositoryRootPath, ['rev-parse', '--verify', 'HEAD']);
  } catch (error) {
    return {
      ok: false,
      code: 'evidence.mobile_repository_unborn',
      message: 'SELF cannot resolve because the mobile repository has no HEAD'
    };
  }

  const [tree, remote, status] = await Promise.all([
    runGit(repositoryRootPath, ['rev-parse', 'HEAD^{tree}']),
    runGit(repositoryRootPath, ['remote', 'get-url', 'origin']).catch(() => ''),
    runGit(repositoryRootPath, ['status', '--porcelain=v1', '--untracked-files=all'])
  ]);
  const ref = await runGit(repositoryRootPath, ['symbolic-ref', '--quiet', 'HEAD']).catch(
    () => null
  );
  const unexpectedStatusLines = status
    .split('\n')
    .filter(Boolean)
    .filter((line) => {
      const path = line.slice(3);
      return !path.startsWith('artifacts/') && !path.startsWith('test-results/');
    });
  return { ok: true, commit, tree, ref, remote, unexpectedStatusLines };
}

async function verifyMaterial(repositoryRootPath, descriptor, findingPath, blockers) {
  return verifyFileDescriptor(
    repositoryRootPath,
    descriptor,
    findingPath,
    blockers,
    { checkBytes: false }
  );
}

function parseStrictJsonBytes(contents, label) {
  let source;
  try {
    source = new TextDecoder('utf-8', { fatal: true }).decode(contents);
  } catch {
    throw new EvidenceJsonError(
      'evidence.invalid_utf8',
      label,
      'Evidence JSON must contain valid UTF-8 bytes'
    );
  }
  return parseStrictJson(source, label);
}

function mergeValidationFindings(blockers, findings, prefix = '') {
  for (const finding of findings) {
    blockers.push({
      ...finding,
      path: prefix ? `${prefix}${finding.path}` : finding.path
    });
  }
}

function validateVersionedJson(value, expectedVersion, path, blockers) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    addBlocker(blockers, 'evidence.material_json_invalid', path, 'Versioned material must be a JSON object');
  } else if (value.version !== expectedVersion) {
    addBlocker(
      blockers,
      'evidence.material_version_mismatch',
      `${path}.version`,
      `Expected material version ${expectedVersion}`,
      value.version
    );
  }
}

export async function loadEvidenceBundle({
  repositoryRootPath,
  policy,
  gitState,
  policySha256
}) {
  const blockers = [];
  const evidenceRoot = resolve(repositoryRootPath, 'artifacts', gitState.commit);
  const indexReference = `artifacts/${gitState.commit}/evidence-index.json`;
  const indexPath = resolve(repositoryRootPath, indexReference);
  const verifiedIndex = await verifyFileDescriptor(
    repositoryRootPath,
    { path: indexReference },
    'index',
    blockers,
    { checkBytes: false }
  );
  if (!verifiedIndex) {
    return { blockers, evidenceRoot, indexPath, index: null, manifests: [] };
  }
  let indexBytes;
  let index;
  try {
    indexBytes = verifiedIndex.contents;
    index = parseStrictJsonBytes(indexBytes, verifiedIndex.filePath);
    const canonicalBytes = Buffer.from(`${canonicalizeJson(index)}\n`, 'utf8');
    if (!indexBytes.equals(canonicalBytes)) {
      throw new EvidenceJsonError(
        'evidence.noncanonical_json',
        verifiedIndex.filePath,
        'Evidence index bytes do not match AWARE-CANONICAL-JSON-1'
      );
    }
  } catch (error) {
    if (error instanceof EvidenceJsonError) {
      addBlocker(blockers, error.code, error.path, error.message);
    } else {
      addBlocker(
        blockers,
        'evidence.index_missing',
        indexPath,
        'Hydrated canonical evidence index is missing or unreadable',
        error instanceof Error ? error.message : String(error)
      );
    }
    return { blockers, evidenceRoot, indexPath, index: null, manifests: [] };
  }

  mergeValidationFindings(
    blockers,
    validateEvidenceIndex(index, {
      policy,
      commit: gitState.commit,
      tree: gitState.tree,
      ref: gitState.ref ?? index.subject?.ref
    }),
    'index:'
  );

  const materialFiles = {};
  const materialPaths = {};
  const materialValues = {};
  for (const property of ['dependencyLock', 'sourceLock', 'parityLedger', 'evidencePolicy']) {
    materialFiles[property] = await verifyMaterial(
      repositoryRootPath,
      index.materials?.[property],
      `index:$.materials.${property}`,
      blockers
    );
    materialPaths[property] = materialFiles[property]?.filePath ?? null;
  }
  for (const [property, expectedVersion] of [
    ['sourceLock', 2],
    ['parityLedger', 1],
    ['evidencePolicy', 1]
  ]) {
    if (!materialFiles[property]) continue;
    try {
      const value = parseStrictJsonBytes(
        materialFiles[property].contents,
        materialFiles[property].filePath
      );
      validateVersionedJson(value, expectedVersion, `index:$.materials.${property}`, blockers);
      materialValues[property] = value;
      if (property === 'sourceLock') validateSourceLockDefinition(value);
    } catch (error) {
      addBlocker(
        blockers,
        error instanceof EvidenceJsonError ? error.code : 'evidence.material_json_invalid',
        `index:$.materials.${property}`,
        error instanceof Error ? error.message : String(error)
      );
    }
  }
  if (materialValues.parityLedger) {
    try {
      const [schemaFile, markdownFile] = await Promise.all([
        verifyFileDescriptor(
          repositoryRootPath,
          { path: 'docs/schemas/parity-ledger.schema.json' },
          'index:$.materials.parityLedger.schema',
          blockers,
          { checkBytes: false }
        ),
        verifyFileDescriptor(
          repositoryRootPath,
          { path: 'docs/PARITY_LEDGER.md' },
          'index:$.materials.parityLedger.markdown',
          blockers,
          { checkBytes: false }
        )
      ]);
      if (!schemaFile || !markdownFile) {
        throw new TypeError('Parity schema and Markdown mirror must both be stable regular files');
      }
      const parityLedgerSchema = parseStrictJsonBytes(
        schemaFile.contents,
        schemaFile.filePath
      );
      mergeValidationFindings(
        blockers,
        validateLedgerSchema(materialValues.parityLedger, parityLedgerSchema),
        'index:$.materials.parityLedger:'
      );
      const parityMarkdown = parseMarkdownLedger(
        new TextDecoder('utf-8', { fatal: true }).decode(markdownFile.contents)
      );
      mergeValidationFindings(
        blockers,
        validateLedgerSemanticMirror(
          materialValues.parityLedger,
          parityMarkdown,
          parityLedgerSchema
        ),
        'index:$.materials.parityLedger:'
      );
    } catch (error) {
      addBlocker(
        blockers,
        'evidence.parity_ledger_schema_invalid',
        'index:$.materials.parityLedger',
        error instanceof Error ? error.message : String(error)
      );
    }
  }
  if (index.materials?.evidencePolicy?.sha256 !== policySha256) {
    addBlocker(
      blockers,
      'evidence.loaded_policy_digest_mismatch',
      'index:$.materials.evidencePolicy.sha256',
      'The policy that controls verification must be the exact policy hashed by the evidence index',
      { expected: index.materials?.evidencePolicy?.sha256, actual: policySha256 }
    );
  }

  const sourceLockResultFile = await verifyMaterial(
    evidenceRoot,
    {
      path: index.sourceLockVerification?.resultPath,
      sha256: index.sourceLockVerification?.resultSha256
    },
    'index:$.sourceLockVerification',
    blockers
  );
  let sourceLockResult = null;
  if (sourceLockResultFile) {
    try {
      sourceLockResult = parseStrictJsonBytes(
        sourceLockResultFile.contents,
        sourceLockResultFile.filePath
      );
    } catch (error) {
      addBlocker(
        blockers,
        error instanceof EvidenceJsonError ? error.code : 'evidence.source_lock_result_invalid',
        'index:$.sourceLockVerification.resultPath',
        error instanceof Error ? error.message : String(error)
      );
    }
  }

  const approvalRecords = [];
  for (let recordIndex = 0; recordIndex < (index.approvalRecords?.length ?? 0); recordIndex += 1) {
    const record = index.approvalRecords[recordIndex];
    const copyFile = await verifyMaterial(
      evidenceRoot,
      record,
      `index:$.approvalRecords[${recordIndex}]`,
      blockers
    );
    if (!copyFile || !record?.path?.startsWith('docs/adr/')) continue;
    const repositoryFile = await verifyFileDescriptor(
      repositoryRootPath,
      { path: record.path, sha256: record.sha256 },
      `index:$.approvalRecords[${recordIndex}].repositoryDecision`,
      blockers,
      { checkBytes: false }
    );
    if (!repositoryFile) continue;
    try {
      const contents = new TextDecoder('utf-8', { fatal: true }).decode(copyFile.contents);
      const repositoryContents = new TextDecoder('utf-8', { fatal: true }).decode(
        repositoryFile.contents
      );
      approvalRecords.push({ record, contents, repositoryContents });
    } catch (error) {
      addBlocker(
        blockers,
        'evidence.decision_approval_unreadable',
        `index:$.approvalRecords[${recordIndex}]`,
        'Decision approval copy and repository ADR must both be readable',
        error instanceof Error ? error.message : String(error)
      );
    }
  }

  const manifests = [];
  for (let descriptorIndex = 0; descriptorIndex < (index.manifests?.length ?? 0); descriptorIndex += 1) {
    const descriptor = index.manifests[descriptorIndex];
    const descriptorPath = `index:$.manifests[${descriptorIndex}]`;
    const verified = await verifyFileDescriptor(
      evidenceRoot,
      descriptor,
      descriptorPath,
      blockers
    );
    if (!verified) continue;
    let manifest;
    try {
      let source;
      try {
        source = new TextDecoder('utf-8', { fatal: true }).decode(verified.contents);
      } catch {
        throw new EvidenceJsonError(
          'evidence.invalid_utf8',
          verified.filePath,
          'Detailed evidence manifest must contain valid UTF-8 bytes'
        );
      }
      manifest = parseStrictJson(source, verified.filePath);
      const canonicalBytes = Buffer.from(`${canonicalizeJson(manifest)}\n`, 'utf8');
      if (!verified.contents.equals(canonicalBytes)) {
        addBlocker(
          blockers,
          'evidence.noncanonical_json',
          verified.filePath,
          'Detailed manifest bytes do not match AWARE-CANONICAL-JSON-1'
        );
      }
    } catch (error) {
      addBlocker(
        blockers,
        error instanceof EvidenceJsonError ? error.code : 'evidence.manifest_json_invalid',
        verified.filePath,
        error instanceof Error ? error.message : String(error)
      );
      continue;
    }
    mergeValidationFindings(
      blockers,
      validateEvidenceManifest(manifest, { descriptor, index }),
      `manifest:${descriptor.id}:`
    );

    for (let artifactIndex = 0; artifactIndex < (manifest.artifacts?.length ?? 0); artifactIndex += 1) {
      const artifact = manifest.artifacts[artifactIndex];
      const verifiedArtifact = await verifyFileDescriptor(
        evidenceRoot,
        artifact,
        `manifest:${descriptor.id}:$.artifacts[${artifactIndex}]`,
        blockers
      );
      if (
        verifiedArtifact &&
        ['test-result', 'redaction-report'].includes(artifact?.kind)
      ) {
        try {
          let source;
          try {
            source = new TextDecoder('utf-8', { fatal: true }).decode(
              verifiedArtifact.contents
            );
          } catch {
            throw new EvidenceJsonError(
              'evidence.invalid_utf8',
              verifiedArtifact.filePath,
              'Typed evidence payload must contain valid UTF-8 bytes'
            );
          }
          const payload = parseStrictJson(source, verifiedArtifact.filePath);
          mergeValidationFindings(
            blockers,
            validateEvidenceArtifactPayload(artifact, payload, { manifest }),
            `manifest:${descriptor.id}:$.artifacts[${artifactIndex}].payload:`
          );
        } catch (error) {
          addBlocker(
            blockers,
            error instanceof EvidenceJsonError
              ? error.code
              : 'evidence.typed_artifact_json_invalid',
            `manifest:${descriptor.id}:$.artifacts[${artifactIndex}]`,
            error instanceof Error ? error.message : String(error)
          );
        }
      }
    }
    for (let claimIndex = 0; claimIndex < (manifest.claims?.length ?? 0); claimIndex += 1) {
      const claim = manifest.claims[claimIndex];
      for (
        let referenceIndex = 0;
        referenceIndex < (claim.implementationRefs?.length ?? 0);
        referenceIndex += 1
      ) {
        const reference = claim.implementationRefs[referenceIndex];
        const referencePath = `manifest:${descriptor.id}:$.claims[${claimIndex}].implementationRefs[${referenceIndex}]`;
        const implementationFile = await verifyFileDescriptor(
          repositoryRootPath,
          { path: reference.path, sha256: reference.sha256 },
          referencePath,
          blockers,
          { checkBytes: false }
        );
        if (!implementationFile) continue;
        try {
          const blob = await runGit(repositoryRootPath, [
            'rev-parse',
            `${gitState.commit}:${reference.path}`
          ]);
          if (blob !== reference.gitBlob) {
            addBlocker(
              blockers,
              'evidence.implementation_blob_mismatch',
              `${referencePath}.gitBlob`,
              'Implementation Git blob does not match the attested commit',
              { expected: reference.gitBlob, actual: blob }
            );
          }
        } catch (error) {
          addBlocker(
            blockers,
            'evidence.implementation_not_tracked',
            `${referencePath}.path`,
            'Implementation reference is not a tracked blob in the attested commit',
            reference.path
          );
        }
      }
    }
    manifests.push({ descriptor, manifest, filePath: verified.filePath });
  }

  mergeValidationFindings(
    blockers,
    validateEvidenceBundleSemantics({
      index,
      manifests,
      ledger: materialValues.parityLedger,
      sourceLockDefinition: materialValues.sourceLock,
      sourceLockResult,
      canonicalSourceLockPath: materialPaths.sourceLock,
      approvalRecords
    }),
    'semantic:'
  );

  const bundleRelativePath = policy.attestation.bundleFileName;
  const bundlePath = await validateRegularFilePath(
    evidenceRoot,
    bundleRelativePath,
    'attestation.bundle',
    blockers
  );
  const indexSha256 = createHash('sha256').update(indexBytes).digest('hex');
  return {
    blockers,
    evidenceRoot,
    indexPath,
    index,
    indexSha256,
    bundlePath,
    manifests
  };
}

function blockedResult({ policy, gitState, indexPath, blockers }) {
  return {
    ok: false,
    status: 'BLOCKED',
    policyStatus: policy?.status ?? 'INVALID',
    subject: {
      selector: 'SELF',
      commit: gitState?.ok ? gitState.commit : null,
      tree: gitState?.ok ? gitState.tree : null
    },
    indexPath: indexPath ?? null,
    blockers: sortedBlockers(blockers)
  };
}

export async function verifyEvidenceReadiness({
  repositoryRootPath = defaultRepositoryRoot,
  policyPath = defaultPolicyPath
} = {}) {
  const blockers = [];
  let policy;
  let policyBytes;
  try {
    ({ bytes: policyBytes, value: policy } = await readStrictJson(policyPath));
  } catch (error) {
    addBlocker(
      blockers,
      error instanceof EvidenceJsonError ? error.code : 'evidence.policy_unreadable',
      policyPath,
      error instanceof Error ? error.message : String(error)
    );
    return blockedResult({ policy: null, gitState: null, blockers });
  }
  const expectedPolicyPath = resolve(
    repositoryRootPath,
    'docs/evidence/trust-policy.v1.json'
  );
  if (resolve(policyPath) !== expectedPolicyPath) {
    addBlocker(
      blockers,
      'evidence.policy_path_not_canonical',
      policyPath,
      'Evidence readiness must use the repository-owned trust policy path',
      { expected: expectedPolicyPath, actual: resolve(policyPath) }
    );
  }
  mergeValidationFindings(blockers, validateTrustPolicy(policy), 'policy:');
  for (const blocker of policy.readinessBlockers ?? []) {
    if (blocker.status === 'OPEN') {
      addBlocker(blockers, 'evidence.policy_blocker', `policy:${blocker.id}`, blocker.reason);
    }
  }
  if (policy.status !== 'ACTIVE') {
    addBlocker(
      blockers,
      'evidence.trust_policy_not_active',
      'policy:$.status',
      'Proposed evidence policy cannot authorize a semantic status transition',
      policy.status
    );
  }

  const gitState = await inspectMobileGit(repositoryRootPath);
  if (!gitState.ok) {
    addBlocker(blockers, gitState.code, 'git:HEAD', gitState.message);
    return blockedResult({ policy, gitState, blockers });
  }
  if (gitState.remote !== policy.subject.remote) {
    addBlocker(
      blockers,
      'evidence.remote_mismatch',
      'git:remote.origin',
      'Origin remote does not match the trust policy',
      { expected: policy.subject.remote, actual: gitState.remote }
    );
  }
  if (gitState.unexpectedStatusLines.length > 0) {
    addBlocker(
      blockers,
      'evidence.mobile_worktree_not_clean',
      'git:status',
      'SELF evidence requires a clean tracked and untracked worktree outside ignored evidence roots',
      gitState.unexpectedStatusLines
    );
  }

  if (policy.status !== 'ACTIVE' || blockers.some((blocker) => blocker.code.startsWith('evidence.active_policy'))) {
    return blockedResult({
      policy,
      gitState,
      indexPath: resolve(repositoryRootPath, 'artifacts', gitState.commit, 'evidence-index.json'),
      blockers
    });
  }

  const bundle = await loadEvidenceBundle({
    repositoryRootPath,
    policy,
    gitState,
    policySha256: createHash('sha256').update(policyBytes).digest('hex')
  });
  blockers.push(...bundle.blockers);
  if (!bundle.index || !bundle.bundlePath) {
    return blockedResult({ policy, gitState, indexPath: bundle.indexPath, blockers });
  }

  addBlocker(
    blockers,
    'evidence.attestation_adapter_unimplemented',
    'attestation',
    'A fixed reviewed verifier adapter with pinned executable identity and independent bundle parsing is not implemented'
  );
  return blockedResult({ policy, gitState, indexPath: bundle.indexPath, blockers });
}

function parseArguments(argv) {
  const options = { json: false, repositoryRootPath: defaultRepositoryRoot, policyPath: defaultPolicyPath };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--json') {
      options.json = true;
    } else if (argument === '--repository-root') {
      const value = argv[index + 1];
      if (!value) throw new TypeError('--repository-root requires a path');
      options.repositoryRootPath = resolve(value);
      index += 1;
    } else if (argument === '--policy') {
      const value = argv[index + 1];
      if (!value) throw new TypeError('--policy requires a path');
      options.policyPath = resolve(value);
      index += 1;
    } else {
      throw new TypeError(`Unknown argument: ${argument}`);
    }
  }
  return options;
}

async function main() {
  const options = parseArguments(process.argv.slice(2));
  const result = await verifyEvidenceReadiness(options);
  if (options.json) {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } else {
    process.stdout.write(
      `${result.status} evidence readiness: ${result.blockers.length} blocker(s)\n`
    );
  }
  if (!result.ok) process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
