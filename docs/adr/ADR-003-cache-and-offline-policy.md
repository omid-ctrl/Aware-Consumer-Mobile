# ADR-003: Query cache, persistence, and offline mutation policy

- Status: Accepted
- Date: 2026-08-09
- Owners: mobile-primary, data reviewer
- Affected ledger: X-013, X-014, X-015, X-016

## Context

The app needs resilient reads without leaking private state between environments or users. Offline queues create correctness and replay risks when the server does not provide idempotency, durable status, and conflict semantics.

## Decision

Use TanStack Query as the single server-state cache. Screens and feature hooks consume typed query/mutation modules; they do not duplicate server state into an ad hoc global store.

Cache keys begin with environment and user namespace. Signed-out public data uses an explicit public namespace. Authentication changes synchronously cancel private work, tear down Realtime, and purge the prior namespace before the next user is admitted.

Persistence is deny-by-default:

- Permit only reviewed public civic read models and non-sensitive UI preferences in AsyncStorage.
- Keep authenticated/private queries memory-only until a field-level persistence review proves a need and safe storage design.
- Never persist access tokens, document bodies uploaded by a user, personal analysis, generated contact content, email, ZIP, demographics, ideology, or political-interest responses in the query persister.
- Onboarding drafts containing personal data remain server-authoritative or use the secure adapter through a separately named record, never general cache persistence.

No offline mutation queue ships in the MVP. Tracking and supported preferences may use in-memory optimistic UI while online, with dedupe, cancellation, authoritative refetch, and rollback. OAuth, deletion, personal analysis, generated contact, avatar upload, and any non-idempotent operation fail visibly offline and retry only from an explicit user action.

Use platform connectivity and AppState integration to pause/reconnect and reconcile from the server on foreground. A cached read is labeled stale when appropriate and never masquerades as current live data.

## Required evidence

- Cache-key collision and environment/user isolation tests.
- Logout, revoke, deletion, and rapid user-switch purge tests.
- Persistence allowlist/denylist tests and storage inspection.
- Offline/cached/stale/foreground state catalogue coverage.
- Optimistic success, duplicate tap, cancellation, rollback, and authoritative-refetch tests.

## Consequences

Some actions will be unavailable offline instead of being deceptively queued. A durable offline queue requires a later server contract and superseding ADR.
