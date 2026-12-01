# Wording pack: the aipolicy app (installable web app) — for the owner's approval

Status: **DRAFT — not approved.** Prepared 30 Nov 2026 (aipolicy 2.0, Phase 5, app work). Nothing below is a change to
an existing approved sentence on the website; all of it is new wording for app-only screens and the install steps. It is
in `site/src/content/app.json` (keys `install`, `offlinePage`, `update`, `more.installLabel`; marked by
`_status_app5`) and is shown only in the app build and on `/get-app/`. Reply "ok" to approve, or give new wording.

## 1. New wording (old → new)

| Where | Old | New (DRAFT) |
|---|---|---|
| `/get-app/` (website, under the download band) and the app's install screen: intro | — (none) | "The aipolicy app is this website as an app on your phone or computer. There is nothing to download from a store: you add it to your home screen from your browser." |
| Install screen: button (Android Chrome and desktop Chrome/Edge, only when the browser offers installing) | — | "Install the app" |
| Install screen: once installed | — | "The aipolicy app is installed on this device." |
| Steps, Android | — | "Android (Chrome)": 1. "Open the menu (⋮) at the top right." 2. "Choose “Install app” or “Add to Home screen”." 3. "Confirm with “Install”." |
| Steps, iPhone and iPad | — | "iPhone and iPad (Safari)": 1. "Tap the Share button (the square with an arrow)." 2. "Choose “Add to Home Screen”." 3. "Tap “Add”." |
| Steps, computer | — | "Computer (Chrome or Edge)": 1. "Click the install icon at the right of the address bar." 2. "Confirm with “Install”." |
| Install screen: version line | — | "Version {v} · What changed" (links to the Changelog) |
| `install.open`, `install.openNote` (kept for a later "open the app" link; not shown yet) | — | "Open the aipolicy app" · "Opens the app in your browser; install it from there with the steps below." |
| Offline screen (app) | — | Title "You're offline"; the approved sentence `app.offline` below it; "Pages you've opened are still available from the tabs below."; button "Try again" |
| Update bar (app, when a new version has been downloaded in the background) | — | "A new version of the aipolicy app is ready." · "Update" · "Later" |
| App → More: install entry (shown only while the app runs in a browser tab, hidden once installed) | — | reuses the approved label "Download aipolicy app" |
| Install screen heading | — | reuses the approved label "Download aipolicy app" |

## 2. Approved labels reused, no new wording

- App → More → About: **"Pricing"** and → Help and legal: **"Public API"** — the website's own menu labels, shown in the
  app only under the website's conditions (Pricing once `five-arms.json` `pricing.listed` is true; Public API once
  `api-docs.json` `listing.listed` is true). Today neither shows, exactly as on the website.
- App → AI News tab: the **aipolicy Monthly** sign-up (the approved texts of `content/news/ui.json`, same double opt-in as
  the website) and a link **"News & Publications"** (the arm name from `content/arms/five-arms.json`, itself DRAFT in
  `docs/WORDING-PACK-5-ARMS.md`).
- App → AI Bias page: the title is the approved group name **"AI Bias"** and the approved button **"Report AI bias —
  3 minutes"**.

## 3. Wording removed from app screens only (website unchanged)

Owner, 30 Nov 2026: "make sure that the AI Bias and AI hub only include datasets, nothing more."

- App, AI Bias page (`/registry/`): the arm introduction, "What aipolicy Bias Registry delivers", "Organised by
  purpose", the steps, "Bias Registry pulse", the case cards, "Priority sectors", "How this differs" and the closing
  "Did an algorithm decide against you?" box, and the line to the research assistant. Kept: the four database panels,
  the Bias Registry's published statistics ("What reports show") and the "Report AI bias" button.
- App, Intelligence Hub page (`/intelligence-hub/`): the introduction paragraph, the "A living database" box (dates
  table, coverage, profiles and research-assistant links). Kept: the six database panels and the standing note at the
  foot. Coverage and profiles stay reachable from the Analysis arm.

## 4. Points for the owner (not changed)

1. **App description in the install manifest** (`site/scripts/app-postbuild.mjs`) still reads "A Swiss-based research
   project on AI accountability — audits, research, intelligence and a global incident registry." This was superseded on
   the home page on 24 Nov 2026. Proposed (approved home description reused): "aipolicy is a global platform for AI
   governance, alignment and research, with open, sourced databases on AI law, AI incidents and public-sector AI,
   updated monthly." Not changed until you say so.
2. **`/get-app/` body** (approved 25 Nov): "…as a simple app you download and install from this page (in development)."
   Still correct for an installable web app; no change proposed.
3. **Databases page lede** (`five-arms.json`, DRAFT by the five-arms work): "a record is published only after a person
   has approved it" conflicts with the accuracy fix of 24 Nov 2026 ("checked against their sources"). Flagged to the
   five-arms wording pack; not changed here.
