# Aware Consumer Mobile — Agent Contract

This repository is the only writable workspace for the React Native rebuild.

## Read first

Before planning or changing anything, read these files in order:

1. `memory.md`
2. `docs/EXECUTION_GOAL.md`
3. `docs/MIGRATION_PLAN.md`
4. `docs/PARITY_LEDGER.md`
5. `docs/TEST_HARNESS.md`

Treat the acceptance criteria, quality gates, and immutable-source rule in those files as binding.

## Immutable source repositories

The existing application is reference material only. Never edit, format, generate into, install into, clean, commit, branch, stash, or run a command that can write caches or artifacts in either source repository:

- Frontend: `/Users/omidebrahimi/Desktop/Projects/Aware Consumer/Front End /aware_app_next`
- Backend: `/Users/omidebrahimi/Desktop/Projects/Aware Consumer/Back End/aware_analysis`

Read-only inspection is allowed. All writes, generated files, dependencies, tests, screenshots, and build artifacts belong in `/Users/omidebrahimi/Desktop/Projects/Aware-Consumer-Mobile` or a system temporary directory. Before every milestone, compare the source Git status and pinned commits recorded in `memory.md`; any unexpected change is a stop condition.

Do not copy secrets, `.env` values, service-role keys, worker secrets, internal API keys, cookies, sessions, production user data, or unsanitized fixtures. Only public client configuration may use `EXPO_PUBLIC_*`. Server/admin/worker endpoints and credentials must never enter the app binary.

## Authorization boundary

This repository currently contains preparation documents only. Do not start implementation until the operator opens this repository in a fresh Codex session and launches the objective in `docs/EXECUTION_GOAL.md` with `/goal`. After that explicit launch, implementation is authorized only inside this mobile repository; backend/source changes require separate user authorization and a separate worktree/repository.

## Implementation rules after goal launch

- Build a true Expo/React Native app, not a WebView wrapper or mechanical DOM/CSS translation.
- Use the installed Expo plugin and current official Expo guidance. Start from the current stable SDK pinned by the execution plan after re-verifying compatibility; use `npx expo install` for Expo-managed packages.
- Use Expo Router, strict TypeScript, managed/CNG workflow, and development builds when native modules require them.
- Preserve product behavior, access gates, brand tokens, typography, light/dark themes, accessibility, and every screen tracked in `docs/PARITY_LEDGER.md`.
- Preserve the current backend contract through typed native adapters. Do not silently invent endpoints or port server logic into the client.
- Treat security findings in `docs/MIGRATION_PLAN.md` as release blockers. Do not expose or call admin, worker, `/kg`, Franklin, Signals, Good Party, image-administration, or service-role surfaces from mobile.
- Every vertical slice must include loading, empty, error, offline, retry, auth-expiry, accessibility, analytics/privacy, and device evidence before its parity row can be marked complete.
- A missing device, fixture, credential, response, or test dependency is `BLOCKED`/`INCONCLUSIVE`, never a passing test.

## Multi-agent coordination

Use proactive subagents for bounded audits, platform work, test work, and review. The primary agent owns architecture, integration, the parity ledger, and final quality gates. Assign conflict-free file ownership; never let two agents edit the same files concurrently. Require each agent to report files changed, commands/tests run, evidence, assumptions, and remaining risks. Review every subagent diff before integration.

Keep at most one milestone in progress. Do not advance past a failed gate. Record material decisions as ADRs under `docs/adr/`, update `memory.md` after each milestone, and keep `docs/PARITY_LEDGER.md` truthful.

## Design and evidence

- Primary design reference: the existing web app plus its `DESIGN.md`, QA harness, and Figma file `2OTY9cn6WwQM5j7cL3xnTj` (“Ryusei-Otsuka”).
- Reuse source assets only by copying them into this repository and recording provenance; never reorganize the source asset tree.
- Store reproducible test code in the repository. Keep generated screenshots, traces, videos, coverage, and reports in ignored `artifacts/` or `test-results/` paths and upload them in CI.
- Completion means both platforms pass the Definition of Done in `docs/EXECUTION_GOAL.md`; “builds on my machine” is not completion.
