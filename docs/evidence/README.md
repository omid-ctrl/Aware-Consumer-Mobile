# Evidence Trust Scaffolding

Status: preparation only; production trust is blocked

This directory defines the proposed evidence trust boundary without enabling any
parity or contract transition. The existing semantic hard locks remain the
authoritative gate.

## Subject model

Tracked ledger data must refer to the constant subject selector `SELF`, never a
literal current commit hash. At verification time, `SELF` resolves only to the
repository's current `HEAD`. The trusted evidence root is then derived as:

    artifacts/<HEAD>/evidence-index.json
    artifacts/<HEAD>/evidence-index.attestation.jsonl

This avoids asking a Git commit to contain its own hash and prevents callers
from selecting an older passing commit.

## Trust boundary

The detailed manifests and artifacts are ordinary, untrusted files until a
trusted verifier validates an attestation over the exact SHA-256 bytes of the
root evidence index. The index hashes every detailed manifest, and each
manifest hashes every artifact it claims.

The proposed policy is intentionally `PROPOSED_BLOCKED`. It contains no signer,
protected environment, allowed ref, verified attestation tool, or authorized
read-only source provisioning. Filling those fields requires a reviewed trust
decision and external GitHub/source-provisioning authorization.

Local JSON, a saved command result, a matching filename, `CI=true`, or a test
double is never production attestation proof. The standalone readiness command
has no command-line bypass or local-trust flag:

    node scripts/evidence/verify-evidence-readiness.mjs --json

It exits nonzero and reports `BLOCKED`. This version does not contain a
production attestation adapter and cannot return `READY`; adding one requires a
separate reviewed change that executes a fixed verifier, checks its pinned
binary identity, and independently parses the signed bundle.

## Canonical evidence bytes

Evidence indexes and detailed manifests use `AWARE-CANONICAL-JSON-1`:

- UTF-8 without a byte-order mark;
- exactly one trailing line feed;
- object keys sorted by Unicode code-point order;
- no insignificant whitespace;
- no duplicate object keys;
- JSON-safe integers for all numeric fields.

The schema files describe shape. The manual validator is also binding because
it checks cross-field semantics, canonical bytes, Git identity, safe paths,
regular-file types, hashes, test execution, redaction, and attestation identity.

`docs/schemas/evidence-test-result.v1.schema.json` and
`docs/schemas/evidence-redaction-report.v1.schema.json` define the parsed JSON
summary payloads. The former reconciles an execution summary; it is not a raw
TAP/JUnit parser. The latter binds every non-self scanned artifact by ID, path,
byte count, and SHA-256; it is not proof that the named scanner actually ran.
Those independent runner and scanner adapters remain blocked below.

## Current blocker boundary

This scaffold does not authorize a Git commit, GitHub workflow, reusable signer
repository, source mount, dependency install, status transition, or application
scaffold. It is safe preparation for a later reviewed evidence ADR and trusted
CI implementation.

The v1 structural validator loads the hashed parity ledger, checks each row's
status and minimum evidence codes, aggregates separate iOS and Android claims,
parses the complete source-lock result, reconciles executions and findings,
validates explicit deferral authorization, and binds implementation, closure,
review, result, redaction, build, and fixture references to retained hashes.
Redaction reports additionally bind each scanned artifact's path, byte count,
and SHA-256. Reviews must cover the actual proof results or release-exclusion
artifacts, not an unrelated build.

Those relationships validate only untrusted bundle structure. The fixed raw
test-result parser, platform build inspector, governed fixture validator,
sanitization/redaction scanner adapters, typed release-exclusion validator,
provider-backed review verifier, ADR-011 source-provisioning proof, and final
attestation adapter do not exist yet. Each missing adapter adds a machine
blocker. The policy is `PROPOSED_BLOCKED`, all five trust blockers remain open,
and the production command cannot return `READY`. Keep every parity transition
lock until an Active policy and non-injectable pinned adapters verify the exact
attested index and its underlying evidence.
