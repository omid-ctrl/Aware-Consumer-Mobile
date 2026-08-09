# ADR-010: OS, device, tablet, and store-positioning baseline

- Status: Proposed; operator, store-owner, and legal approval blocked
- Date: 2026-08-09
- Owners: mobile-primary, product owner, privacy owner, release reviewer
- Affected ledger: R-004, R-013, R-017, S-008, S-009, X-007, X-008, X-009, X-010, X-011, X-012, X-018, X-024, X-025, X-026, X-028, X-029, X-030, DEC-010, DEC-011, DEC-012

## Context

The product presents political, government, election, and AI-assisted civic information. Store positioning must not imply government affiliation, official eligibility decisions, neutral facts where the product is actually generating an interpretation, or live data where only a concept fixture exists. Device scope must also be decided before layouts and evidence are designed.

The newly authorized frontend baseline contains `PRODUCT.md` and three Elections concept mocks. That document calls the first Elections deliverable an approval shell with clearly labeled sample content and states that no dedicated live election or ballot source exists. These planning artifacts are not a production route or a live-data contract.

## Decision

### Supported systems and windows

- Support iOS and iPadOS 16.4 or later and Android 7/API 24 or later, matching ADR-001's stable SDK floor.
- Ship universal iPhone/iPad support and phone/tablet Android support at launch. Set `ios.supportsTablet` to true.
- Build around compact, medium, and expanded window classes. Core flows must restructure for phone portrait/landscape, tablet, split-screen/multitasking, and resizable Android windows instead of stretching a phone canvas or branching on device names.
- Do not advertise foldable-specific features in the initial listing. Because Play distribution may still include foldables, preserve core flows across folded and unfolded window classes and obtain emulator or device-lab posture evidence before X-008 can pass.
- The release matrix includes minimum and current OS coverage: iOS/iPadOS 16.4 and 26, Android API 24 and 36, at least one physical iPhone and one physical Android phone, and one iPad-class and one Android-tablet-class target in both orientations. Simulators and emulators provide breadth; physical phones remain release truth.
- Every release Android binary must support 16 KB memory pages on 64-bit API 35+ devices. Inspect the AAB/APK and every packaged native library for 16 KB ZIP and ELF alignment, run `zipalign -c -P 16 -v 4` against the release APK, and exercise the release build on an Android 15-or-later 16 KB emulator or device whose `adb shell getconf PAGE_SIZE` returns `16384`. An incompatible transitive SDK or native library blocks release. Google Play will prevent incompatible updates from being released starting 2027-02-01.
- Accessibility evidence includes 100 and 200 percent text, VoiceOver, TalkBack, reduced motion, increased contrast, keyboard/focus where applicable, 44pt iOS targets, and 48dp Android targets.

### Product and store positioning

Position Aware as an independent, unaffiliated civic-information and government-activity reference product. It is not a government service, election authority, political entity, legal adviser, or official source of eligibility or voting instructions.

- Use **News** as the iOS primary category and **Reference** as the secondary category because Aware presents a frequently updated feed/digest of government activity. Use **News & Magazines** on Google Play for the same reason. Recheck the live console choices when metadata is entered and record any taxonomy-only substitution without changing the positioning.
- Complete Google Play's News and Magazine declaration with the actual legal entity, entity type, contact URL, content focus, and aggregator/editorial answers. Every third-party article or digest must identify its original publisher or author, content must update regularly, and the same current contact URL must be easy to find in-app. If the operator cannot truthfully satisfy those duties, select a different accurate category through a superseding ADR rather than a cosmetic metadata change.
- Complete Google Play's Government apps declaration as an unaffiliated app that communicates government information.
- Determine the Play developer account type and creation date. A new personal account must complete owner-driven Play Console device verification on a non-rooted physical device running Android 10 or later, in addition to any applicable closed-test requirement.
- Verify the Android developer identity and register or confirm the application package in Play Console. By 2026-09-30, unregistered apps cannot be normally installed or updated on certified Android devices in Brazil, Indonesia, Singapore, and Thailand; the requirement expands globally in 2027. Do not assume Play's automatic registration succeeded without console evidence.
- Complete Apple's current age-rating questionnaire, including the social-capability questions required for new apps and updates beginning in 2026-09, and complete Google Play's IARC content-rating and target-audience declarations. Re-submit either questionnaire when relevant content or capabilities change.
- Declare the App Store Connect DSA trader or non-trader status even if the app will not distribute in the EU. If distributing in any EU territory as a trader, the account holder/legal owner must verify the address, phone number, and email that Apple displays on the product page; mobile engineering cannot infer the legal classification.
- Put a conspicuous unaffiliated disclosure and easy-to-open primary source links in the store descriptions, in-app About/Source surfaces, government-action details, politician details, and any future election surface. Prefer the originating `.gov` or legislature/election-authority record and show publisher and date.
- Distinguish sourced facts, third-party reporting, summaries, and Aware analysis in labels and accessibility text. Preserve outbound attribution. Do not claim a neutral or official determination for rankings, impact analysis, eligibility, or generated text.
- Public support, Privacy, Terms, and web account-deletion URLs are required in the app and listings before release. Their owners and final text remain BL-P0-008.

### AI-assisted content

- Label AI-assisted analysis and generated letters at the point of use, identify the source material and limitations, and require user review before copying, sharing, or sending. Never send automatically.
- Do not use sensitive profile answers, ZIP, political interests, free text, or generated content for model training or analytics unless a later explicit consent and processor contract authorizes it.
- Provide an in-app way to report a generated result without leaving the app before any generative feature ships. Feed reports into documented moderation/filtering, especially for deceptive election content, harassment, self-harm, exploitation, fraud, and impersonation.
- Store disclosures must name the actual AI processors, data categories, retention, deletion path, and whether content is human reviewed. Missing processor truth blocks X-029.

### Location, notifications, and Elections concepts

- ZIP remains manual and approximate. Request no device-location permission.
- MVP requests no push permission and advertises no active push capability, per ADR-006.
- Do not add the Elections concepts to the parity ledger or release binary. They are non-production approval artifacts, not evidence of a shipped web route. A future Elections slice requires explicit scope authorization, a versioned authoritative data contract, eligibility limitations, fresh ledger rows, sanitized fixtures, primary-source attribution, both-platform tests, and a superseding ADR. Sample ballots must never appear live.

## Consequences

Tablet and window-class evidence is proposed as part of launch rather than deferred cleanup. The positioning avoids a false government-affiliation claim but creates concrete disclosure, sourcing, Google declaration, AI-reporting, privacy, and metadata obligations. This ADR becomes binding only after explicit operator/product approval. The obligations remain blocked until the operator also supplies account access, legal owners, public URLs, and processor truth; owner metadata is not approval evidence.

## Dated primary sources

Verified 2026-08-09:

- [Expo SDK platform support table](https://docs.expo.dev/versions/latest/)
- [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- [Apple App Store categories](https://developer.apple.com/app-store/categories/)
- [Apple in-app account deletion](https://developer.apple.com/support/offering-account-deletion-in-your-app/)
- [Google requirements for apps communicating government information](https://support.google.com/googleplay/android-developer/answer/9514050?hl=en)
- [Google Play News and Magazine policy](https://support.google.com/googleplay/android-developer/answer/9935326?hl=en)
- [Google Play News and Magazine declaration](https://support.google.com/googleplay/android-developer/answer/16189314?hl=en)
- [Google Play AI-generated content policy](https://support.google.com/googleplay/android-developer/answer/13985936?hl=en)
- [Google Play Data safety](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en)
- [Android 16 KB page-size compatibility requirement](https://developer.android.com/guide/practices/page-sizes)
- [Google Play physical-device verification for new personal accounts](https://support.google.com/googleplay/android-developer/answer/14316361?hl=en)
- [Android developer verification and package registration](https://developer.android.com/developer-verification)
- [Apple social-capability age-rating questions](https://developer.apple.com/news/?id=tlur8uvi)
- [Apple App Store Connect EU DSA trader requirements](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/)
- [Google Play content-rating requirements](https://support.google.com/googleplay/android-developer/answer/9859655?hl=en)
