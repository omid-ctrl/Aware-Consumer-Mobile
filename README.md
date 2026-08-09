# Aware Consumer Mobile

Native iOS and Android rebuild workspace for Aware Consumer.

The durable execution goal was launched on 2026-08-09. Phase 0 remains formally
`BLOCKED`. ADR-012 nevertheless authorizes dependency-independent implementation
inside this mobile repository, so an Expo/React Native foundation scaffold now
exists. This sequencing exception does not accept Phase 1, advance a parity or
contract status, or weaken any Phase 0 exit criterion. The current web frontend
and backend remain immutable reference repositories.

Read in order:

1. AGENTS.md — automatic safety and execution contract.
2. memory.md — frozen source baseline, installed Codex tooling, decisions, and fresh-session handoff.
3. docs/EXECUTION_GOAL.md — durable end-to-end objective and Definition of Done.
4. docs/MIGRATION_PLAN.md — architecture, phases, security blockers, and release path.
5. docs/PARITY_LEDGER.md — complete route/feature/cross-platform parity inventory.
6. docs/TEST_HARNESS.md — staged static, unit, contract, device, accessibility, security, performance, CI, and store gates.
7. docs/PHASE_0_READINESS.md — current gate result, exact blockers, and smallest operator actions.
8. docs/BACKEND_SECURITY_RELEASE_CHECKLIST.md — fail-closed stop-ship register for the separately authorized backend track.
9. docs/CONTRACT_SURFACE_AUDIT.md — read-only local contract inventory and deployed-truth boundary.
10. docs/contracts/README.md — unresolved six-family/28-group contract registry and strict structural schemas.
11. docs/evidence/README.md — proposed SELF-bound evidence trust model and explicit semantic hard locks.
12. docs/toolchains/phase0-toolchains.json — pinned local tool archives, extracted-tree digests, executable probes, and Android license blocker.
13. docs/SCAFFOLD_PROVENANCE.md — exact generator/template provenance, selective-merge boundary, and scaffold limitations.
14. docs/adr/ADR-012-autonomous-blocker-deferral.md — accepted sequencing authorization for dependency-independent work while Phase 0 remains blocked.

Portable Phase 0 checks:

    node scripts/verify-source-lock.mjs --schema-only --json
    node scripts/verify-phase0-baseline.mjs --portable
    node scripts/toolchains/verify-phase0-toolchains.mjs --portable
    node scripts/verify-phase0-exit.mjs --portable
    node scripts/contracts/verify-contract-evidence.mjs
    node scripts/evidence/verify-evidence-readiness.mjs --json

The source-lock schema command and Phase 0 baseline command validate scoped
preparation only. The baseline validator intentionally remains fail-closed; it
is not the Phase 0 exit gate. The portable toolchain command validates only the
committed baseline definition; it neither inspects ignored workstation
artifacts nor proves an iOS or Android path runnable, and it reports
`status: "BLOCKED"` with `phase0ToolchainBaselineReady: false`.
`scripts/verify-phase0-exit.mjs` is the separate evaluator for the actual Phase
0 exit criteria in `docs/MIGRATION_PLAN.md`, and its portable result is
currently `BLOCKED` because portable CI cannot prove the immutable source
baseline or satisfy the other open criteria. The contract command reports an
internally valid but unresolved `BLOCKED` registry. The evidence command exits
1 and reports `BLOCKED`. For the baseline, toolchain, exit, and contract
commands, a zero process exit means the report was evaluated successfully;
consumers must still assert the report's readiness/status fields.

The current preparation schemas deliberately freeze Proposed ADR and
unauthorized backend-checklist truth. Operator input does not make production
READY merely by flipping a field: accepted decisions and ownership evidence
require one reviewed, coordinated update to the status authorities, schemas,
frozen semantic checks, and exit record. The regression suite deliberately
rejects an all-green synthetic mutation until those transition contracts
exist; test data is not approval provenance.

For the workstation gate, `node scripts/verify-source-lock.mjs` performs the
full local immutable-source check,
`node scripts/toolchains/verify-phase0-toolchains.mjs` validates the exact
size and SHA-256 of the four ignored Node, npm, Temurin JDK, and Maestro
archives, each complete extracted-tree digest before and after execution, plus
the regular-file, executable-bit, and exact-version probes, and
`node scripts/verify-phase0-exit.mjs` evaluates all seven Phase 0 exit criteria,
including the approved sanitized visual/contract-baseline requirement.
Prepared archives remain ignored local evidence, not repository dependencies,
and the verifier still reports `BLOCKED`; four prepared tools do not prove a
runnable iOS or Android platform path. The toolchain verifier does not accept
legal terms. Android command-line tools, API 36 platform/build tools,
emulator/AVD, and `adb` remain an operator-gated prerequisite until the operator
reviews and accepts the Android SDK licenses. A passing source lock or
toolchain check does not make Phase 0 ready. Phase 0 remains blocked;
contract/evidence readiness, product-route parity, native platform builds, and
Phase 1 acceptance have not been claimed.

## Current scaffold boundary

The pinned `create-expo-app@4.0.0` / `expo-template-default@57.0.13`
scaffold was generated in a disposable system-temporary directory and
selectively merged here. The repository now contains the exact npm lockfile,
Expo Router entry, strict TypeScript and lint/test configuration, provisional
development/preview identity, fail-closed production identity and release
gates, a truthful foundation screen, and unit/component/router/mock-contract
coverage. Generated `ios/` and `android/` directories remain absent under the
managed/CNG policy.

This foundation is dependency-independent implementation under ADR-012. It is
not verified product parity: every ledger status remains unchanged, live
contracts and production configuration remain unavailable, and iOS/Android
build and device evidence are still blocked. See
`docs/SCAFFOLD_PROVENANCE.md` for the exact provenance and merge boundary.

## Resume the durable goal

Open this repository as the Codex workspace, start a fresh session, confirm the required tooling is connected, and run:

    /goal Execute docs/EXECUTION_GOAL.md. First read AGENTS.md, memory.md, docs/MIGRATION_PLAN.md, docs/PARITY_LEDGER.md, and docs/TEST_HARNESS.md. Never modify either source repository. Continue autonomously until the Definition of Done is verified or a genuine operator/account/backend authorization blocker is reached.

Use the durable goal for continuation. Resume the formal Phase 0 gate from
`docs/PHASE_0_READINESS.md` while continuing only dependency-independent work
allowed by ADR-012. Do not accept Phase 1, advance parity/evidence status, or
enable production configuration until the governed gates pass. The milestone
evaluation loops are defined in `docs/TEST_HARNESS.md`.
