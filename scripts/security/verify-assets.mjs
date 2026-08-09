#!/usr/bin/env node

import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { validateScaffoldAssets } from './asset-validation.mjs';

if (process.argv.length !== 2) {
  process.stderr.write('verify-assets does not accept path overrides\n');
  process.exit(2);
}

const repositoryRoot = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const report = await validateScaffoldAssets({
  repositoryRoot,
  manifestPath: resolve(repositoryRoot, 'docs/provenance/scaffold-assets.json'),
});
const output = `${JSON.stringify(report, null, 2)}\n`;
if (report.ok) process.stdout.write(output);
else {
  process.stderr.write(output);
  process.exitCode = 1;
}
