#!/usr/bin/env node

import { resolve } from 'node:path';

import { validateScaffoldAssets } from '../../scripts/security/asset-validation.mjs';

const repositoryRoot = resolve(process.argv[2]);
const report = await validateScaffoldAssets({
  repositoryRoot,
  manifestPath: resolve(repositoryRoot, 'docs/provenance/scaffold-assets.json'),
});
process.stdout.write(`${JSON.stringify(report)}\n`);
process.exitCode = report.ok ? 0 : 1;
