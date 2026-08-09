#!/usr/bin/env node

const blockers = [
  {
    id: 'PH1-EXIT-001',
    kind: 'PRODUCTION_CONFIGURATION_REQUIRED',
    owner: 'operator',
    detail:
      'Operator-owned production identity, approved public configuration, and every release gate remain unresolved.',
  },
  {
    id: 'PH1-EXIT-002',
    kind: 'IOS_DEVELOPMENT_BUILD_EVIDENCE_REQUIRED',
    owner: 'platform-operator',
    detail:
      'A configured iOS simulator or physical-device development build has not been executed and attested.',
  },
  {
    id: 'PH1-EXIT-003',
    kind: 'ANDROID_DEVELOPMENT_BUILD_EVIDENCE_REQUIRED',
    owner: 'platform-operator',
    detail:
      'Android SDK license acceptance and an API 36 development build have not been executed and attested.',
  },
  {
    id: 'PH1-EXIT-004',
    kind: 'HOSTED_FOUNDATION_CI_EVIDENCE_REQUIRED',
    owner: 'repository-operator',
    detail:
      'A dedicated Phase 1 foundation workflow and hosted run evidence are not yet available.',
  },
  {
    id: 'PH1-EXIT-005',
    kind: 'DEPENDENCY_ADVISORY_DISPOSITION_REQUIRED',
    owner: 'security-owner',
    detail:
      'Current Expo build-tool advisories require an upstream patch or an explicitly reviewed, expiring release exception.',
  },
];

const report = {
  schemaVersion: 1,
  evaluatedAt: new Date().toISOString(),
  artifactValid: true,
  foundationChecksArePhase1Evidence: false,
  phase1Ready: false,
  status: 'BLOCKED',
  blockers,
};

process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
process.exitCode = 1;
