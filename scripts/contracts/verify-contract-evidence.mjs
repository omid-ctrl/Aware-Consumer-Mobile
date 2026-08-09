#!/usr/bin/env node

import { createHash } from 'node:crypto';
import { lstat, open, readFile, realpath } from 'node:fs/promises';
import { dirname, isAbsolute, posix, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { validateLedgerSchema } from '../verify-parity-ledger.mjs';

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(scriptDirectory, '../..');

const schemaUris = Object.freeze({
  envelope:
    'https://aware-consumer.invalid/schemas/contracts/contract-fixture-envelope.v1.schema.json',
  manifest:
    'https://aware-consumer.invalid/schemas/contracts/contract-fixture-set-manifest.v1.schema.json',
  bundle:
    'https://aware-consumer.invalid/schemas/contracts/operation-schema-bundle.v1.schema.json',
  sanitization:
    'https://aware-consumer.invalid/schemas/contracts/contract-sanitization-report.v1.schema.json'
});

const expectedCasePolicy = Object.freeze([
  ['success', 'POSITIVE'],
  ['nullable-legacy', 'POSITIVE'],
  ['malformed-request', 'NEGATIVE'],
  ['missing-auth', 'NEGATIVE'],
  ['expired-auth', 'NEGATIVE'],
  ['revoked-auth', 'NEGATIVE'],
  ['wrong-audience-auth', 'NEGATIVE'],
  ['wrong-user-idor', 'NEGATIVE'],
  ['forbidden-role-scope', 'NEGATIVE'],
  ['unknown-resource', 'NEGATIVE'],
  ['duplicate-conflict', 'NEGATIVE'],
  ['payload-boundary', 'NEGATIVE'],
  ['pagination-boundary', 'NEGATIVE'],
  ['rate-limit-retry-after', 'NEGATIVE'],
  ['timeout', 'NEGATIVE'],
  ['cancellation', 'NEGATIVE'],
  ['network-loss', 'NEGATIVE'],
  ['server-error', 'NEGATIVE'],
  ['malformed-json', 'NEGATIVE'],
  ['schema-drift', 'NEGATIVE'],
  ['no-origin', 'SECURITY'],
  ['redaction', 'SECURITY'],
  ['logout-user-switch-cancellation', 'LIFECYCLE']
].map(([caseId, caseClass]) => Object.freeze({ caseId, caseClass })));

const expectedFamilies = Object.freeze([
  {
    familyId: 'CF-AUTH-001',
    surface: 'Supabase Auth',
    blockerId: 'BL-P0-004',
    groups: [
      'email-sign-up',
      'email-sign-in',
      'oauth-pkce',
      'password-recovery',
      'refresh',
      'logout'
    ]
  },
  {
    familyId: 'CF-DATA-001',
    surface: 'Supabase PostgREST and RPC',
    blockerId: 'BL-P0-007',
    groups: ['profile', 'onboarding', 'zip-lookup', 'settings', 'visibility', 'tracking']
  },
  {
    familyId: 'CF-EDGE-001',
    surface: 'Supabase Edge Functions',
    blockerId: 'BL-P0-007',
    groups: [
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
    familyId: 'CF-STORAGE-001',
    surface: 'Supabase Storage',
    blockerId: 'BL-P0-007',
    groups: ['avatar-upload', 'avatar-read', 'avatar-delete']
  },
  {
    familyId: 'CF-REALTIME-001',
    surface: 'Supabase Realtime',
    blockerId: 'BL-P0-007',
    groups: ['personal-analysis-completion', 'contact-email-completion']
  },
  {
    familyId: 'CF-FASTAPI-001',
    surface: 'FastAPI user routes',
    blockerId: 'BL-P0-007',
    groups: [
      'personal-analysis',
      'contact-reasons',
      'contact-email',
      'impact-and-vote-helpers'
    ]
  }
]);

const forbiddenEndpointPattern =
  /(?:^|[/._-])(?:kg|franklin|signals|good-party|assign-document-images|delete-images|analysis-token|service-role|deletion-admin|image-admin|worker)(?:$|[/._-])/iu;

const defaultPaths = Object.freeze({
  registryPath: resolve(repositoryRoot, 'docs/contracts/operation-schema-registry.json'),
  registrySchemaPath: resolve(
    repositoryRoot,
    'docs/schemas/contracts/operation-schema-registry.v1.schema.json'
  ),
  envelopeSchemaPath: resolve(
    repositoryRoot,
    'docs/schemas/contracts/contract-fixture-envelope.v1.schema.json'
  ),
  manifestSchemaPath: resolve(
    repositoryRoot,
    'docs/schemas/contracts/contract-fixture-set-manifest.v1.schema.json'
  ),
  bundleSchemaPath: resolve(
    repositoryRoot,
    'docs/schemas/contracts/operation-schema-bundle.v1.schema.json'
  ),
  sanitizationSchemaPath: resolve(
    repositoryRoot,
    'docs/schemas/contracts/contract-sanitization-report.v1.schema.json'
  )
});

function findingKey(finding) {
  return `${finding.code ?? ''}\u0000${finding.path ?? ''}\u0000${finding.message ?? ''}`;
}

export class ContractEvidenceError extends Error {
  constructor(findings) {
    super('Contract evidence verification failed');
    this.name = 'ContractEvidenceError';
    this.findings = [...findings].sort((left, right) =>
      findingKey(left).localeCompare(findingKey(right), 'en')
    );
  }
}

function addFinding(findings, code, path, message, details = {}) {
  findings.push({ code, path, message, ...details });
}

function addBlocker(blockers, code, path, message, details = {}) {
  blockers.push({ code, path, message, ...details });
}

function sameValue(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function list(value) {
  return Array.isArray(value) ? value : [];
}

function normalizedSet(values) {
  return new Set(values ?? []);
}

export function canonicalJson(value) {
  if (value === null) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('Canonical JSON rejects non-finite numbers');
    return JSON.stringify(value);
  }
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (isRecord(value)) {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`)
      .join(',')}}`;
  }
  throw new TypeError(`Canonical JSON rejects ${typeof value}`);
}

export function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

export function sha256Json(value) {
  return sha256(canonicalJson(value));
}

function schemaFindings(value, schema, prefix) {
  return validateLedgerSchema(value, schema).map((finding) => ({
    ...finding,
    code: `${prefix}.${finding.code}`
  }));
}

async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, 'utf8'));
}

function pathInside(candidate, root) {
  const relative = candidate.slice(root.length);
  return candidate === root || candidate.startsWith(`${root}${sep}`) && !relative.startsWith(`${sep}..`);
}

function validatePortableReference(reference, findingPath, findings) {
  if (typeof reference !== 'string') return null;
  const windowsAbsolute = /^[A-Za-z]:[\\/]/u.test(reference) || /^\\\\/u.test(reference);
  const segments = reference.split('/');
  if (isAbsolute(reference) || windowsAbsolute) {
    addFinding(
      findings,
      'contract.path_absolute',
      findingPath,
      'Evidence paths must be repository-relative',
      { actual: reference }
    );
    return null;
  }
  if (
    reference.includes('\\') ||
    /[\u0000-\u001f\u007f]/u.test(reference) ||
    posix.normalize(reference) !== reference ||
    segments.some((segment) => segment === '' || segment === '.' || segment === '..')
  ) {
    addFinding(
      findings,
      'contract.path_not_normalized',
      findingPath,
      'Evidence paths must be normalized portable repository-relative paths',
      { actual: reference }
    );
    return null;
  }
  return segments;
}

async function loadRetainedFile({
  reference,
  findingPath,
  repositoryRootPath,
  allowedRoots,
  expectedSha256,
  findings
}) {
  const segments = validatePortableReference(reference, findingPath, findings);
  if (!segments) return null;
  if (!allowedRoots.some((root) => reference === root || reference.startsWith(`${root}/`))) {
    addFinding(
      findings,
      'contract.path_root_not_allowed',
      findingPath,
      'Evidence path is outside its allowed repository roots',
      { actual: reference, allowedRoots }
    );
    return null;
  }

  const resolvedRoot = resolve(repositoryRootPath);
  const candidate = resolve(resolvedRoot, reference);
  if (!pathInside(candidate, resolvedRoot)) {
    addFinding(
      findings,
      'contract.path_outside_repository',
      findingPath,
      'Evidence path resolves outside the repository',
      { actual: reference }
    );
    return null;
  }

  let current = resolvedRoot;
  for (let index = 0; index < segments.length; index += 1) {
    current = resolve(current, segments[index]);
    let status;
    try {
      status = await lstat(current);
    } catch (error) {
      addFinding(
        findings,
        error?.code === 'ENOENT' ? 'contract.path_missing' : 'contract.path_probe_failed',
        findingPath,
        'Evidence path could not be inspected',
        { actual: reference, error: error instanceof Error ? error.message : String(error) }
      );
      return null;
    }
    if (status.isSymbolicLink()) {
      addFinding(
        findings,
        'contract.path_symlink',
        findingPath,
        'Evidence paths and parent components must not be symbolic links',
        { actual: reference }
      );
      return null;
    }
    const last = index === segments.length - 1;
    if (!last && !status.isDirectory()) {
      addFinding(
        findings,
        'contract.path_invalid_parent',
        findingPath,
        'Every evidence parent component must be a directory',
        { actual: reference }
      );
      return null;
    }
    if (last && !status.isFile()) {
      addFinding(
        findings,
        'contract.path_not_regular',
        findingPath,
        'Evidence must be a regular file',
        { actual: reference }
      );
      return null;
    }
    if (last && status.size === 0) {
      addFinding(
        findings,
        'contract.path_empty',
        findingPath,
        'Evidence files must not be empty',
        { actual: reference }
      );
      return null;
    }
  }

  let realRoot;
  let realCandidate;
  try {
    [realRoot, realCandidate] = await Promise.all([realpath(resolvedRoot), realpath(candidate)]);
  } catch (error) {
    addFinding(
      findings,
      'contract.path_probe_failed',
      findingPath,
      'Evidence path could not be resolved',
      { actual: reference, error: error instanceof Error ? error.message : String(error) }
    );
    return null;
  }
  if (!pathInside(realCandidate, realRoot)) {
    addFinding(
      findings,
      'contract.path_outside_repository',
      findingPath,
      'Evidence resolves outside the repository',
      { actual: reference }
    );
    return null;
  }

  try {
    const handle = await open(realCandidate, 'r');
    await handle.close();
  } catch (error) {
    addFinding(
      findings,
      'contract.path_unreadable',
      findingPath,
      'Evidence must be readable',
      { actual: reference, error: error instanceof Error ? error.message : String(error) }
    );
    return null;
  }

  const bytes = await readFile(realCandidate);
  const digest = sha256(bytes);
  if (expectedSha256 && digest !== expectedSha256) {
    addFinding(
      findings,
      'contract.hash_mismatch',
      findingPath,
      'Evidence SHA-256 does not match its pinned digest',
      { expected: expectedSha256, actual: digest }
    );
  }
  return { reference, absolutePath: realCandidate, bytes, digest };
}

function parseRetainedJson(file, findingPath, findings) {
  if (!file) return null;
  try {
    return JSON.parse(file.bytes.toString('utf8'));
  } catch (error) {
    addFinding(
      findings,
      'contract.json_invalid',
      findingPath,
      'Retained evidence must contain valid JSON',
      { error: error instanceof Error ? error.message : String(error) }
    );
    return null;
  }
}

function validateRealTimestamp(value, path, findings) {
  if (typeof value !== 'string') return;
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed) || new Date(parsed).toISOString() !== value) {
    addFinding(
      findings,
      'contract.timestamp_invalid',
      path,
      'Timestamp must be a canonical real UTC ISO timestamp',
      { actual: value }
    );
  }
}

function exactKeys(value, expectedKeys, path, findings) {
  if (!isRecord(value)) return;
  const actual = Object.keys(value).sort();
  const expected = [...expectedKeys].sort();
  if (!sameValue(actual, expected)) {
    addFinding(
      findings,
      'contract.shape_definition_keys',
      path,
      'Shape definition has fields that do not apply to its kind',
      { expected, actual }
    );
  }
}

export function validateShapeDefinition(shape, path = '$', findings = []) {
  if (!isRecord(shape)) {
    addFinding(findings, 'contract.shape_definition_invalid', path, 'Shape must be an object');
    return findings;
  }
  const kind = shape.shapeKind;
  if (kind === 'NULL' || kind === 'BOOLEAN') {
    exactKeys(shape, ['shapeKind'], path, findings);
  } else if (kind === 'NUMBER' || kind === 'INTEGER') {
    exactKeys(shape, ['shapeKind', ...(['minimum', 'maximum'].filter((key) => key in shape))], path, findings);
    for (const key of ['minimum', 'maximum']) {
      if (key in shape && !Number.isFinite(shape[key])) {
        addFinding(findings, 'contract.shape_numeric_bound', `${path}.${key}`, 'Numeric bounds must be finite');
      }
    }
    if ('minimum' in shape && 'maximum' in shape && shape.minimum > shape.maximum) {
      addFinding(findings, 'contract.shape_numeric_range', path, 'Minimum must not exceed maximum');
    }
  } else if (kind === 'STRING') {
    const optional = ['minLength', 'maxLength', 'pattern', 'enumValues'].filter((key) => key in shape);
    exactKeys(shape, ['shapeKind', ...optional], path, findings);
    for (const key of ['minLength', 'maxLength']) {
      if (key in shape && (!Number.isInteger(shape[key]) || shape[key] < 0)) {
        addFinding(findings, 'contract.shape_string_bound', `${path}.${key}`, 'String bounds must be non-negative integers');
      }
    }
    if ('minLength' in shape && 'maxLength' in shape && shape.minLength > shape.maxLength) {
      addFinding(findings, 'contract.shape_string_range', path, 'minLength must not exceed maxLength');
    }
    if ('pattern' in shape) {
      try {
        new RegExp(shape.pattern, 'u');
      } catch (error) {
        addFinding(findings, 'contract.shape_pattern_invalid', `${path}.pattern`, 'String pattern must compile');
      }
    }
    if ('enumValues' in shape && new Set(shape.enumValues).size !== shape.enumValues.length) {
      addFinding(findings, 'contract.shape_enum_duplicate', `${path}.enumValues`, 'String enum values must be unique');
    }
  } else if (kind === 'OBJECT') {
    exactKeys(shape, ['shapeKind', 'properties', 'requiredProperties'], path, findings);
    if (!Array.isArray(shape.properties) || shape.properties.length === 0) {
      addFinding(
        findings,
        'contract.shape_object_permissive',
        `${path}.properties`,
        'Version 1 object shapes must declare at least one closed property'
      );
      return findings;
    }
    const names = shape.properties.map((property) => property?.name);
    if (new Set(names).size !== names.length) {
      addFinding(findings, 'contract.shape_property_duplicate', `${path}.properties`, 'Object property names must be unique');
    }
    const known = new Set(names);
    if (!Array.isArray(shape.requiredProperties)) {
      addFinding(findings, 'contract.shape_required_invalid', `${path}.requiredProperties`, 'Required properties must be an array');
    } else {
      if (new Set(shape.requiredProperties).size !== shape.requiredProperties.length) {
        addFinding(findings, 'contract.shape_required_duplicate', `${path}.requiredProperties`, 'Required property names must be unique');
      }
      for (const required of shape.requiredProperties) {
        if (!known.has(required)) {
          addFinding(findings, 'contract.shape_required_unknown', `${path}.requiredProperties`, 'Required property is not declared', { actual: required });
        }
      }
    }
    shape.properties.forEach((property, index) => {
      validateShapeDefinition(property?.shape, `${path}.properties[${index}].shape`, findings);
    });
  } else if (kind === 'ARRAY') {
    const optional = ['minItems', 'maxItems'].filter((key) => key in shape);
    exactKeys(shape, ['shapeKind', 'items', ...optional], path, findings);
    if (!isRecord(shape.items)) {
      addFinding(findings, 'contract.shape_array_permissive', `${path}.items`, 'Array item shape is required');
    } else {
      validateShapeDefinition(shape.items, `${path}.items`, findings);
    }
    for (const key of ['minItems', 'maxItems']) {
      if (key in shape && (!Number.isInteger(shape[key]) || shape[key] < 0)) {
        addFinding(findings, 'contract.shape_array_bound', `${path}.${key}`, 'Array bounds must be non-negative integers');
      }
    }
    if ('minItems' in shape && 'maxItems' in shape && shape.minItems > shape.maxItems) {
      addFinding(findings, 'contract.shape_array_range', path, 'minItems must not exceed maxItems');
    }
  } else if (kind === 'ONE_OF') {
    exactKeys(shape, ['shapeKind', 'variants'], path, findings);
    if (!Array.isArray(shape.variants) || shape.variants.length < 2) {
      addFinding(findings, 'contract.shape_union_permissive', `${path}.variants`, 'ONE_OF requires at least two explicit variants');
    } else {
      shape.variants.forEach((variant, index) =>
        validateShapeDefinition(variant, `${path}.variants[${index}]`, findings)
      );
    }
  } else {
    addFinding(findings, 'contract.shape_kind_unknown', `${path}.shapeKind`, 'Unknown shape kind', { actual: kind });
  }
  return findings;
}

function shapeMatches(value, shape) {
  switch (shape.shapeKind) {
    case 'NULL':
      return value === null;
    case 'BOOLEAN':
      return typeof value === 'boolean';
    case 'NUMBER':
      return typeof value === 'number' && Number.isFinite(value) &&
        (!('minimum' in shape) || value >= shape.minimum) &&
        (!('maximum' in shape) || value <= shape.maximum);
    case 'INTEGER':
      return Number.isInteger(value) &&
        (!('minimum' in shape) || value >= shape.minimum) &&
        (!('maximum' in shape) || value <= shape.maximum);
    case 'STRING':
      return typeof value === 'string' &&
        (!('minLength' in shape) || value.length >= shape.minLength) &&
        (!('maxLength' in shape) || value.length <= shape.maxLength) &&
        (!('pattern' in shape) || new RegExp(shape.pattern, 'u').test(value)) &&
        (!('enumValues' in shape) || shape.enumValues.includes(value));
    case 'OBJECT': {
      if (!isRecord(value)) return false;
      const propertyByName = new Map(shape.properties.map((property) => [property.name, property.shape]));
      if (Object.keys(value).some((key) => !propertyByName.has(key))) return false;
      if (shape.requiredProperties.some((key) => !Object.hasOwn(value, key))) return false;
      return Object.entries(value).every(([key, child]) => shapeMatches(child, propertyByName.get(key)));
    }
    case 'ARRAY':
      return Array.isArray(value) &&
        (!('minItems' in shape) || value.length >= shape.minItems) &&
        (!('maxItems' in shape) || value.length <= shape.maxItems) &&
        value.every((item) => shapeMatches(item, shape.items));
    case 'ONE_OF':
      return shape.variants.filter((variant) => shapeMatches(value, variant)).length === 1;
    default:
      return false;
  }
}

function addRetainedExchangeFindings(envelope, caseSchema, path, findings) {
  const exchange = envelope?.exchange;
  if (
    isRecord(exchange) &&
    ['request', 'wireResult', 'normalizedResult'].every(
      (key) => isRecord(exchange[key]) && Object.keys(exchange[key]).length === 0
    )
  ) {
    addFinding(
      findings,
      'contract.placeholder_exchange',
      `${path}.exchange`,
      'Three empty objects are placeholder evidence, not an operation contract'
    );
  }
  const hashes = {
    requestSha256: sha256Json(exchange?.request),
    wireResultSha256: sha256Json(exchange?.wireResult),
    normalizedResultSha256: sha256Json(exchange?.normalizedResult),
    exchangeSha256: sha256Json(exchange)
  };
  for (const [key, expected] of Object.entries(hashes)) {
    if (envelope?.integrity?.[key] !== expected) {
      addFinding(
        findings,
        'contract.exchange_hash_mismatch',
        `${path}.integrity.${key}`,
        'Envelope payload hash does not match canonical retained JSON',
        { expected, actual: envelope?.integrity?.[key] }
      );
    }
  }
  if (caseSchema) {
    for (const field of ['request', 'wireResult', 'normalizedResult']) {
      if (!shapeMatches(exchange?.[field], caseSchema[field])) {
        addFinding(
          findings,
          'contract.payload_schema_mismatch',
          `${path}.exchange.${field}`,
          'Retained payload does not match its pinned operation shape'
        );
      }
    }
  }
}

export function validateRetainedExchange(envelope, caseSchema, path = '$') {
  const findings = [];
  addRetainedExchangeFindings(envelope, caseSchema, path, findings);
  if (findings.length > 0) throw new ContractEvidenceError(findings);
  return { ok: true };
}

function validateBundle(bundle, operation, bundleSchema, findings) {
  findings.push(...schemaFindings(bundle, bundleSchema, 'bundle'));
  const path = `operations.${operation.operationId}.schemaBundle`;
  if (bundle?.operationId !== operation.operationId) {
    addFinding(findings, 'contract.bundle_operation_mismatch', `${path}.operationId`, 'Bundle operation ID does not match registry');
  }
  if (bundle?.operationSchemaVersion !== operation.operationSchemaVersion) {
    addFinding(findings, 'contract.bundle_version_mismatch', `${path}.operationSchemaVersion`, 'Bundle version does not match registry');
  }
  const requiredCases = list(operation.coverage)
    .filter((coverage) => coverage?.disposition === 'REQUIRED')
    .map((coverage) => coverage.caseId);
  const bundleCases = list(bundle?.cases).map((entry) => entry?.caseId);
  if (!sameValue(bundleCases, requiredCases)) {
    addFinding(findings, 'contract.bundle_case_mismatch', `${path}.cases`, 'Bundle cases must exactly match required registry coverage', { expected: requiredCases, actual: bundleCases });
  }
  list(bundle?.cases).forEach((entry, index) => {
    for (const field of ['request', 'wireResult', 'normalizedResult']) {
      validateShapeDefinition(entry?.[field], `${path}.cases[${index}].${field}`, findings);
    }
  });
}

function validatePolicyAndInventory(registry, findings, blockers) {
  if (!sameValue(registry?.casePolicy, expectedCasePolicy)) {
    addFinding(findings, 'contract.case_policy_drift', 'casePolicy', 'Case policy must match TEST_HARNESS v1 exactly', { expected: expectedCasePolicy, actual: registry?.casePolicy });
  }
  const families = list(registry?.families);
  const actualIds = families.map((family) => family?.familyId);
  const expectedIds = expectedFamilies.map((family) => family.familyId);
  if (!sameValue(actualIds, expectedIds)) {
    addFinding(findings, 'contract.family_inventory_drift', 'families', 'Contract families must be exact and ordered', { expected: expectedIds, actual: actualIds });
  }
  const familyById = new Map(families.map((family) => [family?.familyId, family]));
  for (const expected of expectedFamilies) {
    const family = familyById.get(expected.familyId);
    if (!family) continue;
    if (family.surface !== expected.surface || family.blockerId !== expected.blockerId) {
      addFinding(findings, 'contract.family_metadata_drift', `families.${expected.familyId}`, 'Family surface or blocker changed', { expected: { surface: expected.surface, blockerId: expected.blockerId }, actual: { surface: family.surface, blockerId: family.blockerId } });
    }
    const groupNames = list(family.inventoryGroups).map((group) => group?.name);
    if (!sameValue(groupNames, expected.groups)) {
      addFinding(findings, 'contract.group_inventory_drift', `families.${expected.familyId}.inventoryGroups`, 'Inventory groups must be exact and ordered', { expected: expected.groups, actual: groupNames });
    }
    const unresolved = list(family.inventoryGroups).filter((group) => group?.resolution === 'UNRESOLVED');
    if (unresolved.length > 0) {
      addBlocker(
        blockers,
        'contract.inventory_unresolved',
        `families.${expected.familyId}.inventoryGroups`,
        'Broad inventory groups have no authorized atomic operation mapping',
        { blockerId: family.blockerId, groups: unresolved.map((group) => group.name) }
      );
    }
    list(family.inventoryGroups).forEach((group, index) => {
      if (group?.resolution === 'UNRESOLVED' && list(group?.operationIds).length !== 0) {
        addFinding(findings, 'contract.unresolved_group_has_operations', `families.${expected.familyId}.inventoryGroups[${index}]`, 'UNRESOLVED groups must have no operation IDs');
      }
      if (group?.resolution === 'RESOLVED' && list(group?.operationIds).length === 0) {
        addFinding(findings, 'contract.resolved_group_empty', `families.${expected.familyId}.inventoryGroups[${index}]`, 'RESOLVED groups require at least one atomic operation');
      }
    });
  }
}

async function validateOperations({ registry, repositoryRootPath, bundleSchema, findings, blockers }) {
  const operations = list(registry?.operations);
  const ids = operations.map((operation) => operation?.operationId);
  if (new Set(ids).size !== ids.length) {
    addFinding(findings, 'contract.operation_duplicate', 'operations', 'Operation IDs must be unique');
  }
  const operationById = new Map(operations.map((operation) => [operation?.operationId, operation]));
  const references = new Map();
  for (const family of list(registry?.families)) {
    for (const group of list(family?.inventoryGroups)) {
      for (const operationId of list(group?.operationIds)) {
        const paths = references.get(operationId) ?? [];
        paths.push(`${family.familyId}/${group.name}`);
        references.set(operationId, paths);
        const operation = operationById.get(operationId);
        if (!operation) {
          addFinding(findings, 'contract.operation_missing', `families.${family.familyId}.${group.name}`, 'Referenced operation does not exist', { actual: operationId });
        } else if (operation.familyId !== family.familyId || operation.inventoryGroup !== group.name) {
          addFinding(findings, 'contract.operation_mapping_mismatch', `operations.${operationId}`, 'Operation mapping disagrees with its family group');
        }
      }
    }
  }
  for (const operation of operations) {
    const path = `operations.${operation?.operationId}`;
    if ((references.get(operation.operationId) ?? []).length !== 1) {
      addFinding(findings, 'contract.operation_reference_count', path, 'Every operation must be referenced by exactly one resolved group', { actual: references.get(operation.operationId) ?? [] });
    }
    if (operation?.authority?.level !== operation?.state) {
      addFinding(findings, 'contract.authority_state_mismatch', `${path}.authority.level`, 'Authority level must equal operation state');
    }
    if (operation?.operationSchemaVersion < 1) {
      addFinding(findings, 'contract.schema_version_invalid', `${path}.operationSchemaVersion`, 'Operation schema version must be positive');
    }
    const endpointText = Object.values(operation?.endpointIdentity ?? {}).join('/');
    if (forbiddenEndpointPattern.test(endpointText)) {
      addFinding(findings, 'contract.forbidden_endpoint', `${path}.endpointIdentity`, 'Forbidden private/admin surface cannot enter the mobile registry');
    }
    if (!sameValue(operation?.coverage?.map(({ caseId, caseClass }) => ({ caseId, caseClass })), expectedCasePolicy)) {
      addFinding(findings, 'contract.coverage_policy_mismatch', `${path}.coverage`, 'Operation coverage must mirror every case-policy entry in order');
    }
    for (const [index, coverage] of list(operation?.coverage).entries()) {
      if (coverage?.disposition === 'REQUIRED' && coverage.blockerId !== null) {
        addFinding(findings, 'contract.required_case_has_blocker', `${path}.coverage[${index}]`, 'Required cases cannot retain a blocker ID');
      }
      if (coverage?.disposition === 'BLOCKED') {
        if (typeof coverage.blockerId !== 'string') {
          addFinding(findings, 'contract.blocked_case_missing_blocker', `${path}.coverage[${index}]`, 'Blocked cases require a blocker ID');
        }
        addBlocker(blockers, 'contract.case_blocked', `${path}.coverage.${coverage.caseId}`, 'Required contract case remains blocked', { blockerId: coverage.blockerId });
      }
    }

    const approvalFile = await loadRetainedFile({
      reference: operation?.authority?.approval?.path,
      expectedSha256: operation?.authority?.approval?.sha256,
      findingPath: `${path}.authority.approval`,
      repositoryRootPath,
      allowedRoots: ['docs/contracts/approvals'],
      findings
    });
    if (approvalFile) {
      addBlocker(blockers, 'contract.approval_untrusted', `${path}.authority.approval`, 'Local approval files are not an external trust root', { sha256: approvalFile.digest });
    }

    const bundleFile = await loadRetainedFile({
      reference: operation?.schemaBundle?.path,
      expectedSha256: operation?.schemaBundle?.sha256,
      findingPath: `${path}.schemaBundle`,
      repositoryRootPath,
      allowedRoots: ['docs/contracts/operations'],
      findings
    });
    const bundle = parseRetainedJson(bundleFile, `${path}.schemaBundle`, findings);
    if (bundle) validateBundle(bundle, operation, bundleSchema, findings);
  }
  return operationById;
}

function expectedEvidenceRoots(evidenceClass) {
  return evidenceClass === 'SYNTHETIC_FIXTURE'
    ? ['tests/contracts/fixtures']
    : ['artifacts', 'test-results'];
}

function validateAttestation(attestation, evidenceClass, path, findings, blockers) {
  if (evidenceClass === 'SYNTHETIC_FIXTURE') {
    if (!sameValue(attestation, { status: 'NOT_APPLICABLE', path: null, sha256: null, policyId: null })) {
      addFinding(findings, 'contract.synthetic_attestation_invalid', path, 'Synthetic evidence must use an exact NOT_APPLICABLE attestation');
    }
  } else if (attestation?.status !== 'PRESENT') {
    addFinding(findings, 'contract.live_attestation_missing', path, 'Authorized staging/production evidence requires an attestation');
  } else {
    addBlocker(blockers, 'contract.attestation_untrusted', path, 'Attestation signature/identity verification is not implemented in this standalone scaffold');
  }
}

function validateEnvelopeManual({ envelope, fixtureReference, manifest, operation, bundle, registryDigest, sourceLockDigest, commits, expectedMobileCommit, findings, blockers }) {
  const path = `fixtures.${fixtureReference.fixtureId}`;
  const expectedIdentity = {
    familyId: manifest.familyId,
    operationId: fixtureReference.operationId,
    caseId: fixtureReference.caseId
  };
  for (const [key, expected] of Object.entries(expectedIdentity)) {
    if (envelope?.[key] !== expected) {
      addFinding(findings, 'contract.envelope_identity_mismatch', `${path}.${key}`, 'Envelope identity disagrees with manifest', { expected, actual: envelope?.[key] });
    }
  }
  if (envelope?.inventoryGroup !== operation?.inventoryGroup || envelope?.caseClass !== operation?.coverage?.find((coverage) => coverage.caseId === fixtureReference.caseId)?.caseClass) {
    addFinding(findings, 'contract.envelope_registry_mismatch', path, 'Envelope group or case class disagrees with registry');
  }
  if (envelope?.operationSchemaVersion !== operation?.operationSchemaVersion) {
    addFinding(findings, 'contract.envelope_schema_version_mismatch', `${path}.operationSchemaVersion`, 'Envelope schema version disagrees with registry');
  }
  if (envelope?.evidenceClass !== manifest.evidenceClass) {
    addFinding(findings, 'contract.envelope_evidence_class_mismatch', `${path}.evidenceClass`, 'Envelope evidence class disagrees with manifest');
  }
  validateRealTimestamp(envelope?.recordedAt, `${path}.recordedAt`, findings);
  const bundleDigest = operation?.schemaBundle?.sha256;
  const identityChecks = {
    registrySha256: registryDigest,
    schemaBundleSha256: bundleDigest,
    sourceLockSha256: sourceLockDigest,
    frontendCommit: commits.frontend,
    backendCommit: commits.backend,
    mobileCommit: expectedMobileCommit
  };
  for (const [key, expected] of Object.entries(identityChecks)) {
    if (expected && envelope?.sourceIdentity?.[key] !== expected) {
      addFinding(findings, 'contract.envelope_source_identity_mismatch', `${path}.sourceIdentity.${key}`, 'Envelope source identity is not bound to current evidence', { expected, actual: envelope?.sourceIdentity?.[key] });
    }
  }

  const caseSchema = list(bundle?.cases).find((entry) => entry?.caseId === fixtureReference.caseId);
  addRetainedExchangeFindings(envelope, caseSchema, path, findings);
  validateAttestation(envelope?.provenance?.attestation, envelope?.evidenceClass, `${path}.provenance.attestation`, findings, blockers);
}

async function validateManifests({ registry, registryDigest, sourceLockDigest, commits, operationById, repositoryRootPath, envelopeSchema, manifestSchema, sanitizationSchema, expectedMobileCommit, findings, blockers }) {
  let manifestCount = 0;
  let fixtureCount = 0;
  for (const family of list(registry?.families)) {
    if (family.evidenceManifestPath === null) continue;
    manifestCount += 1;
    const manifestFile = await loadRetainedFile({
      reference: family.evidenceManifestPath,
      findingPath: `families.${family.familyId}.evidenceManifestPath`,
      repositoryRootPath,
      allowedRoots: ['tests/contracts/fixtures', 'artifacts', 'test-results'],
      findings
    });
    const manifest = parseRetainedJson(manifestFile, `families.${family.familyId}.evidenceManifestPath`, findings);
    if (!manifest) continue;
    findings.push(...schemaFindings(manifest, manifestSchema, 'manifest'));
    if (manifest.familyId !== family.familyId || manifest.registrySha256 !== registryDigest || manifest.sourceLockSha256 !== sourceLockDigest) {
      addFinding(findings, 'contract.manifest_identity_mismatch', `families.${family.familyId}.evidenceManifestPath`, 'Manifest is not bound to its family, registry, and source lock');
    }
    if (!expectedMobileCommit) {
      addBlocker(blockers, 'contract.mobile_commit_unavailable', `families.${family.familyId}.evidenceManifestPath`, 'Current mobile commit is unavailable for evidence binding');
    } else if (manifest.mobileCommit !== expectedMobileCommit || manifest.workflow?.commit !== expectedMobileCommit) {
      addFinding(findings, 'contract.manifest_mobile_commit_mismatch', `families.${family.familyId}.evidenceManifestPath`, 'Manifest does not bind the current mobile commit');
    }
    validateAttestation(manifest.attestation, manifest.evidenceClass, `families.${family.familyId}.manifest.attestation`, findings, blockers);
    const roots = expectedEvidenceRoots(manifest.evidenceClass);
    if (!roots.some((root) => family.evidenceManifestPath === root || family.evidenceManifestPath.startsWith(`${root}/`))) {
      addFinding(findings, 'contract.manifest_root_mismatch', `families.${family.familyId}.evidenceManifestPath`, 'Manifest path root does not match its evidence class');
    }
    const seenFixtures = new Set();
    const seenCases = new Set();
    for (const fixtureReference of list(manifest.fixtures)) {
      fixtureCount += 1;
      if (seenFixtures.has(fixtureReference.fixtureId)) {
        addFinding(findings, 'contract.fixture_id_duplicate', `manifests.${family.familyId}.fixtures`, 'Fixture IDs must be unique');
      }
      seenFixtures.add(fixtureReference.fixtureId);
      const caseKey = `${fixtureReference.operationId}\u0000${fixtureReference.caseId}`;
      if (seenCases.has(caseKey)) {
        addFinding(findings, 'contract.fixture_case_duplicate', `manifests.${family.familyId}.fixtures`, 'Version 1 allows exactly one fixture per operation case', { actual: caseKey });
      }
      seenCases.add(caseKey);
      const operation = operationById.get(fixtureReference.operationId);
      if (!operation || operation.familyId !== family.familyId) {
        addFinding(findings, 'contract.fixture_operation_unknown', `manifests.${family.familyId}.fixtures.${fixtureReference.fixtureId}`, 'Fixture references an unknown or wrong-family operation');
        continue;
      }
      const fixtureFile = await loadRetainedFile({
        reference: fixtureReference.path,
        expectedSha256: fixtureReference.sha256,
        findingPath: `manifests.${family.familyId}.fixtures.${fixtureReference.fixtureId}`,
        repositoryRootPath,
        allowedRoots: roots,
        findings
      });
      const envelope = parseRetainedJson(fixtureFile, `manifests.${family.familyId}.fixtures.${fixtureReference.fixtureId}`, findings);
      if (!envelope) continue;
      findings.push(...schemaFindings(envelope, envelopeSchema, 'envelope'));

      const bundleFile = await loadRetainedFile({
        reference: operation.schemaBundle.path,
        expectedSha256: operation.schemaBundle.sha256,
        findingPath: `operations.${operation.operationId}.schemaBundle`,
        repositoryRootPath,
        allowedRoots: ['docs/contracts/operations'],
        findings
      });
      const bundle = parseRetainedJson(bundleFile, `operations.${operation.operationId}.schemaBundle`, findings);
      validateEnvelopeManual({ envelope, fixtureReference, manifest, operation, bundle, registryDigest, sourceLockDigest, commits, expectedMobileCommit, findings, blockers });

      const reportReference = envelope?.sanitization?.scannerReport;
      const reportFile = await loadRetainedFile({
        reference: reportReference?.path,
        expectedSha256: reportReference?.sha256,
        findingPath: `fixtures.${fixtureReference.fixtureId}.sanitization.scannerReport`,
        repositoryRootPath,
        allowedRoots: roots,
        findings
      });
      const report = parseRetainedJson(reportFile, `fixtures.${fixtureReference.fixtureId}.sanitization.scannerReport`, findings);
      if (report) {
        findings.push(...schemaFindings(report, sanitizationSchema, 'sanitization'));
        if (report.fixtureId !== fixtureReference.fixtureId || report.exchangeSha256 !== envelope?.integrity?.exchangeSha256) {
          addFinding(findings, 'contract.sanitization_binding_mismatch', `fixtures.${fixtureReference.fixtureId}.sanitization.scannerReport`, 'Sanitization report is not bound to the retained fixture exchange');
        }
      }
    }
    for (const operation of list(registry.operations).filter((candidate) => candidate.familyId === family.familyId)) {
      for (const coverage of list(operation.coverage).filter((candidate) => candidate.disposition === 'REQUIRED')) {
        if (!seenCases.has(`${operation.operationId}\u0000${coverage.caseId}`)) {
          addFinding(findings, 'contract.required_fixture_missing', `manifests.${family.familyId}.fixtures`, 'Required operation case has no retained fixture', { operationId: operation.operationId, caseId: coverage.caseId });
        }
      }
    }
  }
  return { manifestCount, fixtureCount };
}

function commitsFromSourceLock(sourceLock, findings) {
  const repositories = list(sourceLock?.repositories);
  const frontend = repositories.find((repository) => repository?.id === 'frontend')?.commit;
  const backend = repositories.find((repository) => repository?.id === 'backend')?.commit;
  if (!/^[0-9a-f]{40}$/u.test(frontend ?? '') || !/^[0-9a-f]{40}$/u.test(backend ?? '')) {
    addFinding(findings, 'contract.source_lock_commits_invalid', 'sourceIdentity.sourceLockPath', 'Source lock must expose exact frontend and backend commits');
  }
  return { frontend, backend };
}

export async function verifyContractEvidence({
  repositoryRootPath = repositoryRoot,
  registryPath = defaultPaths.registryPath,
  registrySchemaPath = defaultPaths.registrySchemaPath,
  envelopeSchemaPath = defaultPaths.envelopeSchemaPath,
  manifestSchemaPath = defaultPaths.manifestSchemaPath,
  bundleSchemaPath = defaultPaths.bundleSchemaPath,
  sanitizationSchemaPath = defaultPaths.sanitizationSchemaPath,
  expectedMobileCommit = null
} = {}) {
  const findings = [];
  const blockers = [];
  const [registryBytes, registrySchema, envelopeSchema, manifestSchema, bundleSchema, sanitizationSchema] = await Promise.all([
    readFile(registryPath),
    readJson(registrySchemaPath),
    readJson(envelopeSchemaPath),
    readJson(manifestSchemaPath),
    readJson(bundleSchemaPath),
    readJson(sanitizationSchemaPath)
  ]);
  let registry;
  try {
    registry = JSON.parse(registryBytes.toString('utf8'));
  } catch (error) {
    throw new ContractEvidenceError([{ code: 'contract.registry_json_invalid', path: registryPath, message: error instanceof Error ? error.message : String(error) }]);
  }
  findings.push(...schemaFindings(registry, registrySchema, 'registry'));
  validatePolicyAndInventory(registry, findings, blockers);

  const sourceLockFile = await loadRetainedFile({
    reference: registry?.sourceIdentity?.sourceLockPath,
    expectedSha256: registry?.sourceIdentity?.sourceLockSha256,
    findingPath: 'sourceIdentity.sourceLockPath',
    repositoryRootPath,
    allowedRoots: ['source-lock.json'],
    findings
  });
  const auditFile = await loadRetainedFile({
    reference: registry?.sourceIdentity?.contractAuditPath,
    expectedSha256: registry?.sourceIdentity?.contractAuditSha256,
    findingPath: 'sourceIdentity.contractAuditPath',
    repositoryRootPath,
    allowedRoots: ['docs/CONTRACT_SURFACE_AUDIT.md'],
    findings
  });
  void auditFile;
  const sourceLock = parseRetainedJson(sourceLockFile, 'sourceIdentity.sourceLockPath', findings);
  const commits = commitsFromSourceLock(sourceLock, findings);
  const registryDigest = sha256(registryBytes);
  const operationById = await validateOperations({ registry, repositoryRootPath, bundleSchema, findings, blockers });
  const evidenceCounts = await validateManifests({
    registry,
    registryDigest,
    sourceLockDigest: sourceLockFile?.digest,
    commits,
    operationById,
    repositoryRootPath,
    envelopeSchema,
    manifestSchema,
    sanitizationSchema,
    expectedMobileCommit,
    findings,
    blockers
  });

  if (findings.length > 0) throw new ContractEvidenceError(findings);
  if (blockers.length === 0) {
    addBlocker(
      blockers,
      'contract.semantic_trust_gate_unimplemented',
      'registry',
      'External approval and attestation trust verification is not configured; readiness remains blocked'
    );
  }
  return {
    ok: true,
    artifactValid: true,
    status: 'BLOCKED',
    readiness: 'BLOCKED',
    contractReady: false,
    registryVersion: registry.registryVersion,
    registrySha256: registryDigest,
    familyCount: registry.families.length,
    inventoryGroupCount: registry.families.reduce((count, family) => count + family.inventoryGroups.length, 0),
    unresolvedInventoryGroupCount: registry.families.reduce(
      (count, family) => count + family.inventoryGroups.filter((group) => group.resolution === 'UNRESOLVED').length,
      0
    ),
    operationCount: registry.operations.length,
    manifestCount: evidenceCounts.manifestCount,
    fixtureCount: evidenceCounts.fixtureCount,
    blockers
  };
}

async function main() {
  try {
    const result = await verifyContractEvidence();
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } catch (error) {
    if (error instanceof ContractEvidenceError) {
      process.stderr.write(`${JSON.stringify({ ok: false, status: 'INVALID', findings: error.findings }, null, 2)}\n`);
      process.exitCode = 1;
      return;
    }
    throw error;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}

export { expectedCasePolicy, expectedFamilies, schemaUris };
