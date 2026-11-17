# UX audit — navigation, homepage and heroes (November 2026)

> **Status, 17 November 2026:** a historical report. The header, footer and home page it describes as the "after" state
> were later reverted outside the Intelligence Hub to the earlier design (header: Home · Services · Alignment · About ·
> Contact; footer: Initiative · Resources · Newsletter). Where this report says "Institute" it names a footer column of
> that reverted design, not aipolicy, which describes itself as a Swiss-based research project.

Scope: every public page in `site/src/pages` (not `/app/*`). Done on the built site
(`astro build`, then Chromium at 1440 px and 375 px) on 17 November 2026, before any change.
Screenshots of the "before" state were taken at both widths; the "after" state is described at the end.

**The hero rule used here:** a hero holds at most **four text elements** — ideally one headline, one short
supporting line and one or two actions. Eyebrows, badges, statistics, back links, notes and second paragraphs all
count. Search forms and section navigation are functional controls and are not counted. The rule is written down in
`docs/DESIGN-SYSTEM.md`.

## Main findings

1. **The navigation did not name the product.** The header offered Home · Services · Alignment · About · Contact and
   a red "AI Policy News" button. Research, the Intelligence Hub and the Registry were one hover away under
   "Services"; the Weekly was only reachable from the footer; there was no search entry. A first-time visitor could
   not see what the platform consists of.
2. **The account icon led nowhere useful** and looked like a decoration (36 px, below the 44 px touch target).
3. **The home hero carried eleven text elements** (eyebrow, rotating headline, long paragraph, two buttons, three
   statistics with labels, a scope footnote) plus a phone mock-up with two more buttons and two floating cards. On a
   375 px screen the first screen showed the eyebrow, the headline and half a paragraph; the first action was below
   the fold and the hero alone was about 2,300 px tall.
4. **The home page explained four "arms" but not News or the Weekly,** and nothing on it was live: no latest
   article, no Hub development, no newsletter edition. Three sections out of four were promotional framing
   (arms row, case carousel, sector grid). The sector grid repeated what the Registry and Report pages say.
5. **The named case studies were shown one at a time in an auto-rotating carousel.** Only one source was visible at
   any moment, and the full summaries (which carry the "allegations are untested" wording) were never shown.
6. **Arm pages (Research, Intelligence Hub, Registry, Advisory) opened with six text elements**: a back link, a
   number badge, a kicker, the headline, a 50–70 word paragraph and a button. The Intelligence Hub landing page's
   only action was "Request Hub access" although the Hub's public pages exist.
7. **"Four arms" and "five pillars" are two different counts.** Registry, Research, Intelligence Hub and Advisory
   are the project's arms; the public platform has five pillars (Research, Intelligence Hub, Registry, News,
   Weekly) plus Advisory. Both are true, but the site never explained the second one.
8. **Mobile:** no horizontal scrolling was found on any page at 375 px. The old mobile menu worked (focus moved in,
   Escape closed it) but listed the same five items and hid the pillars in a sub-list with 30 px rows.
9. **Footer:** two long columns ("Initiative", nine links; "Resources", nine links) with no grouping by pillar;
   link rows were 24 px tall on phones.

## Page by page

Legend — Purpose: is it clear in five seconds? Order: is the information order logical? Excess: unnecessary content?
CTA: are the calls to action clear? Mobile: does it work at 375 px? Linked: is it connected to the rest?
Hero = number of text elements in the hero **before** the redesign.

| Page | Purpose | Order | Excess | CTA | Mobile | Linked | Hero (before) | Rule |
|---|---|---|---|---|---|---|---|---|
| `/` Home | Unclear: slogan, not a description | Hero → arms → cases → sectors; nothing live | Statistics, footnote, phone mock-up, sector grid | Two buttons, plus two more under the phone | Very long hero; action below the fold | No News, no Weekly | 11 (+ phone buttons) | **breaks** |
| `/about/` | Clear | Good | Statistics inside the hero | None in the hero | Fine | Links to the four arms only | 12 (eyebrow, headline, paragraph, 3 statistics with labels, 4 arm rows) | **breaks** |
| `/research/` | Clear | Good; experiments directly under the hero | Number badge, kicker | One | Fine | Experiments, contact | 6 (back link, number, kicker, headline, paragraph, button) | **breaks** |
| `/intelligence-hub/` | Clear | Landing page describes a product whose pages already exist | Number badge, kicker | "Request Hub access" only; no way into the Hub | Fine | Weak: no link to the overview in the hero | 6 | **breaks** |
| `/registry/` | Clear | Good | Number badge, kicker | One (report) | Fine | Report form, methodology | 6 | **breaks** |
| `/advisory/` | Clear | Good | Number badge, kicker | One | Fine | Contact | 6 | **breaks** |
| `/alignment/` | Clear but slow: the headline is followed by two paragraphs and a note | Good after the hero | Second paragraph and the stage-of-work note belong in the body | Two | Long first screen | Arms, methodology | 13 (eyebrow, headline, 2 paragraphs, note label + note, 2 actions, 5-part panel) | **breaks** |
| `/report-bias/` | Clear | The sample "Registry pulse" sits above the page headline on step 1 | Eyebrow and two badges above the headline | Form | Fine | Registry, status page | 5 (eyebrow, 2 badges, headline, paragraph) + pulse above | **breaks** |
| `/changelog/` | Clear | Good | Eyebrow | Two text links | Fine | Registry, data request | 5 | **breaks** |
| `/get-app/` | Clear | Good | Eyebrow, benefit line | One | Fine | — | 6 | **breaks** |
| `/404` | Clear | Good | Eyebrow, third button | Three buttons | Fine | Home, services, contact; no search | 6 | **breaks** |
| `/contact/` | Clear | Good | Eyebrow | Form | Fine | Report form | 3 (eyebrow, headline, paragraph) | ok |
| `/services/` | Clear | Good | — | Cards below | Fine | Arms | 2 | ok |
| `/methodology/` | Clear | Good | — | In-text links | Fine | Changelog | 4 | ok (at the limit) |
| `/press/` | Clear | Good | — | E-mail link | Fine | — | 3 | ok |
| `/in-the-news/` | Clear; empty state is honest | Good | — | — | Fine | — | 3 | ok |
| `/privacy/` | Clear | Good | — | — | Fine | Data request | 4 | ok (at the limit) |
| `/data-request/` | Clear | Good | — | One | Fine | Privacy, changelog | 3 | ok |
| `/imprint/` | Clear | Good | — | — | Fine | — | 3 | ok |
| `/experiments/` and `/experiments/preview|protocol|results/` | Clear | Good | — | Study cards | Fine | Research | 3 | ok |
| `/news/` and `/news/…` (article, section, region, briefing, search, bookmarks) | Clear: own masthead | Good | — | Article links | Fine | Was only reachable through the red header button | masthead (name + tagline); page heads 1–3 | ok |
| `/newsroom/`, `/newsroom/story/` | Legacy addresses of News | — | — | — | Fine | — | 0 | ok |
| `/newsletter/` | Clear | Good | — | Sign-up beside the archive | Fine | Was reachable from the footer only | 3 (name, tagline, intro) | ok |
| `/newsletter/edition|preferences|confirm|unsubscribe/` | Clear, single-task pages | Good | — | One each | Fine | Archive | 2–3 | ok |
| `/intelligence-hub/overview/` and the 17 other Hub pages (countries, country profile, regulations, policies, institutions, institution, developments, implementation, international, sectors, sector, compare, calendar, atlas, reports, ask, search, record, methodology) | Clear | Good; shared frame | — | Search + section navigation | Section navigation scrolls sideways inside its own bar (page itself does not) | Good inside the Hub; weak from the rest of the site | 3 (eyebrow with "In development", headline, lede) + search and section navigation | ok |
| `/registry/delete/`, `/report-bias/status/` | Clear, single-task pages | Good | — | One form | Fine | Registry | 3–4 | ok |
| `/auth/`, `/account/`, `/search/`, `/research/library/`, `/research/output/` | Being rebuilt by colleagues in parallel | — | — | — | — | Now linked from the header and footer | not audited | — |

**Pages that broke the hero rule before the redesign (11):** Home, About, Research, Intelligence Hub, Registry,
Advisory, Alignment, Report bias, Changelog, Get the app, 404.

## What was changed

- **Navigation.** One header on every page: Research · Intelligence Hub · Registry · News · Weekly, then About and
  Advisory in a quieter group, a search entry (`/search/`), an account entry (`/auth/`) and "Report AI bias". The
  current item is derived from the URL. Below 1,120 px the items move into a full-height menu with 60 px rows, a
  one-line description of each pillar, focus management, Escape to close and `aria-expanded`.
- **Footer.** Platform (the five pillars, Advisory, Search) · Institute · Take part · AIPolicy Weekly sign-up
  (form logic unchanged) · legal row.
- **Home.** Hero reduced to one headline, one sentence and two actions. Then: the five pillars as one connected
  sequence; latest News, latest Hub developments and the newest Weekly edition (filled from the API, with the
  sections' own empty wording otherwise) with a sign-up; the call to report bias; all eleven named cases with their
  sources and the standing note (four shown, seven behind one disclosure, full summaries available); the app.
  Removed from the home page: the statistics row, the rotating headline word, the phone mock-up in the hero, the
  auto-rotating case carousel and the sector grid.
- **Heroes.** All eleven pages above now have at most four text elements. Displaced content was moved into the
  page body, not deleted: the arm pages' kicker and full introduction now open the body; About's figures sit with
  the four arms; Alignment's remit, stage-of-work note and "gap we measure" panel follow the hero unchanged.

## After

| Page | Hero before | Hero after |
|---|---|---|
| Home | 11 | 4 |
| About | 12 | 4 |
| Research | 6 | 4 |
| Intelligence Hub | 6 | 4 |
| Registry | 6 | 4 |
| Advisory | 6 | 4 |
| Alignment | 13 | 4 |
| Report bias | 5 | 2 |
| Changelog | 5 | 4 |
| Get the app | 6 | 4 |
| 404 | 6 | 4 |

No public page breaks the rule after the redesign (checked in the browser at both widths; see the verification
script's `data-hero` count).

## Left open (recommendations, not done)

1. **Report bias:** on step 1 the sample "Registry pulse" still sits above the page headline. It should follow the
   headline or move beside the form. Not changed here because the same component is the app's AI Bias tab.
2. **"Four arms" vs "five pillars":** Services, About and Alignment still speak of four arms. The home page now
   explains the five pillars and where Advisory sits; a single sentence on Services linking the two counts would help.
3. **Intelligence Hub landing page vs Hub overview:** `/intelligence-hub/` (the description) and
   `/intelligence-hub/overview/` (the product) are two entry points. The landing hero now links straight to the
   overview; merging the two pages would be cleaner.
4. **`HomePage.jsx` and `HeroPhone.astro`** are no longer used by the website home page (the app promotion now uses
   `AppPromo.astro`, as on `/get-app/`). They were left in place and can be deleted once the owner agrees.
5. **Inline styles:** most static pages still style their heroes inline. Only the heroes changed here use
   `src/styles/page-hero.css`; the rest can move over when those pages are next edited.
