# Staged Test, QA, and Release Harness

Status: harness specification; implementation begins with Phase 0/1 after the fresh-session goal launch

## 1. What counts as verified

A result is verified only when the requirement has a deterministic test or review procedure, the procedure ran against the intended build/environment, the evidence is retained, and the result maps to a parity-ledger ID.

The harness follows five rules:

1. No false green. Missing devices, credentials, fixtures, endpoints, measurements, or evidence are BLOCKED or INCONCLUSIVE.
2. Test behavior, not implementation details. Snapshots alone do not prove a flow.
3. Keep mocks deterministic in pull requests and probe authorized staging separately. Never let a mock prove a deployed contract.
4. Keep iOS and Android visual baselines separate. Never compare raster output across platforms.
5. Use a bounded quality loop inside each milestone: implement, run the complete gate, batch defects, fix them, rerun once for confirmation. Persistent failures reopen the milestone; open-ended cosmetic looping is not allowed.

## 2. Harness architecture

### Test layers

| Layer | Primary tooling | Purpose |
| --- | --- | --- |
| Source lock | Git read-only probes plus a mobile-repo script | Prove both reference repositories remain at the recorded commit and exact working-tree state |
| Static | ESLint, strict TypeScript, Expo dependency check, Expo Doctor, production export | Syntax, types, boundaries, Expo compatibility, configuration, bundling |
| Unit | jest-expo | Pure transforms, reducers/state machines, error mapping, parsers, storage, security logic |
| Component | React Native Testing Library | UI states, behavior, accessibility semantics, input, optimistic state, error/retry |
| Router | Expo Router testing library | Route groups, guards, redirects, params, deep links, back behavior |
| Contract | Typed fixtures, request interception, runtime schema checks, authorized staging probes | API shape, auth/RLS, negative cases, drift, stable errors |
| Device E2E | Maestro with EAS simulator/emulator builds | Critical flows across real native navigation, lifecycle, permissions, links, and backend integration |
| Device inspection | Expo MCP/agent-device plus platform tools | Screenshots, accessibility tree, interaction, performance traces, repeatable native diagnostics |
| Visual | Platform-specific screenshot/geometry comparison plus human approval | Brand and layout parity without cross-platform pixel assumptions |
| Accessibility | RNTL semantics, platform inspectors/scanners, VoiceOver, TalkBack | Roles/names/state, focus, announcements, target size, text scaling, contrast, gestures |
| Security/privacy | Semgrep, CodeQL, secret/dependency/binary scans, SBOM, MASVS review | Client/server trust boundary, authz, secrets, deep links, storage, telemetry, supply chain |
| Performance | Release-build startup/frame/memory/network/image/bundle profiling | User-perceived speed and regression control |
| Release | EAS builds/workflows, TestFlight, Play internal/closed, store checks | Signed artifact and policy readiness |

Use current official package versions compatible with the pinned Expo SDK. React 19 tests must use React Native Testing Library, not deprecated react-test-renderer assumptions.

### Test IDs

Every automated test uses the ledger ID and layer:

    R-005-C-001_feed_loading
    R-007-K-004_document_expired_session
    D-011-E-006_analysis_resume_after_kill
    X-004-R-003_reject_untrusted_callback
    S-008-S-002_deleted_user_has_no_storage_objects

Test output and evidence manifests include these IDs. A test that cannot be traced to a requirement is supporting coverage, not parity proof.

The current validator-regression suite reuses the `X-001-U-*` namespace for historical infrastructure tests. Those names are supporting coverage only and must not be cited as X-001 closure evidence. Before semantic evidence activation, add a governed infrastructure requirement or remap each test to the ledger row it actually proves.

## 3. Stage 0 — immutable source lock and baseline

Create in the mobile repository after implementation authorization:

- source-lock.json containing each source absolute path, branch, commit, exact allowed working-tree lines, audit date, and deployment-contract revision when known.
- scripts/verify-source-lock with read-only Git commands only.
- A machine-readable parity ledger that mirrors PARITY_LEDGER.md and is schema-validated.
- A known-web-debt register seeded from the audit.
- A backend security release checklist with stable stop-ship IDs, explicit ownership/authorization/staging state, required closure evidence, and fail-closed status.
- A machine-readable Phase 0 exit record whose evaluator maps the actual `MIGRATION_PLAN.md` Phase 0 criteria to current repository and external-prerequisite state.
- A machine-readable toolchain baseline that pins provenance, versions, archive hashes, ignored local artifact paths, exact executable probes, and explicit platform blockers without committing toolchain binaries.
- A visual baseline manifest pointing to Figma node IDs, source route/viewport/state, sanitized fixture, theme, font scale, capture date, and image hash.
- Sanitized contract fixtures with provenance and explicit live/fixture/unavailable labels.

The standalone production source-lock command is pinned to the repository-root `source-lock.json`; alternate lock files are library-test inputs and can never produce a production source-lock claim. The production Phase 0 preparation wrapper accepts only `mode`. Path overrides belong only to disposable fixture validation in the test wrapper. Replacing any verifier always adds an untrusted-result finding and cannot produce a verified Phase 0 result.

`node scripts/verify-phase0-baseline.mjs` validates the fail-closed preparation
artifact and its semantic locks. Its internal validity is never Phase 0 exit
readiness. `node scripts/verify-phase0-exit.mjs` is the separate production
evaluator for the actual Phase 0 exit gate in `MIGRATION_PLAN.md`; its wrapper
also accepts only `mode`. Full mode requires the canonical live source-lock
result, while `--portable` preserves the preparation checks but must report the
source criterion unsatisfied. The current full and portable exit evaluations
remain `BLOCKED`. A zero process exit from either validator means its report was
evaluated successfully; it does not override `phase0Ready: false`,
`phase0ExitReady: false`, or `status: "BLOCKED"`.

The current preparation contracts freeze the truthful Proposed ADR and
unauthorized backend-checklist state. A later operator decision cannot be
represented by changing those values alone: the approval evidence contract,
status authorities, schemas, frozen semantic checks, and exit record must be
updated together and reviewed. The regression suite rejects a synthetic
all-green mutation until those typed transition contracts exist; test data is
never production approval or exit evidence.

`node scripts/toolchains/verify-phase0-toolchains.mjs --portable` validates the
committed toolchain definition only. It must not require ignored workstation
artifacts, execute local toolchain binaries, or claim either platform runnable.
It reports `status: "BLOCKED"`, `phase0ToolchainBaselineReady: false`, and no
local artifact verification. Full local mode verifies each of the four exact
ignored prepared archives by size and SHA-256, checks the pinned digest of each
complete extracted tree before and after execution, then checks the Node, npm,
Temurin JDK, and Maestro executables as regular executable files with the
exact recorded version output. Maestro's probe confines its Java/runtime state
to ignored `artifacts/toolchains/runtime` paths without changing `HOME`. Even
when all four probes pass, the report remains `BLOCKED`: those tools do not
prove a runnable iOS or Android platform. Neither mode accepts licenses or
agreements. In particular, Android SDK command-line tools, API 36 platform/build tools,
emulator/AVD, and `adb` remain operator-gated until the operator reviews and
accepts the Android SDK license terms. That recorded external prerequisite does
not prove Android execution, build, emulator, or device evidence, and it does
not scaffold the application.

Run the source lock:

- before and after every phase;
- before accepting any subagent work;
- in every pull request and release workflow only when both exact source trees are provisioned as authorized read-only inputs; otherwise the lane must report `BLOCKED`, never `PASS`;
- immediately after any command accidentally invoked from a source path.

The frontend's approved non-clean files are part of the expected state. The guard compares exact porcelain output, not merely clean versus dirty, and fingerprints every approved status path. Each fingerprint target and every path component must remain a non-symlink regular-file path; identical bytes behind a symbolic link are not accepted. Any new line, file-type mismatch, content mismatch, or commit mismatch is a hard stop. The verifier does not reset, stash, clean, or repair source.

Git status does not report ignored writes. The guard therefore proves the recorded commit and non-ignored working-tree contract, not the absence of changes in ignored paths. Source inspections must still use read-only commands and a read-only sandbox or mount where available; an ignored cache or artifact created in either source repository is a stop condition even if the guard remains green.

The lock records workstation-absolute paths and the frontend baseline includes approved untracked files that a normal Git checkout cannot reproduce. Hosted CI may run schema and negative-unit validation, but it cannot claim a full source-lock pass until an authorized mechanism provisions both exact trees, including the approved non-clean content, through a read-only mount at the recorded paths or a separately reviewed path-remapping contract. Do not copy unsanitized source artifacts into this repository to make the lane green.

Baseline authority reconciliation for every data flow:

1. frontend call site and normalization;
2. local Edge/FastAPI implementation;
3. deployed route/function behavior in an authorized environment;
4. production/staging database schema and policies.

Where these differ, mark the contract blocked and choose a version explicitly. Never let source code alone certify production.

Stage 0 exit is decided by `node scripts/verify-phase0-exit.mjs`, not by a
successful preparation-validation command. The evaluator requires:

- identifiers, accounts, environments, provider authority, and public/legal ownership to be unambiguous;
- both iOS and Android platform paths to be runnable or recorded as genuine operator-blocked external prerequisites;
- every Phase 0 ADR to be Accepted;
- the canonical full immutable-source lock to pass;
- backend security ownership, separate authorization, and an authorized staging revision to be assigned; and
- all 23 visual baselines and all six contract-fixture families to have approved, sanitized, operation-specific evidence rather than inventory-only placeholders.

The current evaluator reports `BLOCKED`. No structural, portable, contract, or
evidence-policy validation may substitute for any unmet exit criterion.

## 4. Stage 1 — static, unit, and router gates

### Required scripts after scaffold

    npm run verify:source-lock
    npm run format:check
    npm run lint
    npm run typecheck
    npm run test:unit -- --ci --coverage
    npm run test:component -- --ci
    npm run test:router -- --ci
    npm run test:contract:mock -- --ci
    npm run test:security
    npx expo install --check
    npx expo-doctor
    npm run export:production

A passing run requires:

- frozen lockfile install succeeds on a clean checkout;
- zero lint errors and zero unreviewed warnings;
- strict TypeScript covers app, tests, scripts, config, and contract code;
- Expo dependency compatibility and Doctor produce no unapproved findings;
- production export succeeds for supported targets;
- no circular or forbidden feature/data import boundary;
- no raw fetch or raw Supabase call outside the typed transport modules;
- no committed secret or unsafe environment name/value;
- source lock passes before and after.

### Unit coverage requirements

Critical security/state modules need complete requirement and branch coverage:

- secure session storage, size/chunk handling, atomic failure recovery;
- auth refresh and user-switch state machine;
- route guards and deep-link parser/allowlist;
- account-deletion client state machine and local purge;
- analytics consent/redaction;
- environment validation and HTTPS enforcement.

Domain/data targets:

- 90% statements/functions and 85% branches for auth, data contracts, storage, route guards, onboarding logic, tracking state, pending jobs, and deletion modules.
- 80% statements/functions and 75% branches overall at first production candidate, ratcheted upward without reducing an existing threshold.
- Generated files and declaration-only modules may be excluded with a documented reason. UI line coverage never substitutes for component/E2E behavior.

Required pure tests include:

- response normalization and legacy/null payloads;
- date/number/currency/status formatting;
- auth and API error mapping;
- session persistence/recovery/concurrent refresh;
- trusted and malicious deep links;
- onboarding resume and every validator;
- ZIP input/lookup state;
- avatar MIME/size/dimension/path decisions;
- optimistic track/untrack, dedupe, rollback, user isolation;
- cache keys and user/environment namespace;
- pending-job persistence/reconciliation/idempotency;
- analytics event allowlist and redaction;
- external URL/scheme allowlist;
- deletion purge ordering and partial failure;
- feature-flag/unavailable-surface rules.

### Router matrix

Use Expo Router's testing utilities outside app/ to cover:

- signed-out root, public route, protected route, and intended destination;
- signed-in incomplete-onboarding route;
- signed-in complete route;
- boot/loading/error/offline profile state;
- expired/revoked session;
- user switch;
- each onboarding resume point;
- nested document/politician/settings routes and no incorrect active tab;
- Search and Tracking accepted entry points;
- OAuth/confirmation/recovery callbacks in cold/warm states;
- document/politician universal/app links;
- malformed/untrusted links and open redirects;
- iOS back stack intent and Android back/predictive-back integration boundaries.

Stage 1 exit: every command passes locally and in CI; thresholds hold; no ledger row is marked verified yet solely from these tests.

## 5. Stage 2 — deterministic component and state catalogue

Convert the three source QA routes into a development-client-only native specimen surface. Production builds must remove it structurally, not hide it with an obscure gesture.

Every remote component must expose deterministic fixtures for applicable states:

- initial/loading and delayed loading;
- populated short and long content;
- empty;
- partial/null/legacy payload;
- error with retry;
- offline with and without cached data;
- timeout;
- unauthorized/expired/revoked;
- 404, 409, 429, and 5xx;
- disabled and in-flight;
- optimistic success and rollback;
- stale data and foreground resume;
- large text and long localized string;
- dark/light/increased contrast;
- reduced motion;
- image missing/slow/corrupt;
- permission denied/limited/cancelled where applicable.

Component assertions include:

- accessible role, name, state, value, and hint;
- semantic heading/list relationships;
- deterministic focus order;
- focus restoration after sheets/dialogs;
- live-region/announcement behavior for errors, pending, success, copied, and changed state;
- minimum hit area and spacing;
- keyboard type, return behavior, autofill/content type, secure entry;
- disabled controls do not fire;
- destructive actions require the intended confirmation;
- retry performs one request and duplicate taps do not duplicate mutations;
- no sensitive value enters analytics or logs.

The catalogue produces platform-specific screenshots and accessibility-tree snapshots. Accessibility-tree snapshots supplement behavior assertions; they are not accepted as the sole test.

Stage 2 exit: every reusable remote primitive has all applicable states and the release-exclusion test proves the catalogue/debug fixtures are absent from production.

## 6. Stage 3 — contracts, integration, and deterministic data

### Transport rule

Screens and feature hooks use only the typed transport/query layer. That layer owns:

- public/authenticated endpoint allowlist;
- base URL normalization and HTTPS production enforcement;
- authorization headers;
- request ID/correlation propagation;
- timeouts and cancellation;
- bounded retries with jitter and retryable-method rules;
- idempotency key where supported;
- request/response runtime validation;
- stable app error taxonomy;
- redacted diagnostic metadata.

### Contract matrix

For every mobile-callable Edge, PostgREST/RPC, Storage, Realtime, and FastAPI operation:

- expected success and accepted nullable/legacy shape;
- malformed request/body;
- missing auth;
- expired/revoked/wrong-audience auth;
- wrong user/IDOR attempt and RLS isolation;
- forbidden role/scope;
- unknown resource;
- duplicate/conflict;
- payload and pagination boundaries;
- 429 and Retry-After;
- timeout/cancellation/network loss;
- 5xx/malformed JSON/schema drift;
- no browser Origin header;
- log/analytics redaction;
- logout/user-switch cancellation.

The client binary allowlist test proves no admin, worker, Franklin, KG, Signals, Good Party, service-role, deletion-admin, image-admin, provider, or private-key route/string is reachable or bundled.

The Phase 0 registry at `docs/contracts/operation-schema-registry.json` mirrors
the six audited contract families and all 28 broad inventory groups. Every
group is currently `UNRESOLVED`, with zero atomic operations or fixtures.
`node scripts/contracts/verify-contract-evidence.mjs` validates that blocked
state, the pinned source-lock/audit hashes, and the strict v1 structural
schemas. Its exit-zero `status: "BLOCKED"` means the artifact is internally
consistent; it is not deployed-contract proof and cannot make a family READY.

### Test environments

Pull requests:

- deterministic intercepted network fixtures;
- mock Supabase/FastAPI behaviors;
- external LLM output mocked to stable schemas, never exact prose expectations.

Nightly/merge staging:

- disposable per-run accounts and run_id;
- deterministic seeded documents, politicians, profiles, tracking, demographics, job rows, and image cases;
- actual RLS/Auth/Storage/Realtime/Edge/FastAPI integration where authorized;
- external AI canary checks schema, source/provenance, latency, redaction, and error handling, not literary equality;
- cleanup is verified, not assumed.

Production:

- read-only health and safe public/auth smoke by default;
- no write, destructive, account-deletion, provider-cost, or admin probe without explicit release approval and disposable assets;
- production responses/logs are redacted before evidence retention.

### Async jobs

Personal analysis and contact flows require tests for:

- unique opaque job ID and idempotency;
- duplicate request;
- producer success and failure;
- worker crash before/after claim;
- acknowledgement, retry/backoff, maximum attempts, dead letter;
- token expiry without putting the bearer token in queue data;
- durable queryable pending/success/error state;
- Realtime subscription before/after insert and missed event;
- polling fallback;
- app background, kill, offline, foreground, and reinstall/login reconciliation;
- stale job timeout and user-visible recovery;
- user isolation and deletion while pending;
- telemetry redaction and queue-depth/age alert.

Until the corrected server contract exists, these cases stay BL-BE. A client timer or localStorage equivalent cannot satisfy the gate.

### Migration/deployment drift

CI or the separately authorized backend workflow must prove:

- clean database reset from migrations in an isolated environment;
- schema diff reviewed;
- every function in deployed inventory maps to source/config and expected JWT mode;
- mobile contracts match the deployed revision;
- account deletion covers current tables/storage;
- all applicable P0/P1 backlog items are revalidated.

Stage 3 exit: every used operation has positive/negative contract coverage; unreviewed drift fails CI; staging data cleanup passes; backend-blocked rows remain visibly blocked.

## 7. Stage 4 — device E2E

Use Maestro as the primary black-box flow runner with EAS-built iOS simulator applications and Android emulator APKs. Use Expo MCP/agent-device and platform tools for semantic inspection, screenshots, profiling, and targeted diagnostics. Do not make physical iPhone evidence depend on Expo Go if the pinned SDK/native modules require a development build.

### Critical flow suites on both platforms

1. First launch, privacy/analytics choice, public browsing.
2. Email sign-up, confirmation link, sign-in, restart, refresh, logout, re-login.
3. Google OAuth and Sign in with Apple where shipped, including cancel/error/account-link behavior.
4. Password-reset request and cold/warm/foreground recovery links, expired/reused link.
5. Onboarding resolver and every step, validation, skip/optional rules, restart/resume, back, completion.
6. Avatar pick, cancel, limited/denied permission, invalid/corrupt/oversize/HEIC, upload/retry.
7. Home tabs, refresh, pagination, empty/error/offline/cache, tracked-state consistency.
8. Government Actions search/filter/track and document navigation.
9. Document content, source links, support/oppose, share, personal-analysis lifecycle.
10. Contact reasons/email lifecycle, clipboard, dialer, external contact form, unsafe-link rejection.
11. Politician directory/filter/detail/tabs/track and fixture-unavailable behavior.
12. Search, Tracking, Power Rankings, cross-screen cache invalidation.
13. Settings/profile/privacy/preferences/theme/terms/privacy.
14. Logout/user switch and exhaustive private-state wipe.
15. Disposable-user account deletion and exhaustive postconditions, including immediate Aware-data deletion plus server-side Sign in with Apple revocation success, already-invalid idempotency, outage/restart retry, dead-letter/alert, missing-token, retention-expiry, and truthful pending/terminal behavior when enabled.
16. Background/foreground, process kill/relaunch, network switch/offline, low-memory recovery.
17. Deep links from terminated/background/foreground states.
18. Release exclusion of QA/debug/admin/fixture-only surfaces.

### Device matrix

At minimum:

- iOS compact phone simulator, current standard/large phone simulator, and the user's physical iPhone.
- Android compact/low-mid emulator, current standard/large emulator, and a physical or reputable device-lab Android.
- Light and dark.
- 100%, intermediate, and 200% text size.
- Reduced motion/remove animations on and off.
- Portrait and landscape where supported.
- Slow, intermittent, and offline network.
- Supported minimum and current OS versions.

If tablets are shipped, add one iPad and one Android tablet class, both orientations, plus iPad multitasking/Android multi-window. If Android foldables are in the supported matrix, test folded, unfolded, tabletop, and hinge-aware layouts. Simulators provide breadth; at least one real phone per platform provides release truth.

A new personal Google Play account may require verification using a physical Android device and may require 12 opted-in testers for 14 continuous days before production access. Account readiness is checked in Phase 0 rather than discovered at submission.

### Retry and flake policy

- One recorded retry is allowed for a suspected network/device-lab transient.
- Two failures are a failure.
- A repeated flake may be quarantined only with owner, root-cause issue, expiry date, affected ledger rows, and a non-flaky replacement gate.
- Quarantined critical auth/deletion/security flows block release.
- Retries, original failure artifacts, and final status remain visible in the manifest.

Stage 4 exit: all critical suites pass both platform builds; D rows have physical/device-lab evidence; no hidden retries or shared/destructive QA users.

## 8. Stage 5 — visual and accessibility verification

### Visual control

- Capture stable clock, locale, time zone, fixture data, image cache, animation state, theme, text scale, device/OS, and build SHA.
- Maintain separate baselines for iOS and Android because font rasterization, native controls, and system bars differ.
- Compare native behavior and hierarchy to Figma/current mobile web evidence, then judge platform-specific adaptation. A platform-native switch or sheet should not be forced into web pixel parity.
- Measure geometry/overflow/truncation/touch regions in addition to pixels.
- Never approve a capture containing loading data when the baseline expects populated data.
- Any zero-measurement, missing screenshot, mismatched fixture, or hidden layer fails closed.
- Run one batched defect scan across the full device matrix, fix the batch, and run one confirmation pass.

Required visual states per major route:

- compact and standard/large phone;
- light/dark;
- normal/200% text;
- content minimum/maximum/null;
- keyboard open where forms exist;
- loading/empty/error/offline;
- selected/disabled/pending;
- sheet/dialog;
- reduced motion where transition differs.

### Accessibility automation

For each interactive surface:

- accessible role/name/value/state/hint;
- heading and list semantics;
- logical reading/focus order;
- focus capture/return for modal presentation;
- error identification and announcement;
- non-color state cues;
- iOS 44pt and Android 48dp minimum targets with spacing;
- contrast in light/dark/increased-contrast modes;
- text zoom without clipping/loss/overlap;
- Reduce Motion/Remove Animations;
- keyboard/switch-control viability where applicable;
- image decorative/meaningful labeling and politician-image credit access;
- external-link/dialer/copy feedback.

Manual release checks:

- VoiceOver on the user's physical iPhone.
- TalkBack on a physical/device-lab Android.
- Apple Accessibility Inspector.
- Android Accessibility Scanner and Play pre-launch accessibility report.
- Real one-handed use, edge-swipe Back, Android predictive Back, keyboard, permission prompts, and system text-size settings.

Stage 5 exit: no blocking accessibility defect, no unapproved visual diff, and every V/A ledger row has separate platform evidence.

## 9. Stage 6 — security, privacy, performance, and observability

### Security and privacy

Required:

- Threat model covering app, deep links, local storage/cache, Supabase, Edge, FastAPI, Realtime, Storage, queues, analytics, AI processors, external links, builds/OTA, and CI.
- Semgrep and CodeQL for mobile JS/TS and separately checked-out authorized backend code.
- Secret scan, dependency audit, SBOM/license report, and native binary/string/config scan.
- OWASP MASVS/MASTG review.
- RLS/IDOR/authorization negative matrix.
- Secure-store size/corruption/atomicity tests.
- Deep-link and redirect allowlist/fuzz tests.
- No service-role, QA credentials, production user data, source maps, debug menu, admin URL/key, or fixture claim in release binaries.
- Permission manifest and runtime prompts exactly match used features and store disclosures.
- PostHog/crash/log/network payload tests prove sensitive fields are blocked.
- Logout/deletion/revoke/user switch clear all private local state.
- Account deletion verifies auth, every current user-linked table/object/job, analytics identity, and applicable processor obligations.
- Direct Privacy access, analytics consent, AI-processing disclosure, data retention/deletion, government non-affiliation, and primary-source links match real behavior.

Fail release on reachable critical/high vulnerability, hardcoded secret, broken authorization, unreviewed sensitive telemetry, deletion remnant, or materially false privacy/store declaration.

### Performance

Measure release builds, never Expo Go. Phase 1 establishes fixed-device baselines; after that, an unapproved regression greater than 10% fails.

Track:

- cold and warm start-to-interactive with deterministic local bootstrap and separately with staging network;
- navigation transition latency;
- JS and UI frame times and frozen/janky frames;
- memory peak and growth over repeated navigation cycles;
- long-list scroll smoothness and virtualization;
- image download/decode/cache size and placeholder stability;
- API count, duplicate/N+1 requests, payload size, cancellation, cache hit rate;
- JS bundle, native binary, assets, and OTA payload size;
- battery/network behavior for Realtime and polling.

Provisional targets to ratify on fixed Phase 1 devices:

- warm start-to-interactive at or below 1 second;
- cold local-bootstrap start at or below 2.5 seconds on the fixed current iPhone and 3 seconds on the fixed mid-range Android;
- no visible skeleton/content layout jump;
- no unbounded memory growth across ten representative navigation cycles;
- no per-card tracked-state network request;
- responsive gesture/scroll paths sustain the display's expected frame cadence without repeated long JS/UI stalls.

When a target is hardware-inappropriate, replace it with a stricter evidence-based device-specific budget in an ADR; do not waive measurement.

### Observability

Mobile:

- approved crash/error reporting plus consent-gated PostHog;
- redacted email, tokens, ZIP/demographics, analysis/generated-letter/contact content;
- release/build/runtime/environment tags;
- navigation breadcrumbs and unhandled JS/native errors;
- redacted network timing/correlation IDs;
- uploaded source maps stored with access control, not bundled for users.

Backend release dependency:

- structured JSON logs;
- request/correlation ID from mobile through Edge/API/worker;
- tracing/error capture;
- actionable readiness/dependency health;
- alerts for 5xx and p95, 401 spikes, queue depth/age, retry/dead-letter, job freshness, Realtime lag, Supabase/Redis failure.

Stage 6 exit: scans and threat-model findings meet policy, approved budgets pass, signed build smoke has zero crash/ANR/hang, and release dashboards/alerts are exercised.

## 10. CI and release matrix

| Trigger | Required lanes |
| --- | --- |
| Every pull request | Source-lock schema/negative tests and a full guard only with authorized read-only source provisioning (otherwise explicit blocking result); frozen install; Expo install check; Expo Doctor; format/lint/typecheck; unit/component/router/mock-contract; coverage; production export; secret/dependency/Semgrep scans |
| Native/config/dependency change | iOS simulator and Android API 36 development/preview build; binary/config/permission/privacy-manifest inspection |
| Merge queue and main | Both-platform smoke E2E; deterministic visual/a11y catalogue; authorized staging contract probes; artifact manifest |
| Nightly | Sharded full Maestro iOS/Android; staging/local-service integration in disposable workspaces; offline/background/kill-resume; performance; full security scan |
| Weekly | Broader OS/device/text-size/locale matrix; physical/device-lab manual accessibility and native-interaction rotation |
| Release candidate | Immutable ipa and aab; full suites; threat/privacy/store checks; SBOM/checksums; physical iPhone and Android sign-off; TestFlight/Play internal upload |
| External beta | Manual approval after applicable backend P0/P1, auth, deletion, privacy, async-route, observability, and tester checks pass |
| Store submission | Separate explicit manual approval; never automatic from a passing pull request |
| Post-release | Staged rollout smoke, crash/ANR/auth/API/job/deletion monitoring, rollback drill/readiness, 24-hour and 7-day reviews |

TestFlight external beta, Play closed beta, and store submission remain blocked until the backend P0/P1 set is independently revalidated/remediated or affected features are removed/feature-flagged through an approved decision.

`.github/workflows/phase0-portable.yml` is the preparation-only hosted lane. It
runs source-lock definition validation, every portable unit suite, parity,
the fail-closed Phase 0 preparation validator, the toolchain definition in
portable mode, the separate Phase 0 exit evaluator in portable mode, the
unresolved contract registry, and the blocked evidence policy.
Portable unit output is pinned to the reviewed inventory: 243 governed test
IDs, 238 passes, and five explicit full-only skips. Missing tests, extra skips,
duplicate IDs, or invalid ID grammar fail the lane and require a reviewed
workflow update rather than silently shrinking coverage. The toolchain
report must validate its definition while reporting no local artifact check,
no runnable-platform proof, `phase0ToolchainBaselineReady: false`, and
`status: "BLOCKED"`. The exit report must remain internally valid while
explicitly reporting
`phase0ExitReady: false`, `sourceLockVerified: false`, and `status: "BLOCKED"`.
Hosted CI cannot access the two workstation source trees. A separate required
job named `Immutable source lock - BLOCKED` therefore exits nonzero. Neither
`--schema-only` nor `--portable` is a source-lock, toolchain-execution,
evidence, or Phase 0 pass.

## 11. Evidence and retention

Generated evidence is never written to either source repository. Locally it goes to ignored artifacts or test-results paths; CI uploads it.

Ledger references will use the constant selector `SELF`. A trusted verifier
resolves it to the checked-out mobile `HEAD`, then validates the generated root
at `artifacts/<HEAD>/evidence-index.json`. This avoids embedding a commit's own
SHA inside that same commit. The proposed policy and schemas are documented in
`docs/evidence/`; the policy remains `PROPOSED_BLOCKED` and the verifier cannot
return READY in this version.

    artifacts/<mobile-sha>/<platform>/<os>/<device>/
      manifest.json
      junit.xml
      coverage/
      contracts/
      screenshots/
      visual-diffs/
      videos/
      accessibility.json
      performance.json
      traces/
      security.sarif
      sbom.json
      build-checksums.json
      release-report.md

manifest.json records:

- frontend/backend commit and exact status baseline;
- deployed schema/function/contract revision;
- mobile commit, dependency-lock hash, app version/build/runtime version;
- workflow/run ID and environment name without secrets;
- platform, device, OS, locale, time zone, text scale, theme, motion/contrast settings;
- fixture/seed version and disposable run ID;
- commands, timestamps, exit codes, retries/flakes, findings;
- artifact hashes and redaction status.

The Phase 0 preparation validator currently hard-blocks every parity `IMP`/`VI`/`VA`/`PASS`/`DEF-A` and every contract-fixture `READY` transition. The separate Phase 0 exit evaluator does not weaken or remove those locks. The v1 evidence validator loads the hashed ledger and enforces structural status, platform, result, deferral, review, redaction-descriptor, build, fixture, closure-reference, and source-lock relationships. It also emits explicit blockers because raw TAP/JUnit parsing, platform build inspection, contract-fixture validation, scanner execution, typed release exclusions, provider-backed review provenance, ADR-011 source provisioning, and final attestation are not implemented. Remove the ledger hard blocks only after an Active policy and fixed, pinned, non-injectable adapters verify the exact index, underlying evidence, and signer workflow. A path, nonempty JSON file, matching test-ID string, self-declared review, or injected verifier closure is never sufficient evidence.

Retention:

- Release-candidate/store evidence and SBOM/checksums are retained permanently with the release record.
- Main/nightly evidence follows a documented retention window sufficient for trend comparison.
- Pull-request failures retain original and retry artifacts.
- Network logs and fixtures are redacted; production user content is never retained as test evidence.

## 12. Severity and gate policy

- P0: credential exposure, broken authorization, destructive/data-loss/privacy breach, unsafe production/admin access, store-critical legal violation. Stop affected work and release immediately.
- P1: core flow unavailable, persistent crash/hang, auth/deletion failure, major inaccessible path, backend 404 for shipped function, widespread incorrect data. Blocks milestone and release.
- P2: meaningful localized functional/visual/accessibility/performance defect. Blocks the affected ledger row and normally the phase.
- P3: minor polish/documentation issue with no material task impact. Must have owner and target milestone.

Release quality gate:

- zero open P0/P1;
- all required ledger rows PASS on iOS and Android;
- no unresolved backend P0/P1 used by release scope;
- no product fixture/sample/placeholder or false available surface;
- every used endpoint has positive/negative contract coverage;
- no unapproved visual diff or blocking accessibility issue;
- critical Maestro flows pass both platforms and required physical devices;
- zero crash/ANR/hang in signed release smoke;
- approved performance baseline not regressed;
- no secret, reachable critical/high vulnerability, or service-role key in binaries;
- privacy/consent/AI/government-source behavior matches store declarations;
- reviewer/demo environment and backend are live;
- source-lock guard passes.

## 13. Store-specific harness gates

### iOS

- Stable bundle ID, App Store Connect ownership, signing, EAS project, version/build numbering.
- Build with the current Apple-required Xcode/iOS SDK reverified at execution and submission.
- Sign in with Apple if Google social login remains.
- If Sign in with Apple is enabled, prove immediate Aware-data deletion plus an encrypted, TTL-bounded backend revocation job through success, already-invalid, outage/restart retry, dead-letter/alert, missing-token, and expiry paths; inspect the mobile binary and logs for absence of the Apple private key, client secret, and provider token.
- Custom/universal links, associated domains, Supabase callbacks, cold/warm recovery.
- Entitlements, permission purpose strings, privacy manifest/required-reason APIs, SDK manifests.
- Photo access only when avatar selection is invoked; denial and limited access verified.
- App Privacy disclosures for Supabase, PostHog, crash reporting, AI processors, ZIP, identifiers, usage, generated letters, retention/deletion.
- ATT only if actual behavior meets Apple's tracking definition.
- Direct in-app deletion and Privacy/Terms/support links.
- Government/non-affiliation/source and news-category review as applicable.
- App Store Connect DSA trader/non-trader status declared; if distributing in the EU as a trader, address, phone, and email are verified for product-page display.
- Reviewer demo account and notes for AI summaries, async jobs, sources, and external contact actions.
- TestFlight internal first, external review only after security/backlog gates, physical iPhone sign-off.
- Prove a genuinely native app rather than a repackaged website.

### Android

- Stable package name, Play App Signing, production aab.
- Target Android API 36 from the outset unless current policy becomes stricter.
- Inspect 64-bit native libraries and AAB/APK alignment for 16 KB pages, run release smoke on an Android 15+ 16 KB environment, and retain `PAGE_SIZE=16384` plus `zipalign -c -P 16` evidence.
- Internal then closed testing; verify whether the account needs 12 opted-in testers for 14 days and physical Android verification.
- Verify developer identity and package registration applicability for the September 2026 regional Android enforcement and later global rollout.
- Data Safety for the app and every SDK.
- In-app deletion plus a functional external web deletion-request resource.
- Government-app declaration, unaffiliated disclosure, and easily verified primary sources.
- Content rating, target audience, app access credentials, ads/permissions declarations, Privacy/support URLs.
- Pre-launch report with dedicated credentials and deep links; clear stability, accessibility, security, and performance findings.
- Physical/device-lab Android sign-off before production.

EAS Submit uploads binaries. Store screenshots, metadata, questionnaires, reviewer instructions, policies, and rollout controls remain separate evidence/gates.

## 14. Goal-driven execution

Use one durable /goal for the full migration. Within it:

1. Read the current phase and ledger.
2. Assign conflict-free subagent work.
3. Implement only dependency-ready items in the mobile repository.
4. Run the entire phase gate, not a convenient subset.
5. Classify and batch defects.
6. Fix the batch and run one confirmation pass.
7. Update evidence, ledger, ADRs, and memory.
8. Verify source lock.
9. Advance only when the exit gate passes; otherwise continue safe independent work or report a genuine external blocker.

This replaces an undefined /loop with a durable objective plus explicit eval-driven loops. It continues across turns without claiming success early and still prevents unbounded cosmetic iteration.
