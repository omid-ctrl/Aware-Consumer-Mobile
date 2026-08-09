# Backend Security Release Checklist

Audit date: 2026-08-09 (America/Los_Angeles)  
Overall status: **BLOCKED / UNVERIFIED**  
Named backend owner: **UNASSIGNED**  
Separate backend authorization: **NOT_AUTHORIZED**  
Authorized staging revision: **UNSET**

## Boundary

This is the Phase 0 preparation register required by `MIGRATION_PLAN.md`. It is not proof of deployed behavior, remediation, or approval. The backend repository remains immutable in this workspace. No backend change, deployment, account action, live probe, credential access, production-data access, or destructive test is authorized by this checklist.

The frontend backlog counts of 27 P0 and 57 P1 items are a dated source snapshot, not a current deployed-state claim. A separately authorized backend owner must reconcile the complete backlog against a named deployed revision. Local source inspection, mocks, schemas, and client tests cannot close any row below.

`BL-P0-007` remains open until every release-applicable row is independently verified against the same authorized staging or deployed revision, or an affected mobile capability is removed through an Accepted decision where the row explicitly permits that path. Client exclusion never closes a vulnerability that remains reachable in the shared backend.

The machine authority is `docs/backend-security-release-checklist.json`, validated against `docs/schemas/backend-security-release-checklist.schema.json`. The tables below are its checked human-readable mirror. HTML comments and alternate checklist rows are not accepted as gate evidence.

## Required closure evidence

Every evidence item must be sanitized, versioned, hash-addressed, retained outside the immutable source repositories, and reviewed without secrets or production-user data.

| Code | Required evidence |
| --- | --- |
| BE-01 | Named backend owner, separate authorization reference, environment owner, source commit, deployed revision, and capture timestamp. |
| BE-02 | Deployed route, function, configuration, migration, schema, and policy inventory reconciled to the named revision. |
| BE-03 | Reproducible sanitized test report with commands, tool versions, environment identity, timestamps, exit results, and artifact hashes. |
| BE-04 | Negative authorization matrix covering anonymous, wrong-user, expired or revoked token, malformed identity, insufficient role, RLS, IDOR, and fail-closed secret or configuration behavior. |
| BE-05 | Async durability matrix covering opaque job identity, no queued bearer token, idempotency, acknowledgement, retry, dead letter, queryable status, duplicate delivery, restart, timeout, and observability. |
| BE-06 | Disposable-user deletion proof across Auth, current user-linked tables, storage, jobs, analytics or processor obligations, and server-side Sign in with Apple token revocation when enabled. |
| BE-07 | Versioned request, response, event, and stable-error contracts plus compatibility policy and positive or negative sanitized captures for every mobile-callable operation. |
| BE-08 | Payload, timeout, rate-limit, cost, cancellation, 429, 5xx, and abuse-control results for every mobile-callable expensive operation. |
| BE-09 | Clean migration and reset proof plus a deployment-drift report for the named disposable environment. |
| BE-10 | Independent backend security review naming residual findings and confirming no open release-applicable P0 or P1 or reachable critical or high issue. |
| BE-11 | Sanitized credential-exposure inventory and rotation or revocation proof for any worker, partner, admin, provider, or service credential that was exposed or could have entered a client or log. |
| BE-12 | Accepted ADR and parity-ledger mapping proving an excluded capability is absent or fail-closed in source, configuration, navigation, binary, and release metadata. |

## Stop-ship register

| ID | Stop-ship gate | Affected contracts and ledger | Backend owner | Mobile gate owner | Authorization | Staging revision | Required evidence | Permitted exclusion path | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| BSR-001 | /kg and other privileged admin or write surfaces authenticate and authorize every operation and fail closed. | AC-PRV-002; X-021, X-027 | UNASSIGNED | mobile-primary | NOT_AUTHORIZED | UNSET | BE-01, BE-03, BE-04, BE-10 | NO_CLIENT_ONLY_CLOSURE | BLOCKED_UNVERIFIED |
| BSR-002 | Image-administration functions enforce server-side authorization and ownership for every privileged write or delete. | AC-ADM-001; X-021, X-027 | UNASSIGNED | mobile-primary | NOT_AUTHORIZED | UNSET | BE-01, BE-03, BE-04, BE-10 | MANDATORY_CLIENT_EXCLUSION_AND_BACKEND_CLOSURE | BLOCKED_UNVERIFIED |
| BSR-003 | Worker, partner, admin, provider, and service credential checks fail closed; exposed credentials are inventoried and rotated or revoked. | AC-PRV-001; X-021, X-027 | UNASSIGNED | mobile-primary | NOT_AUTHORIZED | UNSET | BE-01, BE-03, BE-04, BE-10, BE-11 | MANDATORY_CLIENT_EXCLUSION_AND_BACKEND_CLOSURE | BLOCKED_UNVERIFIED |
| BSR-004 | Caller identity, service-role use, JWT handling, RLS, and IDOR controls prevent cross-user or role-confused access. | AC-USR-001, AC-USR-002, AC-USR-003, AC-DB-002; X-014, X-016, X-027 | UNASSIGNED | mobile-primary | NOT_AUTHORIZED | UNSET | BE-01, BE-02, BE-03, BE-04, BE-10 | NO_CLIENT_ONLY_CLOSURE | BLOCKED_UNVERIFIED |
| BSR-005 | Anonymous and optional-identity public operations expose only approved projections without depending on unauthorized private access. | AC-PUB-001, AC-PUB-002, AC-PUB-003, AC-PUB-004, AC-DB-001; X-014, X-016, X-027 | UNASSIGNED | mobile-primary | NOT_AUTHORIZED | UNSET | BE-01, BE-02, BE-03, BE-04, BE-07, BE-10 | ACCEPTED_SCOPE_REMOVAL_ONLY | BLOCKED_UNVERIFIED |
| BSR-006 | Personal-analysis and contact queues never serialize bearer tokens and provide durable idempotent acknowledgement, retry, dead-letter, status, and restart behavior. | AC-RT-001, AC-RT-002; D-011, D-012, X-016, X-027 | UNASSIGNED | mobile-primary | NOT_AUTHORIZED | UNSET | BE-01, BE-03, BE-05, BE-08, BE-10 | ACCEPTED_SCOPE_REMOVAL_ONLY | BLOCKED_UNVERIFIED |
| BSR-007 | Every release-required async route exists at the named revision with stable versioned behavior, or the affected experience is explicitly removed. | AC-RT-001, AC-RT-002; D-011, D-012, X-014, X-027 | UNASSIGNED | mobile-primary | NOT_AUTHORIZED | UNSET | BE-01, BE-02, BE-03, BE-05, BE-07, BE-10 | ACCEPTED_SCOPE_REMOVAL_ONLY | BLOCKED_UNVERIFIED |
| BSR-008 | Mobile-callable endpoints enforce payload, timeout, rate, cost, cancellation, abuse, and stable-error controls. | AC-AUTH-001, AC-AUTH-002, AC-PUB-001, AC-PUB-002, AC-PUB-003, AC-PUB-004, AC-USR-001, AC-USR-002, AC-USR-003, AC-DB-001, AC-DB-002, AC-STO-001, AC-DEL-001, AC-RT-001, AC-RT-002; X-014, X-016, X-027 | UNASSIGNED | mobile-primary | NOT_AUTHORIZED | UNSET | BE-01, BE-03, BE-08, BE-10 | ACCEPTED_SCOPE_REMOVAL_ONLY | BLOCKED_UNVERIFIED |
| BSR-009 | Account deletion is observable and complete, including retriable server-side Sign in with Apple token revocation when that provider is enabled. | AC-DEL-001; S-008, X-027 | UNASSIGNED | mobile-primary | NOT_AUTHORIZED | UNSET | BE-01, BE-03, BE-06, BE-10 | NO_EXCLUSION_FOR_SHIPPED_ACCOUNT_CREATION | BLOCKED_UNVERIFIED |
| BSR-010 | Deployed source, functions, configuration, schema, policies, and migrations reconcile to one revision and reset cleanly in a disposable environment. | AC-AUTH-001, AC-AUTH-002, AC-PUB-001, AC-PUB-002, AC-PUB-003, AC-PUB-004, AC-USR-001, AC-USR-002, AC-USR-003, AC-DB-001, AC-DB-002, AC-STO-001, AC-DEL-001, AC-RT-001, AC-RT-002; X-014, X-027 | UNASSIGNED | mobile-primary | NOT_AUTHORIZED | UNSET | BE-01, BE-02, BE-03, BE-09, BE-10 | NO_EXCLUSION_FOR_SHARED_RELEASE_ENVIRONMENT | BLOCKED_UNVERIFIED |
| BSR-011 | Every approved mobile operation has a versioned typed request, response, event, and error contract with compatibility ownership. | AC-AUTH-001, AC-AUTH-002, AC-PUB-001, AC-PUB-002, AC-PUB-003, AC-PUB-004, AC-USR-001, AC-USR-002, AC-USR-003, AC-DB-001, AC-DB-002, AC-STO-001, AC-DEL-001, AC-RT-001, AC-RT-002; X-014, X-027 | UNASSIGNED | mobile-primary | NOT_AUTHORIZED | UNSET | BE-01, BE-02, BE-03, BE-07, BE-10 | ACCEPTED_SCOPE_REMOVAL_ONLY | BLOCKED_UNVERIFIED |
| BSR-012 | The dated 27-P0 and 57-P1 backlog snapshot is revalidated item by item, including fixture and placeholder surfaces, against the named deployed release scope. | AC-FIX-001, AC-UNK-001; X-027 | UNASSIGNED | mobile-primary | NOT_AUTHORIZED | UNSET | BE-01, BE-02, BE-03, BE-10, BE-12 | ACCEPTED_SCOPE_REMOVAL_ONLY | BLOCKED_UNVERIFIED |

## Transition rules

1. `UNASSIGNED`, `NOT_AUTHORIZED`, or `UNSET` in any row is a hard blocker.
2. A row cannot advance on prose, a source-file path, a mock, a schema, or a client-only test. Evidence must bind the named backend revision and executed environment.
3. A `PASS` requires every listed evidence package, a named independent reviewer, zero unresolved release-applicable P0/P1 items for that row, and a linked X-027 evidence record.
4. A scope exclusion requires BE-12 and cannot close a shared vulnerability that remains deployed or reachable.
5. A failed, missing, stale, redacted-beyond-review, or environment-mismatched result is `BLOCKED` or `INCONCLUSIVE`, never a pass.
6. Changing this preparation register does not authorize backend work. Authorization must come from the operator in the separately governed backend workspace.

Full mobile threat modeling and release-binary security review remain later-phase requirements. This Phase 0 register only makes the already identified external backend gate assignable and auditable.
