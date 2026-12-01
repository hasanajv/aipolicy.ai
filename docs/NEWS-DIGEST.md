# AI Policy News — the daily top AI stories without AI

Owner, 1 Dec 2026: "the news needs to be crawled as they previously were, with 5 top global ai news per day. as planned
before." AI stays off until the owner says "switch AI on", so the daily window cannot write articles. This digest lists the
day's five most important AI stories, chosen by a written rule, with the publishers' own words.

Code: `api/src/news/digest.ts` (rule, build, approval, public shapes), called from `api/src/news/window.ts` (step 1b, every
day, whether AI is on or off). Migration `340_news_daily_digest.sql`. Public: `GET /v1/news/digest[?day=]`,
`GET /v1/news/digests`; site `/news/` (main daily feed while no article is published) and `/news/digest/` (by day); the app's
AI News tab (Top). Admin: **AI Policy News → Daily runs** (`/admin/api/news/daily-runs/digest…`). Tests:
`api/test/news-digest.test.ts`.

## In plain words

- The crawler keeps reading the news sources all day and groups reports of the same event (no AI, as before).
- Once a day, in the daily window, aipolicy picks **up to five** stories by the rule below. Five is a ceiling: fewer when
  fewer qualify, and the reason is recorded.
- Each story shows the **publisher's own headline**, the **publisher's own short description** from its feed (only when the
  feed gives one; never written by aipolicy, never by AI), the source, the date, the link to the original and "Also
  reported by N sources" with their links.
- **Nothing is public until an editor approves the day** ("Approve today's five", or reject single items with a reason).
  Auto-publish exists but is **off**; only a Super Administrator can switch it on.
- Each item keeps its newsroom story, so the same five can become full articles once AI is switched on.

## The rule — version `top5-v2 (1 Dec 2026)`

Changes from `top5-v1` (lead decisions of 1 Dec 2026): an **AI-policy gate with fallback** and a **better no-AI
same-event merge** (both below). `top5-v1` is kept in the history of days built with it.

A **candidate** is a clustered story still open in the newsroom (discovered or assessed) that passed the existing rule filters
and the pre-score of `stages.ts`, with at least one report in the last 36 hours. aipolicy's own Intelligence Hub entries are
not candidates. Stories below the pre-score are read only to count further sources of the same event; they are never picked
on their own.

**Same event (no AI).** Before scoring, stories the clustering kept apart are merged (in connected groups, so the result
does not depend on reading order) when:
- they share an address; or
- within 48 hours, they share a **name** (an organisation, person or product, read from sentence-case headlines and from
  descriptions, never from Title Case Headlines; very common words and places such as AI, US, EU, China are not names)
  **and two key terms** (words of five letters or more, stop words removed, crudely stemmed), one of them in both headlines; or
- their headlines overlap ≥ 0.6 (the crawler's own rule); or
- their headlines' key terms have a Jaccard index ≥ 0.35 with at least three shared.

**AI-policy gate (with fallback).** A story is about AI policy or governance when a headline names a rule, a public actor
or a governance subject (governance signal of `stages.ts`, policy topics of `classify.ts`, or the terms in
`POLICY_TERMS`: policy, rules, laws, government, minister, regulator, parliament, court, envoy, treaty, export controls,
privacy, copyright, lawsuit, election…), when its descriptions name at least two different such terms, or when an
official body is among its sources. Policy stories fill the five first, in the order below; a **general AI story is used
only when fewer than five policy stories qualify**, and it is marked "general AI (filler)" on the Daily runs page.

**Points.**

| Rule | Points |
|---|---|
| Independent sources (not the announcing company) | 4 each, at most 5 counted |
| Best source tier (source register) | tier 1: 6 · tier 2: 4 · other: 2; +3 when a government, regulator, parliament, court, multilateral or standards body is among the sources |
| Governance signal (law, regulator, court, treaty… in the languages of `stages.ts`) | +6 |
| Policy topics of `classify.ts` (legislation, enforcement, guidance, standards, rights) | +2 each, at most +6 |
| Other subject signals (research, society, investment) | +1 each, at most +3 |
| An AI term in a headline itself | +4 |
| Newest report | under 12 h: +4 · under 24 h: +2 · under 36 h: 0 |

**Set aside, with the reason counted:** below the pre-score; only the announcing company reported it; not about AI (no AI
term of `classify.ts` in any headline or description); a routine administrative notice (information collections, meeting
notices, systems of records) or a protocol release (a minister attends, visits, congratulates); older than 36 hours; fewer
than **12** points; it repeats a story listed in an earlier digest, or published, in review or rejected in the newsroom, in
the last **60 days** (same address or headlines overlapping ≥ 0.6); the same event as a story already picked.

**Order:** AI-policy stories first; within each group, points, then independent sources, then the newest report, then the story id. At most five.

A change to any number or list above is a new rule version (`DIGEST_RULE_VERSION`), recorded on each day's digest.

## Review preview (never production)

```
cd api && npm run news:digest-preview-export -- --out /scratch/digest-preview.json
cd site && PUBLIC_NEWS_DIGEST_REVIEW_PREVIEW=1 NEWS_DIGEST_REVIEW_PREVIEW_FILE=/scratch/digest-preview.json npx astro build --outDir /scratch/site-preview
```

The news page then shows the day's selection before approval, labelled "Review preview — selected by the rules, not yet
approved or published" (and the page is noindex). The public API never serves an unapproved day.

## Design preview of the article pages (never production)

Owner, 1 Dec 2026: "produce 5–6 news just for the sake of design; when the AI API is activated I will generate 5 a day."

```
cd site && PUBLIC_FEATURE_PROFILE=launch PUBLIC_NEWS_DESIGN_PREVIEW=1 npx astro build --outDir /scratch/news-design-preview
node scripts/check-public-build.mjs /scratch/news-design-preview --design-preview
```

The news front page, section and region pages, the article pages and the Daily Briefing are then built with six sample
articles (`site/src/content/news-design-preview.json`, read only by `site/src/lib/news-design-preview.js`): real stories of
30 Nov – 1 Dec 2026, written from the publishers' own pages (robots.txt respected, quotations verbatim, no publisher
image). Every sample carries the banner "Design preview — sample article written from the source for layout; aipolicy's own
articles start when AI writing is switched on" (DRAFT wording) and is noindex. The samples are in no database and no API
answer; a page uses them only where the API has no article, so real articles replace them. Without the flag the file is
not read, and `check-public-build.mjs` fails any build that carries a sample or was made with the flag (unless it is
declared with `--design-preview`).

## Real runs (scratch copies of the database, 1 Dec 2026)

Crawl: 157 active news sources read (robots.txt honoured): 117 answered, 36 errors, 3 refused by robots.txt, 1 too large;
about 1,630 items read, of which 320 were published in the last ten days (the rest are older entries still in the feeds).

**top5-v1** (first run): Anthropic delays its next model (TechCrunch, also The National); IAPP on privacy law and AI
agents; MIT Technology Review on AI and a maths problem; Euronews on the EU envoy; Al Jazeera on AI-enabled cyberattacks in
Canada. 5 of 5 AI news, 4 of 5 about policy; the three reports of Anthropic's encryption finding were not merged.

**top5-v2** (second crawl, 36 candidate stories from 26 sources): 1 Anthropic delays its next model as Amodei calls for
laws (TechCrunch, also The National); 2 IAPP: privacy law, not AI law, will govern AI agents; 3 Euronews: the EU envoy's
AI strategy; 4 TechCrunch: Google backtracks on its AI training policy; 5 **general AI (filler)**: Anthropic's method to
break post-quantum encryption (Al Jazeera, also RNZ and ABC News Australia). The maths story is no longer used, because
only four policy stories qualified and the encryption story scored higher among the general ones. Manual judgement: 4 of 4
policy items correct; the filler is correctly labelled.

**Merge measurement** (all pairs of the 320 recent items from different sources, published within 48 hours of each other:
23,165 pairs):

| Rule set | Merged pairs | False merges (all checked by hand) | Missed merges noticed |
|---|---|---|---|
| top5-v1 headline rules | 30 | 15 of 25 headline-rule merges (evergreen blog and institute pages, Nvidia/Huang stories of different events) | the Anthropic encryption reports |
| top5-v2 | 10 | 3 (two "Global Dialogue on AI Governance" pages, two "Future of Work" pages: standing pages, not news) | Nvidia board reinstates Jensen Huang ↔ several "Huang's return" stories; Nvidia's export-control compliance ↔ "Nvidia tightens chip controls"; OECD incident entry on Anthropic cryptanalysis ↔ the encryption reports; OECD entry on Google's policy change ↔ "Google backtracks" |

Every merge was checked (fewer than 20 merges in total, so the spot check covers all of them). The encryption reports
(RNZ, Al Jazeera, ABC) now merge into one story; that case is a regression test (`news-digest.test.ts`, real headlines).
v2 misses a few stories written with different words for the same event (synonyms: "reinstates" / "return"); it does not
over-merge news items.

## Owner decisions needed

1. The wording on the news page (DRAFT, `docs/WORDING-PACK-NEWS-PUBLICATIONS.md`).
2. (Decided by the lead, 1 Dec 2026: AI-policy stories first; general AI only as labelled filler — top5-v2.)
3. Auto-publish stays off unless you switch it on.
