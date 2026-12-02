# UX review and app parity (2 Dec 2026)

Owner: "Review carefully the website, app and admin … make sure the app fully resembles what the website does, fully in
sync, but UX must be super amazing." This pass covers the website and the app (one codebase, `site/`; the app is the
`PUBLIC_APP=1` build). The admin panel is reviewed separately. Nothing the owner rejected was brought back (no world
map, no pricing page, no search icon in the home header, captions stay off, no big wordmark, no "On the record" on
Home, no regulation calendar, no dark chat). The hero film files were not touched; the app has no film, by design.

## How it was checked

- Builds: website with `PUBLIC_FEATURE_PROFILE=launch PUBLIC_NEWS_DESIGN_PREVIEW=1 PUBLIC_API_BASE=same-origin`, app
  with `PUBLIC_APP=1 PUBLIC_FEATURE_PROFILE=launch PUBLIC_API_BASE=same-origin`, both served with the API on a copy of the
  integrated preview database (deleted afterwards).
- Browser: Chrome (Playwright). Website at 1440 × 900 and 1366 × 768, app at 390 × 844 and 430 × 932 (phone mode,
  touch). Journeys: first visit, finding a law and citing it, comparing countries, exploring a database and
  downloading, following a country, reporting AI bias, asking Ask aipolicy, reading the news.
- Scripted checks: every page's width (no sideways scroll) at 390, 430, 768, 1366 and 1920; page errors; every
  tappable control on 11 app screens measured against the 44-point finger size.

## 1. Parity: website feature → app

Every website page is built into the app at the same address (353 website pages, 347 app pages; the 6 extra website
pages are the news design-preview samples, which are never published). So the question was not "does the page exist"
but "can you find it in the app, and does the app's own screen tell the same story".

| Website feature | App before | App after |
|---|---|---|
| The four arms in the main menu | Tabs were Home · Databases · AI News · Research · More. Observatories was not a tab; it was one line inside More | Tabs are the four arms around Home: Databases · Observatories · **Home** (the aipolicy mark, centre) · Research · AI News |
| Which arm you are in (menu underline) | The app's own rule: the Provision Matrix, its Deadlines page, the observatories and the country pages all lit "More" | One shared rule for header and tabs (`lib/arm-of.js`): every page lights the same arm as the website menu |
| Home: hero line and two buttons | Missing (older eyebrow, rotating word, a stat strip) | Same title, line and buttons as the website, plus "Ask aipolicy" (the website header's red button) |
| Home: "Four arms, one record" with three links each | Four tiles with a role word, no links | Four cards, each with its three links and "All …", as on the website |
| Home: How aipolicy is built | Missing | "See how aipolicy is built" row, to About's drawing (the large drawing is not repeated on a phone) |
| Home: Why aipolicy (four things you can check) | Missing | Four rows that open to their text |
| Home: Start here (six doors) | Missing | The six doors, "Starts at: …" |
| Home: film | None | None (by design) |
| 12 databases with the full explorer | Same pages | Same; explorer buttons now 44 points on phones |
| 6 observatories with tabs | Same pages; the fourth tab ("Method") was cut off at the edge on phones | Four tabs share the width |
| Matrix with history and "What changed" | Same pages; back button went to More | Back goes to Databases (and from sub-pages to the matrix) |
| Duties on the state | Same page; lit "More" | Lit Databases |
| Research tools, compare, trends | Research tab | Same |
| Country pages and follow a country | Reachable only through search; lit "More"; back went to More | In More ("Country pages") and on the home card; lit Research; back goes to the country list |
| Ask aipolicy chat | Research tab and More (inside "The four arms", which listed six items) | Home hero, Research tab, More → Take part |
| aipolicy News + digest | AI News tab | Same |
| "On the record this month" (on /news/) | **Missing** | On AI News, Top tab, under the day's stories |
| "New study" item (on /news/) | **Missing** | On AI News, Top tab |
| What changed this month, Publications | Publications only through the switch on AI News; What changed not listed | Both in More → Read and on the home News card |
| Report AI bias, check a report | More → Take part | Same |
| About, How aipolicy is built, How we verify, Advisory | About only (How built and How we verify missing; Advisory under "The four arms") | All four in More → About |
| Method pages, glossary, corrections, changelog | Glossary missing from More | Glossary added; the rest already there |
| Account | Header icon and More | Same |
| Newsletter | More → Read; AI News sign-up | Same |
| Downloads | In each database and the explorer, no account | Same |
| Search | Header icon and More | Same |
| More | A tab | The ⋯ button at the top right of every screen (marked while open) |

## 2. Friction found, and what was done

| # | Where | Problem | Fix |
|---|---|---|---|
| 1 | App, everywhere | Observatories, one of the four arms, had no tab | New tab bar following the four arms (above) |
| 2 | App, tab bar | The matrix, deadlines, observatories and country pages lit "More" | Shared arm rule with the website header |
| 3 | App, More | "The four arms" listed six items; several website pages missing | Four arms only; Ask → Take part, Advisory → About; seven website pages added |
| 4 | App, Home | Told a different, older story than the website home; no way into the arms' main pages | Rebuilt on the website home's wording and order; rendered on the server (no script needed) |
| 5 | App, AI News | "On the record this month" (moved to /news/ by the owner) and the study item were missing | Added to the Top tab |
| 6 | App, back button | From the matrix and the country pages it went to More | Goes one level up in the same arm |
| 7 | Matrix (website and app) | A cell could not be cited (usability review 2, task 1.2) | "Copy citation" in the cell panel, same format as every database record; in the app the link uses the website address |
| 8 | Search (website and app) | Filter chips with 0 results were mixed in among the ones with results (against "show what exists first") | Types with results first, by count; empty ones after |
| 9 | Observatories on phones | "Method" tab cut off at the right edge | Four tabs share the width, 44 points high |
| 10 | Phones, many pages | Tap targets under 44 points: explorer buttons and fields (36), the News/Publications switch (36), "Clear saved draft" (29), stand-alone links such as "Explore all records →" (16–19), app header buttons (38), the update bar's buttons (40), the matrix cell buttons (40) | All 44 points on touch screens; stand-alone links get an invisible 44-point hit area so nothing moves |
| 11 | App, tab bar | No focus ring on tabs; press animation ignored "reduce motion" | Focus ring added; press animation off with reduced motion |
| 12 | App, install | The manifest's description spoke of "a global incident registry", which is not open (CLAUDE.md rule 1); shortcut "Report AI Bias" capitalised differently | The home page's own description; shortcuts follow the four arms; "Report AI bias" |
| 13 | App on iPhone | No home-screen title or status-bar setting | `apple-mobile-web-app-title` "aipolicy", status bar default (paper), `mobile-web-app-capable` |

Still under 44 points after the pass (measured): the in-page links of the database pages' contents list and the chart
segments of the enforcement charts (24), filter checkboxes (16, but their whole label row is tappable), the explorer's
page-size menu (36), the record titles in "On the record this month" (39). These are dense data views; they can be
enlarged in a later pass if phone users report trouble.

Checked and fine as they were: the explorer (Esc closes, whole view in the address, downloads without account, record
panel), the matrix panel (Esc closes, focus returns), loading placeholders on AI News, the empty states of the
explorer and the observatories, the sticky header and in-page links (`scroll-padding-top`), safe areas at the top and
bottom of the app, the offline screen and update bar, the following of a country from its page (signed in or not), the
report form on a phone, the Ask aipolicy chat on a phone.

## 3. Wording

No new sentence was written. Every label used in a new place is the website's own; the moves are listed as DRAFT in
`docs/WORDING-PACK-LAUNCH.md`, "UX review and app parity".

## 4. Files changed

`site/src/lib/arm-of.js` (new), `components/Header.astro`, `components/AppTabBar.astro`, `components/AppHome.jsx`,
`components/AppNews.jsx`, `components/app/AppPwa.astro`, `components/provisions/ProvisionMatrix.jsx`,
`components/search/GlobalSearch.jsx`, `pages/index.astro` (app home without client script), `pages/app/more.astro`,
`layouts/BaseLayout.astro` (app meta tags), `content/app.json`, `styles/global.css`, `styles/app-home.css`,
`styles/news.css`, `styles/explorer.css`, `styles/provisions-ds.css`, `scripts/app-postbuild.mjs`.

## 5. Checks

- Launch, prelaunch and app builds each pass check-public-build, check-no-internal and check-direction-words.
- No sideways scroll and no page error at 390, 430, 768, 1366 and 1920 (website, 19 pages; app, 22 pages).
- Screenshots before and after (16) in the working folder `uxreview/shots/`.

## 6. Left for the owner

1. **Approve or reverse the new app tab bar.** It is one list in `content/app.json` (`tabs`); the old order can come back
   in one edit. The alternative we rejected: six tabs (too narrow for "Observatories" on a 390 phone).
2. **"Today's top 5" twice on AI News.** While no article is published, the Top tab shows the day's top five and then
   "On the record this month" shows them again in its own panel. The same happens on the website's /news/. Suggest
   hiding the top-five panel of "On the record this month" on the news pages; not done because it changes what the
   owner moved there.
3. **iPhone splash screen.** iPhones show a plain paper screen while the app opens. Proper splash images need one image
   per iPhone size; worth doing before launch.
4. **App home without the large drawing.** The "How aipolicy is built" drawing is linked (to About), not shown, on
   phones. Say if you want a small version on the app home.
5. **Install preview limits.** The preview bundle has no manifest or service worker, so the new shortcuts and the
   corrected install description are only visible in the real app build.
