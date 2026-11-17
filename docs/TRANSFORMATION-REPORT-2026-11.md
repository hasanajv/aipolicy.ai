# AIPolicy platform transformation: delivery report (17 November 2026)

Status words used below: **Done and tested** · **Done, not fully tested** · **Partly done** · **Proposed, not done**.

Checkpoint: everything as it stood before this work is commit `a6a3c69` on GitHub (`main`). This work is in the working
tree on branch `transformation` and has not been pushed.

## 1. Executive assessment

**Starting point.** The audit found that most of what the brief describes already existed and worked: the Intelligence
Hub (records, institutions, timelines, comparison, evidence, review queue, crawler with change detection), AIPolicy News
(sourced, AI-assisted, checked, approved), AIPolicy Weekly (selection from four modules, confidentiality checks,
version-bound approval), the admin centre (crawl control, pipeline, AI costs, editorial desks, roles, audit log) and the
security work from the code review.

**Main weaknesses found.**
- The public site did not name its pillars: navigation was "Home · Services · Alignment · About · Contact"; the home page
  showed nothing live and did not mention News or the Weekly. Eleven pages had overloaded heroes (up to 13 text elements).
- No search across the platform; no public research library; the login page was a non-working design.
- The Hub had the machinery but almost no data; the country database researched on 16 November was outside the platform.
- Four database tables were left over from retired modules.

**Most important improvements.** Navigation and home page rebuilt around five pillars; platform-wide search; a public
research library with an editorial publish step; free reader accounts with saved items and e-mail updates; the country
database imported into the Hub review queue (538 proposals, nothing published); a labelled demonstration that shows every
module populated.

## 2. Technical architecture

- **Kept:** Astro + Preact site (also the phone app), Hono + Postgres API, Preact admin, one job queue, one AI layer.
  No new services, frameworks or dependencies.
- **Simplified:** four unused tables dropped (only when empty); duplicated hero styles moved into one stylesheet.
- **Improved:** search and the research library reuse the Hub's and newsroom's own public filters, so one rule decides
  what is public everywhere.
- **Added:** `routes/search.ts`, `routes/account.ts`, `account/alerts.ts`, `intel/snapshot.ts`, research library routes,
  migrations 025–027, `scripts/seed-demo.mts`.

## 3. Public website — Done and tested (Chromium, 1440px and 375px)

- Navigation: Research · Intelligence Hub · Registry · News · Weekly, with About and Advisory secondary, search and
  account entries; accessible mobile menu (focus trap, Escape, 44px targets).
- Home page: one headline, one line, two actions; "five pillars, built as one chain"; live blocks for news, Hub
  developments and the newest Weekly; the report call; all 11 case studies with sources and the standing note.
- Heroes: eleven pages cut to at most four text elements (see `docs/UX-AUDIT-2026-11.md`); design rules in
  `docs/DESIGN-SYSTEM.md`.
- New pages: `/search/`, `/research/library/`, `/research/output/`, `/auth/`, `/account/`.
- Wording: changed under the owner's "full freedom" decision, within the content rules; Changelog entry v1.9.0 lists it.

## 4. Research — Done and tested (API tests, browser); admin editor Done, not fully tested (not clicked through)

Public library of research outputs with type, topic, country and year filters; detail pages with abstract, findings,
DOI and original link when recorded, a separate box for AI-assisted summaries, related research and related Hub records.
An output appears only when it is classified public AND an admin has published it. "Peer-reviewed" appears only when
that is the recorded status.

## 5. Intelligence Hub

- **Snapshot import — Done and tested** (PGlite and real Postgres): 389 record proposals and 149 institution proposals,
  all pending, flagged "from the 2026-11 research snapshot, not verified against the primary text"; a bill can never map
  to an in-force status; re-import creates nothing. Editors filter the queue by "Research snapshot".
- **Country profile ↔ news — Done, not fully tested** (API-tested; seen populated in the demonstration).
- **Registry ↔ Hub cross-references — Done.**
- **Not done:** the 646 international membership records (who signed what) have no proposal type yet, so they are not in
  the Hub; milestones are not created from the snapshot's free-text application dates.

## 6. Registry — unchanged in scope (owner's decision)

It remains the AI bias incident registry. The directory of institutions and instruments lives in the Hub; each page now
says so in one line.

## 7. AIPolicy News — unchanged this round (rebuilt and reviewed earlier)

News results now appear in platform search and on country profiles.

## 8. Newsletter — unchanged this round

The newest sent edition now appears on the home page; editions are searchable.

## 9. Administration

Research outputs gained library fields and a publish step (admin only, audited). The Hub review queue gained the
snapshot filter and a sources panel. Reader accounts are separate from staff accounts and cannot reach the admin.
**Proposed, not done:** a reader-accounts screen in the admin (counts, deletion requests); finer staff roles than the
existing four.

## 10. Security and performance

- Reader accounts: no passwords; single-use 15-minute links; only hashes of tokens stored; e-mail stored encrypted; same
  answer for known and unknown addresses; rate limits; account deletion erases everything; tested that a reader session
  never authenticates against the admin.
- The page-view counter no longer sees the one-time sign-in link.
- **Remaining risks:** the reader session token is kept in the browser's local storage (needed because the site, API and
  app are on different origins; the strict content-security policy is the protection); sessions last 60 days with no
  "sign out everywhere"; search computes full-text on the fly (fine at launch volumes, needs an index later).

## 11. Testing

- API: 151 automated tests in 20 files pass (38 new: search 8, accounts 13, research library 7, snapshot import 10);
  type check clean with unused-code detection.
- Migrations 025–027 and the snapshot import run on real PostgreSQL 16 over TLS as a non-superuser.
- Full production build of website + app + admin passes.
- Demonstration: 29 page checks (22 desktop, 7 phone): one h1 each, no horizontal overflow, no errors.
- **Not tested:** the app on a real phone; real e-mail delivery; browsers other than Chromium; the admin research editor
  by hand.

## 12. Outstanding work and decisions

- Verify the 538 snapshot proposals against primary texts (editor work, in the review queue).
- Privacy page: paste the reader-accounts section from `docs/ACCOUNT-PRIVACY-NOTE.md` (seven open points there).
- Confirm the new wording (home hero, pillar descriptions, sign-up note, cross-reference lines).
- Services, About and Alignment still say "four arms"; the home page explains five pillars.
- Spam protection widget for the forms (still not built); paid plans (not built, by decision).
- Analytics beyond the existing Hub charts (topic monitoring, policy diffusion): proposed, not done.

## How to see it populated

```
cd api && DEMO_SEED=1 DATABASE_URL=pglite://<empty folder> npx tsx scripts/seed-demo.mts [--copy-from <folder with real news>]
```
then build the site with `PUBLIC_DEMO=1` so every page carries the demonstration notice. The script refuses to run on
anything but a local demonstration database.
