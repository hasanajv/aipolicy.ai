# aipolicy app (iOS + Android)

The app **is the website's design**: the same Astro pages, components, fonts and colours, built in app mode
(`PUBLIC_APP=1`) and wrapped in a native shell with [Capacitor](https://capacitorjs.com). Nothing is redrawn,
so the app and the website can never drift apart.

What the app adds on top of the website:

| | |
|---|---|
| Bottom tab bar | Home · AI Bias · **aipolicy mark → AI News** · AI Hub · More |
| Home | Minimal: title, Report AI Bias, the live engine (rows are scanned and resolved in real time), the four arms as large rows |
| AI Bias | Report action, all documented cases (each with its public source, in a bottom sheet) and the priority sectors |
| More | Account (Login / Sign up) and every other page, grouped, without repeating the tabs or the home screen |
| AI News | The news front page, with a card that opens Experiments |
| Experiments | The studies that are live in the admin panel (Research → Experiments), answered inside the app; "No study is open" otherwise |
| AI Hub | The Intelligence Hub's own pages (dashboard, countries, records, explorer, compare), same as the website |
| Native feel | No scrollbars or reading-progress bar, momentum scrolling, cross-screen transitions |
| Offline | Every page ships inside the app, so screens open without a connection; live data (news, Hub, studies) shows a "could not be loaded" message until the connection is back |
| No cookie banner | The app sets no cookies; disclose data use in the App Store / Play Store privacy forms instead |

App-only wording lives in `site/src/content/app.json` and is marked DRAFT until approved.

## Keeping the website and the app in sync

Both are built from the same `site/src` — pages, components and content files. Change a page or a content file once and both pick it up. The home page wording lives in `site/src/content/home.json` (`page`), read by the website's `HomePage.jsx` and the app's `AppHome.jsx`.

The website's "Get the app" band shows a live phone built from the same components (no screenshots), so it updates by itself.

## Build

Requires Node 22. For Android: Android Studio with Android SDK 36. For iOS: a Mac with Xcode 16+.

```bash
npm install
npm run sync        # builds ../site in app mode and copies it into android/ and ios/
npm run android     # opens Android Studio → Run, or Build → Generate Signed App Bundle
npm run ios         # opens Xcode → select a team → Run, or Product → Archive
```

To connect the app to the API, build with the API address and allow the app origins on the server:

```bash
PUBLIC_API_BASE=https://api.aipolicy.ai npm run sync
# api/.env:  SITE_ORIGINS=https://aipolicy.ai,https://localhost,capacitor://localhost
```

`https://localhost` is the Android WebView origin and `capacitor://localhost` the iOS one.

## Live updates (website changes reach installed apps)

Admin-panel content (news, Hub, Registry, newsletter, research) is always live in the app, because it comes from the API. Live updates cover the rest: the website's design, fixed text and new pages.

- **Publishing:** `npm run build` in `site/` builds the website and the app version together. It writes `dist/app-update/manifest.json` and `dist/app-update/<version>.zip`, so publishing the website also publishes the app update.
- **On the phone:** a few seconds after start (and on return after 6 hours), the app reads the manifest. If the version differs, it downloads the zip in the background and checks its SHA-256.
- **When it switches:** after the app is closed, or after it has been in the background for more than 30 minutes, so a survey in progress is never interrupted. Offline, the app keeps working with the version it has.
- **Safety:** if a new version fails to start within 10 seconds, the app rolls back to the previous one. The plugin (`@capgo/capacitor-updater`, open source) runs in manual mode with every Capgo address set to empty: no update checks, statistics or channels go to Capgo; the app talks only to aipolicy.ai.
- **Native changes:** when you add or change a native plugin, raise `plugins.CapacitorUpdater.version` in `capacitor.config.json` (`shell-1` → `shell-2`) and release the app in the stores. Apps still on the old shell stop taking live updates until people install the store version, so they never load code their app cannot run.
- **Store rules:** both stores allow downloading web content (HTML, CSS, JavaScript) that keeps the app's purpose. Store builds still go through review as usual.

## Website ↔ app links

- **Download button:** on Android it opens the installed app, or the Play Store if it is not installed. On iPhone it opens the App Store page, which shows "Open" when the app is installed. On a computer it shows the QR code page.
- **Safari banner:** on iPhone, Safari shows its own banner on every aipolicy.ai page, with "Open" (installed) or "Get" (not installed).
- **Shared links:** aipolicy.ai links tapped in e-mail, chat or search open the same page in the app (`/news/<slug>/` opens as `/news/article/?slug=<slug>`).
- **Not captured:** the admin panel and the website's files (`/app-update/…`, `/og/…`, `/.well-known/…`, anything ending in a file extension) stay in the browser.
- **To turn it on:** fill four values in `site/src/content/app-promo.json`, then rebuild the website and run `npm run sync`.
  - `iosUrl`: the App Store link.
  - `androidUrl`: the Play Store link.
  - `appleTeamId`: from developer.apple.com, under Membership.
  - `androidCertSha256`: from Play Console, under Setup, then App signing.
- **What the build does:** it writes `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json`, which Apple and Google check. The app side is already set up (`App.entitlements`, the Android `intent-filter`, the `@capacitor/app` plugin).

## Store checklist (owner)

- Apple Developer account ($99 a year) and Google Play Console account ($25 once), in the legal name of the person or organisation behind aipolicy.
- App ID `ai.aipolicy.app` (change in `capacitor.config.json` before the first upload — it can't change afterwards).
- Privacy policy URL: https://aipolicy.ai/privacy/ — the App Store privacy label is "Data not linked to you" for report content.
- Screenshots: 6.7" and 5.5" iPhone, 12.9" iPad (if iPad is enabled), Android phone.
- Apple guideline 4.2 (minimum functionality): the native home, the tab bar and the in-app studies distinguish the app from the website; have at least one study live (or real news published) before submission, so reviewers do not meet empty screens.
- Reports can include special-category data: the store listing must not promise legal protection (see the whistleblower note on the form).

## Before a store build: what is set, and what you must fill in

Checked by reading the project files on 17 November 2026. The native projects have **not** been compiled or run on a
phone in this project yet (no Android Studio or Xcode was available): the first build on a real machine is the test.

Already set, and consistent everywhere (`capacitor.config.json`, Android `build.gradle`, the Xcode project, `site/src/lib/app-links.js`):

- App ID `ai.aipolicy.app`; app name `aipolicy`; version 1.0 (Android `versionCode 1`, iOS build 1).
- Android: minimum Android 7 (SDK 24), target SDK 36; the only permission is internet access; app data is not included in Google's device backups (`allowBackup="false"`: saved drafts and reference IDs stay on the phone).
- iOS: minimum iOS 15; iPhone and iPad; no permission prompts (no camera, location, notifications or tracking).
- Links: Android `intent-filter` (with `autoVerify`) and iOS Associated Domains for `aipolicy.ai` and `www.aipolicy.ai`.
- Live updates: manual mode, no Capgo servers, native version `shell-1`.

To fill in or decide:

1. **Run `npm install` and `npm run sync` first.** The copies of the website inside `android/…/assets/public` and `ios/App/App/public` are generated files (not in Git); any copy lying around from an earlier build is out of date.
2. **Apple:** open Xcode → the App target → Signing & Capabilities → choose your **Team**. Check that "Associated Domains" is listed. When uploading, Apple asks about encryption: the app only uses standard HTTPS (answer "none of the algorithms mentioned" / exempt). Decide whether to keep iPad support (it needs iPad screenshots); to drop it, set the target to iPhone only.
3. **Android:** in Android Studio, Build → Generate Signed App Bundle creates your **upload key** (keep the file and its passwords safe: without them you cannot publish updates). Let Google Play manage the app-signing key.
4. **Version numbers:** raise `versionCode` (Android) and the build number (iOS) for every later upload.
5. **After the first upload:** put the four store values into `site/src/content/app-promo.json` (see "Website ↔ app links") and rebuild the website, or shared links will not open the app and the download buttons keep pointing to `/get-app/`.
6. **Privacy forms:** the app sends anonymous page counts, the reports and study answers people submit, and (if they sign in) their e-mail address to api.aipolicy.ai. It has no advertising or tracking SDK. In Xcode, Product → Archive → "Generate Privacy Report" lists what the bundled libraries declare; use it for the App Store privacy label.
7. **Not in the app yet:** push notifications (needs Firebase and Apple keys, new development and a new store version).
