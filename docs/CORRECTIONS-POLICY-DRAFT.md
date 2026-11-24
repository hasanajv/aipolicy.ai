# Corrections policy — APPROVED 24 November 2026

**Approved** by the owner on 24 Nov 2026 (approval pack A4.1, "All recommended"): every *Proposed* choice below is the
policy; no *Option* was chosen. Applied: migration 201 and `docs/CORRECTIONS.md` §10 (answer due dates, second person
for high-impact entries, one appeal, identity check of responses); the form and the history pages are listed and linked
from every record page and the footer (Changelog v1.14.1); the privacy sentence is on the privacy page (v1.14.5). The
policy's rules themselves (answer times, appeal) are not stated on the website: no public wording for them was submitted.
Not yet: answer e-mails to requesters (mail is logged until C1), a site-wide corrections log page (needs wording).

Original status line: **draft proposal, 23 November 2026.** The
corrections policy is an owner decision (migration plan M7.5, [OWNER]). The system described in `docs/CORRECTIONS.md`
works with any of the options below; the choices marked *Proposed* are what the engineering assumes until you decide.
Wording follows CLAUDE.md (pre-launch tense; rule 7, corrections are public).

## 1. Scope

1. The policy covers every record aipolicy publishes in its databases (AI Incident Map, Law & Standards, Global
   Algorithm Register, the observatories, the Governance indicators) and AIPolicy News articles. AIPolicy Weekly editions
   are corrected in the online edition (as today: "corrections are noted in the online edition").
2. It does not cover Bias Registry reports (never published individually; the reporter's own deletion and correction route
   stays as it is) nor Research Lab results (corrected under the study's protocol).

## 2. Kinds of change (shown with every public entry)

| Kind | Meaning | *Proposed* |
|---|---|---|
| Correction | The record said something wrong according to its own sources or a better source. | Always public, dated, says what was wrong and what it says now. |
| Clarification | The record was right but could be misread. | Public, dated. |
| Update | The facts changed after publication (an appeal decided, a law entered into force). | Public, dated, with the source. |
| Typo / formatting | No change of meaning. | *Proposed:* not listed (the record version still keeps it). Option: list everything. |
| Withdrawal | A record no longer meets the inclusion rules. | Recorded with the reason (as the Incident Map does today). |

## 3. Who may ask, and how

- Anyone, through the request form, with no account. Name and e-mail optional. *Option:* require an e-mail for an
  organisation response so that the organisation's identity can be checked.
- An organisation named in a record may send a response. *Proposed:* published next to the record, under the
  organisation's name, only with its consent, after a person checked that it comes from the organisation (reply to an
  address on the organisation's official domain, or a statement on its own website).

## 4. How requests are decided

- *Proposed:* every request is read by a person in the area of that database; decided with a written reason; the
  requester (if an e-mail was given) gets the decision and the reason.
- *Proposed answer times:* acknowledgement immediately (reference number); decision within 10 working days, 3 working days
  for a request from an organisation named in an Incident Map case or an enforcement record. *Option:* no stated time while
  the platform is in development.
- **High-impact corrections** (brief §18, class C: a change of a legal status, an incident's status group or evidence grade,
  a finding about a named organisation): *Proposed* a second person approves before the entry is published; the
  Administrator is informed.
- A request is "Not accepted" when the record's sources support it as published; the reason names the source.
- *Proposed appeal:* a requester may ask once for a second review by another person (an Administrator), within 30 days.

## 5. What the public sees

- On each record (and article): a dated correction history — date, kind, what changed, parts changed. No requester is
  ever named. A withdrawn entry stays visible with its reason.
- Next to the record: responses of organisations named in it, as received (or shortened with their agreement, said so).
  aipolicy does not edit a response's meaning. *Option:* a short editorial note when the response disputes facts that the
  sources establish.
- *Proposed:* a site-wide corrections log page listing the latest corrections across the databases.
- Substantive changes to site copy keep their Changelog entries (CLAUDE.md rule 7) — that is separate from record
  corrections.

## 6. Personal data (to align with the privacy page)

Contact details only if given, only to answer, never published; deleted 90 days after the decision (36 months if none);
spam emptied after 30 days. The proposed privacy-page sentence is in `site/src/content/corrections.json`
(`privacyProposal`). *Option:* shorter periods (e.g. 30 days after the decision).

## 7. Decisions needed from you

1. Approve or change §2–§6 (each *Proposed* item).
2. Approve the wording in `site/src/content/corrections.json` (form, history section, Weekly labels, privacy sentence).
3. Where to link the form: a "Report an error" link on every record and article page (the brief's "correction route"),
   the footer, the Methodology pages — and whether the existing "right of reply" text on the Incident Map methodology
   (write to info@aipolicy.ai) should point to the form.
4. Whether answer e-mails are sent once the e-mail service exists.
