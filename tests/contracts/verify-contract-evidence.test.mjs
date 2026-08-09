import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  ContractEvidenceError,
  canonicalJson,
  sha256Json,
  validateRetainedExchange,
  validateShapeDefinition,
  verifyContractEvidence
} from '../../scripts/contracts/verify-contract-evidence.mjs';

const repositoryRoot = resolve(fileURLToPath(new URL('../../', import.meta.url)));
const registryPath = join(repositoryRoot, 'docs/contracts/operation-schema-registry.json');
const sourceLockPath = join(repositoryRoot, 'source-lock.json');
const contractAuditPath = join(repositoryRoot, 'docs/CONTRACT_SURFACE_AUDIT.md');
const schemaPaths = [
  'docs/schemas/contracts/operation-schema-registry.v1.schema.json',
  'docs/schemas/contracts/contract-fixture-envelope.v1.schema.json',
  'docs/schemas/contracts/contract-fixture-set-manifest.v1.schema.json',
  'docs/schemas/contracts/operation-schema-bundle.v1.schema.json',
  'docs/schemas/contracts/contract-sanitization-report.v1.schema.json'
].map((path) => join(repositoryRoot, path));

async function productionRegistry() {
  return JSON.parse(await readFile(registryPath, 'utf8'));
}

async function withWorkspace(run) {
  const workspace = await mkdtemp(join(tmpdir(), 'aware-contract-evidence-'));
  try {
    await Promise.all([
      mkdir(join(workspace, 'docs/contracts'), { recursive: true }),
      mkdir(join(workspace, 'docs'), { recursive: true })
    ]);
    await Promise.all([
      writeFile(join(workspace, 'source-lock.json'), await readFile(sourceLockPath)),
      writeFile(
        join(workspace, 'docs/CONTRACT_SURFACE_AUDIT.md'),
        await readFile(contractAuditPath)
      )
    ]);
    await run({
      workspace,
      sourceLockPath: join(workspace, 'source-lock.json'),
      auditPath: join(workspace, 'docs/CONTRACT_SURFACE_AUDIT.md'),
      registryPath: join(workspace, 'docs/contracts/operation-schema-registry.json'),
      verify: async (registry) => {
        const temporaryRegistryPath = join(
          workspace,
          'docs/contracts/operation-schema-registry.json'
        );
        await writeFile(temporaryRegistryPath, `${JSON.stringify(registry, null, 2)}\n`, 'utf8');
        return verifyContractEvidence({
          repositoryRootPath: workspace,
          registryPath: temporaryRegistryPath
        });
      }
    });
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
}

async function captureError(run) {
  let caught;
  try {
    await run();
  } catch (error) {
    caught = error;
  }
  assert.ok(caught instanceof ContractEvidenceError, 'expected ContractEvidenceError');
  return caught;
}

async function expectFinding(run, code, path) {
  const error = await captureError(run);
  assert.ok(
    error.findings.some(
      (finding) => finding.code === code && (path === undefined || finding.path === path)
    ),
    `missing ${code}${path ? ` at ${path}` : ''}: ${JSON.stringify(error.findings)}`
  );
}

function explicitShape() {
  return {
    shapeKind: 'OBJECT',
    properties: [
      {
        name: 'kind',
        shape: {
          shapeKind: 'STRING',
          enumValues: ['synthetic']
        }
      }
    ],
    requiredProperties: ['kind']
  };
}

function envelopeFor(exchange) {
  return {
    exchange,
    integrity: {
      canonicalization: 'AWARE-CANONICAL-JSON-1',
      requestSha256: sha256Json(exchange.request),
      wireResultSha256: sha256Json(exchange.wireResult),
      normalizedResultSha256: sha256Json(exchange.normalizedResult),
      exchangeSha256: sha256Json(exchange)
    }
  };
}

test('X-014-K-001_contract_registry_is_valid_but_explicitly_blocked', async () => {
  const result = await verifyContractEvidence();
  assert.equal(result.ok, true);
  assert.equal(result.artifactValid, true);
  assert.equal(result.status, 'BLOCKED');
  assert.equal(result.readiness, 'BLOCKED');
  assert.equal(result.contractReady, false);
  assert.equal(result.familyCount, 6);
  assert.equal(result.inventoryGroupCount, 28);
  assert.equal(result.unresolvedInventoryGroupCount, 28);
  assert.equal(result.operationCount, 0);
  assert.equal(result.manifestCount, 0);
  assert.equal(result.fixtureCount, 0);
  assert.equal(result.blockers.length, 6);
});

test('X-014-K-002_contract_registry_rejects_source_lock_hash_drift', async () => {
  await withWorkspace(async ({ verify }) => {
    const registry = await productionRegistry();
    registry.sourceIdentity.sourceLockSha256 = '0'.repeat(64);
    await expectFinding(() => verify(registry), 'contract.hash_mismatch', 'sourceIdentity.sourceLockPath');
  });
});

test('X-014-K-003_contract_registry_rejects_contract_audit_hash_drift', async () => {
  await withWorkspace(async ({ verify }) => {
    const registry = await productionRegistry();
    registry.sourceIdentity.contractAuditSha256 = '0'.repeat(64);
    await expectFinding(() => verify(registry), 'contract.hash_mismatch', 'sourceIdentity.contractAuditPath');
  });
});

test('X-014-K-004_contract_registry_rejects_case_policy_drift', async () => {
  await withWorkspace(async ({ verify }) => {
    const registry = await productionRegistry();
    registry.casePolicy[0].caseClass = 'NEGATIVE';
    await expectFinding(() => verify(registry), 'contract.case_policy_drift', 'casePolicy');
  });
});

test('X-014-K-005_contract_registry_rejects_family_order_drift', async () => {
  await withWorkspace(async ({ verify }) => {
    const registry = await productionRegistry();
    registry.families.reverse();
    await expectFinding(() => verify(registry), 'contract.family_inventory_drift', 'families');
  });
});

test('X-014-K-006_contract_registry_rejects_group_inventory_drift', async () => {
  await withWorkspace(async ({ verify }) => {
    const registry = await productionRegistry();
    registry.families[0].inventoryGroups[0].name = 'invented-wire-operation';
    await expectFinding(
      () => verify(registry),
      'contract.group_inventory_drift',
      'families.CF-AUTH-001.inventoryGroups'
    );
  });
});

test('X-014-K-007_contract_registry_rejects_operations_on_unresolved_group', async () => {
  await withWorkspace(async ({ verify }) => {
    const registry = await productionRegistry();
    registry.families[0].inventoryGroups[0].operationIds = ['OP-TEST.SIGNUP'];
    await expectFinding(
      () => verify(registry),
      'contract.unresolved_group_has_operations',
      'families.CF-AUTH-001.inventoryGroups[0]'
    );
  });
});

test('X-014-K-008_contract_registry_rejects_empty_resolved_group', async () => {
  await withWorkspace(async ({ verify }) => {
    const registry = await productionRegistry();
    registry.families[0].inventoryGroups[0].resolution = 'RESOLVED';
    await expectFinding(
      () => verify(registry),
      'contract.resolved_group_empty',
      'families.CF-AUTH-001.inventoryGroups[0]'
    );
  });
});

test('X-014-K-009_contract_registry_rejects_unknown_structural_fields', async () => {
  await withWorkspace(async ({ verify }) => {
    const registry = await productionRegistry();
    registry.claimedReady = true;
    await expectFinding(() => verify(registry), 'registry.schema.additional_property', '$.claimedReady');
  });
});

test('X-014-K-010_contract_registry_rejects_missing_source_identity_file', async () => {
  await withWorkspace(async ({ sourceLockPath: temporarySourceLock, verify }) => {
    await rm(temporarySourceLock);
    await expectFinding(
      () => productionRegistry().then(verify),
      'contract.path_missing',
      'sourceIdentity.sourceLockPath'
    );
  });
});

test('X-014-K-011_contract_registry_rejects_symlinked_source_identity_file', async () => {
  await withWorkspace(async ({ workspace, sourceLockPath: temporarySourceLock, verify }) => {
    const target = join(workspace, 'source-lock-target.json');
    await writeFile(target, await readFile(temporarySourceLock));
    await rm(temporarySourceLock);
    await symlink('source-lock-target.json', temporarySourceLock);
    await expectFinding(
      () => productionRegistry().then(verify),
      'contract.path_symlink',
      'sourceIdentity.sourceLockPath'
    );
  });
});

test('X-014-K-012_contract_registry_rejects_path_traversal', async () => {
  await withWorkspace(async ({ verify }) => {
    const registry = await productionRegistry();
    registry.sourceIdentity.sourceLockPath = '../source-lock.json';
    await expectFinding(
      () => verify(registry),
      'contract.path_not_normalized',
      'sourceIdentity.sourceLockPath'
    );
  });
});

test('X-014-K-013_contract_schemas_use_only_the_supported_validation_subset', async () => {
  const allowed = new Set([
    '$schema',
    '$id',
    '$ref',
    '$defs',
    'title',
    'description',
    'type',
    'additionalProperties',
    'required',
    'properties',
    'const',
    'enum',
    'pattern',
    'minLength',
    'minItems',
    'maxItems',
    'uniqueItems',
    'items',
    'contains',
    'allOf',
    'if',
    'then',
    'else'
  ]);

  function inspectSchema(node, path = '$') {
    if (!node || typeof node !== 'object' || Array.isArray(node)) return;
    for (const [key, value] of Object.entries(node)) {
      assert.ok(allowed.has(key), `unsupported schema keyword ${key} at ${path}`);
      if (key === 'properties' || key === '$defs') {
        for (const [name, child] of Object.entries(value)) inspectSchema(child, `${path}.${key}.${name}`);
      } else if (key === 'items' || key === 'contains' || key === 'if' || key === 'then' || key === 'else' || key === 'additionalProperties') {
        inspectSchema(value, `${path}.${key}`);
      } else if (key === 'allOf') {
        value.forEach((child, index) => inspectSchema(child, `${path}.allOf[${index}]`));
      }
    }
  }

  for (const path of schemaPaths) inspectSchema(JSON.parse(await readFile(path, 'utf8')));
});

test('X-014-K-014_contract_shape_rejects_permissive_empty_object', () => {
  const findings = validateShapeDefinition({
    shapeKind: 'OBJECT',
    properties: [],
    requiredProperties: []
  });
  assert.ok(findings.some((finding) => finding.code === 'contract.shape_object_permissive'));
});

test('X-014-K-015_contract_shape_rejects_unknown_required_property', () => {
  const shape = explicitShape();
  shape.requiredProperties = ['missing'];
  const findings = validateShapeDefinition(shape);
  assert.ok(findings.some((finding) => finding.code === 'contract.shape_required_unknown'));
});

test('X-014-K-016_contract_canonical_hash_is_key_order_independent', () => {
  assert.equal(canonicalJson({ b: 2, a: 1 }), canonicalJson({ a: 1, b: 2 }));
  assert.equal(sha256Json({ b: 2, a: 1 }), sha256Json({ a: 1, b: 2 }));
});

test('X-014-K-017_contract_exchange_rejects_three_placeholder_objects', () => {
  const exchange = { request: {}, wireResult: {}, normalizedResult: {} };
  assert.throws(
    () => validateRetainedExchange(envelopeFor(exchange), {
      request: explicitShape(),
      wireResult: explicitShape(),
      normalizedResult: explicitShape()
    }),
    (error) =>
      error instanceof ContractEvidenceError &&
      error.findings.some((finding) => finding.code === 'contract.placeholder_exchange')
  );
});

test('X-014-K-018_contract_exchange_rejects_payload_schema_mismatch', () => {
  const exchange = {
    request: { kind: 'synthetic' },
    wireResult: { kind: 'wrong' },
    normalizedResult: { kind: 'synthetic' }
  };
  assert.throws(
    () => validateRetainedExchange(envelopeFor(exchange), {
      request: explicitShape(),
      wireResult: explicitShape(),
      normalizedResult: explicitShape()
    }),
    (error) =>
      error instanceof ContractEvidenceError &&
      error.findings.some(
        (finding) =>
          finding.code === 'contract.payload_schema_mismatch' &&
          finding.path === '$.exchange.wireResult'
      )
  );
});

test('X-014-K-019_contract_exchange_rejects_tampered_hash', () => {
  const exchange = {
    request: { kind: 'synthetic' },
    wireResult: { kind: 'synthetic' },
    normalizedResult: { kind: 'synthetic' }
  };
  const envelope = envelopeFor(exchange);
  envelope.integrity.wireResultSha256 = '0'.repeat(64);
  assert.throws(
    () => validateRetainedExchange(envelope, {
      request: explicitShape(),
      wireResult: explicitShape(),
      normalizedResult: explicitShape()
    }),
    (error) =>
      error instanceof ContractEvidenceError &&
      error.findings.some((finding) => finding.code === 'contract.exchange_hash_mismatch')
  );
});

test('X-014-K-020_contract_exchange_accepts_only_explicit_nonempty_synthetic_shape', () => {
  const exchange = {
    request: { kind: 'synthetic' },
    wireResult: { kind: 'synthetic' },
    normalizedResult: { kind: 'synthetic' }
  };
  assert.deepEqual(
    validateRetainedExchange(envelopeFor(exchange), {
      request: explicitShape(),
      wireResult: explicitShape(),
      normalizedResult: explicitShape()
    }),
    { ok: true }
  );
});
