# Aware Consumer Mobile — Durable Handoff Memory

Last updated: 2026-08-09 (America/Los_Angeles)

## Non-negotiable instruction

The current Next.js frontend and Python/Supabase backend are immutable reference material. **Never alter either source repository.** Do not edit, format, install, generate, clean, commit, branch, stash, or run write-producing tools there. All mobile work belongs in this repository.

`AGENTS.md` points here so this rule is loaded after a fresh session or `/clear`.

## Repository map and frozen baseline

| Role                                | Absolute path                                                                   | Branch / commit at audit                                               | Baseline status                                                                                                                                                                                               |
| ----------------------------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mobile destination (writable)       | `/Users/omidebrahimi/Desktop/Projects/Aware-Consumer-Mobile`                    | Empty remote; local `main` has no commits                              | Phase 0 gate blocked; ADR-012 dependency-independent Expo foundation scaffold present; Phase 1 not accepted; nothing pushed                                                                                   |
| Next.js frontend (read-only)        | `/Users/omidebrahimi/Desktop/Projects/Aware Consumer/Front End /aware_app_next` | `update/redesign_v3_omid` / `1a796e4adf1825fd850895219df0c415456a054d` | Operator-approved 2026-08-09 baseline: one modified QA report plus seven untracked files (six Impeccable mock assets and `PRODUCT.md`); exact paths and SHA-256 fingerprints are frozen in `source-lock.json` |
| Python/Supabase backend (read-only) | `/Users/omidebrahimi/Desktop/Projects/Aware Consumer/Back End/aware_analysis`   | `update/coolify` / `a38d667adf038799db2149104deee168f1ee47c9`          | Clean                                                                                                                                                                                                         |

The parent folder `/Users/omidebrahimi/Desktop/Projects/Aware Consumer` is only a wrapper and is not a Git repository. Preserve every recorded frontend working-tree file exactly; none is mobile-migration work. On 2026-08-09, the operator explicitly authorized the six newly observed `.impeccable/mocks/*` files and `PRODUCT.md` as part of the new frozen baseline. `source-lock.json` version 2 fingerprints all eight non-clean paths so content drift fails even when porcelain status lines remain unchanged.

Remote destination: `https://github.com/omid-ctrl/Aware-Consumer-Mobile.git`.

## Session state

- The operator launched the durable objective in `docs/EXECUTION_GOAL.md` from this mobile workspace on 2026-08-09. Phase 0 is active and remains **BLOCKED**. ADR-012 now permits dependency-independent implementation, but Phase 1 cannot be accepted and no blocked status may be advanced without its governed evidence.
- Later on 2026-08-09, the operator explicitly directed the active goal to continue all dependency-independent implementation, deal with important connector access early when practical, and defer unavoidable operator involvement until the end. ADR-012 records this sequencing authorization. Phase 0 remains `BLOCKED`, Proposed ADRs remain Proposed, and no unverified parity, contract, release, or evidence status may advance, but the blocked gate no longer freezes safe implementation inside this mobile repository.
- The exact frontend and backend state is enforced by `source-lock.json`, its schema, verifier, and negative tests. The production CLI is pinned to that canonical file and reports its raw SHA-256; alternate library inputs are explicitly non-production and `BLOCKED`. Fingerprinted paths must remain non-symlink regular files. Re-run the source lock before and after every milestone or source inspection. Git status cannot reveal ignored writes, so the read-only source rule remains independently binding. Hosted CI cannot claim the full absolute-path lock without authorized read-only provisioning of both exact trees and the approved untracked frontend files.
- A machine-readable parity mirror and Phase 0 baseline live under `docs/`; their validators must fail closed before any gate can advance.
- `docs/phase0-exit.json` and `scripts/verify-phase0-exit.mjs` separately evaluate the seven actual Phase 0 exit criteria. The preparation validator intentionally stays fail-closed and is not the exit signal. Current full exit remains `BLOCKED` on `P0-EXIT-001`, `P0-EXIT-004`, `P0-EXIT-006`, and `P0-EXIT-007`; portable mode also cannot satisfy the immutable-source criterion. The iOS operator-blocked claim is hash-bound to the reviewed readiness snapshot. Unsupported platform, approval, ownership, visual, and contract transitions remain blocked until their versioned evidence validators exist. Synthetic all-green mutations are machine-rejected, not treated as approval.
- `docs/CONTRACT_SURFACE_AUDIT.md` records the read-only local contract inventory: 43 frontend-local and 10 backend-local Edge functions, nine same-named bodies with different hashes, and no approved deployed allowlist. Local handlers and fixtures are not deployed-contract proof.
- `docs/BACKEND_SECURITY_RELEASE_CHECKLIST.md` opens 12 stable stop-ship rows for the parallel backend track. Every row remains `BLOCKED / UNVERIFIED`, with its backend owner `UNASSIGNED`, separate authorization `NOT_AUTHORIZED`, and staging revision `UNSET`; this satisfies the local checklist-preparation deliverable without authorizing or claiming backend remediation.
- ADR-001 through ADR-010 record the current recommendations and boundaries. ADR-002 is accepted as an architectural decision while its implementation/device evidence remains mandatory before affected rows advance. ADR-005, ADR-006, ADR-008, and ADR-010 remain Proposed; the new frozen source authorization did not approve those separate product, provider, navigation, or store decisions.
- The machine gates actively reject every parity `IMP`/`VI`/`VA`/`PASS`/`DEF-A` and contract `READY` transition. The evidence v1 validator enforces structural cross-field bindings for the hashed ledger, both platforms, executions, authorized deferrals, reviews, redaction descriptors, builds, fixtures, implementation/closure references, and the full source-lock payload. Raw test, build, fixture, scanner, exclusion, review-provenance, source-provisioning, and attestation adapters remain explicitly unimplemented and machine-blocked. Structural files alone cannot advance or close a row or contract.
- The source-lock verifier now has an explicit definition-only mode for hosted checks. `scripts/verify-phase0-baseline.mjs --portable` validates repository-local preparation without probing the immutable source paths and can never report a full pass. `.github/workflows/phase0-portable.yml` keeps a separate always-failing `Immutable source lock - BLOCKED` job until authorized read-only provisioning exists.
- `docs/toolchains/phase0-toolchains.json` pins the exact Node 22.23.1, npm 10.9.8, Temurin JDK 17.0.19+10, and Maestro 2.6.1 archives, full extracted-tree digests, and version probes. Full local verification passes all four independent tools but remains `BLOCKED` because the Android SDK is absent and license acceptance is operator-only. Portable verification checks definition only and claims no local readiness. The Phase 1 scaffold pin was reverified to `create-expo-app@4.0.0` with `expo-template-default@57.0.13`, Expo/Router `~57.0.11`, and Expo Symbols `~57.0.2`; EAS CLI `21.7.0` is enforced in `eas.json` and intentionally remains outside project dependencies.
- `docs/contracts/operation-schema-registry.json` mirrors six contract families and 28 broad inventory groups; all 28 remain `UNRESOLVED`, with zero atomic operations/manifests/fixtures. Its validator may report the blocked artifact internally valid, but `contractReady` is unconditionally false.
- `docs/evidence/trust-policy.v1.json` remains `PROPOSED_BLOCKED` with all five policy blockers open, including EV-TRUST-005 for incomplete semantic adapters. The `SELF` model resolves only to mobile `HEAD`, but the current verifier cannot return READY because evidence-content adapters, signer identity, source provisioning, a real canary, and the fixed pinned attestation adapter remain unresolved.
- Final local validation on 2026-08-09 used the prepared Node `22.23.1` binary: 243/243 full tests passed; portable mode passed 238 with five expected full-only skips; all 243 executed IDs were unique and grammar-valid; JavaScript syntax, repository JSON parsing, YAML parsing, and the portable workflow command assertions passed. The real GitHub Actions runtime remains unexercised until an initial commit/push, and its required immutable-source job intentionally remains nonzero.
- React Native scaffolding and product implementation had **not** started at the original Phase 0 audit snapshot. They have now started only at the dependency-independent foundation level authorized by ADR-012. The mobile repository contains the selectively merged Expo SDK 57 scaffold, exact npm lockfile, provisional development/preview identity, fail-closed production configuration/release gates, one truthful public foundation route, and local unit/component/router/mock-contract coverage. No product route or parity row is claimed implemented or verified, and Phase 1 remains unaccepted.
- Scaffold validation on pinned Node `22.23.1` passed the scoped format and lint checks, both TypeScript projects, Expo dependency compatibility, Expo Doctor 20/20, the client-boundary, repository-secret, asset-provenance, and dependency-baseline scans, four Jest projects with 48/48 tests and 100% coverage of the current scoped foundation files, and the development export for iOS/Android/web JavaScript/static bundles. These are local scaffold checks only: no native platform build, device evidence, or hosted CI run exists, so Phase 1 remains unaccepted.
- Project dependencies were installed only inside this mobile repository with the pinned Node/npm toolchain; `node_modules/` and generated outputs remain ignored. No commit, push, account mutation, signing, native platform build, device action, source-repository write, or production action has been performed. Public toolchain archives and extracted trees exist only under ignored `artifacts/toolchains/`.

## Codex setup record (re-verification required)

A prior session recorded these mobile-relevant plugins as installed and enabled:

- `expo@openai-curated`
- `build-ios-apps@openai-curated`
- `test-android-apps@openai-curated`
- `codex-security@openai-curated`
- `supabase@openai-curated`
- `posthog@openai-curated`
- `sentry@openai-curated`
- `figma@openai-curated`
- GitHub and Browser plugins were also recorded as available.

Browser control and generic GitHub CLI skills are visible in the current session. The Expo MCP tool surface is also exposed, but two read-only documentation calls on 2026-08-09 failed with `invalid_grant` because its OAuth refresh token was rejected; Expo authentication and scopes therefore remain **unverified**. The recorded native-build, security, Supabase, PostHog, Sentry, Figma, and other provider-specific integrations are not exposed as callable capabilities here. Re-confirm or reauthorize every required integration before relying on it for implementation or evidence.

Installed standalone skills:

- `define-goal`
- `playwright`
- `playwright-interactive`
- `screenshot`
- `security-best-practices`
- `security-threat-model`
- `gh-fix-ci`
- `gh-address-comments`

Existing UI skills such as `impeccable`, `imagegen-frontend-mobile`, and `full-output-enforcement` are visible in the current session. No Sentry SDK choice has been made; observability still requires an ADR and privacy review. `superpowers` was intentionally not installed because its always-on workflow conflicts with this repository's explicit orchestration and safety contract.

Goals, memories, and multi-agent support are active in this session. A prior session recorded Expo MCP as OAuth-authenticated at `https://mcp.expo.dev/mcp` and Supabase MCP as read-only. The current Expo surface now requires OAuth reauthorization, and no Supabase connector is exposed, so neither prior authentication claim is current evidence. Re-confirm every required integration before relying on it for connected implementation, platform evidence, or release work.

## Local toolchain snapshot

- Working login-shell runtime: NVM Node `v24.14.0`, npm `11.9.0`.
- Ignored workspace toolchain: official Darwin arm64 Node `22.23.1`, exact npm `10.9.8`, Eclipse Temurin JDK `17.0.19+10`, and Maestro `2.6.1` archives are checksum-verified under `artifacts/toolchains/`; their exact CLIs report the pinned versions. This is isolated Phase 0 tooling, not a global install or an app dependency install.
- EAS CLI `18.4.0` is installed.
- The Homebrew Node fallback at `/opt/homebrew/bin/node` has a stale `llhttp` dynamic-library link. Prefer the NVM Node path until Homebrew Node is reinstalled; do not confuse this with a project failure.
- Full Xcode, iOS simulators, CocoaPods, Watchman, Android Studio/SDK/API 36 platform/build tools/emulator/AVD/ADB, and physical devices are not ready. The exact Android arm64 command-line-tools URL/hash is recorded, but no Android SDK archive or package was downloaded because the operator has not accepted the SDK license terms.
- Phase 0 is active. Its two platform-path criteria are satisfied only through documented operator-blocked alternatives: the interactive Xcode install/license flow and Android SDK license acceptance. Actual builds and device evidence remain blocked and cannot be inferred from the isolated CLI checks. EAS development builds and TestFlight may later supplement physical-device evidence, but they do not turn missing required platform evidence into a pass.

## Product and architecture facts to retain

- Web stack: Next.js 15, React 19, TypeScript, Supabase, PostHog, MUI/Emotion/Radix/Tailwind, and a substantial custom design/QA system.
- Native target: Expo managed/CNG, Expo Router, strict TypeScript, current stable Expo SDK after execution-time verification, iOS and Android from one codebase.
- This is a native rebuild. Do not ship a WebView wrapper or attempt automatic DOM/CSS conversion.
- No Next.js API routes or server actions need porting. Mobile calls existing Supabase Edge/PostgREST/Storage/Realtime and FastAPI services through typed native adapters.
- Preserve IBM Plex Sans and JetBrains Mono as primary fonts. Search/Tracking still use legacy Crimson Pro/Hanken Grotesk and must be intentionally matched or migrated with evidence.
- Preserve public/protected/onboarding access rules, safe areas, light/dark themes, brand tokens, accessibility, analytics privacy, deep links, and all routes in `docs/PARITY_LEDGER.md`.
- Figma reference: file `2OTY9cn6WwQM5j7cL3xnTj`, “Ryusei-Otsuka”. The web source also contains `DESIGN.md`, `.claude/SECTION_QA_HARNESS.md`, QA scripts, and mobile-specific assets.
- Only Supabase URL/publishable-or-anon key, PostHog public configuration, and a public HTTPS API base may be client configuration. Never embed service-role, worker, Good Party, Signals, Franklin, KG/admin, provider, deletion-admin, or private API secrets.

## Known release blockers from the read-only audit

These require separate backend/security work and explicit authorization; the mobile client must not work around them:

The frontend's own live-production `BACKEND_LAUNCH_BACKLOG.md` records 128 gaps: 27 P0 and 57 P1. It reports deployed/source drift, widespread JWT/authorization concerns, three async routes used by personal analysis/contact currently returning 404, migrations that cannot reset cleanly, and fixture/placeholder product surfaces. Revalidate the deployed environment before relying on the exact counts or status, but treat the backlog as a hard external-beta/store-release gate.

1. `/kg` exposes unauthenticated write/admin operations, including promotion.
2. Image-administration Edge functions can write with service privileges without reliable server-side authorization.
3. `/analysis-token` can fail open when both compared secrets are absent.
4. Async Redis jobs currently place user access tokens in queue payloads and use at-most-once `BLPOP` without durable job IDs, retry, acknowledgement, or dead-letter state.
5. Native auth requires secure storage, PKCE/code exchange, app/universal links, and explicit Supabase redirect allowlisting; browser cookie/hash handling cannot be reused.
6. Account deletion needs full-schema/storage integration verification because some current deletion failures are soft.
7. Expensive user endpoints need rate limits, payload bounds, timeouts, and abuse/cost controls before broad mobile distribution.
8. The PostHog web client initializes before consent and identifies with email, conflicting with the current privacy text. Native analytics must be consent-gated and data-minimized.
9. Public civic routes may depend on authenticated-only search/data contracts; anonymous access must be proven rather than assumed.
10. Votes, promises, sponsored legislation, several ranking/feed/profile metrics, notification behavior, and settings controls are fixture-backed, placeholder, disabled, or missing backend support.
11. If Sign in with Apple is approved, deletion requires separately authorized server-side Apple token revocation; the Apple private key/client secret never enters mobile.
12. App Store submission still needs the operator/legal owner's DSA trader declaration and, when distributing in the EU as a trader, verified public contact information.

The client must exclude admin, worker, Franklin, KG, Signals, and Good Party surfaces entirely. Backend hardening may run in a separately authorized track. TestFlight external beta, Play closed beta, and production submission are blocked until applicable P0/P1 and release-gate items are proven fixed in the deployed environment or the affected product surfaces are explicitly removed/feature-flagged.

## Locked direction and ADR status

Locked:

- Expo Router route groups for public/auth/onboarding/app tabs and nested stacks.
- Design-system primitives/tokens first, then vertical slices.
- Typed data layer, explicit request timeouts/cancellation/error envelopes, HTTPS-only production endpoints, and AppState-aware Realtime lifecycle.
- Secure storage for secrets; non-sensitive persistent cache/drafts in an appropriate AsyncStorage/SQLite layer; wipe user-scoped state on logout/deletion.
- `jest-expo` + React Native Testing Library, Expo Router testing library, Maestro, iOS/Android device evidence, accessibility/security/performance gates.
- Manual PostHog screen tracking only after consent, with lifecycle/default-person/remote-config/flags/surveys/replay/error/push/log paths explicitly disabled, memory-only persistence, and deny-by-default event plus transport gates.

Recorded status on 2026-08-09:

- Accepted technical boundaries: ADR-001, ADR-002, ADR-003, ADR-004, ADR-007, and ADR-009. ADR-002 implementation/device evidence and their other external dependencies remain open where stated.
- Proposed pending explicit operator/product/provider/store approval: ADR-005, ADR-006, ADR-008, and ADR-010.
- ADR-011 remains Proposed for trusted hosted source provisioning. ADR-012 is Accepted and changes sequencing only: dependency-independent implementation may proceed while the Phase 0 and Phase 1 acceptance gates remain blocked.
- `Owners` metadata is responsibility, not approval provenance. No Proposed ADR may be inferred accepted from the source-baseline authorization.

## Fresh-session continuation

1. Open `/Users/omidebrahimi/Desktop/Projects/Aware-Consumer-Mobile` as the Codex workspace.
2. Start a fresh session or run `/clear` only after the workspace has switched.
3. Confirm the required tooling and plugins are visible.
4. Read `docs/PHASE_0_READINESS.md` and re-run all Phase 0 validators before changing anything.
5. Run:

   `/goal Execute docs/EXECUTION_GOAL.md. First read AGENTS.md, memory.md, docs/MIGRATION_PLAN.md, docs/PARITY_LEDGER.md, and docs/TEST_HARNESS.md. Never modify either source repository. Continue autonomously until the Definition of Done is verified or a genuine operator/account/backend authorization blocker is reached.`

`/goal` is the durable continuation mechanism for this migration. The current goal has already been launched; use the same objective to resume after a fresh session. Use the eval-driven loops in `docs/TEST_HARNESS.md` inside each milestone; do not depend on a nonexistent `/loop` command.
