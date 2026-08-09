# Phase 0 Readiness

Audit date: 2026-08-09 (America/Los_Angeles)  
Scope: local, workspace-contained readiness and ADR-012 dependency-independent foundation work. Public release archives were downloaded only into ignored `artifacts/toolchains/` paths. The pinned Expo scaffold and project dependencies were generated/installed only in this writable mobile repository or a disposable system-temporary directory. Two read-only Expo documentation calls were attempted, but OAuth failed with `invalid_grant` before any account data or documentation was returned; no account mutation, native platform build, device action, or successful authenticated external-service probe was performed.

## Outcome

Overall status: **BLOCKED**.

The immutable source baseline passes, and the dated technical decisions and product recommendations are recorded. The iOS and Android paths now satisfy the Phase 0 platform-path alternative only as documented operator-blocked prerequisites: full Xcode requires an interactive install/license flow, and Android SDK packages require operator acceptance of the SDK license terms. Phase 0 still cannot exit because material product ADRs are not operator-approved, app identifiers and environments are unset, account authorization is unverified, backend security ownership/staging evidence is absent, and approved sanitized visual/contract baselines are unavailable. ADR-002 implementation/device evidence remains mandatory for its later implementation gate, not for accepting its Phase 0 architecture decision.

Under the accepted sequencing exception in ADR-012, a dependency-independent
Expo/React Native foundation scaffold now exists. This does not change the
`BLOCKED` result, accept Phase 1, or advance any parity, contract, evidence,
platform, or release status.

| Area | Status | Exact evidence |
| --- | --- | --- |
| Immutable sources | PASS | `node scripts/verify-source-lock.mjs` passed for frontend `update/redesign_v3_omid` at `1a796e4adf1825fd850895219df0c415456a054d` with 8 approved status lines and backend `update/coolify` at `a38d667adf038799db2149104deee168f1ee47c9` with 0 status lines. |
| Mobile repository | FOUNDATION SCAFFOLDED / PHASE 1 NOT ACCEPTED | Local `main` still has no commit, but `package.json`, `package-lock.json`, Expo/app/EAS/TypeScript/Jest/lint configuration, `src/`, assets, and scaffold tests now exist under ADR-012. Product parity statuses remain unchanged, and neither native platform build has passed. |
| Node/npm/npx | READY IN ISOLATED PATH | Active NVM Node remains `v24.14.0`, while the official Darwin arm64 Node `22.23.1` archive and exact npm `10.9.8` package are checksum-verified under ignored `artifacts/toolchains/` paths. Their exact CLIs report `v22.23.1` and `10.9.8`; project dependencies were installed only in this mobile repository and are locked by `package-lock.json`. |
| EAS CLI | CONFIGURED / AUTHORIZATION INCONCLUSIVE | Active global EAS CLI is `18.4.0` on Darwin arm64 with Node `v24.14.0`; ADR-001 pins `21.7.0` in `eas.json` and invokes that exact external CLI without adding it to the application dependency graph. No global install/upgrade, account login, project link, or build was performed. |
| Expo CLI/project | LOCAL FOUNDATION PRESENT / PLATFORM BUILDS BLOCKED | The project-local Expo SDK 57 and Expo Router scaffold is installed with strict configuration and a managed/CNG layout; generated `ios/` and `android/` directories remain absent. Development/preview identity is explicitly provisional, production identity fails closed, and no live service configuration or native build is claimed. |
| Scaffold local checks | LOCAL STATIC PASS / PHASE 1 BLOCKED | On pinned Node `22.23.1`, the scoped format and lint checks, both TypeScript projects, Expo dependency compatibility, Expo Doctor 20/20, the client-boundary, repository-secret, asset-provenance, and dependency-baseline scans, all four Jest projects (48/48 tests with 100% coverage of the current scoped foundation files), and the development export for iOS/Android/web passed. No native build, device evidence, or hosted CI run exists. |
| Xcode/iOS SDK | BLOCKED | `xcode-select -p` returns `/Library/Developer/CommandLineTools`; `xcodebuild -version` and `xcodebuild -showsdks` fail because full Xcode is unavailable. No `Xcode*.app` was found in `/Applications`. |
| Simulator | BLOCKED | `xcrun --find simctl` and `xcrun simctl list runtimes` fail because `simctl` is unavailable. |
| CocoaPods/Watchman | DEFERRED/BLOCKED | `pod` and `watchman` are absent. CocoaPods is deliberately not installed or independently pinned before full Xcode and the Expo/CNG project lock exist: the project-compatible version must be selected and lockfile-bound before the first Phase 1 pod install, and this deferral does not make the iOS path runnable. Watchman remains optional unless the pinned workflow requires it. |
| Java/JDK | READY IN ISOLATED PATH | The official Eclipse Temurin arm64 JDK `17.0.19+10` archive is checksum-verified under ignored `artifacts/toolchains/`; its exact `java` and `javac` report `17.0.19`. The system launch stubs remain unchanged. |
| Android | OPERATOR BLOCKED | Android Studio, SDK, `ANDROID_HOME`, `ANDROID_SDK_ROOT`, `sdkmanager`, `avdmanager`, API 36 platform/build tools, emulator, AVDs, and `adb` remain absent. The exact arm64 command-line-tools URL and SHA-256 are recorded, but the archive and packages were deliberately not downloaded because the operator has not accepted the Android SDK license terms. |
| Maestro/device evidence | CLI READY / DEVICE BLOCKED | The official Maestro `2.6.1` archive is checksum-verified and its CLI reports `2.6.1` with analytics disabled and Java user/cache state redirected inside ignored `artifacts/toolchains/`. No simulator, emulator, or physical-device evidence exists. |
| Figma/design access | INCONCLUSIVE | No Figma-specific callable connector is exposed in this session, and the read-only in-app browser check found no connected browser. Existing source node IDs/images remain hashable references, but live file mapping and sanitization approval are unproven. |
| GitHub/EAS authorization | INCONCLUSIVE | Local CLIs/configuration exist. The Expo MCP tool surface is exposed, but two read-only documentation calls failed with OAuth `invalid_grant`, so its refresh token must be reauthorized and no account scope/project ownership is proven. GitHub, EAS, signing, and remote permissions remain unvalidated. Hosted CI also lacks an authorized read-only provision of both exact source trees, so it cannot claim the workstation-absolute source-lock pass. |
| Hosted portable CI | PARTIAL/BLOCKED | `.github/workflows/phase0-portable.yml` can validate repository-local schemas, unit tests, parity, the blocked contract registry, the toolchain definition, and portable Phase 0 preparation/exit structure. Its separate `Immutable source lock - BLOCKED` job intentionally fails because the two exact source trees are not provisioned read-only. |
| Machine toolchain record | VALID / BLOCKED | Full `scripts/toolchains/verify-phase0-toolchains.mjs` verifies the four exact archive hashes/sizes, complete extracted-tree digests before and after execution, executable type/mode, and exact versions. All four independent tools pass; overall status remains `BLOCKED`, `androidSdkReady: false`, with the sole current SDK-preparation blocker `ANDROID_SDK_LICENSE_ACCEPTANCE_REQUIRED`. Portable mode performs no local artifact or executable check. |
| Phase 0 exit evaluator | BLOCKED | `node scripts/verify-phase0-exit.mjs` is the actual seven-criterion exit evaluator. Its current full result is structurally valid with the source criterion verified, but `P0-EXIT-001`, `P0-EXIT-004`, `P0-EXIT-006`, and `P0-EXIT-007` remain unmet. The iOS claim is bound to this reviewed readiness snapshot, and the two platform criteria are satisfied only through their exact documented operator prerequisites. Unsupported `RUNNABLE`, decision, ownership, visual, or contract transitions remain machine-rejected until their versioned evidence validators exist. |
| Apple/Google accounts | INCONCLUSIVE | Enrollment, agreements, 2FA, signing ownership, console roles, applicable tester and physical-device verification, Android identity/package registration, age/content ratings, EU DSA trader declaration/contact verification, and review access have no local proof. |
| Contract surface | BLOCKED | `docs/CONTRACT_SURFACE_AUDIT.md` inventories 43 frontend-local and 10 backend-local Edge functions. The pinned registry mirrors six families and 28 broad groups, all `UNRESOLVED`, with zero atomic operations/manifests/fixtures. Nine same-named bodies differ by hash, deployed-only functions are named elsewhere, and no authorized deployed schema is hydrated. |
| Evidence trust | BLOCKED | `docs/evidence/trust-policy.v1.json` is `PROPOSED_BLOCKED`. `SELF` has no mobile HEAD, five policy blockers are open, no fixed trusted attestation adapter exists, and status-specific semantic/result/review/platform aggregation remains deliberately hard-blocked. |
| Backend release contract | BLOCKED | `docs/BACKEND_SECURITY_RELEASE_CHECKLIST.md` opens 12 stable stop-ship rows. Every row is `BLOCKED / UNVERIFIED`, with backend owner `UNASSIGNED`, authorization `NOT_AUTHORIZED`, and staging revision `UNSET`; the dated 27 P0 and 57 P1 backlog snapshot still requires deployed revalidation. |

## Dependency-independent scaffold state

- `docs/SCAFFOLD_PROVENANCE.md` records `create-expo-app@4.0.0`, `expo-template-default@57.0.13`, their package integrity values, the disposable generation boundary, and the selective merge.
- `package.json` and `package-lock.json` pin Expo `~57.0.11`, Expo Router `~57.0.11`, React Native `0.86.2`, React `19.2.3`, Node `22.23.1`, npm `10.9.8`, and the reviewed SDK-compatible dependency set. EAS CLI `21.7.0` is enforced through `eas.json` and remains outside application dependencies.
- `src/config/environment.ts` supplies provisional development/preview identity but requires the operator-owned production identity tuple; it accepts only allowlisted public client fields and HTTPS URLs. `src/config/release-gates.ts` keeps every external release dependency false.
- The current route is a development foundation surface that explicitly says product routes are unavailable and presents no fixture as live civic data. Initial unit, component, router, mock-contract, and client-boundary tests cover that narrow foundation only.
- Generated `ios/` and `android/` directories, signed/native builds, simulator/emulator runs, physical-device evidence, live contracts, and product-route implementation remain absent or blocked. The scaffold is not a Phase 0 pass, Phase 1 acceptance, or parity evidence.

Local validation on the pinned Node `22.23.1` runtime passed the scoped format
and lint checks, application and test TypeScript checks, `expo install --check`,
Expo Doctor 20/20, the client-boundary, repository-secret, asset-provenance, and
dependency-baseline scans, four Jest projects with 48/48 tests
and 100% coverage of the current scoped foundation files, and an Expo
development export for iOS, Android, and web JavaScript/static bundles. This is
not a native build, device result, hosted-CI result, or Phase 1 acceptance.

## Phase 0 decision record

ADR-001 through ADR-010 now record the stable SDK/toolchain, secure session architecture, cache/offline policy, asset pipeline, auth providers, fixture/ranking/push scope, backend ownership boundary, navigation/access, analytics/diagnostics, supported devices, and store positioning. Technical/security architecture ADR-001, ADR-002, ADR-003, ADR-004, ADR-007, and ADR-009 is accepted. ADR-002 acceptance selects the design only; its binding implementation/device tests still gate every dependent row. Product/provider/store ADR-005, ADR-006, ADR-008, and ADR-010 remain Proposed until explicit operator approval. BL-P0-010 therefore remains open.

The proposed product boundaries are explicit: no device-location permission; no push permission or active push UI for MVP; no fixture presented as live data; no unavailable ranking scope shown as active; Sign in with Apple accompanies Google on iOS; analytics remains uninitialized until opt-in; universal phone/tablet layouts are launch scope; and the Elections concept mocks are planning artifacts, not a production route.

## Remaining external inputs

1. App name, slug, scheme, iOS bundle identifier, Android application ID, EAS owner/project, development/preview/production environments, and public configuration ownership.
2. Apple Developer/App Store Connect and Google Play ownership, account type/date, signing, agreements, 2FA, review/demo-account, applicable tester strategy, new-personal-account physical Android 10+ device verification, Android identity/package registration, current Apple age-rating and EU DSA trader declarations/contact verification, Google IARC/target-audience declarations, and interactive authorization proof.
3. Full Xcode/iOS simulator installation and license completion, operator acceptance of the Android SDK license terms, and physical-device availability. The pinned JDK and Maestro CLI are already prepared in isolated workspace paths.
4. Approved public support, Privacy, Terms, and web-deletion URLs plus final AI processor, retention, deletion, and government-information declarations.
5. Authorized disposable staging accounts/configuration, provider callbacks, and live deployed contract evidence.
6. A named, separately authorized backend hardening owner and versioned staging revision for every applicable row in `docs/BACKEND_SECURITY_RELEASE_CHECKLIST.md`.
7. Live Figma node mapping and explicit sanitization approval before source QA imagery or fixtures are copied.
8. Explicit approval or revision of ADR-005, ADR-006, ADR-008, and ADR-010; owner metadata is not approval provenance.

## Affected Phase 0 gate

- BLOCKED: the full exit evaluator leaves `P0-EXIT-001` (identity/accounts/environments), `P0-EXIT-004` (four Proposed ADRs), `P0-EXIT-006` (backend security ownership/authorization/revision), and `P0-EXIT-007` (approved sanitized visual and operation-specific contract baselines) unmet. Portable mode additionally leaves `P0-EXIT-005` unmet because it cannot prove the immutable sources.
- PASS: frozen source branch, commit, working-tree lines, and fingerprints are enforceable by the source-lock guard.
- PARTIAL: all ADR recommendations are recorded, but operator approval for ADR-005, ADR-006, ADR-008, and ADR-010 remains blocked. ADR-002 implementation evidence is a later capability gate.
- SATISFIED FOR PHASE 0 EXIT VIA OPERATOR-BLOCKED ALTERNATIVE: iOS requires interactive full-Xcode installation/licensing; Android requires operator acceptance of the SDK license terms before the recorded packages may be installed. Neither path is runnable yet, and device evidence remains blocked for later implementation gates.
- BLOCKED: identifiers, accounts, environments, and required later device evidence.
- BLOCKED: backend security ownership and an authorized, versioned staging/deployed contract.
- BLOCKED: all 23 approved sanitized visual baselines plus six sanitized positive/negative contract-fixture families and live schema/provenance evidence. The route/source inventory is complete, but local handlers and broad group names cannot safely invent deployed payload truth.
- DEFERRED TO FIRST POST-COMMIT EVIDENCE MILESTONE: evidence trust activation, fixed verifier identity, and an attestation canary. Status-specific v1 structural checks are implemented locally, but the content adapters listed below remain open and no result can advance a ledger row while the policy is `PROPOSED_BLOCKED`; trust activation is not part of the Phase 0 exit criteria.
- BLOCKED: a hosted-CI full source-lock lane until both exact trees and the approved non-clean frontend content can be provisioned read-only; schema/unit checks alone are not a source-lock pass.
- INCONCLUSIVE: GitHub, EAS, Apple, and Google permissions until safely validated through their normal interactive tools.

Phase 1 must not be accepted while these Phase 0 exit conditions remain open.
ADR-012 permits dependency-independent implementation to continue, including
the existing scaffold, foundations, tests, and development-only mocks, without
weakening the gate or changing ledger/evidence status.

ADR-012 records the operator's later direction to continue all dependency-independent implementation and defer unavoidable operator involvement until the end. This permits scaffold, foundations, screens, development-only mocks, and local tests to proceed without accepting Phase 1 or changing the blocked Phase 0 result. Production configuration, parity/evidence advancement, backend-dependent release scope, signing, submission, and rollout remain fail-closed.

## Smallest operator actions

1. Approve the identifier/environment tuple and the intended EAS owner/project.
2. Approve or revise the proposed provider, release-scope, navigation, tablet, and store-positioning decisions in ADR-005, ADR-006, ADR-008, and ADR-010.
3. Complete full Xcode installation, license/first-launch requirements, and at least one supported iOS simulator runtime.
4. Review and accept the Android SDK license terms. After that explicit legal step, mobile-primary can install the recorded command-line tools, API 36 platform/build tools/emulator, create one supported AVD, and verify `adb` in an isolated workspace or system-temporary path.
5. Validate GitHub, EAS, Apple, and Google access interactively without sharing credentials in chat; complete required agreements, signing roles, tester/reviewer access, 2FA, any applicable Play physical-device check, Android identity/package registration, both stores' current rating questionnaires, and the App Store Connect DSA declaration/contact verification.
6. Provide approved public support/privacy/terms/deletion URLs and a secure path for public development/staging configuration and disposable test accounts.
7. Authorize and assign the separate backend hardening/staging track, including observable Sign in with Apple token revocation if that provider is approved; do not ask the mobile client to hold Apple private keys or work around server P0/P1 findings.
8. Confirm Figma access and approve only sanitized fixture identities/images for copying into the mobile evidence paths.
9. Review Proposed ADR-011 and explicitly authorize, revise, or reject its hosted read-only materialization/path-remap recommendation; no provisioning, source transfer, or self-hosted mount is authorized merely by the proposal, and the unsanitized untracked frontend artifacts must not be copied just to satisfy CI.

## Assumptions and security notes

- The active login-shell `PATH`, `/Applications`, and standard Android locations represent the system toolchain. The separately recorded pinned Node/npm/JDK/Maestro tools are intentionally stored under ignored `artifacts/toolchains/` paths and are not global installs.
- Local CLI/configuration presence is not proof of current account authorization or permissions.
- ADR-001 was verified against dated primary Expo, Apple, Google, Supabase, and PostHog sources on 2026-08-09; recheck it before dependency upgrades, native builds, or submission if the stable line or store rules move.
- The source-lock guard verifies commits plus recorded non-ignored Git status/file content and rejects symlink/file-type substitution. Git does not report ignored writes, so read-only source discipline and a read-only mount or sandbox where available remain required.
- `source-lock.json` intentionally records local absolute paths and approved untracked frontend files. A normal hosted checkout cannot reproduce that state; CI must report the full lane blocked until authorized read-only provisioning or a separately reviewed remapping contract exists.
- Because the mobile repository still has no initial reviewed commit, the lock, schemas, and validators are local evidence rather than a tamper-resistant trust anchor. Initial commit/review and protected CI are required before later milestone evidence can rely on them.
- The parity validator actively rejects every `IMP`, `VI`, `VA`, `PASS`, and `DEF-A`; the evidence validator independently hard-blocks every status-bearing claim; and the Phase 0 validator rejects every contract `READY` state. The proposed schemas are preparation only. Structural relationships are checked, but raw runner parsing, platform build inspection, governed fixture/scanner/exclusion validation, provider-backed review provenance, ADR-011 source provisioning, and final attestation adapters remain unimplemented. Human review remains required after those machine validators exist.
- No token, session, key, account identifier, email, source `.env`, production data, or credential metadata is recorded here.
- The pinned project dependency install and local JavaScript/configuration checks occurred only in this writable mobile repository; `node_modules/`, coverage, exports, and other generated outputs remain ignored. No sign-in, native platform build, device daemon, successful authenticated account probe, signing action, source-repository write, or production action occurred. Public Node, npm, Temurin, and Maestro release archives were downloaded, checksum-verified, extracted, and version-probed only under ignored `artifacts/toolchains/`; Maestro runtime state was redirected there. Android SDK content was not downloaded or licensed.
