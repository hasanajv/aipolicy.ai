# App redesign (2 Dec 2026)

Owner: "I really dislike if it looks like a website and not as an actual app. I want 2 buttons on the left, two on the
right and the middle button … Research, Datasets, the homepage in the middle, Observatory, News … aipolicy chat and
reporting bias buttons apparent … on the top side where the button to login or signup is, a minimalist option which
shows about us, contact, advisory." Follow-up: the label is "Databases" (the website's), and the app is designed as if
every feature operates (launch profile), with the feature switches kept in the code.

The app is still the website built in app mode (`PUBLIC_APP=1`): every tab and every deeper page is the website's own
page with the same data, so any website change appears in the app with the next build. Nothing is copied into
app-only content.

## What changed

| Part | Now | Files |
|---|---|---|
| Tab bar | Research · Databases · **Home** (centre, the raised aipolicy mark) · Observatories · News. Blurred bar, a tinted pill behind the active tab's icon, 52-point tabs, safe area at the bottom. The active tab follows the website's arm rule on every page (`lib/arm-of.js`) | `content/app.json` `tabs` (one list; labels are one-word changes), `styles/app-shell.css` |
| Top bar | Native-style bar instead of the website header: on Home the logo; on a tab's first page the tab name (on Databases it appears once the page's large title scrolls away); on deeper pages a back arrow with the tab name it returns to, and the page's own title appears in the middle once its heading scrolls under the bar. Right: the sign-in / account button (only while accounts operate) and ⋯ | `components/app/AppHeader.astro` (new), `lib/app-nav.js` (new: tabs, back targets) |
| Menu | ⋯ opens a bottom sheet (modal dialog: focus stays inside, Escape, a tap outside or a drag down closes it, focus returns to ⋯). Search, then **About · Contact · Advisory**, then the other website pages in four folded groups (Take part, Read, Initiative, Help and legal), the app download and the version line. The More tab/page is folded in; `/app/more/` still works and shows the same menu as a page | `components/app/AppMenu.astro` (new), `pages/app/more.astro`, `content/app.json` `menu`, `lib/app-icons.js` (moved) |
| Home | The website home's content for a phone: the line "Fair AI, for all." and the hero sentence; **Ask aipolicy** (red) and **Report AI bias** (outlined) side by side; the four arms as 2×2 tiles (number, Live, name, one line) opening their tabs; "What brings you here?" as list rows; the four checks as folded rows; "See how aipolicy is built" and Advisory rows. The two buttons follow `on('ask')` and `on('biasReporting')`: with one off the other takes the full width, with both off the row is not drawn (see `shots/home-prelaunch.png`) | `components/AppHome.jsx` |
| News tab | News \| Publications as a native segmented control at the top (the website's own switch); everything else as before | `styles/app-shell.css` |
| Website pages inside the app | No website header, footer or menu; the arm number line and text breadcrumbs are not repeated under the bar; an arm page's summary shows three lines and opens with a tap; the Databases tab lists the databases before the overview figures and map; running text at 16 points; 44-point targets for small buttons, fields, folded rows and stand-alone links; no sideways scroll; pressed states; reduced motion respected; fade between pages (View Transitions where supported) | `styles/app-shell.css` |
| Install shortcuts | Ask aipolicy and Report AI bias (while they operate), then the tabs in order | `scripts/app-postbuild.mjs` |

The app styles and scripts are written into app pages only (the stylesheet is read as text in `layouts/BaseLayout.astro`,
the scripts are inline), so none of this reaches the website's files. `components/Header.astro` and
`components/AppTabBar.astro` were not edited.

## Wording

No new sentence. Owner-approved: the five tab names and About, Contact, Advisory. Other labels are reused from the
website and listed as DRAFT placements in `docs/WORDING-PACK-LAUNCH.md`, "App redesign, 2 Dec 2026" ("Menu",
"Close", the group title "Initiative" from the website footer, the manifest shortcuts, what left the app home).

## UX test (first-time user, 390 × 844, Playwright, launch profile, the published preview bundle)

Taps are counted from Home. All tasks: no dead end, no page error, back worked.

| Task | Taps | Result | Fix made |
|---|---|---|---|
| (a) EU AI Act provisions, open one answer | 3 (Databases → AI Law Provision Matrix → a cell) | Answer panel opens ("EU AI Act × Definition of AI …"). The matrix is below the page's intro, about two screens down | Databases listed first on the Databases tab; breadcrumb not repeated; back label fixed |
| (b) Which databases exist, open one record | 3 (Databases → a database → a record) | Record page opens; back returns to the database | The eleven databases now come before the overview figures |
| (c) Open an observatory, read its latest item | 3 (Observatories → an observatory → "What's new") | Latest items on screen | Arm line removed, summary clamped to three lines |
| (d) Today's news, then Publications | 2 (News → Publications) | Publications opens with the switch marked | Switch is a segmented control (its marked label was invisible at first: fixed) |
| (e) Ask aipolicy a question | 1 (Ask aipolicy on Home) | Chat opens with example questions; sending one shows "Sign in to ask your free question … Your question has not been sent anywhere yet." (clear, nothing lost). No AI answer in the preview: AI is off | "ai" in the red button was red on red: fixed |
| (f) Start a bias report | 1 (Report AI bias on Home) | Step 1 of 7 on the first screen | — |
| (g) Contact, About, Advisory | 2 each (⋯ → row) | All three reached; sheet closes on the way | — |
| (h) Sign in / account | 1 (account icon) | Sign-in page with the e-mail field | — |
| (i) Home from a deep page | 1 (Home tab) | Home | — |

Also found and fixed during the pass: the back label was cut to one letter (a website rule set its width), the
collapsing title overlapped the back label, "Databases" appeared twice on its tab, body text at 13–15 points (now 16
for running text), small targets (segmented switch 40, explorer buttons 42, fields 39–43, folded rows 41, link-buttons
16–24).

Still under 44 points (dense data views, as on the website, accepted in the UX review of the same day): the country
and record lists of the Hub pages, chart segments, table header links, filter checkboxes and the report form's radio
buttons (their whole label row is tappable), two inline links on Contact. Long pages: the matrix and the record lists
sit below the website's introductions; reachable in three taps, but a scroll of one to three screens.

## Checks

- `PUBLIC_FEATURE_PROFILE=launch npm run build:app` and `…=prelaunch npm run build:app`: check-public-build and
  check-no-internal pass (and check-direction-words, seo-check on the app build).
- `PUBLIC_FEATURE_PROFILE=launch npm run build` and `…=prelaunch npm run build` (website, then app): all checks pass
  (check-no-internal, check-public-build, check-direction-words, seo-check 0 errors; one standing warning:
  record eligibility not cross-checked without the API).
- Sweep at 390 × 844 and 360 × 780, 36 pages (five tabs and deep pages): no page errors or console errors (other than
  the preview bundle's missing service-worker file), no sideways scroll, the right tab lit, app bar only (no website
  header or footer). Menu sheet: opens, focus stays inside (Tab and Shift+Tab), Escape closes, focus returns to ⋯,
  a tap outside closes, links work. Account button opens sign-in.
- Website unchanged: a website build with and without this work is byte-identical except `/app/more/` (an app-only page
  that the website build removes). Screenshots of Home, Research, Databases, Observatories and News at 1440 and 390,
  live bundle against the new one: identical at 390; at 1440 only the menu's last item differs ("aipolicy" →
  "About", the owner's separate change of the same day); Home differs by the owner's separate hero changes.
