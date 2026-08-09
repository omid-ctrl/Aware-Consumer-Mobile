# ADR-004: Asset, SVG, icon, image, and font pipeline

- Status: Accepted
- Date: 2026-08-09
- Owners: mobile-primary, design reviewer
- Affected ledger: X-009, X-010, X-017, X-024, X-025, X-026

## Context

The web source contains hundreds of SVG/PNG assets, multiple icon systems, oversized files, and two required brand fonts. Blind copying would preserve duplication and browser-only SVG behavior while making provenance and release contents unreviewable.

## Decision

Every reused asset is copied into this mobile repository only after review. An asset manifest records source-relative path, source commit, destination, SHA-256, license/ownership basis, semantic purpose, decorative/meaningful accessibility treatment, density, light/dark behavior, and any transformation.

- Use `react-native-svg` for reviewed simple vector brand assets and custom product glyphs.
- Use `expo-image` for raster and remote imagery with explicit sizing, content fit, placeholders, cache policy, attribution, and fallback.
- Convert unsupported SVG filters, masks, embedded text, or excessive complexity through a reproducible destination-side script. Rasterization or simplification requires visual approval.
- Deduplicate byte-identical assets in the destination while retaining all provenance references.
- Optimize oversized files only after an untouched source hash is recorded.
- Bundle IBM Plex Sans and JetBrains Mono in audited weights. Do not spread legacy Crimson Pro/Hanken Grotesk; any retained legacy use needs a surface-level parity decision.
- Use platform symbols only for conventional platform actions. Product/domain icons use one intentional cross-platform set; Font Awesome, Lucide, Radix, Material, and SF Symbols are not mixed opportunistically.

No source `.qa` screenshot is copied until visible content and fixture provenance are confirmed sanitized. Absolute references and hashes in `docs/phase0-baseline.json` are evidence pointers, not shipped assets.

## Required evidence

- Provenance/schema validation and duplicate-hash checks.
- SVG render matrix on iOS and Android, both themes and increased contrast.
- Image missing/slow/corrupt/offline/cache and attribution behavior.
- 100% and 200% text with bundled font fallback/failure coverage.
- Release binary scan proving no QA screenshot, source-only fixture, credential, or unrelated source asset is bundled.

## Consequences

Asset intake is deliberate rather than wholesale. Initial screens may use reviewed placeholders until the corresponding provenance row and visual gate are complete.
