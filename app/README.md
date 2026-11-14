# aipolicy app (iOS + Android)

The app **is the website's design**: the same Astro pages, components, fonts and colours, built in app mode
(`PUBLIC_APP=1`) and wrapped in a native shell with [Capacitor](https://capacitorjs.com). Nothing is redrawn,
so the app and the website can never drift apart.

What the app adds on top of the website:

| | |
|---|---|
| Bottom tab bar | Home · AI Bias · **aipolicy mark → Experiments** · Intelligence Hub · More |
| Home | Minimal: title, Report AI Bias, the live engine (rows are scanned and resolved in real time), the four arms as large rows |
| AI Bias | Report action, all documented cases (each with its public source, in a bottom sheet) and the priority sectors |
| More | Account (Login / Sign up) and every other page, grouped, without repeating the tabs or the home screen |
| Experiments | Reserved screen, intentionally empty for now |
| Native feel | No scrollbars or reading-progress bar, momentum scrolling, cross-screen transitions |
| More | Every page the website footer links to |
| Offline | Installable web app with a service worker; native builds ship all pages on the device |
| No cookie banner | The app sets no cookies; disclose data use in the App Store / Play Store privacy forms instead |

App-only wording lives in `site/src/content/app.json` and is marked DRAFT until approved.

## Keeping the website and the app in sync

Both are built from the same `site/src` — pages, components and content files. Change a page or a content file once and both pick it up. The home page wording lives in `site/src/content/home.json` (`page`), read by the website's `HomePage.jsx` and the app's `AppHome.jsx`.

The website's "Get the app" band shows a live phone built from the same components (no screenshots), so it updates by itself.

## Build

Requires Node 22. For Android: Android Studio (SDK 35+). For iOS: a Mac with Xcode 16+.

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

## Store checklist (owner)

- Apple Developer account (€99/yr) and Google Play Console account ($25 once), in the institute's legal name.
- App ID `ai.aipolicy.app` (change in `capacitor.config.json` before the first upload — it can't change afterwards).
- Privacy policy URL: https://aipolicy.ai/privacy/ — the App Store privacy label is "Data not linked to you" for report content.
- Screenshots: 6.7" and 5.5" iPhone, 12.9" iPad (if iPad is enabled), Android phone.
- Apple guideline 4.2 (minimum functionality): the native home, offline reading and the tab bar distinguish the app from the website; Experiments should have real content before submission.
- Reports can include special-category data: the store listing must not promise legal protection (see the whistleblower note on the form).
