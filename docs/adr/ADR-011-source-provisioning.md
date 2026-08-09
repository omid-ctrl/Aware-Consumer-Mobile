# ADR-011: Immutable-source provisioning for trusted CI

- Status: Proposed; operator authorization and trusted source provisioning blocked
- Date: 2026-08-09
- Owners: mobile-primary, operator, CI/security reviewer
- Affected ledger: X-001, WD-010
- Affected exit/trust gates: P0-EXIT-005, EV-TRUST-003_SOURCE_PROVISIONING_UNAUTHORIZED

## Context

The canonical `source-lock.json` records two workstation-absolute source paths, their branches and commits, the exact approved Git status, and fingerprints for every approved non-clean path. The production verifier is pinned to that file. It rejects source-path overrides, symlinks, unexpected status, content drift, and file-type drift, and it never repairs a mismatch.

The current hosted workflow cannot see either exact source tree or the approved non-clean frontend content. Its schema-only and portable checks therefore remain metadata validation, and its separate `Immutable source lock - BLOCKED` job exits nonzero. This is the truthful default required by `docs/TEST_HARNESS.md`; copying source artifacts into the mobile repository or treating a normal Git checkout as the frozen working tree would create false provenance.

The direct mappings are:

- `X-001`, which requires the recorded source state to be checked before and after milestones without source writes;
- `WD-010`, which requires deterministic retained CI evidence rather than workstation-only artifacts;
- `P0-EXIT-005`, which portable mode cannot satisfy because it requires a canonical live source-lock pass; and
- `EV-TRUST-003_SOURCE_PROVISIONING_UNAUTHORIZED`, which remains open in `docs/evidence/trust-policy.v1.json`.

No current `BL-P0-*` identifier represents hosted source provisioning. In particular, `BL-P0-007` remains the independent backend authorization/staging blocker and `BL-P0-009` remains the native toolchain/device blocker. Source provisioning must not be used to close or relabel either one.

## Decision

Keep the portable metadata-only lane as the only enabled hosted behavior. It must continue to report full immutable-source verification and Phase 0 readiness as `BLOCKED`.

Subject to a later explicit operator authorization and CI/security review, prefer an ephemeral hosted full-verification lane that receives an operator-authorized, read-only materialization of the exact frozen trees plus a separately reviewed logical-path remapping contract. A dedicated ephemeral self-hosted runner with read-only mounts is the fallback when the operator cannot authorize hosted materialization. Neither full option is authorized by this Proposed ADR.

### Options considered

| Option | What it can prove | Benefits | Limits and risks | Current disposition |
| --- | --- | --- | --- | --- |
| Hosted, operator-authorized read-only materialization plus path remap | A trusted job can verify the exact provisioned Git objects, approved status lines, fingerprints, file types, and source-lock bytes. It proves the original workstation trees are unchanged only when the provisioning attestation itself is an authorized capture from those exact trees. | Ephemeral runner, narrow lifetime, reproducible paths, no persistent source checkout, and clearer separation from a developer workstation. | A checkout or archive digest alone proves only received bytes, not origin or current workstation state. Approved non-clean files require deliberate provisioning. Source/log/artifact leakage, arbitrary path overrides, or untrusted workflow execution would break the trust boundary. | Preferred future full lane, pending explicit authorization and implementation review. |
| Dedicated ephemeral self-hosted runner with read-only source mounts | When it mounts the actual frozen trees, it can run the canonical verifier against live state at the recorded absolute paths; a replica still needs authenticated capture provenance. | Avoids exporting the source trees to hosted infrastructure and may preserve the existing absolute paths without remapping. | Runner administration, mount enforcement, isolation, patching, lifecycle, and untrusted-code exposure become operator responsibilities. A long-lived or general-purpose runner is not acceptable. If paths differ, the same reviewed remap contract is required. | Fallback only, pending explicit authorization and runner-security review. |
| Portable metadata-only lane | Validates the lock/schema, negative tests, local mobile-repository artifacts, and fail-closed behavior without provisioning a source tree. | Safe for ordinary hosted pull requests and requires no source credentials or copies. | Cannot observe Git state, file types, approved non-clean bytes, ignored writes, or source mutation. It can never satisfy `P0-EXIT-005` or close `EV-TRUST-003`. | Retain permanently; `BLOCKED` is the required full-gate result. |

## Proposed hosted provisioning contract

An accepted successor implementation must satisfy all of the following before a hosted full result can be trusted:

1. The operator authorization names the source owners, provisioning system, allowed repository identities, allowed workflow events and refs, retention/destruction policy, and whether the approved non-clean content may enter that boundary. Authorization is referenced by an immutable review record; owner metadata or this ADR is not approval.
2. A trusted provisioning step, outside untrusted pull-request code, materializes exactly the two logical repository IDs from the canonical lock. It includes the locked Git objects and every approved `allowedStatusLines`/`allowedFileFingerprints` target, but no `.env`, credential, session, production data, ignored cache, or additional unapproved file.
3. A schema-validated provisioning manifest binds the raw SHA-256 of `source-lock.json`, logical repository ID, expected branch and commit, approved status/fingerprint set, materialized-tree digest, producer identity, authorization reference, capture time, and retention policy. The manifest and source payload are not uploaded as ordinary build artifacts or printed to logs.
4. A versioned path-remapping contract may change only each locked logical repository's physical root. It cannot change repository IDs, branches, commits, status lines, fingerprints, or expected file types. Targets must be absolute normalized paths under an approved job root, resolve without symlinks or traversal, and be mounted or otherwise enforced read-only.
5. Production invocation uses a protected, pinned verifier and fixed workflow configuration. Caller-controlled CLI arguments, environment variables, pull-request files, injected functions, or alternate lock/remap files cannot select a source root or produce a trusted result. The report binds the mobile `SELF` commit, workflow identity and commit, source-lock path and hash, provisioning-manifest hash, path-map hash, resolved real paths, and complete source-lock result.
6. The full verifier runs before and after every authorized milestone step. It must fail on a missing tree, missing authorization, writable or unverifiably read-only source input, wrong commit/branch/status/fingerprint, symlink or file-type substitution, stale manifest, mismatched digest, untrusted ref/event, or any unexpected source write. No write probe may be used to test immutability.
7. Untrusted fork or pull-request code never receives source credentials, source payloads, mounts, or a privileged self-hosted runner. When a trusted full lane cannot run for an event, that event retains the explicit portable `BLOCKED` result rather than inheriting a pass from another subject.
8. Acceptance includes negative tests for every condition above, a retained sanitized result manifest, independent CI/security review, and a real canary run. The source material itself is neither retained nor exposed as evidence.

## Self-hosted fallback requirements

A self-hosted lane is acceptable only on a dedicated ephemeral runner that admits trusted protected workflows, starts from a reviewed image, mounts the exact sources read-only before job execution, exposes no reusable developer credentials, and is destroyed or sanitized after the run. Runner labels alone are not an authorization control. The workflow and verifier must be pinned independently of the mobile change under test.

If the mounts expose the operator's actual frozen trees, the result may attest their state at the verification times. If they expose copies, the result has the same origin limitation as hosted materialization and requires the same signed provisioning manifest. A persistent workstation checkout, mutable bind mount, or general-purpose organization runner cannot produce the trusted claim described here.

## Consequences and gate state

- `docs/evidence/trust-policy.v1.json` must remain `PROPOSED_BLOCKED`, its source provisioning must remain `BLOCKED`, and `EV-TRUST-003_SOURCE_PROVISIONING_UNAUTHORIZED` must remain open until a separately reviewed implementation and explicit authorization exist.
- `.github/workflows/phase0-portable.yml` must keep the full immutable-source job nonzero until that point. Portable success is never promoted to a cached, inherited, or synthetic full pass.
- The existing workstation full verifier remains required before and after milestones. A hosted materialization does not retroactively prove the original worktrees were unchanged unless its authorized capture provenance does so explicitly.
- Accepting this ADR later would select a provisioning architecture only. It would not by itself close `P0-EXIT-005`, advance `X-001` or `WD-010`, activate evidence trust, authorize source access, or permit writes to either source repository.
- This is a post-commit CI/evidence decision and does not expand the current Phase 0 exit decision inventory in `P0-EXIT-004`. It does not authorize a mobile commit, workflow deployment, credential creation, account mutation, application scaffold, backend work, or source transfer.

## Acceptance evidence

Move this ADR to Accepted only in the same reviewed change that records the operator authorization reference, selects one full option, adds the typed provisioning/remap contracts and fail-closed validators, pins the trusted workflow/verifier identity, demonstrates negative cases, and retains a sanitized canary report. Until all of those exist, the smallest safe action is to keep the portable lane explicit and blocked.
