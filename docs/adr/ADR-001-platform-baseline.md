# ADR-001: Expo, React Native, platform, and toolchain baseline

- Status: Accepted; isolated CLI baseline prepared, native platform and account proof blocked
- Date: 2026-08-09
- Owners: mobile-primary, iOS reviewer, Android reviewer, release reviewer
- Affected ledger: X-007, X-008, X-022, X-024, X-025, X-026

## Context

The native rebuild needs one reproducible stable baseline before application code is scaffolded. Version labels such as `latest`, local global CLIs, and Expo Go are not release evidence. The selected line must satisfy Expo compatibility and the Apple and Google submission rules in force on the verification date.

At decision time, the active machine path was not proof of this baseline: it had Node 24.14.0 and EAS CLI 18.4.0, only Apple Command Line Tools, and no working iOS simulator, JDK, Android SDK/emulator, or Maestro installation. Exact Node 22.23.1, npm 10.9.8, Temurin JDK 17.0.19+10, and Maestro 2.6.1 release artifacts have since been checksum-verified and version-probed from ignored workspace paths. They do not prove an app build, Android SDK/emulator, iOS SDK/simulator, or device path.

## Decision

Use Expo SDK 57 in the managed workflow with Continuous Native Generation, Expo Router typed routes, strict TypeScript, React Native New Architecture, and development builds whenever native behavior is involved. Do not commit generated `ios/` or `android/` directories unless a later reviewed native customization requires it. Expo Go may be used for a narrow smoke check but is not accepted for parity, security, lifecycle, performance, or release evidence.

### Core application baseline

| Capability | Accepted baseline |
| --- | --- |
| Scaffold family | Official `default@sdk-57` Create Expo App template |
| Expo | `~57.0.11` |
| Expo Router | `~57.0.11` |
| React Native | `0.86.2` |
| React | `19.2.3` |
| TypeScript | `~6.0.3` |
| Local and CI Node | `22.23.1` |
| npm | `10.9.8` |
| EAS CLI | `21.7.0`, enforced by `eas.json` and invoked as an exact external CLI rather than a project dependency |

The exact template artifact reverified immediately before scaffolding is `expo-template-default@57.0.13`, registry SHA-1 `4b0c7a14b7e9c26d505aaf727777ed34a716f98c`, integrity `sha512-tt6pPNR0tEfhhlTZJoUlQvWMEKpjACLWhf6TUOQPwZl6G2cf1OqI7vNseCkzzqnJyGj90tyH7v0n6g9rI3qsBg==`. The exact generator is `create-expo-app@4.0.0`, registry SHA-1 `c6cfc3b352f871e004b4ad86dcd3573c14254dfb`, integrity `sha512-bZX0CuE6ZdJWKZUtJRnZYt6t1tbU6o/tHjffhZTJnpR2no+GncxQ2Okvc4+AyCBMx4Za2G85szrbAicgo4Qz9w==`. Its complete generated dependency set is the scaffold starting point. Phase 1 retains the generator/template versions and integrity in scaffold provenance and rejects a different tarball or generated dependency set. Do not hand-select a partial mix of SDK 56 and SDK 57 packages.

### Native platform baseline

| Platform | Accepted baseline |
| --- | --- |
| iOS deployment target | iOS 16.4 |
| iOS build toolchain | Full Xcode 26.6; current iOS 26 SDK; EAS image `macos-tahoe-26.5-xcode-26.6` |
| Android minimum | Android 7, API 24 |
| Android compile and target | API 36 |
| Android build toolchain | JDK 17; NDK 27.1.12297006 when required; EAS image `ubuntu-26.04-jdk-17-ndk-r27b-sdk-57` |

CNG-generated native output is authoritative for Gradle, Android Gradle Plugin, and Kotlin. The decision-date upstream references indicate Gradle 9.3.1, Android Gradle Plugin 8.12.0, and Kotlin 2.1.20. Phase 1 must record what SDK 57 actually generates and fail on an unexplained mismatch rather than manually forcing these transitive versions.

### Initial integration and test pins

Use `npx expo install` for Expo-managed and native packages. On 2026-08-09, the accepted versions to resolve into the first lockfile are:

| Capability | Accepted package baseline |
| --- | --- |
| Secure session primitive | `expo-secure-store ~57.0.1`, behind ADR-002's adapter |
| Supabase client | `@supabase/supabase-js 2.112.2` and `react-native-url-polyfill 4.0.0`, with no AsyncStorage session fallback |
| Analytics | `posthog-react-native 4.62.0`; no initialization before consent and no session-replay package |
| Expo unit preset | `jest-expo ~57.0.3` plus the Jest and type versions selected by `expo install` |
| Component tests | `@testing-library/react-native 14.0.1` |
| Router integration | `expo-router/testing-library` from the pinned Router package |
| Device E2E | Maestro 2.6.1 for simulator/emulator breadth, plus separate physical-device evidence |
| Expo Doctor | `expo-doctor 1.20.1`, pinned in development dependencies rather than resolved from `latest` |

Do not add `react-test-renderer` as a direct dependency. Expo's current React 19 guidance uses React Native Testing Library and identifies the old renderer as deprecated. If `expo install` or a clean peer-dependency check cannot resolve this table against the accepted SDK, stop and supersede this ADR; do not use `--force` or legacy peer-dependency bypasses.

## Reproducibility and acceptance commands

Phase 1 must preserve the planning files while integrating the official template, commit `package-lock.json`, and add `.nvmrc` plus `package.json` engine/package-manager constraints. Add exact development dependency `expo-doctor@1.20.1`, set `cli.version` to `21.7.0` in `eas.json`, and invoke EAS as exact `npx --yes eas-cli@21.7.0` rather than installing it into the application dependency graph. Add npm scripts `"eas": "npx --yes eas-cli@21.7.0"` and `"doctor": "expo-doctor"`. A clean environment must pass:

```text
npm ci
npx expo install --check
npm run doctor
npm run eas -- --version
```

The Doctor script resolves the lockfile-installed local binary. The EAS command is explicitly version-pinned and `eas.json` rejects a different CLI line; it may populate only the normal npm cache, not project dependencies. Run `npx expo install --fix` only as an intentional local dependency update before reviewing and committing the resulting manifest and lockfile. CI uses `npm ci` plus the non-mutating `--check`, never a mutable install.

The pinned Doctor artifact has registry SHA-1 `2992175aa38110cac6744cd55e0f557ee4ca9414` and integrity `sha512-u0QYTm3hTZbuMuNdnvscA1X6Xm31ilQ6uxrf8FfzO0ddpOEBrgVEYp8jXgFOBwrRf6DqJoD2j3eKUTWTqvKVzg==`. The externally invoked EAS CLI artifact has SHA-1 `6f6dac096a0ee6cff69dc481a7ebdc768b3c5729` and integrity `sha512-VsxQKc6Hbx8QPf7/CsaltvV9px9Hgo9Vaf6/h+I3heXDxxIGjA2q9jOMNN5e5Dars7VbJAt4WT5fESwuW9wPsQ==`; verify those registry values when priming the pinned cache. `react-native-url-polyfill 4.0.0` has SHA-1 `a8d204654bd341eba304091ae350b89866878bd7` and integrity `sha512-eqYM3wBAA0eL1sPYbBAoNfbES3+NkgcxUdelQ7QzmoVtqKB5qGG0U13MPTRUroAWK+y2EoJFS3MZUK0fwTf0pA==`. Project lockfile entries must match their recorded artifacts.

Run two `npm ci` installs from the same manifest and lock in separate clean disposable workspaces, canonicalize `npm ls --all --json`, and require identical dependency trees and lockfile hashes. Prime an approved cache, repeat the local Doctor and exact EAS version commands with package fetching unavailable, and fail if either cannot resolve its pinned artifact. The compatibility check and Doctor must produce no unexplained finding. Development, preview, and production EAS profiles must use separate public configuration and the explicit SDK 57 images above. A later dependency, tool, or SDK upgrade is a separate reviewed change with a superseding ADR or dated amendment, fresh native builds, Doctor output, and regression evidence.

## Known SDK 57 risk

Expo reports a 25 to 30 percent memory increase when `react-native-reanimated` is imported with Hermes V1. The scaffold includes Reanimated and Worklets. Before the shell gate passes, measure cold start and representative navigation with and without the documented Worklets bundle mode, select the lower-risk compatible configuration, and retain both-platform traces. A successful compile is not enough.

## Store and release implications

- Apple has required App Store Connect uploads to use Xcode 26 or later and an iOS 26 SDK since 2026-04-28. The selected Xcode/EAS path meets that floor, subject to a real signed build.
- Google Play requires new apps and updates to target API 36 starting 2026-08-31. Target and compile API 36 now rather than relying on an extension.
- If the Play owner is a personal account created after 2023-11-13, production access requires a closed test with at least 12 continuously opted-in testers for 14 days. Account applicability remains BL-P0-003.
- EAS-hosted Maestro workflows supplement local/device testing. They do not replace physical iPhone and Android evidence required by the test harness.

## Remaining blockers

ADR-001 is decided, but BL-P0-001 through BL-P0-005 and BL-P0-009 remain open. Phase 0 cannot pass until identifiers, accounts, configuration, the documented native-platform prerequisites, and security ownership satisfy the separate exit evaluator. The active Node 24 and EAS 18 installations are not silently accepted as substitutes. Full Xcode remains an interactive operator prerequisite; Android SDK packages remain uninstalled until the operator accepts the SDK license terms. Actual native builds and device evidence remain later hard gates.

## Dated primary sources

Verified 2026-08-09:

- [Expo SDK 57 release and known regressions](https://expo.dev/changelog/sdk-57)
- [Expo SDK 57 compatibility table](https://docs.expo.dev/versions/v57.0.0/)
- [Create an Expo project](https://docs.expo.dev/get-started/create-a-project/)
- [Exact SDK 57 default template package metadata](https://registry.npmjs.org/expo-template-default/57.0.13)
- [Exact Create Expo App 4.0.0 package metadata](https://registry.npmjs.org/create-expo-app/4.0.0)
- [Expo EAS build images](https://docs.expo.dev/build-reference/infrastructure/)
- [EAS CLI reference](https://docs.expo.dev/eas/cli/)
- [Exact EAS CLI 21.7.0 package metadata](https://registry.npmjs.org/eas-cli/21.7.0)
- [Expo SDK 57 SecureStore](https://docs.expo.dev/versions/v57.0.0/sdk/securestore/)
- [Expo unit testing](https://docs.expo.dev/develop/unit-testing/)
- [Expo Router testing](https://docs.expo.dev/router/reference/testing/)
- [Node.js 22.23.1 archive and checksums](https://nodejs.org/en/download/archive/v22.23.1)
- [Exact npm 10.9.8 package metadata](https://registry.npmjs.org/npm/10.9.8)
- [Eclipse Temurin JDK 17.0.19+10 release](https://github.com/adoptium/temurin17-binaries/releases/tag/jdk-17.0.19%2B10)
- [Maestro CLI 2.6.1 release](https://github.com/mobile-dev-inc/Maestro/releases/tag/cli-2.6.1)
- [Android command-line tools and SDK license flow](https://developer.android.com/studio)
- [Exact Expo Doctor package metadata](https://registry.npmjs.org/expo-doctor/1.20.1)
- [Supabase React Native authentication](https://supabase.com/docs/guides/auth/quickstarts/react-native)
- [Supabase JavaScript 2.112.2 package metadata](https://registry.npmjs.org/@supabase%2fsupabase-js/2.112.2)
- [Exact react-native-url-polyfill 4.0.0 package metadata](https://registry.npmjs.org/react-native-url-polyfill/4.0.0)
- [PostHog React Native SDK](https://posthog.com/docs/libraries/react-native)
- [PostHog React Native 4.62.0 package metadata](https://registry.npmjs.org/posthog-react-native/4.62.0)
- [Jest Expo 57.0.3 package metadata](https://registry.npmjs.org/jest-expo/57.0.3)
- [React Native Testing Library 14.0.1 package metadata](https://registry.npmjs.org/@testing-library%2freact-native/14.0.1)
- [Apple SDK submission requirements](https://developer.apple.com/news/upcoming-requirements/)
- [Google Play target API requirements](https://developer.android.com/google/play/requirements/target-sdk)
- [Google Play testing requirements for new personal accounts](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en)
