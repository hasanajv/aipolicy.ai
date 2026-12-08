# Global Algorithm Register: written search rules (version 1, 8 Dec 2026)

Used by the monthly research run (docs/prompts/MONTHLY-RESEARCH.md, section 2) for this dataset. The registers named here
are the dataset's own sources in `algo_sources` (77 rows in the preview database; they feed the source registry through
`api/src/modules/sources/registry.ts`). Batch 1 found no register that was not already listed, so no source row was added.
Official registers and published impact assessments only; other trackers and lists are leads only.

Every rule: compare the register's own record ids with the ids already held (algo_systems.source_record_id), newest first;
a new id is a candidate, a missing id is a withdrawal lead (never deleted), a changed id is an update lead. Read each entry
from the register itself (bulk file, API or page). Dutch and other non-English text stays as published; any English wording
is marked "translation: aipolicy" and goes to the notes, never into name_en (the source's own English name).

| Rule | Registers (algo_sources id) | How to read | Changes to look for |
|---|---|---|---|
| ALG-1 | `nl-algoritmeregister` | bulk JSON (algoritmes.overheid.nl/api/downloads/site-data/json) | new ids; ids gone since the last run; newer versions |
| ALG-2 | `uk-atrs`, `gb-sct-ai-register` | GOV.UK search + content API (algorithmic-transparency-records); Scottish AI Register pages | new records; records with a newer public_updated_at |
| ALG-3 | `ca-gc-ai-register`, `ca-aia-open-government`, `fi-helsinki-ai-register`, `ca-toronto-ai-register` | CKAN record / pages | new file date; new rows |
| ALG-4 | `us-nyc-algorithmic-tools`, SF, CT, NY State, Catalonia (Socrata files) | file metadata, then rows | rowsUpdatedAt after the last run |
| ALG-5 | `us-federal-ai-inventory-2025`, `-cots`; a 2026 cycle when published (expected early 2027) | ombegov repositories (raw files) | a new cycle; corrections to the 2025 files |
| ALG-6 | the other ingested registers (EU JRC PSTW, Québec, Ontario, Chile, Switzerland, Basque Country, Uruguay, Estonia, France, Vermont, Maryland, Washington, California, New Zealand, Brazil CNJ, NSW compendium) | each register's own file or page | new edition or rows |
| ALG-7 | listed, not ingested: `de-maki` (needs a browser), `au-dta-ai-transparency-statements`, `us-sanjose-ai-inventory`, `us-federal-ai-inventory-2024` | first ingestion, all years, newest first | decide the unit first (Australia) |
| ALG-8 | `us-seattle-ai-usage-report` (registered 8 Dec 2026) | the City Clerk's quarterly AI Usage Report PDF, Appendix A (AI Software, AI Pilots) | a new quarterly edition (Q4 2026 due 31 Dec 2026); compare by department + product name, never count an earlier edition twice |
| ALG-9 | `au-abs-ai-use-case-register-foi` (registered 8 Dec 2026); other Australian agencies' FOI disclosure logs | the agency's FOI disclosure log page, then the released PDF | a newer release of an AI use case register; redacted names and placeholders are not carried |
| ALG-10 | `us-ky-lrc-ai-report` (ingested 8 Dec 2026, kind oversight compendium); Kentucky COT annual inventory if posted | LRC research reports list; COT page | a newer report or an executive-branch inventory (a different source, not a new edition) |

Watch (not a source yet): Canton of Zurich AES register (zh.ch, page opened 7 Dec 2026 says it is still being prepared;
RRB Nr. 439/2026). Register it in `algo_sources` when the canton publishes it.

Unreachable on 7 Dec 2026: www.digital.gov.au and www.dta.gov.au (no response), www.data.gouv.fr API (no response),
www.kratid.ee (403), www.sanjoseca.gov (403), github.com organisation page (403), maki.beki.bund.de (drawn by script).

Round 2 (8 Dec 2026): ALG-1..ALG-7 re-run for 32 of 36 ingested sources; ALG-8..ALG-10 added with three new sources (deep-r2-algorithm-register.md). Not reached on 8 Dec 2026: data.gouv.fr, data.jrc.ec.europa.eu, www.kratid.ee, watech.wa.gov, dir.texas.gov, www.genai.ca.gov, digital.gov.au, dta.gov.au, maki.beki.bund.de.
