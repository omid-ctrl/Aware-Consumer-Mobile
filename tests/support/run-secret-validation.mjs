#!/usr/bin/env node

import { resolve } from 'node:path';

import { validateRepositorySecrets } from '../../scripts/security/secret-validation.mjs';

const findings = await validateRepositorySecrets({ repositoryRoot: resolve(process.argv[2]) });
process.stdout.write(`${JSON.stringify({ ok: findings.length === 0, findings })}\n`);
process.exitCode = findings.length === 0 ? 0 : 1;
