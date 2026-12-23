# Releasing Freeciv 1 on the App Store

## Where it stands (2026-12-01)

**Resubmitted on 2026-12-01** with build 3 (new wagon icon). 1.0 had come back under Guideline 2.1
"Information Needed": App Review wanted a screen recording from a physical iPhone and answers to five
questions. The recording (a tester's iPhone, TestFlight build 3) is attached to App Review Information;
the answers are in `docs/store/review/notes-1.0.txt` and in the review notes. To resubmit after such a
reply: mark the rejected item resolved (PATCH reviewSubmissionItems {resolved: true}), then PATCH the
review submission {submitted: true}.

TestFlight: internal group "Team"; external group "Public link" (https://testflight.apple.com/join/36YBgNsZ,
at most 5 testers) opens once Beta App Review approves a build.


**Submitted for review on 2026-11-30**: version 1.0 (build 2) with both purchases, released
automatically once approved. Build 2 is also in TestFlight (internal group "Team").


Done: App ID `app.freeciv1`; App Store Connect record (Apple id 6840964162, SKU freeciv1);
API key "Freeciv 1 uploads admin" (Admin, cloud signing) kept in `~/.appstoreconnect/`;
build 1.0 (1) uploaded and attached to version 1.0; listing en-US and ru, 18 screenshots,
category Games → Strategy / Board, age rating 9+, copyright, review notes
(`scripts/asc-listing.mjs`, `asc-shots.mjs`); both purchases ready to submit
(`scripts/asc-iap.mjs`); free, in 173 countries — not mainland China (needs a government
game license and the AIGC/security filings) and not Vietnam (needs a game license);
App Privacy published. Paid Apps agreement active. AdMob: app Freeciv 1
(`ca-app-pub-1231447427682262~3683064759`), interstitial "Between turns"
(`ca-app-pub-1231447427682262/5656949415`), GDPR message "Freeciv 1 — GDPR" published
(Consent, Manage options, Do not consent; 32 languages). Build 1.0 (2) carries the real ids.

Left: a TestFlight check on a real iPhone (while in review); the banking warning in Business
(sanctions-list match, affects payouts); after release, link the app in AdMob and add `app-ads.txt`.

**1.0 is live** since 2026-12-01 (build 3, wagon icon, commit 7808fad).

**1.0.1** (build 4, sent to review 2026-12-03, released automatically once approved):

- **One purchase.** The full version ($4.99) is the only thing on sale; "No Ads" is gone from the game, but
  whoever bought it in 1.0 keeps playing without ads (Store.swift still reads that entitlement).
  Once 1.0.1 is live: `node scripts/asc-iap.mjs retire-noads` (not before, 1.0 still offers it).
- **20 store locales**: the 14 languages of the game plus en-GB, en-AU, en-CA, fr-CA, es-MX, pt-PT, each with
  its own keywords and its own screenshots (`scripts/take-shots.sh`, `scripts/build-shots.sh`).
- **Keywords.** "Civilization" goes in as a plain word in the subtitles, "civ" in the keywords, never in the
  name (Take-Two's trademark), and no other game's name anywhere (rule 2.3.7). Apple's own October list
  (`docs/store/aso/locales/appleads-*.txt`) shows the demand is in "offline games" / "no wifi" (US #26, GB #10,
  DE #13, TR #9, UA #10, MX #4 among games), so those words are in every locale.
- Settings → Rate the game opens the store page (FCAppStoreID).

**1.0.1 is live.** **1.0.2** (build 5, sent to review 2026-12-08, released automatically once approved):
computer rivals keep a standing garrison in every town (commit 9bc447a); What's New in all 20 locales.

**1.0.2 is live** since 2026-12-09.

**1.0.3** (build 6) **submitted on 2026-12-23**, releases itself once approved: ads through Appodeal, and anonymous
statistics.

- **Appodeal instead of AdMob alone** (`ios/App/Sources/Ads.swift`; one SPM adapter per network in `project.yml`).
  Why: in the week to 2026-12-21 AdMob matched 11% of 947 requests, but 840 of them came from Russia, where Google
  serves nothing; everywhere else it matched all 107. Yandex is the network that can fill those, so look at Russia
  first when judging the change. Dashboard: app.appodeal.com, the same account as Pro Metronome. The public app key is
  `AppodealAppKey` in Info.plist; `GADApplicationIdentifier` stays because AdMob is one of the networks and serves
  the consent form. `app-ads.txt` on teslavr.github.io already has Appodeal's lines (shared by all the apps).
  Debug builds ask for test ads. When no ad is ready, the game tries again two turns later (`design/store.js`).
  Appodeal's consent manager (4.4.3) keeps saying "required" after the player answers Google's form, so `Ads.swift`
  also asks Google's `canRequestAds`; without it a new player in the EEA got no ads in the first session.
  Checked in the simulator on 2026-12-23: agreeing and refusing both lead to a test ad. If "Add App" in the Appodeal
  dashboard opens the metronome's onboarding, press Finish Onboarding there first.
- **Anonymous statistics** (`design/stats.js`; asked once in the menu, off until the player agrees). The worker and
  the dashboard are live since 2026-12-21. Debug builds send nothing; to test, set `stats.url` in localStorage.
- The privacy policy (`docs/privacy.html`) and App Privacy cover both; review notes are
  `docs/store/review/notes-1.0.3.txt`.

Steps: `scripts/build-ios.sh archive`, `upload`, create version 1.0.1 in App Store Connect,
`node scripts/asc-listing.mjs`, `asc-shots.mjs`, `asc-iap.mjs`, attach the build, `node scripts/asc-submit.mjs`.

Next versions: `scripts/asc-submit.mjs` sends the prepared version to review. The very first
purchases cannot go through the API; they were added to the draft from each purchase's page.

Who does what: steps marked **you** need the account owner (passwords, agreements, the final
"Submit for Review"); the rest is scripted here.

## 1. Once: accounts (you)

1. **Xcode → Settings → Accounts**: sign in with the Apple ID of team J6M4QH9XV9. Uploading
   needs it (`App Store Connect access for "J6M4QH9XV9" is required` means the session expired).
2. **App Store Connect → Business**: the Paid Apps agreement, tax and banking must be active,
   or the two purchases cannot go on sale.

## 2. Register the bundle id

    scripts/build-ios.sh device     # with Xcode signed in, registers app.freeciv1 in the team

## 3. The app record (you)

App Store Connect → Apps → **+ New App**:

| Field | Value |
|---|---|
| Platform | iOS |
| Name | Freeciv 1 |
| Primary language | English (U.S.) |
| Bundle ID | app.freeciv1 |
| SKU | freeciv1 |

Then add the **Russian** localization (App Information → Localizable information → +).

## 4. Upload a build (TestFlight)

    scripts/build-ios.sh archive    # bump CURRENT_PROJECT_VERSION in ios/App/project.yml first, except for build 1
    scripts/build-ios.sh upload     # appears in TestFlight after 5–30 minutes; never submits for review

Install it from TestFlight on a real iPhone before anything else: it has never run on one.
Check heat after 20 minutes of play, the ads (Google test ads in this build), and the two
purchases with a Sandbox account.

## 5. In-app purchases (you)

Monetization → In-App Purchases → **+**, type **Non-Consumable**, both with the review screenshot
from `docs/store/review/` and family sharing off:

| Reference name | Product ID | Price | Display name (en / ru) | Description (en / ru) | Screenshot |
|---|---|---|---|---|---|
| Full version | app.freeciv1.premium | $4.99 | Full Version / Полная версия | All nations, 8 rivals, the huge map, no ads. / Все страны, 8 соперников, огромная карта, без рекламы (55 characters at most) | iap-premium.jpg |
| No ads (1.0 only) | app.freeciv1.noads | $2.99 | No Ads / Без рекламы | No ads between turns. / Без рекламы между ходами. | iap-noads.jpg |

Review note for both: *Unlocked on the new-game and nation screens (locked items show a padlock)
or in Settings → Purchases; "Restore" is on the same screen.*

## 6. AdMob (you, then here)

1. admob.google.com → Apps → **Add app** → iOS → "No" (not on the store yet) → name Freeciv 1.
2. Ad units → **Interstitial** → name "Between turns".
3. Privacy & messaging → **European regulations** → create and publish a GDPR message for the app
   (without it Google's consent form never appears in the EU and ads there stay off). Optionally an
   **IDFA explainer** message too.
4. Send the app id (`ca-app-pub-…~…`) and the ad unit id (`ca-app-pub-…/…`); they go into
   `GADApplicationIdentifier` and `FCInterstitialUnit` in `ios/App/Sources/Info.plist`, and the
   App Store build is made with them. Builds for TestFlight may keep Google's test ids.
5. After the app is live: link it in AdMob to the store listing, and put `app-ads.txt` at the
   root of the marketing site's domain (a `teslavr.github.io` user site).

## 7. The version page (you, values from here)

- Name, subtitle, promo text, description, keywords: `docs/store/metadata/<en-US|ru>/`.
- Screenshots: `docs/store/screenshots/<en-US|ru>/` — iPhone 6.9" and iPad 13".
- Support URL: https://github.com/teslavr/freeciv-1/issues
- Marketing URL: https://teslavr.github.io/freeciv-1/
- Privacy Policy URL: https://teslavr.github.io/freeciv-1/privacy.html
- Copyright: 2026 Sergei Lavrinenko; Freeciv © the Freeciv authors
- Category: Games → Strategy; secondary Games → Board
- Content rights: yes, contains third-party content (Freeciv, GPL v2+), with the right to use it.
- Encryption: none beyond Apple's (`ITSAppUsesNonExemptEncryption` is already false).

**Age rating** (questionnaire): cartoon or fantasy violence — infrequent/mild; realistic violence —
none; everything else none; in-app purchases — yes; ads — yes; no user-generated content, no web
browsing, no gambling. Expected result: 9+.

**App Privacy** ("Data used to track you" and "Data linked to you" as Google declares for AdMob):

| Data type | Used for | Tracking | Linked to user |
|---|---|---|---|
| Identifiers → Device ID | Third-party advertising | Yes | No |
| Location → Coarse location | Third-party advertising | Yes | No |
| Usage data → Advertising data, Product interaction | Third-party advertising, Analytics | Yes | No |
| Diagnostics → Crash data, Performance data | Third-party advertising | No | No |

The game itself collects nothing (saves stay on the device).

**Review notes**: *Fully offline turn-based strategy built on Freeciv (GPL v2+, source at
github.com/teslavr/freeciv-1). Free with an interstitial ad at most every 8 turns from turn 10.
In-app purchases: Full Version unlocks the modern nations (padlocked in the nation list), 7 and 8
rivals and the huge map, and removes ads; No Ads removes ads. Both: Settings → Purchases, with
Restore.*

**Availability**: Google shows no ads in Russia and App Store purchases there hardly work since
2022; the Russian listing still matters for Kazakhstan, Belarus and other Russian-speaking stores.

## 8. Submit (you)

Pick the TestFlight build on the version page → Add for Review → Submit. Only the account owner does this.
