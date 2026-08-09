# Next.js to Expo/React Native Conversion Blueprint

Status: execution blueprint; ADR-012 dependency-independent Phase 1 foundation scaffold present; Phase 0 and Phase 1 acceptance remain blocked  
Prepared: 2026-08-08  
Writable repository: /Users/omidebrahimi/Desktop/Projects/Aware-Consumer-Mobile

## 1. Outcome

Rebuild Aware Consumer as a production-grade Expo/React Native application for iOS and Android while preserving the current product's behavior, visual identity, content, access rules, Supabase/FastAPI integrations, privacy obligations, and user data semantics.

The result is not a responsive export of the website. It is a native adaptation:

- React Native views and platform controls, never a shipped WebView wrapper.
- Expo Router navigation that respects iOS navigation/edge-swipe behavior and Android system/predictive Back.
- Touch-first interaction, safe areas/window insets, keyboard handling, Dynamic Type/font scaling, screen readers, reduced motion, and light/dark themes.
- Compact-phone layouts first, with window-size-driven restructuring for tablets, foldables, landscape, and split-screen rather than device-name checks or stretched phone canvases.
- A typed client around the existing deployed services; no server logic or private keys move into the app.
- Continuous parity evidence through the staged harness in TEST_HARNESS.md.

## 2. Scope boundaries

### In scope

- Every production route and flow in PARITY_LEDGER.md.
- Authentication, password recovery, onboarding, feeds, documents, personal analysis, politician discovery/details, tracking, search, power rankings, settings, public profile, avatar, terms, logout, and account deletion.
- Existing light/dark design language, brand assets, typography, transitions, feedback, errors, empty/loading states, and responsive intent.
- Native session persistence, OAuth/deep links, Supabase Edge/PostgREST/Storage/Realtime, FastAPI job requests, PostHog analytics, offline/read caching, and foreground reconciliation.
- iOS and Android build, test, beta, privacy, signing, and store-submission preparation.
- A repeatable automated quality harness and auditable parity ledger.

### Outside the mobile client

- Rewriting FastAPI, Supabase Edge, database, Redis worker, Neo4j, search, LLM, email, or data-import systems in React Native.
- Shipping service-role keys, worker secrets, static partner keys, or admin capabilities.
- Exposing internal /kg, Franklin, Signals, Good Party, worker, or diagnostic APIs.
- Quietly changing production schemas/contracts or modifying the source repositories.
- Adding speculative product features during parity work. Push notifications, tablet-specific new workflows, and replacement data for fixture-backed features require an explicit scoped decision.

Backend/security changes identified below are a parallel, separately authorized release track. The mobile team may specify and test their contracts but must not modify the immutable source repositories.

## 3. Audited baseline

### Web application

- Next.js 15.5.9, React 19.1, TypeScript 5.9.2, npm lockfile v3.
- Supabase JavaScript client, PostHog web SDK, MUI/Emotion, Radix UI, Tailwind 4, CSS Modules, Font Awesome, and a large SVG/PNG asset library.
- No Next.js API routes or server actions. Data flows directly from the browser to Supabase Edge/PostgREST/Storage/Realtime and selected FastAPI endpoints.
- Web auth uses browser cookies plus URL query/hash parsing. Browser persistence and callbacks cannot be reused natively.
- Rich design truth exists in Figma, DESIGN.md, CSS tokens/components, and a custom screenshot/contrast QA harness.
- No unit, component, or E2E test command is currently defined.
- No global not-found, error, loading, or offline screen exists; the native build must supply all four behaviors.
- Politician votes, promises, and sponsored-legislation views use fixtures. Power Ranking Tracking/You scopes and search are disabled. Two settings preferences are disabled. The notification UI has no push backend. Some feed/profile metrics are placeholders.
- Search and Tracking lack clear primary navigation. Desktop and mobile tab orders differ. Both decisions must be resolved in Phase 0.
- Public civic screens appear to call some authenticated-only search/data paths; anonymous behavior is a contract question, not an assumption.

### Services the app may call

| Surface | Mobile use | Boundary |
| --- | --- | --- |
| Supabase Auth | Anonymous state, email auth, OAuth, recovery, refresh, logout | Native PKCE/deep links and secure persistence required |
| Supabase Edge Functions | Product reads/mutations and deletion orchestration | Typed allowlist; verify auth/error contracts; exclude admin functions |
| PostgREST/RPC | RLS-protected profile/settings/public-profile operations | Preserve RLS; validate identity isolation |
| Supabase Storage | User avatars and public imagery | Preserve path/MIME/size/ownership rules |
| Supabase Realtime | Personal-analysis/contact completion | AppState-aware reconnect plus foreground polling/reconciliation |
| FastAPI user routes | Personal analysis, contact reasons/email, impact/vote helpers where used | Bearer JWT, HTTPS, normalized URL, timeout/cancellation, stable error model |
| PostHog | Product analytics | Native SDK, manual screen events, privacy allowlist, no sensitive capture |

### Services forbidden in the app binary

FastAPI worker-token routes, /kg, Franklin, Signals, Good Party/partner endpoints, service-role flows, image-administration functions, internal analysis workers, Redis, provider APIs, data importers, and all static/private server keys.

## 4. Target architecture

### Platform baseline

At preparation time the official current stable line was Expo SDK 57, React Native 0.86, React 19.2.3, Node 22.13+, and Android API 36. Phase 0 must recheck official Expo compatibility and pin the then-current stable, non-prerelease line. Do not downgrade the production repository merely to fit a temporary Expo Go transition; use development builds, simulators, and TestFlight. A throwaway compatibility spike belongs in a system temporary directory, never in the source repositories.

Use:

- Expo managed workflow with Continuous Native Generation. Do not commit ios or android initially unless a reviewed native customization makes it necessary.
- Expo Router and typed routes.
- Strict TypeScript with the strictest practical lint rules.
- React Native New Architecture unless a measured dependency incompatibility is documented.
- npx expo install for Expo-compatible native dependencies and exact lockfile installs in CI.
- EAS development, preview, and production profiles with separate public configuration per environment.

### Target repository shape

    app/
      _layout.tsx
      (public)/
      (auth)/
      (onboarding)/
      (app)/
        (tabs)/
        documents/
        politicians/
        settings/
    src/
      analytics/
      auth/
      components/
      data/
        clients/
        contracts/
        queries/
        mutations/
        realtime/
      design-system/
        tokens/
        primitives/
        typography/
        icons/
      features/
      hooks/
      lib/
      state/
      storage/
      types/
    assets/
      fonts/
      icons/
      images/
    tests/
      unit/
      components/
      router/
      contracts/
    e2e/
      maestro/
    docs/
    scripts/

Feature folders own screen-specific UI/state; shared code enters components, design-system, or data only after a real second consumer. Route files stay thin. Avoid a monolithic global store and avoid duplicating server state into client state. The ADR-012 scaffold implements only the dependency-independent foundation subset of this shape; an absent directory is not silently treated as complete, and a present scaffold file is not parity evidence.

### Navigation and access state machine

Resolve app entry from one authoritative bootstrap state:

    booting
      ├─ no valid session ───────────────> public/auth routes
      ├─ valid session + incomplete profile -> onboarding at first incomplete step
      └─ valid session + complete profile ──> main application

Rules:

- Public content remains reachable without authentication where the web product and deployed contracts allow it.
- Protected routes redirect signed-out users to sign-in while retaining a safe intended destination.
- Signed-in users with incomplete onboarding are routed to the first incomplete step for onboarding-gated content.
- Auth refresh, profile bootstrap, and route redirects must not flicker protected content.
- Logout, user deletion, revoked sessions, and user switches atomically clear private query data, realtime subscriptions, pending jobs, analytics identity, and persisted user state.
- iOS back gestures and Android system/predictive Back remain functional. Tabs represent destinations, never actions.
- Compact width uses a 3–5 destination bottom bar. Expanded width may use a rail/sidebar or master-detail layout when evidence supports it.
- Phase 0 decides one tab order and an intentional entry point for Search and Tracking. Query parameters that the destination ignores are not preserved as false behavior.

### Design-system adaptation

Extract values and intent from Figma, DESIGN.md, and CSS into typed native tokens:

- Semantic light/dark colors: canvas, surfaces, text roles, borders, brand yellow, positive/caution/negative/info/honor, party colors, icon roles, overlays, and elevation.
- Spacing, radii, touch targets, z-order, and motion durations/easing.
- IBM Plex Sans and JetBrains Mono with audited weights. Retired Crimson Pro/Hanken Grotesk must not spread; existing Search/Tracking uses are either preserved for exact parity or migrated through a reviewed typography decision.
- Native text roles support system font scaling; layouts remain usable at 200% text size. Do not encode CSS pixel assumptions as fixed native heights when text can grow.
- Minimum targets: 44 by 44 pt on iOS and 48 by 48 dp on Android, with adequate separation.
- Respect Reduce Motion/Remove Animations and increased contrast. Decorative motion never blocks task completion.
- Prefer platform-native switches, pickers, alerts, sheets, menus, feedback, and back behavior. Carry the Aware brand through color, type, icons, content, and measured motion without cloning web-shaped controls.
- Use safe-area/window/keyboard insets at every route and overlay. Test Dynamic Island/cutouts, home indicator/navigation bar, IME, landscape, split view, and Android edge-to-edge.
- Preserve existing information hierarchy and factual copy unless a parity defect or explicit product decision justifies a change.

Asset work is a recorded copy into assets: source path, destination path, format, ownership/license, light/dark behavior, pixel density, accessibility use, and visual comparison. Simple SVGs may use react-native-svg; unsupported filters/text/masks are simplified or rasterized only with visual approval. Font Awesome/Lucide/Radix icons are not blindly mixed with SF Symbols/Material icons; each icon is assigned a native or brand source intentionally.

The source has 321 public assets (309 SVG and 12 PNG). Optimize only after copying into the mobile repo. Notable oversized assets include TrackNewPolitician.svg at roughly 8.09 MB, solution.png at roughly 3.94 MB, and problem.png at roughly 3.66 MB. Exact duplicate assets should be deduplicated in the destination with a provenance record.

### Data and state

- One configured Supabase singleton with a native storage adapter, process lock, foreground token refresh, and explicit auth-state cleanup.
- One validated HTTPS FastAPI base URL; robust path joining, request IDs, abort timeouts, bounded retries with jitter, and normalized errors.
- Typed request/response contracts at every app-callable boundary. Validate uncertain external JSON at runtime and fail visibly on schema drift.
- Query caching with per-resource stale/garbage-collection policies. Persist only approved data, namespace it by environment and user, and encrypt or avoid sensitive cached fields.
- Read-only feed/detail caches may support offline viewing. Queue only explicitly idempotent mutations with conflict semantics, such as selected preferences/tracking. Do not offline-queue deletion, OAuth, personal-analysis, or generated-contact requests unless the server first supports idempotency keys and durable job status.
- Realtime channels subscribe only while needed, unsubscribe on auth/user changes, reconnect on foreground, and reconcile from authoritative storage after suspension or network loss.
- Image selection/editing uses native permission flows plus image manipulation. Preserve the current maximum 5 MiB, accepted MIME types, 350px-square output intent, unique storage keys, upload ownership, and failure cleanup. The server remains authoritative.
- Useful pure types, transforms, ranking/filter logic, error mappings, and endpoint contracts may be reimplemented with tests. Do not copy the 2,326-line mixed browser transport module wholesale.

### Authentication and deep links

- Use the ADR-002 Keychain/Keystore-backed storage design for session secrets. Test token-size limits, chunking, refresh, process restart, revoke, logout, and user switching before treating its implementation as verified or advancing any dependent ledger row.
- Use process locking and AppState start/stop auto-refresh behavior recommended by the current Supabase React Native guidance.
- Disable browser URL-session detection. Implement explicit PKCE code exchange.
- Define a custom scheme, iOS Universal Links, and Android App Links. Allowlist Supabase redirects for development, preview, and production.
- Route cold, warm, and foreground callbacks for email confirmation, password recovery, OAuth, document links, politician links, and safe intended destinations.
- Reject unrecognized schemes/hosts/paths, open external links through an explicit https/tel/mail allowlist, and never accept a redirect that can escape the app's trust boundary.
- If Google remains a primary iOS login, add Sign in with Apple or document an App Review-compliant basis.

### Analytics and observability

- Replace posthog-js with the supported React Native SDK and compatible Expo dependencies.
- Disable automatic screen capture for Expo Router/React Navigation; emit one reviewed event per route transition.
- Create an event dictionary mapping old names/properties to native equivalents and prevent duplicate events during rerenders/back navigation.
- Exclude email, ZIP/location precision, political interests, ideology/demographics, document bodies, analysis text, generated email content, tokens, and free-form sensitive inputs unless an explicit privacy decision says otherwise.
- Mark sensitive native views as no-capture and reset analytics identity on logout/deletion.
- Production error/crash reporting is an explicit ADR. If added, apply the same redaction and consent policy.

## 5. Web-to-native replacement map

| Web mechanism | Native replacement or decision |
| --- | --- |
| Next Router, layouts, Link | Expo Router stacks, tabs, route groups, redirects, typed links |
| Next Image | expo-image, explicit content-fit, cache policy, placeholders, accessible descriptions |
| next/font | Bundled/Expo-loaded font assets with splash held until required fonts load |
| Server components and SSR | Client queries with cached loading/error states; no server code in app |
| CSS Modules/Tailwind/MUI/Emotion/Radix | Native primitives, typed tokens, approved styling layer, platform controls |
| window, document, browser media queries | Hooks, AppState, useWindowDimensions, appearance/accessibility APIs |
| localStorage and sessionStorage | Tiered SecureStore and nonsecret AsyncStorage/SQLite persistence |
| JavaScript-readable auth cookies | Native Supabase persistence with Keychain/Keystore-backed secrets |
| Browser URL query/hash callback | Expo Linking/Router callback plus PKCE code exchange and allowlisted redirects |
| Canvas and createImageBitmap avatar work | Expo ImagePicker plus ImageManipulator plus native upload bytes |
| ResizeObserver and DOM measurement | onLayout, window dimensions, virtualized-list measurement |
| IntersectionObserver | FlatList/FlashList viewability callbacks |
| CSS hover/focus | Press/long-press/focus/disabled/selected states and haptics where useful |
| Portals/popovers | Native Modal, sheet, menu, or platform presentation |
| Leaflet/browser map | No source use found; do not add a native map unless a parity row proves a requirement |
| Browser Realtime timers | AppState-aware subscriptions plus persisted foreground reconciliation |
| navigator.clipboard | expo-clipboard with user feedback |
| mailto, tel, target blank | Expo Linking with explicit scheme/domain allowlist and capability/error handling |
| CSS masks and currentColor SVG | react-native-svg components or verified tintable assets |
| Fixed/sticky/backdrop/hover effects | Native headers/tabs, list headers, and purposeful native motion |

## 6. Delivery phases and hard gates

Each phase is a small vertical milestone. The primary agent keeps only one formal milestone in progress, updates PARITY_LEDGER.md, and records evidence. A phase cannot be marked complete if any required check is absent or inconclusive.

ADR-012 is a sequencing exception, not a gate waiver. While Phase 0 remains the
formal active gate and reports `BLOCKED`, dependency-independent implementation
may proceed inside this mobile repository using provisional fail-closed
configuration and deterministic development-only mocks. Later-phase work may
be present without that phase being accepted. No parity, contract, evidence,
platform, security, or release status advances until its original gate and
governed evidence pass.

### Phase 0 — Freeze, decisions, accounts, and security contract

Deliverables:

- Reconfirm immutable source Git commits/status and take an inventory snapshot without writing there.
- Verify current official Expo/React Native/Node/Android/iOS compatibility; record ADR-001 and pin versions.
- Establish app name, slug, scheme, iOS bundle identifier, Android application ID, EAS project/owner, environments, and supported OS/device matrix.
- Establish Apple Developer/App Store Connect and Google Play Console access, signing ownership, review contact/demo-account strategy, privacy-policy URL, support URL, and Google deletion URL.
- Prepare local Xcode/simulator and Android/JDK/SDK/emulator toolchains; connect a physical iPhone through a development build or TestFlight when the operator-controlled platform path is available, or retain the exact external prerequisite as `OPERATOR_BLOCKED` under the exit gate. Install Maestro and optional Watchman.
- Decide auth providers, session storage, server cache/persistence, SVG assets, fixture-backed launch behavior, optional push scope, analytics/crash reporting, tab order, Search/Tracking placement, anonymous browsing contract, and backend hardening ownership as ADRs.
- Capture sanitized API contracts and web/Figma visual baselines in the mobile repository, CI artifacts, or system temporary paths.
- Open `docs/BACKEND_SECURITY_RELEASE_CHECKLIST.md` for the stop-ship findings in Section 8.

Exit gate: identifiers/accounts/environments are unambiguous; both platform paths are runnable or documented as an operator-blocked external prerequisite; ADRs are accepted; source baseline is unchanged; security ownership is assigned; and the required sanitized visual and operation-specific contract baselines are captured from approved Figma and authorized deployed-contract evidence.

### Phase 1 — Scaffold and continuous verification

Deliverables:

- Create the Expo application in a system temporary directory with the pinned stable template, then merge scaffold files into this repository without overwriting planning documents.
- Strict TypeScript, formatting/linting, import boundaries, environment schema, app config, Expo Router typed routes, splash/icon placeholders, EAS profiles, and CI.
- Minimal iOS and Android development builds plus a deterministic test screen.
- Install only reviewed dependencies through Expo's compatibility installer.
- Wire the static, unit, router, contract, device, and artifact harness skeleton.

Current implementation state on 2026-08-09: the pinned Expo SDK 57 scaffold was
generated in a disposable system-temporary directory and selectively merged
under ADR-012. The repository has an exact npm lockfile, project-local Expo
Router, strict configuration, provisional development/preview identity,
fail-closed production identity and release gates, a truthful public foundation
route, and initial unit/component/router/mock-contract plus client-boundary
tests. Exact generator and template provenance is recorded in
`docs/SCAFFOLD_PROVENANCE.md`. This is dependency-independent progress only.
The Phase 1 exit remains unaccepted because full local/CI and both native build
paths have not satisfied the gate.

Exit gate: clean checkout installs reproducibly; typecheck/lint/unit/router tests, Expo Doctor, production export/bundle, secret scan, iOS development build, and Android development build pass.

### Phase 2 — Foundations: tokens, assets, shell, and route policy

Deliverables:

- Token/theme system, bundled fonts, base text roles, icons/assets, primitives, safe-area/keyboard shell, light/dark/reduced-motion behavior, and accessibility defaults.
- Public/auth/onboarding/app route groups, protected/onboarding gates, loading bootstrap, error boundary, offline banner, and not-found handling.
- Native top bars, compact tabs, expanded-width navigation decision, reusable list/detail/sheet patterns.
- Component showcase and QA routes available only in nonproduction builds.

Exit gate: representative primitives and shell match approved web/Figma evidence across small/large iPhone and Android phones, light/dark, 100%/200% text, VoiceOver/TalkBack semantics, rotation, and back gestures.

### Phase 3 — Platform services and typed contracts

Deliverables:

- Supabase native client/session adapter and startup/foreground refresh behavior.
- Deep-link resolver and allowlist for email confirmation, recovery, OAuth, document, politician, and safe intended destinations.
- Typed Edge/PostgREST/RPC/Storage/FastAPI modules, error taxonomy, request timeout/cancellation/retry policy, and contract mocks.
- Query cache/persistence, online/focus managers, user-scoped wipe, and Realtime lifecycle/reconciliation.
- PostHog native provider, event dictionary, consent/privacy rules, and payload tests.

Exit gate: auth restart/refresh/revoke/user-switch tests, deep-link matrix, contract authorization matrix, offline/foreground recovery, analytics redaction, and private-cache wipe all pass on both platforms.

### Phase 4 — Auth and onboarding vertical slice

Deliverables:

- Landing/public entry, sign-in/sign-up behavior, Google OAuth if retained, Sign in with Apple policy compliance, email confirmation, password recovery/reset, resend cooldown, and logout.
- Seven onboarding steps, progress, draft persistence, validation, resume, back/skip behavior where currently supported, avatar select/crop/upload, and completion routing.
- Live profile-card preview with all current semantics.

Exit gate: disposable-user E2E covers new account to confirmation/OAuth to all onboarding steps to app entry to restart persistence to logout/login. Recovery and cancelled/failed OAuth are verified. Visual/a11y parity rows pass on iOS and Android.

### Phase 5 — Public discovery and home feed

Deliverables:

- Home/landing content that remains public, feed pagination/refresh and its My Life/Government Actions/Politicians' Votes tabs, government-actions feed, politicians directory, politician detail, and document detail baseline.
- Native virtualized lists, image placeholders/cache, filters/tabs/chips, share/external-link behavior, skeleton/empty/error/offline states.

Exit gate: anonymous and signed-in access policies match the ledger; pagination/deduplication/cancellation and cached-offline reads pass; scroll and image performance meet budgets; visual/a11y parity passes on representative data extremes.

### Phase 6 — Documents, impact, personal analysis, and contact flow

Deliverables:

- Complete document content and analysis presentation, tracked/saved state, status/sponsor/category/sources, Minute Brief, Main Facts, Real World Impact, Party Stance, Why Now, and Constitutionality.
- Support/oppose/contact controls and the impact/score surfaces actually used by the web product.
- Personal-analysis enqueue/pending/completion/error/retry/foreground reconciliation.
- Contact reasons, stance/tone selection, generated email, safe external contact/phone behavior, and duplicate-submission prevention.

Exit gate: queue/realtime/polling scenarios survive background, app kill, reconnect, duplicate request, token expiry, 429, 5xx, and terminal timeout. No sensitive analytics capture. Server durability/security dependencies are either proven in staging or explicitly block release.

### Phase 7 — Politician intelligence, search, tracking, rankings

Deliverables:

- Politician directory/profile, honor, sources, donations, relevant documents, history, track/untrack, suggested politicians, and all current profile tabs.
- Global search/filter/pagination/history behavior, tracking feeds, and power rankings.
- Clear fixture labeling/behavior for votes, promises, sponsored legislation, and other placeholder metrics until a real backend is authorized.

Exit gate: cross-screen cache invalidation is correct; rapid track/untrack and stale-session cases reconcile; search authorization/pagination/bounds pass; fixture-backed behavior matches the accepted launch decision; both platform E2E suites pass.

### Phase 8 — Profile, settings, privacy, and deletion

Deliverables:

- Settings hub, user profile, public profile/privacy settings, profile-card editor, username validation, ranked interests/demographics, ranking opt-in/visibility, notification/email preferences that really exist, theme, terms/privacy links, avatar update, logout, and account deletion.
- Destructive confirmation, reauthentication if required, progress/partial-failure handling, final local purge, and deleted-user verification.
- Unavailable settings remain visibly disabled only if the accepted launch scope retains them; they are never presented as working.

Exit gate: full-schema/storage deletion test proves no user-linked remnants; delete/revoke/logout clears local tokens, caches, files, subscriptions, and analytics identity. When Sign in with Apple is enabled, Aware data deletes immediately and the separately authorized server reaches a truthful terminal Apple-revocation result through an encrypted, TTL-bounded, idempotent/retriable job without exposing provider credentials to mobile/logs; outage/restart, dead-letter/alert, missing-token, and retention-expiry paths pass. App Store/Play deletion paths and privacy disclosures are complete.

### Phase 9 — Native completeness and resilience

Deliverables:

- Tablet/foldable/landscape/split-screen restructuring for supported classes, not stretched layouts.
- Keyboard/accessory behavior, haptics, pull-to-refresh, platform sheets/menus, links/sharing, status/navigation bar appearance, app lifecycle, connectivity feedback, and recovery from low-memory/process death.
- Optional notifications only if separately scoped backend/device-token/deep-link/privacy contracts are complete.

Exit gate: device matrix, font-scale matrix, orientation/multi-window, lifecycle, offline, reduced-motion, and native-interaction review pass without hiding core functionality.

### Phase 10 — Hardening and parity closure

Deliverables:

- Close every parity ledger row with code, tests, screenshots, data-contract evidence, and reviewer sign-off.
- Security threat model and remediation; RLS/IDOR/auth/deep-link/storage/analytics/secret/dependency checks.
- Accessibility audit with VoiceOver/TalkBack and automated checks.
- Performance profiling for cold/warm start, navigation, virtualized scrolling, images, network/cache, memory, and animation frames.
- Two bounded visual QA passes: one batched defect scan and one confirmation after fixes.

Exit gate: no critical/high security findings, no blocker/major parity defects, required performance budgets met, no unexplained snapshot drift, source repositories unchanged.

### Phase 11 — Beta and release candidates

Deliverables:

- EAS preview/production configuration, version/build numbering, signing, OTA update/runtime policy, rollback plan, environment separation, and release notes.
- TestFlight internal/external testing and Google Play internal/closed testing with real-device smoke matrix.
- Privacy manifest/reasons, App Privacy and Data Safety inventories, permissions copy, account-deletion evidence, export/encryption declarations, content rating, accessibility/privacy/support URLs, screenshots, metadata, and reviewer demo account/instructions.

Exit gate: signed release candidates pass the production-backend smoke suite on physical iPhone and Android; all store checklists and external security P0/P1 blockers are closed or the affected functionality is explicitly removed/feature-flagged with policy approval; rollback and incident owners are named.

### Phase 12 — Submission and post-launch verification

Deliverables:

- Submit approved binaries through EAS/App Store Connect and Google Play; upload complete store metadata/assets through the appropriate console workflow.
- Respond to automated/store-review findings without weakening security or hiding defects.
- Staged rollout, crash/ANR/auth/API/error monitoring, analytics validation, deletion smoke, rollback readiness, and first-24-hour/first-week checkpoints.

Exit gate: both listings are approved and available to the intended rollout cohort; production smoke and observability are healthy; the Definition of Done is signed off.

## 7. Human/account checkpoints

The goal should continue autonomously around these checkpoints and only pause when the specific input is unavoidable:

- Apple Developer/App Store Connect agreements, 2FA, certificates, bundle ID, paid membership, TestFlight review, and final release choice.
- Google Play developer enrollment, app identity, declarations, testers, and final release choice.
- Production/staging public configuration and disposable test accounts. Secrets are entered by the operator through secure environment/console mechanisms, never chat or committed files.
- Supabase dashboard redirect URLs, provider configuration, and Sign in with Apple/Google credentials.
- Approval for any backend/security modification, data migration, production write test, destructive disposable-user deletion, or public submission.
- Final product decisions for fixture-backed features, push notifications, analytics consent, minimum OS versions, tablet support level, tab order, Search/Tracking placement, anonymous browsing, and store listing copy/assets.

Lack of one checkpoint must not stop unrelated implementation or tests. Record it as a named blocker, continue other dependency-independent work, and pause the durable goal only when no safe work remains.

## 8. Parallel backend/security release track

The frontend's current BACKEND_LAUNCH_BACKLOG records 128 production gaps: 27 P0 and 57 P1. It reports deployed/source drift, auth/JWT gaps, destructive/admin risks, three async job routes used by personal analysis/contact returning 404, migrations that cannot reset cleanly, and multiple fixture/placeholder product surfaces. A fresh execution must verify the deployed state; the backlog is a release gate, not proof that every item remains unchanged.

The code audit independently found:

1. /kg exposes unauthenticated graph write/admin operations, including promotion.
2. assign-document-images and delete-images can perform privileged writes without consistently enforced server-side authorization.
3. /analysis-token may issue a worker token when both compared secret values are absent.
4. Redis personal-analysis/contact jobs serialize user access tokens and use at-most-once BLPOP with no durable acknowledgement, retry, dead letter, opaque job ID, idempotency, or queryable status.
5. Expensive user FastAPI/Edge endpoints generally lack explicit rate limits, payload ceilings, and abuse/cost controls.
6. Account deletion treats several table/storage failures as soft and needs a complete current-schema deletion proof.
7. The public user API lacks a complete versioned typed schema/error envelope; curated OpenAPI does not document all callable user routes.
8. Nearly all Edge functions disable platform JWT verification and depend on custom per-function checks, so the deployed allowlist and every authorization path require audit.
9. Public routes may depend on authenticated data surfaces and must be contract-tested anonymously.

Required remediation contract before production:

- Isolate/authenticate admin surfaces and fail closed when required secrets are missing.
- Keep worker/partner/admin keys off clients and rotate anything exposed.
- Replace queued bearer tokens with server-validated user identity and opaque/idempotent job records; add ack/retry/dead-letter/status semantics.
- Restore or version the three required async routes, or remove/feature-flag the affected mobile experiences.
- Reconcile deployed Edge/config/migration drift and prove a clean reproducible database reset in a safe environment.
- Add authorization, RLS/IDOR, payload, timeout, rate-limit, cost, and stable-error contract tests for every mobile-callable endpoint.
- Make deletion transactional or explicitly compensating, observable, retryable, and verifiably complete across current tables/storage/analytics obligations.
- Publish or hand-maintain versioned mobile request/response contracts and a compatibility policy.
- Close all applicable backend P0/P1 release items, or obtain an explicit scope decision removing the affected client capability.

The mobile app can proceed against pinned mocks and an authorized staging environment while remediation runs. It must never add a client-side secret, hidden route, or disabled button as a substitute for server authorization.

## 9. Risk register

| Risk | Impact | Mitigation or evidence |
| --- | --- | --- |
| Web UI is copied literally | Unnative controls, poor accessibility, store-quality failure | Native platform review, safe-area/back/size-class/device gates |
| Browser auth is reused | Broken refresh/recovery/OAuth and exposed tokens | ADR-002, secure storage, PKCE/deep-link/restart/revoke matrix |
| Backend contracts drift | Runtime failures and corrupt UI state | Typed adapters, runtime validation, mock/live contract suite, stable errors |
| App suspension breaks jobs | Permanent pending states/duplicates | Durable server jobs, AppState reconnect, foreground reconciliation, idempotency |
| Cached private data leaks between users | Privacy breach | User/environment namespaces and atomic purge tests |
| Asset conversion changes brand | Visible parity loss | Provenance manifest and automated/human image diffs |
| Custom typography breaks large text | Unusable accessibility modes | Semantic roles, 200% text/device matrix, no fixed-height text containers |
| Fixture-backed views appear live | Misleading product behavior | Explicit scope ADR and parity labels/tests |
| Expo/library transition instability | Build or store rejection | Stable SDK pin, Expo Doctor, compatibility installer, dev-build smoke, API 36 check |
| Missing Apple/Google decisions | Late release stall | Phase 0 account/identifier checklist and early beta path |
| Analytics captures political/sensitive data | Regulatory/trust harm | Event allowlist, no-capture views, payload tests, privacy review |
| Source gets mutated | Lost work and violated instruction | Absolute-path guardrails and status/hash checks every milestone |
| Backlog is assumed fixed without deployment proof | Unsafe production release | Staging/deployed contract probes and signed security gate |
| Over-aggressive parallelism causes conflicts | Lost/incorrect integration | Conflict-free ownership and coordinator review |

## 10. Agent operating model

The primary agent is the integrator and owns the current phase, architecture, dependency graph, immutable-source checks, ADRs, parity ledger, and gate decisions.

Recommended bounded roles, scheduled only when dependencies allow:

- iOS/native UX and build specialist.
- Android/native UX and build specialist.
- Auth/data/contract specialist.
- Design-system/assets/parity specialist.
- Test automation/accessibility/performance specialist.
- Security/privacy/release reviewer.

With four concurrency slots, use one coordinator plus at most three workers. Partition by non-overlapping directories or read-only audits. Never assign two writers to the same route/foundation simultaneously. Every worker handoff includes:

- exact scope and prohibited paths;
- files changed;
- commands and tests run with pass/fail/inconclusive status;
- screenshots/traces/contracts produced;
- assumptions and security/privacy effects;
- remaining risks and recommended next dependency.

The coordinator reviews diffs and reruns the milestone gate. Subagent completion is evidence, not automatic acceptance.

## 11. Change and dependency policy

- Prefer official Expo/Supabase/PostHog guidance and packages maintained for the pinned SDK.
- Add a dependency only with a named capability, maintenance/compatibility/license/security review, bundle/native impact, and removal alternative.
- Keep environment schema and .env.example to names and safe examples only. Production configuration must fail closed on missing or invalid HTTPS URLs or keys.
- Lock versions and use frozen installs in CI. Upgrades are separate reviewed changes with Expo Doctor, native builds, and regression tests.
- Never update the source implementation to make porting easier. Record discrepancies in the parity ledger or a backend issue.
- Commit in milestone-sized, reviewable changes after gates pass. Do not rewrite user history or push/release without explicit authorization.

## 12. Completion linkage

EXECUTION_GOAL.md defines final acceptance. PARITY_LEDGER.md is the feature truth table. TEST_HARNESS.md defines what counts as verified. A milestone is complete only when all three agree and the immutable source baseline is unchanged.

## 13. Dated primary references to recheck at execution

These were current on 2026-08-08. Phase 0 records the reverified versions/policies in ADR-001 rather than treating this list as timeless.

- [Official Codex React Native and Expo workflow](https://learn.chatgpt.com/use-cases/react-native-expo-apps)
- [Codex durable goals](https://learn.chatgpt.com/codex/use-cases/follow-goals)
- [Codex eval-driven iteration](https://learn.chatgpt.com/codex/use-cases/iterate-on-difficult-problems)
- [Expo latest-version reference](https://docs.expo.dev/versions/latest/)
- [Create an Expo project](https://docs.expo.dev/get-started/create-a-project/)
- [Expo plugin for Codex](https://docs.expo.dev/agents/codex/)
- [Expo MCP](https://docs.expo.dev/mcp/)
- [Expo with Supabase](https://docs.expo.dev/guides/using-supabase/)
- [Supabase React Native auth](https://supabase.com/docs/guides/auth/quickstarts/react-native)
- [Supabase native mobile deep linking](https://supabase.com/docs/guides/auth/native-mobile-deep-linking)
- [Expo unit testing](https://docs.expo.dev/develop/unit-testing/)
- [Expo Router testing](https://docs.expo.dev/router/reference/testing/)
- [Expo EAS Maestro workflow example](https://docs.expo.dev/eas/workflows/examples/e2e-tests/)
- [Expo Agent Device](https://docs.expo.dev/agents/agent-device/)
- [PostHog React Native SDK](https://posthog.com/docs/libraries/react-native)
- [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- [Apple account-deletion requirement](https://developer.apple.com/support/offering-account-deletion-in-your-app/)
- [Apple privacy manifests](https://developer.apple.com/documentation/bundleresources/privacy-manifest-files)
- [Google Play target API requirement](https://developer.android.com/google/play/requirements/target-sdk)
- [Google Play account-deletion requirement](https://support.google.com/googleplay/android-developer/answer/13327111)
- [Google Play Data Safety](https://support.google.com/googleplay/android-developer/answer/10787469)
- [Google government-information policy](https://support.google.com/googleplay/android-developer/answer/9514050)
- [Expo store submission](https://docs.expo.dev/deploy/submit-to-app-stores/)
