#!/usr/bin/env node

import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const baselinePath = resolve(repositoryRoot, 'docs/security/dependency-audit-baseline.json');
const packageLockPath = resolve(repositoryRoot, 'package-lock.json');

const [baselineBytes, packageLockBytes] = await Promise.all([
  readFile(baselinePath),
  readFile(packageLockPath),
]);
const baseline = JSON.parse(baselineBytes.toString('utf8'));
const packageLock = JSON.parse(packageLockBytes.toString('utf8'));
const findings = [];

const packageLockSha256 = createHash('sha256').update(packageLockBytes).digest('hex');
if (baseline.packageLockSha256 !== packageLockSha256) {
  findings.push({
    code: 'dependency_audit.package_lock_drift',
    expected: baseline.packageLockSha256,
    actual: packageLockSha256,
  });
}

if (baseline.status !== 'PROPOSED_BLOCKED') {
  findings.push({
    code: 'dependency_audit.status_invalid',
    expected: 'PROPOSED_BLOCKED',
    actual: baseline.status,
  });
}

for (const [name, expectedVersion] of Object.entries(baseline.packages ?? {})) {
  const actualVersion = packageLock.packages?.[`node_modules/${name}`]?.version;
  if (actualVersion !== expectedVersion) {
    findings.push({
      code: 'dependency_audit.package_version_drift',
      package: name,
      expected: expectedVersion,
      actual: actualVersion ?? null,
    });
  }
}

const auditRun = spawnSync('npm', ['audit', '--json', '--package-lock-only'], {
  cwd: repositoryRoot,
  encoding: 'utf8',
  maxBuffer: 16 * 1024 * 1024,
});

let audit;
try {
  audit = JSON.parse(auditRun.stdout);
} catch {
  findings.push({
    code: 'dependency_audit.output_invalid',
    exitCode: auditRun.status,
    stderr: auditRun.stderr.trim().slice(0, 500),
  });
}

if (auditRun.error || ![0, 1].includes(auditRun.status ?? -1)) {
  findings.push({
    code: 'dependency_audit.command_failed',
    exitCode: auditRun.status,
    error: auditRun.error?.message ?? null,
    stderr: auditRun.stderr.trim().slice(0, 500),
  });
}

const actualAdvisories = new Map();
if (audit) {
  for (const vulnerability of Object.values(audit.vulnerabilities ?? {})) {
    for (const via of vulnerability.via ?? []) {
      if (typeof via !== 'object' || via === null || typeof via.url !== 'string') continue;
      actualAdvisories.set(via.url, {
        id: via.source,
        package: via.name,
        severity: via.severity,
        url: via.url,
      });
    }
  }
}

const expectedAdvisories = new Map(
  (baseline.advisories ?? []).map((advisory) => [advisory.url, advisory])
);
for (const [url, advisory] of actualAdvisories) {
  const expected = expectedAdvisories.get(url);
  if (
    !expected ||
    expected.id !== advisory.id ||
    expected.package !== advisory.package ||
    expected.severity !== advisory.severity
  ) {
    findings.push({ code: 'dependency_audit.new_or_changed_advisory', advisory });
  }
}
for (const [url, advisory] of expectedAdvisories) {
  if (!actualAdvisories.has(url)) {
    findings.push({ code: 'dependency_audit.expected_advisory_missing', advisory });
  }
}

const auditCounts = audit?.metadata?.vulnerabilities ?? null;
if (!auditCounts || auditCounts.critical !== 0) {
  findings.push({
    code: 'dependency_audit.critical_findings_present_or_unknown',
    critical: auditCounts?.critical ?? null,
  });
}

const report = {
  ok: findings.length === 0,
  checkedAt: new Date().toISOString(),
  status: findings.length === 0 ? 'BLOCKED' : 'INVALID',
  releaseDependencyReady: false,
  baselineStatus: baseline.status,
  reviewBy: baseline.reviewBy,
  packageLockSha256,
  auditCounts,
  rootAdvisoryCount: actualAdvisories.size,
  findings,
};

const output = `${JSON.stringify(report, null, 2)}\n`;
if (findings.length === 0) {
  process.stdout.write(output);
} else {
  process.stderr.write(output);
  process.exitCode = 1;
}
