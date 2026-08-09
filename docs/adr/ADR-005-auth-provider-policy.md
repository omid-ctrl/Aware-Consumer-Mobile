# ADR-005: Authentication providers and native callback policy

- Status: Proposed; operator/provider approval and configuration blocked
- Date: 2026-08-09
- Owners: mobile-primary, operator, security reviewer
- Affected ledger: R-001, R-002, R-003, S-008, X-003, X-004, X-006, X-018, X-021, X-026, DEC-009

## Context

The intended product offers email authentication and Google sign-in. Native OAuth, confirmation, and recovery cannot reuse browser cookie/hash behavior. An iOS app that offers a third-party social sign-in must also satisfy Apple's equivalent-login policy unless a documented exception applies.

## Decision

Preserve email sign-up/sign-in, confirmation, resend cooldown, and password recovery. Preserve Google OAuth. Add Sign in with Apple on iOS and support Supabase identity linking/account-collision behavior rather than creating silent duplicate accounts. Apple sign-in may also be offered on Android only if the supported Supabase browser flow and product decision justify it; it is not required for Android parity.

All callbacks use PKCE and explicit code exchange. Define development, preview, and production custom schemes plus universal/app links only after ADR-001 and the production identifier tuple are final. The resolver accepts only exact schemes, hosts, and path/query shapes for confirmation, recovery, OAuth, document, politician, and safe intended destinations. It rejects open redirects, repeated exchanges, malformed/expired callbacks, and unknown external schemes.

Allow only one active OAuth transaction per app installation. Before opening a provider, persist one atomic Keychain/Keystore-backed transaction record containing a random transaction identifier, PKCE verifier, exact redirect URI, unguessable `state`, provider nonce where required, initiating provider, issue/expiry times, mode (`sign-in` or `link`), initiating user ID for linking, and an allowlisted internal destination. The record uses a deterministic key so cancel, logout, user switch, expiry, or reinstall cleanup can always remove it.

A cold, warm, or foreground callback is processed under one in-process single-flight lock. It must match the stored provider, redirect, transaction state, nonce, mode, user context, and expiry before any exchange. Atomically mark the transaction consuming before exchanging and delete it on completion or failure; a consuming, absent, mismatched, or expired transaction cannot retry the code. A network failure starts a new provider flow rather than risking exchange replay. Query parameters never supply an unrestricted destination.

Identity linking requires a currently authenticated, recently reauthenticated user and an explicit confirmation naming the provider. The stored initiating user ID must equal the active user before and after the link response. Any provider-account collision, session-user change, ambiguous identity, or server refusal aborts linking, purges the transaction, and requires deliberate recovery; it never silently creates or switches accounts.

Provider buttons remain absent or visibly unavailable in a build whose provider/dashboard configuration is not valid. No embedded browser cookie session, client secret, service key, or provider secret enters the binary.

If Sign in with Apple is enabled, account deletion also requires server-side Apple token revocation. The separately authorized backend contract securely validates and retains the Apple refresh/access token needed for `POST /auth/revoke` and generates the Apple client-secret JWT only on the server. The private key, client secret, and provider token never enter the mobile app or logs.

Deleting the user's Aware account and data is immediate and is not rolled back or delayed by an Apple outage. A successful or definitive already-invalid revocation removes the provider token and closes the revocation work. A transient failure instead creates a separately encrypted, least-privilege, TTL-bounded revocation job containing only the minimum provider credential/correlation state; it retries with bounded backoff, idempotency, dead-letter handling, and an operator alert across process restarts. The API and UI distinguish `accountDataDeleted` from `providerRevocationPending` and never claim full provider revocation before a terminal result. The privacy/legal owner approves the minimal retention window. At expiry or when no usable token exists, purge the job, escalate the unresolved condition, and give Apple's documented manual-revocation guidance without resurrecting Aware data or silently calling the provider complete.

## Required evidence

- Cold, warm, and foreground confirmation/recovery/OAuth callbacks.
- Cancel, denial, expired/reused code, account collision, identity linking, revoked session, restart, and user switch.
- Malicious scheme/host/path/query fuzzing, state/nonce/provider/user mismatches, expiry, concurrent callback, and intended-destination allowlist tests.
- Both-platform provider flows against authorized disposable accounts.
- Explicit-link confirmation, recent-auth, collision, cross-account, cancel, and rollback tests.
- Apple review-policy and account-deletion checks for the final provider set, including successful server-side token revocation, idempotent already-revoked/invalid responses, outage then retry success across a worker restart, dead-letter/alert behavior, missing-token and retention-expiry escalation/manual fallback, immediate non-resurrecting Aware-data deletion, truthful pending/terminal states, and proof that no Apple private key, client secret, or provider token enters the binary or logs.

## External dependencies

BL-P0-001, BL-P0-002, BL-P0-004, and BL-P0-005 remain open. The operator must approve the final provider set, finalize identifiers, and configure Supabase/Apple/Google dashboards through their normal secure consoles. This ADR becomes Accepted only after that product decision is explicit; owner metadata alone is not approval evidence.

## Dated primary source

Verified 2026-08-09: [Apple account deletion and Sign in with Apple token revocation](https://developer.apple.com/documentation/technotes/tn3194-handling-account-deletions-and-revoking-tokens-for-sign-in-with-apple).
