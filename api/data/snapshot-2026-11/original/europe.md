# Europe: state of AI policy and regulation (snapshot 16 November 2026)

Companion data: `europe.json` (45 jurisdiction rows: EU + 44 Europe-region codes; 75 instrument rows). Coding follows `SPEC.md`.

**Method caveat (read first).** The shared web-search budget for this session ran out after about 15 searches, so later verification relied on pages fetched directly (EUR-Lex, European Commission, the Future of Life Institute AI Act tracker, CMS AI Regulation Scanner country pages, regulations.ai country summaries, BAKOM, gov.uk, legislation.gov.uk, Wikipedia, law-firm notes). OECD.AI dashboards, the IAPP tracker (JavaScript-rendered), EFTA EEA-Lex, coe.int, regjeringen.no and White & Case AI Watch could not be read. Where a value rests on the researcher's background knowledge rather than a page opened in this session, the row's `notes` says so and `confidence` is `medium` or `low`.

## 1. EU AI Act: what applies now, and what the Digital Omnibus changed

### Takeaway
The AI Act is in force and partly applicable: prohibitions and AI literacy (2 Feb 2025), GPAI duties and governance (2 Aug 2025) and Article 50 transparency (2 Aug 2026) apply. The Digital Omnibus on AI was adopted as Regulation (EU) 2026/1744 (OJ 24 July 2026) and moved high-risk obligations to 2 December 2027 (Annex III) and 2 August 2028 (Annex I).

### Cited Findings
- Regulation (EU) 2026/1744 "of 8 July 2026 amending Regulations (EU) 2024/1689, (EU) 2018/1139 and (EU) 2023/1230 as regards the simplification of the implementation of harmonised rules on artificial intelligence (Digital Omnibus on AI)" was published OJ L, 2026/1744, 24.7.2026; it enters into force on the third day after publication — [EUR-Lex](https://eur-lex.europa.eu/eli/reg/2026/1744/oj/eng)
- Amended Article 113: high-risk rules apply from "2 December 2027 as regards AI systems classified as high-risk pursuant to Article 6(2) and Annex III" and "2 August 2028 as regards AI systems classified as high-risk pursuant to Article 6(1) and Annex I" — [EUR-Lex](https://eur-lex.europa.eu/eli/reg/2026/1744/oj/eng)
- New prohibitions (Article 5(1)(ba),(bb), nudification / CSAM) apply from 2 December 2026; providers of generative systems placed on the market before 2 August 2026 must comply with Article 50(2) marking by 2 December 2026; national sandboxes must be operational by 2 August 2027 — [EUR-Lex](https://eur-lex.europa.eu/eli/reg/2026/1744/oj/eng)
- The Commission proposed the Omnibus on 19 November 2025; provisional agreement 6 May 2026, confirmed by Council representatives 13 May. It also softens the AI literacy duty, narrows "safety component", largely exempts machinery-embedded AI, extends bias-detection data processing to all AI systems, and gives the AI Office exclusive competence over GPAI-based systems from the same provider and AI in VLOPs/VLOSEs, with inspection and fining powers — [Gibson Dunn](https://www.gibsondunn.com/eu-ai-act-omnibus-agreement-postponed-high-risk-deadlines-and-other-key-changes/)
- The Commission's AI Act page lists nine prohibitions: "Prohibitions 1-8 became effective in February 2025... Prohibition 9 comes into effect in December 2026 and was introduced as a part of the AI Omnibus"; GPAI rules "became effective in August 2025"; transparency rules "come into effect in August 2026" — [European Commission](https://digital-strategy.ec.europa.eu/en/policies/regulatory-framework-ai)
- GPAI Code of Practice (Transparency, Copyright, Safety and Security chapters), GPAI guidelines and the training-content summary template were published in July 2025 — [European Commission](https://digital-strategy.ec.europa.eu/en/policies/contents-code-gpai)
- Final Code of Practice on marking and labelling AI-generated content published 10 June 2026; final Article 50 guidelines adopted 20 July 2026 (search-result summaries of Jones Day and Freshfields) — [Jones Day](https://www.jonesday.com/en/insights/2026/06/european-commission-publishes-final-code-of-practice-on-marking-and-labelling-aigenerated-content); the Commission states the Commission and AI Board confirmed the code as an adequate voluntary tool — [European Commission](https://digital-strategy.ec.europa.eu/en/policies/code-practice-ai-generated-content)
- Standards: CEN-CENELEC are developing harmonised standards in ten areas; prEN 18286 (quality management system) entered public enquiry on 30 October 2025 and was "published in the EU Official Journal as the Commission Implementing Decision (EU) 2026/2274" — [European Commission](https://digital-strategy.ec.europa.eu/en/policies/ai-act-standardisation)
- AI Factories: 19 AI Factories and 13 antennas being set up; a call for tenders "to establish up to seven AI Gigafactories", with up to EUR 10 billion in EU and national funding — [European Commission](https://digital-strategy.ec.europa.eu/en/policies/ai-factories)
- Apply AI Strategy is "the EU's overarching AI sectoral strategy" (AI-first policy, Apply AI Alliance, AI Observatory, RAISE pilot) — [European Commission](https://digital-strategy.ec.europa.eu/en/policies/apply-ai)
- The Commission plans a call to increase EU evaluation capacity for AI models, "expected to be operational by 2027" — [European Commission](https://digital-strategy.ec.europa.eu/en/policies/ai-act-governance-and-enforcement)
- Council of Europe AI Convention signatories include Andorra, the EU, Iceland, Liechtenstein, Moldova, Montenegro, Norway, San Marino, Switzerland, Ukraine and the UK — [Wikipedia](https://en.wikipedia.org/wiki/Framework_Convention_on_Artificial_Intelligence)

### Inferences
- Entry into force of the Omnibus on 27 July 2026 (law-firm sources) is consistent with "third day following publication" on 24 July.
- For every EU member state the feature flags are coded: risk tiers, prohibitions, GenAI labelling and GPAI rules = `yes`; public-sector rules = `partial` (high-risk deployer duties and fundamental rights impact assessments not applicable until 2 Dec 2027); sandbox and penalties = `partial` unless a national law or operating sandbox was verified.

### Gaps
- Withdrawal of the AI Liability Directive proposal (2025) and the dates of the AI Continent Action Plan (9 Apr 2025) and Apply AI Strategy (8 Oct 2025) are from background knowledge, not re-verified with a primary source.
- Status of the wider (data/GDPR/cookies) Digital Omnibus and of the Cloud and AI Development Act was not researched; neither is in the dataset.
- Whether the Council of Europe Convention has entered into force, and which European states have ratified, was not verified (coe.int blocked).
- List of signatories to the two codes of practice not checked.

## 2. EU member states: authorities, implementing laws, strategies

### Takeaway
National implementation is uneven. By mid-2026 nine member states had designated both authority types; by 8 October 2026 five (unnamed) still had no market surveillance authority. Italy, Denmark, Finland, Hungary, Slovenia, Germany and Poland have implementing statutes in force; Spain, Ireland, France, Luxembourg, the Netherlands, Sweden and Czechia have bills or drafts.

### Cited Findings
- FLI tracker (last update 17 June 2026): 9 member states "clear", 12 "partial clarity", 6 "unclear"; all 27 have listed Article 77 fundamental-rights authorities — [FLI](https://artificialintelligenceact.eu/national-implementation-plans/)
- "Five EU member states have yet to designate an AI Act market surveillance authority, more than a year after the deadline" (8 Oct 2026; countries not named in the accessible text) — [MLex](https://www.mlex.com/mlex/articles/2535649)
- Unclear as of June 2026: Austria (AI Service Desk at RTR only), Belgium (BIPT expected), Bulgaria, Croatia, Estonia, Greece (draft law expected June 2026) — [FLI](https://artificialintelligenceact.eu/national-implementation-plans/)
- Denmark: Law No. 467 designates the Agency for Digital Government (notifying, coordinating market surveillance, single point of contact), plus the Data Protection Authority and Court Administration; in force 2 Aug 2025 — [FLI](https://artificialintelligenceact.eu/national-implementation-plans/); [Retsinformation](https://www.retsinformation.dk/eli/lta/2025/467)
- Denmark: deepfake/likeness bill L 49 amending the Copyright Act was introduced on 8 October 2026 following a June 2025 political agreement — [Euronews](https://www.euronews.com/2026/10/08/denmark-introduces-a-bill-protecting-peoples-faces-and-voices-from-deepfakes)
- Finland: Act 1377/2025, decentralised model, Traficom single point of contact, in force 1 Jan 2026 — [FLI](https://artificialintelligenceact.eu/national-implementation-plans/); [Finlex](https://www.finlex.fi/fi/lainsaadanto/saadoskokoelma/2025/1377)
- Germany: KI-MIG passed by the Bundestag 11 June 2026, Bundesrat consent 10 July, dated 22 July 2026 (BGBl. 2026 I Nr. 223), in force 29 July 2026; Bundesnetzagentur central authority; at least one sandbox (search-result summary of official text and Simmons & Simmons) — [gesetze-im-internet.de](https://www.gesetze-im-internet.de/ki-mig/BJNR0DF0B0026.html); [Bundestag](https://www.bundestag.de/dokumente/textarchiv/2026/kw24-de-ki-1183820)
- Hungary: Act LXXV of 2025 and Government Decree 344/2025 (31 Oct) designate authorities; no deviation from the AI Act; Central Bank for financial institutions — [CMS](https://cms.law/en/int/expert-guides/ai-regulation-scanner/hungary); in Sept 2026 tasks were assigned to departments of the Ministry of Science and Technology — [MLex](https://www.mlex.com/mlex/articles/2528268)
- Ireland: S.I. 366/2025 designates 15 market surveillance authorities — [FLI](https://artificialintelligenceact.eu/national-implementation-plans/); the Regulation of Artificial Intelligence Bill 2026 makes the AI Office of Ireland a coordinator and single point of contact, not a market surveillance authority — [Mondaq / William Fry](https://www.mondaq.com/ireland/government-policy-public-finance/1809044/irish-ai-office-loses-market-surveillance-role); General Scheme — [DETE](https://enterprise.gov.ie/en/legislation/general-scheme-of-the-regulation-of-artificial-intelligence-bill-2026.html)
- Italy: Law 132/2025 in force 10 Oct 2025; ACN market surveillance and single point of contact, AgID notifying; first national law implementing the AI Act — [FLI](https://artificialintelligenceact.eu/national-implementation-plans/); [Normattiva](https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:legge:2025-09-23;132); ACN and AgID to run sandboxes; Labour Ministry Decree 180 of 17 Dec 2025 — [CMS](https://cms.law/en/int/expert-guides/ai-regulation-scanner/italy)
- Poland: Act on AI Systems adopted by the Sejm 11 June 2026 — [FLI](https://artificialintelligenceact.eu/national-implementation-plans/); signed 24 July, published 27 July 2026; most provisions in force 11 Aug, enforcement provisions 28 Oct 2026; KRiBSI chair selection under way in Nov 2026 (search-result summary of Polish sources) — [Prawo.pl](https://www.prawo.pl/biznes/prezydent-podpisal-ustawe-o-systemach-ai,1541891.html); [gov.pl](https://samorzad.gov.pl/web/gov/ustawa-o-systemach-ai---bezpieczny-rozwoj-sztucznej-inteligencji-w-polsce)
- Spain: Council of Ministers approved the Proyecto de Ley Orgánica para el buen uso y la gobernanza de la IA on 26 May 2026; BOCG 12 June 2026; amendments until 30 June; sanctions up to EUR 35 million — [Congreso](https://www.congreso.es/public_oficiales/L15/CONG/BOCG/A/BOCG-15-A-97-1.PDF); [Ministry](https://digital.gob.es/comunicacion/notas-prensa/mtdfp/2026/05/el-gobierno-aprueba-el-proyecto-de-ley-que-garantizara-una-super.html); AESIA is single point of contact and market surveillance authority — [FLI](https://artificialintelligenceact.eu/national-implementation-plans/)
- France: designation carried by an EU-law adaptation bill adopted by the Senate 18 Feb 2026, no Assembly vote found by Oct 2026; sources differ on DGCCRF vs CNIL lead — [DGE](https://www.entreprises.gouv.fr/espace-presse/la-dge-et-la-dgccrf-publient-le-projet-de-designation-des-autorites-nationales-en); [Sénat](https://www.senat.fr/rap/a25-337/a25-337-syn.pdf)
- Netherlands: draft Uitvoeringswet AI-verordening in consultation 20 Apr-1 Jun 2026; ten sectoral authorities, AP and RDI coordinating — [FLI](https://artificialintelligenceact.eu/national-implementation-plans/); submission to Parliament expected Q4 2026 — [CMS](https://cms.law/en/int/expert-guides/ai-regulation-scanner/the-netherlands)
- Lithuania (RRT; Innovation Agency; sandbox pilots), Malta (MDIA; IDPC), Slovenia (law in force Nov 2025; AKOS), Luxembourg (Bill 8476; CNPD), Czechia (draft law; CTU, UNMZ), Latvia (ministry report), Portugal (ANACOM, Sept 2025), Romania (March 2026 memorandum: ANCOM, ADR), Slovakia (draft: Office for Digital Integrity), Sweden (PTS proposed) — [FLI](https://artificialintelligenceact.eu/national-implementation-plans/)
- Slovakia: Act 318/2025 amended Act 56/2018 with effect from 1 Jan 2026 to enforce AI Act obligations — [CMS](https://cms.law/en/int/expert-guides/ai-regulation-scanner/slovakia)
- Sweden: inquiry SOU 2025:101; national AI strategy expected in 2026 — [CMS](https://cms.law/en/int/expert-guides/ai-regulation-scanner/sweden)
- Slovenia: draft National AI Programme 2030 in consultation Nov 2025 — [CMS](https://cms.law/en/int/expert-guides/ai-regulation-scanner/slovenia)
- Romania: National AI Strategy 2024-2027; two draft AI laws registered in Parliament — [CMS](https://cms.law/en/int/expert-guides/ai-regulation-scanner/romania)
- Bulgaria: 2020 strategy being updated; no authorities designated — [CMS](https://cms.law/en/int/expert-guides/ai-regulation-scanner/bulgaria)

### Inferences
- `ai_binding_law` is `yes` only for Italy (substantive national AI law) and `partial` for states whose statute mainly designates authorities and penalties (DK, FI, DE, HU, IE, PL, SI, SK, ES) or with older targeted rules (GR, LV, LT).
- Cyprus is not a Europe-region code in `countries.json` and is not covered here.

### Gaps
- Which five member states lacked a market surveillance authority in October 2026 is unknown (paywall). Rows for AT, BE, BG, HR, EE, GR, LV and others carry June 2026 status.
- Not verified after mid-2026: Luxembourg Bill 8476 vote, Czech AI Act, Greek draft law, Swedish bill and strategy, Spanish bill progress after August, Irish Bill enactment and AI Office establishment, French Assembly vote, Dutch submission to Parliament.
- National strategy titles/years for most member states and Greece's Law 4961/2022 and Latvia's AI Centre Law are from background knowledge (OECD.AI unreachable).
- Poland's Journal of Laws item number; Slovenia's and Lithuania's exact act titles.

## 3. EEA/EFTA and Switzerland

### Takeaway
The AI Act is not yet incorporated into the EEA Agreement, so it does not apply in Norway, Iceland or Liechtenstein; Norway's own AI Act has slipped to 2027. Switzerland still has no AI law and its consultation draft has slipped from end-2026 to spring 2027.

### Cited Findings
- The AI Act is "currently under scrutiny for incorporation into the EEA Agreement"; Norway, Liechtenstein and Iceland attend AI Board meetings as observers — [FLI](https://artificialintelligenceact.eu/national-implementation-plans/)
- Norway: Nkom designated coordinating supervisory authority; AI Norway set up in Digdir; draft law consulted June 2025 — [FLI](https://artificialintelligenceact.eu/national-implementation-plans/); [CMS](https://cms.law/en/int/expert-guides/ai-regulation-scanner/norway)
- Norway: as of October 2026 the regulation is not incorporated and the act not passed; new consultation in autumn 2026, bill to the Storting targeted for spring 2027 (search-result summary of law-firm guides) — [SVW](https://svw.no/en/svw-digital-governance-tracker/artificial-intelligence/ai-act)
- Iceland: Policy on AI (2021) and AI Action Plan 2025-2027 with 20 funded actions, led by the Ministry of Culture, Innovation and Higher Education — [regulations.ai](https://regulations.ai/regulations/RAI-IS-NA-SUMMARY-2026)
- Switzerland: Federal Council decided on 12 Feb 2025 to ratify the Council of Europe Convention with sector-specific changes; "The consultation is scheduled for spring 2027"; OFCOM published a sectoral-measures report and a guide on AI codes of conduct — [OFCOM](https://www.bakom.admin.ch/en/artificial-intelligence)
- Switzerland signed the Convention on 27 March 2025; FINMA Guidance 08/2024; Zurich AI sandbox — [regulations.ai](https://regulations.ai/regulations/RAI-CH-NA-SUMMARY-2026)

### Inferences
- Norway is coded `comprehensive_bill_pending` (a government consultation draft exists); Iceland `strategy_only`; Liechtenstein `no_ai_specific_instrument_identified`.

### Gaps
- No primary Norwegian government source could be opened; the reported EEA Article 103 reservation is unverified.
- Liechtenstein: no strategy or AI instrument found; not checked against national sources.

## 4. United Kingdom

### Takeaway
The UK still has no comprehensive AI law and no government AI bill; the 13 May 2026 King's Speech offered only sandbox powers in a Regulating for Growth Bill. Binding AI rules are targeted: Online Safety Act, Data (Use and Access) Act 2025 and the Crime and Policing Act 2026.

### Cited Findings
- "the UK remains without a comprehensive legislative framework for regulating artificial intelligence"; a private member's bill to prohibit artificial superintelligence (Alex Sobel MP) was scheduled for second reading on 13 November 2026 — [Lewis Silkin](https://www.lewissilkin.com/insights/2026/09/14/ai-judgment-day-on-the-horizon-while-uk-lawmakers-play-catch-up)
- King's Speech 2026: "no single technology or AI bill"; the Regulating for Growth Bill "sets out plans for a regulatory sandbox" — [SCL](https://www.scl.org/kings-speech-2026-key-developments-in-digital-and-tech/)
- Crime and Policing Act 2026 received Royal Assent on 29 April 2026: offences for CSA image-generators and "purported intimate image" generators, corporate liability, powers to regulate illegal AI-generated content under the Online Safety Act; Police Reform Bill to create a facial-recognition regulator; government "no longer has a preferred option" on AI and copyright — [Resultsense, summarising Osborne Clarke](https://www.resultsense.com/news/2026-05-28-uk-ai-regulatory-may-2026-roundup/)
- AI Opportunities Action Plan — [gov.uk](https://www.gov.uk/government/publications/ai-opportunities-action-plan); AI Security Institute mission — [gov.uk](https://www.gov.uk/government/organisations/ai-security-institute)
- Sector-led model with five non-statutory principles; no single AI regulator — [CMS](https://cms.law/en/int/expert-guides/ai-regulation-scanner/united-kingdom); [regulations.ai](https://regulations.ai/regulations/RAI-GB-NA-SUMMARY-2026)
- Data (Use and Access) Act 2025 is 2025 c. 18 — [legislation.gov.uk](https://www.legislation.gov.uk/ukpga/2025/18/contents)

### Inferences
- Coded `targeted_binding_rules`. Lord Holmes's AI (Regulation) Bill [HL] is coded `lapsed` on the assumption it fell at the end of the 2024-26 session.

### Gaps
- AI Growth Zones, the statutory copyright-and-AI reports under the 2025 Act, and the text and progress of the Regulating for Growth Bill were not verified with primary sources. Chapter number and commencement of the Crime and Policing Act 2026 not found. Outcome of the 13 Nov 2026 second reading unknown.

## 5. Russia, Ukraine, Belarus, Moldova

### Takeaway
Russia adopted its first AI statute in July 2026 (Federal Law 243-FZ), a short framework law centred on "sovereign" and "national" foundation models. Ukraine remains on soft law, with an AI Act-aligned bill planned for Q4 2026. Nothing AI-specific could be verified for Belarus or Moldova beyond Moldova's signature of the Council of Europe Convention.

### Cited Findings
- Russia: the Duma passed the bill on 7-8 July 2026; it defines sovereign and national large foundation models with servers and data in Russia, allows training on publicly available copyrighted material, requires platforms with over 500,000 daily users to let users label AI content (labelling not mandatory), and lists "traditional Russian spiritual and moral values" among principles; effect from 1 Sept 2026, labelling provision 1 March 2027 — [Meduza](https://meduza.io/en/news/2026/07/08/russia-s-state-duma-passes-law-regulating-ai-requiring-respect-for-traditional-russian-values)
- Russia: bill 1271570-8 introduced 25 June 2026, approved by the Federation Council 17 July; Federal Law No. 243-FZ partially in force 1 Sept 2026 and in full on 27 March 2027; Mintsifry consulted on an earlier, broader draft 18 March-15 April 2026 — [Digital Policy Alert](https://digitalpolicyalert.org/change/18807-ai-authority-governance-in-the-federal-law-on-the-foundations-of-state-regulation-of-the-fields-of-application-of-artificial-intelligence-technologies-in-the-russian-federation)
- Russia: the act has 13 articles, is "of a framework nature", ties obligations to large foundation models, and lets the Government specify cases where only sovereign or national models may be used; first subordinate acts expected autumn 2026 — [Lidings](https://www.lidings.com/media/legalupdates/ai_new/)
- Russia: National AI Strategy to 2030 (Decree 490 of 2019, updated by Decree 124 of Feb 2024); experimental legal regimes under Laws 258-FZ and 169-FZ; 2021 AI Code of Ethics — [regulations.ai](https://regulations.ai/regulations/RAI-RU-NA-SUMMARY-2026)
- Ukraine: no AI law; Ministry of Digital Transformation leads; "submission of a draft bill planned for the fourth quarter of 2026"; no sign Parliament is working on a bill — [CMS](https://cms.law/en/int/expert-guides/ai-regulation-scanner/ukraine)
- Ukraine: Concept (Order 1556-r, 2 Dec 2020), action plan 2025-2026 (Order 457-r, 9 May 2025), Roadmap (7 Oct 2023), White Paper (26 June 2024), Convention signed 15 May 2025 — [regulations.ai](https://regulations.ai/regulations/RAI-UA-NA-SUMMARY-2026)

### Inferences
- Russia is coded `comprehensive_law_in_force` because a general AI statute now applies in part; a case can be made for `targeted_binding_rules` given its narrow obligations. It has no risk tiers or prohibited-practice list.

### Gaps
- Russian official text not opened; sources give 1 Sept 2026, 4 Aug 2026 and 1/27 March 2027 for different provisions. A November 2026 report of a further first-reading AI bill is unverified.
- Belarus and Moldova: no tracker page could be opened; strategy and bill status are `unknown`.

## 6. Western Balkans and microstates

### Takeaway
None of these jurisdictions has an AI law. Serbia has the most developed policy (second strategy 2025-2030, ethical guidelines, law in drafting); Albania's notable step is the AI "minister" Diella; the rest have no verified AI-specific instrument.

### Cited Findings
- Serbia: no dedicated AI law, drafting "in the pipeline"; strategies 2020-2025 and 2025-2030; Ethical Guidelines adopted 2023; no formal draft in public procedure — [CMS](https://cms.law/en/int/expert-guides/ai-regulation-scanner/serbia)
- Albania: no standalone AI law; Law 124/2024 on personal data protection in force 31 Jan 2025; EU AI Act is the "de facto reference model" — [CMS](https://cms.law/en/int/expert-guides/ai-regulation-scanner/albania); Diella appointed "Minister of State for Artificial Intelligence" in Sept 2025 after a presidential decree — [Wikipedia](https://en.wikipedia.org/wiki/Diella_(AI_system))
- North Macedonia: "no regulatory oversight of AI" and "no official AI guidance, policies or strategic frameworks" — [CMS](https://cms.law/en/int/expert-guides/ai-regulation-scanner/north-macedonia)
- Bosnia and Herzegovina: no dedicated AI law or regulator; AI appears only in entity-level development strategies — [CMS](https://cms.law/en/int/expert-guides/ai-regulation-scanner/bosnia-and-herzegovina)
- Andorra, Montenegro and San Marino are signatories of the Council of Europe AI Convention — [Wikipedia](https://en.wikipedia.org/wiki/Framework_Convention_on_Artificial_Intelligence)
- Holy See: "Antiqua et Nova" released 28 January 2025, 117 paragraphs — [Wikipedia](https://en.wikipedia.org/wiki/Antiqua_et_nova); [Holy See](https://www.vatican.va/roman_curia/congregations/cfaith/documents/rc_ddf_doc_20250128_antiqua-et-nova_en.html)

### Inferences
- Kosovo and Türkiye are not Europe-region codes in `countries.json` and are not covered.

### Gaps
- Vatican City State's AI guidelines decree (in force 1 Jan 2025) could not be opened; coded from the brief and background knowledge at low confidence.
- CMS says BiH "recently joined" the Convention, but it is not on the signatory list opened.
- Albania's AI strategy status, Montenegro, Monaco, Andorra, San Marino and Liechtenstein AI policy: unverified. Data protection law names for Tier B rows are from background knowledge.
