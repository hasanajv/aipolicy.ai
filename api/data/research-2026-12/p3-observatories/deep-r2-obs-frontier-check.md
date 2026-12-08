# Frontier AI & Commitments Observatory, research round 2: independent check, 8 Dec 2026

**Gate: PASSED** (0 of 51 records failed = 0%; limit 5%).

File checked: `deep-r2-obs-frontier.jsonl` (51 records). Checker: independent check (Fable), who did not write the records.
Every record was re-opened (100%, no sampling; "not_sampled" is not used). Every record now carries a `check` object.

| Result | Count | What happens |
|---|---|---|
| passed | 39 | may be published under decision Q, labelled "not yet reviewed by a person" |
| uncertain (held) | 12 | imported unpublished into the review list; each has a `held_reason` |
| failed | 0 | - |

## What was checked
- All 57 source and model-card addresses were fetched again on 8 Dec 2026 (56 answered HTTP 200; github.com/QwenLM/Qwen4
  answered HTTP 403 to a plain request, so its README was read as the raw file from the same official repository).
- Every quote (source quotes and per-field quotes) was compared with the page text by script, ignoring only spacing and
  typographic quote marks: all found. Seven quotes written in Markdown were confirmed in the cards' raw README files.
- Dates: against each page's own date line or metadata; for the six xAI records the year 2026 is confirmed by the page's
  order (months without a year, followed by "December 2025"); for repository-dated records against the Hugging Face API.
- Licence and creation dates of 17 Hugging Face repositories: against the Hugging Face API.
- Sources: all are the developer's own pages (newsroom, documentation, changelog, GitHub, official Hugging Face account).
- Duplicates: addresses and model names compared with `batch-1.jsonl`, `existing-urls.txt`, the other round-2 files in this
  folder, `publish3/data-src` and the existing model list (`api/src/modules/datasets/ai-models/backfill-data.ts`). No exact
  duplicate; two overlaps with an existing record (below).
- Private individuals: none named. Allegations: none recorded.

## Held (12), with reasons
| Record | Reason |
|---|---|
| r2f-006 AWS and OpenAI partnership | not in scope: not clearly compute & infrastructure (states money: "up to $25 million in AWS credits", confirmed) |
| r2f-007, r2f-008, r2f-020 Meta Muse (EU, UK, launch) | not in scope: product deployments, not model releases, compute or commitments |
| r2f-014 DeepSeek app capabilities through the API | not in scope: API and platform change |
| r2f-031 MAI Image 2.5 Pro and MAI Voice 2 Flash | not in scope: the developer calls them "variants" of recorded models; Voice 2 Flash was "First introduced at Build" |
| r2f-032 Cohere Transcribe Arabic | not in scope: the developer's changelog calls it "a fine-tune of Cohere Transcribe" |
| r2f-033 Kimi K2.7 Code | not clearly in scope: "built upon Kimi K2.6"; date is only the repository creation time |
| r2f-041 Grok 4.20 | date is the API release note; first public announcement not confirmed (x.ai/news: HTTP 403) |
| r2f-044 GLM-4.7-Flash | not clearly in scope: variant of recorded GLM-4.7 without its own launch post; repository date only |
| r2f-045 Nova 2 Omni, r2f-046 Nova 2 Sonic | possible duplicates of the existing record "Amazon Nova 2" (2 Dec 2025), whose page covers both |

In all 12 the facts themselves were confirmed at the source; they are held for scope, date basis or duplication, not for errors.

## Corrections made (1)
- r2f-044 `parameters_stated`: "30B total, 3B active" replaced by the card's own words ("30B-A3B MoE model").
- `held_reason` set on the 12 held records; `possible_duplicate_of` set on r2f-045 and r2f-046. No record was removed.

## Notes for the reviewer
- r2f-019 North Small Translate: blog date 10 Sep 2026, developer's changelog 9 Sep 2026; the blog's own date is kept.
- r2f-028 MAI Code 1.1 Flash: "available to download and run locally" is stated in an update of 7 Oct 2026; no licence named.
- r2f-021 Qwen-Image-2.1: date is the repository creation time (no dated announcement found), shown as such.
- r2f-025 DeepSeek-V4-Flash-Vision-Exp and r2f-035 Grok Build 0.1 are experimental or early-access models, since retired.
- The five "model update" records (r2f-015, 026, 048, 049, 050) and r2f-012 are developments, not new models.
