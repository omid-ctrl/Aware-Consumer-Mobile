# ADR-007: Backend hardening ownership and staging boundary

- Status: Accepted boundary; external owner and authorization blocked
- Date: 2026-08-09
- Owners: mobile-primary, backend operator to be assigned
- Affected ledger: D-011, D-012, S-008, X-014, X-016, X-021, X-027

## Context

The audited backend has stop-ship authorization, admin, async-job, migration/deployment-drift, deletion, abuse-control, and privacy risks. The backend repository is immutable in this workspace and backend changes require separate authorization.

## Decision

The mobile repository owns typed client contracts, deterministic mocks, negative client behavior, feature exclusion, and evidence manifests. It does not modify, deploy, migrate, or work around the backend.

A separately authorized backend workstream must own:

- authenticated/fail-closed admin and worker surfaces;
- removal of bearer tokens from queues and durable idempotent job status with ack/retry/dead-letter semantics;
- required async route availability or an approved product removal;
- deployed/source/function/migration reconciliation and clean reset proof;
- endpoint auth/RLS/IDOR/rate/payload/timeout/cost tests;
- complete observable account deletion, including immediate Aware-data deletion plus encrypted, TTL-bounded, idempotent/retriable server-side Sign in with Apple token-revocation jobs when that provider is enabled, with no Apple private key, client secret, or provider token in mobile or logs;
- a versioned mobile contract and disposable staging environment.

Mobile adapters allowlist only approved public/user operations. Admin, worker, KG, Franklin, Signals, Good Party, image administration, provider, deletion-admin, and private-key surfaces are forbidden in source and release binaries.

Mocks prove client behavior only. They never close a deployed-contract, backend-security, deletion, or store-release gate.

## Exit evidence

Assign and separately authorize the rows in machine authority `docs/backend-security-release-checklist.json` and its checked mirror `docs/BACKEND_SECURITY_RELEASE_CHECKLIST.md`; name the backend owner and deployed revision; authorize staging; close applicable P0/P1 findings; prove async, auth/RLS, deletion, migration, rate, and observability matrices; and link signed evidence to X-027. BL-P0-007 remains open until then.
