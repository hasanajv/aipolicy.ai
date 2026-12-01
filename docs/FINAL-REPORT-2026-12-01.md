# Final report: 1 December 2026

## Published

| What | Link | Version |
|---|---|---|
| Website preview (launch configuration, real data, six news design samples) | https://claude.ai/artifact/D1DqbExxcRS3fiT88UDnVC | 29 |
| App preview (launch configuration, real data) | https://claude.ai/artifact/A4bqjVcJ6cM7Mn7oHVqL8C | 30 |
| Admin panel (demo data; any password and any six-digit code) | https://claude.ai/artifact/4JRfYRmmansTF84FofJYSD | 28 |
| GitHub, branch `wip/platform-rearchitecture` | 963ef23 | |
| GitHub, branches `transformation` and `main` | 279fd94, 22b3882 | same files as wip |

The previews are private until you share them from each page's Share menu.

Preview limits:
- the film is the 720p cut, and the 60-second version is not included;
- bulk downloads show a notice instead of a file;
- all 199 country pages use one shared page.

## Tests

- **API test suite:** 150 of 150 files pass (1,274 tests) on PGlite and on PostgreSQL 16.
- **Code checks:** the type check, the boundary check, the migration check and migrations from zero (head 373) all pass.
- **Website builds:** both profiles pass every build check: the public-build check, the internal-files check, the direction-words check and the SEO check.
- **App and admin:** the app build and the admin builds pass.
- **Not done:**
  - The PostgreSQL 17 run, and `api/schema.sql`. No PostgreSQL 17 is available in this environment, so they must be done there; GitHub's automatic checks will do it.

## Added today

- **Changes over time.**
  - Every matrix answer now keeps a dated history.
  - The platform shows "What changed in the text", and the monthly cycle watches the law texts.
  - Four earlier texts were coded: the EU AI Act 2021 proposal, the EU AI Act 2024 OJ text, New York RAISE ch. 699 and California SB 1047. A blind second reading agreed on 118 of 124 answers.
- **Duties on the state:**
  - 87 duties across six laws, and 122 delivery records with official evidence.
  - The rest are shown as "Not yet checked by aipolicy".
  - It also includes:
    - the "Deadlines for governments" page,
    - the method page,
    - the monthly check,
    - the admin review screens,
    - the correction route for governments.
- **Bias Registry:** the public statistics count only reports a reviewer has handled.
- **Corrections, with Changelog entries v1.16.3 and v1.16.4:**
  - Colorado SB 24-205 was in force and applied from 30 June 2026.
  - New York RAISE ch. 699 took effect on 19 March 2026.
  - The OpenAI/Garante annulment now has its source.
  - The X/Grok proceedings are filed under the EU.
  - The database count, the scope figure (110+) and the Frontier wording are corrected.
- **Launch configuration:**
  - The build now refuses to run without an explicit profile.
  - "aipolicy News" now has the red "ai".
  - The launch wording is accurate.
  - The regulation calendar is deleted.
  - Dead code is removed (see `docs/CODE-AUDIT-2026-12-01.md`).

## For your approval: DRAFT wording

- `docs/WORDING-PACK-LAUNCH.md`, sections "Truth fixes", "Truth fixes — follow-up" and "Persona review fixes"
- `docs/WORDING-PACK-PROVISIONS.md`, sections "Standing corrections", "Changes over time (S2)" and "Duties on the state"
- `docs/WORDING-PACK-FRAMING.md`, plus the other wording packs listed in the integration checklist
- `docs/STATE-DUTIES-METHOD.md`
- CLAUDE.md rule 4 still says "real-time alerts"; I propose "e-mail alerts (daily or weekly)".

## For a person in the admin

- **Duties on the state.** The admin shows these under "Recommended for a person's read":
  - the 54 EU Member-State rows;
  - Belgium (the official gazette must be searched in a browser);
  - the Korea Enforcement Decree (law.go.kr);
  - Cyprus, the Netherlands and France;
  - California SB 53 duties 003 and 005;
  - the five absence rows that the database held back.
- **Matrix:**
  - the New York ch. 699 entry-into-force answer, which is waiting;
  - 11 rows that cannot be compared (codebook 2/3 against 3.1);
  - California SB 1047 needs a Law & Standards record.
- **Earlier lists:** the cells for the Correct path, the held corrections and the needs-person items listed in `docs/INTEGRATION-CHECKLIST-2026-12-01.md`.
- **1 January 2027:** set the Colorado SB 24-205 record to "Repealed".

## Before launch

See `docs/ACTIVATION-CHECKLIST.md`:
- the AI key, then saying "switch AI on";
- payments, with a subscription plan published before Ask aipolicy;
- e-mail;
- a Bias Registry operator;
- hosting, with `PUBLIC_FEATURE_PROFILE` set in Netlify;
- publishing an app version;
- Zenodo;
- native-language reviewers.

## Next

The research-grade roadmap (`docs/ROADMAP-RESEARCH-GRADE.md`, waves 1–4, with additions) starts next week. A reminder is set for Monday 7 December at 09:00 (Swiss time).
