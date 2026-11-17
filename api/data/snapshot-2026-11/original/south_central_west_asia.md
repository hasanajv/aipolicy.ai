# AI policy and regulation in South, Central and Western Asia (snapshot 16 November 2026)

Scope: 32 jurisdictions from `countries.json` (Southern Asia 9, Central Asia 5, Western Asia 18, including Cyprus and Palestine). Structured data: `south_central_west_asia.json` (32 jurisdiction rows, 70 instrument rows).

**Method caveat that applies to everything below.** Findings come from live web-search result summaries run on 16 November 2026. Opening pages directly was not possible (every fetched host was outside the session's network allowlist), and the shared search budget ran out before the last round of checks (Kuwait, Jordan, Lebanon, Iraq, Türkiye bills and KVKK, Israel privacy guidance, UAE media/child-safety/DIFC rules, AI Impact Summit outcomes, Pakistan/Nepal/Maldives follow-ups). No row is coded `high` confidence. Items resting on prior knowledge rather than a 2026 search hit are flagged in each row's `notes` and listed under Gaps.

## India

### Takeaway
India still has no AI statute and has said it does not want one for now, but it does have a binding AI-specific rule: the February 2026 amendment to the IT intermediary rules requiring labelling of synthetic content. Coded `targeted_binding_rules`.

### Cited Findings
- MeitY notified the IT (Intermediary Guidelines and Digital Media Ethics Code) Amendment Rules on 10 February 2026, in force 20 February 2026; synthetic content must be "prominently labelled", with takedown windows cut to two to three hours for some content — [Business Today](https://www.businesstoday.in/technology/story/govt-tightens-rules-on-ai-generated-content-mandates-labels-and-faster-takedowns-515505-2026-02-10); [Mondaq clause-by-clause analysis](https://www.mondaq.com/india/new-technology/1749230/the-regulation-of-synthetic-media-in-india-a-clause-by-clause-legal-analysis-of-the-it-rules-2026-amendment)
- The India AI Governance Guidelines (November 2025) are built on seven "sutras" and recommend an AI Governance Group, a Technology and Policy Expert Committee and an AI Safety Institute; sectoral regulators keep enforcement — [PIB backgrounder, 15 Feb 2026](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2026/feb/doc2026215790801.pdf); [Manorama Yearbook](https://www.manoramayearbook.in/current-affairs/india/2025/11/06/govt-unveils-ai-governance-guidelines.html)
- Sources disagree on whether the AI Safety Institute already exists under the IndiaAI Mission or is only recommended — [CASRAI guide](https://casrai.org/guides/india-ai-governance-guidelines); contradicted by [Mondaq](https://www.mondaq.com/india's-ai-governance-guidelines/1746072)
- DPDP Rules 2025 were gazetted 13 November 2025 (announced 14 November); Board provisions applied at once, consent-manager provisions from November 2026, remaining duties about 12–13 May 2027 — [AZB & Partners](https://www.azbpartners.com/bank/update-indias-digital-personal-data-protection-framework-comes-into-effect/); [Tribune](https://www.tribuneindia.com/news/business/govt-notifies-digital-personal-data-protection-rules-rollout-in-phases-specified-obligations-for-data-fiduciaries)
- RBI's FREE-AI committee report (August 2025) remains advisory; banks adopt it voluntarily — [RBI](https://www.rbi.org.in/scriptS/PublicationReportDetails.aspx?ID=1306); [Cyril Amarchand Mangaldas, June 2026](https://corporate.cyrilamarchandblogs.com/2026/06/fig-paper-no-59-ai-in-indian-financial-services-balancing-innovation-with-accountability-and-regulation/)
- DPIIT's working paper Part 1 (8 December 2025) recommends a mandatory blanket licence for AI training with statutory remuneration and rejects a broad TDM exception; Part 2 on AI outputs "will follow" — [LiveLaw](https://www.livelaw.in/amp/ipr/centre-mandatory-license-for-ai-training-ai-training-copyrighted-works-royalties-for-creators-513425); [SpicyIP](https://spicyip.com/2026/01/one-nation-forced-licenses-multiple-payments-unbalancing-ai-innovation-copyright.html)
- The AI Impact Summit took place in New Delhi in February 2026 and ended with a declaration that other states (e.g. the Maldives) joined — [MMTV](https://en.mmtv.mv/10668); [Tribune](https://www.tribuneindia.com/news/world/ai-impact-summit-2026-indias-ai-governance-guidelines-anchored-by-seven-sutras-to-drive-safe-trusted-innovation/)

### Inferences
- India's model is "existing law plus one targeted rule": the only AI-specific sanction is loss of intermediary safe harbour, hence `f_penalties = partial`.

### Gaps
- Formal notification date and activity of the AI Governance Group; AI Impact Summit declaration text and signatories; SEBI final AI/ML rules (only a June 2026 report that guidelines were coming); DPIIT Part 2; all state AI policies (e.g. Karnataka). None could be verified.
- Official gazette URLs for the IT Rules amendment and DPDP Rules were not captured.

## Pakistan, Bangladesh, Sri Lanka, Nepal, Bhutan, Maldives, Afghanistan, Iran

### Takeaway
South Asia outside India is strategy-led with no binding AI rules, with one possible exception: Iran appears to have enacted a National AI Development Law in September 2026, but this rests on a single source.

### Cited Findings
- Pakistan: National AI Policy approved by cabinet in July 2025; implementation stalled into 2026 because the AI Council was not constituted; the Regulation of AI Act 2024 is a private member's Senate bill and the ministry prefers policy first; no data protection act — [Dawn](https://www.dawn.com/news/1971560); [Express Tribune](https://tribune.com.pk/story/2591173/foreign-experts-to-join-ai-council); [MoFo tracker](https://www.mofo.com/artificial-intelligence/pakistan)
- Bangladesh: draft National AI Policy 2026–2030 released for comment in January 2026 (risk-based, limits on mass surveillance and social scoring); Personal Data Protection Ordinance approved 9 October 2025, gazetted 6 November 2025 as Ordinance No. 61 — [Financial Express](https://thefinancialexpress.com.bd/national/draft-ai-policy-tightens-state-oversight); [Dhaka Tribune](https://www.dhakatribune.com/bangladesh/393590/bangladesh-government-approves-personal-data); [law.ungovr.org](https://law.ungovr.org/ai/bd)
- Sri Lanka: "AI Sri Lanka 2028" was a consultation draft (July 2024); Cabinet approved implementing a national AI strategy in August 2024, yet 2026 commentary still calls it a draft — [strategy PDF](https://mot.gov.lk/assets/files/National_AI_strategy_for_Sri_Lanka-08a88c78d541a0746aeb8c71ed312231.pdf); [Daily FT](https://ft.lk/front-page/Sri-Lanka-sets-sights-on-becoming-regional-AI-hub-with-national-strategy-approval/44-766158); contradicted by [LIRNEasia, Jan 2026](https://lirneasia.net/2026/01/artificial-intelligence-ai-governance-is-a-concern-sri-lanka-must-address-now/)
- Sri Lanka: AI policy work was placed under GovTech and the Digital Economy Authority with ICTA leading meanwhile; a higher-education AI policy framework launched May 2026 — [ICTA](https://icta.lk/national-ai-policy-development-implementation-to-be-institutionalised-within-govtech-and-digital-economy-authority-icta-to-lead-in-interim); [Ada Derana](https://www.adaderana.lk/news/122284/sri-lankas-first-national-ai-policy-framework-for-higher-education-launched)
- Nepal: National AI Policy 2082 approved by Cabinet in August 2025, proposing a National AI Centre and an AI Regulation Council; implementation is the open question — [Himalayan Times](https://thehimalayantimes.com/opinion/nepals-ai-policy-exists-but-is-nepal-ready)
- Bhutan: a National AI Strategy exists and civil-service AI guidelines were issued — [ITU materials, June 2026](https://www.itu.int/en/ITU-D/Regional-Presence/AsiaPacific/Documents/Projects/MIC%20-%20AI%20Capacity%20Building/Day%201_MIC%20Project_Jun_2026.pdf); [Asia News Network](https://asianews.network/new-ai-guidelines-for-bhutans-civil-servants/)
- Maldives: AI folded into the "Maldives 2.0" roadmap; no strategy or law found — [MMTV](https://en.mmtv.mv/10668)
- Iran: National AI Document approved 19 June 2024; Majlis approved the AI bill's outline on 18 May 2025 and the National AI Organization article on 26 October 2025 — [regulations.ai](https://regulations.ai/regulations/RAI-IR-NA-NAIDIXX-2024); [TV BRICS](https://tvbrics.com/en/news/iran-s-parliament-drafts-national-ai-bill-to-regulate-and-accelerate-development/); [IMNA](https://en.imna.ir/news/918397/IMNA)
- Iran: a 12-article "National AI Development Law" passed, was approved by the Guardian Council and notified on 22 Shahrivar — [Zoomit](https://www.zoomit.ir/iran-news/467113-iran-national-ai-development-law-explained/)

### Inferences
- The Zoomit date maps to September 2026 only if the year is 1405; the article's year was not stated. Iran is therefore coded `comprehensive_law_adopted_not_yet_applicable`, `ai_binding_law = unknown`, confidence low.
- Pakistan is coded `strategy_only`, not bill-pending: rule applied across the file is that private members' bills with no government backing or chamber progress do not count.

### Gaps
- Afghanistan: nothing found. Maldives data protection law: unverified (`unknown`). Bhutan strategy year and guideline status: unverified.
- Bangladesh: fate of the ordinances and the AI policy under the government elected in 2026 not checked. Pakistan: AI Council status after March 2026.

## Central Asia

### Takeaway
Kazakhstan has a horizontal AI law in force since 18 January 2026 plus a Digital Code in force since July 2026; Kyrgyzstan regulates AI through its Digital Code; Uzbekistan has targeted binding rules; Tajikistan has only a strategy; Turkmenistan is drafting one.

### Cited Findings
- Kazakhstan: Law No. 230-VIII "On Artificial Intelligence" signed 17 November 2025, in force 18 January 2026 (one source: 16 January); risk-based; synthetic content must carry a machine-readable label and visual warning; companion Law 231-VIII — [EY](https://www.ey.com/en_kz/technical/tax-alerts/2025/12/law-on-artificial-intelligence-kazakhstan); [White & Case tracker](https://www.jdsupra.com/legalnews/global-regulatory-tracker-kazakhstan-6847837/); [Ismet](https://www.ismet.kz/en/news/ismet/v-kazahstane-vvodjat-objazatelnuju-markirovku-kontenta-sozdannogo-s-pomoshhju-ii)
- Kazakhstan: Digital Code No. 255-VIII adopted 9 January 2026, in force 10–12 July 2026 depending on source; it did not repeal the AI Law — [Moore Kazakhstan](https://kazakhstan.moore-global.com/digital-code-of-the-republic-of-kazakhstan-what-citizens-and-businesses-need-to-know/); [Mondaq on conflicts](https://www.mondaq.com/new-technology/1817424/digital-compliance-2026-conflicts-among-the-digital-code-artificial-intelligence-and-personal-data-laws-in-kazakhstan)
- Uzbekistan: Law ZRU-1115 signed 21 January 2026 amends the Informatization law and the Administrative Liability Code (penalty for unlawful AI processing of personal data) — [Kun.uz](https://kun.uz/en/news/2026/01/21/uzbekistan-tightens-oversight-of-ai-with-penalties-for-data-misuse); [Legal 500](https://www.legal500.com/developments/thought-leadership/legislative-updates-in-the-field-of-artificial-intelligence-and-personal-data-regulation-uzbekistan/)
- Uzbekistan: AI ethics rules (Order No. 3787, 14 March 2026) in force 17 June 2026, described as mandatory — [Kun.uz](https://kun.uz/en/news/2026/03/16/uzbekistan-introduces-ethical-guidelines-for-ai-use)
- Kyrgyzstan: Digital Code (Law No. 178) adopted 18 June 2025, signed 31 July 2025 (press: 4 August), in force six months later; Cabinet approved AI safety and quality requirements including high-risk AI — [FAOLEX](https://faolex.fao.org/en/documents/LEX-FAOC241874/law-no-178-digital-code-kgz-2025); [24.kg](https://24.kg/english/353564__Cabinet_approves_requirements_for_safety_and_quality_of_AI_systems); [Kabar](https://en.kabar.kg/news/digital-code-of-kyrgyzstan-comes-into-force-in-2026/)
- Tajikistan: AI strategy to 2040 (2022); no AI law — [Khovar](https://eng.khovar.tj/?p=72218); [law.ungovr.org](https://law.ungovr.org/ai/tj)
- Turkmenistan: national AI strategy being finalised with UNDP; government to begin an AI legal framework — [UNDP](https://www.undp.org/node/584666); [government portal](https://turkmenistan.gov.tm/en/post/102671/turkmenistan-will-begin-developing-national-legal-framework-field-artificial-intelligence)

### Inferences
- Kyrgyzstan is coded `comprehensive_law_in_force` because the Code's AI chapter is horizontal, though it is light-touch.
- Uzbekistan's labelling duty is coded `partial`: it was in the bill, but 2026 summaries of the signed law do not confirm it.

### Gaps
- Official texts (adilet.zan.kz, lex.uz, cbd.minjust.gov.kg) could not be opened. Kazakhstan's prohibited-practice list and fine schedule, Kyrgyzstan's exact in-force date and September 2026 ethics rules, and Kyrgyzstan's AI strategy status are unverified.

## Gulf states

### Takeaway
No Gulf state has a horizontal AI law in force. Saudi Arabia is closest to binding horizontal rules through a draft Responsible AI Policy; Bahrain has had a bill stuck in its lower house since 2024; Qatar's central bank rules are the only binding national AI-specific rules found.

### Cited Findings
- UAE: no comprehensive AI law; a Federal Authority for AI and Data was created in June 2026 (merging the AI Office, TDRA's digital-government sector and the Emirates Data Office) — [Morgan Lewis](https://www.morganlewis.com/pubs/2026/06/uae-establishes-federal-authority-for-artificial-intelligence-and-data); [Al Tamimi](https://www.tamimi.com/law_update_articles/uae-establishes-new-federal-authority-for-ai-and-data-a-significant-step-in-the-evolution-of-digital-regulation/)
- UAE: Cabinet approved a federal agentic-AI framework in May 2026 and the drafting of a federal law on AI in health — [Middle East AI News](https://www.middleeastainews.com/p/uae-government-deploys-agentic-ai); [Middle East AI News](https://www.middleeastainews.com/p/uae-ai-transformation-at-heart-of-government)
- Saudi Arabia: no AI law; draft Responsible AI Policy (consultation 3 April–3 May 2026) with four risk tiers, a ban on releasing critical-risk systems and SDAIA accreditation for high-risk ones — [Clifford Chance, Nov 2026](https://www.cliffordchance.com/content/dam/cliffordchance/briefings/2026/11/responsible-ai-policy-shift-guiding-regime-supervisory-one.pdf); [Digital Policy Alert](https://digitalpolicyalert.org/event/39048-saudi-data-and-artificial-intelligence-authority-closes-consultation-on-draft-responsible-ai-policy)
- Saudi Arabia: the Global AI Hub Law (April 2025 draft) concerns data embassies, not AI regulation, and is not enacted — [CMS](https://cms.law/en/int/expert-guides/ai-regulation-scanner/kingdom-of-saudi-arabia); [Clyde & Co](https://www.clydeco.com/en/insights/2025/05/ksa-release-draft-global-ai-hub-law)
- Saudi Arabia: National AI Risk Management Framework (April 2026); deepfake guidelines issued — [Gowling WLG](https://gowlingwlg.com/insights-resources/articles/2026/what-saudi-arabias-ai-risk-management-framework-means-for-organisations); [Arab News](https://www.arabnews.com/node/2642878)
- Qatar: 2019 strategy remains primary; draft National AI Policy consulted December 2025; National Center for AI created by Amiri Decision 34 of 2026 — [MCIT](https://mcit.gov.qa/en/node/20957); [The Peninsula](https://thepeninsulaqatar.com/article/21/12/2025/mcit-unveils-national-policies-to-advance-digital-economy); [Middle East AI News](https://www.middleeastainews.com/p/qatar-national-center-for-ai)
- Bahrain: 38-article AI Regulation Law approved by the Shura Council in April 2024, still before the Council of Representatives; national AI policy launched July 2025; deepfake penalties reportedly rejected 20–15 in November 2026 — [Lexis Middle East](https://www.lexis.ae/2024/05/03/bh-shura-council-curbs-ai-abuse-law/); [Middle East AI News](https://www.middleeastainews.com/p/bahrain-launches-national-ai-policy); [News of Bahrain](https://www.newsofbahrain.com/en/article/deepfake-penalties-rejected-2015)
- Oman: non-binding Public Policy for Safe and Ethical Use of AI (2025); PDPL fully enforced from 5 February 2026; Royal Decree 50/2026 AI special zone; new AI safety and ethics policy reported August 2026 — [Decree blog](https://blog.decree.om/2025/mtcit-issues-public-policy-for-ethical-use-of-ai/); [Trowers & Hamlins](https://www.trowers.com/insights/personal-data-and-artificial-intelligence-recent-regulatory-developments-in-oman); [Oman Observer](https://www.omanobserver.om/article/1170828/business/economy/oman-unveils-new-national-ai-safety-and-ethics-policy)
- Kuwait: draft National AI Strategy 2025–2028; no binding AI rules — [King & Spalding](https://www.kslaw.com/news-and-insights/from-sand-to-silicon-the-gccs-strategic-pivot-to-artificial-intelligence)

### Inferences
- Saudi Arabia is coded `soft_law_only` as the present state; if the Responsible AI Policy is issued as binding it would move to risk-tiered binding rules.
- UAE `ai_binding_law = partial` reflects only the DIFC free-zone rule (Regulation 10) and the cabinet framework for government; nothing AI-specific binds the private sector federally.

### Gaps
- Not verified: UAE federal media/deepfake rules, Child Digital Safety law, election AI policy, DIFC Regulation 10 details, AI Charter date; QCB guideline text and QFC rules; Oman Royal Decree 61/2026 AI provisions (single source); final status of the Saudi Responsible AI Policy; Kuwait strategy adoption; Bahrain CBB framework.

## Israel, Türkiye, Cyprus, Levant and Iraq, South Caucasus

### Takeaway
Israel remains soft-law but built a National AI Directorate and a five-year plan in 2026. Türkiye adopted a 2026–2030 Action Plan and a narrow binding advertising rule, with MPs' AI bills unenacted. Cyprus is under the EU AI Act with its implementing law still a draft. Armenia appears to have a broadcast AI-labelling law; Azerbaijan has a strategy; Georgia is drafting one.

### Cited Findings
- Israel: no comprehensive AI statute; Resolution 4255 (16 June 2026), five-year plan (August 2026), National Institute for Impact-Driven AI launched 9 November 2026 — [Legal 500](https://www.legal500.com/guides/chapter/israel-artificial-intelligence/); [FDD](https://www.fdd.org/analysis/israels-new-ai-directorate-is-an-opening-for-the-u-s/); [Globes](https://en.globes.co.il/en/article-1001552634)
- Israel: PETs-in-AI guidance (February 2026) and a public-sector Responsible AI guide (May 2026) — [regulations.ai](https://regulations.ai/regulations/RAI-IL-NA-SUMMARY-2026)
- Türkiye: AI Action Plan 2026–2030 put into effect by Presidential Circular 2026/9, Official Gazette 18 August 2026, No. 33344 — [Erdem & Erdem](https://www.erdem-erdem.av.tr/bilgi-bankasi/turkiye-yapay-zeka-eylem-plani-2026-2030-genelgesi-resmi-gazetede-yayimlandi); [Webrazzi](https://webrazzi.com/2026/08/18/turkiye-nin-2026-2030-yapay-zek-eylem-plani-yururluge-girdi/)
- Türkiye: advertising regulation amended 1 July 2026 (OG 33297) to require disclosure of AI-generated human-like characters — [NTV](https://www.ntv.com.tr/turkiye/aldatici-indirim-ve-yapay-zeka-reklamlarina-yeni-onlem-1730847)
- Türkiye: MPs' bills (CHP 2/2234; MHP bill with six-hour removal and fines up to TRY 10 million; İYİ fund bill 2/3744 of 26 June 2026) — [regulations.ai](https://regulations.ai/regulations/RAI-TR-NA-YZKTAXX-2024); [Türkgün](https://www.turkgun.com/gundem/turkiyede-ilk-yapay-zeka-kanunu-tbmmde-uymayana-para-ve-hapis-cezasi/319736); [TBMM](https://cdn.tbmm.gov.tr/KKBSPublicFile/D28/Y4/T2/WebOnergeMetni/bea5e062-b03b-44a6-aae8-c1d2efcb257d.pdf)
- Cyprus: draft Artificial Intelligence Law of 2026 in consultation until 16 September 2026; Commissioner of Communications is market surveillance authority; deepfake copyright amendment Law 29(I)/2026; AI strategy approved November 2026 — [Politis](https://en.politis.com.cy/life/tech/1026739/cyprus-moves-to-implement-eu-ai-rulebook); [Kluwer Copyright Blog](https://legalblogs.wolterskluwer.com/copyright-blog/identity-in-the-age-of-synthetic-doubles-cyprus-adopts-new-copyright-provisions-on-deepfakes/); [Cyprus Mail](https://cyprus-mail.com/2026/11/11/cyprus-approves-its-ai-strategy-now-it-must-fund-it)
- Jordan: AI Strategy and Implementation Plan 2023–2027 plus ethics charter; no AI bill — [MoDEE](https://modee.gov.jo/en/pages/aicustompage); [Jordan News](https://www.jordannews.jo/Section-109/News/Experts-Urge-Jordan-to-Update-National-AI-Strategy-After-Strong-Showing-in-Global-Responsible-AI-Index-54401)
- Lebanon: June 2025 MPs' bill for a National Authority for AI — [LBCI](https://www.lbcgroup.tv/news/news-bulletin-reports/859305/artificial-intelligence-real-obstacles-lebanons-struggle-to-regulate-t/en)
- Iraq: strategy status conflicting; AI legislation said to be in drafting — [regulations.ai](https://regulations.ai/regulations/RAI-IQ-NA-SUMMARY-2026)
- Syria: no AI strategy or law; data protection Law 12 of 2024 — [Digital Watch](https://dig.watch/?p=588)
- Palestine: AI strategy launched 2023; data protection law still a draft — [trade.gov](https://www.trade.gov/market-intelligence/west-bank-palestinian-national-strategy-artificial-intelligence); [law.ungovr.org](https://law.ungovr.org/ai/ps)
- Armenia: law requiring labels on AI-generated broadcast content adopted April 2026; ministry-renaming bill August 2026; no AI strategy — [PanARMENIAN](https://panarmenian.net/m/eng/news/332384/); [Armenpress](https://armenpress.am/en/article/1259038); [JAMnews](https://jam-news.net/?p=223659)
- Azerbaijan: AI Strategy 2025–2028 (March 2025) with a legal framework due by 2027 — [Oxford AI Atlas](https://www.techandjustice.bsg.ox.ac.uk/azerbaijans-ai-integration-in-criminal-justice-challenges-and-progress-ai-atlas)
- Georgia: national AI strategy in preparation (July 2026) — [Imedi](https://info.imedi.ge/en/economy/10426/georgian-economy-minister-georgias-digital-transformation-aims-to-create-opportunities-ensure-every-citizen-benefits-from-digital-economy)

### Inferences
- One site's claim that Israel enacted an "AI Basic Act" effective 14 January 2026 is contradicted by every other source and was discarded.
- Türkiye is coded `targeted_binding_rules` on the advertising rule alone; its effective date is unverified, so this coding is fragile.

### Gaps
- Yemen: nothing found. Lebanon and Iraq strategies, Jordan 2026 developments, Türkiye KVKK generative-AI guidance and bill committee status, Israel's first-strategy year and Amendment 13 details: not verified this session.
- Cyprus: whether the House voted on the AI law after September 2026; the strategy approval is known from a headline only.

## Data protection law for each

### Takeaway
Most jurisdictions have a data protection statute; Pakistan, Iran, Iraq and Palestine have drafts only; Afghanistan and Yemen have none; the Maldives is unknown.

### Cited Findings
- India DPDP Act 2023 with Rules phased to May 2027 — [AZB & Partners](https://www.azbpartners.com/bank/update-indias-digital-personal-data-protection-framework-comes-into-effect/)
- Bangladesh Personal Data Protection Ordinance 2025 — [Daily Star](https://www.thedailystar.net/tech-startup/news/bangladeshs-personal-data-protection-ordinance-2025-key-takeaways-4015401)
- Pakistan has no enacted personal data protection act as of 2026 — [Dawn](https://www.dawn.com/news/1971932)
- UAE Federal Decree-Law 45 of 2021 — [HSF Kramer tracker](https://www.hsfkramer.com/insights/reports/ai-tracker/uae)
- Oman PDPL fully enforced from 5 February 2026 — [Trowers & Hamlins](https://www.trowers.com/insights/personal-data-and-artificial-intelligence-recent-regulatory-developments-in-oman)
- Syria Law 12 of 2024 — [Digital Watch](https://dig.watch/?p=588)
- Palestine: no enacted law; 2025 consultation draft — [law.ungovr.org](https://law.ungovr.org/ai/ps)
- Kyrgyzstan's Digital Code covers data regulation — [FAOLEX](https://faolex.fao.org/en/documents/LEX-FAOC241874/law-no-178-digital-code-kgz-2025)

### Inferences
- Bhutan and Nepal are coded `yes` on the basis of sectoral or privacy statutes (ICM Act 2018; Individual Privacy Act 2018), not comprehensive regimes; Kuwait on a regulator's regulation.

### Gaps
- Data protection laws for Kazakhstan, Uzbekistan, Tajikistan, Turkmenistan, Saudi Arabia, Qatar, Bahrain, Kuwait, Israel (Amendment 13), Jordan, Lebanon, Türkiye, Armenia, Azerbaijan, Georgia, Nepal, Bhutan, Sri Lanka and Iran/Iraq draft status are coded from prior knowledge and were not re-verified in this session; each row says so. Maldives: unknown.
