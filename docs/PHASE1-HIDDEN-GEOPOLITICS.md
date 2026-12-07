# Geopolitics records shown in neither observatory 1 nor 2 (Phase 1, 7 Dec 2026): for the owner's decision

The former AI Geopolitics & Strategy view was split (Monday prompt, Phase 1): its chips and export-control part is shown in the
Frontier AI & Commitments Observatory (`/observatories/frontier-ai-commitments/export-controls/`), its national-strategy part
in the AI Policy Pipeline Observatory (`/observatories/policy-pipeline/`). The records below fit neither. **They stay stored
(nothing deleted, ids unchanged) and are not shown in any observatory** on the website, in the app, in the public
observatory API (`/v1/observatories/ai-geopolitics/…`: no agreements link, no own developments) or in its feed. Please decide
for each group: show in observatory 1, in observatory 2, or leave out of the observatories.

Source: `api/scripts/phase1-counts.mts` run on a copy of the preview database (`docs/PHASE1-COUNTS-AFTER.txt.hidden-geopolitics.json`).
Code: `api/src/modules/datasets/grouping.ts` (`HIDDEN_GEOPOLITICS`, `developmentsHidden`), `api/src/modules/observatories/trackers/safety-geopolitics.ts`
(`geopoliticsProduct`), `site/src/content/arms/observatories.json` (each part's `scope`).

> **Decision (owner, 7 Dec 2026, done the same day).** Group 1 (international agreements, 37) is shown in the
> **AI Policy Pipeline Observatory** (`/observatories/policy-pipeline/`) as an observatory view of the AI Law & Standards
> records: the link and count "International agreements and declarations (AI Law & Standards Database)" to
> `/intelligence-hub/international/` (the count is of published records). They stay records of database 1.
> Group 2 (3 investment measures) stays hidden: the investments tracker returns, in the Policy Pipeline Observatory, once it
> passes INVESTMENTS_PUBLIC_RULE. Group 3 (none today) stays held back. Code: `HIDDEN_GEOPOLITICS_DRAWS` is now empty; the
> draw `agreements` belongs to the policy-pipeline part `strategies`. Entry in `docs/architecture/DECISIONS.md`.
> The text below is the record as written before the decision.

Totals: **40 records** — international agreements 37, Strategic Measures of the track "investment" 3, observatory developments filed under AI Geopolitics 0.

## 1. International agreements (draw `agreements`, 37) — decided 7 Dec 2026: shown in the AI Policy Pipeline Observatory

Law & Standards records of kind `agreement` (treaties, declarations, partnerships, recommendations). **Point to decide:** they are
also records of database 1 (AI Law & Standards Database). They were not removed from that database, from its record pages or
from search, because that would take published law records out of the database they belong to and change its counts
(database pages are not observatory views). Only their observatory showing is withheld (the former "International agreements
and declarations" link and count). If you want them hidden from the database too, say so and it is a one-line filter.

| # | Record id (intel_records) | Title (as of the 2 Dec preview data) | Jurisdiction | Published in the database |
|---|---|---|---|---|
| 1 | `095d21b5-a045-4a86-8b70-568d0c865919` | International Network for Advanced AI Measurement, Evaluation and Science (formerly International Network of AI Safety Institutes) | — | yes |
| 2 | `0a975cac-3ca0-4e79-8b16-3a653e9d6a77` | World Artificial Intelligence Cooperation Organization (WAICO) | — | yes |
| 3 | `14addcbc-e69d-4226-b1e7-36be9bdb28db` | not published (title not in the public data) | — | no |
| 4 | `151fffed-80ae-4a96-94bb-7635bf984ce6` | UNGA resolutions on lethal autonomous weapons systems (78/241 and successors) | — | yes |
| 5 | `1b957b23-d72a-4e1d-b032-f669c0fd588e` | Statement on Inclusive and Sustainable Artificial Intelligence for People and the Planet (Paris AI Action Summit) | — | yes |
| 6 | `283bf38d-edee-4c60-959f-f4a2dfb4a81a` | UNGA resolution 78/265: Seizing the opportunities of safe, secure and trustworthy AI systems for sustainable development | — | yes |
| 7 | `2843a1c2-dbfa-4d6f-ab8f-7b6a3125605c` | not published (title not in the public data) | — | no |
| 8 | `2bf41344-34fc-4e3b-8f22-ff0f6496e45a` | REAIM 2024 Blueprint for Action (Seoul) | — | yes |
| 9 | `31edd0e0-0bf4-45ee-954e-5c80daa62ac7` | Revised ECOWAS Supplementary Act on the Protection of Personal Data | — | yes |
| 10 | `33f0ed90-6d4a-42ba-bd27-6267bccddc6b` | Africa Declaration on Artificial Intelligence (Kigali, Global AI Summit on Africa) | — | yes |
| 11 | `36d32aa3-7b4a-4aeb-ae6b-b0ad64b21b0c` | AI Impact Summit Declaration, New Delhi | — | yes |
| 12 | `404d5020-5106-4201-b32e-093ba522429a` | UNESCO Recommendation on the Ethics of Artificial Intelligence | — | yes |
| 13 | `4e3b443d-2917-43b6-b222-8652454d2cde` | REAIM 2023 Call to Action (The Hague) | — | yes |
| 14 | `531c388c-0c26-4323-9500-547139b7a679` | not published (title not in the public data) | — | no |
| 15 | `564409ce-e5ce-4764-997b-e4a4dbc85c82` | not published (title not in the public data) | — | no |
| 16 | `5b7d97f9-b852-4099-906a-1da94948818e` | Seoul Ministerial Statement for Advancing AI Safety, Innovation and Inclusivity | — | yes |
| 17 | `77762fc9-84c7-4915-89f1-3d6014508342` | not published (title not in the public data) | — | no |
| 18 | `8fcf649e-51a7-44b9-ad20-fd913721ef67` | Santiago Declaration to Promote Ethical AI in Latin America and the Caribbean | — | yes |
| 19 | `907585a8-21ec-4592-b12a-85953b8dde1e` | Global Partnership on Artificial Intelligence (GPAI), integrated partnership with the OECD | — | yes |
| 20 | `964416a2-e3ad-4598-97c8-471f077aae69` | Global Dialogue on AI Governance | — | yes |
| 21 | `96d3e158-9599-4375-8540-f563f0984f89` | Bletchley Declaration by Countries Attending the AI Safety Summit | — | yes |
| 22 | `9c67ca24-a8ef-4a8b-9601-ad40e66370e5` | African Union Convention on Cyber Security and Personal Data Protection (Malabo Convention) | — | yes |
| 23 | `a1a9c359-5856-44b0-82af-48e7307f9872` | BRICS Leaders' Statement on the Global Governance of Artificial Intelligence | — | yes |
| 24 | `a68f312f-a86a-4a54-92cb-fb2738d6c84e` | Global Digital Compact (annex to the Pact for the Future, A/RES/79/1) | — | yes |
| 25 | `b0142c8e-98d0-43e5-b013-29b29a10dabc` | G7 Hiroshima AI Process: International Guiding Principles and International Code of Conduct for Organizations Developing Advanced AI Systems | — | yes |
| 26 | `b31a57a3-fb85-4d01-83d5-4096a8ef63cd` | not published (title not in the public data) | — | no |
| 27 | `b51b246c-d35e-4dc9-afd9-fe9f3e8a6596` | Seoul Declaration for Safe, Innovative and Inclusive AI (with Seoul Statement of Intent toward International Cooperation on AI Safety Science) | — | yes |
| 28 | `c0d0af08-5ead-4be7-a746-f60c7c0b427a` | Hiroshima AI Process Friends Group | — | yes |
| 29 | `cb305b59-2f7b-4334-8fc6-40ecf2b90a1b` | Pax Silica Declaration | — | yes |
| 30 | `cc6af482-4668-4815-b6f8-3a074230a4b7` | not published (title not in the public data) | — | no |
| 31 | `d527d86e-3f3d-4cf6-88f1-b9c65495dd83` | China's Global AI Governance Initiative (2023), Shanghai Declaration (2024) and Global AI Governance Action Plan (2025) | — | yes |
| 32 | `d6ce45da-48ba-4ff6-a29d-7248b149daa3` | Independent International Scientific Panel on AI | — | yes |
| 33 | `da474eab-78a5-4da3-a65e-38b9f8a7112c` | OECD Recommendation of the Council on Artificial Intelligence (OECD AI Principles, OECD/LEGAL/0449) | — | yes |
| 34 | `e3882ef2-5439-42a0-9b4b-2198447eec4d` | not published (title not in the public data) | — | no |
| 35 | `f7df03de-7672-4669-bdfc-5a6cb97f7a7b` | UNGA resolution 78/311: Enhancing international cooperation on capacity-building of artificial intelligence | — | yes |
| 36 | `fb122a56-ddfc-48ae-a62e-d6234b72b702` | REAIM 2026 summit outcome (A Coruna, Spain) | — | yes |
| 37 | `fe691414-68c0-4a3c-ae23-818579af2eb8` | not published (title not in the public data) | — | no |

## 2. Strategic Measures, track "investment" (3) — decided 7 Dec 2026: stay hidden until INVESTMENTS_PUBLIC_RULE

Public AI investments announced by governments (dataset `strategic-measures`, table `ogm_measures`). All three are **candidates**
(never published), so no public page, API listing (`/v1/strategic-measures`), export or search shows them; the investments
tracker stays off every public page (it was already held until it has 10 items from 6 jurisdictions). Admin keeps them
(AI Policy Pipeline Observatory → Geopolitics records → Strategic measures).

| # | Record id |
|---|---|
| 1 | `GM-4CB2810C` |
| 2 | `GM-4DF938E6` |
| 3 | `GM-CE718989` |

## 3. Observatory developments filed under AI Geopolitics (0)

None today. Any that are added later are kept out of the public feed and counts of the geopolitics view
(`developmentsHidden('ai-geopolitics')` in `grouping.ts`) until you decide where they belong.

