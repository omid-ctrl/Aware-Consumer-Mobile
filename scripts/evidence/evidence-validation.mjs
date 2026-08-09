import { createHash } from 'node:crypto';
import { lstat, open, realpath } from 'node:fs/promises';
import { isAbsolute, normalize, resolve, sep } from 'node:path';

const sha1Pattern = /^[0-9a-f]{40}$/;
const sha256Pattern = /^[0-9a-f]{64}$/;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const safePathPattern = /^[A-Za-z0-9][A-Za-z0-9._-]*(?:\/[A-Za-z0-9][A-Za-z0-9._-]*)*$/;
const ledgerIdPattern = /^(?:R|D|P|S|X|Q|WD|DEC)-[0-9]{3}$/;
const testIdPattern = /^(?:R|D|P|S|X|Q|WD|DEC)-[0-9]{3}-(?:U|C|R|K|E|V|A|P|S|D)-[0-9]{3}(?:_[a-z0-9]+(?:_[a-z0-9]+)*)?$/;
const rfc3339UtcPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/;
const evidenceCodes = new Set(['U', 'C', 'R', 'K', 'E', 'V', 'A', 'P', 'S', 'D']);

export class EvidenceValidationError extends Error {
  constructor(findings) {
    super('Evidence validation failed');
    this.name = 'EvidenceValidationError';
    this.findings = [...findings].sort((left, right) => {
      const leftKey = `${left.code}\u0000${left.path}\u0000${left.message}`;
      const rightKey = `${right.code}\u0000${right.path}\u0000${right.message}`;
      return leftKey.localeCompare(rightKey, 'en');
    });
  }
}

function finding(findings, code, path, message, actual) {
  const entry = { code, path, message };
  if (actual !== undefined) entry.actual = actual;
  findings.push(entry);
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function exactObject(value, requiredKeys, path, findings) {
  if (!isObject(value)) {
    finding(findings, 'evidence.object_required', path, 'Expected an object', value);
    return false;
  }
  const required = new Set(requiredKeys);
  for (const key of requiredKeys) {
    if (!Object.hasOwn(value, key)) {
      finding(findings, 'evidence.required_field', `${path}.${key}`, 'Required field is missing');
    }
  }
  for (const key of Object.keys(value)) {
    if (!required.has(key)) {
      finding(
        findings,
        'evidence.additional_field',
        `${path}.${key}`,
        'Additional field is not allowed'
      );
    }
  }
  return true;
}

function exactValue(value, expected, path, findings) {
  if (value !== expected) {
    finding(findings, 'evidence.constant_mismatch', path, `Expected ${JSON.stringify(expected)}`, value);
    return false;
  }
  return true;
}

function stringValue(value, path, findings, { pattern, allowed, nullable = false } = {}) {
  if (nullable && value === null) return true;
  if (typeof value !== 'string' || value.length === 0) {
    finding(findings, 'evidence.nonempty_string_required', path, 'Expected a non-empty string', value);
    return false;
  }
  if (pattern && !pattern.test(value)) {
    finding(findings, 'evidence.string_pattern', path, `String does not match ${pattern}`, value);
    return false;
  }
  if (allowed && !allowed.includes(value)) {
    finding(findings, 'evidence.enum', path, 'String is outside the allowed vocabulary', value);
    return false;
  }
  return true;
}

function booleanValue(value, path, findings, nullable = false) {
  if (nullable && value === null) return true;
  if (typeof value !== 'boolean') {
    finding(findings, 'evidence.boolean_required', path, 'Expected a boolean', value);
    return false;
  }
  return true;
}

function integerValue(value, path, findings, { minimum = 0, maximum = Number.MAX_SAFE_INTEGER } = {}) {
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    finding(
      findings,
      'evidence.integer_range',
      path,
      `Expected a JSON-safe integer from ${minimum} through ${maximum}`,
      value
    );
    return false;
  }
  return true;
}

function timestampValue(value, path, findings) {
  if (!stringValue(value, path, findings, { pattern: rfc3339UtcPattern })) return false;
  const match = value.match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?Z$/
  );
  const parsed = new Date(value);
  const parts = match?.slice(1, 7).map(Number);
  if (
    !parts ||
    Number.isNaN(parsed.getTime()) ||
    parsed.getUTCFullYear() !== parts[0] ||
    parsed.getUTCMonth() + 1 !== parts[1] ||
    parsed.getUTCDate() !== parts[2] ||
    parsed.getUTCHours() !== parts[3] ||
    parsed.getUTCMinutes() !== parts[4] ||
    parsed.getUTCSeconds() !== parts[5]
  ) {
    finding(findings, 'evidence.invalid_timestamp', path, 'Timestamp is not a real UTC instant', value);
    return false;
  }
  return true;
}

function safePathValue(value, path, findings) {
  if (!stringValue(value, path, findings, { pattern: safePathPattern })) return false;
  if (
    value.includes('\0') ||
    value.includes('\\') ||
    isAbsolute(value) ||
    normalize(value) !== value ||
    value.split('/').some((part) => part === '.' || part === '..')
  ) {
    finding(
      findings,
      'evidence.unsafe_path',
      path,
      'Path must be normalized, ASCII-safe, repository-relative, and traversal-free',
      value
    );
    return false;
  }
  return true;
}

function shaValue(value, path, findings, algorithm) {
  const pattern = algorithm === 'sha1' ? sha1Pattern : sha256Pattern;
  if (!stringValue(value, path, findings, { pattern })) return false;
  if (/^0+$/.test(value)) {
    finding(findings, 'evidence.zero_digest', path, 'All-zero digests are not valid evidence subjects', value);
    return false;
  }
  return true;
}

function uniqueArray(value, path, findings, validateItem, { minimum = 0 } = {}) {
  if (!Array.isArray(value)) {
    finding(findings, 'evidence.array_required', path, 'Expected an array', value);
    return false;
  }
  if (value.length < minimum) {
    finding(findings, 'evidence.array_minimum', path, `Expected at least ${minimum} item(s)`, value.length);
  }
  const serialized = value.map((item) => JSON.stringify(item));
  if (new Set(serialized).size !== serialized.length) {
    finding(findings, 'evidence.duplicate_array_item', path, 'Array items must be unique');
  }
  value.forEach((item, index) => validateItem(item, `${path}[${index}]`, findings));
  return true;
}

function uniqueObjectIds(value, path, findings) {
  if (!Array.isArray(value)) return;
  const ids = new Map();
  value.forEach((item, index) => {
    if (!isObject(item) || typeof item.id !== 'string') return;
    if (ids.has(item.id)) {
      finding(
        findings,
        'evidence.duplicate_id',
        `${path}[${index}].id`,
        `Duplicate ID ${item.id}`
      );
    } else {
      ids.set(item.id, index);
    }
  });
}

function stringList(value, path, findings, options = {}) {
  return uniqueArray(
    value,
    path,
    findings,
    (item, itemPath, itemFindings) => stringValue(item, itemPath, itemFindings, options),
    { minimum: options.minimum ?? 0 }
  );
}

function validateHashMaterial(value, path, findings, { versioned = false } = {}) {
  const keys = versioned ? ['path', 'version', 'sha256'] : ['path', 'sha256'];
  if (!exactObject(value, keys, path, findings)) return;
  safePathValue(value.path, `${path}.path`, findings);
  if (versioned) integerValue(value.version, `${path}.version`, findings, { minimum: 1 });
  shaValue(value.sha256, `${path}.sha256`, findings, 'sha256');
}

export function validateTrustPolicy(policy) {
  const findings = [];
  const rootKeys = [
    '$schema',
    'kind',
    'version',
    'status',
    'subject',
    'attestation',
    'sourceLock',
    'evidence',
    'readinessBlockers'
  ];
  if (!exactObject(policy, rootKeys, '$', findings)) return findings;
  exactValue(policy.$schema, '../schemas/evidence-trust-policy.v1.schema.json', '$.$schema', findings);
  exactValue(policy.kind, 'aware-consumer-evidence-trust-policy', '$.kind', findings);
  exactValue(policy.version, 1, '$.version', findings);
  stringValue(policy.status, '$.status', findings, { allowed: ['PROPOSED_BLOCKED', 'ACTIVE'] });

  if (exactObject(policy.subject, ['selector', 'repository', 'remote', 'gitObjectFormat'], '$.subject', findings)) {
    exactValue(policy.subject.selector, 'SELF', '$.subject.selector', findings);
    exactValue(policy.subject.repository, 'omid-ctrl/Aware-Consumer-Mobile', '$.subject.repository', findings);
    exactValue(
      policy.subject.remote,
      'https://github.com/omid-ctrl/Aware-Consumer-Mobile.git',
      '$.subject.remote',
      findings
    );
    exactValue(policy.subject.gitObjectFormat, 'sha1', '$.subject.gitObjectFormat', findings);
  }

  const attestationKeys = [
    'provider',
    'predicateType',
    'bundleFileName',
    'trustedRootMode',
    'signerRepository',
    'signerWorkflow',
    'signerWorkflowCommit',
    'protectedEnvironment',
    'allowedEvents',
    'allowedRefs',
    'requireTransparencyLog',
    'verifier'
  ];
  if (exactObject(policy.attestation, attestationKeys, '$.attestation', findings)) {
    exactValue(
      policy.attestation.provider,
      'github-artifact-attestations',
      '$.attestation.provider',
      findings
    );
    exactValue(
      policy.attestation.predicateType,
      'https://awareconsumer.app/attestations/evidence-index/v1',
      '$.attestation.predicateType',
      findings
    );
    exactValue(
      policy.attestation.bundleFileName,
      'evidence-index.attestation.jsonl',
      '$.attestation.bundleFileName',
      findings
    );
    exactValue(policy.attestation.trustedRootMode, 'ONLINE', '$.attestation.trustedRootMode', findings);
    for (const property of ['signerRepository', 'signerWorkflow', 'protectedEnvironment']) {
      stringValue(policy.attestation[property], `$.attestation.${property}`, findings, { nullable: true });
    }
    if (policy.attestation.signerWorkflowCommit !== null) {
      shaValue(policy.attestation.signerWorkflowCommit, '$.attestation.signerWorkflowCommit', findings, 'sha1');
    }
    stringList(policy.attestation.allowedEvents, '$.attestation.allowedEvents', findings);
    stringList(policy.attestation.allowedRefs, '$.attestation.allowedRefs', findings);
    booleanValue(
      policy.attestation.requireTransparencyLog,
      '$.attestation.requireTransparencyLog',
      findings,
      true
    );

    if (
      exactObject(
        policy.attestation.verifier,
        ['command', 'version', 'sha256ByPlatform'],
        '$.attestation.verifier',
        findings
      )
    ) {
      stringValue(policy.attestation.verifier.command, '$.attestation.verifier.command', findings, {
        nullable: true
      });
      stringValue(policy.attestation.verifier.version, '$.attestation.verifier.version', findings, {
        nullable: true
      });
      if (!isObject(policy.attestation.verifier.sha256ByPlatform)) {
        finding(
          findings,
          'evidence.object_required',
          '$.attestation.verifier.sha256ByPlatform',
          'Expected an object'
        );
      } else {
        for (const [platform, digest] of Object.entries(
          policy.attestation.verifier.sha256ByPlatform
        )) {
          stringValue(platform, `$.attestation.verifier.sha256ByPlatform.${platform}`, findings, {
            pattern: /^[a-z0-9]+(?:-[a-z0-9]+)*$/
          });
          shaValue(
            digest,
            `$.attestation.verifier.sha256ByPlatform.${platform}`,
            findings,
            'sha256'
          );
        }
      }
    }
  }

  if (
    exactObject(
      policy.sourceLock,
      ['path', 'version', 'requireLivePass', 'provisioning'],
      '$.sourceLock',
      findings
    )
  ) {
    exactValue(policy.sourceLock.path, 'source-lock.json', '$.sourceLock.path', findings);
    exactValue(policy.sourceLock.version, 2, '$.sourceLock.version', findings);
    exactValue(policy.sourceLock.requireLivePass, true, '$.sourceLock.requireLivePass', findings);
    stringValue(policy.sourceLock.provisioning, '$.sourceLock.provisioning', findings, {
      allowed: ['BLOCKED', 'AUTHORIZED_READ_ONLY']
    });
  }

  if (
    exactObject(
      policy.evidence,
      [
        'rootPattern',
        'canonicalJson',
        'digestAlgorithm',
        'requireCleanTrackedWorktree',
        'requireAttestedIndex'
      ],
      '$.evidence',
      findings
    )
  ) {
    exactValue(
      policy.evidence.rootPattern,
      'artifacts/<SELF>/evidence-index.json',
      '$.evidence.rootPattern',
      findings
    );
    exactValue(
      policy.evidence.canonicalJson,
      'AWARE-CANONICAL-JSON-1',
      '$.evidence.canonicalJson',
      findings
    );
    exactValue(policy.evidence.digestAlgorithm, 'sha256', '$.evidence.digestAlgorithm', findings);
    exactValue(
      policy.evidence.requireCleanTrackedWorktree,
      true,
      '$.evidence.requireCleanTrackedWorktree',
      findings
    );
    exactValue(
      policy.evidence.requireAttestedIndex,
      true,
      '$.evidence.requireAttestedIndex',
      findings
    );
  }

  uniqueArray(
    policy.readinessBlockers,
    '$.readinessBlockers',
    findings,
    (blocker, path, blockerFindings) => {
      if (!exactObject(blocker, ['id', 'status', 'reason'], path, blockerFindings)) return;
      stringValue(blocker.id, `${path}.id`, blockerFindings, {
        pattern: /^EV-TRUST-[0-9]{3}_[A-Z0-9_]+$/
      });
      stringValue(blocker.status, `${path}.status`, blockerFindings, {
        allowed: ['OPEN', 'CLOSED']
      });
      stringValue(blocker.reason, `${path}.reason`, blockerFindings);
    }
  );
  uniqueObjectIds(policy.readinessBlockers, '$.readinessBlockers', findings);

  if (policy.status === 'ACTIVE') {
    const activeRequirements = [
      ['$.attestation.signerRepository', policy.attestation?.signerRepository],
      ['$.attestation.signerWorkflow', policy.attestation?.signerWorkflow],
      ['$.attestation.signerWorkflowCommit', policy.attestation?.signerWorkflowCommit],
      ['$.attestation.protectedEnvironment', policy.attestation?.protectedEnvironment],
      ['$.attestation.verifier.command', policy.attestation?.verifier?.command],
      ['$.attestation.verifier.version', policy.attestation?.verifier?.version]
    ];
    for (const [path, value] of activeRequirements) {
      if (typeof value !== 'string' || value.length === 0) {
        finding(findings, 'evidence.active_policy_incomplete', path, 'ACTIVE policy requires this field');
      }
    }
    if ((policy.attestation?.allowedEvents?.length ?? 0) === 0) {
      finding(
        findings,
        'evidence.active_policy_incomplete',
        '$.attestation.allowedEvents',
        'ACTIVE policy requires at least one allowed event'
      );
    }
    if ((policy.attestation?.allowedRefs?.length ?? 0) === 0) {
      finding(
        findings,
        'evidence.active_policy_incomplete',
        '$.attestation.allowedRefs',
        'ACTIVE policy requires at least one allowed ref'
      );
    }
    if (Object.keys(policy.attestation?.verifier?.sha256ByPlatform ?? {}).length === 0) {
      finding(
        findings,
        'evidence.active_policy_incomplete',
        '$.attestation.verifier.sha256ByPlatform',
        'ACTIVE policy requires at least one pinned verifier binary digest'
      );
    }
    if (policy.sourceLock?.provisioning !== 'AUTHORIZED_READ_ONLY') {
      finding(
        findings,
        'evidence.active_policy_incomplete',
        '$.sourceLock.provisioning',
        'ACTIVE policy requires authorized read-only source provisioning'
      );
    }
    const openBlockers = (policy.readinessBlockers ?? []).filter(
      (blocker) => blocker?.status === 'OPEN'
    );
    if (openBlockers.length > 0) {
      finding(
        findings,
        'evidence.active_policy_open_blocker',
        '$.readinessBlockers',
        'ACTIVE policy cannot contain an open readiness blocker',
        openBlockers.map((blocker) => blocker.id)
      );
    }
  } else if (
    policy.status === 'PROPOSED_BLOCKED' &&
    !(policy.readinessBlockers ?? []).some((blocker) => blocker?.status === 'OPEN')
  ) {
    finding(
      findings,
      'evidence.proposed_policy_without_blocker',
      '$.readinessBlockers',
      'PROPOSED_BLOCKED policy must retain at least one explicit open blocker'
    );
  }
  return findings;
}

function validateSubject(subject, path, findings, expected = {}) {
  if (!exactObject(subject, ['repository', 'commit', 'tree', 'ref', 'worktree'], path, findings)) return;
  exactValue(subject.repository, expected.repository ?? 'omid-ctrl/Aware-Consumer-Mobile', `${path}.repository`, findings);
  shaValue(subject.commit, `${path}.commit`, findings, 'sha1');
  shaValue(subject.tree, `${path}.tree`, findings, 'sha1');
  stringValue(subject.ref, `${path}.ref`, findings, { pattern: /^refs\/[A-Za-z0-9._/-]+$/ });
  exactValue(subject.worktree, 'CLEAN', `${path}.worktree`, findings);
  if (expected.commit) exactValue(subject.commit, expected.commit, `${path}.commit`, findings);
  if (expected.tree) exactValue(subject.tree, expected.tree, `${path}.tree`, findings);
  if (expected.ref) exactValue(subject.ref, expected.ref, `${path}.ref`, findings);
}

export function validateEvidenceIndex(index, { policy, commit, tree, ref } = {}) {
  const findings = [];
  const rootKeys = [
    '$schema',
    'kind',
    'version',
    'generatedAt',
    'subject',
    'materials',
    'producer',
    'sourceLockVerification',
    'manifests',
    'approvalRecords',
    'summary'
  ];
  if (!exactObject(index, rootKeys, '$', findings)) return findings;
  exactValue(index.$schema, 'docs/schemas/evidence-index.v1.schema.json', '$.$schema', findings);
  exactValue(index.kind, 'aware-consumer-evidence-index', '$.kind', findings);
  exactValue(index.version, 1, '$.version', findings);
  timestampValue(index.generatedAt, '$.generatedAt', findings);
  validateSubject(index.subject, '$.subject', findings, {
    repository: policy?.subject?.repository,
    commit,
    tree,
    ref
  });

  if (
    exactObject(
      index.materials,
      ['dependencyLock', 'sourceLock', 'parityLedger', 'evidencePolicy'],
      '$.materials',
      findings
    )
  ) {
    validateHashMaterial(index.materials.dependencyLock, '$.materials.dependencyLock', findings);
    validateHashMaterial(index.materials.sourceLock, '$.materials.sourceLock', findings, {
      versioned: true
    });
    validateHashMaterial(index.materials.parityLedger, '$.materials.parityLedger', findings, {
      versioned: true
    });
    validateHashMaterial(index.materials.evidencePolicy, '$.materials.evidencePolicy', findings, {
      versioned: true
    });
    exactValue(index.materials.dependencyLock?.path, 'package-lock.json', '$.materials.dependencyLock.path', findings);
    exactValue(index.materials.sourceLock?.path, 'source-lock.json', '$.materials.sourceLock.path', findings);
    exactValue(index.materials.sourceLock?.version, 2, '$.materials.sourceLock.version', findings);
    exactValue(index.materials.parityLedger?.path, 'docs/parity-ledger.json', '$.materials.parityLedger.path', findings);
    exactValue(index.materials.parityLedger?.version, 1, '$.materials.parityLedger.version', findings);
    exactValue(
      index.materials.evidencePolicy?.path,
      'docs/evidence/trust-policy.v1.json',
      '$.materials.evidencePolicy.path',
      findings
    );
    exactValue(index.materials.evidencePolicy?.version, 1, '$.materials.evidencePolicy.version', findings);
  }

  const producerKeys = [
    'provider',
    'runId',
    'runAttempt',
    'event',
    'workflow',
    'workflowCommit',
    'job',
    'environment',
    'startedAt',
    'completedAt'
  ];
  if (exactObject(index.producer, producerKeys, '$.producer', findings)) {
    exactValue(index.producer.provider, 'github-actions', '$.producer.provider', findings);
    stringValue(index.producer.runId, '$.producer.runId', findings, { pattern: /^[1-9][0-9]*$/ });
    integerValue(index.producer.runAttempt, '$.producer.runAttempt', findings, { minimum: 1 });
    stringValue(index.producer.event, '$.producer.event', findings);
    stringValue(index.producer.workflow, '$.producer.workflow', findings);
    shaValue(index.producer.workflowCommit, '$.producer.workflowCommit', findings, 'sha1');
    stringValue(index.producer.job, '$.producer.job', findings);
    stringValue(index.producer.environment, '$.producer.environment', findings);
    timestampValue(index.producer.startedAt, '$.producer.startedAt', findings);
    timestampValue(index.producer.completedAt, '$.producer.completedAt', findings);
    if (Date.parse(index.producer.completedAt) < Date.parse(index.producer.startedAt)) {
      finding(
        findings,
        'evidence.time_order',
        '$.producer.completedAt',
        'Producer completion cannot precede start'
      );
    }
    if (policy?.status === 'ACTIVE') {
      exactValue(index.producer.workflow, policy.attestation.signerWorkflow, '$.producer.workflow', findings);
      exactValue(
        index.producer.workflowCommit,
        policy.attestation.signerWorkflowCommit,
        '$.producer.workflowCommit',
        findings
      );
      exactValue(
        index.producer.environment,
        policy.attestation.protectedEnvironment,
        '$.producer.environment',
        findings
      );
      if (!policy.attestation.allowedEvents.includes(index.producer.event)) {
        finding(findings, 'evidence.disallowed_event', '$.producer.event', 'Event is not allowed by trust policy', index.producer.event);
      }
      if (!policy.attestation.allowedRefs.includes(index.subject?.ref)) {
        finding(findings, 'evidence.disallowed_ref', '$.subject.ref', 'Subject ref is not allowed by trust policy', index.subject?.ref);
      }
    }
  }

  if (
    exactObject(
      index.sourceLockVerification,
      ['outcome', 'mode', 'checkedAt', 'resultPath', 'resultSha256'],
      '$.sourceLockVerification',
      findings
    )
  ) {
    exactValue(index.sourceLockVerification.outcome, 'PASS', '$.sourceLockVerification.outcome', findings);
    exactValue(
      index.sourceLockVerification.mode,
      'live-read-only-provisioned',
      '$.sourceLockVerification.mode',
      findings
    );
    timestampValue(index.sourceLockVerification.checkedAt, '$.sourceLockVerification.checkedAt', findings);
    safePathValue(index.sourceLockVerification.resultPath, '$.sourceLockVerification.resultPath', findings);
    shaValue(index.sourceLockVerification.resultSha256, '$.sourceLockVerification.resultSha256', findings, 'sha256');
  }

  uniqueArray(
    index.manifests,
    '$.manifests',
    findings,
    (descriptor, path, descriptorFindings) => {
      if (!exactObject(descriptor, ['id', 'scope', 'path', 'sha256', 'bytes'], path, descriptorFindings)) return;
      stringValue(descriptor.id, `${path}.id`, descriptorFindings, { pattern: slugPattern });
      stringValue(descriptor.scope, `${path}.scope`, descriptorFindings, {
        allowed: ['common', 'ios', 'android']
      });
      safePathValue(descriptor.path, `${path}.path`, descriptorFindings);
      shaValue(descriptor.sha256, `${path}.sha256`, descriptorFindings, 'sha256');
      integerValue(descriptor.bytes, `${path}.bytes`, descriptorFindings, { minimum: 1 });
      if (
        typeof descriptor.path === 'string' &&
        typeof descriptor.scope === 'string' &&
        !descriptor.path.startsWith(`${descriptor.scope}/`)
      ) {
        finding(
          descriptorFindings,
          'evidence.scope_path_mismatch',
          `${path}.path`,
          'Manifest path must begin with its scope directory',
          descriptor.path
        );
      }
      if (typeof descriptor.path === 'string' && !descriptor.path.endsWith('/manifest.json')) {
        finding(
          descriptorFindings,
          'evidence.manifest_path',
          `${path}.path`,
          'Detailed manifest path must end with /manifest.json',
          descriptor.path
        );
      }
    },
    { minimum: 1 }
  );
  uniqueObjectIds(index.manifests, '$.manifests', findings);
  if (Array.isArray(index.manifests)) {
    const paths = index.manifests.map((descriptor) => descriptor?.path).filter(Boolean);
    if (new Set(paths).size !== paths.length) {
      finding(findings, 'evidence.duplicate_path', '$.manifests', 'Manifest paths must be unique');
    }
  }

  uniqueArray(
    index.approvalRecords,
    '$.approvalRecords',
    findings,
    (record, path, recordFindings) => {
      if (!exactObject(record, ['id', 'kind', 'path', 'sha256'], path, recordFindings)) return;
      stringValue(record.id, `${path}.id`, recordFindings, { pattern: slugPattern });
      stringValue(record.kind, `${path}.kind`, recordFindings, {
        allowed: ['coordinator', 'platform', 'visual', 'accessibility', 'security', 'release']
      });
      safePathValue(record.path, `${path}.path`, recordFindings);
      shaValue(record.sha256, `${path}.sha256`, recordFindings, 'sha256');
    }
  );
  uniqueObjectIds(index.approvalRecords, '$.approvalRecords', findings);

  if (
    exactObject(
      index.summary,
      ['outcome', 'failed', 'blocked', 'inconclusive', 'hiddenRetries'],
      '$.summary',
      findings
    )
  ) {
    exactValue(index.summary.outcome, 'PASS', '$.summary.outcome', findings);
    for (const property of ['failed', 'blocked', 'inconclusive', 'hiddenRetries']) {
      exactValue(index.summary[property], 0, `$.summary.${property}`, findings);
    }
  }
  return findings;
}

function validateManifestSubject(subject, path, findings, expected) {
  if (!exactObject(subject, ['repository', 'commit', 'tree', 'ledgerSha256', 'policySha256'], path, findings)) return;
  exactValue(subject.repository, 'omid-ctrl/Aware-Consumer-Mobile', `${path}.repository`, findings);
  shaValue(subject.commit, `${path}.commit`, findings, 'sha1');
  shaValue(subject.tree, `${path}.tree`, findings, 'sha1');
  shaValue(subject.ledgerSha256, `${path}.ledgerSha256`, findings, 'sha256');
  shaValue(subject.policySha256, `${path}.policySha256`, findings, 'sha256');
  if (expected) {
    exactValue(subject.commit, expected.commit, `${path}.commit`, findings);
    exactValue(subject.tree, expected.tree, `${path}.tree`, findings);
    exactValue(subject.ledgerSha256, expected.ledgerSha256, `${path}.ledgerSha256`, findings);
    exactValue(subject.policySha256, expected.policySha256, `${path}.policySha256`, findings);
  }
}

function validateIdList(value, path, findings, pattern, minimum = 0) {
  uniqueArray(
    value,
    path,
    findings,
    (item, itemPath, itemFindings) => stringValue(item, itemPath, itemFindings, { pattern }),
    { minimum }
  );
}

function validateEvidenceCodeList(value, path, findings, minimum = 0) {
  uniqueArray(
    value,
    path,
    findings,
    (item, itemPath, itemFindings) => {
      if (typeof item !== 'string' || !evidenceCodes.has(item)) {
        finding(itemFindings, 'evidence.invalid_evidence_code', itemPath, 'Unknown evidence code', item);
      }
    },
    { minimum }
  );
}

export function validateEvidenceManifest(manifest, { descriptor, index } = {}) {
  const findings = [];
  const rootKeys = [
    '$schema',
    'kind',
    'version',
    'id',
    'subject',
    'scope',
    'target',
    'dataContext',
    'claims',
    'executions',
    'artifacts',
    'findings',
    'reviews',
    'summary'
  ];
  if (!exactObject(manifest, rootKeys, '$', findings)) return findings;
  exactValue(manifest.$schema, 'docs/schemas/evidence-manifest.v1.schema.json', '$.$schema', findings);
  exactValue(manifest.kind, 'aware-consumer-evidence-manifest', '$.kind', findings);
  exactValue(manifest.version, 1, '$.version', findings);
  stringValue(manifest.id, '$.id', findings, { pattern: slugPattern });
  stringValue(manifest.scope, '$.scope', findings, { allowed: ['common', 'ios', 'android'] });
  if (descriptor) {
    exactValue(manifest.id, descriptor.id, '$.id', findings);
    exactValue(manifest.scope, descriptor.scope, '$.scope', findings);
  }
  validateManifestSubject(manifest.subject, '$.subject', findings, index && {
    commit: index.subject.commit,
    tree: index.subject.tree,
    ledgerSha256: index.materials.parityLedger.sha256,
    policySha256: index.materials.evidencePolicy.sha256
  });

  const targetKeys = [
    'platform',
    'osName',
    'osVersion',
    'osBuild',
    'deviceClass',
    'deviceModel',
    'architecture',
    'executionKind',
    'locale',
    'timeZone',
    'textScalePermille',
    'theme',
    'reducedMotion',
    'increasedContrast',
    'appBuild'
  ];
  if (exactObject(manifest.target, targetKeys, '$.target', findings)) {
    const expectedPlatform = manifest.scope === 'common' ? null : manifest.scope;
    exactValue(manifest.target.platform, expectedPlatform, '$.target.platform', findings);
    for (const property of [
      'osName',
      'osVersion',
      'osBuild',
      'deviceClass',
      'deviceModel',
      'architecture'
    ]) {
      stringValue(manifest.target[property], `$.target.${property}`, findings, { nullable: true });
    }
    if (manifest.scope !== 'common') {
      for (const property of [
        'osName',
        'osVersion',
        'osBuild',
        'deviceClass',
        'deviceModel',
        'architecture'
      ]) {
        if (manifest.target[property] === null) {
          finding(
            findings,
            'evidence.platform_target_incomplete',
            `$.target.${property}`,
            'Platform manifest requires this target field'
          );
        }
      }
      stringValue(manifest.target.deviceClass, '$.target.deviceClass', findings, {
        allowed: ['phone', 'tablet', 'foldable']
      });
      if (manifest.scope === 'ios') {
        exactValue(manifest.target.osName, 'iOS', '$.target.osName', findings);
        if (!/^(?:iPhone|iPad)(?:\b|[0-9])/.test(manifest.target.deviceModel ?? '')) {
          finding(
            findings,
            'evidence.ios_device_model_invalid',
            '$.target.deviceModel',
            'iOS evidence must identify an iPhone or iPad model',
            manifest.target.deviceModel
          );
        }
        if (
          (manifest.target.deviceModel?.startsWith('iPhone') &&
            manifest.target.deviceClass !== 'phone') ||
          (manifest.target.deviceModel?.startsWith('iPad') &&
            manifest.target.deviceClass !== 'tablet')
        ) {
          finding(
            findings,
            'evidence.ios_device_class_mismatch',
            '$.target.deviceClass',
            'iPhone evidence must use phone and iPad evidence must use tablet',
            manifest.target.deviceClass
          );
        }
      } else if (manifest.scope === 'android') {
        exactValue(manifest.target.osName, 'Android', '$.target.osName', findings);
      }
    }
    stringValue(manifest.target.executionKind, '$.target.executionKind', findings, {
      allowed: ['ci', 'simulator', 'physical', 'device-lab']
    });
    stringValue(manifest.target.locale, '$.target.locale', findings);
    stringValue(manifest.target.timeZone, '$.target.timeZone', findings);
    integerValue(manifest.target.textScalePermille, '$.target.textScalePermille', findings, {
      minimum: 500,
      maximum: 4000
    });
    stringValue(manifest.target.theme, '$.target.theme', findings, { allowed: ['light', 'dark'] });
    booleanValue(manifest.target.reducedMotion, '$.target.reducedMotion', findings);
    booleanValue(manifest.target.increasedContrast, '$.target.increasedContrast', findings);

    if (manifest.target.appBuild !== null) {
      const buildPath = '$.target.appBuild';
      const buildKeys = [
        'configuration',
        'artifactSha256',
        'appVersion',
        'buildVersion',
        'runtimeVersion',
        'developmentClient',
        'expoGo'
      ];
      if (exactObject(manifest.target.appBuild, buildKeys, buildPath, findings)) {
        stringValue(manifest.target.appBuild.configuration, `${buildPath}.configuration`, findings, {
          allowed: ['development', 'preview', 'release']
        });
        shaValue(manifest.target.appBuild.artifactSha256, `${buildPath}.artifactSha256`, findings, 'sha256');
        for (const property of ['appVersion', 'buildVersion', 'runtimeVersion']) {
          stringValue(manifest.target.appBuild[property], `${buildPath}.${property}`, findings);
        }
        booleanValue(manifest.target.appBuild.developmentClient, `${buildPath}.developmentClient`, findings);
        exactValue(manifest.target.appBuild.expoGo, false, `${buildPath}.expoGo`, findings);
      }
    } else if (manifest.scope !== 'common') {
      finding(
        findings,
        'evidence.platform_build_missing',
        '$.target.appBuild',
        'Platform manifest requires a concrete app build'
      );
    }
  }

  const dataKeys = [
    'environment',
    'fixture',
    'contractRevision',
    'disposableRunIdSha256',
    'cleanupOutcome'
  ];
  if (exactObject(manifest.dataContext, dataKeys, '$.dataContext', findings)) {
    stringValue(manifest.dataContext.environment, '$.dataContext.environment', findings, {
      allowed: ['deterministic-mock', 'authorized-staging', 'production-readonly']
    });
    stringValue(manifest.dataContext.contractRevision, '$.dataContext.contractRevision', findings, {
      nullable: true
    });
    if (manifest.dataContext.disposableRunIdSha256 !== null) {
      shaValue(
        manifest.dataContext.disposableRunIdSha256,
        '$.dataContext.disposableRunIdSha256',
        findings,
        'sha256'
      );
    }
    stringValue(manifest.dataContext.cleanupOutcome, '$.dataContext.cleanupOutcome', findings, {
      allowed: ['NOT_APPLICABLE', 'PASS', 'BLOCKED']
    });
    if (manifest.dataContext.cleanupOutcome === 'BLOCKED') {
      finding(
        findings,
        'evidence.cleanup_blocked',
        '$.dataContext.cleanupOutcome',
        'A blocked disposable-run cleanup cannot support a passing evidence manifest'
      );
    }
    if (manifest.dataContext.fixture !== null) {
      const fixture = manifest.dataContext.fixture;
      if (
        exactObject(
          fixture,
          ['id', 'version', 'sha256', 'source', 'sanitizationReviewId'],
          '$.dataContext.fixture',
          findings
        )
      ) {
        stringValue(fixture.id, '$.dataContext.fixture.id', findings, { pattern: slugPattern });
        stringValue(fixture.version, '$.dataContext.fixture.version', findings);
        shaValue(fixture.sha256, '$.dataContext.fixture.sha256', findings, 'sha256');
        stringValue(fixture.source, '$.dataContext.fixture.source', findings, {
          allowed: ['synthetic', 'sanitized']
        });
        stringValue(fixture.sanitizationReviewId, '$.dataContext.fixture.sanitizationReviewId', findings);
      }
    }
  }

  const claimKeys = [
    'ledgerId',
    'ledgerStatus',
    'claimType',
    'outcome',
    'implementationRefs',
    'testIds',
    'evidenceCodes',
    'proofIds',
    'blockerIds',
    'deviationDecisionRefs'
  ];
  uniqueArray(
    manifest.claims,
    '$.claims',
    findings,
    (claim, path, claimFindings) => {
      if (!exactObject(claim, claimKeys, path, claimFindings)) return;
      stringValue(claim.ledgerId, `${path}.ledgerId`, claimFindings, { pattern: ledgerIdPattern });
      stringValue(claim.ledgerStatus, `${path}.ledgerStatus`, claimFindings, {
        allowed: ['IMP', 'VI', 'VA', 'PASS', 'DEF-A']
      });
      stringValue(claim.claimType, `${path}.claimType`, claimFindings, {
        allowed: ['implementation', 'platform-verification', 'release-exclusion']
      });
      stringValue(claim.outcome, `${path}.outcome`, claimFindings, {
        allowed: ['IMPLEMENTED', 'PASS', 'EXCLUDED']
      });
      uniqueArray(
        claim.implementationRefs,
        `${path}.implementationRefs`,
        claimFindings,
        (reference, referencePath, referenceFindings) => {
          if (!exactObject(reference, ['path', 'gitBlob', 'sha256'], referencePath, referenceFindings)) return;
          safePathValue(reference.path, `${referencePath}.path`, referenceFindings);
          shaValue(reference.gitBlob, `${referencePath}.gitBlob`, referenceFindings, 'sha1');
          shaValue(reference.sha256, `${referencePath}.sha256`, referenceFindings, 'sha256');
        },
        { minimum: 1 }
      );
      const requiresExecutedProof = ['VI', 'VA', 'PASS'].includes(claim.ledgerStatus);
      validateIdList(
        claim.testIds,
        `${path}.testIds`,
        claimFindings,
        testIdPattern,
        requiresExecutedProof ? 1 : 0
      );
      validateEvidenceCodeList(
        claim.evidenceCodes,
        `${path}.evidenceCodes`,
        claimFindings,
        requiresExecutedProof ? 1 : 0
      );
      stringList(claim.proofIds, `${path}.proofIds`, claimFindings, { minimum: 1 });
      stringList(claim.blockerIds, `${path}.blockerIds`, claimFindings);
      stringList(claim.deviationDecisionRefs, `${path}.deviationDecisionRefs`, claimFindings, {
        minimum: claim.ledgerStatus === 'DEF-A' ? 1 : 0
      });
      for (const testId of Array.isArray(claim.testIds) ? claim.testIds : []) {
        if (!testId.startsWith(`${claim.ledgerId}-`)) {
          finding(
            claimFindings,
            'evidence.test_id_row_mismatch',
            `${path}.testIds`,
            'Claim test ID must be namespaced to its ledger row',
            testId
          );
        }
      }
      const statusContract = {
        IMP: ['implementation', 'IMPLEMENTED'],
        VI: ['platform-verification', 'PASS'],
        VA: ['platform-verification', 'PASS'],
        PASS: ['platform-verification', 'PASS'],
        'DEF-A': ['release-exclusion', 'EXCLUDED']
      }[claim.ledgerStatus];
      if (statusContract) {
        exactValue(claim.claimType, statusContract[0], `${path}.claimType`, claimFindings);
        exactValue(claim.outcome, statusContract[1], `${path}.outcome`, claimFindings);
      }
      if (['VI', 'VA', 'PASS', 'DEF-A'].includes(claim.ledgerStatus) && claim.blockerIds.length > 0) {
        finding(
          claimFindings,
          'evidence.verified_claim_has_blocker',
          `${path}.blockerIds`,
          'Verified and excluded claims cannot retain blockers',
          claim.blockerIds
        );
      }
      if (claim.ledgerStatus === 'VI' && manifest.scope !== 'ios') {
        finding(claimFindings, 'evidence.status_scope_mismatch', path, 'VI requires iOS-scoped evidence');
      }
      if (claim.ledgerStatus === 'VA' && manifest.scope !== 'android') {
        finding(claimFindings, 'evidence.status_scope_mismatch', path, 'VA requires Android-scoped evidence');
      }
      if (claim.ledgerStatus === 'PASS' && !['ios', 'android'].includes(manifest.scope)) {
        finding(
          claimFindings,
          'evidence.status_scope_mismatch',
          path,
          'PASS requires separate iOS- and Android-scoped evidence'
        );
      }
      if (claim.ledgerStatus === 'DEF-A' && !['ios', 'android'].includes(manifest.scope)) {
        finding(
          claimFindings,
          'evidence.status_scope_mismatch',
          path,
          'DEF-A requires separate iOS- and Android-scoped release-exclusion evidence'
        );
      }
    },
    { minimum: 1 }
  );

  const executionKeys = [
    'id',
    'evidenceCodes',
    'argv',
    'cwd',
    'startedAt',
    'completedAt',
    'exitCode',
    'outcome',
    'attempt',
    'retryOf',
    'testIds',
    'resultArtifactId',
    'buildSha256'
  ];
  uniqueArray(
    manifest.executions,
    '$.executions',
    findings,
    (execution, path, executionFindings) => {
      if (!exactObject(execution, executionKeys, path, executionFindings)) return;
      stringValue(execution.id, `${path}.id`, executionFindings, { pattern: slugPattern });
      validateEvidenceCodeList(execution.evidenceCodes, `${path}.evidenceCodes`, executionFindings, 1);
      stringList(execution.argv, `${path}.argv`, executionFindings, { minimum: 1 });
      safePathValue(execution.cwd, `${path}.cwd`, executionFindings);
      timestampValue(execution.startedAt, `${path}.startedAt`, executionFindings);
      timestampValue(execution.completedAt, `${path}.completedAt`, executionFindings);
      if (Date.parse(execution.completedAt) < Date.parse(execution.startedAt)) {
        finding(executionFindings, 'evidence.time_order', `${path}.completedAt`, 'Execution completion cannot precede start');
      }
      if (
        index?.producer &&
        (Date.parse(execution.startedAt) < Date.parse(index.producer.startedAt) ||
          Date.parse(execution.completedAt) > Date.parse(index.producer.completedAt))
      ) {
        finding(
          executionFindings,
          'evidence.execution_outside_producer_run',
          path,
          'Execution timestamps must fall inside the attested producer interval'
        );
      }
      integerValue(execution.exitCode, `${path}.exitCode`, executionFindings, { minimum: 0, maximum: 255 });
      stringValue(execution.outcome, `${path}.outcome`, executionFindings, {
        allowed: ['PASS', 'FAIL', 'BLOCKED', 'INCONCLUSIVE']
      });
      integerValue(execution.attempt, `${path}.attempt`, executionFindings, { minimum: 1, maximum: 2 });
      stringValue(execution.retryOf, `${path}.retryOf`, executionFindings, { nullable: true });
      validateIdList(execution.testIds, `${path}.testIds`, executionFindings, testIdPattern);
      stringValue(execution.resultArtifactId, `${path}.resultArtifactId`, executionFindings);
      if (execution.buildSha256 !== null) {
        shaValue(execution.buildSha256, `${path}.buildSha256`, executionFindings, 'sha256');
      }
      if ((execution.outcome === 'PASS') !== (execution.exitCode === 0)) {
        finding(
          executionFindings,
          'evidence.exit_outcome_mismatch',
          path,
          'PASS requires exit code zero and non-PASS requires a nonzero exit code'
        );
      }
      if (execution.attempt === 1 && execution.retryOf !== null) {
        finding(executionFindings, 'evidence.invalid_retry', `${path}.retryOf`, 'First attempt cannot be a retry');
      }
      if (execution.attempt === 2 && execution.retryOf === null) {
        finding(executionFindings, 'evidence.invalid_retry', `${path}.retryOf`, 'Second attempt must identify the original execution');
      }
    },
    { minimum: 1 }
  );
  uniqueObjectIds(manifest.executions, '$.executions', findings);

  const artifactKeys = [
    'id',
    'path',
    'kind',
    'mediaType',
    'bytes',
    'sha256',
    'producedBy',
    'ledgerIds',
    'testIds',
    'redaction'
  ];
  uniqueArray(
    manifest.artifacts,
    '$.artifacts',
    findings,
    (artifact, path, artifactFindings) => {
      if (!exactObject(artifact, artifactKeys, path, artifactFindings)) return;
      stringValue(artifact.id, `${path}.id`, artifactFindings, { pattern: slugPattern });
      safePathValue(artifact.path, `${path}.path`, artifactFindings);
      if (
        ['ios', 'android'].includes(manifest.scope) &&
        typeof artifact.path === 'string' &&
        !artifact.path.startsWith(`${manifest.scope}/`)
      ) {
        finding(
          artifactFindings,
          'evidence.artifact_scope_path_mismatch',
          `${path}.path`,
          'Platform artifact paths must begin with the manifest scope directory',
          artifact.path
        );
      }
      stringValue(artifact.kind, `${path}.kind`, artifactFindings, { pattern: slugPattern });
      stringValue(artifact.mediaType, `${path}.mediaType`, artifactFindings);
      const artifactTypeRule = {
        'accessibility-report': {
          mediaTypes: ['application/json'],
          suffixes: ['.json']
        },
        'app-build': {
          mediaTypes: ['application/octet-stream'],
          suffixes: ['.aab', '.apk', '.bin', '.ipa']
        },
        fixture: { mediaTypes: ['application/json'], suffixes: ['.json'] },
        'redaction-report': { mediaTypes: ['application/json'], suffixes: ['.json'] },
        'release-exclusion': { mediaTypes: ['application/json'], suffixes: ['.json'] },
        sarif: { mediaTypes: ['application/sarif+json'], suffixes: ['.sarif', '.sarif.json'] },
        'sanitization-report': { mediaTypes: ['application/json'], suffixes: ['.json'] },
        screenshot: { mediaTypes: ['image/jpeg', 'image/png'], suffixes: ['.jpeg', '.jpg', '.png'] },
        'security-report': { mediaTypes: ['application/json'], suffixes: ['.json'] },
        'test-result': { mediaTypes: ['application/json'], suffixes: ['.json'] },
        'visual-diff': { mediaTypes: ['image/png'], suffixes: ['.png'] }
      }[artifact.kind];
      if (artifactTypeRule && !artifactTypeRule.mediaTypes.includes(artifact.mediaType)) {
        finding(
          artifactFindings,
          'evidence.artifact_media_type_mismatch',
          `${path}.mediaType`,
          `${artifact.kind} artifacts must use a governed media type`,
          artifact.mediaType
        );
      }
      if (
        artifactTypeRule &&
        typeof artifact.path === 'string' &&
        !artifactTypeRule.suffixes.some((suffix) => artifact.path.endsWith(suffix))
      ) {
        finding(
          artifactFindings,
          'evidence.artifact_extension_mismatch',
          `${path}.path`,
          `${artifact.kind} artifact extension must match its governed type`,
          artifact.path
        );
      }
      integerValue(artifact.bytes, `${path}.bytes`, artifactFindings, { minimum: 1 });
      shaValue(artifact.sha256, `${path}.sha256`, artifactFindings, 'sha256');
      stringValue(artifact.producedBy, `${path}.producedBy`, artifactFindings, { pattern: slugPattern });
      validateIdList(artifact.ledgerIds, `${path}.ledgerIds`, artifactFindings, ledgerIdPattern);
      validateIdList(artifact.testIds, `${path}.testIds`, artifactFindings, testIdPattern);
      const redactionPath = `${path}.redaction`;
      if (
        exactObject(
          artifact.redaction,
          [
            'policySha256',
            'scanner',
            'scannerVersion',
            'outcome',
            'reportArtifactId',
            'secretFindings',
            'piiFindings',
            'productionDataFindings'
          ],
          redactionPath,
          artifactFindings
        )
      ) {
        shaValue(artifact.redaction.policySha256, `${redactionPath}.policySha256`, artifactFindings, 'sha256');
        stringValue(artifact.redaction.scanner, `${redactionPath}.scanner`, artifactFindings);
        stringValue(artifact.redaction.scannerVersion, `${redactionPath}.scannerVersion`, artifactFindings);
        exactValue(artifact.redaction.outcome, 'PASS', `${redactionPath}.outcome`, artifactFindings);
        stringValue(artifact.redaction.reportArtifactId, `${redactionPath}.reportArtifactId`, artifactFindings);
        for (const property of ['secretFindings', 'piiFindings', 'productionDataFindings']) {
          exactValue(artifact.redaction[property], 0, `${redactionPath}.${property}`, artifactFindings);
        }
      }
    },
    { minimum: 1 }
  );
  uniqueObjectIds(manifest.artifacts, '$.artifacts', findings);
  if (Array.isArray(manifest.artifacts)) {
    const paths = manifest.artifacts.map((artifact) => artifact?.path).filter(Boolean);
    if (new Set(paths).size !== paths.length) {
      finding(findings, 'evidence.duplicate_path', '$.artifacts', 'Artifact paths must be unique');
    }
  }

  uniqueArray(
    manifest.findings,
    '$.findings',
    findings,
    (entry, path, entryFindings) => {
      if (!exactObject(entry, ['id', 'severity', 'status', 'ledgerIds', 'owner', 'expiresAt'], path, entryFindings)) return;
      stringValue(entry.id, `${path}.id`, entryFindings, { pattern: slugPattern });
      stringValue(entry.severity, `${path}.severity`, entryFindings, { allowed: ['P0', 'P1', 'P2', 'P3'] });
      stringValue(entry.status, `${path}.status`, entryFindings, { allowed: ['OPEN', 'CLOSED'] });
      validateIdList(entry.ledgerIds, `${path}.ledgerIds`, entryFindings, ledgerIdPattern);
      stringValue(entry.owner, `${path}.owner`, entryFindings);
      stringValue(entry.expiresAt, `${path}.expiresAt`, entryFindings, { nullable: true });
      if (entry.status === 'OPEN' && ['P0', 'P1', 'P2'].includes(entry.severity)) {
        finding(
          entryFindings,
          'evidence.open_release_finding',
          path,
          'Open P0/P1/P2 finding blocks evidence readiness for its affected row'
        );
      }
    }
  );
  uniqueObjectIds(manifest.findings, '$.findings', findings);

  uniqueArray(
    manifest.reviews,
    '$.reviews',
    findings,
    (review, path, reviewFindings) => {
      const keys = [
        'id',
        'kind',
        'outcome',
        'provenance',
        'reviewer',
        'reviewedArtifactIds',
        'ledgerIds',
        'completedAt'
      ];
      if (!exactObject(review, keys, path, reviewFindings)) return;
      stringValue(review.id, `${path}.id`, reviewFindings, { pattern: slugPattern });
      stringValue(review.kind, `${path}.kind`, reviewFindings, {
        allowed: ['coordinator', 'platform', 'visual', 'accessibility', 'security', 'release']
      });
      exactValue(review.outcome, 'APPROVED', `${path}.outcome`, reviewFindings);
      stringValue(review.provenance, `${path}.provenance`, reviewFindings, {
        allowed: ['protected-workflow', 'signed-review']
      });
      stringValue(review.reviewer, `${path}.reviewer`, reviewFindings);
      stringList(review.reviewedArtifactIds, `${path}.reviewedArtifactIds`, reviewFindings, {
        minimum: 1
      });
      validateIdList(review.ledgerIds, `${path}.ledgerIds`, reviewFindings, ledgerIdPattern, 1);
      timestampValue(review.completedAt, `${path}.completedAt`, reviewFindings);
      if (
        index?.producer &&
        Date.parse(review.completedAt) > Date.parse(index.producer.completedAt)
      ) {
        finding(
          reviewFindings,
          'evidence.review_outside_producer_run',
          `${path}.completedAt`,
          'Review completion must fall inside the attested producer interval'
        );
      }
    }
  );
  uniqueObjectIds(manifest.reviews, '$.reviews', findings);

  const summaryKeys = [
    'outcome',
    'passed',
    'failed',
    'blocked',
    'inconclusive',
    'skipped',
    'retryCount',
    'openP0',
    'openP1'
  ];
  if (exactObject(manifest.summary, summaryKeys, '$.summary', findings)) {
    exactValue(manifest.summary.outcome, 'PASS', '$.summary.outcome', findings);
    integerValue(manifest.summary.passed, '$.summary.passed', findings, { minimum: 1 });
    for (const property of ['failed', 'blocked', 'inconclusive', 'skipped', 'openP0', 'openP1']) {
      exactValue(manifest.summary[property], 0, `$.summary.${property}`, findings);
    }
    integerValue(manifest.summary.retryCount, '$.summary.retryCount', findings, { minimum: 0 });
  }

  const executions = Array.isArray(manifest.executions) ? manifest.executions : [];
  const artifacts = Array.isArray(manifest.artifacts) ? manifest.artifacts : [];
  const reviews = Array.isArray(manifest.reviews) ? manifest.reviews : [];
  const executionById = new Map(executions.map((execution) => [execution?.id, execution]));
  const artifactById = new Map(artifacts.map((artifact) => [artifact?.id, artifact]));
  const reviewById = new Map(reviews.map((review) => [review?.id, review]));
  const proofIds = new Set([...executionById.keys(), ...artifactById.keys(), ...reviewById.keys()]);
  const claimLedgerIds = new Map();
  for (let claimIndex = 0; claimIndex < (manifest.claims?.length ?? 0); claimIndex += 1) {
    const ledgerId = manifest.claims[claimIndex]?.ledgerId;
    if (typeof ledgerId !== 'string') continue;
    if (claimLedgerIds.has(ledgerId)) {
      finding(
        findings,
        'evidence.duplicate_ledger_claim',
        `$.claims[${claimIndex}].ledgerId`,
        'A detailed manifest may contain at most one claim for a ledger row',
        ledgerId
      );
    } else {
      claimLedgerIds.set(ledgerId, claimIndex);
    }
  }
  if (
    manifest.scope !== 'common' &&
    !artifacts.some(
      (artifact) =>
        artifact?.kind === 'app-build' &&
        artifact?.sha256 === manifest.target?.appBuild?.artifactSha256
    )
  ) {
    finding(
      findings,
      'evidence.missing_bound_app_build',
      '$.target.appBuild.artifactSha256',
      'Platform app-build digest must identify a retained app-build artifact'
    );
  }
  if (
    manifest.dataContext?.fixture &&
    !artifacts.some(
      (artifact) =>
        artifact?.kind === 'fixture' &&
        artifact?.sha256 === manifest.dataContext.fixture.sha256
    )
  ) {
    finding(
      findings,
      'evidence.missing_bound_fixture',
      '$.dataContext.fixture.sha256',
      'Fixture digest must identify a retained fixture artifact'
    );
  }

  for (let indexValue = 0; indexValue < artifacts.length; indexValue += 1) {
    const artifact = artifacts[indexValue];
    if (!executionById.has(artifact?.producedBy)) {
      finding(
        findings,
        'evidence.unknown_execution',
        `$.artifacts[${indexValue}].producedBy`,
        'Artifact producer must identify an execution in this manifest',
        artifact?.producedBy
      );
    }
    if (!artifactById.has(artifact?.redaction?.reportArtifactId)) {
      finding(
        findings,
        'evidence.missing_redaction_report',
        `$.artifacts[${indexValue}].redaction.reportArtifactId`,
        'Redaction report must identify an artifact in this manifest',
        artifact?.redaction?.reportArtifactId
      );
    } else {
      const report = artifactById.get(artifact.redaction.reportArtifactId);
      if (report?.kind !== 'redaction-report') {
        finding(
          findings,
          'evidence.invalid_redaction_report_kind',
          `$.artifacts[${indexValue}].redaction.reportArtifactId`,
          'Redaction evidence must identify an artifact whose kind is redaction-report',
          report?.kind
        );
      }
    }
    if (artifact?.redaction?.policySha256 !== manifest.subject?.policySha256) {
      finding(
        findings,
        'evidence.redaction_policy_mismatch',
        `$.artifacts[${indexValue}].redaction.policySha256`,
        'Artifact redaction must use the exact policy bound to this manifest',
        {
          expected: manifest.subject?.policySha256,
          actual: artifact?.redaction?.policySha256
        }
      );
    }
    for (const ledgerId of artifact?.ledgerIds ?? []) {
      if (!claimLedgerIds.has(ledgerId)) {
        finding(
          findings,
          'evidence.artifact_without_claim',
          `$.artifacts[${indexValue}].ledgerIds`,
          'Artifact ledger IDs must identify claims in the same manifest',
          ledgerId
        );
      }
    }
  }

  for (let indexValue = 0; indexValue < executions.length; indexValue += 1) {
    const execution = executions[indexValue];
    if (!artifactById.has(execution?.resultArtifactId)) {
      finding(
        findings,
        'evidence.missing_result_artifact',
        `$.executions[${indexValue}].resultArtifactId`,
        'Execution result must identify an artifact in this manifest',
        execution?.resultArtifactId
      );
    } else {
      const resultArtifact = artifactById.get(execution.resultArtifactId);
      if (resultArtifact?.kind !== 'test-result') {
        finding(
          findings,
          'evidence.invalid_result_artifact_kind',
          `$.executions[${indexValue}].resultArtifactId`,
          'Execution result must identify a typed test-result artifact',
          resultArtifact?.kind
        );
      }
      if (resultArtifact?.producedBy !== execution.id) {
        finding(
          findings,
          'evidence.result_producer_mismatch',
          `$.executions[${indexValue}].resultArtifactId`,
          'Execution result artifact must name that execution as its producer',
          resultArtifact?.producedBy
        );
      }
      if (!setsEqual(resultArtifact?.testIds ?? [], execution?.testIds ?? [])) {
        finding(
          findings,
          'evidence.result_test_ids_mismatch',
          `$.executions[${indexValue}].resultArtifactId`,
          'Execution result artifact test IDs must exactly match the execution',
          {
            expected: execution?.testIds ?? [],
            actual: resultArtifact?.testIds ?? []
          }
        );
      }
    }
    if (
      manifest.scope !== 'common' &&
      execution?.buildSha256 !== manifest.target?.appBuild?.artifactSha256
    ) {
      finding(
        findings,
        'evidence.execution_build_mismatch',
        `$.executions[${indexValue}].buildSha256`,
        'Platform executions must bind the exact app build recorded by the manifest',
        {
          expected: manifest.target?.appBuild?.artifactSha256,
          actual: execution?.buildSha256
        }
      );
    }
    if (execution?.retryOf !== null && !executionById.has(execution.retryOf)) {
      finding(
        findings,
        'evidence.missing_retry_origin',
        `$.executions[${indexValue}].retryOf`,
        'Retry must identify its retained original execution',
        execution.retryOf
      );
    }
  }

  for (let reviewIndex = 0; reviewIndex < reviews.length; reviewIndex += 1) {
    const review = reviews[reviewIndex];
    if (review?.provenance === 'signed-review') {
      finding(
        findings,
        'evidence.signed_review_adapter_unimplemented',
        `$.reviews[${reviewIndex}].provenance`,
        'Signed-review provenance remains blocked until a fixed signature verifier is pinned'
      );
    }
    for (const artifactId of review?.reviewedArtifactIds ?? []) {
      const reviewedArtifact = artifactById.get(artifactId);
      if (!reviewedArtifact) {
        finding(
          findings,
          'evidence.unknown_reviewed_artifact',
          `$.reviews[${reviewIndex}].reviewedArtifactIds`,
          'Review must identify a retained artifact in this manifest',
          artifactId
        );
        continue;
      }
      if (!(review.ledgerIds ?? []).some((ledgerId) => reviewedArtifact.ledgerIds?.includes(ledgerId))) {
        finding(
          findings,
          'evidence.review_artifact_row_mismatch',
          `$.reviews[${reviewIndex}].reviewedArtifactIds`,
          'Reviewed artifacts must be bound to at least one ledger row named by the review',
          artifactId
        );
      }
      const producer = executionById.get(reviewedArtifact.producedBy);
      if (
        producer &&
        Date.parse(review.completedAt) < Date.parse(producer.completedAt)
      ) {
        finding(
          findings,
          'evidence.review_precedes_artifact',
          `$.reviews[${reviewIndex}].completedAt`,
          'Review completion cannot precede the execution that produced its artifact',
          { artifactId, producedAt: producer.completedAt, reviewedAt: review.completedAt }
        );
      }
    }
    for (const ledgerId of review?.ledgerIds ?? []) {
      if (!claimLedgerIds.has(ledgerId)) {
        finding(
          findings,
          'evidence.review_without_claim',
          `$.reviews[${reviewIndex}].ledgerIds`,
          'Review ledger IDs must identify claims in the same manifest',
          ledgerId
        );
      }
    }
  }

  if (manifest.dataContext?.fixture?.source === 'sanitized') {
    const sanitizationReview = reviewById.get(
      manifest.dataContext.fixture.sanitizationReviewId
    );
    if (
      !sanitizationReview ||
      !['security', 'coordinator'].includes(sanitizationReview.kind) ||
      sanitizationReview.outcome !== 'APPROVED' ||
      ![...claimLedgerIds.keys()].every((ledgerId) =>
        sanitizationReview.ledgerIds?.includes(ledgerId)
      ) ||
      !sanitizationReview.reviewedArtifactIds?.some(
        (artifactId) => artifactById.get(artifactId)?.kind === 'sanitization-report'
      )
    ) {
      finding(
        findings,
        'evidence.missing_sanitization_review',
        '$.dataContext.fixture.sanitizationReviewId',
        'Sanitized fixtures require a retained approved security or coordinator review',
        manifest.dataContext.fixture.sanitizationReviewId
      );
    }
  }

  const allExecutedTestIds = new Map();
  for (const execution of executions) {
    for (const testId of execution?.testIds ?? []) {
      if (execution.outcome === 'PASS') {
        allExecutedTestIds.set(testId, (allExecutedTestIds.get(testId) ?? 0) + 1);
      }
    }
  }
  for (let claimIndex = 0; claimIndex < (manifest.claims?.length ?? 0); claimIndex += 1) {
    const claim = manifest.claims[claimIndex];
    const claimedResultArtifactIds = executions
      .filter(
        (execution) =>
          execution?.outcome === 'PASS' &&
          (claim?.proofIds ?? []).includes(execution.id) &&
          artifactById.get(execution.resultArtifactId)?.ledgerIds?.includes(claim?.ledgerId)
      )
      .map((execution) => execution.resultArtifactId);
    for (const proofId of claim?.proofIds ?? []) {
      if (!proofIds.has(proofId)) {
        finding(
          findings,
          'evidence.unknown_proof',
          `$.claims[${claimIndex}].proofIds`,
          'Claim proof must identify an execution, artifact, or review',
          proofId
        );
        continue;
      }
      if (executionById.has(proofId)) {
        const execution = executionById.get(proofId);
        const resultArtifact = artifactById.get(execution?.resultArtifactId);
        if (!resultArtifact?.ledgerIds?.includes(claim.ledgerId)) {
          finding(
            findings,
            'evidence.execution_proof_row_mismatch',
            `$.claims[${claimIndex}].proofIds`,
            'Execution proof result must be bound to the claimed ledger row',
            proofId
          );
        }
      } else if (artifactById.has(proofId)) {
        if (!artifactById.get(proofId)?.ledgerIds?.includes(claim.ledgerId)) {
          finding(
            findings,
            'evidence.artifact_proof_row_mismatch',
            `$.claims[${claimIndex}].proofIds`,
            'Artifact proof must be bound to the claimed ledger row',
            proofId
          );
        }
      } else if (!reviewById.get(proofId)?.ledgerIds?.includes(claim.ledgerId)) {
        finding(
          findings,
          'evidence.review_proof_row_mismatch',
          `$.claims[${claimIndex}].proofIds`,
          'Review proof must be bound to the claimed ledger row',
          proofId
        );
      }
    }
    for (const testId of claim?.testIds ?? []) {
      if (allExecutedTestIds.get(testId) !== 1) {
        finding(
          findings,
          'evidence.unexecuted_test_id',
          `$.claims[${claimIndex}].testIds`,
          'Claim test ID must pass exactly once in retained execution results',
          { testId, passCount: allExecutedTestIds.get(testId) ?? 0 }
        );
      }
      const layer = testId.split('-')[2];
      if (layer && !(claim.evidenceCodes ?? []).includes(layer)) {
        finding(
          findings,
          'evidence.test_layer_unclaimed',
          `$.claims[${claimIndex}].evidenceCodes`,
          'Claim evidence codes must include each executed test layer',
          layer
        );
      }
    }
    for (const code of claim?.evidenceCodes ?? []) {
      if (
        ['VI', 'VA', 'PASS'].includes(claim?.ledgerStatus) &&
        !(claim.testIds ?? []).some((testId) => testId.split('-')[2] === code)
      ) {
        finding(
          findings,
          'evidence.evidence_code_without_test_id',
          `$.claims[${claimIndex}].testIds`,
          'Every verified evidence code requires at least one row-namespaced test ID in that layer',
          code
        );
      }
      const matchingExecutions = executions.filter(
        (execution) =>
          execution?.outcome === 'PASS' &&
          execution?.evidenceCodes?.includes(code) &&
          (claim.proofIds ?? []).includes(execution.id)
      );
      if (matchingExecutions.length === 0) {
        finding(
          findings,
          'evidence.unproven_evidence_code',
          `$.claims[${claimIndex}].evidenceCodes`,
          'Every claimed evidence code requires a retained passing execution in the claim proof set',
          code
        );
      }
      const codeTestIds = (claim.testIds ?? []).filter(
        (testId) => testId.split('-')[2] === code
      );
      const provenCodeTestIds = new Set(
        matchingExecutions.flatMap((execution) => execution.testIds ?? [])
      );
      const unboundCodeTests = codeTestIds.filter(
        (testId) => !provenCodeTestIds.has(testId)
      );
      if (unboundCodeTests.length > 0) {
        finding(
          findings,
          'evidence.test_not_bound_to_proof_execution',
          `$.claims[${claimIndex}].proofIds`,
          'Every layered claim test must execute inside a proof execution for that evidence code',
          { code, testIds: unboundCodeTests }
        );
      }
      const requiredReviewKind = { V: 'visual', A: 'accessibility', S: 'security' }[code];
      const requiredReviewArtifactKinds = {
        V: ['screenshot', 'visual-diff'],
        A: ['accessibility-report'],
        S: ['security-report', 'sarif']
      }[code] ?? [];
      const matchingReview = reviews.some(
        (review) =>
          review?.outcome === 'APPROVED' &&
          review?.kind === requiredReviewKind &&
          review?.ledgerIds?.includes(claim.ledgerId) &&
          review?.reviewedArtifactIds?.some((artifactId) =>
            requiredReviewArtifactKinds.includes(artifactById.get(artifactId)?.kind)
          ) &&
          (claim.proofIds ?? []).includes(review.id)
      );
      if (requiredReviewKind && !matchingReview) {
        finding(
          findings,
          'evidence.missing_required_review',
          `$.claims[${claimIndex}].proofIds`,
          `${code} evidence requires an approved ${requiredReviewKind} review bound to the row`,
          code
        );
      }
      if (
        code === 'K' &&
        ['VI', 'VA', 'PASS'].includes(claim.ledgerStatus) &&
        (manifest.dataContext?.environment === 'deterministic-mock' ||
          manifest.dataContext?.contractRevision === null)
      ) {
        finding(
          findings,
          'evidence.mock_contract_not_deployed_proof',
          `$.claims[${claimIndex}].evidenceCodes`,
          'Verified K evidence requires authorized staging or production-readonly provenance and a contract revision'
        );
      }
      if (
        code === 'D' &&
        !['physical', 'device-lab'].includes(manifest.target?.executionKind)
      ) {
        finding(
          findings,
          'evidence.device_proof_not_physical',
          '$.target.executionKind',
          'D evidence requires physical or device-lab execution'
        );
      }
      if (
        code === 'P' &&
        (manifest.target?.appBuild?.configuration !== 'release' ||
          manifest.target?.appBuild?.developmentClient !== false ||
          manifest.target?.appBuild?.expoGo !== false)
      ) {
        finding(
          findings,
          'evidence.performance_not_release_build',
          '$.target.appBuild.configuration',
          'P evidence requires a non-development, non-Expo-Go release build'
        );
      }
    }
    if (claim?.ledgerStatus === 'DEF-A') {
      const exclusionArtifactIds = artifacts
        .filter(
          (artifact) =>
            artifact?.kind === 'release-exclusion' &&
            artifact?.ledgerIds?.includes(claim.ledgerId) &&
            (claim.proofIds ?? []).includes(artifact.id)
        )
        .map((artifact) => artifact.id);
      const releaseReview = reviews.some(
        (review) =>
          review?.outcome === 'APPROVED' &&
          ['release', 'coordinator'].includes(review?.kind) &&
          review?.ledgerIds?.includes(claim.ledgerId) &&
          exclusionArtifactIds.length > 0 &&
          exclusionArtifactIds.every((artifactId) =>
            review?.reviewedArtifactIds?.includes(artifactId)
          ) &&
          (claim.proofIds ?? []).includes(review.id)
      );
      if (!releaseReview) {
        finding(
          findings,
          'evidence.missing_deferral_review',
          `$.claims[${claimIndex}].proofIds`,
          'DEF-A requires an approved release or coordinator review of retained release-exclusion evidence bound to the row'
        );
      }
    }
    if (['VI', 'VA', 'PASS'].includes(claim?.ledgerStatus)) {
      const requiredKinds = claim.ledgerStatus === 'PASS'
        ? ['coordinator']
        : ['platform', 'coordinator'];
      const statusReview = reviews.some(
        (review) =>
          review?.outcome === 'APPROVED' &&
          requiredKinds.includes(review?.kind) &&
          review?.ledgerIds?.includes(claim.ledgerId) &&
          claimedResultArtifactIds.length > 0 &&
          claimedResultArtifactIds.every((artifactId) =>
            review?.reviewedArtifactIds?.includes(artifactId)
          ) &&
          (claim.proofIds ?? []).includes(review.id)
      );
      if (!statusReview) {
        finding(
          findings,
          'evidence.missing_status_review',
          `$.claims[${claimIndex}].proofIds`,
          `${claim.ledgerStatus} requires an approved ${requiredKinds.join(' or ')} review of every retained proof result bound to the row`
        );
      }
    }
  }

  const actualRetries = executions.filter((execution) => execution?.attempt === 2).length;
  if (manifest.summary?.retryCount !== actualRetries) {
    finding(
      findings,
      'evidence.retry_count_mismatch',
      '$.summary.retryCount',
      'Summary retry count must match retained retry executions',
      { expected: actualRetries, actual: manifest.summary?.retryCount }
    );
  }
  const passingExecutions = executions.filter((execution) => execution?.outcome === 'PASS').length;
  if (manifest.summary?.passed !== passingExecutions) {
    finding(
      findings,
      'evidence.pass_count_mismatch',
      '$.summary.passed',
      'Summary pass count must match retained passing executions',
      { expected: passingExecutions, actual: manifest.summary?.passed }
    );
  }
  for (const [summaryField, outcome] of [
    ['failed', 'FAIL'],
    ['blocked', 'BLOCKED'],
    ['inconclusive', 'INCONCLUSIVE']
  ]) {
    const expected = executions.filter((execution) => execution?.outcome === outcome).length;
    if (manifest.summary?.[summaryField] !== expected) {
      finding(
        findings,
        'evidence.execution_count_mismatch',
        `$.summary.${summaryField}`,
        `Summary ${summaryField} count must match retained execution outcomes`,
        { expected, actual: manifest.summary?.[summaryField] }
      );
    }
  }
  for (const [summaryField, severity] of [
    ['openP0', 'P0'],
    ['openP1', 'P1']
  ]) {
    const expected = (manifest.findings ?? []).filter(
      (entry) => entry?.status === 'OPEN' && entry?.severity === severity
    ).length;
    if (manifest.summary?.[summaryField] !== expected) {
      finding(
        findings,
        'evidence.finding_count_mismatch',
        `$.summary.${summaryField}`,
        `Summary ${summaryField} count must match retained findings`,
        { expected, actual: manifest.summary?.[summaryField] }
      );
    }
  }
  return findings;
}

function sortedStringSet(values) {
  return [...new Set(values)].sort((left, right) => left.localeCompare(right, 'en'));
}

function setsEqual(left, right) {
  const normalizedLeft = sortedStringSet(left);
  const normalizedRight = sortedStringSet(right);
  return JSON.stringify(normalizedLeft) === JSON.stringify(normalizedRight);
}

function buildLedgerRowMap(ledger, findings) {
  const rows = new Map();
  for (const section of Array.isArray(ledger?.sections) ? ledger.sections : []) {
    const columns = Array.isArray(section?.columns) ? section.columns : [];
    const statusIndex = columns.indexOf('Status');
    const evidenceIndex = columns.indexOf('Minimum evidence');
    if (statusIndex === -1 && evidenceIndex === -1) continue;
    if (statusIndex === -1 || evidenceIndex === -1) {
      finding(
        findings,
        'evidence.ledger_columns_missing',
        `ledger.sections.${section?.key ?? 'unknown'}`,
        'Every evidence-bearing ledger section must contain Status and Minimum evidence columns'
      );
      continue;
    }
    for (const row of Array.isArray(section?.rows) ? section.rows : []) {
      if (typeof row?.id !== 'string') continue;
      if (rows.has(row.id)) {
        finding(
          findings,
          'evidence.duplicate_ledger_row',
          `ledger.${row.id}`,
          'Parity ledger IDs must be globally unique',
          row.id
        );
        continue;
      }
      const evidence = typeof row.values?.[evidenceIndex] === 'string'
        ? row.values[evidenceIndex].split(',').map((value) => value.trim()).filter(Boolean)
        : [];
      if (evidence.length === 0 || evidence.some((code) => !evidenceCodes.has(code))) {
        finding(
          findings,
          'evidence.invalid_ledger_evidence_codes',
          `ledger.${row.id}.minimumEvidence`,
          'Ledger minimum evidence must contain only governed evidence codes',
          row.values?.[evidenceIndex]
        );
      }
      rows.set(row.id, {
        id: row.id,
        status: row.values?.[statusIndex],
        requiredEvidenceCodes: evidence,
        closureEvidence: row.closureEvidence
      });
    }
  }
  return rows;
}

function validateSourceLockResultBinding({
  index,
  sourceLockDefinition,
  sourceLockResult,
  canonicalSourceLockPath,
  findings
}) {
  const reportPath = 'sourceLockResult';
  const reportKeys = [
    'ok',
    'checkedAt',
    'lockVersion',
    'repositories',
    'sourceLockVerified',
    'fullVerificationStatus',
    'inputMode',
    'lockFilePath',
    'lockFileSha256'
  ];
  if (!exactObject(sourceLockResult, reportKeys, reportPath, findings)) return;
  exactValue(sourceLockResult.ok, true, `${reportPath}.ok`, findings);
  timestampValue(sourceLockResult.checkedAt, `${reportPath}.checkedAt`, findings);
  exactValue(
    sourceLockResult.checkedAt,
    index?.sourceLockVerification?.checkedAt,
    `${reportPath}.checkedAt`,
    findings
  );
  exactValue(sourceLockResult.lockVersion, 2, `${reportPath}.lockVersion`, findings);
  exactValue(sourceLockResult.sourceLockVerified, true, `${reportPath}.sourceLockVerified`, findings);
  exactValue(
    sourceLockResult.fullVerificationStatus,
    'PASS',
    `${reportPath}.fullVerificationStatus`,
    findings
  );
  exactValue(sourceLockResult.inputMode, 'canonical-file', `${reportPath}.inputMode`, findings);
  if (
    typeof sourceLockResult.lockFilePath !== 'string' ||
    !isAbsolute(sourceLockResult.lockFilePath) ||
    normalize(sourceLockResult.lockFilePath) !== sourceLockResult.lockFilePath ||
    !sourceLockResult.lockFilePath.endsWith(`${sep}source-lock.json`)
  ) {
    finding(
      findings,
      'evidence.source_lock_report_path_invalid',
      `${reportPath}.lockFilePath`,
      'Retained source-lock result must record its normalized absolute source-lock.json path',
      sourceLockResult.lockFilePath
    );
  }
  if (
    typeof canonicalSourceLockPath !== 'string' ||
    !isAbsolute(canonicalSourceLockPath) ||
    normalize(canonicalSourceLockPath) !== canonicalSourceLockPath ||
    !canonicalSourceLockPath.endsWith(`${sep}source-lock.json`)
  ) {
    finding(
      findings,
      'evidence.source_lock_canonical_path_missing',
      `${reportPath}.lockFilePath`,
      'Semantic verification requires the current canonical repository source-lock path'
    );
  }
  exactValue(
    sourceLockResult.lockFileSha256,
    index?.materials?.sourceLock?.sha256,
    `${reportPath}.lockFileSha256`,
    findings
  );

  const expectedRepositories = Array.isArray(sourceLockDefinition?.repositories)
    ? sourceLockDefinition.repositories.map((repository) => ({
        id: repository.id,
        path: repository.path,
        branch: repository.branch,
        commit: repository.commit,
        statusLines: repository.allowedStatusLines
      }))
    : [];
  if (!Array.isArray(sourceLockResult.repositories)) {
    finding(
      findings,
      'evidence.source_lock_repositories_invalid',
      `${reportPath}.repositories`,
      'Full source-lock result must contain the verified repository projections'
    );
  } else if (JSON.stringify(sourceLockResult.repositories) !== JSON.stringify(expectedRepositories)) {
    finding(
      findings,
      'evidence.source_lock_result_drift',
      `${reportPath}.repositories`,
      'Full source-lock result must exactly match the hashed source-lock definition',
      { expected: expectedRepositories, actual: sourceLockResult.repositories }
    );
  }
  const checkedAt = Date.parse(sourceLockResult.checkedAt);
  const startedAt = Date.parse(index?.producer?.startedAt);
  const completedAt = Date.parse(index?.producer?.completedAt);
  if (
    Number.isFinite(checkedAt) &&
    Number.isFinite(startedAt) &&
    Number.isFinite(completedAt) &&
    (checkedAt < startedAt || checkedAt > completedAt)
  ) {
    finding(
      findings,
      'evidence.source_lock_time_outside_run',
      `${reportPath}.checkedAt`,
      'Source-lock verification must run inside the attested producer interval',
      {
        startedAt: index.producer.startedAt,
        checkedAt: sourceLockResult.checkedAt,
        completedAt: index.producer.completedAt
      }
    );
  }
}

function parseDecisionRecord(contents, actualLedgerIds) {
  if (
    typeof contents !== 'string' ||
    contents.includes('<!--') ||
    contents.includes('-->') ||
    /<\/?(?:pre|code|script|style|details)\b/i.test(contents)
  ) {
    return { kind: 'invalid_markdown' };
  }
  let insideFence = false;
  let fenceCharacter = null;
  let fenceLength = 0;
  const visibleLines = [];
  for (const line of contents.replace(/\r\n/g, '\n').split('\n')) {
    const fence = line.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (fence && !insideFence) {
      insideFence = true;
      fenceCharacter = fence[1][0];
      fenceLength = fence[1].length;
      continue;
    }
    if (
      fence &&
      insideFence &&
      fence[1][0] === fenceCharacter &&
      fence[1].length >= fenceLength &&
      fence[2].trim() === ''
    ) {
      insideFence = false;
      fenceCharacter = null;
      fenceLength = 0;
      continue;
    }
    if (!insideFence) visibleLines.push(line);
  }
  if (insideFence) return { kind: 'invalid_markdown' };
  const visibleContents = visibleLines.join('\n');
  const statusLines = visibleContents.match(/^- Status: [^\r\n]+$/gm) ?? [];
  const acceptedLines = visibleContents.match(/^- Status: Accepted(?:\b[^\r\n]*)?$/gm) ?? [];
  if (statusLines.length !== 1 || acceptedLines.length !== 1) return { kind: 'unaccepted' };
  const affectedMatches = [...visibleContents.matchAll(/^- Affected ledger: ([^\r\n]+)$/gm)];
  if (affectedMatches.length !== 1) return { kind: 'invalid_affected_ledger' };
  const affectedLedgerIds = affectedMatches[0][1].split(',').map((value) => value.trim()).filter(Boolean);
  if (
    affectedLedgerIds.length === 0 ||
    new Set(affectedLedgerIds).size !== affectedLedgerIds.length ||
    affectedLedgerIds.some(
      (id) => !ledgerIdPattern.test(id) || !actualLedgerIds.has(id)
    )
  ) {
    return { kind: 'invalid_affected_ledger' };
  }
  const authorizationMatches = [
    ...visibleContents.matchAll(/^- Authorized deferrals: ([^\r\n]+)$/gm)
  ];
  if (authorizationMatches.length > 1) return { kind: 'invalid_authorized_deferrals' };
  let authorizedDeferralIds = [];
  if (authorizationMatches.length === 1) {
    authorizedDeferralIds = authorizationMatches[0][1]
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
    if (
      authorizedDeferralIds.length === 0 ||
      new Set(authorizedDeferralIds).size !== authorizedDeferralIds.length ||
      authorizedDeferralIds.some(
        (id) =>
          !ledgerIdPattern.test(id) ||
          !actualLedgerIds.has(id) ||
          !affectedLedgerIds.includes(id)
      )
    ) {
      return { kind: 'invalid_authorized_deferrals' };
    }
  }
  return { kind: 'accepted', affectedLedgerIds, authorizedDeferralIds };
}

export function validateEvidenceBundleSemantics({
  index,
  manifests,
  ledger,
  sourceLockDefinition,
  sourceLockResult,
  canonicalSourceLockPath,
  approvalRecords = []
} = {}) {
  const findings = [];
  const ledgerRows = buildLedgerRowMap(ledger, findings);
  const actualLedgerIds = new Set(ledgerRows.keys());
  const normalizedManifests = (Array.isArray(manifests) ? manifests : []).map((entry) => ({
    descriptor: entry?.descriptor,
    manifest: entry?.manifest ?? entry
  }));
  const claimsByLedgerId = new Map();
  const artifactPathOwners = new Map();

  for (let manifestIndex = 0; manifestIndex < normalizedManifests.length; manifestIndex += 1) {
    const { descriptor, manifest } = normalizedManifests[manifestIndex];
    for (const artifact of manifest?.artifacts ?? []) {
      if (typeof artifact?.path !== 'string') continue;
      if (artifactPathOwners.has(artifact.path)) {
        finding(
          findings,
          'evidence.duplicate_bundle_artifact_path',
          `manifests[${manifestIndex}].artifacts`,
          'Artifact paths must be unique across the entire evidence bundle',
          {
            path: artifact.path,
            firstManifest: artifactPathOwners.get(artifact.path),
            secondManifest: manifest?.id
          }
        );
      } else {
        artifactPathOwners.set(artifact.path, manifest?.id);
      }
    }
    for (let claimIndex = 0; claimIndex < (manifest?.claims?.length ?? 0); claimIndex += 1) {
      const claim = manifest.claims[claimIndex];
      const claimPath = `manifests[${manifestIndex}].claims[${claimIndex}]`;
      const ledgerRow = ledgerRows.get(claim?.ledgerId);
      if (!ledgerRow) {
        finding(
          findings,
          'evidence.unknown_ledger_row',
          `${claimPath}.ledgerId`,
          'Evidence claim must identify a row in the hashed parity ledger',
          claim?.ledgerId
        );
        continue;
      }
      if (claim.ledgerStatus !== ledgerRow.status) {
        finding(
          findings,
          'evidence.ledger_status_mismatch',
          `${claimPath}.ledgerStatus`,
          'Evidence claim status must exactly match the hashed parity ledger row',
          { expected: ledgerRow.status, actual: claim.ledgerStatus }
        );
      }
      const entry = { claim, manifest, descriptor, claimPath };
      if (!claimsByLedgerId.has(claim.ledgerId)) claimsByLedgerId.set(claim.ledgerId, []);
      claimsByLedgerId.get(claim.ledgerId).push(entry);

      if (['VI', 'VA', 'PASS'].includes(claim.ledgerStatus)) {
        const missingCodes = ledgerRow.requiredEvidenceCodes.filter(
          (code) => !(claim.evidenceCodes ?? []).includes(code)
        );
        if (missingCodes.length > 0) {
          finding(
            findings,
            'evidence.required_ledger_proof_missing',
            `${claimPath}.evidenceCodes`,
            'Verified platform claims must include every minimum evidence code from the ledger row',
            missingCodes
          );
        }
      }
    }
  }

  const advancedStatuses = new Set(['IMP', 'VI', 'VA', 'PASS', 'DEF-A']);
  for (const row of ledgerRows.values()) {
    const rowClaims = claimsByLedgerId.get(row.id) ?? [];
    if (advancedStatuses.has(row.status) && rowClaims.length === 0) {
      finding(
        findings,
        'evidence.advanced_row_missing_claim',
        `ledger.${row.id}`,
        'Every status-bearing ledger row requires evidence claims in the attested bundle',
        row.status
      );
      continue;
    }
    if (!advancedStatuses.has(row.status) && rowClaims.length > 0) {
      finding(
        findings,
        'evidence.non_advanced_row_claimed',
        `ledger.${row.id}`,
        'NS and blocked ledger rows cannot carry status-bearing evidence claims',
        row.status
      );
      continue;
    }
    if (rowClaims.length === 0) continue;

    const scopes = rowClaims.map((entry) => entry.manifest?.scope);
    const requiredScopes = {
      VI: ['ios'],
      VA: ['android'],
      PASS: ['ios', 'android'],
      'DEF-A': ['ios', 'android']
    }[row.status] ?? [];
    const missingScopes = requiredScopes.filter((scope) => !scopes.includes(scope));
    if (missingScopes.length > 0) {
      finding(
        findings,
        'evidence.platform_aggregation_incomplete',
        `ledger.${row.id}`,
        'Ledger status lacks required platform-scoped evidence manifests',
        missingScopes
      );
    }
    if (row.status === 'VI' && scopes.includes('android')) {
      finding(findings, 'evidence.platform_status_conflict', `ledger.${row.id}`, 'VI cannot include Android verification');
    }
    if (row.status === 'VA' && scopes.includes('ios')) {
      finding(findings, 'evidence.platform_status_conflict', `ledger.${row.id}`, 'VA cannot include iOS verification');
    }

    const closure = row.closureEvidence ?? {};
    const implementationPaths = rowClaims.flatMap((entry) =>
      (entry.claim.implementationRefs ?? []).map((reference) => reference.path)
    );
    if (!setsEqual(implementationPaths, closure.mobileImplementationRefs ?? [])) {
      finding(
        findings,
        'evidence.ledger_implementation_refs_drift',
        `ledger.${row.id}.closureEvidence.mobileImplementationRefs`,
        'Manifest implementation paths must exactly match the ledger closure references',
        { expected: closure.mobileImplementationRefs ?? [], actual: sortedStringSet(implementationPaths) }
      );
    }
    const testIds = rowClaims.flatMap((entry) => entry.claim.testIds ?? []);
    if (!setsEqual(testIds, closure.testIds ?? [])) {
      finding(
        findings,
        'evidence.ledger_test_ids_drift',
        `ledger.${row.id}.closureEvidence.testIds`,
        'Manifest test IDs must exactly match the ledger closure test IDs',
        { expected: closure.testIds ?? [], actual: sortedStringSet(testIds) }
      );
    }
    const decisionRefs = rowClaims.flatMap((entry) => entry.claim.deviationDecisionRefs ?? []);
    if (!setsEqual(decisionRefs, closure.deviationDecisionRefs ?? [])) {
      finding(
        findings,
        'evidence.ledger_decision_refs_drift',
        `ledger.${row.id}.closureEvidence.deviationDecisionRefs`,
        'Manifest decision references must exactly match the ledger closure decisions',
        { expected: closure.deviationDecisionRefs ?? [], actual: sortedStringSet(decisionRefs) }
      );
    }
    if (closure.sourceLockResult !== 'source-lock.json') {
      finding(
        findings,
        'evidence.ledger_source_lock_missing',
        `ledger.${row.id}.closureEvidence.sourceLockResult`,
        'Status-bearing rows must bind the canonical source-lock.json result',
        closure.sourceLockResult
      );
    }
    if (typeof closure.owner !== 'string' || closure.owner.length === 0) {
      finding(
        findings,
        'evidence.ledger_owner_missing',
        `ledger.${row.id}.closureEvidence.owner`,
        'Status-bearing rows require a named closure owner',
        closure.owner
      );
    }

    const platformPaths = { ios: [], android: [] };
    for (const entry of rowClaims) {
      if (!['ios', 'android'].includes(entry.manifest?.scope)) continue;
      if (typeof entry.descriptor?.path === 'string') {
        platformPaths[entry.manifest.scope].push(
          `artifacts/${index?.subject?.commit}/${entry.descriptor.path}`
        );
      }
    }
    for (const [scope, closureField] of [
      ['ios', 'iosEvidence'],
      ['android', 'androidEvidence']
    ]) {
      if (!setsEqual(platformPaths[scope], closure[closureField] ?? [])) {
        finding(
          findings,
          'evidence.ledger_platform_refs_drift',
          `ledger.${row.id}.closureEvidence.${closureField}`,
          'Platform manifest paths must exactly match the ledger closure evidence',
          { expected: closure[closureField] ?? [], actual: sortedStringSet(platformPaths[scope]) }
        );
      }
    }
  }

  validateSourceLockResultBinding({
    index,
    sourceLockDefinition,
    sourceLockResult,
    canonicalSourceLockPath,
    findings
  });

  const approvalByPath = new Map();
  for (let recordIndex = 0; recordIndex < approvalRecords.length; recordIndex += 1) {
    const entry = approvalRecords[recordIndex];
    const path = entry?.record?.path;
    if (typeof path !== 'string') continue;
    if (approvalByPath.has(path)) {
      finding(
        findings,
        'evidence.duplicate_decision_approval',
        `approvalRecords[${recordIndex}].path`,
        'Each decision path may have only one attested approval record',
        path
      );
      continue;
    }
    const copiedDigest = typeof entry.contents === 'string'
      ? createHash('sha256').update(entry.contents).digest('hex')
      : null;
    const repositoryDigest = typeof entry.repositoryContents === 'string'
      ? createHash('sha256').update(entry.repositoryContents).digest('hex')
      : null;
    if (
      copiedDigest !== entry.record.sha256 ||
      repositoryDigest !== entry.record.sha256 ||
      entry.contents !== entry.repositoryContents
    ) {
      finding(
        findings,
        'evidence.decision_approval_digest_mismatch',
        `approvalRecords[${recordIndex}]`,
        'Attested decision copy must byte-match the current repository ADR and its recorded digest'
      );
    }
    approvalByPath.set(path, {
      ...entry,
      parsed: parseDecisionRecord(entry.repositoryContents, actualLedgerIds)
    });
  }

  for (const [ledgerId, rowClaims] of claimsByLedgerId) {
    const row = ledgerRows.get(ledgerId);
    if (!advancedStatuses.has(row?.status)) continue;
    let explicitlyAuthorized = false;
    for (const reference of new Set(
      rowClaims.flatMap((entry) => entry.claim.deviationDecisionRefs ?? [])
    )) {
      if (!/^docs\/adr\/ADR-[0-9]{3}-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/.test(reference)) {
        finding(
          findings,
          'evidence.invalid_decision_ref',
          `ledger.${ledgerId}.deviationDecisionRefs`,
          'Decision references must be repository-local ADR markdown paths',
          reference
        );
        continue;
      }
      const approval = approvalByPath.get(reference);
      if (!approval || !['release', 'coordinator'].includes(approval.record?.kind)) {
        finding(
          findings,
          'evidence.missing_decision_approval_record',
          `ledger.${ledgerId}.deviationDecisionRefs`,
          'Every claimed deviation requires an attested release or coordinator approval record',
          reference
        );
        continue;
      }
      if (approval.parsed.kind !== 'accepted') {
        finding(
          findings,
          'evidence.invalid_decision',
          `ledger.${ledgerId}.deviationDecisionRefs`,
          'Decision must be an unambiguous Accepted ADR with valid ledger metadata',
          { reference, kind: approval.parsed.kind }
        );
        continue;
      }
      if (!approval.parsed.affectedLedgerIds.includes(ledgerId)) {
        finding(
          findings,
          'evidence.unmapped_decision',
          `ledger.${ledgerId}.deviationDecisionRefs`,
          'Accepted ADR must name the deferred row in Affected ledger',
          reference
        );
      }
      if (approval.parsed.authorizedDeferralIds.includes(ledgerId)) {
        explicitlyAuthorized = true;
      }
    }
    if (row.status === 'DEF-A' && !explicitlyAuthorized) {
      finding(
        findings,
        'evidence.unauthorized_deferral',
        `ledger.${ledgerId}.deviationDecisionRefs`,
        'DEF-A requires at least one attested Accepted ADR that explicitly authorizes this row'
      );
    }
  }
  const unresolvedArtifactAdapters = new Map([
    [
      'app-build',
      [
        'evidence.app_build_inspector_unimplemented',
        'App-build artifacts remain blocked until a pinned platform inspector verifies the retained binary and signing/build metadata'
      ]
    ],
    [
      'fixture',
      [
        'evidence.fixture_payload_validator_unimplemented',
        'Fixture artifacts remain blocked until canonical payloads are validated against the governed contract schema and provenance'
      ]
    ],
    [
      'redaction-report',
      [
        'evidence.redaction_scanner_adapter_unimplemented',
        'Redaction reports remain blocked until a pinned scanner and ruleset are independently executed and verified'
      ]
    ],
    [
      'release-exclusion',
      [
        'evidence.release_exclusion_validator_unimplemented',
        'Release-exclusion artifacts remain blocked until a typed decision/build/result payload is implemented and verified'
      ]
    ],
    [
      'sanitization-report',
      [
        'evidence.sanitization_adapter_unimplemented',
        'Sanitization reports remain blocked until a pinned scanner binds the exact fixture bytes and governed ruleset'
      ]
    ],
    [
      'test-result',
      [
        'evidence.test_runner_adapter_unimplemented',
        'Test results remain blocked until a fixed TAP or JUnit adapter parses retained raw runner output and verifies governed test IDs'
      ]
    ]
  ]);
  for (let manifestIndex = 0; manifestIndex < normalizedManifests.length; manifestIndex += 1) {
    const manifest = normalizedManifests[manifestIndex].manifest;
    for (
      let artifactIndex = 0;
      artifactIndex < (manifest?.artifacts ?? []).length;
      artifactIndex += 1
    ) {
      const artifact = manifest.artifacts[artifactIndex];
      const adapter = unresolvedArtifactAdapters.get(artifact?.kind);
      if (adapter) {
        finding(
          findings,
          adapter[0],
          `manifests[${manifestIndex}].artifacts[${artifactIndex}]`,
          adapter[1],
          artifact.kind
        );
      }
    }
    for (let reviewIndex = 0; reviewIndex < (manifest?.reviews ?? []).length; reviewIndex += 1) {
      const review = manifest.reviews[reviewIndex];
      finding(
        findings,
        'evidence.review_provenance_adapter_unimplemented',
        `manifests[${manifestIndex}].reviews[${reviewIndex}].provenance`,
        'Review labels remain blocked until a fixed adapter verifies an independently retained provider approval or signature record',
        review?.provenance
      );
    }
  }
  finding(
    findings,
    'evidence.source_provisioning_adapter_unimplemented',
    'sourceLockResult',
    'Source-lock proof remains blocked until an authorized ADR-011 provisioning record binds path mapping, read-only enforcement, verifier identity, and observed fingerprints'
  );
  return findings;
}

export function validateEvidenceArtifactPayload(artifact, payload, { manifest } = {}) {
  const findings = [];
  if (artifact?.kind === 'test-result') {
    if (artifact.mediaType !== 'application/json') {
      finding(
        findings,
        'evidence.test_result_media_type',
        '$.mediaType',
        'Test-result artifacts must use application/json',
        artifact.mediaType
      );
    }
    const keys = [
      '$schema',
      'kind',
      'version',
      'executionId',
      'outcome',
      'exitCode',
      'testIds',
      'evidenceCodes',
      'buildSha256'
    ];
    if (!exactObject(payload, keys, '$', findings)) return findings;
    exactValue(
      payload.$schema,
      'docs/schemas/evidence-test-result.v1.schema.json',
      '$.$schema',
      findings
    );
    exactValue(payload.kind, 'aware-consumer-evidence-test-result', '$.kind', findings);
    exactValue(payload.version, 1, '$.version', findings);
    const execution = (manifest?.executions ?? []).find(
      (entry) => entry?.resultArtifactId === artifact.id
    );
    if (!execution) {
      finding(
        findings,
        'evidence.test_result_without_execution',
        '$.executionId',
        'Test-result payload must correspond to the execution that names this artifact'
      );
      return findings;
    }
    for (const [property, expected] of [
      ['executionId', execution.id],
      ['outcome', execution.outcome],
      ['exitCode', execution.exitCode],
      ['buildSha256', execution.buildSha256]
    ]) {
      exactValue(payload[property], expected, `$.${property}`, findings);
    }
    if (!setsEqual(Array.isArray(payload.testIds) ? payload.testIds : [], execution.testIds ?? [])) {
      finding(
        findings,
        'evidence.test_result_ids_mismatch',
        '$.testIds',
        'Test-result payload IDs must exactly match the execution record',
        { expected: execution.testIds ?? [], actual: payload.testIds }
      );
    }
    if (!setsEqual(Array.isArray(payload.testIds) ? payload.testIds : [], artifact.testIds ?? [])) {
      finding(
        findings,
        'evidence.test_result_descriptor_ids_mismatch',
        '$.testIds',
        'Typed test-result IDs must exactly match the retained artifact descriptor',
        { expected: artifact.testIds ?? [], actual: payload.testIds }
      );
    }
    if (!setsEqual(
      Array.isArray(payload.evidenceCodes) ? payload.evidenceCodes : [],
      execution.evidenceCodes ?? []
    )) {
      finding(
        findings,
        'evidence.test_result_codes_mismatch',
        '$.evidenceCodes',
        'Test-result evidence codes must exactly match the execution record',
        { expected: execution.evidenceCodes ?? [], actual: payload.evidenceCodes }
      );
    }
    validateIdList(payload.testIds, '$.testIds', findings, testIdPattern);
    validateEvidenceCodeList(payload.evidenceCodes, '$.evidenceCodes', findings, 1);
    return findings;
  }

  if (artifact?.kind === 'redaction-report') {
    if (artifact.mediaType !== 'application/json') {
      finding(
        findings,
        'evidence.redaction_report_media_type',
        '$.mediaType',
        'Redaction-report artifacts must use application/json',
        artifact.mediaType
      );
    }
    const keys = [
      '$schema',
      'kind',
      'version',
      'policySha256',
      'scanner',
      'scannerVersion',
      'outcome',
      'artifacts',
      'secretFindings',
      'piiFindings',
      'productionDataFindings'
    ];
    if (!exactObject(payload, keys, '$', findings)) return findings;
    exactValue(
      payload.$schema,
      'docs/schemas/evidence-redaction-report.v1.schema.json',
      '$.$schema',
      findings
    );
    exactValue(payload.kind, 'aware-consumer-evidence-redaction-report', '$.kind', findings);
    exactValue(payload.version, 1, '$.version', findings);
    exactValue(payload.outcome, 'PASS', '$.outcome', findings);
    shaValue(payload.policySha256, '$.policySha256', findings, 'sha256');
    stringValue(payload.scanner, '$.scanner', findings);
    stringValue(payload.scannerVersion, '$.scannerVersion', findings);
    for (const property of ['secretFindings', 'piiFindings', 'productionDataFindings']) {
      exactValue(payload[property], 0, `$.${property}`, findings);
    }
    const coveredArtifacts = (manifest?.artifacts ?? []).filter(
      (entry) =>
        entry?.id !== artifact.id && entry?.redaction?.reportArtifactId === artifact.id
    );
    const payloadArtifacts = Array.isArray(payload.artifacts) ? payload.artifacts : [];
    uniqueArray(
      payload.artifacts,
      '$.artifacts',
      findings,
      (entry, entryPath, entryFindings) => {
        if (!exactObject(entry, ['id', 'path', 'bytes', 'sha256'], entryPath, entryFindings)) {
          return;
        }
        stringValue(entry.id, `${entryPath}.id`, entryFindings, { pattern: slugPattern });
        safePathValue(entry.path, `${entryPath}.path`, entryFindings);
        integerValue(entry.bytes, `${entryPath}.bytes`, entryFindings, { minimum: 1 });
        shaValue(entry.sha256, `${entryPath}.sha256`, entryFindings, 'sha256');
      },
      { minimum: 1 }
    );
    uniqueObjectIds(payloadArtifacts, '$.artifacts', findings);
    const payloadArtifactIds = payloadArtifacts.map((entry) => entry?.id);
    if (!setsEqual(payloadArtifactIds, coveredArtifacts.map((entry) => entry.id))) {
      finding(
        findings,
        'evidence.redaction_report_scope_mismatch',
        '$.artifacts',
        'Redaction report must enumerate every non-self artifact that cites it and no others',
        {
          expected: coveredArtifacts.map((entry) => entry.id),
          actual: payloadArtifactIds
        }
      );
    }
    const reportProducer = (manifest?.executions ?? []).find(
      (execution) => execution?.id === artifact.producedBy
    );
    for (const coveredArtifact of coveredArtifacts) {
      const coveredProducer = (manifest?.executions ?? []).find(
        (execution) => execution?.id === coveredArtifact.producedBy
      );
      if (
        reportProducer &&
        coveredProducer &&
        Date.parse(reportProducer.completedAt) < Date.parse(coveredProducer.completedAt)
      ) {
        finding(
          findings,
          'evidence.redaction_report_predates_artifact',
          '$.artifacts',
          'A redaction report cannot claim an artifact produced after the scanner execution completed',
          {
            artifactId: coveredArtifact.id,
            artifactCompletedAt: coveredProducer.completedAt,
            reportCompletedAt: reportProducer.completedAt
          }
        );
      }
      const retainedDescriptor = payloadArtifacts.find(
        (entry) => entry?.id === coveredArtifact.id
      );
      if (retainedDescriptor) {
        for (const property of ['path', 'bytes', 'sha256']) {
          if (retainedDescriptor[property] !== coveredArtifact[property]) {
            finding(
              findings,
              'evidence.redaction_report_artifact_mismatch',
              `$.artifacts.${coveredArtifact.id}.${property}`,
              'Redaction report must bind the exact path, byte count, and digest that were scanned',
              {
                expected: coveredArtifact[property],
                actual: retainedDescriptor[property]
              }
            );
          }
        }
      }
      for (const property of [
        'policySha256',
        'scanner',
        'scannerVersion',
        'outcome',
        'secretFindings',
        'piiFindings',
        'productionDataFindings'
      ]) {
        if (payload[property] !== coveredArtifact.redaction?.[property]) {
          finding(
            findings,
            'evidence.redaction_report_claim_mismatch',
            `$.${property}`,
            'Redaction report payload must exactly match each artifact redaction claim',
            { artifactId: coveredArtifact.id, actual: coveredArtifact.redaction?.[property] }
          );
        }
      }
    }
  }
  return findings;
}

export async function sha256File(filePath) {
  const handle = await open(filePath, 'r');
  try {
    const hash = createHash('sha256');
    const stream = handle.createReadStream({ autoClose: false });
    for await (const chunk of stream) hash.update(chunk);
    return hash.digest('hex');
  } finally {
    await handle.close();
  }
}

export async function sha256Bytes(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

export async function validateRegularFilePath(rootPath, relativePath, findingPath, findings) {
  if (!safePathValue(relativePath, findingPath, findings)) return null;
  let rootStatus;
  try {
    rootStatus = await lstat(rootPath);
  } catch (error) {
    finding(findings, 'evidence.missing_root', findingPath, 'Evidence root does not exist', rootPath);
    return null;
  }
  if (rootStatus.isSymbolicLink() || !rootStatus.isDirectory()) {
    finding(
      findings,
      'evidence.non_regular_root',
      findingPath,
      'Evidence root must be a real non-symlink directory',
      rootPath
    );
    return null;
  }
  const rootRealPath = await realpath(rootPath);
  let componentPath = rootPath;
  const parts = relativePath.split('/');
  for (let index = 0; index < parts.length; index += 1) {
    componentPath = resolve(componentPath, parts[index]);
    let stat;
    try {
      stat = await lstat(componentPath);
    } catch (error) {
      finding(findings, 'evidence.missing_file', findingPath, 'Evidence path does not exist', relativePath);
      return null;
    }
    const final = index === parts.length - 1;
    if (stat.isSymbolicLink() || (final ? !stat.isFile() : !stat.isDirectory())) {
      finding(
        findings,
        'evidence.non_regular_file',
        findingPath,
        'Every parent must be a real directory and the target a non-symlink regular file',
        relativePath
      );
      return null;
    }
  }
  const candidateRealPath = await realpath(componentPath);
  if (
    candidateRealPath !== rootRealPath &&
    !candidateRealPath.startsWith(`${rootRealPath}${sep}`)
  ) {
    finding(findings, 'evidence.path_outside_root', findingPath, 'Evidence path resolves outside its root', relativePath);
    return null;
  }
  return candidateRealPath;
}

export async function verifyFileDescriptor(
  rootPath,
  descriptor,
  findingPath,
  findings,
  { checkBytes = true } = {}
) {
  const filePath = await validateRegularFilePath(
    rootPath,
    descriptor?.path,
    `${findingPath}.path`,
    findings
  );
  if (!filePath) return null;
  let contents;
  let stat;
  try {
    const handle = await open(filePath, 'r');
    try {
      stat = await handle.stat();
      contents = await handle.readFile();
    } finally {
      await handle.close();
    }
  } catch (error) {
    finding(
      findings,
      'evidence.file_read_failed',
      `${findingPath}.path`,
      'Evidence file could not be read from one stable file handle',
      error instanceof Error ? error.message : String(error)
    );
    return null;
  }
  const digest = createHash('sha256').update(contents).digest('hex');
  if (checkBytes && Number.isSafeInteger(descriptor?.bytes) && stat.size !== descriptor.bytes) {
    finding(
      findings,
      'evidence.byte_count_mismatch',
      `${findingPath}.bytes`,
      'Recorded byte count does not match the file',
      { expected: descriptor.bytes, actual: stat.size }
    );
  }
  if (typeof descriptor?.sha256 === 'string' && digest !== descriptor.sha256) {
    finding(
      findings,
      'evidence.digest_mismatch',
      `${findingPath}.sha256`,
      'Recorded SHA-256 does not match the file',
      { expected: descriptor.sha256, actual: digest }
    );
  }
  return { filePath, contents, stat, digest };
}
