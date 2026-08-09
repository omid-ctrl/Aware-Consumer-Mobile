# Mobile Contract Surface Audit

Audit date: 2026-08-09 (America/Los_Angeles)  
Frontend baseline: `update/redesign_v3_omid` at `1a796e4adf1825fd850895219df0c415456a054d`, with the eight status lines frozen in `source-lock.json`  
Backend baseline: `update/coolify` at `a38d667adf038799db2149104deee168f1ee47c9`, clean

## Truth boundary

This is a read-only source inventory, not a deployed-contract certification. The frontend contains 43 local Edge functions and the backend contains 10. The nine same-named function bodies inspected have different hashes. Deployed-only functions are also named in the frontend backlog. No production Edge allowlist is therefore approved from local source alone.

Every candidate below remains blocked until its frontend call and normalization, local handler, authorized deployed behavior, schema/RLS policy, positive example, negative example, timeout/error envelope, and privacy projection agree. A fixture proves client behavior only. It does not prove a live endpoint.

The Phase 0 machine gate rejects every contract `READY` state until a versioned, operation-specific fixture and provenance schema validates payload shape, hashes, sanitization, and source identity. Nonempty positive/negative files are only structural inputs and cannot advance readiness.

`FE` means the immutable Next.js frontend. `BE` means the immutable Python/Supabase backend.

## Candidate user-facing contracts

| ID | Surface and source evidence | Access truth | Mobile disposition |
| --- | --- | --- | --- |
| AC-AUTH-001 | Email sign-in, sign-up, resend, reset, refresh, and logout. FE `src/components/auth/SignInView.tsx:325`, `src/app/providers.tsx:164`. | Hosted Supabase Auth; user auth. | Candidate native auth adapter. Browser cookie/hash persistence is not portable. Secure storage, expiry, revoke, logout, and user-switch evidence are required. |
| AC-AUTH-002 | Google OAuth and recovery/update. FE `SignInView.tsx:513`, `LandingView.tsx:217`, `ResetPasswordView.tsx:215`. | OAuth/recovery; provider configuration unverified. | Candidate only after ADR-005 approval, PKCE, exact redirect ownership, Sign in with Apple policy, collision/linking, and cold/warm callback evidence. |
| AC-PUB-001 | Feeds, documents, tags, and recent activity. FE `src/lib/edgeFunctions.ts:4`, `:146`, `:229`, `:417`; active use in feed and Government Actions views. | Anonymous or optional bearer is intended; handlers may use service role internally. | Candidate public adapters only after explicit response projections, anonymous positive/negative tests, bounds, and deployed captures. |
| AC-PUB-002 | Politician, media, donations, image, and honor data. FE `edgeFunctions.ts:750`, `:1033`, `:1636`; BE handlers include `get-politician`, `get-politician-anon`, `get-donations`, `get-image`, and `get-politician-honor`. | Public or optional bearer routed through privileged server access. | Inconclusive. Require minimal public field schemas and deployed anonymous tests. Local handlers show possible over-broad fields and inconsistent auth. |
| AC-PUB-003 | Search. FE `edgeFunctions.ts:1196`, `src/components/search/SearchView.tsx:206`; BE `supabase/functions/search/index.ts:189`. | Local handler requires a session although product intent includes public discovery. | Unavailable for anonymous parity until optional-identity behavior and deployed authorization are proven. |
| AC-PUB-004 | Public profile and power ranking. FE `edgeFunctions.ts:1969`; BE `get-public-profile/index.ts:30`, `get-power-ranking/index.ts:37`. | Anonymous RPC; public identifier/privacy projection unverified. | Inconclusive. Ranking scope also depends on ADR-006 and ADR-008 approval plus a real deployed contract. |
| AC-USR-001 | Interests, demographics, profile, settings, visibility, and onboarding. FE `edgeFunctions.ts:168`, `:592`, `:1350`, `:1700`; onboarding step call sites. | User JWT/RLS, with Edge, PostgREST, RPC, and Storage mixed in screens/state. | Candidate typed adapters after ownership and schema proof plus 401, 403, 409, 429, rollback, cancellation, and cache-purge tests. |
| AC-USR-002 | Track and read documents/politicians. FE `edgeFunctions.ts:440`, `:1424`, `:2048`; tracking hooks/cards. | User JWT intended. A local `get-user-politicians` handler trusts caller-supplied `user_id` while using service role; FE comments claim deployed behavior differs. | Blocked pending deployed IDOR/ownership proof. Never accept caller-supplied identity for privileged reads. |
| AC-USR-003 | Personalized feeds, relevant analysis, streak, and unused exports. FE `edgeFunctions.ts:256`, `:691`, `:1468`. | User JWT/RLS; actual use and deployed behavior vary. | Inconclusive. Inventory each operation only when an in-scope slice needs it; do not port dead exports mechanically. |
| AC-DB-001 | Direct civic table/RPC reads and ZIP lookup. FE politician feed/votes code and `edgeFunctions.ts:2090`. | Nominally public; current RLS/anonymous access is unclear. | Candidate typed read adapters only after anonymous and authenticated contract matrices pass. |
| AC-DB-002 | Private personal-analysis/contact/profile table reads. FE `usePersonalAnalysis.ts:223`, `myLifeData.ts:199`, `contactEmailData.ts:158`. | User RLS. | Candidate typed adapters with request cancellation, AppState reconciliation, and exhaustive private cache purge. |
| AC-STO-001 | Avatar upload/read/delete. FE `src/state/avatar.ts:143`, `edgeFunctions.ts:1761`. | User ownership plus Storage policy. | Candidate after MIME, byte, image-decode, path ownership, old-object cleanup, cancel/retry, and deletion tests. |
| AC-DEL-001 | Account deletion. FE `edgeFunctions.ts:1253`, `UserProfile.tsx:303`; BE `delete-account/index.ts:67`. | User JWT followed by privileged deletion. | Required but unavailable until a disposable-account test proves complete Auth, table, object, job, analytics, and local purge. When Sign in with Apple is enabled, Aware data deletes immediately while an encrypted, TTL-bounded backend revocation job reaches a truthful terminal result across outages/restarts. Provider secrets remain backend-only and out of logs. |

## Blocked asynchronous and AI contracts

| ID | Surface and source evidence | Release disposition |
| --- | --- | --- |
| AC-RT-001 | Personal-analysis POST, polling, and Realtime. FE `usePersonalAnalysis.ts:123`; BE `web_server/server.py:840`, `workers/impact_worker.py:45`. | Release-blocked. Current design queues raw bearer tokens and lacks durable job ID, acknowledgement, retry, dead letter, and reliable status semantics. |
| AC-RT-002 | Contact reasons, generated email, and Realtime. FE `contactEmailData.ts:129`, `ContactFlow.tsx:301`; BE `server.py:871`, `:907` and contact workers. | Release-blocked. The documented deployed routes are unset or return 404. Require durable jobs, idempotency, cost/rate limits, AppState reconciliation, and AI/privacy disclosure. |
| AC-API-001 | Unused synchronous user AI routes such as vote explanation, impact, impact score, and user summary. BE `server.py:421`, `:475`, `:508`, `:766`. | Unavailable. No current FE call site authorizes adding them. A future use needs a ledger row, versioned schema, abuse controls, processor truth, and product approval. |

## Fixture-only, excluded, and unknown contracts

| ID | Surface and source evidence | Mobile disposition |
| --- | --- | --- |
| AC-FIX-001 | Sponsored legislation, politician votes, and promises. FE `edgeFunctions.ts:771`. | Fixture-only in structurally development-only tests. ADR-006 is Proposed, so release exclusion is not yet approved or passed. |
| AC-ADM-001 | Assign/delete document images. FE `edgeFunctions.ts:383`, `:721`; local handlers `assign-document-images` and `delete-images`. | Excluded from mobile source and binary. These are privileged image-administration operations with unsafe local authorization behavior. |
| AC-PRV-001 | Analysis/worker routes including full analysis, scoring/tagging, analysis token, title, issues, and daily summary. BE `web_server/server.py`. | Excluded. Worker/private credentials and provider capabilities must never enter the client. The local analysis-token comparison can fail open when both values are absent. |
| AC-PRV-002 | Knowledge graph mounted at `/kg`; BE `web_server/kg_api.py`. | Excluded. Unauthenticated write/admin operations require separately authorized backend remediation. |
| AC-PRV-003 | Franklin routes. BE mount in `web_server/server.py` and `FranklinBackend/web_server/server.py`. | Excluded from source and binary. |
| AC-PRV-004 | Signals `/v1` routes using `X-API-Key`; BE `web_server/signals_api.py`. | Excluded. Private endpoint and key details must not ship. |
| AC-PRV-005 | Good Party/city-partner routes using a private API key; BE `web_server/server.py`. | Excluded. |
| AC-UNK-001 | Deployed-only functions listed in FE `BACKEND_LAUNCH_BACKLOG.md`, including analysis/user-data helpers and search-history functions. | Unavailable. Obtain source, deployed auth behavior, schemas, and sanitized examples before any use. |

## Cross-cutting client contract

- All calls go through typed allowlisted transports with runtime response validation. Screens do not use raw `fetch`, raw table access, or arbitrary function names.
- Normalize 401, 403, 404, 409, 429, 5xx, timeout, cancellation, offline, invalid-body, schema-drift, auth-expiry, and user-switch behavior.
- CORS is not authorization. A native client may omit `Origin`.
- Never bundle or call admin, worker, `/kg`, Franklin, Signals, Good Party, image administration, service-role, provider-secret, or deletion-admin capability.
- Source code alone cannot establish deployed URLs, RLS, rate limits, response schemas, or privacy projections. Those remain `INCONCLUSIVE` until authorized staging evidence exists.

## Audit method

Read-only inspection used `rg`, `find`, `sed`, line-number views, file counts, and SHA-256 comparison. No network probe, install, build, `.env` read, credential read, production-data access, or source write was performed. `node scripts/verify-source-lock.mjs` passed before and after the audit.
