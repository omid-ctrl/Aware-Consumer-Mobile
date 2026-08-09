#!/usr/bin/env node

import { createHash } from 'node:crypto';
import { lstat, readFile, readdir, realpath } from 'node:fs/promises';
import { dirname, extname, isAbsolute, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { verifySourceLock } from './verify-source-lock.mjs';

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(scriptDirectory, '..');

const defaultPaths = Object.freeze({
  ledgerFilePath: resolve(repositoryRoot, 'docs/parity-ledger.json'),
  markdownFilePath: resolve(repositoryRoot, 'docs/PARITY_LEDGER.md'),
  schemaFilePath: resolve(repositoryRoot, 'docs/schemas/parity-ledger.schema.json')
});

const sectionDefinitions = Object.freeze([
  {
    key: 'routes',
    heading: 'Route ledger',
    idPattern: /^R-[0-9]{3}$/,
    columns: [
      'Web route and source',
      'Proposed native surface',
      'Access',
      'Parity contract',
      'Current data truth',
      'Minimum evidence',
      'Status'
    ]
  },
  {
    key: 'documents',
    heading: 'Document-detail subflow ledger',
    idPattern: /^D-[0-9]{3}$/,
    columns: [
      'Source surface',
      'Native contract',
      'Current data truth',
      'Minimum evidence',
      'Status'
    ]
  },
  {
    key: 'politicians',
    heading: 'Politician and ranking subflow ledger',
    idPattern: /^P-[0-9]{3}$/,
    columns: [
      'Surface',
      'Native contract',
      'Current data truth',
      'Minimum evidence',
      'Status'
    ]
  },
  {
    key: 'settings',
    heading: 'Settings, privacy, and identity subflow ledger',
    idPattern: /^S-[0-9]{3}$/,
    columns: [
      'Surface',
      'Native contract',
      'Current data truth',
      'Minimum evidence',
      'Status'
    ]
  },
  {
    key: 'crossCutting',
    heading: 'Cross-cutting platform ledger',
    idPattern: /^X-[0-9]{3}$/,
    columns: ['Capability', 'Acceptance contract', 'Minimum evidence', 'Status']
  },
  {
    key: 'qa',
    heading: 'Development-only QA conversion ledger',
    idPattern: /^Q-[0-9]{3}$/,
    columns: [
      'Web harness',
      'Native replacement',
      'State coverage',
      'Minimum evidence',
      'Status'
    ]
  },
  {
    key: 'webDebt',
    heading: 'Known web debt that must not be normalized as native parity',
    idPattern: /^WD-[0-9]{3}$/,
    columns: ['Current evidence', 'Native requirement']
  },
  {
    key: 'initialDecisions',
    heading: 'Initial product decisions required in Phase 0',
    idPattern: /^DEC-[0-9]{3}$/,
    columns: ['Question', 'Recommended starting position']
  }
]);

const definitionByKey = new Map(sectionDefinitions.map((definition) => [definition.key, definition]));
const ledgerIdPattern = /^(?:R|D|P|S|X|Q|WD|DEC)-[0-9]{3}$/;
const adrReferencePattern = /^docs\/adr\/ADR-[0-9]{3}-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/;
const closureTestIdPattern = /^(?:R|D|P|S|X|Q|WD|DEC)-[0-9]{3}-(?:U|C|R|K|E|V|A|P|S|D)-[0-9]{3}(?:_[a-z0-9]+(?:_[a-z0-9]+)*)?$/;
const evidenceManifestPatterns = Object.freeze({
  ios: /^artifacts\/[0-9a-f]{40}\/ios\/[^/]+\/[^/]+\/manifest\.json$/,
  android: /^artifacts\/[0-9a-f]{40}\/android\/[^/]+\/[^/]+\/manifest\.json$/
});
const governedTestRoots = Object.freeze(['tests', 'e2e', 'maestro', '.maestro']);
const governedTestExtensions = new Set([
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.ts',
  '.tsx',
  '.json',
  '.yaml',
  '.yml'
]);

export class ParityLedgerValidationError extends Error {
  constructor(findings) {
    super('Parity ledger verification failed');
    this.name = 'ParityLedgerValidationError';
    this.findings = [...findings].sort((left, right) => {
      const leftKey = `${left.code}\u0000${left.path ?? ''}\u0000${left.message}`;
      const rightKey = `${right.code}\u0000${right.path ?? ''}\u0000${right.message}`;
      return leftKey.localeCompare(rightKey, 'en');
    });
  }
}

function sameValue(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function jsonType(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (Number.isInteger(value)) return 'integer';
  return typeof value;
}

function resolveLocalReference(rootSchema, reference) {
  if (!reference.startsWith('#/')) {
    throw new TypeError(`Only local JSON Schema references are supported: ${reference}`);
  }

  return reference
    .slice(2)
    .split('/')
    .map((part) => part.replace(/~1/g, '/').replace(/~0/g, '~'))
    .reduce((current, part) => current?.[part], rootSchema);
}

function validateSchemaValue(value, schema, rootSchema, path, findings) {
  if (!schema || typeof schema !== 'object' || Array.isArray(schema)) {
    findings.push({
      code: 'schema.invalid_definition',
      path,
      message: 'Schema node must be an object'
    });
    return;
  }

  if (typeof schema.$ref === 'string') {
    const referencedSchema = resolveLocalReference(rootSchema, schema.$ref);
    if (!referencedSchema) {
      findings.push({
        code: 'schema.unresolved_ref',
        path,
        message: `Unresolved JSON Schema reference ${schema.$ref}`
      });
      return;
    }
    validateSchemaValue(value, referencedSchema, rootSchema, path, findings);
  }

  if (Array.isArray(schema.allOf)) {
    for (const candidateSchema of schema.allOf) {
      validateSchemaValue(value, candidateSchema, rootSchema, path, findings);
    }
  }

  if (schema.if && typeof schema.if === 'object' && !Array.isArray(schema.if)) {
    const conditionalFindings = [];
    validateSchemaValue(value, schema.if, rootSchema, path, conditionalFindings);
    const branch = conditionalFindings.length === 0 ? schema.then : schema.else;
    if (branch && typeof branch === 'object' && !Array.isArray(branch)) {
      validateSchemaValue(value, branch, rootSchema, path, findings);
    }
  }

  if (Object.hasOwn(schema, 'const') && !sameValue(value, schema.const)) {
    findings.push({
      code: 'schema.const',
      path,
      message: 'Value does not match the required constant',
      expected: schema.const,
      actual: value
    });
  }

  if (Array.isArray(schema.enum) && !schema.enum.some((candidate) => sameValue(value, candidate))) {
    findings.push({
      code: 'schema.enum',
      path,
      message: 'Value is outside the allowed vocabulary',
      expected: schema.enum,
      actual: value
    });
  }

  if (schema.type !== undefined) {
    const allowedTypes = Array.isArray(schema.type) ? schema.type : [schema.type];
    const actualType = jsonType(value);
    const acceptsNumber = actualType === 'integer' && allowedTypes.includes('number');
    if (!allowedTypes.includes(actualType) && !acceptsNumber) {
      findings.push({
        code: 'schema.type',
        path,
        message: 'Value has the wrong JSON type',
        expected: allowedTypes,
        actual: actualType
      });
      return;
    }
  }

  if (typeof value === 'string') {
    if (Number.isInteger(schema.minLength) && value.length < schema.minLength) {
      findings.push({
        code: 'schema.min_length',
        path,
        message: `String must contain at least ${schema.minLength} character(s)`,
        actual: value.length
      });
    }
    if (typeof schema.pattern === 'string' && !new RegExp(schema.pattern, 'u').test(value)) {
      findings.push({
        code: 'schema.pattern',
        path,
        message: `String does not match ${schema.pattern}`,
        actual: value
      });
    }
  }

  if (Array.isArray(value)) {
    if (Number.isInteger(schema.minItems) && value.length < schema.minItems) {
      findings.push({
        code: 'schema.min_items',
        path,
        message: `Array must contain at least ${schema.minItems} item(s)`,
        actual: value.length
      });
    }
    if (Number.isInteger(schema.maxItems) && value.length > schema.maxItems) {
      findings.push({
        code: 'schema.max_items',
        path,
        message: `Array must contain at most ${schema.maxItems} item(s)`,
        actual: value.length
      });
    }
    if (schema.uniqueItems === true) {
      const serialized = value.map((item) => JSON.stringify(item));
      if (new Set(serialized).size !== serialized.length) {
        findings.push({
          code: 'schema.unique_items',
          path,
          message: 'Array contains duplicate items'
        });
      }
    }
    if (schema.items && typeof schema.items === 'object') {
      value.forEach((item, index) => {
        validateSchemaValue(item, schema.items, rootSchema, `${path}[${index}]`, findings);
      });
    }
    if (schema.contains && typeof schema.contains === 'object') {
      const containsMatch = value.some((item, index) => {
        const candidateFindings = [];
        validateSchemaValue(
          item,
          schema.contains,
          rootSchema,
          `${path}[${index}]`,
          candidateFindings
        );
        return candidateFindings.length === 0;
      });
      if (!containsMatch) {
        findings.push({
          code: 'schema.contains',
          path,
          message: 'Array does not contain a value matching the required schema'
        });
      }
    }
  }

  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const properties = schema.properties ?? {};
    if (Array.isArray(schema.required)) {
      for (const property of schema.required) {
        if (!Object.hasOwn(value, property)) {
          findings.push({
            code: 'schema.required',
            path: `${path}.${property}`,
            message: 'Required property is missing'
          });
        }
      }
    }

    for (const [property, propertyValue] of Object.entries(value)) {
      if (Object.hasOwn(properties, property)) {
        validateSchemaValue(
          propertyValue,
          properties[property],
          rootSchema,
          `${path}.${property}`,
          findings
        );
      } else if (schema.additionalProperties === false) {
        findings.push({
          code: 'schema.additional_property',
          path: `${path}.${property}`,
          message: 'Additional property is not allowed'
        });
      } else if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
        validateSchemaValue(
          propertyValue,
          schema.additionalProperties,
          rootSchema,
          `${path}.${property}`,
          findings
        );
      }
    }
  }
}

export function validateLedgerSchema(ledger, schema) {
  const findings = [];
  validateSchemaValue(ledger, schema, schema, '$', findings);
  return findings;
}

function splitMarkdownRow(line) {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|') || !trimmed.endsWith('|')) {
    throw new TypeError(`Invalid Markdown table row: ${line}`);
  }

  const cells = [];
  let current = '';
  const body = trimmed.slice(1, -1);
  for (let index = 0; index < body.length; index += 1) {
    const character = body[index];
    if (character === '\\' && index + 1 < body.length) {
      current += character + body[index + 1];
      index += 1;
    } else if (character === '|') {
      cells.push(current.trim());
      current = '';
    } else {
      current += character;
    }
  }
  cells.push(current.trim());
  return cells;
}

function isSeparatorRow(cells) {
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function parseVocabulary(lines, marker) {
  const markerIndex = lines.findIndex((line) => line.trim() === marker);
  if (markerIndex === -1) return [];

  const codes = [];
  let started = false;
  for (let index = markerIndex + 1; index < lines.length; index += 1) {
    const trimmed = lines[index].trim();
    const match = /^- ([A-Z][A-Z-]*):(?:\s|$)/.exec(trimmed);
    if (match) {
      codes.push(match[1]);
      started = true;
    } else if (started && trimmed !== '') {
      break;
    }
  }
  return codes;
}

function parseSection(lines, definition, findings) {
  const headingLine = `## ${definition.heading}`;
  const headingIndex = lines.findIndex((line) => line.trim() === headingLine);
  if (headingIndex === -1) {
    findings.push({
      code: 'markdown.missing_section',
      path: definition.key,
      message: `Missing Markdown section ${headingLine}`
    });
    return null;
  }

  let headerIndex = -1;
  for (let index = headingIndex + 1; index < lines.length; index += 1) {
    const trimmed = lines[index].trim();
    if (trimmed.startsWith('## ')) break;
    if (trimmed.startsWith('|')) {
      headerIndex = index;
      break;
    }
  }
  if (headerIndex === -1) {
    findings.push({
      code: 'markdown.missing_table',
      path: definition.key,
      message: `Section ${definition.heading} has no Markdown table`
    });
    return null;
  }

  const headers = splitMarkdownRow(lines[headerIndex]);
  const separatorLine = lines[headerIndex + 1] ?? '';
  const separators = separatorLine.trim().startsWith('|')
    ? splitMarkdownRow(separatorLine)
    : [];
  if (headers[0] !== 'ID' && headers[0] !== 'Debt ID' && headers[0] !== 'Decision ID') {
    findings.push({
      code: 'markdown.invalid_id_header',
      path: definition.key,
      message: 'First Markdown table column must identify the row ID',
      actual: headers[0]
    });
  }
  if (separators.length !== headers.length || !isSeparatorRow(separators)) {
    findings.push({
      code: 'markdown.invalid_separator',
      path: definition.key,
      message: 'Markdown table separator does not match its header'
    });
  }

  const rows = [];
  for (let index = headerIndex + 2; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line.trim().startsWith('|')) break;
    const cells = splitMarkdownRow(line);
    if (cells.length !== headers.length) {
      findings.push({
        code: 'markdown.cell_count',
        path: `${definition.key}.line${index + 1}`,
        message: 'Markdown row cell count does not match its header',
        expected: headers.length,
        actual: cells.length
      });
      continue;
    }
    rows.push({ id: cells[0], values: cells.slice(1), line: index + 1 });
  }

  return {
    key: definition.key,
    heading: definition.heading,
    columns: headers.slice(1),
    rows
  };
}

export function parseMarkdownLedger(markdown) {
  const normalized = markdown.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const findings = [];
  const sections = sectionDefinitions
    .map((definition) => parseSection(lines, definition, findings))
    .filter(Boolean);

  const mappedIds = new Set(sections.flatMap((section) => section.rows.map((row) => row.id)));
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line.trim().startsWith('|')) continue;
    const firstCell = splitMarkdownRow(line)[0];
    if (ledgerIdPattern.test(firstCell) && !mappedIds.has(firstCell)) {
      findings.push({
        code: 'markdown.unmapped_id',
        path: `line${index + 1}`,
        message: `Ledger ID ${firstCell} is outside the eight governed sections`
      });
    }
  }

  return {
    vocabularies: {
      status: parseVocabulary(lines, 'Status values:'),
      evidence: parseVocabulary(lines, 'Evidence codes:'),
      access: parseVocabulary(lines, '## Access classes')
    },
    sections,
    findings
  };
}

function addDuplicateFindings(entries, origin, findings) {
  const seen = new Set();
  for (const entry of entries) {
    if (seen.has(entry.id)) {
      findings.push({
        code: `${origin}.duplicate_id`,
        path: entry.id,
        message: `Duplicate ledger ID ${entry.id}`
      });
    }
    seen.add(entry.id);
  }
}

function validateCodeList(value, vocabulary, origin, rowId, findings) {
  if (typeof value !== 'string') {
    findings.push({
      code: `${origin}.invalid_evidence`,
      path: rowId,
      message: 'Minimum evidence must be a comma-separated string',
      actual: value
    });
    return;
  }
  const codes = value.split(',').map((code) => code.trim()).filter(Boolean);
  if (codes.length === 0) {
    findings.push({
      code: `${origin}.invalid_evidence`,
      path: rowId,
      message: 'Minimum evidence must contain at least one evidence code',
      actual: value
    });
    return;
  }
  if (new Set(codes).size !== codes.length) {
    findings.push({
      code: `${origin}.duplicate_evidence`,
      path: rowId,
      message: 'Minimum evidence contains duplicate codes',
      actual: codes
    });
  }
  for (const code of codes) {
    if (!vocabulary.includes(code)) {
      findings.push({
        code: `${origin}.invalid_evidence`,
        path: rowId,
        message: `Unknown evidence code ${code}`,
        expected: vocabulary,
        actual: code
      });
    }
  }
}

function validateRowVocabulary(section, row, vocabularies, origin, findings) {
  const columns = Array.isArray(section?.columns) ? section.columns : [];
  const values = Array.isArray(row?.values) ? row.values : [];
  const statusVocabulary = Array.isArray(vocabularies?.status) ? vocabularies.status : [];
  const evidenceVocabulary = Array.isArray(vocabularies?.evidence)
    ? vocabularies.evidence
    : [];
  const accessVocabulary = Array.isArray(vocabularies?.access) ? vocabularies.access : [];

  const statusIndex = columns.indexOf('Status');
  if (statusIndex !== -1 && !statusVocabulary.includes(values[statusIndex])) {
    findings.push({
      code: `${origin}.invalid_status`,
      path: row.id,
      message: `Unknown status ${values[statusIndex]}`,
      expected: statusVocabulary,
      actual: values[statusIndex]
    });
  }

  const evidenceIndex = columns.indexOf('Minimum evidence');
  if (evidenceIndex !== -1) {
    validateCodeList(values[evidenceIndex], evidenceVocabulary, origin, row.id, findings);
  }

  const accessIndex = columns.indexOf('Access');
  if (accessIndex !== -1 && !accessVocabulary.includes(values[accessIndex])) {
    findings.push({
      code: `${origin}.invalid_access`,
      path: row.id,
      message: `Unknown access class ${values[accessIndex]}`,
      expected: accessVocabulary,
      actual: values[accessIndex]
    });
  }
}

function validatePassClosure(section, row, findings) {
  const columns = Array.isArray(section?.columns) ? section.columns : [];
  const statusIndex = columns.indexOf('Status');
  if (statusIndex === -1 || row.values[statusIndex] !== 'PASS') return;

  const evidence = row.closureEvidence;
  if (!evidence || typeof evidence !== 'object') return;
  for (const property of [
    'mobileImplementationRefs',
    'testIds',
    'iosEvidence',
    'androidEvidence'
  ]) {
    if (!Array.isArray(evidence[property]) || evidence[property].length === 0) {
      findings.push({
        code: 'ledger.incomplete_pass_evidence',
        path: `${row.id}.closureEvidence.${property}`,
        message: `PASS requires at least one ${property} entry`
      });
    }
  }
  for (const property of ['owner', 'sourceLockResult']) {
    if (typeof evidence[property] !== 'string' || evidence[property].length === 0) {
      findings.push({
        code: 'ledger.incomplete_pass_evidence',
        path: `${row.id}.closureEvidence.${property}`,
        message: `PASS requires a non-empty ${property}`
      });
    }
  }
}

function validateDeferralClosure(section, row, findings) {
  const columns = Array.isArray(section?.columns) ? section.columns : [];
  const statusIndex = columns.indexOf('Status');
  if (statusIndex === -1 || row.values[statusIndex] !== 'DEF-A') return;

  const evidence = row.closureEvidence;
  if (!evidence || typeof evidence !== 'object') return;
  for (const property of [
    'mobileImplementationRefs',
    'testIds',
    'iosEvidence',
    'androidEvidence',
    'deviationDecisionRefs'
  ]) {
    if (!Array.isArray(evidence[property]) || evidence[property].length === 0) {
      findings.push({
        code: 'ledger.incomplete_deferral_evidence',
        path: `${row.id}.closureEvidence.${property}`,
        message: `DEF-A requires at least one ${property} entry`
      });
    }
  }
  for (const property of ['owner', 'sourceLockResult']) {
    if (typeof evidence[property] !== 'string' || evidence[property].length === 0) {
      findings.push({
        code: 'ledger.incomplete_deferral_evidence',
        path: `${row.id}.closureEvidence.${property}`,
        message: `DEF-A requires a non-empty ${property}`
      });
    }
  }
}

function closedStatus(section, row) {
  const columns = Array.isArray(section?.columns) ? section.columns : [];
  const statusIndex = columns.indexOf('Status');
  if (statusIndex === -1 || !Array.isArray(row?.values)) return null;
  const status = row.values[statusIndex];
  return status === 'PASS' || status === 'DEF-A' ? status : null;
}

function intermediateStatus(section, row) {
  const columns = Array.isArray(section?.columns) ? section.columns : [];
  const statusIndex = columns.indexOf('Status');
  if (statusIndex === -1 || !Array.isArray(row?.values)) return null;
  const status = row.values[statusIndex];
  return status === 'IMP' || status === 'VI' || status === 'VA' ? status : null;
}

function isNormalizedRepositoryFileReference(reference) {
  return (
    typeof reference === 'string' &&
    reference.length > 0 &&
    !reference.includes('\0') &&
    !reference.includes('\\') &&
    !isAbsolute(reference) &&
    normalize(reference) === reference &&
    reference !== '.' &&
    !reference.split('/').includes('..')
  );
}

async function validateRegularFileReference(
  reference,
  repositoryRootPath,
  repositoryRootRealPath,
  findingPath,
  findings
) {
  if (!isNormalizedRepositoryFileReference(reference)) {
    findings.push({
      code: 'ledger.invalid_closure_ref',
      path: findingPath,
      message: 'Closure reference must be a normalized repository-relative file path',
      actual: reference
    });
    return false;
  }

  const candidatePath = resolve(repositoryRootPath, reference);
  let candidateRealPath;
  let componentPath = repositoryRootPath;
  const components = reference.split('/');
  for (let index = 0; index < components.length; index += 1) {
    componentPath = resolve(componentPath, components[index]);
    let componentStat;
    try {
      componentStat = await lstat(componentPath);
    } catch (error) {
      findings.push({
        code: 'ledger.missing_closure_ref',
        path: findingPath,
        message: 'Closure reference and every parent component must exist at verification time',
        actual: reference
      });
      return false;
    }
    const finalComponent = index === components.length - 1;
    if (
      componentStat.isSymbolicLink() ||
      (finalComponent ? !componentStat.isFile() : !componentStat.isDirectory())
    ) {
      findings.push({
        code: 'ledger.non_file_closure_ref',
        path: findingPath,
        message: 'Closure reference must have non-symlink directory parents and a regular-file target',
        actual: reference
      });
      return false;
    }
  }

  try {
    candidateRealPath = await realpath(candidatePath);
  } catch (error) {
    findings.push({
      code: 'ledger.missing_closure_ref',
      path: findingPath,
      message: 'Closure reference must resolve at verification time',
      actual: reference
    });
    return false;
  }
  if (
    candidateRealPath !== repositoryRootRealPath &&
    !candidateRealPath.startsWith(`${repositoryRootRealPath}${sep}`)
  ) {
    findings.push({
      code: 'ledger.outside_closure_ref',
      path: findingPath,
      message: 'Closure reference resolves outside the repository',
      actual: reference
    });
    return false;
  }
  return true;
}

async function collectGovernedTestFiles(repositoryRootPath) {
  const files = [];

  async function walk(directoryPath) {
    let entries;
    try {
      entries = await readdir(directoryPath, { withFileTypes: true });
    } catch (error) {
      if (error?.code === 'ENOENT') return;
      throw error;
    }
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const entryPath = resolve(directoryPath, entry.name);
      if (entry.isDirectory()) {
        await walk(entryPath);
      } else if (entry.isFile() && governedTestExtensions.has(extname(entry.name))) {
        files.push(entryPath);
      }
    }
  }

  for (const rootName of governedTestRoots) {
    const rootPath = resolve(repositoryRootPath, rootName);
    try {
      const rootStat = await lstat(rootPath);
      if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) continue;
    } catch (error) {
      if (error?.code === 'ENOENT') continue;
      throw error;
    }
    await walk(rootPath);
  }
  return files.sort();
}

async function validateClosureArtifactReferences(
  ledger,
  repositoryRootPath,
  sourceLockFilePath,
  sourceLockVerifier,
  findings
) {
  const closedRows = [];
  const intermediateRows = [];
  for (const section of Array.isArray(ledger?.sections) ? ledger.sections : []) {
    for (const row of Array.isArray(section?.rows) ? section.rows : []) {
      const status = closedStatus(section, row);
      if (status) closedRows.push({ row, status });
      const intermediate = intermediateStatus(section, row);
      if (intermediate) intermediateRows.push({ row, status: intermediate });
    }
  }

  for (const { row, status } of intermediateRows) {
    findings.push({
      code: 'ledger.intermediate_semantic_evidence_gate_unimplemented',
      path: `${row.id}.closureEvidence`,
      message:
        'IMP, VI, and VA remain blocked until versioned status-specific evidence-manifest and CI-result validation is implemented',
      actual: status
    });
  }
  if (closedRows.length === 0) return;

  for (const { row, status } of closedRows) {
    findings.push({
      code: 'ledger.semantic_evidence_gate_unimplemented',
      path: `${row.id}.closureEvidence`,
      message:
        'PASS and DEF-A remain blocked until versioned evidence-manifest and CI-result validation is implemented',
      actual: status
    });
  }

  const repositoryRootRealPath = await realpath(repositoryRootPath);
  const testFiles = await collectGovernedTestFiles(repositoryRootPath);
  const testContents = await Promise.all(
    testFiles.map(async (filePath) => ({ filePath, contents: await readFile(filePath, 'utf8') }))
  );

  for (const { row } of closedRows) {
    const evidence = row.closureEvidence ?? {};
    for (const property of ['mobileImplementationRefs', 'iosEvidence', 'androidEvidence']) {
      const references = Array.isArray(evidence[property]) ? evidence[property] : [];
      for (let index = 0; index < references.length; index += 1) {
        const reference = references[index];
        const findingPath = `${row.id}.closureEvidence.${property}[${index}]`;
        if (property === 'iosEvidence' && !evidenceManifestPatterns.ios.test(reference)) {
          findings.push({
            code: 'ledger.invalid_platform_evidence_ref',
            path: findingPath,
            message: 'iOS evidence must reference its hydrated artifact manifest',
            actual: reference
          });
        }
        if (property === 'androidEvidence' && !evidenceManifestPatterns.android.test(reference)) {
          findings.push({
            code: 'ledger.invalid_platform_evidence_ref',
            path: findingPath,
            message: 'Android evidence must reference its hydrated artifact manifest',
            actual: reference
          });
        }
        await validateRegularFileReference(
          reference,
          repositoryRootPath,
          repositoryRootRealPath,
          findingPath,
          findings
        );
      }
    }

    const iosReferences = new Set(Array.isArray(evidence.iosEvidence) ? evidence.iosEvidence : []);
    for (const reference of Array.isArray(evidence.androidEvidence)
      ? evidence.androidEvidence
      : []) {
      if (iosReferences.has(reference)) {
        findings.push({
          code: 'ledger.cross_platform_evidence_reuse',
          path: `${row.id}.closureEvidence.androidEvidence`,
          message: 'iOS and Android closure evidence must use separate platform manifests',
          actual: reference
        });
      }
    }

    for (let index = 0; index < (Array.isArray(evidence.testIds) ? evidence.testIds.length : 0); index += 1) {
      const testId = evidence.testIds[index];
      const findingPath = `${row.id}.closureEvidence.testIds[${index}]`;
      if (typeof testId !== 'string' || !closureTestIdPattern.test(testId)) {
        findings.push({
          code: 'ledger.invalid_test_id',
          path: findingPath,
          message: 'Closure test ID does not match the governed requirement-test grammar',
          actual: testId
        });
        continue;
      }
      if (!testId.startsWith(`${row.id}-`)) {
        findings.push({
          code: 'ledger.mismatched_test_id',
          path: findingPath,
          message: 'Closure test ID must be namespaced to the row it closes',
          expected: `${row.id}-...`,
          actual: testId
        });
        continue;
      }
      const escapedTestId = testId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const exactTestIdPattern = new RegExp(
        `(^|[^A-Za-z0-9_-])${escapedTestId}(?![A-Za-z0-9_-])`,
        'g'
      );
      let occurrenceCount = 0;
      for (const { contents } of testContents) {
        occurrenceCount += contents.match(exactTestIdPattern)?.length ?? 0;
      }
      if (occurrenceCount !== 1) {
        findings.push({
          code: 'ledger.unverified_test_id',
          path: findingPath,
          message: 'Closure test ID must occur exactly once under a governed test root',
          expected: 1,
          actual: occurrenceCount
        });
      }
    }

    if (evidence.sourceLockResult !== 'source-lock.json') {
      findings.push({
        code: 'ledger.invalid_source_lock_result',
        path: `${row.id}.closureEvidence.sourceLockResult`,
        message: 'Closed rows must identify the verified repository source-lock.json',
        expected: 'source-lock.json',
        actual: evidence.sourceLockResult
      });
    }
  }

  try {
    const [expectedLockFilePath, expectedLockBytes] = await Promise.all([
      realpath(sourceLockFilePath),
      readFile(sourceLockFilePath)
    ]);
    const expectedLockSha256 = createHash('sha256')
      .update(expectedLockBytes)
      .digest('hex');
    const sourceLockResult = await sourceLockVerifier({ lockFilePath: sourceLockFilePath });
    if (
      sourceLockResult?.ok !== true ||
      sourceLockResult?.sourceLockVerified !== true ||
      sourceLockResult?.fullVerificationStatus !== 'PASS' ||
      sourceLockResult?.inputMode !== 'canonical-file' ||
      sourceLockResult?.lockFilePath !== expectedLockFilePath ||
      sourceLockResult?.lockFileSha256 !== expectedLockSha256
    ) {
      throw new TypeError(
        'source-lock verifier did not return a canonical file-bound PASS result'
      );
    }
  } catch (error) {
    findings.push({
      code: 'ledger.source_lock_verification_failed',
      path: 'source-lock.json',
      message: 'PASS or DEF-A requires a current successful immutable source-lock verification',
      actual: error instanceof Error ? error.message : String(error)
    });
  }
}

async function validateDecisionReferences(ledger, repositoryRootPath, findings) {
  const sections = Array.isArray(ledger?.sections) ? ledger.sections : [];
  const rootRealPath = await realpath(repositoryRootPath);
  const acceptedStatusPattern = /^- Status: Accepted(?:\b[^\r\n]*)?$/gm;
  const statusLinePattern = /^- Status: [^\r\n]+$/gm;
  const affectedLedgerLinePattern = /^- Affected ledger: ([^\r\n]+)$/gm;
  const authorizedDeferralsLinePattern = /^- Authorized deferrals: ([^\r\n]+)$/gm;
  const actualLedgerIds = new Set(
    (Array.isArray(ledger?.sections) ? ledger.sections : []).flatMap((section) =>
      (Array.isArray(section?.rows) ? section.rows : []).map((row) => row?.id)
    )
  );
  const referenceCache = new Map();

  for (const section of sections) {
    const rows = Array.isArray(section?.rows) ? section.rows : [];
    for (const row of rows) {
      const statusIndex = Array.isArray(section?.columns) ? section.columns.indexOf('Status') : -1;
      const isDeferral = statusIndex !== -1 && row?.values?.[statusIndex] === 'DEF-A';
      const references = row?.closureEvidence?.deviationDecisionRefs;
      if (!Array.isArray(references)) continue;
      let hasExplicitDeferralAuthorization = false;
      for (const reference of references) {
        const findingPath = `${row.id}.closureEvidence.deviationDecisionRefs`;
        if (typeof reference !== 'string' || !adrReferencePattern.test(reference)) {
          findings.push({
            code: 'ledger.invalid_decision_ref',
            path: findingPath,
            message: 'Decision references must be repo-local docs/adr/ADR-NNN-slug.md paths',
            actual: reference
          });
          continue;
        }

        if (!referenceCache.has(reference)) {
          referenceCache.set(
            reference,
            (async () => {
              const candidatePath = resolve(repositoryRootPath, reference);
              let candidateRealPath;
              let contents;
              let componentPath = repositoryRootPath;
              const components = reference.split('/');
              try {
                for (let index = 0; index < components.length; index += 1) {
                  componentPath = resolve(componentPath, components[index]);
                  const componentStat = await lstat(componentPath);
                  const finalComponent = index === components.length - 1;
                  if (
                    componentStat.isSymbolicLink() ||
                    (finalComponent
                      ? !componentStat.isFile()
                      : !componentStat.isDirectory())
                  ) {
                    return { kind: 'non_file' };
                  }
                }
                [candidateRealPath, contents] = await Promise.all([
                  realpath(candidatePath),
                  readFile(candidatePath, 'utf8')
                ]);
              } catch (error) {
                if (error?.code === 'ENOENT') return { kind: 'missing' };
                throw error;
              }
              if (
                candidateRealPath !== rootRealPath &&
                !candidateRealPath.startsWith(`${rootRealPath}${sep}`)
              ) {
                return { kind: 'outside' };
              }
              const statusLines = contents.match(statusLinePattern) ?? [];
              const acceptedStatusLines = contents.match(acceptedStatusPattern) ?? [];
              if (statusLines.length !== 1 || acceptedStatusLines.length !== 1) {
                return { kind: 'unaccepted', statusLines };
              }
              const affectedLedgerMatches = [...contents.matchAll(affectedLedgerLinePattern)];
              if (affectedLedgerMatches.length !== 1) {
                return { kind: 'invalid_affected_ledger' };
              }
              const affectedLedgerIds = affectedLedgerMatches[0][1]
                .split(',')
                .map((value) => value.trim())
                .filter(Boolean);
              if (
                affectedLedgerIds.length === 0 ||
                new Set(affectedLedgerIds).size !== affectedLedgerIds.length ||
                affectedLedgerIds.some(
                  (id) => !ledgerIdPattern.test(id) || !actualLedgerIds.has(id)
                )
              ) {
                return { kind: 'invalid_affected_ledger' };
              }
              const authorizedDeferralMatches = [
                ...contents.matchAll(authorizedDeferralsLinePattern)
              ];
              let authorizedDeferralIds = null;
              if (authorizedDeferralMatches.length > 1) {
                return { kind: 'invalid_authorized_deferrals' };
              }
              if (authorizedDeferralMatches.length === 1) {
                authorizedDeferralIds = authorizedDeferralMatches[0][1]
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
            })()
          );
        }

        const result = await referenceCache.get(reference);
        if (result.kind === 'accepted') {
          if (!result.affectedLedgerIds.includes(row.id)) {
            findings.push({
              code: 'ledger.unmapped_decision_ref',
              path: findingPath,
              message: 'Decision reference must name this row in its Affected ledger line',
              actual: reference
            });
          } else if (
            isDeferral &&
            Array.isArray(result.authorizedDeferralIds) &&
            result.authorizedDeferralIds.includes(row.id)
          ) {
            hasExplicitDeferralAuthorization = true;
          }
          continue;
        }
        const findingsByKind = {
          missing: {
            code: 'ledger.missing_decision_ref',
            message: 'Decision reference does not exist'
          },
          outside: {
            code: 'ledger.invalid_decision_ref',
            message: 'Decision reference resolves outside the repository'
          },
          non_file: {
            code: 'ledger.invalid_decision_ref',
            message: 'Decision reference must be a non-symlink regular file'
          },
          unaccepted: {
            code: 'ledger.unaccepted_decision_ref',
            message: 'Decision reference must contain exactly one Accepted status line'
          },
          invalid_affected_ledger: {
            code: 'ledger.invalid_decision_ref',
            message: 'Accepted decision must contain exactly one valid Affected ledger line'
          },
          invalid_authorized_deferrals: {
            code: 'ledger.invalid_decision_ref',
            message: 'Authorized deferrals must be absent or contain exactly one valid ledger-ID line'
          }
        };
        findings.push({
          ...findingsByKind[result.kind],
          path: findingPath,
          actual: reference
        });
      }
      if (isDeferral && !hasExplicitDeferralAuthorization) {
        findings.push({
          code: 'ledger.unauthorized_deferral_ref',
          path: `${row.id}.closureEvidence.deviationDecisionRefs`,
          message: 'DEF-A requires at least one Accepted ADR that explicitly authorizes this row',
          actual: references
        });
      }
    }
  }
}

function compareVocabularies(ledger, markdown, schema, findings) {
  const schemaNames = {
    status: 'statusCode',
    evidence: 'evidenceCode',
    access: 'accessCode'
  };
  for (const name of Object.keys(schemaNames)) {
    const markdownValues = markdown.vocabularies[name];
    const ledgerValues = ledger?.vocabularies?.[name];
    const schemaValues = schema?.$defs?.[schemaNames[name]]?.enum;
    if (!sameValue(ledgerValues, markdownValues)) {
      findings.push({
        code: 'ledger.vocabulary_drift',
        path: `vocabularies.${name}`,
        message: `${name} vocabulary does not mirror Markdown`,
        expected: markdownValues,
        actual: ledgerValues
      });
    }
    if (!sameValue(schemaValues, markdownValues)) {
      findings.push({
        code: 'schema.vocabulary_drift',
        path: `$defs.${schemaNames[name]}.enum`,
        message: `${name} schema vocabulary does not mirror Markdown`,
        expected: markdownValues,
        actual: schemaValues
      });
    }
  }
}

function verifySemanticParity(ledger, markdown, schema, findings) {
  compareVocabularies(ledger, markdown, schema, findings);

  const ledgerSections = Array.isArray(ledger?.sections) ? ledger.sections : [];
  const markdownSections = Array.isArray(markdown?.sections) ? markdown.sections : [];
  const expectedKeys = sectionDefinitions.map((definition) => definition.key);
  const actualKeys = ledgerSections.map((section) => section?.key);
  if (!sameValue(actualKeys, expectedKeys)) {
    findings.push({
      code: 'ledger.section_order',
      path: 'sections',
      message: 'Ledger sections are missing, extra, duplicated, or out of order',
      expected: expectedKeys,
      actual: actualKeys
    });
  }

  const ledgerEntries = ledgerSections.flatMap((section) =>
    Array.isArray(section?.rows) ? section.rows : []
  );
  const markdownEntries = markdownSections.flatMap((section) => section.rows);
  addDuplicateFindings(ledgerEntries, 'ledger', findings);
  addDuplicateFindings(markdownEntries, 'markdown', findings);

  const ledgerIds = new Set(ledgerEntries.map((row) => row?.id));
  const markdownIds = new Set(markdownEntries.map((row) => row.id));
  for (const id of [...markdownIds].sort()) {
    if (!ledgerIds.has(id)) {
      findings.push({
        code: 'ledger.missing_id',
        path: id,
        message: `Markdown ledger ID ${id} is missing from JSON`
      });
    }
  }
  for (const id of [...ledgerIds].sort()) {
    if (!markdownIds.has(id)) {
      findings.push({
        code: 'ledger.extra_id',
        path: id,
        message: `JSON ledger ID ${id} is absent from Markdown`
      });
    }
  }

  const markdownSectionByKey = new Map(markdownSections.map((section) => [section.key, section]));
  for (const section of ledgerSections) {
    if (!section || typeof section !== 'object') continue;
    const definition = definitionByKey.get(section.key);
    if (!definition) {
      findings.push({
        code: 'ledger.extra_section',
        path: String(section.key),
        message: `Unknown ledger section ${section.key}`
      });
      continue;
    }
    const markdownSection = markdownSectionByKey.get(section.key);
    if (!markdownSection) continue;

    for (const [origin, candidate] of [
      ['ledger', section],
      ['markdown', markdownSection]
    ]) {
      if (candidate.heading !== definition.heading) {
        findings.push({
          code: `${origin}.heading_drift`,
          path: section.key,
          message: `Section heading does not match the governed heading`,
          expected: definition.heading,
          actual: candidate.heading
        });
      }
      if (!sameValue(candidate.columns, definition.columns)) {
        findings.push({
          code: `${origin}.columns_drift`,
          path: section.key,
          message: 'Section columns do not preserve the governed contract fields',
          expected: definition.columns,
          actual: candidate.columns
        });
      }
    }

    const ledgerRows = Array.isArray(section.rows) ? section.rows : [];
    const ledgerOrder = ledgerRows.map((row) => row?.id);
    const markdownOrder = markdownSection.rows.map((row) => row.id);
    if (!sameValue(ledgerOrder, markdownOrder)) {
      findings.push({
        code: 'ledger.row_order_drift',
        path: section.key,
        message: 'Row order does not mirror Markdown',
        expected: markdownOrder,
        actual: ledgerOrder
      });
    }

    const markdownRowsById = new Map(markdownSection.rows.map((row) => [row.id, row]));
    for (const row of ledgerRows) {
      if (!row || typeof row !== 'object') continue;
      if (!definition.idPattern.test(row.id ?? '')) {
        findings.push({
          code: 'ledger.id_category',
          path: String(row.id),
          message: `ID does not belong in section ${section.key}`
        });
      }
      if (!Array.isArray(row.values) || row.values.length !== definition.columns.length) {
        findings.push({
          code: 'ledger.value_count',
          path: String(row.id),
          message: 'Row value count does not match section columns',
          expected: definition.columns.length,
          actual: Array.isArray(row.values) ? row.values.length : null
        });
        continue;
      }

      validateRowVocabulary(section, row, ledger.vocabularies, 'ledger', findings);
      validatePassClosure(section, row, findings);
      validateDeferralClosure(section, row, findings);
      const markdownRow = markdownRowsById.get(row.id);
      if (markdownRow && !sameValue(row.values, markdownRow.values)) {
        findings.push({
          code: 'markdown.row_drift',
          path: row.id,
          message: 'JSON row values do not exactly mirror Markdown',
          expected: markdownRow.values,
          actual: row.values
        });
      }
    }

    for (const row of markdownSection.rows) {
      if (!definition.idPattern.test(row.id)) {
        findings.push({
          code: 'markdown.id_category',
          path: row.id,
          message: `ID does not belong in section ${section.key}`
        });
      }
      validateRowVocabulary(
        markdownSection,
        row,
        markdown.vocabularies,
        'markdown',
        findings
      );
    }
  }
}

export function validateLedgerSemanticMirror(ledger, markdown, schema) {
  const findings = [];
  verifySemanticParity(ledger, markdown, schema, findings);
  return findings;
}

async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, 'utf8'));
}

export async function verifyParityLedger({
  ledger,
  markdown,
  schema,
  ledgerFilePath = defaultPaths.ledgerFilePath,
  markdownFilePath = defaultPaths.markdownFilePath,
  schemaFilePath = defaultPaths.schemaFilePath,
  repositoryRootPath = repositoryRoot,
  sourceLockFilePath,
  sourceLockVerifier = verifySourceLock
} = {}) {
  const loadedLedger = ledger ?? (await readJson(ledgerFilePath));
  const loadedMarkdown = markdown ?? (await readFile(markdownFilePath, 'utf8'));
  const loadedSchema = schema ?? (await readJson(schemaFilePath));

  const findings = validateLedgerSchema(loadedLedger, loadedSchema);
  const parsedMarkdown = parseMarkdownLedger(loadedMarkdown);
  findings.push(...parsedMarkdown.findings);
  verifySemanticParity(loadedLedger, parsedMarkdown, loadedSchema, findings);
  await validateDecisionReferences(loadedLedger, repositoryRootPath, findings);
  await validateClosureArtifactReferences(
    loadedLedger,
    repositoryRootPath,
    sourceLockFilePath ?? resolve(repositoryRootPath, 'source-lock.json'),
    sourceLockVerifier,
    findings
  );

  if (findings.length > 0) {
    throw new ParityLedgerValidationError(findings);
  }

  return {
    ok: true,
    version: loadedLedger.version,
    sectionCount: loadedLedger.sections.length,
    rowCount: loadedLedger.sections.reduce((count, section) => count + section.rows.length, 0)
  };
}

function parseArguments(argv) {
  const options = { ...defaultPaths, json: false };
  const pathArguments = {
    '--ledger': 'ledgerFilePath',
    '--markdown': 'markdownFilePath',
    '--schema': 'schemaFilePath'
  };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--json') {
      options.json = true;
    } else if (Object.hasOwn(pathArguments, argument)) {
      const value = argv[index + 1];
      if (!value) throw new TypeError(`${argument} requires a path`);
      options[pathArguments[argument]] = resolve(value);
      index += 1;
    } else {
      throw new TypeError(`Unknown argument: ${argument}`);
    }
  }
  return options;
}

async function main() {
  const options = parseArguments(process.argv.slice(2));
  try {
    const result = await verifyParityLedger(options);
    if (options.json) {
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    } else {
      process.stdout.write(
        `PASS parity ledger: ${result.rowCount} row(s) across ${result.sectionCount} section(s)\n`
      );
    }
  } catch (error) {
    if (error instanceof ParityLedgerValidationError) {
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
