# "Compare definitions" view: specification and what the matrix already holds

Date: 1 December 2026. Research note; nothing was built or changed.

## 1. The idea

The CAIDP Sourcebook ends with a side-by-side list of how eleven texts define "AI" or "AI system". aipolicy can offer the same thing, larger and checkable, from data it already has: every coded instrument in the AI Law Provision Matrix has an `ai_definition` cell (the provision key in the codebook; the brief called it `definition_ai`) with the defined term, the article, a word-for-word quotation verified by program against the official text, the official address and, where the text is not in English, a working translation marked as not official.

## 2. What the matrix holds today

30 instruments across three releases (9 in release-1, 11 in release-2, 10 in release-3; release-3 is in the scratchpad and not yet imported).

| | Count |
|---|---|
| `ai_definition` cells | 30 of 30 |
| Value "present" | 27 |
| Value "partial" (GDPR: defines profiling, not AI) | 1 |
| Value "absent" (Korea Enforcement Decree, which relies on the Act; Illinois BIPA) | 2 |
| Cells with a quotation | 28 |
| Cells with the defined term recorded | 29 |
| Quotations not in English, each with a working translation | 10 (6 Chinese including Taiwan, 1 Korean, 1 Japanese, 1 Italian, 1 Spanish) |
| Second independent pass recorded | 30 |

Grouping proposed for the view (assigned here from the recorded term; a person should confirm):

- **A. A general AI term** (AI, AI system, AI model, AI-related technology): 16 instruments.
- **B. A narrower regulated technology** (automated decision-making technology, generative AI, deep synthesis, companion chatbot, employment decision tool, synthetically generated information): 11 instruments.
- **C. No definition of AI**: 3 instruments (shown, greyed, so the absence is visible).

| # | Matrix key | Instrument | Release | Group | Term defined | Where | Value | Quote | Language | Record |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `eu-ai-act` | EU AI Act | release-1 | A general AI term | AI system | Article 3(1) | present | yes, 372 characters | en | `f51814ed` |
| 2 | `kr-ai-basic-act` | Korea AI Basic Act | release-1 | A general AI term | 인공지능 (artificial intelligence); 인공지능시스템 (AI system) | Article 2(1), (2) | present | yes, 106 characters | ko + working translation | `a04da188` |
| 3 | `jp-ai-promotion` | Japan AI Promotion Act | release-1 | A general AI term | 人工知能関連技術 (AI-related technology) | Article 2 | present | yes, 123 characters | ja + working translation | `2341c658` |
| 4 | `cn-deep-synthesis` | China Deep Synthesis Provisions | release-1 | B narrower technology | 深度合成技术 (deep synthesis technology) | Article 23 | present | yes, 54 characters | zh + working translation | `3b231f42` |
| 5 | `cn-algorithm-recommendation` | China Algorithmic Recommendation Provisions | release-1 | B narrower technology | 算法推荐技术 (algorithmic recommendation technology) | Article 2(2) | present | yes, 60 characters | zh + working translation | `bdffe31f` |
| 6 | `us-ca-sb53` | California SB 53 | release-1 | A general AI term | artificial intelligence model | Bus. & Prof. Code § 22757.11(b); see also (f), (i) | present | yes, 273 characters | en | `633f3283` |
| 7 | `us-co-sb26-189` | Colorado SB 26-189 | release-1 | B narrower technology | automated decision-making technology (ADMT) | C.R.S. § 6-1-1701(2)(a) | present | yes, 337 characters | en | `2f3a3798` |
| 8 | `us-tx-hb149` | Texas TRAIGA (HB 149) | release-1 | A general AI term | artificial intelligence system | Bus. & Com. Code § 551.001(1) | present | yes, 293 characters | en | `d7574c15` |
| 9 | `us-ut-aipa` | Utah AI Policy Act | release-1 | A general AI term | artificial intelligence; generative artificial intelligence | Utah Code § 13-72-101(3); § 13-77-101(4) | present | yes, 150 characters | en | `a0e3a011` |
| 10 | `us-ca-sb243` | California SB 243 (companion chatbots) | release-2 | A general AI term | artificial intelligence; companion chatbot | Bus. & Prof. Code § 22601(a), (b)(1) | present | yes, 267 characters | en | `7e4453f2` |
| 11 | `us-ca-sb942` | California AI Transparency Act (SB 942) | release-2 | A general AI term | artificial intelligence (AI); generative artificial intelligence system (GenAI system) | Bus. & Prof. Code § 22757.1(a), (g) | present | yes, 275 characters | en | `3ce78951` |
| 12 | `us-ca-ccpa-admt` | California CCPA regulations (ADMT, risk assessments, cybersecurity audits) | release-2 | B narrower technology | automated decisionmaking technology (ADMT) | Cal. Code Regs. tit. 11, § 7001(e) | present | yes, 204 characters | en | `05824ba0` |
| 13 | `us-ny-raise` | New York RAISE Act | release-2 | A general AI term | artificial intelligence model | Gen. Bus. Law § 1420(2); see also (6), (9) | present | yes, 273 characters | en | `81cbf9b0` |
| 14 | `cn-genai-measures` | China Interim Measures for Generative AI Services | release-2 | B narrower technology | 生成式人工智能技术 (generative AI technology) | Article 22(1) | present | yes, 41 characters | zh + working translation | no record yet |
| 15 | `coe-ai-convention` | Council of Europe Framework Convention on AI (CETS 225) | release-2 | A general AI term | artificial intelligence system | Article 2 | present | yes, 276 characters | en | no record yet |
| 16 | `kr-ai-basic-act-decree` | Korea AI Basic Act Enforcement Decree | release-2 | C no AI definition | - | - | absent | none | ko | `09ebb973` |
| 17 | `it-l132-2025` | Italy Law 132/2025 on AI | release-2 | A general AI term | sistema di intelligenza artificiale; modelli di intelligenza artificiale (by reference to Regulation (EU) 2024/1689) | Art. 2(1)(a), (c) | present | yes, 115 characters | it + working translation | `07d37b55` |
| 18 | `tw-ai-basic-act` | Taiwan AI Basic Act | release-2 | A general AI term | 人工智慧 (artificial intelligence) | Article 3 | present | yes, 80 characters | zh + working translation | `6b429e24` |
| 19 | `cn-ai-labelling-measures` | China AI Content Labelling Measures | release-2 | B narrower technology | 人工智能生成合成内容 (AI-generated synthetic content) | Article 3(1) | present | yes, 46 characters | zh + working translation | `06b517d7` |
| 20 | `cn-anthropomorphic-ai` | China Interim Measures for Anthropomorphic AI Interaction Services | release-2 | B narrower technology | 拟人化互动服务 (anthropomorphic interaction services) | Article 2(1), (2) | present | yes, 73 characters | zh + working translation | `4ff6a357` |
| 21 | `us-il-hb3773` | Illinois HB 3773 (AI in employment decisions) | release-3 | A general AI term | artificial intelligence; generative artificial intelligence | 775 ILCS 5/2-101(M), (N) | present | yes, 270 characters | en | `413cb5a8` |
| 22 | `us-nyc-ll144` | New York City Local Law 144 (automated employment decision tools) | release-3 | B narrower technology | automated employment decision tool | Admin. Code § 20-870 | present | yes, 399 characters | en | `2598b40b` |
| 23 | `us-nyc-aedt-rules` | New York City rules on automated employment decision tools (6 RCNY §§ 5-300 to 5-304) | release-3 | B narrower technology | automated employment decision tool (AEDT); machine learning, statistical modeling, data analytics, or artificial intelligence; simplified output | 6 RCNY § 5-300 | present | yes, 142 characters | en | no record yet |
| 24 | `us-il-sb315` | Illinois Artificial Intelligence Safety Measures Act (SB 315) | release-3 | A general AI term | foundation model; frontier model; artificial intelligence (by reference to the Digital Voice and Likeness Protection Act) | Section 5 | present | yes, 215 characters | en | `1b29a6c4` |
| 25 | `us-wa-hb2225` | Washington HB 2225 (AI companion chatbots) | release-3 | A general AI term | artificial intelligence; AI companion chatbot | Sec. 2(1)(a), (2) | present | yes, 343 characters | en | `6b965b48` |
| 26 | `us-ca-sb1119` | California SB 1119, “Adam’s Law” (companion chatbots: children’s safety) | release-3 | B narrower technology | companion chatbot (by reference to Bus. & Prof. Code § 22601) | Bus. & Prof. Code § 21810.5(f) | present | yes, 61 characters | en | no record yet |
| 27 | `pe-l31814-regulation` | Peru: Regulation of the AI Law (Supreme Decree 115-2025-PCM) | release-3 | A general AI term | sistema basado en IA (AI-based system); IA | Regulation, Article 6 | present | yes, 298 characters | es + working translation | `c5c7fc47` |
| 28 | `in-it-rules-sgi-2026` | India IT Rules amendment on synthetically generated information (2026) | release-3 | B narrower technology | synthetically generated information | Rule 2(1)(wa) | present | yes, 427 characters | en | `b9cdefc4` |
| 29 | `eu-gdpr` | EU General Data Protection Regulation (GDPR) | release-3 | C no AI definition | profiling (no definition of AI) | Article 4(4) | partial | yes, 172 characters | en | `f1d894bf` |
| 30 | `us-il-bipa` | Illinois Biometric Information Privacy Act (BIPA) | release-3 | C no AI definition | none (the Act defines “biometric identifier” and “biometric information”, kinds of data) | - | absent | none | en | no record yet |

Quotations are capped at 600 characters by the matrix rules, and five cells cite more than one subsection ("see also"), so a definition can be longer than the quotation shown: the view must link the article at the official address.

### Against the Sourcebook's eleven

| Sourcebook's source | In the matrix | Comment |
|---|---|---|
| EU AI Act | yes, `eu-ai-act` | |
| Council of Europe Convention | yes, `coe-ai-convention` | |
| Korea AI Basic Act | yes, `kr-ai-basic-act` | Korean with working translation |
| Colorado (2024 act) | successor only, `us-co-sb26-189` | The 2024 act is repealed; its successor defines automated decision-making technology, not AI. A historical row would need the 2024 text. |
| OECD Recommendation | no | soft law |
| UNESCO Recommendation | no | soft law |
| ASEAN Guide | no | soft law |
| Executive Order 14110 | no | revoked 20 Jan 2025; historical |
| Executive Order 14179 | no | in force |
| CESI white paper (2018) | no | not an instrument; official page not readable by program |
| European Law Institute paper | no | not an instrument; commentary |

So aipolicy starts with 28 quoted definitions against the Sourcebook's 11, and lacks 5 of its legal or official texts. Those five can be added by a **definition-only coding**: one cell (`ai_definition`) per text, same evidence rule, for OECD, UNESCO, ASEAN, EO 14179 and EO 14110 (marked "revoked"). That is five cells of work and fits the soft-law layer proposed in `coverage.md`, which reuses the same key. Useful additions of the same kind: ISO/IEC 22989 (standard; text is paid, so term and clause only, no quotation), the US statutory definition in 15 U.S.C. 9401(3), which the executive orders point to, and the Commission Guidelines on the AI system definition (2025) as an official reading of Article 3(1).

## 3. View specification

**Place.** A second view of the AI Law Provision Matrix: `/ai-law-provisions/definitions` (or a "Compare definitions" tab on the matrix page). It inherits the matrix's publication state: it shows only approved cells of laws whose Law & Standards record is public, and exists publicly only when the matrix page does.

**Data.** No new endpoint is needed: `GET /v1/law-provisions/matrix?provisions=ai_definition` returns, per law, value, articles, quote, quote language, working translation, structured `term`, note, source address, text version and coding date. CSV: `/v1/law-provisions/matrix.csv?provisions=ai_definition`.

**Layout.**

1. Header line: "How N laws define what they regulate", the coding date range, and the standing notice "Information, not legal advice".
2. Filter row: group (A general AI term / B narrower technology / C no definition), jurisdiction, language, instrument class (binding law, treaty, and later soft law), status (in force, not yet in force, repealed).
3. One card per instrument, grouped by A, B, C: short name, jurisdiction, status badge from the Law & Standards record; **term defined**; **article**; the quotation in the original language in a quotation block; the working translation beneath it, labelled "Working translation, not official"; the coder's note; link "Read the article in the official text"; link to the full matrix row and to the Law & Standards record.
4. "Compare" mode: select 2 to 4 cards to see them side by side.
5. Download: CSV of exactly what is shown.

**Element comparison (second step, needs a small codebook addition).** The value of a definitions comparison is seeing which elements each definition uses. Add optional structured fields to `ai_definition` (codebook version 4), each yes / no / not stated, each to be supported by the quotation already stored:

- `machine_based` (machine-based or engineered system)
- `autonomy` (varying levels of autonomy)
- `adaptiveness` (may adapt after deployment)
- `infers` (infers from input how to generate outputs)
- `objectives` (explicit or implicit objectives)
- `output_types` (list: predictions, content, recommendations, decisions)
- `environment` (influences physical or virtual environments)
- `defined_by_reference` (text: the instrument it borrows the definition from, as Italy does with the EU Regulation)
- `scope_of_term` (general AI / model / narrower technology), which makes groups A, B and C a coded fact instead of an editorial one

With these, the view gains a compact grid (instruments by elements) above the cards. It would show, with evidence, how far a common core has spread across jurisdictions. No such claim should be published before the element fields are coded and approved: the grouping above was made from the term names only, and the wording of each definition was not compared for this note.

**Rules to keep.**

- Only word-for-word quotations from the official text, with the article; never a paraphrase presented as the definition.
- A repealed or revoked text (Colorado 2024, EO 14110) may appear only with a visible "repealed" badge and date, off by default in the filter.
- Soft-law definitions appear in a separate band ("International recommendations and guidance"), never mixed into the list of laws without the label.
- Texts whose official version is paid or closed to robots (ISO/IEC 22989; UNESCO's document library) are shown as "term and clause only" or coded by a person.
- Public wording is the owner's to approve (`docs/WORDING-PACK-PROVISIONS.md`); the labels above are working labels.

## 4. Effort

- Step 1, view over existing cells: page and filters only; data and API exist. Covers 20 instruments once release-1 and release-2 cells are approved, 30 after release-3 is imported.
- Step 2, five definition-only cells (OECD, UNESCO, ASEAN, EO 14179, EO 14110): small; the UNESCO text needs a person to open the document library.
- Step 3, element fields for 30 to 35 definitions: one short coding pass with the usual independent second pass.
