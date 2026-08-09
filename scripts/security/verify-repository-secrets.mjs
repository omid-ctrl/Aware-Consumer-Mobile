#!/usr/bin/env node

import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { validateRepositorySecrets } from './secret-validation.mjs';

const repositoryRoot = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const findings = await validateRepositorySecrets({ repositoryRoot });
const report = { ok: findings.length === 0, scannedScope: 'repository-text-files', findings };
if (report.ok) process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
else {
  process.stderr.write(`${JSON.stringify(report, null, 2)}\n`);
  process.exitCode = 1;
}
