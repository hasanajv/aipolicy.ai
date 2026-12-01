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

## The rule — version `top5-v1 (1 Dec 2026)`

A **candidate** is a clustered story still open in the newsroom (discovered or assessed) that passed the existing rule filters
and the pre-score of `stages.ts`, with at least one report in the last 36 hours. aipolicy's own Intelligence Hub entries are
not candidates. Stories below the pre-score are read only to count further sources of the same event; they are never picked
on their own.

**Same event (no AI).** Before scoring, stories the clustering kept apart are merged when they share an address, their
headlines overlap ≥ 0.4, or they share two headline words and ≥ 0.3 of all headline and description words (at least four).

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

**Order:** points, then independent sources, then the newest report, then the story id. At most five.

A change to any number or list above is a new rule version (`DIGEST_RULE_VERSION`), recorded on each day's digest.

## Review preview (never production)

```
cd api && npm run news:digest-preview-export -- --out /scratch/digest-preview.json
cd site && PUBLIC_NEWS_DIGEST_REVIEW_PREVIEW=1 NEWS_DIGEST_REVIEW_PREVIEW_FILE=/scratch/digest-preview.json npx astro build --outDir /scratch/site-preview
```

The news page then shows the day's selection before approval, labelled "Review preview — selected by the rules, not yet
approved or published" (and the page is noindex). The public API never serves an unapproved day.

## First real run (scratch copy of the database, 1 Dec 2026)

157 active news sources read (robots.txt honoured): 117 answered, 36 errors, 3 refused by robots.txt, 1 too large; 1,627
new items, of which most were older than 72 hours. 33 candidate stories from 25 sources. Picked: Anthropic delays its next
model (TechCrunch, also The National); IAPP on privacy law governing AI agents; MIT Technology Review on AI and a maths
problem; Euronews on the EU envoy's AI strategy; Al Jazeera on AI-enabled cyberattacks in Canada. Manual judgement: 5 of 5
are AI news, 4 of 5 are about AI policy or governance (the maths story is research news). Known limit: three reports of
Anthropic's encryption finding were not recognised as one event (different headline words), so it did not collect the
sources it deserved.

## Owner decisions needed

1. The wording on the news page (DRAFT, `docs/WORDING-PACK-NEWS-PUBLICATIONS.md`).
2. Whether the rule should favour policy and governance more strongly over general AI news (today: +6 governance signal).
3. Auto-publish stays off unless you switch it on.
