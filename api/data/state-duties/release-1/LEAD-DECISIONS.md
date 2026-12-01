# Lead decisions on release-1 open questions (1 Dec 2026)

1–2. "Done"/"Partly" with no established date: allowed. New date basis `not_established` (delivered_on NULL); public line "Done (date not established) — [source]". `sd_delivery_evidenced` requires address, words and retrieval time, and a date OR basis `not_established`. `evidence_date` (page date) is kept as a separate field and shown as "page dated [date]" when present. Done-after-deadline is never derived from a page date.
3. Article 70 on the Commission list alone: research the national acts for the 18 units (follow-up). Where the national act is found, status from the act. Where only the Commission list exists, status `partly` is NOT used; instead the row shows status `as_reported_by_commission` — rendered "As reported by the European Commission on [date]: [entry, incl. 'pending final national adoption']" — a new status code meaning the only evidence is the Commission's statement. Never "done" on the Commission list alone.
4. Article 56(9): keep `done_after_deadline` (code published 10 July 2025; deadline 2 May 2025) — both dates shown with the quotation of the duty; the row says what the text requires and what was published, nothing more.
5. Article 99(2): not tracked in release 1; listed with its rule and both readings in the note.
6. Yearly duties without a first date: `none_stated` with `recurrence`; shown "Every [period]; no first date stated". Accepted.
7. California CalCompute: `not_assessed`, note quoting the Assembly committee analysis ("no appropriation"); no new status.
8. `duty_ids` on search places: accepted (schema adds it).
9. Importer fills text_version_id, deadline_anchor_version_id, addressee_entity_id; `origin` gains `ai_research` (row researched by an AI model; approval basis per first release).
10. Coverage gaps: follow-up research before publication — 23 Article 77 units, national acts for the 18 Article 70 units, Korea, Texas, California, Italy. Then a separate independent verification run over every row. Rows still not assessed after that are shown as "Not yet checked by aipolicy" (never hidden).

## After the independent check (1 Dec 2026)
11. SD-kr-ai-basic-act-002 and SD-us-ca-sb53-006: rejected for release 1 (body created by the statute itself; no discrete act on a named body). Their delivery rows rejected too.
12. SD-us-ca-sb53-003 / -005: `none_stated` with recurrence P1Y and the rule text; no due date, so never in "deadline passed".
13. National gazettes are required places for Article 70 in AT, HR, BE (`required: true`); Belgium stays not_assessed (gazette unreachable); Austria and Croatia keep "no official notice found" (gazettes searched).
14. Korea Enforcement Decree and Belgium: not_assessed until a person checks in a browser (owner admin list).
15. Cyprus Art 70 (done on the government's statement; Commission marks pending), Netherlands Art 77 (date of the Rijksoverheid document), France Art 77 (partly; Défenseur des droits statement on the European Ombudsman network site): kept, each row's note states the conflict or basis. Listed for the owner's person-review list with all 54 Member-State rows (recommended read, not blocking under the first-release delegation).
16. Release gate: duties 1.000, delivery 0.991 (design definition) — pass. REPORT.md counts superseded by independent-check/CHECK.md and delivery.json status_counts.
