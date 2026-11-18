# Owner decisions log

Decisions taken by the owner (Valon Hasanaj) on the programme in `BRIEF-2026-11-18.md`. Engineers read this before
starting a milestone. Newest first.

## 18 November 2026 (answers to the Phase 0 questions)

1. **Law & Standards records published from the snapshot (M1.2).** Owner: keep "AI-assisted", say the records are to a
   great extent reviewed by an editor, and add a no-responsibility note. Open point raised with the owner: the 366
   records have not yet been reviewed one by one by an editor (53 are verified against a primary source), so the
   label may only say "reviewed by an editor" for records an editor has actually reviewed. Implementation waits for
   the owner's choice of wording (see the lead's message of 18 Nov); the disclaimer is approved.
2. **Staff sign-in (M1.3).** Two-step sign-in becomes mandatory for every staff account. The owner is the Super
   Administrator.
3. **Advisory "Certify" (M7.4).** Remove the "Certify" step and the "Certifications (in development)" mention.
4. **Retention.** No time limit for the audit log, contact enquiries, inactive reader accounts and raw source
   documents (deletion on request and the Registry's own retention rules still apply).
5. **Observatory order (Phase 3).** Enforcement → Procurement → Impact Assessments → Evaluations → Standards →
   Accountability → Governance.
6. **Free accounts.** The owner will create the free accounts (Cloudflare Turnstile, CourtListener,
   api.data.gov / SAM.gov, an uptime monitor). E-mail provider: not yet chosen.
7. **Research ethics (M7.1).** Approver to be decided later. Build the backend for an ethics-approval step now
   (approver, decision, date, reference, documents) so it can be filled in later; the gate is configurable.
8. **Navigation (M8.6).** Group the observatories under an "Explore" menu.
9. **OECD descriptions.** No request to the OECD; OECD.AI / STIP descriptions stay internal.
10. **AI.** No AI runs until the owner explicitly says yes. Before that, the owner wants a strict, detailed cost
    estimate for: the monthly database updates, the daily news, and the weekly newsletter.

### 18 November 2026, later
- **Item 1 approved (owner "yes"), implemented.** Records bulk-published from the November 2026 snapshot now show:
  "AI-assisted research, checked against its sources by automated verification; editorial review is in progress.
  Provided for information only: aipolicy accepts no responsibility for errors or omissions. Always consult the
  official text." Approval line: "Published from the November 2026 research snapshot". A record switches to the
  editor wording once an editor reviews it. Changelog v1.12.2.
- The same "yes" approved the two small fixes: AIPolicy News saved-articles text (accounts now exist) and the
  /registry/delete link on the privacy and data-request pages.
- That "yes" did **not** switch AI on. AI needs an explicit "switch AI on" from the owner.
- **Visit counting and the notice (owner: "do what makes most sense").** Visits keep being counted anonymously on our
  own server (no cookies, nothing on the device), but a visitor can opt out with "Don't count my visits"; the privacy
  page section 8 now describes exactly what is stored and counted, with a "change my choice" button. Changelog
  v1.12.3. Legal review of the privacy page is still recommended before launch.
- **Experiment page header translations (same decision).** Drafted for de, fr, it, sv, et; marked as awaiting review
  by a native speaker.
- **Traffic (owner, 18 Nov).** All views and traffic visible in the admin (Audience); no public view counts anywhere.
  The public news API no longer returns per-article view numbers (most-read ordering kept).
- **Advisory step 05 wording (owner: "do as you think is best").** "the clauses … that it satisfies" → "the clauses …
  it was assessed against" (Changelog v1.12.4).
- **E-mail (owner).** Later; the owner will open info@aipolicy.ai. Sending mail (sign-in links, newsletter,
  confirmations) needs an SMTP or e-mail-sending service tied to that mailbox; until then mail is logged, not sent.
- **Data licence (owner "yes, as you think is best", 18 Nov).** aipolicy's own work — incident summaries and
  classifications, our coding and derived fields, database structure, codebooks — under **CC BY 4.0** (reuse with
  credit to aipolicy). Third-party content inside the data keeps its source's terms: Register entries keep each
  register's licence (shown per source); quotations and official texts remain the property of their authors; OECD
  descriptions stay internal. Implemented in dataset metadata, methodology pages, downloads and API (M8.5 part).
- **Licence, implemented (Changelog v1.12.5).** Bias Registry: no licence recorded while it publishes nothing; when its
  aggregate statistics go public they follow the same CC BY 4.0 rule (lead's decision under the owner's "as you think
  is best"). Individual reports are never published under any licence.
