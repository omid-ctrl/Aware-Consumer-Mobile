#!/usr/bin/env node

import { resolve } from 'node:path';

import { validateClientBoundaries } from '../../scripts/security/client-boundary-validation.mjs';

const findings = await validateClientBoundaries({ repositoryRoot: resolve(process.argv[2]) });
process.stdout.write(`${JSON.stringify({ ok: findings.length === 0, findings })}\n`);
process.exitCode = findings.length === 0 ? 0 : 1;
