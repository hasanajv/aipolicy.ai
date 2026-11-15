# AI Policy News: the websites the crawler reads

All 157 sources in `api/news-sources.json`, by region (news and policy). AI Policy News reads the ones marked for news; the Intelligence Hub list is in POLICY-SOURCES.md. The crawler reads each one every 30 minutes (policy-only sources once a day), honouring robots.txt. On top of these it runs one GDELT world-press search per country (196 searches, generated in `api/src/news/sources.ts`).

Tier: 1 primary source or news agency · 2 established newsroom or institute · 3 specialist or discovery.

Status: every source shows as "not yet checked" in the admin panel until its first successful read on the live server.

## Europe (40)

| Publisher | Kind | Country | Tier | Address |
|---|---|---|---|---|
| Aleph Alpha | AI company | DE | 1 | <https://aleph-alpha.com> |
| Council of the EU — Press releases | Government | EU | 1 | <https://www.consilium.europa.eu/en/press/press-releases/> |
| EU — Shaping Europe's digital future (AI Office) | Government | EU | 1 | <https://digital-strategy.ec.europa.eu/en/news> |
| European Commission — Press corner | Government | EU | 1 | <https://ec.europa.eu/commission/presscorner/home/en> |
| European Data Protection Board — News | Regulator | EU | 1 | <https://www.edpb.europa.eu/news/news_en> |
| European Data Protection Supervisor — News | Regulator | EU | 1 | <https://www.edps.europa.eu/press-publications/press-news_en> |
| European Parliament — Press room | Parliament | EU | 1 | <https://www.europarl.europa.eu/news/en/press-room> |
| France — CNIL | Regulator | FR | 1 | <https://www.cnil.fr/fr/actualites> |
| Germany — Bundesnetzagentur | Regulator | DE | 1 | <https://www.bundesnetzagentur.de> |
| Germany — Federal Data Protection Commissioner (BfDI) | Regulator | DE | 1 | <https://www.bfdi.bund.de> |
| Germany — Federal Office for Information Security (BSI) | Regulator | DE | 1 | <https://www.bsi.bund.de> |
| Google DeepMind — Blog | AI company | GB | 1 | <https://deepmind.google/discover/blog/> |
| Ireland — Data Protection Commission | Regulator | IE | 1 | <https://www.dataprotection.ie> |
| Italy — AgID | Government | IT | 1 | <https://www.agid.gov.it> |
| Italy — Garante per la protezione dei dati personali | Regulator | IT | 1 | <https://www.garanteprivacy.it> |
| Mistral AI — News | AI company | FR | 1 | <https://mistral.ai/news> |
| Netherlands — Autoriteit Persoonsgegevens | Regulator | NL | 1 | <https://www.autoriteitpersoonsgegevens.nl> |
| Spain — AEPD | Regulator | ES | 1 | <https://www.aepd.es> |
| Swiss FDPIC (EDÖB) | Regulator | CH | 1 | <https://www.edoeb.admin.ch> |
| Swiss Federal Council — Media releases | Government | CH | 1 | <https://www.admin.ch/gov/en/start/documentation/media-releases.html> |
| Swiss Federal Office of Communications (OFCOM) | Government | CH | 1 | <https://www.bakom.admin.ch> |
| UK AI Security Institute | Government | GB | 1 | <https://www.aisi.gov.uk> |
| UK Competition and Markets Authority | Regulator | GB | 1 | <https://www.gov.uk/government/organisations/competition-and-markets-authority> |
| UK Department for Science, Innovation and Technology | Government | GB | 1 | <https://www.gov.uk/government/organisations/department-for-science-innovation-and-technology> |
| UK Information Commissioner's Office — News | Regulator | GB | 1 | <https://ico.org.uk/about-the-ico/media-centre/news-and-blogs/> |
| Ada Lovelace Institute | Research institute | — | 2 | <https://www.adalovelaceinstitute.org> |
| AlgorithmWatch | Civil society | — | 2 | <https://algorithmwatch.org/en/> |
| BBC News — Technology | Newsroom | GB | 2 | <https://feeds.bbci.co.uk/news/technology/rss.xml> |
| Centre for the Governance of AI | Research institute | — | 2 | <https://www.governance.ai> |
| Deutsche Welle | Newsroom | DE | 2 | <https://www.dw.com/en/> |
| El País — Tecnología | Newsroom | ES | 2 | <https://elpais.com/tecnologia/> |
| Euractiv | Newsroom | EU | 2 | <https://www.euractiv.com> |
| Euronews Next | Newsroom | EU | 2 | <https://www.euronews.com/next> |
| Le Monde — Pixels | Newsroom | FR | 2 | <https://www.lemonde.fr/pixels/> |
| POLITICO Europe — Technology | Newsroom | EU | 2 | <https://www.politico.eu/section/technology/> |
| SWI swissinfo.ch | Newsroom | CH | 2 | <https://www.swissinfo.ch/eng/> |
| Science|Business | Specialist outlet | EU | 2 | <https://sciencebusiness.net> |
| The Guardian — Artificial intelligence | Newsroom | GB | 2 | <https://www.theguardian.com/technology/artificialintelligenceai/rss> |
| heise online | Specialist outlet | DE | 2 | <https://www.heise.de> |
| netzpolitik.org | Specialist outlet | DE | 2 | <https://netzpolitik.org> |

## Americas (36)

| Publisher | Kind | Country | Tier | Address |
|---|---|---|---|---|
| AWS — Machine Learning Blog | AI company | US | 1 | <https://aws.amazon.com/blogs/machine-learning/> |
| Agência Brasil | News agency | BR | 1 | <https://agenciabrasil.ebc.com.br> |
| Anthropic — News | AI company | US | 1 | <https://www.anthropic.com/news> |
| Apple Machine Learning Research | AI company | US | 1 | <https://machinelearning.apple.com> |
| Brazil — ANPD | Regulator | BR | 1 | <https://www.gov.br/anpd/pt-br> |
| Brazil — Ministry of Science, Technology and Innovation | Government | BR | 1 | <https://www.gov.br/mcti/pt-br> |
| Brazil — Senado Notícias | Parliament | BR | 1 | <https://www12.senado.leg.br/noticias> |
| Canada — Innovation, Science and Economic Development | Government | CA | 1 | <https://ised-isde.canada.ca/site/ised/en> |
| Canada — Office of the Privacy Commissioner | Regulator | CA | 1 | <https://www.priv.gc.ca/en/> |
| Cohere — Blog | AI company | CA | 1 | <https://cohere.com/blog> |
| Google — AI | AI company | US | 1 | <https://blog.google/technology/ai/> |
| IBM Newsroom | AI company | US | 1 | <https://newsroom.ibm.com> |
| Meta AI — Blog | AI company | US | 1 | <https://ai.meta.com/blog/> |
| Microsoft On the Issues | AI company | US | 1 | <https://blogs.microsoft.com/on-the-issues/> |
| Microsoft — AI Blog | AI company | US | 1 | <https://blogs.microsoft.com/ai/> |
| NVIDIA Newsroom | AI company | US | 1 | <https://nvidianews.nvidia.com> |
| OpenAI — News | AI company | US | 1 | <https://openai.com/news/> |
| The White House — News | Government | US | 1 | <https://www.whitehouse.gov/news/> |
| US Copyright Office — Artificial intelligence | Government | US | 1 | <https://www.copyright.gov/ai/> |
| US Federal Register | Government | US | 1 | <https://www.federalregister.gov> |
| US Federal Trade Commission — Press releases | Regulator | US | 1 | <https://www.ftc.gov/news-events/news/press-releases> |
| US NIST — Artificial intelligence | Government | US | 1 | <https://www.nist.gov/artificial-intelligence> |
| xAI — News | AI company | US | 1 | <https://x.ai/news> |
| AI Now Institute | Research institute | — | 2 | <https://ainowinstitute.org> |
| Bloomberg Línea | Newsroom | — | 2 | <https://www.bloomberglinea.com> |
| Brookings — Artificial intelligence | Research institute | — | 2 | <https://www.brookings.edu/topics/artificial-intelligence/> |
| CSET (Georgetown) | Research institute | — | 2 | <https://cset.georgetown.edu> |
| Data & Society | Research institute | — | 2 | <https://datasociety.net> |
| Derechos Digitales | Civil society | — | 2 | <https://www.derechosdigitales.org> |
| EFF — Deeplinks | Civil society | — | 2 | <https://www.eff.org/deeplinks> |
| Folha de S.Paulo — Tec | Newsroom | BR | 2 | <https://www1.folha.uol.com.br/tec/> |
| Infobae — Tecno | Newsroom | AR | 2 | <https://www.infobae.com/tecno/> |
| MIT Technology Review | Specialist outlet | US | 2 | <https://www.technologyreview.com/feed/> |
| Stanford HAI — News | Research institute | — | 2 | <https://hai.stanford.edu/news> |
| Lawfare | Specialist outlet | US | 3 | <https://www.lawfaremedia.org> |
| TechCrunch — AI | Specialist outlet | US | 3 | <https://techcrunch.com/category/artificial-intelligence/feed/> |

## Asia (33)

| Publisher | Kind | Country | Tier | Address |
|---|---|---|---|---|
| ANTARA News | News agency | ID | 1 | <https://en.antaranews.com> |
| China — Cyberspace Administration | Regulator | CN | 1 | <https://www.cac.gov.cn> |
| China — Ministry of Industry and Information Technology | Government | CN | 1 | <https://www.miit.gov.cn> |
| China — State Council (English) | Government | CN | 1 | <https://english.www.gov.cn> |
| DeepSeek | AI company | CN | 1 | <https://www.deepseek.com> |
| India — Ministry of Electronics and IT | Government | IN | 1 | <https://www.meity.gov.in> |
| India — Press Information Bureau | Government | IN | 1 | <https://pib.gov.in> |
| IndiaAI | Government | IN | 1 | <https://indiaai.gov.in> |
| Japan AI Safety Institute | Government | JP | 1 | <https://aisi.go.jp> |
| Japan — METI | Government | JP | 1 | <https://www.meti.go.jp/english/> |
| Japan — Personal Information Protection Commission | Regulator | JP | 1 | <https://www.ppc.go.jp/en/> |
| Korea — Ministry of Science and ICT | Government | KR | 1 | <https://www.msit.go.kr/eng/> |
| Korea — Personal Information Protection Commission | Regulator | KR | 1 | <https://www.pipc.go.kr/eng/> |
| Kyodo News | News agency | JP | 1 | <https://english.kyodonews.net> |
| Qwen (Alibaba) — Blog | AI company | CN | 1 | <https://qwenlm.github.io/blog/> |
| Saudi Arabia — SDAIA | Government | SA | 1 | <https://sdaia.gov.sa> |
| Singapore — IMDA | Regulator | SG | 1 | <https://www.imda.gov.sg> |
| Singapore — PDPC | Regulator | SG | 1 | <https://www.pdpc.gov.sg> |
| Singapore — Smart Nation | Government | SG | 1 | <https://www.smartnation.gov.sg> |
| UAE — Artificial Intelligence Office | Government | AE | 1 | <https://ai.gov.ae> |
| Yonhap News Agency | News agency | KR | 1 | <https://en.yna.co.kr> |
| Al Jazeera | Newsroom | QA | 2 | <https://www.aljazeera.com> |
| Arab News | Newsroom | SA | 2 | <https://www.arabnews.com> |
| Caixin Global | Newsroom | CN | 2 | <https://www.caixinglobal.com> |
| Nikkei Asia | Newsroom | JP | 2 | <https://asia.nikkei.com> |
| South China Morning Post — Tech | Newsroom | CN | 2 | <https://www.scmp.com/tech> |
| The Economic Times — Tech | Newsroom | IN | 2 | <https://economictimes.indiatimes.com/tech> |
| The Hindu — Technology | Newsroom | IN | 2 | <https://www.thehindu.com/sci-tech/technology/> |
| The Japan Times | Newsroom | JP | 2 | <https://www.japantimes.co.jp> |
| The Korea Herald | Newsroom | KR | 2 | <https://www.koreaherald.com> |
| The National | Newsroom | AE | 2 | <https://www.thenationalnews.com> |
| The Straits Times — Tech | Newsroom | SG | 2 | <https://www.straitstimes.com/tech> |
| Xinhua (English) | News agency | CN | 2 | <https://english.news.cn> |

## Africa (14)

| Publisher | Kind | Country | Tier | Address |
|---|---|---|---|---|
| African Union — News | Multilateral body | INT | 1 | <https://au.int/en/newsevents> |
| Egypt — Ministry of Communications and IT | Government | EG | 1 | <https://mcit.gov.eg> |
| Kenya — Office of the Data Protection Commissioner | Regulator | KE | 1 | <https://www.odpc.go.ke> |
| Nigeria — NITDA | Government | NG | 1 | <https://nitda.gov.ng> |
| Rwanda — Ministry of ICT and Innovation | Government | RW | 1 | <https://www.minict.gov.rw> |
| Smart Africa | Multilateral body | INT | 1 | <https://smartafrica.org> |
| South Africa — Information Regulator | Regulator | ZA | 1 | <https://inforegulator.org.za> |
| Africanews | Newsroom | — | 2 | <https://www.africanews.com> |
| Daily Maverick | Newsroom | ZA | 2 | <https://www.dailymaverick.co.za> |
| Nation | Newsroom | KE | 2 | <https://nation.africa> |
| Premium Times | Newsroom | NG | 2 | <https://www.premiumtimesng.com> |
| Research ICT Africa | Research institute | — | 2 | <https://researchictafrica.net> |
| TechCabal | Specialist outlet | NG | 2 | <https://techcabal.com> |
| Techpoint Africa | Specialist outlet | NG | 2 | <https://techpoint.africa> |

## Oceania (8)

| Publisher | Kind | Country | Tier | Address |
|---|---|---|---|---|
| Australia — Department of Industry, Science and Resources | Government | AU | 1 | <https://www.industry.gov.au> |
| Australia — OAIC | Regulator | AU | 1 | <https://www.oaic.gov.au> |
| Australia — eSafety Commissioner | Regulator | AU | 1 | <https://www.esafety.gov.au> |
| New Zealand — MBIE | Government | NZ | 1 | <https://www.mbie.govt.nz> |
| ABC News (Australia) — Science | Newsroom | AU | 2 | <https://www.abc.net.au/news/science> |
| Australian Financial Review — Technology | Newsroom | AU | 2 | <https://www.afr.com/technology> |
| RNZ | Newsroom | NZ | 2 | <https://www.rnz.co.nz> |
| iTnews | Specialist outlet | AU | 3 | <https://www.itnews.com.au> |

## International (26)

| Publisher | Kind | Country | Tier | Address |
|---|---|---|---|---|
| AFP | News agency | — | 1 | <https://www.afp.com/en> |
| Associated Press — Artificial intelligence | News agency | — | 1 | <https://apnews.com/hub/artificial-intelligence> |
| CEN-CENELEC — News | Standards body | INT | 1 | <https://www.cencenelec.eu/news-and-events/news/> |
| Council of Europe — Artificial intelligence | Multilateral body | INT | 1 | <https://www.coe.int/en/web/artificial-intelligence> |
| Hugging Face — Blog | AI company | — | 1 | <https://huggingface.co/blog> |
| IEEE Standards Association | Standards body | INT | 1 | <https://standards.ieee.org> |
| ISO/IEC JTC 1/SC 42 — Artificial intelligence | Standards body | INT | 1 | <https://www.iso.org/committee/6794475.html> |
| ITU — AI for Good | Multilateral body | INT | 1 | <https://aiforgood.itu.int> |
| OECD AI Incidents Monitor | Multilateral body | INT | 1 | <https://oecd.ai/en/incidents> |
| OECD.AI Policy Observatory | Multilateral body | INT | 1 | <https://oecd.ai/en/> |
| Reuters — Artificial intelligence | News agency | — | 1 | <https://www.reuters.com/technology/artificial-intelligence/> |
| UN Office for Digital and Emerging Technologies | Multilateral body | INT | 1 | <https://www.un.org/digital-emerging-technologies/> |
| UNESCO — Artificial intelligence | Multilateral body | INT | 1 | <https://www.unesco.org/en/artificial-intelligence> |
| AI Incident Database | Civil society | — | 2 | <https://incidentdatabase.ai> |
| ARTICLE 19 | Civil society | — | 2 | <https://www.article19.org> |
| Access Now | Civil society | — | 2 | <https://www.accessnow.org> |
| Epoch AI | Research institute | — | 2 | <https://epoch.ai> |
| Financial Times — Artificial intelligence | Newsroom | — | 2 | <https://www.ft.com/artificial-intelligence> |
| Future of Life Institute | Civil society | — | 2 | <https://futureoflife.org> |
| IAPP — News | Specialist outlet | — | 2 | <https://iapp.org/news/> |
| IEEE Spectrum — AI | Specialist outlet | — | 2 | <https://spectrum.ieee.org/topic/artificial-intelligence/> |
| Nature — News | Specialist outlet | — | 2 | <https://www.nature.com/news> |
| Partnership on AI | Civil society | — | 2 | <https://partnershiponai.org> |
| Rest of World | Newsroom | — | 2 | <https://restofworld.org> |
| Tech Policy Press | Specialist outlet | — | 3 | <https://www.techpolicy.press> |
| World press (GDELT) | Search | — | 3 | <https://www.gdeltproject.org> |
