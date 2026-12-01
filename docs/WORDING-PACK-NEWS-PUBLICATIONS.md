# Wording pack — News & Publications: two front pages, one switch; the daily top AI stories (DRAFT)

1 Dec 2026. Owner request: "in the news and publications, actually I do not see the real published news page anymore as it
was before. that must appear again, but it should also maybe be two pages where this publication format exists and the news
exists, too." Concept approved: one arm, two front pages, one switch. Owner scope the same day: "5 top global ai news per
day" (without AI while AI is off; docs/NEWS-DIGEST.md). Every string below is **DRAFT** and not published before approval.
Files: `site/src/content/news/news-publications.json`, `site/src/content/arms/publications.json`.

## Links (no wording change)

| Where | Old | New |
|---|---|---|
| Main menu "News & Publications" | /publications/ | /news/ |
| Footer, Initiative column "News & Publications" | /publications/ | /news/ |
| Arm cards: five-arms.json, services.json, arms/registry.json, home.json (×2), about.json, architecture.json | /publications/ | /news/ |
| App More page "News & Publications" | /publications/ | /app/news/ |
| App AI News tab: link "News & Publications →" under the sign-up | shown | removed (the switch at the top replaces it) |

## Shared masthead (new; `news-publications.json` masthead)

| Key | New |
|---|---|
| label / brand + title | aipolicy News & Publications |
| news | News |
| publications | Publications |

## News page: "From our publications" rail (new; `news-publications.json` rail)

| Key | New |
|---|---|
| title | From our publications |
| issue | aipolicy monthly |
| issueNone | No issue has been published yet. |
| read | Read |
| report | Latest report or brief |
| reportNone | No report or brief has been published yet. |
| all | All publications |

## News page: the day's top AI stories (new; `news-publications.json` digest)

| Key | New |
|---|---|
| title | Today’s top AI stories |
| titleDay | Top AI stories |
| note | Selected by aipolicy from {n} sources by written rules, without AI. The headlines and summaries are the publishers’ own; follow the link to read the original. |
| source | Read at {source} |
| also / alsoOne | Also reported by {n} sources / Also reported by 1 source |
| noSummary | The publisher gave no summary. |
| archive | Earlier days |
| archiveTitle | Top AI stories by day |
| archiveIntro | Every day’s top AI stories as aipolicy selected and published them, newest first. The headlines and summaries are the publishers’ own. |
| archiveNone | No day’s top stories have been published yet. |
| method | How they are chosen: once a day, from the reports the aipolicy news crawler collected, by how many independent sources reported a story, the standing of those sources, its relevance to AI policy and governance, and how recent it is. Stories already listed in the last 60 days are not listed again. No AI is used; an editor approves every day before it is published. |
| previewLabel (review preview builds only) | Review preview — selected by the rules, not yet approved or published. Not visible to the public. |

## Empty states point to something that works (usability review, fix 10; `news-publications.json` next)

Shown under "No articles have been published yet.", "No briefing has been published yet…", the empty aipolicy monthly
archive and cover, and the empty list of days. Approved empty-state texts are unchanged; only this line is added.

| Key | New |
|---|---|
| title | Meanwhile: |
| digest | the day’s top AI stories (→ /news/digest/) |
| hub | global AI developments in the Intelligence Hub (→ /intelligence-hub/developments/) |
| news | aipolicy News (→ /news/; on the empty list of days; renamed by the owner, 1 Dec 2026, see below) |

## Admin label (not public)

"general AI (filler)" and "AI policy" on each digest item, Daily runs page (rule top5-v2).

## Publications page (`arms/publications.json`, old → new)

| Key | Old | New |
|---|---|---|
| pageTitle | AI Policy News and Publications — aipolicy | Publications — aipolicy News & Publications |
| description | Daily AI policy news, aipolicy Monthly with its archive and free e-mail sign-up, and aipolicy's reports and briefs, in one place. | aipolicy monthly, issue by issue, and aipolicy’s reports and briefs. The daily AI policy news is on the news page. |
| kicker | News & Publications | (removed; the masthead carries the arm name) |
| title | News, the monthly briefing and reports. | Publications |
| lede | What aipolicy publishes to read, in three places: daily AI policy news, aipolicy Monthly, and reports and briefs. | What aipolicy publishes to read at length: aipolicy monthly, issue by issue, and reports and briefs. |
| news.title / news.open / news.latest | Daily AI news / Open AI Policy News / Latest articles | (removed: the news is on the news page) → latestNews.title "Latest news", latestNews.all "All news" |
| monthly.title / monthly.latest | aipolicy Monthly / Latest edition | (removed) → issue.kicker "Latest issue" |
| monthly.free | Free by e-mail, once a month. | issue.free (unchanged text) |
| — | — | issue.mark "monthly" (on the cover, after the aipolicy name) |
| — | — | issue.contents "In this issue" |
| — | — | issue.read "Read this issue" |
| — | — | issue.subscribe "Subscribe to aipolicy" (owner's words) |
| — | — | issue.pdf "PDF" |
| — | — | archive.title "Earlier issues"; archive.label "Issues of aipolicy monthly by month" |
| — | — | whatChanged.title "What changed this month"; whatChanged.text "The month’s changes to aipolicy’s records, in one place." (shown only once the page /what-changed/ exists; not shown today) |
| reports.title | Reports and briefs | Reports and briefs (unchanged) |

Approved labels reused unchanged: aipolicy News empty and offline texts (news/ui.json), the archive's "No editions
published yet." / "The first edition will appear here once it has been sent to subscribers." / "All editions" / "No."
(weekly/ui.json), the one sign-up box (monthly.json), Research library and Research reports titles and ledes.

## Publication name: "aipolicy News" (APPROVED — owner, 1 Dec 2026; not DRAFT)

Owner instruction of 1 Dec 2026: the news publication's name becomes "aipolicy News", written with the aipolicy
wordmark ("ai" in red), so it reads as the platform's own news, like the strip "aipolicy News & Publications". Owner
addition the same day ("also that title"): the label on article cover cards and the browser, Open Graph and Twitter
titles of the news pages. Decision: docs/architecture/DECISIONS.md, "News publication named 'aipolicy News'".

| Where | Old | New |
|---|---|---|
| /news/ masthead (`news/ui.json` name; brand span via src/middleware.js) | AI Policy News | aipolicy News ("ai" red, masthead size; tagline unchanged) |
| Cover card label (no-image cover, front page and article pages; `parts.jsx`, brandify) | AI POLICY NEWS (muted caps) | aipolicy News (ink, "ai" red, not capitalised) |
| Page kicker on briefing, section and digest pages | AI POLICY NEWS (red caps) | aipolicy News (ink, "ai" red) |
| Page titles, og:title, twitter:title | "… — AI Policy News"; /news/ "AI Policy News — aipolicy" | "… — aipolicy News"; /news/ "aipolicy News" |
| OG image of a page whose title starts with the name | AI Policy News | aipolicy News ("ai" red) |
| Every other public use of the name: news/ui.json (search label, description, empty note, back link, byline, disclosures, search intro, redirect), news-publications.json next.news, navigation, app More page, search, hub country note, account topic group, corrections labels, monthly archive intro, architecture paths, news top-five methodology, push notification fallback title | AI Policy News | aipolicy News |
| API: RSS feed title, Google News sitemap publication name, alert e-mail section, monthly edition intro and news-section kicker (e-mail HTML with the red "ai"), image credit, OpenAPI dataset name, admin labels, default AI prompts | AI Policy News | aipolicy News |

Not changed: changelog entries, corrections history, past newsletter editions, database migrations (historical); the
generic phrase "AI policy news" where it names the topic.

