# Global AI Policy Country Database: coding specification (snapshot: November 2026)

Purpose: a research-grade database of the state of AI policy and regulation in every country, as a dated snapshot
(reference date **16 November 2026**) that can be updated later. Every coded value must be traceable to a source.

## Golden rules for researchers

1. **Never invent.** If you could not verify something with a source you opened, code `unknown` (or leave the text
   field empty) and say so in `notes`. A correct "unknown" is worth more than a plausible guess.
2. **Verify current status with live searches.** Things changed a lot in 2025–2026. Do not rely on memory for status
   or dates; check what is true as of November 2026 (laws adopted, delayed, repealed, entered into force).
3. **Prefer primary sources** (official gazettes, government and parliament sites, EUR-Lex, treaty offices), then
   authoritative trackers (OECD.AI, UNESCO, IAPP, law-firm trackers, Stanford AI Index), then reputable press.
4. Dates as `YYYY-MM-DD`, or `YYYY-MM`, or `YYYY` when only that is known. Never guess a day.
5. Every jurisdiction row needs at least one source URL; every instrument row needs an `official_url` where one
   exists, otherwise a `secondary_url`.
6. Countries are keyed by **ISO 3166-1 alpha-2** code exactly as in `countries.json` in this folder (the EU is `EU`).

## Output files (per regional researcher)

Save two files in this folder:

- `<region>.md`: your research notes (what you found, caveats, open questions), following researcher.md.
- `<region>.json`: structured data, a single JSON object `{ "jurisdictions": [...], "instruments": [...] }`,
  valid JSON (check it parses), using exactly the fields below.

### jurisdictions[] (one object for EVERY country assigned to you)

| field | allowed values / format |
|---|---|
| `code` | ISO alpha-2 from countries.json |
| `coverage_tier` | `A` = researched in depth; `B` = baseline check only |
| `regulatory_approach` | one of: `comprehensive_law_in_force` (a horizontal AI law applies, at least in part) · `comprehensive_law_adopted_not_yet_applicable` · `comprehensive_bill_pending` (a horizontal AI bill is formally before the legislature or government) · `targeted_binding_rules` (binding AI-specific rules for particular uses or technologies, e.g. generative AI, deepfakes, public sector, but no horizontal law) · `soft_law_only` (AI-specific guidelines, frameworks, ethics principles; nothing binding) · `strategy_only` (a national AI strategy or policy but no AI-specific rules or guidance) · `no_ai_specific_instrument_identified` |
| `supranational_regime` | e.g. `EU AI Act (Regulation (EU) 2024/1689)` for EU members; else empty |
| `ai_binding_law` | `yes` / `partial` / `no` / `unknown` (national-level AI-specific binding law in force) |
| `ai_binding_law_name` | short name and year, or empty |
| `national_ai_strategy` | `yes` / `in_development` / `no` / `unknown` |
| `strategy_title` | title of the current strategy or policy |
| `strategy_year_first` | year of the first national AI strategy |
| `strategy_year_latest` | year of the latest version or update |
| `lead_ai_body` | ministry or agency that leads AI policy |
| `ai_supervisory_authority` | body that enforces or supervises AI rules, or `none designated` |
| `ai_safety_institute` | name, or `none identified` |
| `data_protection_law` | `yes` / `draft` / `no` / `unknown` |
| `data_protection_law_name` | name and year |
| `f_risk_based_tiers` | `yes` / `partial` / `no` / `unknown`: binding rules classify AI by risk level |
| `f_prohibited_practices` | same scale: some AI practices are banned outright |
| `f_genai_content_labelling` | same scale: binding duty to label or watermark AI-generated content |
| `f_frontier_gpai_rules` | same scale: binding duties on general-purpose or frontier model developers |
| `f_public_sector_ai_rules` | same scale: binding rules or mandatory guidance for government use of AI |
| `f_regulatory_sandbox` | same scale: an AI regulatory sandbox exists in law or in operation |
| `f_penalties` | same scale: AI-specific fines or sanctions exist |
| `key_developments_2025_2026` | max 60 words, facts only |
| `pending` | max 40 words: bills or reforms under way as of Nov 2026 |
| `confidence` | `high` (primary sources, checked) / `medium` / `low` |
| `sources` | array of `{ "url": "...", "title": "...", "publisher": "...", "date": "YYYY-MM-DD or YYYY" }`, 1–4 items |
| `notes` | caveats, anything not verified |

For EU member states: the EU AI Act applies directly, so code `regulatory_approach` from the EU regime
(`comprehensive_law_in_force`), set `supranational_regime`, and code `ai_binding_law*` for *national* laws only
(e.g. Italy's Law 132/2025). Feature flags (`f_*`) reflect what binds in that country, including EU law.

### instruments[] (the significant AI policy instruments you found)

| field | allowed values / format |
|---|---|
| `jurisdiction` | ISO alpha-2 (or `EU`) |
| `level` | `national` / `supranational` / `subnational` |
| `subnational_unit` | e.g. `California`; empty otherwise |
| `title_en` | English title |
| `title_original` | original-language title if different, else empty |
| `instrument_type` | `law` · `regulation_or_decree` · `bill` · `executive_order` · `strategy_or_plan` · `guideline_or_framework` · `standard` · `treaty` · `other` |
| `bindingness` | `binding` / `non_binding` |
| `status` | `proposed` · `adopted` (adopted, not yet in force) · `in_force` · `partially_applicable` (in force with phased application) · `repealed_or_withdrawn` · `lapsed` |
| `scope` | `horizontal` · `sectoral` · `public_sector` · `genai_specific` · `frontier_models` · `data_or_related` |
| `date_proposed`, `date_adopted`, `date_in_force` | dates as above, or empty |
| `application_milestones` | text: phased dates, delays, sunset clauses |
| `issuing_body` | parliament, ministry, regulator… |
| `topics` | array, from the taxonomy below |
| `summary` | max 60 words: what it does and to whom it applies |
| `official_url` | primary text or official page |
| `secondary_url` | a reliable description (tracker, law firm, press) |
| `notes` | caveats |

Include, for each Tier A country: the main AI law or bill, the national AI strategy, key binding rules (generative
AI, deepfakes, public sector, sector regulators' AI rules) and major soft-law frameworks. Quality over volume: 3–8
instruments for the most active jurisdictions, 1–2 for others, none where nothing exists.

### Topic taxonomy (use these exact strings)

`risk_management`, `transparency_disclosure`, `synthetic_content_labelling`, `prohibited_uses`, `high_risk_systems`,
`general_purpose_frontier_models`, `safety_testing_evaluation`, `accountability_liability`, `human_oversight`,
`data_governance_privacy`, `copyright_ip`, `public_sector_use`, `procurement`, `biometric_surveillance`,
`employment_hr`, `health`, `finance`, `education`, `children_online_safety`, `elections_deepfakes`,
`national_security_defence`, `compute_infrastructure`, `talent_skills`, `r_and_d_funding`, `innovation_sandboxes`,
`standards_conformity`, `institutional_setup`, `international_cooperation`, `export_controls`, `environment_energy`

## Tiering guidance

Tier A = any country with an AI law, bill, binding AI rules, or an active, well-documented AI policy agenda.
Tier B = everything else: check at least whether a national AI strategy exists, whether a data protection law
exists, and whether any AI bill or guidance was identified; cite the tracker you used (e.g. OECD.AI country page,
UNESCO, Oxford Insights, IAPP, DataGuidance, a regional observatory).
