# Product

<!-- impeccable:product-schema 1 -->

## Platform

adaptive

## Stack

Expo SDK 57 and React Native 0.86 with Expo Router, strict TypeScript, managed Continuous Native Generation, and development builds where native modules require them. The exact dependency and toolchain baseline is governed by ADR-001.

## Users

Aware Consumer serves people using a phone or tablet to understand government actions and political information, connect that information to their interests, and return to items or public figures they track. Signed-out visitors, signed-in users who have not completed onboarding, and fully onboarded users have distinct access states that the native application must preserve.

## Product Purpose

Rebuild the existing Aware Consumer product as a trustworthy native iOS and Android application. Success means preserving intended behavior, factual content, data ownership, access gates, privacy, and accessibility while adapting navigation and interactions to each platform instead of wrapping or mechanically translating the website.

## Positioning

The product combines civic discovery, government-action context, public-figure information, tracking, and opt-in personalization in one consumer experience. Claims of live data, personal relevance, ranking, analysis, or public-source provenance are valid only when the governed contract and evidence gates prove them.

## Operating Context

- Public discovery and account entry must work without an unauthorized-content flash.
- Authentication and onboarding determine access to protected application areas.
- Users browse feeds, government actions, documents, politicians, search, tracking, rankings, profile, privacy, and settings surfaces.
- The product may be used with unreliable connectivity, large text, reduced motion, dark appearance, assistive technology, rotation, and compact or expanded windows.
- Release review includes Apple and Google policy, signing, physical-device evidence, privacy disclosures, and immutable-source verification.

## Capabilities and Constraints

- The existing frontend and backend repositories are immutable reference material; all implementation and generated output belongs in this repository, CI, or a disposable system-temporary directory.
- Public client code may use only approved public configuration. Server, administrator, worker, provider, service-role, session, cookie, and private-key material must never enter the application binary.
- Backend access is limited to typed, allowlisted native adapters with runtime validation. Unverified, fixture-backed, private, or unsafe services stay unavailable or development-only.
- Manual ZIP entry is the location model. Device location and push notifications are outside the parity MVP unless separately approved.
- Fixtures and state catalogues must be visibly synthetic, deterministic, development-only, and structurally absent from release builds.
- Phase 0 remains blocked. ADR-012 authorizes dependency-independent scaffold and implementation work but does not approve proposed product/provider decisions, backend changes, parity status transitions, or a release.
- Open operator decisions include production app/store identity, account ownership, accepted provider/product ADRs, authorized deployed contracts, design baselines, backend security ownership, signing, and release actions.

## Brand Commitments

- Product name: Aware Consumer.
- Preserve the intended current design language and information hierarchy using the web application, its design record, and Figma file `2OTY9cn6WwQM5j7cL3xnTj` as evidence once their approved baselines are available.
- Preserve the IBM Plex Sans and JetBrains Mono intent after font files, weights, licensing, and platform behavior are verified.
- Never present sample, unavailable, or unverified civic information as live.

## Evidence on Hand

- Binding goal, migration, parity, and test contracts under `docs/`.
- Machine-readable source, parity, Phase 0, contract, evidence, and toolchain validators.
- Exact scaffold provenance in `docs/SCAFFOLD_PROVENANCE.md`.
- A source-lock baseline for both immutable reference repositories.
- A provisional native foundation route and deterministic tests.
- No approved mobile visual baseline, operation-specific sanitized contract fixture, production app identity, signed native build, or live-provider configuration is currently available. Future work must not fabricate those inputs.

## Product Principles

1. Tell the truth about data, access, evidence, and availability.
2. Make civic information understandable without hiding sources or uncertainty.
3. Keep private capability and sensitive data out of the client by construction.
4. Adapt to native platform behavior while preserving the product's intended hierarchy and meaning.
5. Continue safe independent work, and batch only irreducibly external operator actions.

## Accessibility & Inclusion

The application must support VoiceOver and TalkBack semantics, iOS 44-point and Android 48-dp minimum targets, safe areas and window insets, keyboard access, light and dark appearances, increased contrast, reduced motion, right-to-left safety, and usable layouts at 200% text size. Missing platform or assistive-technology evidence is a blocker, never a pass.
