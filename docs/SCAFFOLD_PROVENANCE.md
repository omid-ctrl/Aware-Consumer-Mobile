# Expo scaffold provenance

Date: 2026-08-09 (America/Los_Angeles)

The application scaffold was generated in a disposable system-temporary directory and selectively merged into this writable mobile repository. Neither immutable source repository was used as a generation target or modified.

## Authorization and gate boundary

ADR-012 authorizes this dependency-independent foundation work while the formal
Phase 0 exit remains `BLOCKED`. The scaffold does not accept Phase 1, approve a
Proposed ADR, satisfy a platform path, make a contract/evidence family ready,
or advance any parity-ledger status. Production identity and release gates fail
closed until the operator-controlled inputs and governed evidence exist.

## Generator

- Command family: `create-expo-app@4.0.0 --template expo-template-default@57.0.13 --no-install --no-agents-md`
- Create Expo App SHA-1: `c6cfc3b352f871e004b4ad86dcd3573c14254dfb`
- Create Expo App integrity: `sha512-bZX0CuE6ZdJWKZUtJRnZYt6t1tbU6o/tHjffhZTJnpR2no+GncxQ2Okvc4+AyCBMx4Za2G85szrbAicgo4Qz9w==`
- Template SHA-1: `4b0c7a14b7e9c26d505aaf727777ed34a716f98c`
- Template integrity: `sha512-tt6pPNR0tEfhhlTZJoUlQvWMEKpjACLWhf6TUOQPwZl6G2cf1OqI7vNseCkzzqnJyGj90tyH7v0n6g9rI3qsBg==`
- Node: `22.23.1`
- npm: `10.9.8`

The complete generated dependency set is retained in `package.json` and `package-lock.json`. Expo-managed additions were installed through the SDK 57 local Expo CLI. Exact non-Expo pins follow ADR-001.

## Selective merge

The template's sample/tutorial routes and promotional imagery were not copied. The merged binary assets are temporary Expo-provided icon and splash placeholders required for configuration checks. They must be replaced through ADR-004's provenance and visual-review pipeline before any parity or release claim.

The native application code, configuration, tests, security boundary scan, and route structure were authored in this repository. Generated `ios/` and `android/` directories remain absent under the managed/CNG policy.

The current authored surface is intentionally narrow: one truthful public
foundation route, provisional development/preview identity, required
production-identity validation, deny-by-default release flags, and initial
unit/component/router/mock-contract coverage. It contains no live civic fixture
claim, backend workaround, admin/worker/private route, signed build, or device
evidence.

## Local validation snapshot

Using the pinned Node `22.23.1` runtime on 2026-08-09:

- the scoped format and lint checks passed;
- application and test TypeScript checks passed;
- `expo install --check` passed and Expo Doctor passed 20/20 checks;
- the client-boundary scan passed;
- all four Jest projects passed, with 48/48 tests and 100% coverage of the current scoped foundation files;
- the development export produced iOS, Android, and web JavaScript/static bundles; this was not a native platform build;

These local results are scaffold evidence only. They do not satisfy the Phase 1
clean-checkout/CI/native-build exit gate or any parity row.
