# ADR-008: Cross-platform navigation, Search, Tracking, and anonymous access

- Status: Proposed; product approval and anonymous contracts blocked
- Date: 2026-08-09
- Owners: mobile-primary, product owner
- Affected ledger: R-005, R-006, R-007, R-008, R-009, R-010, R-011, R-012, X-005, X-006, X-008, DEC-001, DEC-002, DEC-003, DEC-004

## Context

Desktop and mobile web tab orders disagree. Search and Tracking lack clear primary entry points, and some apparently public civic routes may depend on authenticated contracts. Native tabs must be destinations rather than actions and must behave consistently across platforms.

## Decision

Use one compact four-destination order on iOS and Android:

1. Home
2. Government Actions
3. Politicians
4. Power Rankings

Expanded windows use the same information architecture in a rail/sidebar and may add master-detail presentation without changing route identity.

Power Rankings is conditional on the supported All scope passing its real deployed contract and release gates. If it cannot ship, release a three-destination tab/rail containing Home, Government Actions, and Politicians. Do not show a disabled, empty, fixture-backed, or erroring fourth destination and do not silently substitute another feature. Rankings deep links fail closed to an honest unavailable response. A later fourth destination requires an approved ADR update.

Search is a global top-bar action on Home, Government Actions, Politicians, and Tracking, with typed contextual filters when the destination supports them. Tracking is a named destination reachable from the profile/account header and contextual tracked-state/empty-state links; it remains deep-linkable but is not a fifth tab. No destination receives an ignored query parameter.

Public and public-gated routes remain signed-out only when anonymous contract tests pass. A route whose deployed dependency rejects anonymous access is explicitly gated before navigation and recorded as a product deviation; the app never navigates into a broken public-looking screen. Protected intended destinations are restored only through a safe internal-route allowlist after authentication and onboarding.

## Required evidence

- Router matrix for signed-out, incomplete, complete, expired, revoked, and switched users.
- Active-tab correctness for nested details and Search/Tracking routes.
- iOS edge back and Android system/predictive Back.
- Compact, medium, expanded, landscape, split-screen, and 200% text navigation.
- Anonymous positive and negative deployed-contract evidence before any public route passes.

## Approval dependency

This proposed information architecture becomes binding only after explicit operator/product approval. BL-P0-010 remains open; owner metadata is not approval provenance.
