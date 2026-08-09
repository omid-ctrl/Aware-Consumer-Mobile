# Architecture Decision Records

ADRs are immutable decision history. A later change supersedes an earlier ADR; it does not silently rewrite the reason the earlier decision was made.

| ADR | Decision | Status |
| --- | --- | --- |
| ADR-001 | Expo, React Native, platform, and toolchain baseline | Accepted; isolated CLI baseline prepared, native platform and account proof blocked |
| ADR-002 | Bounded-slot Keychain/Keystore-backed Supabase session storage | Accepted architectural decision; implementation/device evidence pending |
| ADR-003 | Query cache, persistence, and offline mutation policy | Accepted |
| ADR-004 | SVG, icon, image, font, and asset-provenance pipeline | Accepted |
| ADR-005 | Authentication providers and native callback policy | Proposed; operator/provider approval and configuration blocked |
| ADR-006 | Fixture-backed features, unsupported ranking scopes, and push | Proposed; product-owner approval blocked |
| ADR-007 | Backend hardening ownership and staging contract | Accepted boundary; external owner/authorization blocked |
| ADR-008 | Navigation, Search, Tracking, and anonymous access | Proposed; product approval and anonymous contracts blocked |
| ADR-009 | Analytics consent and crash diagnostics | Accepted privacy-safe default; external privacy owner/legal inputs blocked |
| ADR-010 | OS/device/tablet and store-positioning baseline | Proposed; operator, store-owner, and legal approval blocked |
| ADR-011 | Immutable-source provisioning for trusted CI | Proposed; operator authorization and trusted source provisioning blocked |
| ADR-012 | Autonomous implementation with external blockers deferred | Accepted; explicit operator direction |

`Owners` records responsibility, not approval provenance. A Proposed ADR is not binding until its named approval dependency is explicitly resolved. Acceptance of an ADR does not convert an external dependency into a passing gate. `docs/phase0-baseline.json` remains the preparation and blocker-inventory authority; `docs/phase0-exit.json` plus `scripts/verify-phase0-exit.mjs` are the separate Phase 0 exit-gate authority.

ADR-011 is a proposed post-commit CI/evidence decision. It does not expand the current `P0-EXIT-004` Phase 0 decision inventory, authorize source access or provisioning, or convert the portable immutable-source lane from `BLOCKED` to `PASS`.

ADR-012 changes work sequencing only. It permits dependency-independent implementation while Phase 0 remains truthfully blocked; it does not accept another ADR, close an external blocker, advance a parity row, or authorize a release action.
