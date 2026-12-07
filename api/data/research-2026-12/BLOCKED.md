# Hosts that could not be reached during the December 2026 research

One line per host: host | what happened | dataset and helper | date. Blocks are recorded, never worked around.

- cpdp.bg | TLS certificate could not be verified through the session proxy (curl error 60); not retried with verification off | where-to-turn batch 1 (Bulgaria DPA) | 2026-12-07
- uodo.gov.pl | TLS certificate could not be verified through the session proxy (curl error 60) | where-to-turn batch 1 (Poland DPA) | 2026-12-07
- www.gov.cy (redirect target of dataprotection.gov.cy) | HTTP 403 from the site's web application firewall | where-to-turn batch 1 (Cyprus DPA) | 2026-12-07
- tietosuoja.fi | HTTP 403, automated-access challenge page | where-to-turn batch 1 (Finland DPA) | 2026-12-07
- vdai.lrv.lt | HTTP 403, automated-access challenge page | where-to-turn batch 1 (Lithuania DPA) | 2026-12-07
- eur-lex.europa.eu | HTTP 202 with an empty body (automated-access challenge) | where-to-turn batch 1; EU law texts were read from the Publications Office instead (publications.europa.eu, official) | 2026-12-07
- www.antidiskriminierungsstelle.de | no response (connection failed) | where-to-turn batch 1 (Germany equality route) | 2026-12-07
- calcivilrights.ca.gov | HTTP 403 | where-to-turn batch 2 (California Civil Rights Department) | 2026-12-07
- www.oaic.gov.au | HTTP 403 | where-to-turn batch 2 (Australia privacy regulator) | 2026-12-07
- humanrights.gov.au | HTTP 403 | where-to-turn batch 2 (Australian Human Rights Commission) | 2026-12-07
- www.ombudsman.gov.au | HTTP 403 | where-to-turn batch 2 (Commonwealth Ombudsman) | 2026-12-07
- www.afca.org.au | HTTP 403 | where-to-turn batch 2 (Australian Financial Complaints Authority) | 2026-12-07
- www.12377.cn | HTTP 403 | where-to-turn batch 2 (China, CAC reporting centre) | 2026-12-07
- www.dpb.gov.in and dpb.gov.in | proxy could not connect (CONNECT tunnel failed, HTTP 502) | where-to-turn batch 2 (Data Protection Board of India) | 2026-12-07
- www.meity.gov.in | HTTP 403 | where-to-turn batch 2 (India) | 2026-12-07
- www.indiacode.nic.in | HTTP 403 | where-to-turn batch 2 (India, DPDP Act text) | 2026-12-07
- cms.rbi.org.in | connection reset | where-to-turn batch 2 (India, RBI complaint system); www.rbi.org.in was reachable | 2026-12-07
- www.ilga.gov | TLS certificate could not be verified through the session proxy (curl error 60); not retried with verification off | where-to-turn batch 2 (Illinois Public Act 103-0804) | 2026-12-07
- www.ecfr.gov | redirected to an automated-access challenge at unblock.federalregister.gov | where-to-turn batch 2 (US Regulation B) | 2026-12-07
- uscode.house.gov | HTTP 404 on section view addresses | where-to-turn batch 2; U.S. Code read from www.govinfo.gov (official, 2023 edition) instead | 2026-12-07
- www.pipc.go.kr (page /eng/user/lgp/ntp/reportingInfringement.do) | connection reset, twice; the English home page was reachable | where-to-turn batch 2 (Korea) | 2026-12-07
- www.law.go.kr, www.fedlex.admin.ch, www.diskrimineringsnemnda.no, reportfraud.ftc.gov | not blocked, but the page text is loaded by script and could not be read with a plain request (Swiss law was read from fedlex.data.admin.ch, official) | where-to-turn batch 2 | 2026-12-07
- www.g42.ai | HTTP 403 on the framework PDF address | commitments batch 1 (G42 safety framework, Seoul commitments) | 2026-12-07
- ai.meta.com | HTTP 500 on /static-resource/meta-frontier-ai-framework/ (not a block; the document could not be opened; Meta's announcement on about.fb.com was reachable) | commitments batch 1 | 2026-12-07
- x.ai | the framework address redirected to spacexsi.com and returned HTTP 404 (not a block; document not found at the address tried) | commitments batch 1 (xAI, Seoul commitments) | 2026-12-07
- x.ai | HTTP 403 on /safety (the framework PDF address tried in batch 1 still redirects to spacexsi.com and returns HTTP 404) | commitments batch 2 (xAI safety framework) | 2026-12-07
- ai.meta.com | HTTP 500 again on /static-resource/meta-frontier-ai-framework (first version, February 2025; not a block). Version 2 at /static-resource/Meta_Advanced-AI-Scaling-Framework-v2 was reachable | commitments batch 2 | 2026-12-07
- www.gov.uk | HTTP 404 on a guessed address for the AI safety institutes network mission statement (not a block; the NIST fact sheet was used instead) | commitments batch 2 | 2026-12-07
- www.contractsfinder.service.gov.uk (notice pages /notice/<id>) | HTTP 403 on the human-readable notice pages; the site's official API (/api/rest/2/...) and its search page were reachable and were used instead | procurement batch 1 (UK) | 2026-12-07
- www.find-tender.service.gov.uk (notice pages /Notice/<id>) | HTTP 403 on the human-readable notice pages; the official OCDS API (/api/1.0/ocdsReleasePackages) was reachable and was used instead. Separately, not a block: the API's "next page" link for February 2026 pointed to itself, so pages were read by time window from there on | procurement batch 1 (UK) | 2026-12-07
- api.sam.gov (/opportunities/v2/search) | HTTP 404 without an API key (not a network block; the official keyed interface needs a free SAM.gov API key, which the project does not hold). The search interface used by the public SAM.gov website (sam.gov/api/prod/sgs/v1/search and /opps/v2/opportunities/<id>) was reachable and was used instead | procurement batch 2 (US) | 2026-12-07
- api.ted.europa.eu, api.usaspending.gov | reachable; no block. Limits met, not blocks: the TED search ignores two-letter words and caps a query at 15,000 results; USAspending needs keywords of three or more characters | procurement batch 2 | 2026-12-07
