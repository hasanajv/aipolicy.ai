# The four observatories: written search rules (version 2, 8 Dec 2026; OBS-9..OBS-11 added by round 2, Frontier AI; OBS-12..OBS-14 added by deep research round 2, AI Safety & Risk)

Used by the monthly research run (docs/prompts/MONTHLY-RESEARCH.md, section 2) for the Frontier AI & Commitments, AI Policy
Pipeline, AI Safety & Risk and AI & Society observatories (definitions: docs/OBSERVATORIES.md). The sources named here are
in the source registry (`api/src/modules/sources/code-sources.ts`) and linked to the observatories in
`api/src/modules/observatories/sources.ts` (developer newsrooms also in `datasets/observatory-developments/sources.ts` and
`datasets/ai-models/sources.ts`). Free public sources only. The actor's or the public body's own page is the source; other
trackers, compilations and news are leads only. Opinion pieces are excluded.

Every rule: work newest first, one time block at a time (anything with a date in the next 60 days first, then the last
3 months, the rest of the year, the previous year, then one year at a time back as far as the source goes). Record each
listing read and the date range covered, so the next run knows where to continue. Commitments have their own research
(`../commitments/`) and are not repeated here.

How a line is imported (`npm run research:import -- --dataset observatories`): a model release with a model name goes to
AI Models; a public AI investment (track "investment") to Strategic Measures; everything else is a dated development of
its observatory (Field Developments). Export controls and thresholds are kept as developments: the instruments themselves
are AI Law & Standards records (migration 355).

| Rule | Observatory | Where | What to read | Keywords (any) |
|---|---|---|---|---|
| OBS-1 | Frontier AI & Commitments | developer newsrooms already registered (`openai`, `google-deepmind`, `anthropic`, `mistral`, `meta-ai`, `microsoft-ai`, `aws-ml`, `deepseek`, `qwen`, `xai`, ...) | model releases, new variants, weights releases (licence and parameters as stated), system and model cards | introducing, release, model, weights, open model, system card |
| OBS-2 | Frontier AI & Commitments | `nvidia`, `aws-ml`, other compute newsrooms | compute and infrastructure announcements (title rule COMPUTE_RULE) | data center, supercomputer, GPU, generally available, compute |
| OBS-3 | AI Policy Pipeline; Frontier (chips) | Federal Register API (`us-federal-register`, `us-federal-register-bis`), gazette copies at `us-govinfo-federal-register` | presidential documents; BIS and Treasury rules; proposed rules and notices with an open comment date naming AI; statistical agencies' information collections | artificial intelligence, AI, **super intelligence**, advanced computing, semiconductor, outbound investment |
| OBS-4 | AI Policy Pipeline; Safety & Risk | `eu-dsm-consultations`, `eu-dsm-ai-news`, `eu-ai-office` | consultations with opening and closing dates; AI Act application dates; AI Office calls and workshops | AI Act, artificial intelligence, consultation, guidelines, call, workshop |
| OBS-5 | AI Policy Pipeline | `gb-govuk-ai-consultations`, `gb-govuk-ai-publications` (dates and departments from the GOV.UK content API) | open and closed consultations; guidance and toolkits | artificial intelligence, AI, data centres, EdTech |
| OBS-6 | AI Safety & Risk | `gb-aisi-research`, `gb-aisi-evaluations`, `us-nist-caissi-evaluations`; developers' safety posts (`openai`, `anthropic`, `google-deepmind`); International AI Safety Report | official assessments and evaluations (scope limits quoted), incident reports, safety frameworks and safety cases | evaluation, assessment, incident, misalignment, safety case, framework, cyber |
| OBS-7 | AI & Society | `int-pew-ai-topic`, `gb-ons-bics-ai`, `gb-govuk-ai-publications` (official statistics), `eu-eurostat-isoc-eb-ai`; next round: US Census BTOS, BLS, OECD, ILO | survey results with fieldwork, sample and question as stated; official indicators each release | artificial intelligence, AI use, survey, employment, exposure |
| OBS-8 | all | the leads file of each batch (`leads.jsonl`) | leads become records only after the primary source is opened and read | - |
| OBS-9 | Frontier AI & Commitments (round 2, 8 Dec 2026) | developers not covered in round 1: `us-microsoft-ai-news`, `us-amazon-news`, `us-meta-newsroom` (follow the site's own links; their feeds are blocked or missing) | model announcements with the page's own date; product deployments and regional launches are not model releases (held) | introducing, model, release, available, weights |
| OBS-10 | Frontier AI & Commitments (round 2) | developers' release notes and changelogs: `us-xai-api-release-notes`, `cn-deepseek-api-news`, `ca-cohere-changelog`, `cn-zai-release-notes`, `cn-qwen-github` (raw README), `us-aws-whats-new`; weights, licence and repository dates from the official Hugging Face accounts (`int-huggingface-hub-models`) | each dated model entry; a variant, fine-tune or "Flash" of a recorded model only with its own launch post (significant-release rule); a "model update" (a new version) is recorded as a development of kind model release; a date taken from a repository creation time is said so | model, release, update, open weights, licence |
| OBS-11 | Frontier AI & Commitments (round 2) | `us-amazon-news`, `us-aws-whats-new` and the developers above | compute & infrastructure (chips, data centres) only when the page's subject is compute; partnerships and credits are not compute (held) | Trainium, data center, capacity, GW |
| OBS-12 | AI Safety & Risk (round 2, 8 Dec 2026) | `gb-ncsc-ai` (UK NCSC news, blogs and reports; feed back to 28 Sep 2026, older posts by the site's own links); `eu-enisa` (publications list: threat landscape, frontier AI views, joint advisories with CERT-EU) | official assessments of AI-enabled cyber threats and the agencies' own recommendations; incident accounts only as the agency states them (aggregate accounts name no subject) | frontier AI, AI, agentic, cyber intrusion, threat landscape, vulnerability |
| OBS-13 | AI Safety & Risk (round 2) | `us-nist-caissi-research-blog` and the CAISSI centre page; `gb-aisi-research` (blog list and research list, all posts) | evaluation methods, red-teaming results and draft guidance with comment dates; per-model figures only with the source's scope limits; posts that are evaluations of named models are linked to AI Evaluation & Audit, not copied | evaluation, red teaming, agent, uplift, monitorability, safeguards, CAISI, CAISSI, super intelligence |
| OBS-14 | AI Safety & Risk (round 2) | `gb-govuk-ai-publications` (GOV.UK search and content API: AISI and DSIT items), `int-ai-safety-report` (publications page), `sg-aisi-resources`, `ca-caisi`, `jp-aisi` (outputs page and English PDFs) | government measures, memoranda and joint statements on AI safety and security (status as the release states it: "to be signed" is not "signed"), calls for information with closing dates, commissioned evidence reviews, institutes' status reports and International Network documents; a document already held as a policy record is linked, not added twice (held) | AI security, AI safety, memorandum, joint statement, call for information, network, status report |

Held for the owner, never auto-published: an incident whose own primary disclosure was not read; an incident naming
companies whose public position was not read; a line marked as a possible duplicate of an existing record (merge or new
record is a person's call); anything naming a private individual.

Note on OBS-3: since Executive Order 14434 (29 Sep 2026) US official documents say "Super Intelligence (SI)" where they
mean AI. A search for "artificial intelligence" alone misses them, so the term is part of this rule. The automatic
collector's own term list (`us-federal-register-bis`, Law & Standards) is unchanged; widening it is listed for the owner
in MONDAY-PROGRESS.md.

Unreachable on 7 Dec 2026 (research-2026-12/BLOCKED.md; not worked around): www.federalregister.gov full-text pages
(automated-access challenge; API and govinfo.gov copies used), x.ai/news (HTTP 403), about.fb.com AI feed address
(HTTP 404), two AISI pages and one DeepMind page whose text could not be read with a plain request.
