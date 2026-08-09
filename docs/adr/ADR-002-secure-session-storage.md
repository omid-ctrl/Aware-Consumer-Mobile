# ADR-002: Atomic secure Supabase session storage

- Status: Accepted architectural decision; implementation and device evidence pending
- Date: 2026-08-09
- Owners: mobile-primary, security reviewer
- Affected ledger: X-002, X-003, X-004, X-015, X-021, S-007, S-008

## Context

Supabase sessions contain bearer and refresh tokens. Browser cookies and JavaScript-readable web persistence cannot be reused. A session may also exceed a platform secure-store value limit, and a partially written multi-value session must never be treated as valid.

## Decision

Use `expo-secure-store` as the Keychain/Keystore-backed persistence primitive behind a dedicated Supabase storage adapter. Do not place session material in AsyncStorage, SQLite, logs, analytics, URLs, or application state beyond the minimum in-memory client lifecycle.

Namespace every deterministic key by storage-format version, immutable application identifier, build environment, and expected Supabase project reference. The manifest also binds the exact expected Supabase issuer/project, approved redirect family, environment, and adapter format. A development, preview, production, EAS Update, app-transfer, or configuration change cannot read a valid-looking session from another namespace. Before admission, validate the manifest binding and token/session issuer against the current public configuration. Unknown namespace, issuer, project, environment, or redirect binding is a purge-required signed-out state.

On iOS, set `keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY` for every pointer, manifest, and chunk operation. Do not accept the migrating `WHEN_UNLOCKED` default. This supports the foreground-only session policy without requiring a device passcode while preventing migration to another device. A later background-auth requirement needs a new security review rather than weakening accessibility ad hoc.

The adapter uses a bounded two-slot keyspace, never opaque unenumerable generations. Slots `a` and `b` each have one deterministic manifest key and a fixed maximum set of deterministic chunk keys. The implementation pins a maximum serialized session size and chunk count, with the test target extending through at least 64 KiB. No write can allocate a key outside that enumerable set.

For an update:

1. Serialize the complete session, enforce the byte limit, and measure UTF-8 bytes.
2. Select the inactive slot and delete its manifest plus every possible chunk key.
3. Split the payload into conservatively sized chunks and write them to that slot.
4. Write a manifest containing format version, slot, chunk count, byte length, and payload checksum.
5. Read and verify every chunk, manifest field, length, and checksum.
6. Switch the small active-slot pointer only after verification.
7. Delete the old slot's manifest and every possible chunk key, then verify absence before treating the update as committed. If old-slot cleanup fails after the pointer switch, stop private-state admission, delete the pointer, and enter full purge-required signed-out recovery. Do not continue with a fresh session while a stale bearer-token slot remains.

Startup validates only the pointed slot, then deterministically scavenges the other slot. A missing or unknown pointer, missing chunk, invalid manifest, checksum mismatch, unsupported version, oversize payload, read failure, or secure-store failure returns no session and enters a purge-required signed-out state. It records only redacted diagnostics and never falls back to less secure storage. Because both slots and all chunk keys are fixed, a crash before pointer activation or before old-slot cleanup cannot create an undiscoverable token generation.

Logout, deletion, revoke, or user switch first stops refresh and new requests, tears down Realtime, and immediately purges all in-memory and persisted private caches regardless of whether secure-key deletion succeeds. It then deletes the pointer, both manifests, and every possible chunk key and verifies that all known secure keys read absent. A deletion failure remains a visible purge-required signed-out state and blocks next-user admission while cleanup retries; it never retains private UI/cache data and is not reported as successful secure cleanup.

Store a non-secret installation marker outside Keychain/Keystore in platform storage that is explicitly excluded from cloud backup and device transfer. If Expo-managed APIs cannot prove that property, use a reviewed CNG config plugin/native primitive for iOS backup exclusion and Android `noBackupFilesDir`; do not silently fall back to backed-up AsyncStorage. If the marker is absent on first launch or restore, purge every known namespace and the complete deterministic secure keyspace before creating it. This prevents iOS Keychain persistence or same-device restore from silently reviving a prior session. The marker contains no identity or token material.

Keep Expo SecureStore excluded from Android Auto Backup and device transfer. If a custom backup configuration exists, set `configureAndroidBackup: false` only together with reviewed Android 12+ data-extraction rules and Android 11-and-lower full-backup rules that exclude the `SecureStore` shared-preference domain. Generated manifests and signed binaries must prove the exclusion.

Use the Supabase process lock and one AppState-controlled auto-refresh lifecycle. Disable browser URL-session detection. PKCE callback code exchange is explicit and allowlisted.

## Required evidence

- Size matrix through at least 64 KiB, including multibyte text.
- Interrupted writes before and after each chunk, manifest, and pointer operation.
- Corrupt, missing, duplicated, reordered, stale, inactive-slot, and orphaned-slot chunks.
- Concurrent refresh, background/foreground, process restart, revoke, logout, deletion, and user switch.
- Development/preview/production, Supabase-project, issuer, redirect, EAS Update/channel, and app-identifier namespace mismatch; prove no cross-environment token admission.
- Keychain/Keystore behavior on physical iPhone and Android, including uninstall/reinstall, same-device backup/restore, new-device transfer, Android Auto Backup, app update/transfer, and failed-purge semantics.
- Failure of old-slot deletion after pointer activation and failure of each logout-purge step; prove immediate private cache teardown and blocked next-user admission.
- Binary/string/log/analytics scans showing no token material.

## Consequences

The adapter is more code than a direct SecureStore wrapper, but it gives deterministic cleanup and testable fail-closed recovery. Exact chunk sizing, maximum key count, checksum implementation, pointer behavior, and secure-store error handling are pinned with ADR-001-compatible packages during implementation.

This architectural decision is Accepted so Phase 0 does not require implementation evidence that can exist only after the Phase 1 scaffold and harness. Acceptance selects the fail-closed design; it does not verify the adapter or advance any affected ledger row. The full size, interruption, lifecycle, backup/restore, device-transfer, binary, physical-device, and purge matrix above remains mandatory before the secure-session implementation or any dependent auth row can pass. Provider redirects and live sessions remain blocked by BL-P0-004, BL-P0-005, and BL-P0-009.

## Dated primary sources

Verified 2026-08-09:

- [Expo SDK 57 SecureStore, Keychain accessibility, and Android backup behavior](https://docs.expo.dev/versions/v57.0.0/sdk/securestore/)
- [Apple Keychain accessibility and device-only restoration behavior](https://developer.apple.com/documentation/security/restricting-keychain-item-accessibility)
