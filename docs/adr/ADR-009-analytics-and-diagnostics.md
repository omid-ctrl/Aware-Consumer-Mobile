# ADR-009: Consent-gated analytics and redacted diagnostics

- Status: Accepted privacy-safe default; external privacy owner/legal inputs blocked
- Date: 2026-08-09
- Owners: mobile-primary, privacy owner to be assigned
- Affected ledger: R-004, S-006, S-007, S-008, S-009, X-014, X-019, X-020, X-021, X-024, X-026, X-029, DEC-011

## Context

The web client initializes analytics before consent and identifies by email, conflicting with current privacy text. Political interests, ideology, demographics, ZIP, analysis, and generated contact content are sensitive. Crash tooling also creates a separate processor, retention, and source-map decision.

## Decision

PostHog remains unconstructed and uninitialized until the user opts in. Declining is a first-class state and emits no analytics event. Consent can be changed or revoked later. The application owns the consent state independently of the SDK and enforces it again at the outbound transport boundary.

After consent:

- Emit manual Expo Router screen events and an explicit event/property allowlist only.
- Disable autocapture, session replay, automatic screen tracking, and sensitive-view capture.
- Never send email, ZIP, precise location, political interests, ideology, demographics, document/analysis/generated-letter content, free text, tokens, callback codes, or raw error/network bodies.
- Use an opaque internal user identifier only after consent; do not attach email or profile traits. Reset identity and local analytics state on logout, revoke, deletion, or user switch.
- Validate payloads before transport and deduplicate rerender/back-navigation events.

`posthog-react-native 4.62.0` has privacy-relevant defaults that are not accepted here. Construct it only after known opt-in with every option explicit: `defaultOptIn: false`, `captureAppLifecycleEvents: false`, `setDefaultPersonProperties: false`, `disableRemoteFeatureFlags: true`, `disableRemoteConfig: true`, `preloadFeatureFlags: false`, `sendFeatureFlagEvent: false`, `disableGeoip: true`, `disableSurveys: true`, `enableSessionReplay: false`, `errorTracking: { autocapture: false, exceptionSteps: { enabled: false } }`, `capturePushNotificationSubscriptions: false`, `capturePushNotificationOpened: false`, and `persistence: 'memory'`. The React provider's `autocapture` is also false. A deny-by-default `before_send` policy admits only the named event/property dictionary.

The analytics adapter does not expose `captureLog`, `logger`, push-registration, push-open, feature-flag, survey, replay, or error-autocapture APIs. If the SDK requires a `logs` object, its `beforeSend` returns `null` for every record. The optional `@posthog/react-native-plugin` is forbidden from the dependency graph and binary unless a later privacy/security ADR approves a specific native capability. These controls are separate because log traffic uses `/i/v1/logs`, automatic push-open events bypass JavaScript `before_send`, and default-person properties can be sent to `/flags`. The default lifecycle capture remains forbidden because it can include the initial URL, which may contain an auth callback code.

The lockfile-resolved `@posthog/core` version and transitive integrity are part of the reviewed analytics baseline; the `^1.46.8` dependency range in the React Native package is not permission to accept a changed core implementation without re-auditing defaults, queues, consent, reset, and transport behavior.

Revocation is fail closed. First close the application transport gate so no SDK request can leave. Then opt out, stop capture sources, clear event, AI, and log queues plus identity/session/device/feature-flag state, reset any audited custom storage, and discard the instance. Do not rely on `optOut`, `reset`, `flush`, or shutdown alone: the reviewed SDK preserves or separately manages some queues and identity-related properties, and a final flush could transmit data unless the transport gate is already closed. With memory-only persistence, process relaunch must start with no SDK instance and no retained analytics queue until consent is known and positive again.

No third-party crash SDK is added to the initial scaffold. Use redacted local error envelopes plus Apple/Google platform crash reporting during early development. A production crash provider requires an explicit privacy-owner approval covering processor inventory, consent/legal basis, retention, redaction, source-map access, deletion, and store disclosures. If it is not approved, X-020 remains blocked rather than silently adding Sentry or another SDK.

## Required evidence

- Zero PostHog traffic before opt-in and after revoke, including `/batch`, `/flags`, `/i/v1/logs`, push registration/open, surveys, replay, remote config, and optional-native-plugin traffic.
- After opt-in, prove that only named allowlisted batch events leave; no logs, feature-flag, push, lifecycle, replay, survey, or error-autocapture request is emitted.
- Event/property allowlist and adversarial redaction tests.
- Route-event dedupe, identity reset, offline behavior, and user-switch tests.
- Queue events while offline, revoke consent, background/foreground, terminate, and relaunch; prove zero PostHog requests and zero retained event, AI, log, identity, feature-flag, or callback-URL data.
- Assert the exact privacy configuration and a deny-all transport when any required option is absent, changed, or unsupported by the resolved SDK/core versions.
- Binary/config/network inspection for autocapture/replay and sensitive payloads.
- Privacy Policy, App Privacy, Data Safety, AI disclosure, retention, and deletion statements matching the final implementation.

BL-P0-008 and BL-P0-010 remain open for external policy ownership and final copy.

## Dated primary sources

Verified 2026-08-09:

- [PostHog React Native SDK documentation](https://posthog.com/docs/libraries/react-native)
- [Exact posthog-react-native 4.62.0 package and integrity metadata](https://registry.npmjs.org/posthog-react-native/4.62.0)
- [Exact posthog-react-native 4.62.0 package tarball](https://registry.npmjs.org/posthog-react-native/-/posthog-react-native-4.62.0.tgz)
- [Exact @posthog/core 1.46.8 package metadata](https://registry.npmjs.org/@posthog%2fcore/1.46.8)
