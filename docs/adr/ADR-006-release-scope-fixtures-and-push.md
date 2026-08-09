# ADR-006: Release scope for fixtures, unsupported rankings, and push

- Status: Proposed; product-owner approval blocked
- Date: 2026-08-09
- Owners: mobile-primary, product owner
- Affected ledger: R-009, R-012, R-017, P-002, P-003, P-005, P-009, Q-005, X-024, X-030, DEC-005, DEC-006, DEC-007, DEC-008

## Context

Politician votes, promises, and sponsored-legislation panels are fixture-backed. Power Ranking Tracking/You/search lack backend support. Notification settings do not have a complete push backend. Presenting these as live would be misleading and would violate the parity and store-truth gates.

## Decision

- Exclude fixture-backed politician votes, promises, and sponsored-government-action panels from release navigation and binaries. Deterministic fixtures may exist only in structurally development-only test catalogues.
- Hide unsupported Power Ranking Tracking/You scopes and search. The supported All scope may ship only after its real contract passes.
- Do not request notification permission, register a device token, include an active-looking push setting, or advertise push in the MVP.
- Do not request device location; ZIP remains manual.

The absence is intentional scope truth, not PASS parity. Affected rows stay blocked. They become formally deferred only after the operator/product owner explicitly approves this record and release-exclusion tests pass on both release binaries. Owner metadata is not approval evidence.

## Re-entry criteria

A removed capability returns only with a real versioned backend, authorization and negative contract tests, complete loading/error/offline/lifecycle states, privacy/store disclosures, both-platform evidence, and a superseding ADR.
