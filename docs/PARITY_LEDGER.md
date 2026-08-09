# Product Parity Ledger

Status: baseline inventory; ADR-012 foundation scaffold exists, but no parity status has advanced  
Source authority order: Figma and current design record for intended visuals, then current production behavior/contracts, then source code and fixtures as evidence  
All source paths are relative to the immutable frontend repository unless stated otherwise.

## Status and evidence rules

Status values:

- NS: not started.
- IMP: implemented but not verified.
- VI: verified on iOS only.
- VA: verified on Android only.
- BL-BE: blocked by backend/deployed-contract work.
- DEF-A: explicitly deferred by an approved scope decision.
- PASS: verified on both platforms with linked evidence.

PASS is invalid without iOS and Android evidence. A fixture, disabled control, missing credential, absent device, 404, or unverified deployed contract cannot count as a pass.

The dependency-independent Expo foundation, provisional configuration, and
supporting tests are recorded separately in `docs/SCAFFOLD_PROVENANCE.md`.
Their presence is not `IMP`, `VI`, `VA`, `PASS`, or `DEF-A` evidence for any
row. Every status below remains unchanged until the governed semantic evidence,
platform results, source lock, and required review pass.

Evidence codes:

- U: unit.
- C: component/state catalogue.
- R: router/navigation/deep link.
- K: API/data contract including negative authorization.
- E: end-to-end.
- V: platform-specific visual comparison.
- A: accessibility automation plus required manual assistive-technology pass.
- P: release-build performance.
- S: security/privacy.
- D: physical-device smoke.

Every row also requires a source reference, mobile implementation reference, test IDs, iOS evidence path, Android evidence path, owner, deviations/decision link, and source-lock check in the machine-readable ledger created during Phase 0.

## Access classes

- PUBLIC: available signed out.
- PUBLIC-GATED: available signed out; a signed-in user with incomplete onboarding is redirected to onboarding.
- AUTH: any valid signed-in user; onboarding wizard semantics apply.
- PROTECTED: signed in and onboarding complete.
- DEV: development/test builds only and structurally absent from release builds.

## Route ledger

| ID | Web route and source | Proposed native surface | Access | Parity contract | Current data truth | Minimum evidence | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| R-001 | /; src/app/page.tsx, LandingView.tsx | public/index | PUBLIC | Landing content, account creation/sign-in entry, Google OAuth entry if retained; valid session redirects to Home without flash | Auth/deployed redirect contract requires verification | C,R,K,E,V,A,S,D | NS |
| R-002 | /signin; src/app/signin/page.tsx, SignInView.tsx | auth/sign-in | PUBLIC | Sign-in, sign-up, mode selection, validation, resend cooldown, reset request, Google and Apple policy, errors, loading, keyboard/autofill, cancellation | Supabase Auth candidate; provider/dashboard config required | U,C,R,K,E,V,A,S,D | NS |
| R-003 | /reset-password; ResetPasswordView.tsx | auth/reset-password and callback | PUBLIC | Cold/warm/foreground recovery link, token/code validation, password update, expired/reused/malformed link, success routing | Browser hash/query code must be replaced with PKCE/deep links | U,C,R,K,E,V,A,S,D | NS |
| R-004 | /terms; TermsView.tsx | public/terms | PUBLIC | Full terms content, readable typography, accessible links, version/date; add direct Privacy entry if release policy requires it | Static content; analytics-consent text currently conflicts with behavior | C,E,V,A,S | NS |
| R-005 | /feed; src/app/feed/page.tsx, Feed.tsx | app tabs/home | PUBLIC-GATED | My Life, Government Actions, Politicians' Votes tabs; refresh/pagination; desktop update intent adapted natively; tracked state; skeleton/empty/error/offline; public/signed-in variants | Several panels/metrics are partial, unavailable, or placeholder; first 20 currently SSR | U,C,R,K,E,V,A,P,S,D | NS |
| R-006 | /gov_actions_feed; GovActionsFeed.tsx | app tabs/government-actions | PUBLIC-GATED | Search, pagination, All/Tracking scope, action-type and interest filters, tracking, vote details, refresh/offline/errors | Public authorization and deployed search contracts require proof | U,C,R,K,E,V,A,P,S,D | NS |
| R-007 | /documents/[id]; Documents views | app/documents/[id] | PUBLIC-GATED | Complete detail hierarchy, metadata, tracking, support/oppose/contact, personal analysis, sources/overview presentations, share/deep link | Mixed Edge/FastAPI/Realtime; async production routes reported 404 | U,C,R,K,E,V,A,P,S,D | NS |
| R-008 | /politicians; PoliticianFeed.tsx | app tabs/politicians | PUBLIC-GATED | Search/filter/sort; Tracking/All; senator/representative/executive filters; image, bio, honor, ranking, donations, track control; pagination/empty/error/offline | Direct table reads plus functions; public authorization needs proof | U,C,R,K,E,V,A,P,S,D | NS |
| R-009 | /politician/[id]; PoliticianData.tsx and profile views | app/politicians/[id] | PUBLIC-GATED | Profile header, honor, sources, image attribution, track, Votes/Promises/Money/Sponsored Gov Action/History tabs, link/deep link | Votes/promises/sponsored legislation are fixtures; some metrics placeholders | U,C,R,K,E,V,A,P,S,D | NS |
| R-010 | /search; SearchView.tsx, SearchResults.tsx | app/search | PROTECTED | Debounce, grouped bill/politician results, type/office/party/branch/status filters, accordion/detail affordances, history/load more, no-results/error/offline | Search Edge contract needs auth/rate/pagination validation; inbound filter query currently ignored | U,C,R,K,E,V,A,P,S,D | NS |
| R-011 | /tracking; TrackingView.tsx | app/tracking | PROTECTED | Tracked politicians and actions; All/Congress/Executive filters; empty guidance; remove/undo/rollback; route to Search | Almost no current inbound navigation; missing icon/contrast debt; empty copy references nonexistent index | U,C,R,K,E,V,A,P,S,D | NS |
| R-012 | /power_rankings; UserRanking.tsx | app tabs/power-rankings | PROTECTED | Opt-in leaderboard, pagination/load more, profile popout, privacy; unsupported scopes/search not presented as live | Only All scope works; Tracking/You/search lack backend support | U,C,R,K,E,V,A,P,S,D | NS |
| R-013 | /settings; UserProfile.tsx | app/settings | PROTECTED | Email preferences that exist, edit-profile entry, data/privacy contact, theme if supported, terms/privacy, logout, destructive deletion; disabled behavior truthful | Two preference controls unavailable; deletion completeness unproven | U,C,R,K,E,V,A,S,D | NS |
| R-014 | /settings/profile-card; EditProfileCardView.tsx | app/settings/profile-card | PROTECTED | Edit seven data groups, live profile preview/details, ranking opt-in, per-field visibility, validation/save/rollback/unsaved changes | Profile/RPC/Storage contract needs current migration/deployed proof | U,C,R,K,E,V,A,S,D | NS |
| R-015 | /onboarding; src/app/onboarding/page.tsx | onboarding/index resolver | AUTH | Bootstrap saved profile and resume first unanswered step; no content flash; retry/error/revoked-session handling | Supabase profile bootstrap candidate; current five-second fallback is not copied | U,C,R,K,E,A,S,D | NS |
| R-016 | /onboarding/name; NameStep | onboarding/name | AUTH | Username 3–20 characters, debounce availability, conflict/rate/error behavior, live preview, keyboard submit | Availability function/RPC requires contract tests | U,C,R,K,E,V,A,S,D | NS |
| R-017 | /onboarding/location; LocationStep | onboarding/location | AUTH | Five-digit ZIP validation, lookup, derived city/state, missing ZIP/error/offline, manual input only | ZIP PostgREST path; no device location permission required | U,C,R,K,E,V,A,S,D | NS |
| R-018 | /onboarding/interests; InterestsStep | onboarding/interests | AUTH | Ranked selection, at least one, ordering, limits if any, persistence, live preview, large-text reflow | Interest catalog/profile functions need deployed proof | U,C,R,K,E,V,A,S,D | NS |
| R-019 | /onboarding/ideology; IdeologyStep | onboarding/ideology | AUTH | Alignment options, selected/disabled states, optionality exactly preserved, persistence/live preview | Demographics contract requires current source/deployed reconciliation | U,C,R,K,E,V,A,S,D | NS |
| R-020 | /onboarding/occupation; OccupationStep | onboarding/occupation | AUTH | Industry, role, owner/veteran/union/student/parent flags, optional/skip semantics, form/keyboard/accessibility | Demographics contract requires proof; no invented categories | U,C,R,K,E,V,A,S,D | NS |
| R-021 | /onboarding/about-you; AboutYouStep | onboarding/about-you | AUTH | Age, income, housing, immigration, healthcare; optional/skip; privacy copy; no analytics capture | Sensitive demographics; consent/disclosure review required | U,C,R,K,E,V,A,S,D | NS |
| R-022 | /onboarding/avatar; AvatarStep | onboarding/avatar | AUTH | Pick/cancel/deny/limited/corrupt/oversize/HEIC, crop/resize/compress/upload/retry, retain default, live preview | Storage policy and server-side validation need proof | U,C,R,K,E,V,A,P,S,D | NS |
| R-023 | /onboarding/complete; CompleteStep | onboarding/complete | AUTH | Card/details preview, ranking/privacy configuration, atomic completion, retry/idempotency, enter Home | Profile writes and visibility RPCs need migration/deployed proof | U,C,R,K,E,V,A,S,D | NS |

## Document-detail subflow ledger

| ID | Source surface | Native contract | Current data truth | Minimum evidence | Status |
| --- | --- | --- | --- | --- | --- |
| D-001 | Header/article summary | Title, jurisdiction/type/date/status, image/source attribution, tracking/share, long/missing content | Candidate live data with nullable fields | C,K,E,V,A,P | NS |
| D-002 | Minute Brief | Exact hierarchy/content/provenance, unavailable/partial state, large text, copy/share where present | Some narrative sourcing is partial | U,C,K,E,V,A,S | NS |
| D-003 | Main Facts | Ordered facts, sources/citations, empty/null/long states | Contract shape must be captured | U,C,K,E,V,A | NS |
| D-004 | Real World Impact | Primary/secondary tiers and current semantic color intent; no color-only meaning | Contract/nullable score verification required | U,C,K,E,V,A | NS |
| D-005 | Party Stance | Party columns/content, source/provenance, unknown/no-data states | Missing data must not be inferred | U,C,K,E,V,A,S | NS |
| D-006 | Why Now | Narrative, sources, long/empty state | Candidate analysis data | U,C,K,E,V,A | NS |
| D-007 | Constitutionality | Analysis/disclaimer/source handling, unavailable state | Candidate analysis data | U,C,K,E,V,A,S | NS |
| D-008 | Metadata/status/categories/sponsor | Status language, category impacts, sponsor image/name/party/honor, missing portrait/sponsor/score | Multiple Edge/table calls; nullable behavior important | U,C,K,E,V,A,P | NS |
| D-009 | Sources and overview dialogs | Native sheet/modal presentation, link allowlist, focus/dismiss/back, long list | External links require validation | C,E,V,A,S,D | NS |
| D-010 | Track/support/oppose | Auth prompt/intended route, optimistic state, duplicate tap, rollback, cross-screen invalidation | Auth and mutation contracts require proof | U,C,R,K,E,A,S | NS |
| D-011 | Personal analysis | Request, pending persistence, Realtime completion, polling fallback, background/kill/resume, duplicate/idempotent/error/timeout | Required production route reportedly 404; queue durability unsafe | U,C,K,E,A,P,S,D | BL-BE |
| D-012 | Contact reasons and generated email | Stance/tone/reasons, request states, Realtime/poll recovery, duplicate prevention, generated content, clipboard, phone/form link | Two required production routes reportedly 404; queued tokens/durability risk | U,C,K,E,V,A,P,S,D | BL-BE |

## Politician and ranking subflow ledger

| ID | Surface | Native contract | Current data truth | Minimum evidence | Status |
| --- | --- | --- | --- | --- | --- |
| P-001 | Politician card/header | Image attribution/fallback, name/party/office/state, honor/ranking, track state, long content | Mixed tables/functions; nullable images | U,C,K,E,V,A,P | NS |
| P-002 | Votes tab | Vote rows/detail, filter/empty/source behavior; visibly non-live if retained | Explicit fixture/sample data | U,C,E,V,A,S | BL-BE |
| P-003 | Promises tab | Promise status/detail/source behavior; visibly non-live if retained | Explicit fixture/sample data | U,C,E,V,A,S | BL-BE |
| P-004 | Money/donations | Donor/category/value formatting, missing data, sources | Candidate live functions/tables | U,C,K,E,V,A,S | NS |
| P-005 | Sponsored government action | Sponsor/co-sponsor rows and detail linking | Explicit fixture/sample data | U,C,E,V,A,S | BL-BE |
| P-006 | History/honor | Honor grade/history/source disclosure, empty/null behavior | Candidate live data | U,C,K,E,V,A,S | NS |
| P-007 | Track/untrack politician | Optimistic update, rapid taps, rollback, dedupe, user isolation, suggested lists | Mutation/get-user function authorization needs audit | U,C,K,E,A,P,S | NS |
| P-008 | Power-ranking profile popout | Native sheet/profile, privacy visibility, link/accessibility/back | Public-profile RPC and consent/visibility proof required | U,C,K,E,V,A,S | NS |
| P-009 | Unsupported ranking scopes/search | Hide or explain only through approved product decision; never active-looking disabled functionality | Missing backend | C,E,V,A | BL-BE |

## Settings, privacy, and identity subflow ledger

| ID | Surface | Native contract | Current data truth | Minimum evidence | Status |
| --- | --- | --- | --- | --- | --- |
| S-001 | Profile identity and username | Load/edit/save, availability, conflicts, cancel/unsaved changes, long text | Newer frontend migrations may not match deployed state | U,C,K,E,V,A,S | NS |
| S-002 | Ranked interests/demographics | Exact fields, ordering, optionality, visibility, privacy text | Sensitive data; contract and consent proof required | U,C,K,E,V,A,S | NS |
| S-003 | Avatar update | Same native pipeline and ownership rules as onboarding, old-file cleanup | Storage/deletion behavior needs integration proof | U,C,K,E,V,A,P,S,D | NS |
| S-004 | Email preferences | Only settings backed by real behavior are interactive; save/rollback/error | Two current toggles are disabled | U,C,K,E,V,A | NS |
| S-005 | Ranking opt-in and field visibility | Explicit consent, public profile preview, save/rollback | RPC/migration/deployed reconciliation required | U,C,K,E,V,A,S | NS |
| S-006 | Analytics consent | Consent before initialization/identify, change/revoke, privacy text parity, user reset | Current web initializes PostHog unconditionally and identifies with email | U,C,E,A,S | NS |
| S-007 | Logout | Confirm only if needed, revoke/clear session, cache/files/subscriptions/jobs/analytics wipe, redirect | Native implementation required | U,C,R,K,E,A,S,D | NS |
| S-008 | Account deletion | Clear confirmation, reauth if required, disposable-user request, partial failure, retry/support, full local purge | Edge implementation soft-fails some cleanup; deployed body unknown | U,C,R,K,E,A,S,D | BL-BE |
| S-009 | Terms, Privacy, support, data control | Direct discoverable links, readable content, external link safety | Privacy currently buried in Terms; URLs/owners required | C,E,V,A,S | NS |

## Cross-cutting platform ledger

| ID | Capability | Acceptance contract | Minimum evidence | Status |
| --- | --- | --- | --- | --- |
| X-001 | Immutable source lock | Recorded frontend/backend SHAs and working-tree note checked before/after every milestone; no source writes/artifacts | U,E,S | NS |
| X-002 | App bootstrap | Deterministic splash/font/session/profile initialization; offline/error/retry; no unauthorized flash | U,C,R,E,V,A,P,S,D | NS |
| X-003 | Session lifecycle | Secure atomic storage, size/chunk failure recovery, one refresh lifecycle, restart/background/revoke/concurrency, user switch | U,C,K,E,P,S,D | NS |
| X-004 | Auth/provider deep links | Custom scheme plus universal/app links; cold/warm/foreground; PKCE one-time exchange; allowlist and malicious-link rejection | U,R,K,E,S,D | NS |
| X-005 | Navigation shell | One accepted tab order, explicit Search/Tracking entry, nested details, no incorrect active tab, iOS edge back, Android predictive Back | C,R,E,V,A,D | NS |
| X-006 | Public/onboarding/protected gates | Exact anonymous, incomplete-profile, complete-profile, expired-session matrix and intended-destination restoration | U,C,R,K,E,S | NS |
| X-007 | Safe areas and keyboard | Notch/Dynamic Island/home indicator/status/navigation bar/IME/cutout/rotation/split-view coverage | C,E,V,A,D | NS |
| X-008 | Responsive/window classes | Compact/medium/expanded structures; tablets/foldables/landscape restructure rather than stretch; core functions remain present | C,E,V,A,P,D | NS |
| X-009 | Typography | Fonts/weights licensed and bundled; semantic roles; 100% and 200% text; truncation/wrap/localization readiness | C,E,V,A,P,D | NS |
| X-010 | Theme and contrast | Semantic light/dark roles, increased contrast, no color-only state, approved platform-specific baselines | U,C,E,V,A | NS |
| X-011 | Motion | Native transitions, purpose, interruption, Reduce Motion/Remove Animations, no scroll jank | C,E,V,A,P,D | NS |
| X-012 | Touch and gestures | At least 44pt iOS and 48dp Android targets, spacing, press/disabled/selected states, system gestures preserved | C,E,V,A,D | NS |
| X-013 | Loading/empty/error/offline | Deterministic state for every remote component; retry and stale-data messaging; no false blanks | U,C,K,E,V,A | NS |
| X-014 | Data transport | Screens cannot call raw fetch/Supabase; typed allowlist, stable errors, URL joining, HTTPS, timeout/cancel/retry/request IDs | U,K,E,P,S | NS |
| X-015 | Cache and offline | Resource policies, user/env namespace, approved persistence, safe idempotent mutation policy, atomic private-data wipe | U,C,K,E,P,S | NS |
| X-016 | Realtime/app lifecycle | Subscribe/ack/unsubscribe, auth change, disconnect, foreground reconcile, polling fallback, terminal timeout | U,C,K,E,P,S,D | BL-BE |
| X-017 | Images/assets | Provenance manifest, verified SVG/raster pipeline, density/cache/fallback, credits, large-asset optimization | U,C,E,V,A,P,S | NS |
| X-018 | External links/clipboard/share | Scheme/domain allowlist, capability failure, accessible feedback, no unsafe redirect/content leak | U,C,E,A,S,D | NS |
| X-019 | Analytics | Consent-gated PostHog RN, manual route events, event dictionary, dedupe, sensitive-payload block, logout/delete reset | U,C,E,A,S | NS |
| X-020 | Crash/diagnostics | Approved consent/redaction, release/env/build tags, source maps handled securely, no debug surface in production | U,E,P,S,D | NS |
| X-021 | Security/privacy | Threat model, MASVS review, secret/binary/dependency/static scans, RLS/IDOR matrix, permissions/data disclosure match | U,K,E,S,D | NS |
| X-022 | Performance | Release-build cold/warm start, navigation, JS/UI frames, memory growth, lists/images/network/bundle; no N+1 | U,E,P,D | NS |
| X-023 | Localization/readiness | Stable locale/time zone, long strings, date/number/currency, RTL layout safety even if launch is English-only | U,C,E,V,A | NS |
| X-024 | Permissions | Request only photos when user acts; denial/limited paths; no location or notification permission without approved capability | U,C,E,A,S,D | NS |
| X-025 | Build/update integrity | Reproducible development/preview/production builds, runtime-version/OTA compatibility, rollback, binary checksum/SBOM | U,E,P,S,D | NS |
| X-026 | Store completeness | Icons/splash/screenshots/metadata, privacy manifest/App Privacy/Data Safety, government/news disclosures, support/privacy/deletion URLs, demo account | E,V,A,S,D | NS |
| X-027 | Backend release readiness | Revalidate and close all applicable P0/P1 gaps, deployed/source/migration drift, async 404s, rate/auth/deletion/queue risks | K,E,P,S,D | BL-BE |
| X-028 | Government information trust | Primary .gov source links, visible unaffiliated-government/political-entity disclosure, factual provenance, news declaration if applicable | C,K,E,V,A,S | NS |
| X-029 | AI disclosure and privacy | Clear explanation before third-party AI processing, consent/legal basis, data minimization, retention/deletion/provider inventory | C,K,E,A,S | NS |
| X-030 | Notification scope | No push permission or active-looking push UI in MVP unless token/backend/deep-link/consent contracts are separately approved and complete | C,K,E,A,S,D | BL-BE |

## Development-only QA conversion ledger

These are testing assets, not production routes. Release binaries must prove they are unreachable and absent.

| ID | Web harness | Native replacement | State coverage | Minimum evidence | Status |
| --- | --- | --- | --- | --- | --- |
| Q-001 | /qa/auth-primitives | Dev-client auth specimen catalogue | Fourteen signed-out/auth states, field/submit/error/cooldown/provider variants | C,V,A,S | NS |
| Q-002 | /qa/card-holder | Dev-client remote-card and async-state catalogue | Loading/populated/empty/error/offline/timeout/unauthorized/long/pending/success/rollback/stale | C,V,A,P | NS |
| Q-003 | /qa/mobile-shell | Dev-client shell/device catalogue | Header/tab/drawer/safe-area/theme/font/size/connectivity variants | C,R,V,A,P | NS |
| Q-004 | Contrast oracle/manual gates | Native semantic/geometry/visual harness | Contrast, overflow/clipping, target size, state matrix, platform baselines, zero-measurement fail closed | U,C,V,A | NS |
| Q-005 | Release exclusion | Build-time and binary assertion | No QA route, fixture debug menu, credentials, or sample admin surface in production | U,E,S | NS |

## Known web debt that must not be normalized as native parity

| Debt ID | Current evidence | Native requirement |
| --- | --- | --- |
| WD-001 | 54 distinct under-44px controls in tablet census | Meet 44pt iOS and 48dp Android minimums; log any exception as a blocking accessibility defect |
| WD-002 | Mobile feed layout shift around 0.906 versus 0.1 budget | Use stable skeleton/content geometry and assert visible layout-jump behavior in native |
| WD-003 | Missing tracking icon across widths | Supply verified accessible native icon and selected/unselected state |
| WD-004 | Low tracking contrast | Meet applicable contrast/non-color state requirements in both themes |
| WD-005 | Refresh-token race/401 storm | One process-locked native refresh lifecycle with concurrency/foreground tests |
| WD-006 | One tracked-state request per feed card | Batch/cache tracked state and enforce request-count/performance budget |
| WD-007 | Ignored Search filter query from Tracking | Implement a real typed filter handoff or remove the misleading parameter |
| WD-008 | Tracking empty copy points to nonexistent Documents index | Rewrite to the accepted Search/discovery destination through product decision |
| WD-009 | Analytics policy says consent but PostHog initializes unconditionally and identifies by email | Consent before initialization; no email identity property unless explicitly approved |
| WD-010 | No portable CI evidence despite rich ignored local QA artifacts | Produce deterministic CI artifacts with manifests and retention |

## Initial product decisions required in Phase 0

| Decision ID | Question | Recommended starting position |
| --- | --- | --- |
| DEC-001 | Main tab order | Use one compact order across platforms based on product priority and thumb reach; do not inherit desktop/mobile conflict |
| DEC-002 | Search placement | Make Search an explicit header action or destination reachable from Home, Government Actions, Politicians, and Tracking |
| DEC-003 | Tracking placement | Provide a clear profile/header or nested destination; preserve deep-linkability and avoid a fifth tab unless product priority supports it |
| DEC-004 | Anonymous civic browsing | Preserve only after anonymous contract tests pass; otherwise change access policy explicitly rather than failing after navigation |
| DEC-005 | Fixture-backed politician panels | Remove or feature-flag from beta/store builds until real data exists; fixtures remain in test harness only |
| DEC-006 | Power Ranking unsupported scopes | Hide unavailable scopes in release UI until backend support exists |
| DEC-007 | Push notifications | Exclude from parity MVP; current product has no push backend and should request no notification permission |
| DEC-008 | Device location | Do not request; the product uses manual ZIP entry |
| DEC-009 | Google login on iOS | Add Sign in with Apple and test account-linking/provider edge cases |
| DEC-010 | Tablet support | Support adaptive layouts and multitasking from the architecture; define whether launch requires tablet-specific optimized screens |
| DEC-011 | Terms/Privacy | Add a direct, current Privacy Policy surface and URL, aligned with actual analytics/AI/data behavior |
| DEC-012 | Government/news positioning | Provide primary sources and unaffiliated disclosure; decide News category/declaration before metadata work |

## Closure procedure for any ledger row

A row moves to PASS only when:

1. Source behavior and known debt are captured without modifying source.
2. Data source and authorization are versioned and contract-tested.
3. Native behavior covers success, loading, empty, error, offline, timeout, unauthorized, long/large-text, and lifecycle states that apply.
4. Unit/component/router/contract/E2E coverage listed by the row passes.
5. iOS and Android visual/accessibility evidence is attached separately.
6. Physical-device evidence exists where D is required.
7. Security/privacy/performance gates listed by the row pass.
8. Any deviation has an approved decision record.
9. The source-lock guard proves both reference repositories remain unchanged.
10. The coordinator independently reviews evidence and updates both this ledger and its machine-readable companion.

The machine ledger validates a structural closure floor. For `PASS` or `DEF-A`, implementation and evidence references must be normalized repository-relative paths whose every parent is a real directory and whose target is a hydrated, non-symlink regular file; iOS and Android must point to separate `artifacts/<mobile-sha>/<platform>/<os>/<device>/manifest.json` files. Each test ID must follow the governed requirement-test grammar and occur exactly once under a governed test root. `sourceLockResult` must identify `source-lock.json`, and the verifier reruns the canonical file and checks its path and raw SHA-256 rather than trusting prose or an unbound `ok` value.

File existence and a test-ID occurrence are not semantic proof. The ledger verifier therefore still rejects `IMP`, `VI`, and `VA` with `ledger.intermediate_semantic_evidence_gate_unimplemented`, and rejects `PASS` and `DEF-A` with `ledger.semantic_evidence_gate_unimplemented`. The separate v1 evidence validator performs status-specific structural and cross-field checks, but raw test parsing, platform build inspection, contract-fixture validation, scanner execution, release-exclusion validation, review provenance, source provisioning, and final attestation remain explicit machine blockers. Keep the ledger locks until an Active policy and pinned adapters verify the exact attested `SELF` index, its underlying evidence, and the trusted CI result. The coordinator and required human reviewers must still judge implementation, test, visual, accessibility, security, and platform evidence.

`DEF-A` is an approved release exclusion, not a generic blocked state. Every referenced decision must be a repository-local Accepted ADR whose `Affected ledger` line names the row. At least one referenced Accepted ADR must also contain an exact `Authorized deferrals:` line naming that row. Relevance alone does not authorize deferral.
