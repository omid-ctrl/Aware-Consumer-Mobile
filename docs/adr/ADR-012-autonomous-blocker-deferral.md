# ADR-012: Autonomous implementation with external blockers deferred

- Status: Accepted; explicit operator direction
- Date: 2026-08-09
- Owners: mobile-primary, operator
- Affected gates: Phase 0 sequencing, Phase 1 through Phase 10 implementation

## Context

The Phase 0 exit evaluator correctly remains blocked by operator-controlled application identity and accounts, four product/provider/store decisions, separately authorized backend ownership and staging evidence, and approved sanitized Figma and deployed-contract captures. Those facts must not be inferred, fabricated, or marked complete.

The operator explicitly directed the active `/goal` session to continue everything that can be completed autonomously, deal with fundamental connector access early when practical, and defer unavoidable operator involvement until the end. Stopping the implementation merely because an external-only gate remains open would contradict that direction and the execution goal's requirement to continue safe dependency-independent work.

## Decision

Phase 0 remains the formal gate authority and remains `BLOCKED`. Its status, blocker inventory, source lock, ADR approval requirements, backend authorization boundary, visual evidence requirements, and contract evidence requirements are not weakened.

Dependency-independent implementation may nevertheless proceed in the writable mobile repository under these rules:

1. Use the accepted technical ADRs and the documented recommended positions in Proposed ADR-005, ADR-006, ADR-008, and ADR-010 as provisional implementation inputs. Their statuses remain Proposed until explicit final approval; provisional code is not approval evidence.
2. Centralize unresolved application identity, public configuration, provider availability, and release scope behind typed fail-closed configuration. Development-only placeholders must be visibly non-production and a production build must reject them.
3. Use deterministic, sanitized, development-only mocks for unavailable contracts. Mocks prove client behavior only. Backend-dependent or fixture-backed product surfaces remain unavailable or release-excluded until their real contracts and scope decisions pass.
4. Do not mark a parity row `IMP`, `VI`, `VA`, `PASS`, or `DEF-A`, a contract family `READY`, or a Phase 0 criterion satisfied without the governed evidence. Implementation progress may be recorded separately from verified parity status.
5. Do not call, modify, deploy, or work around private/admin/worker/backend surfaces. Backend changes still require separate authorization and a separate repository or worktree.
6. Continue through dependency-independent foundations, screens, state catalogues, unit/component/router/mock-contract tests, accessibility semantics, security controls, and build configuration. Defer only actions that genuinely require accounts, credentials, provider consoles, legal owners, live Figma approval, deployed backend authority, signing, physical devices, submission, or production writes.
7. A connector failure is not a blocker when official documentation and local tooling can safely support the same work. Authentication or account mutations remain operator-controlled.
8. Formal milestone acceptance, signed release readiness, store submission, rollout, and the Definition of Done remain blocked until every original gate is actually proven.

## Consequences

The repository may contain an Expo application while `docs/phase0-exit.json` still reports `BLOCKED`. This is intentional sequencing, not a false Phase 0 pass. Every external dependency remains visible for the final operator batch, and release configuration must fail closed until it is supplied.

This ADR does not authorize writes to either immutable source repository, backend changes, production data access, account creation, provider/dashboard mutation, signing, submission, or rollout.
