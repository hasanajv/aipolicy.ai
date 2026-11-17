# AI policy and regulation in the Americas (snapshot 16 November 2026)

Method note (read first). Live web searches were run on 16 November 2026 (about 30 queries) until the session's shared search budget was exhausted. Direct page fetches failed because most hosts are outside this session's network allow-list (e.g. `leg.colorado.gov`, `www.consumerfinancemonitor.com`, `www.multistate.ai`), so findings rest on search-result summaries of the cited pages, not on pages opened in full. Where a fact comes only from background knowledge (mostly pre-2025 facts such as data protection laws and enactment dates), the JSON `notes` field says so and confidence is lowered. Searches for Uruguay, Panama, Chile data protection, the small Caribbean states, Trinidad and Tobago and Canadian soft law could not be run. Structured data: `americas.json` (35 jurisdictions, 76 instruments; validated with `python -m json.tool`).

## United States, federal

### Takeaway
There is still no horizontal federal AI law and no enacted federal preemption of state AI laws; federal policy runs through executive orders, OMB memoranda, the AI Action Plan, export-control rules and one targeted statute (TAKE IT DOWN Act), while the administration presses Congress and the courts to override state laws.

### Cited Findings
- The December 2025 executive order (signed 11 December 2025) directs agencies to identify and challenge state AI laws and created a DOJ-led litigation task force; a Commerce evaluation of "onerous" state laws due 11 March 2026 reportedly passed without release — [Ropes & Gray](https://www.ropesgray.com/en/insights/alerts/2026/03/examining-the-landscape-and-limitations-of-the-federal-push-to-override-state-ai-regulation); [Fisher Phillips](https://www.fisherphillips.com/en/news-insights/congress-again-drops-bid-to-block-state-ai-laws.html)
- On 20 March 2026 the White House released the non-binding "National Policy Framework for Artificial Intelligence: Legislative Recommendations" (four pages, seven objectives), asking Congress to preempt unduly burdensome state AI laws while preserving state fraud, child and consumer protection enforcement — [Morgan Lewis](https://www.morganlewis.com/pubs/2026/03/white-house-ai-framework-puts-federal-preemption-at-the-center-of-the-debate)
- Senator Blackburn released a 300-page "TRUMP AMERICA AI Act" discussion draft on 18 March 2026 with narrower preemption — [Steptoe](https://www.steptoe.com/en/news-publications/steptechtoe-blog/white-house-releases-national-ai-policy-framework-as-congress-weighs-competing-legislative-paths.html)
- In June 2026 a bipartisan 269-page House discussion draft, the "Great American Artificial Intelligence Act of 2026", proposed a three-year freeze on state AI laws; it was reported stalled as of September 2026 — [Broadband Breakfast](https://www.broadbandbreakfast.com/ai-preemption-battle-lands-in-congress-with-substantive-discussion-draft/); [Fisher Phillips](https://www.fisherphillips.com/en/news-insights/congress-again-drops-bid-to-block-state-ai-laws.html)
- Earlier attempts failed: the Senate voted 99–1 (2025) to strip a state-law moratorium from the budget bill, and the FY2026 NDAA omitted it — [Fisher Phillips](https://www.fisherphillips.com/en/news-insights/congress-again-drops-bid-to-block-state-ai-laws.html)
- DOJ intervened on 24 April 2026 in xAI's suit against Colorado's AI Act, alleging an Equal Protection violation — [Jenner & Block](https://www.jenner.com/en/news-insights/client-alerts/doj-joins-xai-in-lawsuit-challenging-colorado-ai-act)
- The GUARD Act (S. 3062, AI chatbots and minors) was reported unanimously by the Senate Judiciary Committee on 30 April 2026; no federal chatbot law enacted — [Global Policy Watch](https://www.globalpolicywatch.com/2026/05/senate-judiciary-committee-advances-guard-act-regulating-minor-use-of-ai/)
- BIS final rule of 13 January 2026 (effective 15 January) moved licence review for Nvidia H200 / AMD MI325X exports to China and Macau from presumption of denial to case-by-case — [BIS](https://bis.gov/press-release/department-commerce-revises-license-review-policy-semiconductors-exported-china); [Covington](https://www.cov.com/en/news-and-insights/insights/2026/01/us-commerce-department-revises-license-review-policy-for-exports-of-certain-advanced-computing-commodities-to-china-and-macau)

### Inferences
- The executive order does not itself displace state law; states' laws remain operative unless enjoined or preempted by statute, so the practical effect so far is litigation pressure (Colorado) and legislative chilling.
- EO 14110 revocation (20 Jan 2025), EO 14179 (23 Jan 2025), OMB M-25-21/M-25-22 (3 Apr 2025), the AI Action Plan and EOs 14318–14320 (23 Jul 2025), the Genesis Mission EO (24 Nov 2025), the TAKE IT DOWN Act (19 May 2025) and CAISI's renaming (June 2025) are coded from background knowledge; they were not re-verified live.

### Gaps
- No source found for October–November 2026: any FY2027 NDAA preemption rider, floor action on the GUARD Act, or new federal AI statute is unverified.
- FCC and FTC actions under the December 2025 EO, BEAD funding conditions, and any DOJ suit against California laws: not found.
- Formal replacement of the rescinded "AI Diffusion" rule: not found.

## United States, states

### Takeaway
Colorado repealed and replaced its AI Act with a narrower automated-decision law (SB 26-189, signed 14 May 2026); California's and Texas's 2025 laws took effect on 1 January 2026; New York amended RAISE to mirror California SB 53 (effective 1 January 2027); 2026 enactments concentrated on chatbots/minors, provenance and frontier-model transparency.

### Cited Findings
- Colorado: SB 25B-004 (signed 28 Aug 2025) delayed SB 24-205 to 30 June 2026; SB 26-189 passed 9 May 2026 and was signed 14 May 2026, repealing and re-enacting the Act as a narrower "covered ADMT" regime with no private right of action — [Crowell](https://www.crowell.com/en/insights/client-alerts/colorado-hits-reset-on-ai-regulation-sb-26-189-repeals-and-reenacts-the-colorado-ai-act); [Snell & Wilmer](https://www.swlaw.com/publication/colorado-rewrites-its-ai-law/)
- Effective date of SB 26-189 conflicts across sources (1 January 2027 with AG rulemaking due by then, versus 12 August 2026); xAI sued on 9 April 2026 and the AG agreed to stay enforcement pending the preliminary-injunction ruling — [Jones Walker](https://www.joneswalker.com/en/insights/blogs/ai-law-blog/the-colorado-ai-law-you-prepared-for-is-gone-and-the-rulemaking-comment-window-c.html); [Jenner & Block](https://www.jenner.com/en/news-insights/client-alerts/doj-joins-xai-in-lawsuit-challenging-colorado-ai-act)
- New York: RAISE chapter amendments signed 27 March 2026 (S.8828/A.9449), moving to a transparency-and-reporting model; effective 1 January 2027; original signing reported as 16 or 19 December 2025 — [Cooley](https://www.cooley.com/news/insight/2026/2026-03-31-new-yorks-frontier-ai-law-gets-a-california-makeover-with-some-key-differences); [DWT](https://www.dwt.com/blogs/artificial-intelligence-law-advisor/2025/12/new-york-raise-act-ai-safety-rules-developers)
- California: SB 53 and SB 243 in effect 1 January 2026; SB 942 delayed to 2 August 2026 by AB 853, with further phases 1 January 2027 and 2028; SB 1000 (further amendment) sent to the Governor in 2026 — [Privacy World](https://www.privacyworld.blog/2026/09/u-s-ai-law-2026-midyear-state-update/); [Pillsbury](https://pillsburylaw.com/en/news-and-insights/new-california-ai-laws.html)
- California 2026 session: Governor acted by 30 September 2026, reportedly signing 11 AI bills including workplace protections and a chatbot risk-assessment law — [KSAT/AP](https://www.ksat.com/news/politics/2026/09/30/california-gov-gavin-newsom-signs-laws-to-protect-workers-from-ai-risks/); [California Lawyers Association](https://calawyers.org/privacy-law/2026-status-update-on-california-ai-privacy-and-other-technology-related-bills/)
- xAI has sued to block California AB 2013 (training-data transparency) — [Transformer](https://transformernews.ai/p/elon-musk-spacexai-lawsuit-threatens-ai-transparency-laws)
- Texas TRAIGA (HB 149) and Illinois HB 3773 took effect 1 January 2026; Utah's SB 149 is enforced by the Division of Consumer Protection with limited enforcement so far — [Cooley](https://www.cooley.com/news/insight/2026/2026-04-24-state-ai-laws-where-are-they-now)
- Illinois enacted a frontier AI law, the Artificial Intelligence Safety Measures Act (SB 315), effective 1 January 2027 — [DWT](https://dwt.com/blogs/artificial-intelligence-law-advisor/2026/07/illinois-frontier-ai-safety-law)
- Washington HB 2225 (companion chatbots, private right of action) signed 24 March 2026; Washington HB 1170 and Utah HB 276 (provenance) signed, in force 1 Feb 2027 and 1 Jan 2027 — [Hunton](https://hunton.com/privacy-and-cybersecurity-law-blog/washington-state-enacts-law-regulating-ai-companion-chatbots-with-private-right-of-action); [Privacy World](https://www.privacyworld.blog/2026/09/u-s-ai-law-2026-midyear-state-update/)
- New York chatbot-minors law reported signed 28 October 2026 — [Let's Data Science](https://letsdatascience.com/news/hochul-signs-new-york-law-banning-unsafe-ai-chatbot-features-6aa1137f) (single low-reliability source)

### Inferences
- Three states (California, New York, Illinois) now have frontier-model transparency statutes on a shared template, which weakens the "patchwork" argument for those rules specifically.
- Colorado's rewrite moves away from the EU-style duty-of-care model towards notice, data access and human review.

### Gaps
- Bill numbers for California's 2026 enactments; outcome of SB 1000; outcome of xAI v. Colorado and the AB 2013 suit; exact SB 26-189 effective date; details of the New York October 2026 chatbot law; Illinois HB 1806 and Virginia HB 2094 veto dates (background knowledge only).

## Canada

### Takeaway
Canada has no horizontal AI law: AIDA died in January 2025 and was not revived; the June 2026 "AI for All" strategy and Bill C-36 (privacy reform with automated-decision rules) are the current federal agenda, alongside binding public-sector rules.

### Cited Findings
- "AI for All" national strategy launched 4 June 2026 by PM Carney and Minister Evan Solomon, including a National AI Literacy Initiative and a voluntary Canada Trusted AI Certification — [Gowling WLG](https://gowlingwlg.com/en/insights-resources/articles/2026/canada-launches-ai-for-all-national-artificial-intelligence-strategy); [Michael Geist](https://www.michaelgeist.ca/2026/06/ai-for-all-details-to-follow-government-releases-a-big-spending-ai-strategy-that-is-still-short-on-the-specifics-that-matter/)
- Bill C-36, the Protecting Privacy and Consumer Data Act, tabled 15 June 2026; would repeal Part 1 of PIPEDA; contains no AIDA-equivalent; enforcement by a Digital Safety and Data Protection Commission shared with Bill C-34 (Safe Social Media Act, introduced 10 June 2026) — [ISED news release](https://www.canada.ca/en/innovation-science-economic-development/news/2026/06/government-of-canada-tables-new-legislation-to-protect-childrens-data-strengthen-privacy-and-build-trust-in-the-digital-economy.html); [Osler](https://www.osler.com/en/insights/reports/the-protecting-privacy-and-consumer-data-act-bill-c-36-key-obligations-and-enforcement-overview/)

### Inferences
- Canada has shifted from a planned AI statute to privacy-law modernisation plus voluntary trust measures.

### Gaps
- C-36/C-34 stage after June 2026; a blog reference to a "Bill C-33 (AI and Data Act)" is uncorroborated; Directive on ADM, federal public service AI strategy, voluntary code, CAISI, Quebec Law 25 and Ontario Bill 194 are coded from background knowledge (search could not be run).

## Brazil

### Takeaway
PL 2338/2023 was still not enacted as of the latest sources (August 2026): the Chamber vote was pushed to after the October 2026 elections; meanwhile ECA Digital entered into force and ANPD became a regulatory agency.

### Cited Findings
- PL 2338/2023 remains before a Chamber special committee (chair Luisa Canziani, rapporteur Aguinaldo Ribeiro); on 24 August 2026 the rapporteur said the vote would be at year-end after the elections — [Mobile Time](https://www.mobiletime.com.br/noticias/24/08/2026/marco-ia-voto-fim-do-ano/); [Congresso Nacional](https://www.congressonacional.leg.br/web/atividade/materias/-/materia/157233)
- Chamber president Hugo Motta had targeted a June 2026 vote — [Teletime](https://teletime.com.br/28/05/2026/motta-votacao-pl-da-ia-junho/)
- ECA Digital (Lei 15.211/2025) in force 17 March 2026; Lei 15.352/2026 (Feb 2026) turned ANPD into a regulatory agency — [Teletime](https://teletime.com.br/26/02/2026/lei-que-torna-anpd-agencia-e-fixa-vigencia-do-eca-digital-e-sancionada/); [Lefosse](https://lefosse.com/noticias/alerta/eca-digital-entra-em-vigor-em-17-de-marco-como-se-preparar/)

### Gaps
- Status in October–November 2026 not found. PBIA, LGPD and TSE Resolution 23.732/2024 coded from background knowledge.

## Rest of Latin America

### Takeaway
Peru is the only large Latin American country with a horizontal AI law actually applying (regulation in force 22 January 2026); El Salvador has a promotional AI law; Chile, Colombia, Mexico, Argentina, Ecuador, Paraguay, Bolivia, Venezuela, Costa Rica and Panama have bills at various stages; none besides Peru and El Salvador was enacted.

### Cited Findings
- Peru: DS 115-2025-PCM published 9 Sept 2025, in force 22 Jan 2026; first gradual-implementation deadline 10 Sept 2026 (health, education, justice, security, finance); AI Officer directive issued 2026 under ENIA 2026–2030 — [gob.pe](https://www.gob.pe/institucion/pcm/normas-legales/7133522-115-2025-pcm); [CMS](https://cms.law/en/per/publication/inteligencia-artificial-el-10-de-setiembre-vence-el-primer-plazo-de-adecuacion-a-la-ley-n.-31814-para-los-sectores-de-salud-educacion-justicia); [LP Derecho](https://lpderecho.pe/directiva-establece-perfil-responsabilidades-oficial-inteligencia-artificial-resolucion-004-2026-pcm-sgtd/)
- Chile: bill 16821-19 approved in general by the Chamber (4 Aug 2025), now in the Senate; committee reportedly approved it in general on 26 Oct 2026 with a proposed 4 Dec 2026 amendments deadline — [Cámara](https://www.camara.cl/cms/2025/08/04/camara-apoyo-en-general-regulacion-de-inteligencia-artificial-ia/); [Diario Constitucional (opinion)](https://www.diarioconstitucional.cl/opinion/ley-de-ia-en-chile-el-riesgo-de-llegar-tarde-a-regular-el-futuro)
- Colombia: government bill 043/2025 Senado not passed; PL 025/2026 Cámara filed July 2026 repeating it — [Asuntos Legales](https://www.asuntoslegales.com.co/analisis/ivan-dario-marrugo-4092298/colombia-sin-ley-de-ia-la-ultima-legislatura-de-este-congreso-arranca-con-una-deuda-pendiente-4186611); [PPU Legal](https://ppulegal.com/actualidad-legal/mas-controles-o-mas-innovacion-el-dilema-que-abre-la-nueva-ley-de-ia/)
- Argentina: no AI law; bills in Deputies; Milei (4 June 2026) proposed promoting AI "without regulating" — [Diario Judicial](https://www.diariojudicial.com/news-97386-regular-la-ia); [Ecosistema Startup](https://ecosistemastartup.com/ia-en-argentina-las-3-trampas-que-frenan-a-las-empresas/)
- Mexico: no general AI law as of mid-2026; constitutional (Art. 73) and national-law initiatives in committee; ATDT national AI plan — [ITSitio](https://www.itsitio.com/mx/inteligencia-artificial/regulacion-de-ia-en-mexico-todavia-no-hay-una-ley-general-pero-las-reglas-ya-avanzan-por-sectores/); [Expansión](https://politica.expansion.mx/congreso/2026/04/21/usar-mal-ia-mexico-castigos-propuesta-senado); [Gaceta Parlamentaria](https://gaceta.diputados.gob.mx/PDF/66/2026/feb/20260217-II-5-1.pdf)
- El Salvador: Ley de Fomento a la IA y Tecnologías (DL 234, Feb 2025) created ANIA; ANIA Resolution 0001/2025 effective 2 Sept 2025 — [Pearl Cohen](https://www.pearlcohen.com/el-salvador-is-the-first-latin-american-country-to-regulate-ai/); [PwC](https://www.pwc.com/ia/es/publicaciones/Noticias-Tax-Legal/Tax-and-legal-2025/Disposiciones-sobre-implementacion-de-IA.pdf)
- Ecuador: general AI bill archived 15 Sept 2026 (88–1); new bill filed 1 Sept 2026 — [Asamblea Nacional](https://www.asambleanacional.gob.ec/es/noticia/119354-pleno-archiva-proyecto-de-ley-de-inteligencia); [Asamblea Nacional](https://www.asambleanacional.gob.ec/es/noticia/118939-cecilia-baltazar-presenta-proyecto-de-ley-sobre-el-uso)
- Paraguay: AI bill entered the Senate late July 2026 — [Última Hora](https://www.ultimahora.com/proyecto-que-regula-la-inteligencia-artificial-ya-tuvo-entrada-en-el-senado)
- Bolivia: Senate approved bill 178/2024-2025 in October 2025 — [Correo del Sur](https://correodelsur.com/politica/20251023/senado-aprueba-proyecto-de-ley-para-regular-el-uso-de-inteligencia-artificial-en-bolivia.html)
- Venezuela: AI bill passed first discussion 19 Nov 2024, not enacted; AI ethics code (Feb 2026); Vice-Ministry of AI (May 2026) — [Mincyt](https://mincyt.gob.ve/wp-content/uploads/2026/02/Codigo_de_Etica_de_Inteligencia_Artificial_de_la_Republica_Bolivariana-1.pdf); [El Mostrador](https://www.elmostrador.cl/noticias/mundo/2026/05/30/venezuela-delcy-rodriguez-crea-viceministerio-de-inteligencia-artificial/)
- Costa Rica: ENIA 2024–2027; bill 23.771 pending — [OECD.AI](https://oecd.ai/en/dashboards/policy-initiatives/law-on-the-regulation-of-artificial-intelligence-in-costa-rica-23771); [Delfino](https://delfino.cr/2026/02/niubox-costa-rica-se-posiciona-como-referente-en-politicas-publicas-sobre-ia-en-centroamerica)
- Panama: strategy with Georgia Tech nearly complete; AI law under discussion — [La Estrella](https://www.laestrella.com.pa/economia/panama-anunciara-en-junio-o-julio-su-plan-nacional-de-ia-PH22437392)
- Dominican Republic: no AI law; Feb 2025 bill would create CONIA; ENIA 2023 is policy only — [El Caribe](https://www.elcaribe.com.do/panorama/pais/la-ia-avanza-pero-el-congreso-se-queda-atras/)
- Cuba: AI strategy approved May 2024; Ley 149/2022 data protection in force Feb 2023 — [OECD.AI](https://oecd.ai/en/dashboards/policy-initiatives/strategy-for-the-development-of-artificial-intelligence-in-cuba); [Digital Policy Alert](https://digitalpolicyalert.org/change/3363-data-protection-regulation-in-personal-data-protection-law-ley-149)
- Guatemala, Honduras, Nicaragua: no AI regulatory proposals as of Feb 2026; Guatemala began preparing a national AI strategy (Nov 2026); data protection law only in Nicaragua (Ley 787) — [Consortium Legal](https://consortiumlegal.com/en/2026/02/23/regulatory-landscape-of-artificial-intelligence-in-central-america/); [Consortium Legal](https://consortiumlegal.com/en/2025/09/29/effective-implementation-of-data-protection-in-central-america/); [Revista E&N](https://www.revistaeyn.com/centroamericaymundo/guatemala-pone-en-marcha-la-elaboracion-de-su-estrategia-nacional-de-ia-GH32600071)
- ILIA 2025 (ECLAC/CENIA, 3 Oct 2025): 85% of countries have a national AI strategy in force or in preparation; Chile leads — [ECLAC](https://www.cepal.org/en/node/72703)

### Inferences
- Election calendars (Brazil, Colombia) and changes of legislature (Bolivia) are the main reason bills stalled in 2026.
- Coding choice: El Salvador is coded `comprehensive_law_in_force` because its law is horizontal, though it is promotional, not risk-based; feature flags there are `unknown`.

### Gaps
- Uruguay (ENIA 2024–2030, Law 20.212 art. 74), Colombia CONPES 4144, Chile Ley 21.719 and National AI Policy: background knowledge only. Bolivia bill status in 2026; Panama strategy adoption; DR and Costa Rica bill stages; Mexico plan document: not verified.

## Caribbean

### Takeaway
No Caribbean state has an AI law or a verified adopted national AI strategy; Jamaica's policy is in drafting (consultation due late 2026), Trinidad and Tobago has a dedicated ministry, and regional work is led by the CTU Caribbean AI Task Force and UNESCO.

### Cited Findings
- Jamaica's National AI Task Force chair said (Oct 2026) public consultations on the national AI policy would begin within a month — [Jamaica Gleaner](https://jamaica-gleaner.com/index%2Ephp/article/business/20261018/ai-creating-workforce-and-businesses-one)
- CTU Caribbean AI Task Force final report released at the first Caribbean AI Forum (Trinidad, July 2026) — [CTU](https://ctu.int/wp-content/uploads/2026/04/Craig-Ramlal-CAITF-Report.pdf); [Jamaica Gleaner](https://jamaica-gleaner.com/article/news/20260725/caribbean-charts-united-course-artificial-intelligence)
- Trinidad and Tobago created a ministry/minister for AI (2025); UNDP (Sept 2026) notes oversight is spread across institutions — [Barbados Today](https://barbadostoday.bb/2025/09/16/trinidad-leads-with-first-ai-minister-a-new-era-for-caribbean-governance); [UNDP](https://www.undp.org/node/603281)
- Jamaica, The Bahamas and Trinidad and Tobago are "in the process of establishing" AI policy or regulatory frameworks — [ICT Pulse](https://ict-pulse.com/2026/06/the-caribbeans-ai-equation-balancing-unprecedented-efficiency-with-regulatory-realities/)

### Gaps
- Antigua & Barbuda, Barbados, Dominica, Grenada, Haiti, St Kitts & Nevis, Saint Lucia, St Vincent & the Grenadines, Belize, Guyana, Suriname: no country-specific search could be run; AI fields are `unknown`; data protection entries are background knowledge and should be re-checked (Dominica and St Vincent left `unknown`).
