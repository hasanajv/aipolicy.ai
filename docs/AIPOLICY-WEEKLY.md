# AIPolicy Weekly — technical documentation

*Your Weekly Briefing on Global Artificial Intelligence.* A weekly edition written from four platform modules,
checked in code for quality and confidentiality, approved by an admin for one exact version, and only then sent.

## 1. What it replaces

The previous Weekly Briefing (`briefing/briefing.ts`, `admin/briefings.ts`, prompt `briefing-writer`) drafted one
version from a data pack and sent it after approval. It had no confidentiality classes, no versions (an edit after
approval was still sent), no editorial selection report, no PDF and no archive. It was retired; the subscription
system (double opt-in, one-click unsubscribe, suppression by hash) was kept and extended.

## 2. Workflow

```
DRAFT → DATA CHECK → AI GENERATION → QUALITY REVIEW → CONFIDENTIALITY REVIEW → AWAITING APPROVAL → APPROVED
      → SCHEDULED → SENDING → DISTRIBUTED          (BLOCKED: a check failed · FAILED: a step failed · ARCHIVED)
```

* **Preparation** (worker job `weekly`, configurable weekday and time, default Monday 05:00 UTC; or "Prepare" in the
  admin panel): creates the edition for the last 7 days, collects, classifies, scans, selects, writes, checks,
  renders the PDF and e-mails the admins. Long steps always run in the worker; the panel only records the request.
* **Approval**: an admin approves the current version number; the approval stores that version's SHA-256. Any edit or
  section rewrite creates a new version and removes the approval. Saving, previewing or generating is never approval.
* **Sending**: only when the edition is approved and the version about to go out is the approved one (checked again
  at send time; otherwise it is held back with a reason). Groups: all confirmed subscribers, the test group, or by
  topic preference. Resumable, one delivery record per subscriber, `List-Unsubscribe` one-click headers. Test sends go
  to staff accounts only, after approval.

## 3. Sources and eligibility (`weekly/collect.ts`, `weekly/confidential.ts`)

| Module | What is collected | Classification |
|---|---|---|
| AIPolicy News | articles published in the period | public |
| Intelligence Hub | verified developments and newly verified records in the period; milestones due in the next 30 days | public |
| Research | research outputs (publications, working papers, datasets, events…) as staff classified them; studies open to the public; study results published in the period | as classified (default internal) / public |
| Registry | the published, aggregated Registry figures — never individual reports | public |

Classes: public, public with approval, internal, confidential, restricted, unknown. Only public records, and public
with approval records once an admin approved them for that edition, are eligible. Internal, confidential, restricted
and unknown records are never sent to a model; in the admin panel they appear only as "(internal record)". Manual
inclusion never overrides this. Before any call, a scan blocks records whose text contains e-mail addresses, phone
numbers, account or identity numbers, IP addresses, internal links, confidentiality markers or internal notes. Only
minimal fields reach the model (title, short summary, country, dates, type, status, public links). The finished
edition is scanned again.

### 3a. Every public database, and the public gate (M7.7, 23 Nov 2026)

* **New module `datasets`** (migration 187; cite prefix `D`): records newly published in the period in the Incident Map
  and the six record observatories (each by its own public rule; Law & Standards records stay in `hub`), approved
  Governance indicators, Algorithm Register entries grouped per register jurisdiction (never one item per entry), and
  correction notes published in the period about records still public (section "platform" when no AI scores them).
  Only datasets listed publicly. Classification public; the scan and minimisation apply as for every record.
* **The public gate** (`weekly/public-gate.ts`): after collection (before selection), at approval and again right before
  any send or test send, every candidate is checked against its own dataset's public rule (`stillPublic`). A record that
  stopped being public is excluded; if it was in the selection, **approval is refused** (`no_longer_public`) and an
  approved edition is **held back** (status blocked, with the reason) instead of being sent. Unknown reference kinds fail
  closed. The **Bias Registry** contributes only a live published aggregate (`registry:pulse:<id>`); any other Registry
  reference is refused. The last result is kept on the edition (`newsletter_editions.public_gate`).
* Labels proposed for the new sections are in `site/src/content/corrections.json` (`weekly`, DRAFT). On a copy of the
  preview database, an edition for 1–23 Nov 2026 collected 90 dataset items (60 Incident Map cases, 30 Register groups) next
  to 732 Hub items; the gate checked 818 eligible candidates and removed none.

## 4. Selection

One call to an economical model scores eligible records on global significance, policy and regulatory importance,
research significance, societal and economic implications, novelty, international relevance and evidence quality
(weights 20/20/15/15/10/10/10, editable; applied in code), with a section and a confidence. Records describing the
same development across modules (explicit links between a news article and the Hub development or record behind it,
or very close titles) form one cluster; only the best item of a cluster is used, with links to all. Section limits
follow the target length. The selection report lists included and excluded records with reasons, confidentiality
exclusions, duplicate clusters, missing information and sensitive items.

## 5. Writing and checks (`weekly/generate.ts`)

One call writes the edition (headline, introduction, editor's note, key developments, at a glance, up to four sections
of items with what / where / who / why it matters / next, what to watch next week, platform notes), each statement
citing the ids of the records it uses. A section can be rewritten alone with an instruction. Checks: every citation
exists and is eligible (block), every number appears in the approved material (block), legal status matches the Hub —
a proposal, draft or consultation is never called adopted or in force (block), personal or internal details (block),
uncited paragraphs, repetition across sections, length against 3–5 pages, one country dominating (review).

## 6. Design and outputs (`weekly/render.ts`)

Deep navy, white and soft neutrals with one restrained accent; Georgia for reading and Helvetica/Arial for structure
in e-mail (no web fonts required). Outputs: table-based e-mail HTML with inline styles (600 px), plain text, a
responsive web edition, and an A4 PDF printed from the web edition by Chromium, whose pages are counted from the file.
Every edition carries the AI-assisted disclosure (written with AI from approved records, checked, approved by an
editor; no original interviews) and a corrections route through the contact page.

## 7. Delivery infrastructure

SMTP via `SMTP_URL` (any provider). Admin → Newsletter → Deliverability looks up SPF, DMARC and (with
`MAIL_DKIM_SELECTOR`) DKIM for the sender's domain. Bounces and complaints: `POST /v1/newsletter/mail-events` with the
`X-Mail-Webhook-Secret` header (`MAIL_WEBHOOK_SECRET`); a complaint or permanent bounce deletes the address and adds
its hash to the suppression list. Subscribers manage topics through `/newsletter/preferences/?token=` (the token in
every e-mail).

## 8. Costs

Weekly calls are recorded per edition (`ai_runs.ref` = edition id). Limits: calls per edition (default 6), dollars per
edition (default $2) and per month (default $10), priced models only. A typical edition is two calls: selection and
writing (plus any section rewrites an editor requests).

## 9. Public archive

`/v1/newsletter/editions` (distributed editions only), `/v1/newsletter/editions/:n` (JSON), `.html`, `.pdf`. The site's
`/newsletter/` page lists them; an empty archive says so.

## 10. Tests

`api/test/weekly.test.ts`: the scan and eligibility rules, cross-module clustering, the full flow (internal record
excluded and shown only by reference, approval-only record waiting, record with an e-mail address blocked, duplicate
news article merged with its Hub development, editor cannot approve, approval bound to version, edit removes approval,
stale approval refused, staff-only test send, send to confirmed subscribers only with unsubscribe headers, archive and
PDF), a misstated legal status blocking approval, preferences by token, and bounce suppression via the webhook.

## 11. Real run, 16 November 2026 (scratch database, real model)

Two real articles approved in the scratch database; an edition for 10–16 November: 2 eligible records, both selected;
selection $0.0011 and writing $0.0041 (`gpt-5-mini`); 745 words; every check passed; PDF measured at 3 pages; status
awaiting approval. A first attempt padded a second section with the same two developments (1,101 words, 7 pages):
repeating a development across sections now blocks approval, ids are stripped from prose, and the print layout is
compact for short editions.
