# Frontier AI & Commitments Observatory, research round 2: coverage note, 8 Dec 2026

**Files:** `deep-r2-obs-frontier.jsonl` (51 records), `deep-r2-obs-frontier-leads.jsonl` (24 leads). Focus: developers not covered in round 1 (Microsoft, Amazon, Meta, xAI, DeepSeek, Alibaba/Qwen, Moonshot, Zhipu, Cohere, AI21).

**Counts**
- By block: 7 Sep-8 Dec 2026: 21 · 1 Jan-6 Sep 2026: 23 · 2025: 7.
- By kind: model release 39 · model update 5 (recorded as developments, not new models) · product deployment 3 · compute & infrastructure 2 · platform release 1 · weights access announced 1.
- By developer: Microsoft 15 · DeepSeek 7 · Amazon 7 · Cohere 6 · xAI 6 · Alibaba 3 · Meta 3 · Zhipu 3 · Moonshot 1. AI21: 0 (no new own model found).
- Held: 0. No record names a private individual. No allegation is recorded (one is in the leads: Cohere's claim about a Qwen3.8 model). No non-English source is used in a record (one Chinese quote, with our translation, is in the leads).

**Exceptions taken first:** dates in the next 60 days: MAI Cyber 2 Flash replaces the model in Microsoft's MDASH "starting mid-December" (r2f-009, `upcoming_date`). Open promise with no date: Amazon's "upcoming" Ergo Frontier Model Safety Report (r2f-004 and leads).

**Sources opened and read (all official, 8 Dec 2026)**
- Microsoft AI newsroom (microsoft.ai/news): 41 posts listed by following the site's own links, 17 opened.
- Amazon: aboutamazon.com (Ergo, Trainium3SR, OpenAI partnership, re:Invent 2026 briefing); AWS "What's New" interface (9,502 headlines, 30 Jun 2023-7 Dec 2026, searched for Nova) and 4 of its pages; Hugging Face `Amazon-FMR/Ergo` (linked from Amazon's page).
- Meta: about.fb.com newsroom (feed and 3 posts); ai.meta.com/blog list.
- xAI: API release notes (docs.x.ai, redirects to docs.grok.com), back to November 2024.
- DeepSeek: news list (api-docs.deepseek.com/news), all 20 entries listed, 8 opened.
- Alibaba: GitHub QwenLM/Qwen4 and Qwen3.8 (news lines), three Hugging Face cards, the qwen.ai list interface (titles and dates only).
- Zhipu: docs.z.ai release notes (complete, 8 entries back to 30 Sep 2025) and 4 Hugging Face cards. Moonshot: platform blog list and 1 card.
- Cohere: blog list, 6 posts, the developer changelog (back to 20 May 2026). AI21: blog list.
- Hugging Face API listings (creation dates, licence fields) for 13 official accounts.

**Checks made:** every quote was matched by script against the saved text of its source, ignoring only spacing (0 failures). Dates come from the page's own date line or metadata; where only a repository creation time exists the record says `date_basis: repository_created` (3 records). Addresses were compared with `existing-urls.txt` and `batch-1.jsonl`: no duplicate. For the checker (100% re-open): r2f-006 (money: "$25 million in AWS credits"), r2f-005 (revenue figure), r2f-004 (safety framework statement); the 6 xAI records take their year from the order of the release notes page; r2f-019 has two dates one day apart; r2f-031, 032, 033, 035, 037, 042, 045 may be variants, derivatives or specialised models under the significant-release rule (each note says so).

**Complete back to**
- Microsoft AI newsroom model posts: 13 Oct 2025 (older posts name no further models). DeepSeek news list: 25 Mar 2025 (all entries now recorded or already held). Zhipu release notes: 30 Sep 2025. Cohere blog and changelog model posts: 26 Mar 2026. xAI API release notes: 10 Mar 2026 for models (voice and coding models; main Grok releases were already held). Amazon Nova headlines: 7 Apr 2025, except the items in the leads.
- Meta, Alibaba, Moonshot, AI21: **not complete for any period**; only the items listed were confirmed.
- Honest statement for the dataset: these developers are **partly researched back to early 2025**; the dataset-level "complete back to" date does not move.

**Next round**
1. The leads, in this order: Qwen4-Max (date), Meta's open-weights releases (Muse Spark Open, Muse Glimmer, Muse Wonder, Muse Code) from a readable Meta page, Amazon's Ergo safety report and licence, xAI news and safety pages, the Grok 4.5 date.
2. Safety frameworks and commitments of these developers: later Microsoft and xAI framework versions; Cohere, Naver, G42, NVIDIA split into single promises; Chinese developers' commitments.
3. 2025 block for Alibaba, Moonshot, Zhipu, DeepSeek (specialised models), AI21 Jamba 1.7, Amazon Nova Premier and Nova Act; then 2024.
4. Developers not yet tracked: Reflection (Beam), the "Inkling" family, ByteDance, Tencent, Baidu, MiniMax, NVIDIA and IBM beyond the automatic collector.

**Unreachable or unreadable** (also in `../BLOCKED.md`): x.ai (/news, /safety) and data.x.ai: HTTP 403; microsoft.ai/feed/: automated-access challenge (HTTP 403; the newsroom pages themselves were readable); qwen.ai article bodies and ai.meta.com/research body: loaded by script; ai.meta.com/blog: lists nothing after 27 Jul 2026 and answers unknown addresses with a general page; two gated Hugging Face cards (HTTP 401).
