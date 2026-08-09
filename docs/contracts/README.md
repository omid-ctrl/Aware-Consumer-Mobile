# Contract evidence registry

This directory contains the mobile-owned contract evidence model. It does not certify deployed behavior and does not authorize a mobile endpoint.

`operation-schema-registry.json` mirrors the six Phase 0 contract families and their 28 inventory group names. Every real group is deliberately `UNRESOLVED`, with no atomic operation or payload schema. The source audit found material local/deployed ambiguity, so inventing an operation from a broad group name would create false contract truth.

## Trust boundary

- A deterministic fixture can prove only client behavior against an approved target schema.
- Staging or production truth requires a separately verified workflow attestation bound to the retained envelope, registry, schema bundle, deployment revision, source lock, and mobile commit.
- Registry files, approval files, manifests, fixtures, hashes, and self-declared `SANITIZED` values are untrusted inputs.
- The command-line verifier has no configured approval or attestation trust roots. It therefore reports `BLOCKED` for the production registry and for any evidence that depends only on local files.
- No command-line, repository-file, or in-memory approval injection exists in this version. The validator always keeps production contract readiness blocked.
- No production user data, token, cookie, session, password, authorization-header value, service credential, or private configuration may be retained.

## Version 1 constraints

Operation schema bundles use the deliberately small shape language defined by `operation-schema-bundle.v1.schema.json`. Objects are closed and must declare at least one property. Arrays have a defined item schema. Unions are explicit `ONE_OF` variants. An empty or permissive schema is invalid. If an actual contract cannot be represented without weakening these rules, the operation stays unresolved until a reviewed schema-version change.

Case classification comes from the registry. Filenames have no semantic authority. Version 1 does not support a self-declared `NOT_APPLICABLE` case: each policy case is either required or remains blocked. A future exception mechanism needs an external approval trust design.

Synthetic fixtures belong under `tests/contracts/fixtures/`. Authorized staging or production evidence belongs under ignored `artifacts/` or `test-results/` paths and must never be committed. All evidence paths and every parent component must be real, repository-contained, non-symlink paths.

Run the standalone structural gate with:

```sh
node scripts/contracts/verify-contract-evidence.mjs
```

A successful command means the registry is internally valid. The expected current result is still `contractReady: false` and `readiness: "BLOCKED"`.
