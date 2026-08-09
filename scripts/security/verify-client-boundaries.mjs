#!/usr/bin/env node

import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { validateClientBoundaries } from './client-boundary-validation.mjs';

const repositoryRoot = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const findings = await validateClientBoundaries({ repositoryRoot });

if (findings.length > 0) {
  process.stderr.write(`${JSON.stringify({ ok: false, findings }, null, 2)}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`${JSON.stringify({ ok: true, scannedRoot: 'src' }, null, 2)}\n`);
}
