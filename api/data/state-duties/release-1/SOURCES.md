# Duties on the state, release 1: sources

Read on 1 December 2026. Official sources only are cited as evidence. Pages that are not official were used as leads to find official addresses and are listed separately; they are never evidence.

## Law texts (saved in the repository)

| Law | File | sha256 | Official address |
|---|---|---|---|
| EU AI Act | api/data/law-provisions/texts/eu-consol.txt | `d1eb54d46577e6c28a41aad9d1ae49bb3f09dbdc76cd75cc220d1df3afcc6a2b` | https://eur-lex.europa.eu/eli/reg/2024/1689/oj |
| Italy Law 132/2025 | api/data/law-provisions/texts/it-l132-2025.txt | `00fe155f5693346c610a93055b2c2ce2672fe9aab3980d08f896c469c66e9cba` | https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:legge:2025-09-23;132 |
| Korea AI Basic Act | api/data/law-provisions/texts/kr-b2.txt | `3e18f587c3ae9294b9c0ad2d83a0742754ec3ad14383eb7be23516e771c1973e` | https://www.law.go.kr/법령/인공지능발전과신뢰기반조성등에관한기본법 |
| Colorado SB 26-189 | api/data/law-provisions/texts/co-clean.txt | `bc37164226dde543b347b46fb89c6761573c2f546165e138ea0c1ea472538704` | https://leg.colorado.gov/bills/sb26-189 |
| California SB 53 | api/data/law-provisions/texts/ca-sb53.txt | `5b039aeaf659e58fcca97556a1f542aff8af3dd64697e81e2e3079f6fbaf34e5` | https://leginfo.legislature.ca.gov/faces/billNavClient.xhtml?bill_id=202520260SB53 |
| Texas HB 149 | api/data/law-provisions/texts/tx-flat.txt | `8716dde1f13fb5ad836208ecbbced4d97d287b6012ee2b8276a3e573b33ff628` | https://capitol.texas.gov/tlodocs/89R/billtext/html/HB00149F.htm |
| Korea Enforcement Decree (evidence for SD-kr-ai-basic-act-007) | api/data/law-provisions/texts/kr-decree.txt | `44434bd1a1465615fe36a24564c7be0edc774de940bddc846de3dfa22097b3c9` | https://www.law.go.kr/법령/인공지능발전과신뢰기반조성등에관한기본법시행령 |

EU 2024 text for the deadline comparison: https://publications.europa.eu/resource/celex/32024R1689 (served the English HTML of OJ L, 2024/1689, 12.7.2024 from the Publications Office repository); sha256 of the extracted text `8e047d3fb5621ab6d58ec8abb458e7d0cce4de46131633269f0367aad80a7b7d`; not saved.

## Evidence pages

| Address | Publisher | Kind | Retrieved (UTC) | sha256 of the page as fetched | Used for |
|---|---|---|---|---|---|
| https://ai-act-service-desk.ec.europa.eu/en/guidelines-classification-high-risk-ai-systems | European Commission (AI Act Service Desk) | eu_institution | 2026-12-01T13:57:18Z | `01f3d1e983d04ff81dc5d73efc44eef04e56c76039353bcad48fc82963c13274` | eu-ai-act-006 |
| https://digital-strategy.ec.europa.eu/en/policies/ai-board | European Commission (Directorate-General for Communications Networks, Content and Technology) | eu_institution | 2026-12-01T13:58:49Z | `b13028d9f847b530dacb863316413e250d712b439f3980bda6c2db5095a033cb` | eu-ai-act-012, eu-ai-act-014 |
| https://digital-strategy.ec.europa.eu/en/policies/contents-code-gpai | European Commission (Directorate-General for Communications Networks, Content and Technology) | eu_institution | 2026-12-01T13:58:49Z | `e7b33040054f5547b48655fdb0a00787d6e7e09dc20577721eae5185e634d888` | eu-ai-act-015 |
| https://digital-strategy.ec.europa.eu/en/consultations/commission-seeks-feedback-draft-implementing-act-establish-ai-regulatory-sandboxes-under-ai-act | European Commission (Directorate-General for Communications Networks, Content and Technology) | eu_institution | 2026-12-01T13:59:36Z | `4d0ccc93e350027a4513f1733924f6995413e1af08f884da631e7333501981f9` | eu-ai-act-020 |
| https://ai-act-service-desk.ec.europa.eu/en | European Commission (AI Act Service Desk) | eu_institution | 2026-12-01T13:57:07Z | `79bc6f5dbcb721e541a3835f266aac301d67de2951611d63b908e39edad1f5b8` | eu-ai-act-022 |
| https://digital-strategy.ec.europa.eu/en/policies/ai-advisory-forum | European Commission (Directorate-General for Communications Networks, Content and Technology) | eu_institution | 2026-12-01T13:58:49Z | `21364f39fcad46c8c6ca9c738d9ee4eb9e3a919729166d8ac3efa522eb7e563d` | eu-ai-act-027 |
| https://digital-strategy.ec.europa.eu/en/policies/ai-scientific-panel | European Commission (Directorate-General for Communications Networks, Content and Technology) | eu_institution | 2026-12-01T13:58:49Z | `0a4f490e6707f67f03d6c670fe1fed60e3a3f7920c19dc0f0c43779a9a4e606d` | eu-ai-act-028 |
| https://digital-strategy.ec.europa.eu/en/policies/market-surveillance-authorities-under-ai-act | European Commission (Directorate-General for Communications Networks, Content and Technology) | eu_institution | 2026-12-01T14:08:08Z | `a9da89071ce4d8f2e748433e5be5b55d2023969f69cfa720d6ffd5bf74f21e8d` | eu-ai-act-030, eu-ai-act-029:BG, eu-ai-act-029:CZ, eu-ai-act-029:DK, eu-ai-act-029:EE, and 14 more |
| https://digital-strategy.ec.europa.eu/en/consultations/ai-act-commission-issues-draft-guidance-and-reporting-template-serious-ai-incidents-and-seeks | European Commission (Directorate-General for Communications Networks, Content and Technology) | eu_institution | 2026-12-01T13:59:36Z | `cce9555cd279c35f069c3ea0a2336ca8820bf51856b08f0f0766a3eb74ce3a57` | eu-ai-act-034 |
| https://ai-act-service-desk.ec.europa.eu/en/resources | European Commission (AI Act Service Desk) | eu_institution | 2026-12-01T13:57:18Z | `3e33da4441c4653b00f5b5c1a8877f2d635ccbb385ca47dbf86d00bd6238cc1e` | eu-ai-act-039 |
| https://digital-strategy.ec.europa.eu/en/library/report-review-prohibitions-and-high-risk-ai | European Commission (Directorate-General for Communications Networks, Content and Technology) | eu_institution | 2026-12-01T13:59:36Z | `eedd3e41395e878a1614cbd2acae80fd19b83dafe4ace8494cb8fd923cb72e76` | eu-ai-act-047, eu-ai-act-053 |
| https://www.gov.cy/dmrid/mi-katigoriopoiimeno/ethnikes-armodies-arches-gia-tin-epopteia-toy-kanonismoy-gia-tin-techniti-noimosyni-ai-act/ | Republic of Cyprus, Deputy Ministry of Research, Innovation and Digital Policy | government_site | 2026-12-01T13:56:17Z | `14333f673003b6f47d60f3659e331b458b0a35a276921d2cd4e99d9825e5cd79` | eu-ai-act-029:CY |
| https://opendata.finlex.fi/finlex/avoindata/v1/akn/fi/act/statute/2025/1377/fin@ | Finlex (Ministry of Justice of Finland), open data service | government_site | 2026-12-01T13:57:39Z | `9a5d81ff745b5d69d0027e5b0fa112307edfdb9ea23f794ee88fc2ecd58b6e4e` | eu-ai-act-029:FI |
| https://njt.jog.gov.hu/jogszabaly/2025-344-20-22 | Nemzeti Jogszabálytár (National Legislation Database of Hungary) | government_site | 2026-12-01T13:56:16Z | `35d31d3ee3b3086d9fefd228673b6c07ea0a85fcbd7a571b8c0036dd0c526731` | eu-ai-act-029:HU |
| https://www.irishstatutebook.ie/eli/2025/si/366/made/en/print | Office of the Attorney General of Ireland (electronic Irish Statute Book) | government_site | 2026-12-01T13:56:15Z | `c8ed9169950caa1456ebfe96a5715eb7ea59273adccbc207818b0ee898828ac9` | eu-ai-act-029:IE |
| https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:legge:2025-09-23;132 | Normattiva (official consolidated text of Italian legislation) | official_gazette | 2026-12-01 | `00fe155f5693346c610a93055b2c2ce2672fe9aab3980d08f896c469c66e9cba` | eu-ai-act-029:IT |
| https://ai-act-service-desk.ec.europa.eu/en/national-resources | European Commission (AI Act Service Desk) | eu_institution | 2026-12-01T13:57:18Z | `b00a92c754fc4b699b91cb295a03ea5e8e3cccf84d7f80d7aaee9e1a1c73ea22` | eu-ai-act-029:LT, eu-ai-act-036:BE |
| https://www.digitalaustria.gv.at/Themen/KI/Artikel-77-AI-Act.html | Republic of Austria, Federal Chancellery (Digital Austria) | government_site | 2026-12-01T13:57:54Z | `a1b3cfd1e007afe7dceb76b9ccc99443b45c362bdb3d28b1263f68353aeca577` | eu-ai-act-036:AT |
| https://enterprise.gov.ie/en/news-and-events/department-news/2024/october/31102024.html | Government of Ireland, Department of Enterprise, Trade and Employment | government_site | 2026-12-01T13:57:39Z | `05c488e2e4d7cf1b00a012b35e038dbc0caee0cef1a2a39b2ab1ebf5dd61833c` | eu-ai-act-036:IE |
| https://www.rijksoverheid.nl/documenten/2024/11/19/lijst-met-vastgestelde-autoriteiten-ter-bescherming-van-de-grondrechten-op-grond-van-artikel-77-ai-verordening | Government of the Netherlands (Rijksoverheid.nl) | government_site | 2026-12-01T13:57:39Z | `1f29fa951332d96e3a196610f52ad0a6931148c3461e246661241939844d615a` | eu-ai-act-036:NL |
| https://www.lavoro.gov.it/documenti-e-norme/normative/pagine/decreto-ministeriale-n.-173-del-15-dicembre-2025 | Ministero del Lavoro e delle Politiche Sociali | government_site | 2026-12-01T14:01:48Z | `e490563a7ac792a8b600ad7440d2a43777c61f5885dd5207325a036fda6ac306` | it-l132-2025-007 |
| https://www.camera.it/leg19/682?atto=421&idLegislatura=19&tab=&tipoAtto=atto | Camera dei deputati | parliament_record | 2026-12-01T14:02:28Z | `06e41cd32ca42efb29ca031da47165011e8633e9d42336eca78d63471df511e9` | it-l132-2025-014 |
| https://www.camera.it/leg19/682?atto=418&idLegislatura=19&tab=&tipoAtto=atto | Camera dei deputati | parliament_record | 2026-12-01T14:02:28Z | `04579681a11d6f81f69314edf04b12fc431e4d7e93b35f6f858e6bd852050b67` | it-l132-2025-015 |
| https://www.law.go.kr/법령/인공지능발전과신뢰기반조성등에관한기본법시행령 | Korea Ministry of Government Legislation (국가법령정보센터) | official_gazette | 2026-12-01 | `44434bd1a1465615fe36a24564c7be0edc774de940bddc846de3dfa22097b3c9` | kr-ai-basic-act-007 |
| https://coag.gov/ai/ | Colorado Attorney General (Colorado Department of Law) | regulator_site | 2026-12-01T13:59:36Z | `0ed3dd2556a23f00da30973655648955125fcda647fbc1e7b658f61f9a4c2b6f` | us-co-sb26-189-001, us-co-sb26-189-002 |
| https://www.cdt.ca.gov/wp-content/uploads/2026/11/CDT-TFAIA-Annual-Report-2027.pdf | California Department of Technology | government_site | 2026-12-01T14:01:46Z | `6d2348559bed93a06be9f19bb0f66e9a9ea12b157309a03c10772592be869767` | us-ca-sb53-004 |
| https://www.texasattorneygeneral.gov/consumer-protection/file-consumer-complaint/consumer-ai-rights | Office of the Attorney General of Texas | regulator_site | 2026-12-01T14:01:46Z | `50ad27f81161e4f0289460b7a3d1ca7fd772eb744524280da2302f205459a463` | us-tx-hb149-001 |

## Places searched or declared

See `search-places.json` (83 places). Places read on 1 December 2026 and their results are in the `searches` list of each row in `delivery.json`.

| Place id | Name | Address | Required | Note |
|---|---|---|---|---|
| P-EU-SD-RES | AI Act Service Desk: Resources (guidelines, templates, legislation, policy documents) | https://ai-act-service-desk.ec.europa.eu/en/resources | True | Four listing pages were read on the search date (page=0 to page=3). |
| P-EU-RF | Shaping Europe's digital future: AI Act policy page | https://digital-strategy.ec.europa.eu/en/policies/regulatory-framework-ai | True |  |
| P-EU-SD-HOME | AI Act Service Desk and Single Information Platform: home | https://ai-act-service-desk.ec.europa.eu/en | False |  |
| P-EU-BOARD | European Artificial Intelligence Board page | https://digital-strategy.ec.europa.eu/en/policies/ai-board | False |  |
| P-EU-OFFICE | European AI Office page | https://digital-strategy.ec.europa.eu/en/policies/ai-office | False |  |
| P-EU-ENF | The enforcement framework of the AI Act | https://digital-strategy.ec.europa.eu/en/policies/enforcement-ai-act | False |  |
| P-EU-SD-NAT | AI Act Service Desk: National resources | https://ai-act-service-desk.ec.europa.eu/en/national-resources | False | Three listing pages were read on the search date. Also read for the Member-State units of Article 70. |
| P-EU-EURLEX | EUR-Lex (Official Journal; implementing and delegated acts based on Regulation (EU) 2024/1689) | https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02024R1689-20260727 | False | On the search date EUR-Lex answered program requests with HTTP 202 and an empty page, so this place could not be read. Treated as required only for duties of type implementing_rules; for those duties no "no official notice found" status is given in release 1. |
| P-EU-EDPS | EDPS: Artificial Intelligence Act pages | https://www.edps.europa.eu/artificial-intelligence/artificial-intelligence-act_en | False | Declared for the monthly check; not read in release 1. |
| P-EU-NANDO | Single Market Compliance Space: notified bodies (NANDO) | https://webgate.ec.europa.eu/single-market-compliance-space/notified-bodies | False | Declared for the monthly check; not read in release 1 (the page is built by script). |
| P-EU-MSA | Market Surveillance Authorities under the AI Act (list of single points of contact per Member State) | https://digital-strategy.ec.europa.eu/en/policies/market-surveillance-authorities-under-ai-act | True | Required for every Member State unit of Article 70. The page states "Last update 25 November 2026". |
| P-EU-FRA77 | Fundamental rights protection authorities with special powers under the AI Act (consolidated list) | https://digital-strategy.ec.europa.eu/en/policies/fundamental-rights-protection-authorities-ai-act | True | Required for every Member State unit of Article 77. On the search date the page was served (HTTP 200) with its introduction only; the consolidated list itself was not in the HTML sent to a program, so the place counts as not readable. |
| P-AT-NAT70 | Austria: national place for the AI Act authorities (Article 70) | https://www.rtr.at/rtr/service/ki-servicestelle/KI-Servicestelle.en.html | False | No single point of contact is listed by the Commission; the national AI Service Desk at RTR, listed on the Commission's national resources page, is the declared national place. Declared for the monthly check; not a required place in release 1. |
| P-AT-NAT77 | Austria: national place for the Article 77 list | https://www.digitalaustria.gv.at/Themen/KI/Artikel-77-AI-Act.html | False | Digital Austria (Federal Chancellery) page with the list. |
| P-BE-NAT70 | Belgium: national place for the AI Act authorities (Article 70) | https://economie.fgov.be/nl/themas/online/artificiele-intelligentie | False | No single point of contact is listed by the Commission; the Federal Public Service Economy AI Act page, listed on the Commission's national resources page, is the declared national place. The page is built by script and could not be read by program on the search date. Declared for the monthly check; not a required place in release 1. |
| P-BE-NAT77 | Belgium: national place for the Article 77 list | https://economie.fgov.be/nl/themas/online/artificiele-intelligentie | False | FPS Economy AI Act page; built by script, not readable by program on the search date. |
| P-BG-NAT70 | Bulgaria: national place for the AI Act authorities (Article 70) | https://crc.bg/ | False | Site of the single point of contact as linked on the European Commission page. Declared for the monthly check; not a required place in release 1. |
| P-HR-NAT70 | Croatia: national place for the AI Act authorities (Article 70) | https://rdd.gov.hr/ | False | No single point of contact is listed by the Commission; the site of the Central State Office for the Development of the Digital Society is declared as the national place (home page only was read in release 1). Declared for the monthly check; not a required place in release 1. |
| P-CY-NAT70 | Cyprus: national place for the AI Act authorities (Article 70) | https://www.gov.cy/dmrid/mi-katigoriopoiimeno/ethnikes-armodies-arches-gia-tin-epopteia-toy-kanonismoy-gia-tin-techniti-noimosyni-ai-act/ | False | Deputy Ministry of Research, Innovation and Digital Policy announcement. |
| P-CZ-NAT70 | Czech Republic: national place for the AI Act authorities (Article 70) | https://ctu.gov.cz/en/ctu | False | Site of the single point of contact as linked on the European Commission page. Declared for the monthly check; not a required place in release 1. |
| P-DK-NAT70 | Denmark: national place for the AI Act authorities (Article 70) | https://digst.dk/tilsyn/ai-forordningen/ | False | The link printed for Denmark on the European Commission page points to the Czech authority's site; the Danish Agency for Digital Government's own AI Act page is used instead. Declared for the monthly check; not a required place in release 1. |
| P-EE-NAT70 | Estonia: national place for the AI Act authorities (Article 70) | https://ttja.ee/ariklient/ohutus/tooted-teenused/tehisintellektisusteemid | False | Site of the single point of contact as linked on the European Commission page. Declared for the monthly check; not a required place in release 1. |
| P-FI-NAT70 | Finland: national place for the AI Act authorities (Article 70) | https://opendata.finlex.fi/finlex/avoindata/v1/akn/fi/act/statute/2025/1377/fin@ | False | Finlex open data: Act 1377/2025 (reading address for people: https://www.finlex.fi/fi/lainsaadanto/saadoskokoelma/2025/1377). |
| P-FI-NAT77 | Finland: national place for the Article 77 list | https://tem.fi/en/ai-regulation | False | Ministry of Economic Affairs and Employment; answered HTTP 403 to a program on the search date. |
| P-FR-NAT70 | France: national place for the AI Act authorities (Article 70) | https://www.economie.gouv.fr/dgccrf | False | Site of the single point of contact as linked on the European Commission page. Declared for the monthly check; not a required place in release 1. |
| P-DE-NAT70 | Germany: national place for the AI Act authorities (Article 70) | https://www.bundesnetzagentur.de/DE/Fachthemen/Digitales/KI/start_ki.html | False | Site of the single point of contact as linked on the European Commission page. Declared for the monthly check; not a required place in release 1. |
| P-GR-NAT70 | Greece: national place for the AI Act authorities (Article 70) | https://www.dpa.gr/en | False | Site of the single point of contact as linked on the European Commission page. Declared for the monthly check; not a required place in release 1. |
| P-HU-NAT70 | Hungary: national place for the AI Act authorities (Article 70) | https://njt.jog.gov.hu/jogszabaly/2025-344-20-22 | False | Nemzeti Jogszabálytár: Government Decree 344/2025. (X. 31.). |
| P-IE-NAT70 | Ireland: national place for the AI Act authorities (Article 70) | https://www.irishstatutebook.ie/eli/2025/si/366/made/en/print | False | electronic Irish Statute Book: S.I. No. 366/2025. |
| P-IE-NAT77 | Ireland: national place for the Article 77 list | https://enterprise.gov.ie/en/news-and-events/department-news/2024/october/31102024.html | False | Department of Enterprise, Trade and Employment news item publishing the list. |
| P-IT-NAT70 | Italy: national place for the AI Act authorities (Article 70) | https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:legge:2025-09-23;132 | False | Normattiva: Law 132/2025, Article 20. The page is built by script; the saved official text in the repository was used. |
| P-LV-NAT70 | Latvia: national place for the AI Act authorities (Article 70) | https://www.ptac.gov.lv/lv | False | Site of the single point of contact as linked on the European Commission page. Declared for the monthly check; not a required place in release 1. |
| P-LT-NAT70 | Lithuania: national place for the AI Act authorities (Article 70) | https://www.rrt.lt/ | False | Site of the single point of contact as linked on the European Commission page. Declared for the monthly check; not a required place in release 1. |
| P-LU-NAT70 | Luxembourg: national place for the AI Act authorities (Article 70) | https://cnpd.public.lu/fr.html | False | Site of the single point of contact as linked on the European Commission page. Declared for the monthly check; not a required place in release 1. |
| P-MT-NAT70 | Malta: national place for the AI Act authorities (Article 70) | https://mdia.gov.mt/services/artificial-intelligence/ | False | Site of the single point of contact as linked on the European Commission page. Declared for the monthly check; not a required place in release 1. |
| P-NL-NAT70 | Netherlands: national place for the AI Act authorities (Article 70) | https://www.rdi.nl/ | False | Site of the single point of contact as linked on the European Commission page. Declared for the monthly check; not a required place in release 1. |
| P-NL-NAT77 | Netherlands: national place for the Article 77 list | https://www.rijksoverheid.nl/documenten/2024/11/19/lijst-met-vastgestelde-autoriteiten-ter-bescherming-van-de-grondrechten-op-grond-van-artikel-77-ai-verordening | False | Rijksoverheid document page of the list. |
| P-PL-NAT70 | Poland: national place for the AI Act authorities (Article 70) | https://www.gov.pl/web/cyfryzacja/ustawa-o-systemach-ai--bezpieczny-rozwoj-sztucznej-inteligencji-w-polsce | False | Site of the single point of contact as linked on the European Commission page. Declared for the monthly check; not a required place in release 1. |
| P-PT-NAT70 | Portugal: national place for the AI Act authorities (Article 70) | https://www.anacom.pt/ | False | Site of the single point of contact as linked on the European Commission page. Declared for the monthly check; not a required place in release 1. |
| P-RO-NAT70 | Romania: national place for the AI Act authorities (Article 70) | https://www.ancom.ro/category/ai/ | False | Site of the single point of contact as linked on the European Commission page. Declared for the monthly check; not a required place in release 1. |
| P-SK-NAT70 | Slovakia: national place for the AI Act authorities (Article 70) | https://mirri.gov.sk/ | False | Site of the single point of contact as linked on the European Commission page. Declared for the monthly check; not a required place in release 1. |
| P-SI-NAT70 | Slovenia: national place for the AI Act authorities (Article 70) | https://www.akos-rs.si/ | False | Site of the single point of contact as linked on the European Commission page. Declared for the monthly check; not a required place in release 1. |
| P-ES-NAT70 | Spain: national place for the AI Act authorities (Article 70) | https://aesia.digital.gob.es/en/es | False | Site of the single point of contact as linked on the European Commission page. Declared for the monthly check; not a required place in release 1. |
| P-SE-NAT70 | Sweden: national place for the AI Act authorities (Article 70) | https://pts.se/ai/ai-forordningen/ | False | Site of the single point of contact as linked on the European Commission page. Declared for the monthly check; not a required place in release 1. |
| P-IT-GU | Gazzetta Ufficiale della Repubblica Italiana | https://www.gazzettaufficiale.it/ | True | Could not be searched by program on the search date (the search needs a form session; the ELI address of the law timed out). |
| P-IT-NORM | Normattiva | https://www.normattiva.it/ | True | Pages are built by script; not readable by program on the search date. |
| P-IT-CAMERA | Atti del Governo sottoposti a parere (XIX legislatura) | https://www.camera.it/leg19/682 | False |  |
| P-IT-LAVORO | Normativa: decreti ministeriali | https://www.lavoro.gov.it/documenti-e-norme/normative/ | False |  |
| P-IT-SALUTE | Ministry of Health site | https://www.salute.gov.it/ | False | Declared for the monthly check; the address tried in release 1 answered HTTP 404. |
| P-KR-LAW | Korea Law Information Center (국가법령정보센터): statutes, decrees and administrative rules | https://www.law.go.kr/ | True | Pages are built by script; in release 1 the saved official texts in the repository were used, and the administrative-rule search could not be read by program. |
| P-KR-MSIT | MSIT press releases and notices | https://www.msit.go.kr/ | True | The search result lists could not be read by program on the search date. |
| P-CO-AG | ADMT and Chatbot Safety rulemaking page | https://coag.gov/ai/ | True |  |
| P-CO-SOS | Code of Colorado Regulations and rulemaking filings | https://www.sos.state.co.us/CCR/ | False | Declared for the monthly check; not read in release 1. |
| P-CA-OES | Cal OES site | https://www.caloes.ca.gov/ | True | Home page only was read in release 1; the term search of the whole site could not be run by program. |
| P-CA-CDT | CDT reports | https://www.cdt.ca.gov/ | True |  |
| P-CA-AG | Attorney General site | https://oag.ca.gov/ | True | Declared for the monthly check; not read in release 1 (first report due 1 January 2027). |
| P-CA-GOVOPS | GovOps site | https://www.govops.ca.gov/ | True | The address tried in release 1 answered HTTP 404. |
| P-CA-LEG | Committee hearing papers | https://apcp.assembly.ca.gov/ | False |  |
| P-TX-AG | Consumer protection: file a complaint; Consumer AI Rights | https://www.texasattorneygeneral.gov/consumer-protection/file-consumer-complaint/consumer-ai-rights | True |  |
| P-TX-DIR | DIR artificial intelligence pages | https://dir.texas.gov/artificial-intelligence | True | Answered HTTP 403 to a program on the search date. |
| P-TX-GOV | Appointments | https://gov.texas.gov/news/category/appointment | True | Declared for the monthly check; not read in release 1. |

(The 22 Article 77 national places without an address are in the JSON file, to be filled by a person.)

## Leads only (not evidence)

- artificialintelligenceact.eu, "Overview of all AI Act National Implementation Plans" (Future of Life Institute): used to find the addresses of national official acts (Cyprus, Denmark, Finland, Hungary, Ireland, Italy, Lithuania, Malta, Slovenia and others). Its statement that all 27 Member States appear in the Commission's consolidated Article 77 list is a lead that aipolicy could not confirm at the Commission page.
- Web search result lists: used to find official addresses (enterprise.gov.ie, rijksoverheid.nl, digitalaustria.gv.at, camera.it, lavoro.gov.it, texasattorneygeneral.gov, cdt.ca.gov, apcp.assembly.ca.gov, digital-strategy.ec.europa.eu).
- Law-firm and news pages that appeared in search results were not opened as sources.

## Official addresses that could not be read by program on 1 December 2026

- eur-lex.europa.eu (HTTP 202, empty page).
- digital-strategy.ec.europa.eu/en/policies/fundamental-rights-protection-authorities-ai-act (HTTP 200, list not in the HTML).
- www.gazzettaufficiale.it ELI address of Law 132/2025 (timed out); www.normattiva.it and www.law.go.kr (pages built by script).
- tem.fi, eimin.lrv.lt, www.mdia.gov.mt, dir.texas.gov (HTTP 403); www.retsinformation.dk, pisrs.si, economie.fgov.be, digst.dk (pages built by script).
- coag.gov adopted-rules .docx file (HTTP 202).
- www.msit.go.kr search lists (results not in the HTML).
