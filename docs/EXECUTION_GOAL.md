# Durable Execution Goal: Ship Aware Consumer Mobile

This file is the complete objective contract for the fresh implementation session. Reading it does not authorize work in the immutable source repositories. The operator launches it from the mobile repository with /goal.

## Objective

Build, verify, and release a production-grade Expo/React Native version of Aware Consumer for iOS and Android in /Users/omidebrahimi/Desktop/Projects/Aware-Consumer-Mobile.

Preserve the current product's intended behavior, design language, content, access gates, Supabase/FastAPI semantics, data ownership, accessibility, and privacy while reconforming the interaction model to each native platform. Continue autonomously across turns and milestones until the Definition of Done is proven or a genuine operator/account/backend authorization blocker leaves no safe dependency-independent work.

## Mandatory first actions

1. Read AGENTS.md, memory.md, MIGRATION_PLAN.md, PARITY_LEDGER.md, and TEST_HARNESS.md completely.
2. Verify the two immutable source repositories against the exact branch, commit, and working-tree baseline in memory.md using read-only Git commands.
3. Confirm the current workspace is the mobile destination, not the source wrapper.
4. Confirm Expo MCP and installed mobile plugins/skills are available.
5. Reverify current official Expo, React Native, Node, Xcode/iOS SDK, Android target API, EAS, Supabase React Native, PostHog React Native, testing, and store requirements. Record dated sources in ADR-001.
6. Create the Phase 0 source lock and machine-readable parity ledger in the mobile repository.
7. Inventory unresolved operator decisions/accounts and batch only the questions that materially block Phase 0. Continue all independent work before waiting.

## Absolute constraints

- Never modify, format, install into, generate into, clean, commit, branch, stash, build, test, or create caches/artifacts in either source repository.
- All implementation and generated artifacts belong in the mobile repository, CI, or a system temporary/disposable workspace.
- Preserve the pre-existing frontend modification exactly. A source-lock mismatch is a hard stop; do not repair it automatically.
- Never expose or copy service-role keys, worker secrets, static partner/admin/provider keys, sessions, cookies, production user data, QA credentials, or unredacted fixtures.
- Do not call or bundle admin, worker, KG, Franklin, Signals, Good Party, image-administration, or other private surfaces.
- Build native React Native screens. Do not ship a WebView wrapper, DOM/CSS transpilation, or hidden website as the application.
- Do not claim fixture, placeholder, disabled, mocked, 404, or unverified behavior as product parity.
- Do not weaken authentication, authorization, RLS, privacy, test gates, or store disclosures to make a build pass.
- Do not push, submit, deploy, alter production data/schema/config, delete any real/shared account, or start public rollout without the specific external-action approval required by AGENTS.md and the operator.
- Do not mark the durable goal complete while a required ledger row, platform, signed build, security/backend gate, or store requirement is unverified.

## Technical direction

- Use the current stable Expo managed/CNG stack selected in ADR-001, Expo Router, strict TypeScript, typed routes, and New Architecture unless an evidenced ADR says otherwise.
- Use npx expo install for Expo-managed native dependencies and frozen installs in CI.
- Keep route files thin, organize feature code by product slice, centralize typed service contracts, and keep server state out of ad hoc global state.
- Implement a native Supabase client with a size-tested Keychain/Keystore-backed session adapter, process lock, AppState refresh lifecycle, atomic purge, and PKCE/deep-link callbacks.
- Implement typed allowlisted Supabase Edge/PostgREST/RPC/Storage/Realtime and FastAPI adapters with runtime validation, stable errors, HTTPS enforcement, timeout/cancellation, bounded retry, and user isolation.
- Use an approved query cache/persistence layer with environment/user namespacing. Persist only approved data. Queue only explicitly idempotent safe mutations.
- Implement Realtime with subscription acknowledgement, teardown, reconnect, and foreground authoritative reconciliation. Do not assume sockets/timers survive suspension.
- Replace browser avatar work with native photo selection/manipulation/upload while preserving server size/MIME/path/ownership rules and permission-denial behavior.
- Replace posthog-js with the native SDK, consent before initialization, manual screen tracking, an event allowlist, sensitive-view capture blocking, and identity reset.
- Extract typed semantic tokens and verified assets from Figma/current design evidence. Preserve IBM Plex Sans and JetBrains Mono intent while supporting native font scaling.
- Follow iOS and Android navigation/control conventions, safe areas/window insets, 44pt/48dp targets, reduced motion, screen-reader semantics, and size-class/window-class restructuring.
- Do not request device location or notification permission for MVP. ZIP remains manual. Push remains out of scope until a complete backend/product/privacy contract is approved.
- Add Sign in with Apple if Google remains a primary iOS sign-in path, unless a reviewed policy decision proves it unnecessary.

## Execution order

Follow every phase and exit gate in MIGRATION_PLAN.md:

0. Freeze, decisions, accounts, source lock, baselines, and backend security contract.
1. Expo scaffold, configuration, CI, and build/test skeleton.
2. Design tokens, assets, primitives, native shell, navigation, and gates.
3. Native auth, deep links, typed contracts, cache, Realtime, and analytics.
4. Complete auth and onboarding vertical slice.
5. Public discovery and home feeds.
6. Documents, personal analysis, and contact flows.
7. Politician intelligence, Search, Tracking, and Power Rankings.
8. Profile, settings, privacy, and account deletion.
9. Native lifecycle, adaptive layouts, and resilience.
10. Security, accessibility, performance, and parity closure.
11. Signed beta/release candidates and store preparation.
12. Approved submission, staged rollout, and post-launch verification.

Do not build all screens before proving one vertical slice. Do not advance past a failed phase gate. Continue safe independent work when one backend/account dependency is blocked.

## Multi-agent method

Use GPT-5.6 Sol with Ultra reasoning and proactive subagents.

- The primary agent owns architecture, integration, current phase, source lock, ADRs, dependency sequencing, parity truth, and gate decisions.
- Use one coordinator and at most three concurrent workers.
- Delegate bounded, dependency-ready work with exact writable directories and prohibited paths.
- Give separate ownership for iOS review, Android review, design/assets, data/auth/contracts, test/accessibility/performance, and security/release as the phase requires.
- Never assign concurrent writers to the same files or foundation.
- Require every worker to return files changed, commands/tests and results, evidence paths, assumptions, security/privacy impact, and remaining risks.
- Review every diff and rerun the complete milestone gate before acceptance.
- Use independent reviewer agents for security, accessibility, platform-native quality, and release readiness; their report is evidence, not automatic acceptance.

## Eval-driven milestone loop

For each milestone:

1. Select the next dependency-ready ledger rows and define exact acceptance tests.
2. Implement the complete slice, including loading, empty, error, offline, timeout, unauthorized, large-content/text, lifecycle, accessibility, analytics/privacy, and rollback states that apply.
3. Run the entire stage gate from TEST_HARNESS.md.
4. Capture machine-readable results and platform evidence.
5. Classify all findings; batch-fix them.
6. Run one complete confirmation pass.
7. Update the parity ledger, ADRs, memory, risk/blocker register, and evidence manifest.
8. Verify the immutable source lock.
9. Advance only when the exit gate passes.

Do not ask the operator to restart phases or prompt continuation. The durable goal continues across turns. Pause only for a genuine external approval/account/credential/product/backend decision after exhausting safe independent work.

## Backend/security release dependency

Treat the current 27 P0 and 57 P1 backlog entries and the independent audit findings as release blockers requiring deployed-state revalidation. In particular:

- unauthenticated privileged/admin surfaces;
- fail-open worker-token/admin-secret logic;
- caller-controlled user access with service-role functions;
- deployed/source/function/migration drift;
- three async routes used by analysis/contact reportedly returning 404;
- queued user bearer tokens and at-most-once jobs without durable status/retry/dead letter/idempotency;
- insufficient auth/RLS/IDOR/rate/payload/cost tests;
- incomplete/soft-failing account deletion;
- fixture/placeholder politician and profile/feed surfaces;
- privacy-policy conflict with unconditional analytics.

Mobile implementation may continue against versioned deterministic mocks and an authorized staging contract. Production-facing affected features remain blocked or are removed/feature-flagged only through an approved product decision. Backend changes require separate authorization and must never be made in the immutable source repositories.

## Required quality gates

Apply TEST_HARNESS.md without reducing it:

- source-lock checks;
- frozen install, lint, strict typecheck, Expo compatibility/Doctor, production export;
- unit, component, router, positive/negative contract, and coverage thresholds;
- deterministic dev-only state catalogue excluded from release;
- Maestro critical flows on iOS and Android;
- separate platform visual baselines and bounded visual review;
- VoiceOver and TalkBack plus target-size/text-scale/reduced-motion/accessibility checks;
- threat model, RLS/IDOR, secret/dependency/binary/SBOM/MASVS/privacy checks;
- release-build startup/frame/memory/list/image/network/bundle budgets;
- staging/deployed contract and backend P0/P1 release proof;
- signed physical/device-lab release smoke;
- App Store and Play privacy, deletion, government-information, AI, signing, metadata, and reviewer requirements.

A missing measurement is not a pass. A mock proves client behavior only, not the server. A simulator proves breadth, not physical-device truth.

## Definition of Done

The goal is complete only when all of the following are true:

1. The mobile repository contains a maintainable Expo/React Native implementation of every in-scope product route and cross-cutting capability.
2. Every required PARITY_LEDGER.md row is PASS on both iOS and Android with linked evidence, or an explicitly approved deferred row is absent/feature-flagged from release without misleading UI.
3. Public, onboarding-gated, authenticated, and protected access semantics match the accepted contract.
4. Native auth, secure persistence, OAuth/Apple, recovery, deep links, refresh/restart/revoke/logout/user-switch, and private-state purge pass on both platforms.
5. Supabase/FastAPI/Realtime/Storage behavior is typed, allowlisted, contract-tested, resilient to lifecycle/network/error cases, and contains no private server capability.
6. Every supported screen has verified loading, populated, empty, error, offline, timeout, unauthorized, large-content/text, dark/light, and accessibility states that apply.
7. Fixture/placeholder/unavailable features are either backed by verified real contracts or removed/feature-flagged through an approved decision. Test fixtures never masquerade as live data.
8. Account deletion is proven across Auth, every current user-linked table/object/job, local storage/cache/files/subscriptions, analytics identity, and applicable processor obligations using disposable users.
9. Zero open P0/P1, zero reachable critical/high security findings, and all applicable backend production P0/P1 items are revalidated and closed for the release scope.
10. Signed release builds pass full automated suites, VoiceOver/TalkBack, performance budgets, and physical iPhone plus physical/device-lab Android smoke.
11. iOS and Android binaries contain no secret, debug/QA/admin surface, production user data, misleading fixture, or unapproved permission.
12. App Privacy, Data Safety, privacy manifest/reasons, analytics/AI consent, government/non-affiliation/source disclosures, deletion URLs, support/privacy/terms, content ratings, signing, reviewer account/instructions, screenshots, and metadata match actual behavior.
13. Reproducible EAS preview/production configuration, version/runtime/OTA policy, SBOM/checksums, rollback, monitoring, incident ownership, and release evidence are complete.
14. With explicit operator approval, the approved binaries are submitted and the intended rollout is healthy; without submission approval, deliver signed store-ready artifacts and mark external submission as awaiting approval rather than falsely completing it.
15. Both immutable source repositories still match the recorded commits and exact baseline status.
16. memory.md, ADRs, migration plan, parity ledger, test harness, runbooks, and evidence accurately describe the delivered system.
17. The operator receives a concise final handoff containing repository status, builds, test/security/accessibility/performance results, known approved deviations, store status, rollback/monitoring, and any truly external remaining action.

## Genuine blockers

A genuine blocker is limited to an external condition that cannot safely be inferred or bypassed, such as:

- Apple/Google enrollment, agreements, 2FA, signing, tester, or review action;
- missing operator-approved bundle/package identity or store/legal URL;
- secure public/staging configuration or disposable accounts unavailable;
- Supabase provider/redirect/dashboard change requiring account authority;
- backend P0/P1 remediation requiring separate authorization;
- explicit product choice that materially changes navigation, privacy, data truth, or release scope;
- approval for production writes, destructive disposable-account tests, push/deploy/submit/rollout.

When blocked, record the exact dependency, evidence, affected ledger rows, work already completed, safe alternatives exhausted, and the smallest operator action needed. Continue all unrelated work. Never call ordinary uncertainty, a failing test, or difficult implementation a blocker.

## Launch command

From a fresh Codex session opened at /Users/omidebrahimi/Desktop/Projects/Aware-Consumer-Mobile, with GPT-5.6 Sol and Ultra selected:

    /goal Execute docs/EXECUTION_GOAL.md. First read AGENTS.md, memory.md, docs/MIGRATION_PLAN.md, docs/PARITY_LEDGER.md, and docs/TEST_HARNESS.md. Never modify either source repository. Continue autonomously until the Definition of Done is verified or a genuine operator/account/backend authorization blocker is reached.
