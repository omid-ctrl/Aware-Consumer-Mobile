# Dependency audit disposition

Date: 2026-08-09

The exact scaffold lock currently produces 23 propagated npm audit entries: 15 high and 8 moderate. Those entries reduce to three root advisories in two transitive packages:

- `image-size@1.2.1`, pulled by Metro, has two high-severity denial-of-service advisories in optional image parsers. Metro uses it during asset inspection at build time.
- `uuid@7.0.3`, pulled through Expo config plugins and `xcode@3.0.1`, has one moderate buffer-bounds advisory affecting UUID versions that the observed `xcode` call path does not use.

No safe compatible lockfile update is currently available. `npm audit fix` leaves the findings in place, while the force suggestions would downgrade Expo 57, React Native 0.86, Reanimated, Worklets, or the React Native Testing Library to incompatible lines. No force fix or unsupported override is authorized.

This is not a release exception. The machine baseline is `PROPOSED_BLOCKED`, expires for re-review on 2026-09-09, and keeps Phase 1/release readiness blocked until either:

1. the supported Expo/Metro/config-plugin dependency line ships a compatible fix and the lockfile is regenerated and reverified; or
2. the security owner explicitly approves a narrower, expiring build-tool exception with trusted-input controls and release-artifact scanning.

Every dependency or advisory change must update `dependency-audit-baseline.json` through review. The validator rejects new root advisories, critical findings, lock drift, missing known advisories, or package-version drift. Runtime binary/source-map exclusion still requires separate release-artifact evidence; this preparation record does not prove that a future binary is clean.
