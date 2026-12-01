# Competitor check — 1 Dec 2026

## Competitor check: none of the six claims is safe as "only we do this"

Each single feature exists somewhere. What I did not find on any platform is the combination: clause-level coding with article and quotation against one fixed question list, a recorded person-approval step, a public corrections history, and incidents, registers and AI monitoring in one system.

Files (no repo edited):
- /tmp/claude-0/-home-user-aipolicy-ai/f7e7793b-d6d6-5cd2-b4c4-a4a8f9e3c5f6/scratchpad/competitor-check/report.md
- /tmp/claude-0/-home-user-aipolicy-ai/f7e7793b-d6d6-5cd2-b4c4-a4a8f9e3c5f6/scratchpad/competitor-check/matrix.csv (25 platforms, 20 dimensions, yes/partly/no/unknown with evidence and URLs)

### Two competitors not on the list change the picture
- **regulations.ai** (Smitteck GmbH, Zurich):
  - 1,186 instruments across 109 jurisdictions.
  - Article-by-article breakdowns for 22 laws (185 articles): "Where we hold the official text, each provision is quoted from it." 21 of the 22 are labelled AI-generated.
  - Three hand-curated side-by-side comparisons, in paraphrase with article numbers.
  - An enforcement tracker of about 302 actions, "each linking to its official source and the AI rules behind it".
  - Company positions and a Seoul-promises table (12 published, 2 partial, 6 nothing).
  - Its data bundle states "No entry in this bundle claims human review". Content is all rights reserved; no incidents, registers or corrections log found.
- **Digital Policy Alert / CLaiRK** (St.Gallen Endowment): full text, a provisions database, text comparison across documents, rules related to guidance and enforcement cases, and "We collect, classify and personally review each new regulation". Its provision explorer is behind sign-in, so I did not inspect it.

### Verdict per claim
| # | Claim | Verdict | Who also does it |
|---|---|---|---|
| 1 | Exact text with article + quote, compared across laws | Partly true | regulations.ai, CLaiRK; FLI explorer for the EU AI Act only. None found using one fixed question list for every law |
| 2 | Sourced with quote and date, independently checked, person approves, public corrections | Partly true | Source + "as of" date: regulations.ai. Expert review: Digital Policy Alert. Human review of machine output: AGORA. A dated public correction history per record was not found anywhere |
| 3 | Governance + AI monitoring in one system | Partly true | OECD.AI, Stanford AI Index, MIT AI Risk Initiative span both; regulations.ai adds company positions. None found with all of them as linked records |
| 4 | Law-in-practice links (in build) | Not a differentiator yet, and not unique when live | regulations.ai, CLaiRK |
| 5 | Promises vs delivery | Partly true | Seoul Commitment Tracker (grades), regulations.ai Seoul table, Midas Watchtower, FLI AI Safety Index (grades) |
| 6 | No scores or rankings, stated coverage | True of aipolicy, not unique | No scores: AGORA, regulations.ai, OECD policy database, IAPP. Stated limits: AGORA, IAPP |

### Three problems in aipolicy's own claims (from the repo docs)
1. **"A person approves every update" is not true of the first provision-matrix release.** `docs/LAW-PROVISION-MATRIX.md` says it is approved under an account named "aipolicy first release — AI-checked"; only later updates go to a person.
2. **"Independently checked" means a second run of the same AI model** plus a program that checks the quotation sits in the cited article. Readers will assume a second person.
3. **Downloads need a free reader account** (`docs/DATASETS.md`), so "open download" or "no login" would be false. AGORA, Epoch and the AI Incident Database offer direct downloads; AGORA also has a versioned Zenodo DOI.

### Recommended public wording (no names)
- **Differentiator:** "Many trackers tell you a law exists. aipolicy shows what it says: each law is read against the same list of questions, and every answer gives the article, the exact words of the official text and the date it was read."
- **Comparison:** "Because every law is read against the same questions, you can compare them provision by provision."
- **Trust:** "Every fact is traced to its official source, with the date it was checked. Changes are approved by a person before they are published. Corrections are public and dated."
  - Add near the matrix for now: "The first release was coded and re-checked by AI against the official texts; every later change is approved by a person."
- **One system:** "The rules, the cases, the incidents and the government uses of AI are kept as linked records in one place, next to a watch on how AI itself is changing."
- **Law in practice:** nothing until live; then "See where a rule has been applied: each case links to the provision it relies on."
- **Promises:** "What AI companies promised, and what they have published since: each promise with its source, and no grades."
- **Scores:** "aipolicy does not score or rank countries or companies. It says what it covers and what it does not."
- **Avoid:** "only", "first", "unique", "no other tracker", "independently verified" without saying how, "open data" or "free download" without mentioning the account.

### Recommended private pitch lines (verified 1 Dec 2026)
- "regulations.ai quotes provisions for 22 laws; 21 of those breakdowns are labelled AI-generated, its own bundle says no entry claims human review, and its content is all rights reserved."
- "regulations.ai offers three hand-built comparisons. aipolicy codes every law in scope against one published list of 31 questions, so any two can be compared."
- "CLaiRK offers full text and text comparison with expert review, across digital policy broadly, without incidents, registers or AI monitoring."
- "OECD.AI's policy database is filled by national contact points; its incident monitor is automated from news and the OECD states it does not independently verify it."
- "AGORA sets the open-data standard (Zenodo DOI, CC BY-NC 4.0) but has no cross-law comparison and by its own account skews to recent US law."
- "The Seoul Commitment Tracker and the FLI AI Safety Index grade companies; aipolicy records promise and evidence without a grade."
- "The IAPP tracker page was marked member-only and describes itself as covering a subset of jurisdictions."

### Not verified — do not cite in pitches
- **Blocked (HTTP 403):** Council of Europe, White & Case.
- **Failed (500 / 404):** Tortoise/Observer Global AI Index, Fairly AI (now Asenion.ai), Holistic AI, PLP TAG register, Eticas OASI.
- **Unreachable from this session:** OECD HAIP reports site (transparency.oecd.ai).
- **Only partly read:** AIAAIC — licence CC BY-SA 4.0 confirmed, paywall and editorial process not.
- **Not checked:** Lexology.