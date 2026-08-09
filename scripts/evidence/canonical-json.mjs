import { readFile } from 'node:fs/promises';
import { TextDecoder } from 'node:util';

export class EvidenceJsonError extends Error {
  constructor(code, path, message) {
    super(message);
    this.name = 'EvidenceJsonError';
    this.code = code;
    this.path = path;
  }
}

function jsonPath(parent, property) {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(property)
    ? `${parent}.${property}`
    : `${parent}[${JSON.stringify(property)}]`;
}

export function parseStrictJson(source, label = '$') {
  if (typeof source !== 'string') {
    throw new EvidenceJsonError('evidence.json_type', label, 'JSON source must be a string');
  }
  if (source.charCodeAt(0) === 0xfeff) {
    throw new EvidenceJsonError(
      'evidence.json_bom',
      label,
      'Evidence JSON must not contain a byte-order mark'
    );
  }

  let offset = 0;

  function fail(code, path, message) {
    throw new EvidenceJsonError(code, path, `${message} at byte ${offset}`);
  }

  function skipWhitespace() {
    while (offset < source.length && /[\t\n\r ]/.test(source[offset])) offset += 1;
  }

  function parseString(path) {
    const start = offset;
    if (source[offset] !== '"') fail('evidence.json_syntax', path, 'Expected a JSON string');
    offset += 1;
    while (offset < source.length) {
      const character = source[offset];
      if (character === '"') {
        offset += 1;
        try {
          return JSON.parse(source.slice(start, offset));
        } catch (error) {
          fail('evidence.json_syntax', path, 'Invalid JSON string');
        }
      }
      if (character === '\\') {
        offset += 1;
        if (offset >= source.length) fail('evidence.json_syntax', path, 'Unterminated escape');
        const escaped = source[offset];
        if (escaped === 'u') {
          const hex = source.slice(offset + 1, offset + 5);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) {
            fail('evidence.json_syntax', path, 'Invalid Unicode escape');
          }
          offset += 5;
          continue;
        }
        if (!/["\\/bfnrt]/.test(escaped)) {
          fail('evidence.json_syntax', path, 'Invalid JSON escape');
        }
        offset += 1;
        continue;
      }
      if (character.charCodeAt(0) < 0x20) {
        fail('evidence.json_syntax', path, 'Unescaped control character');
      }
      offset += 1;
    }
    fail('evidence.json_syntax', path, 'Unterminated JSON string');
  }

  function parseNumber(path) {
    const remaining = source.slice(offset);
    const match = /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/.exec(remaining);
    if (!match) fail('evidence.json_syntax', path, 'Invalid JSON number');
    offset += match[0].length;
    const value = Number(match[0]);
    if (!Number.isFinite(value)) fail('evidence.json_number', path, 'JSON number is not finite');
    return value;
  }

  function parseArray(path) {
    const values = [];
    offset += 1;
    skipWhitespace();
    if (source[offset] === ']') {
      offset += 1;
      return values;
    }
    let index = 0;
    while (offset < source.length) {
      values.push(parseValue(`${path}[${index}]`));
      index += 1;
      skipWhitespace();
      if (source[offset] === ']') {
        offset += 1;
        return values;
      }
      if (source[offset] !== ',') fail('evidence.json_syntax', path, 'Expected comma in array');
      offset += 1;
      skipWhitespace();
    }
    fail('evidence.json_syntax', path, 'Unterminated JSON array');
  }

  function parseObject(path) {
    const value = {};
    const keys = new Set();
    offset += 1;
    skipWhitespace();
    if (source[offset] === '}') {
      offset += 1;
      return value;
    }
    while (offset < source.length) {
      if (source[offset] !== '"') fail('evidence.json_syntax', path, 'Expected object key');
      const key = parseString(path);
      const propertyPath = jsonPath(path, key);
      if (keys.has(key)) {
        throw new EvidenceJsonError(
          'evidence.duplicate_json_key',
          propertyPath,
          `Duplicate JSON object key ${JSON.stringify(key)}`
        );
      }
      keys.add(key);
      skipWhitespace();
      if (source[offset] !== ':') fail('evidence.json_syntax', propertyPath, 'Expected colon');
      offset += 1;
      Object.defineProperty(value, key, {
        value: parseValue(propertyPath),
        enumerable: true,
        configurable: true,
        writable: true
      });
      skipWhitespace();
      if (source[offset] === '}') {
        offset += 1;
        return value;
      }
      if (source[offset] !== ',') fail('evidence.json_syntax', path, 'Expected comma in object');
      offset += 1;
      skipWhitespace();
    }
    fail('evidence.json_syntax', path, 'Unterminated JSON object');
  }

  function parseValue(path) {
    skipWhitespace();
    const character = source[offset];
    if (character === '{') return parseObject(path);
    if (character === '[') return parseArray(path);
    if (character === '"') return parseString(path);
    if (character === '-' || /[0-9]/.test(character ?? '')) return parseNumber(path);
    for (const [token, value] of [
      ['true', true],
      ['false', false],
      ['null', null]
    ]) {
      if (source.startsWith(token, offset)) {
        offset += token.length;
        return value;
      }
    }
    fail('evidence.json_syntax', path, 'Unexpected JSON token');
  }

  const result = parseValue(label);
  skipWhitespace();
  if (offset !== source.length) {
    fail('evidence.json_syntax', label, 'Unexpected content after JSON value');
  }
  return result;
}

export function canonicalizeJson(value, path = '$') {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') {
    return JSON.stringify(value);
  }
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) {
      throw new EvidenceJsonError(
        'evidence.non_integer_number',
        path,
        'Canonical evidence JSON permits JSON-safe integers only'
      );
    }
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item, index) => canonicalizeJson(item, `${path}[${index}]`)).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    const entries = Object.keys(value)
      .sort((left, right) => {
        const leftPoints = [...left].map((character) => character.codePointAt(0));
        const rightPoints = [...right].map((character) => character.codePointAt(0));
        for (let index = 0; index < Math.min(leftPoints.length, rightPoints.length); index += 1) {
          if (leftPoints[index] !== rightPoints[index]) {
            return leftPoints[index] - rightPoints[index];
          }
        }
        return leftPoints.length - rightPoints.length;
      })
      .map(
        (key) =>
          `${JSON.stringify(key)}:${canonicalizeJson(value[key], jsonPath(path, key))}`
      );
    return `{${entries.join(',')}}`;
  }
  throw new EvidenceJsonError(
    'evidence.unsupported_json_value',
    path,
    `Unsupported JSON value type ${typeof value}`
  );
}

export function serializeCanonicalJson(value) {
  return `${canonicalizeJson(value)}\n`;
}

export async function readStrictJson(filePath) {
  const bytes = await readFile(filePath);
  let source;
  try {
    source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch (error) {
    throw new EvidenceJsonError(
      'evidence.invalid_utf8',
      filePath,
      'Evidence JSON must contain valid UTF-8 bytes'
    );
  }
  return { bytes, source, value: parseStrictJson(source, filePath) };
}

export async function readCanonicalJson(filePath) {
  const { bytes, source, value } = await readStrictJson(filePath);
  const canonical = serializeCanonicalJson(value);
  if (!bytes.equals(Buffer.from(canonical, 'utf8'))) {
    throw new EvidenceJsonError(
      'evidence.noncanonical_json',
      filePath,
      'Evidence JSON bytes do not match AWARE-CANONICAL-JSON-1'
    );
  }
  return { bytes, source, value };
}
