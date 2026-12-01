# Duties on the state: what they are and how they are worked out

DRAFT for the owner's approval, 1 December 2026. This is the reader-facing method note for the "Duties on the state" database, written to the design in docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md (section 3). It is published on /ai-law-provisions/state-duties/methodology/ only once the database operates (CLAUDE.md rule 1). The page copy is site/src/content/state-duties-method.json, which holds the same text.

Information, not legal advice.

---

## 1. In one paragraph

Most AI laws do not only set rules for companies. They also tell the government itself to do things by a certain date: name a regulator, publish guidance, open a testing sandbox, adopt implementing rules, report to parliament. "Duties on the state" lists those duties for each law, with the law's own words and deadline, and shows what official sources say about whether each one has been done. It answers a simple question: **is the state doing what its own AI law requires of it?** A law whose regulator was never named, or whose rules were never adopted, exists mostly on paper. This database makes that visible, with evidence.

## 2. Words used on this page

| Word | Meaning |
|---|---|
| **Duty on the state** | Something the text of a law says a government body *must* do, as a single act that can be seen in public, such as naming an authority or publishing a list. |
| **Addressee** | Who must do it, as the law names them: a ministry, a regulator, the European Commission, or "each Member State". |
| **Deadline** | The date by which the law says the act must be done. Some laws give a date ("by 2 August 2025"); others give a period ("within twelve months of entry into force"). |
| **Delivery status** | What official sources show about whether the act has been done. |
| **Unit** | One body that must deliver. A duty on "each Member State" of the EU has 27 units, one per country. |
| **Official source** | A government gazette, the body's own website, a parliament's record, or, for EU countries, a European Commission page. News articles and law-firm notes never count as evidence. |
| **As of** | The date on which aipolicy last checked. |

## 3. What counts as a duty on the state

A passage of a law is listed only when **all four** of these are true:

1. **It is an obligation.** The law says "shall" or "must", or the same in its own language. "May" gives a power, not a duty, and is left out.
2. **The addressee is a government body.** That means a government, ministry, regulator or supranational body, or each member of a named group of governments.
3. **The act is a single thing that can be seen in public.** For example a designation, an adopted rule, a published document, an opened facility or a report sent. Ongoing duties without a single act, such as "shall cooperate", are left out because no one could ever say they were done.
4. **It is not a duty on a parliament to pass a law.** But a power the law delegates to the government, which the government must use within a set period, is included.

Duties on public bodies **as users of AI**, for example a ministry that must assess a system before using it, are not listed here. They are answers in the AI Law Provision Matrix.

## 4. The kinds of duty

Every duty is sorted into one of these kinds:

| Kind | Examples |
|---|---|
| Authority designated | Naming the supervising authority, a contact point, or a list of bodies. |
| Implementing rules adopted | Decrees, regulations, delegated or implementing acts the law requires. |
| Guidance issued | Guidelines, templates or codes the body must publish. |
| Sandbox or facility opened | A regulatory sandbox or testing facility that must be operating. |
| Register or list published | A public register, database or list. |
| Report or review delivered | An evaluation or report due to parliament or the public. |
| Body established | A council, office or committee that must be set up. |
| Plan adopted | A national plan or strategy. |
| Other | Anything else, with a note. The list is reviewed at each codebook version. |

## 5. What each row shows

For every duty:

- **What must be done**, in one neutral sentence.
- **Who must do it**, in the law's words.
- **The article** of the law.
- **The law's exact words**, quoted from the official text. A program checks that the quotation really appears in the text, the same check the matrix uses.
- **The deadline:**
  - a fixed date is shown as written;
  - a period ("within twelve months of entry into force") is shown as written, together with the date aipolicy computed from it, marked "Date computed by aipolicy" so you can check the arithmetic yourself;
  - a recurring duty ("every two years") shows each period separately;
  - a duty with no deadline is listed but never appears in the deadline views.

For every body that must deliver, one **status**:

| Status shown | What it means | What aipolicy must have to show it |
|---|---|---|
| **Done on [date]** | An official source shows the act was done on that date. | The address of the official source, its words and its date. |
| **Done on [date], after the deadline of [date]** | As above, with a date after the deadline. | As above. Dates are compared at the precision they are given; a month-only date is not treated as its first or last day. |
| **Partly done: [what]** | An official source shows part of the act. | As above, plus a note saying which part. |
| **No official notice found as of [date]** | aipolicy searched every listed official place on that date and found nothing. | A record of every place searched, with the date. Without it, the database refuses this status. |
| **Not yet due** | The deadline has not arrived. | Nothing. |
| **Not yet checked by aipolicy** | The duty is listed, but delivery has not been researched yet. | Nothing. These rows are shown, never hidden. |
| **Done (date not established)** | An official source shows the act, but not when it was done. | The address, the words and the time aipolicy read the page. The page's own date is shown as "page dated …" and is never used as the date of the act. |
| **As reported by the European Commission on [date]** | For an EU country: the only evidence is the Commission's statement, not the country's own notice. | The Commission's page, its words and the time it was read. Never shown as "done" on that list alone. |

When a deadline has passed and nothing has been found, the row says exactly that: *"The deadline of [date] has passed. No official notice found as of [date]."* aipolicy never uses a word that judges a government, because finding no notice is not proof that nothing was done. A program test fails the build if such a word appears in the pages or in the API's own text.

## 6. How the information is gathered and checked

1. **Reading the law.** Each duty is read from the current official text of the law, which is the same saved text the matrix uses. Every duty records which version of the text it comes from.
2. **Checking the reading.** A program checks the quotation against the text. For the first release of each law, a second, independent AI reading confirms each duty and each delivery status. That check must open the official source itself and find the words. Anything it cannot confirm waits for a person. Every later change is approved by a person at aipolicy.
3. **Declaring where to look.** For each body, aipolicy lists in advance the official places it searches: the gazette, the body's site, the parliament's record, and the Commission's pages for EU countries. This list is public on every row.
4. **The monthly check.** Each month a program searches every listed place for every duty that is due within 60 days or whose deadline has passed. It records what it looked at and when. It never sets a status by itself:
   - if it finds a possible notice, that becomes a lead for a person to read;
   - if every place was read and nothing was found, it proposes renewing "No official notice found" with the new date;
   - if a place could not be reached, the old date stays and the page says that the place could not be read.

   A person approves every change.
5. **History.** Nothing is overwritten. Every status a row has ever had is kept, with its date and evidence, so you can see when a duty was done or when a deadline moved.
6. **When a law is amended.** If an amendment moves a deadline, both dates are shown and the change is marked "New text". If aipolicy corrects its own reading, the change is marked "Corrected by aipolicy on [date]". The two are never mixed up.

## 7. How the numbers are counted

- **Duties per law** counts every duty that meets the rule in section 3, in the current text.
- **Status counts** count units, not duties. A duty on "each Member State" with 27 units adds 27 to the counts, one per country.
- **"Due in the next 90 days"** lists units with status "Not yet due" whose deadline falls within the next 90 days from today.
- **"Deadline passed"** lists units whose deadline is before today and whose status is not "Done". Each keeps its own status text.
- **"Done"** lists units with "Done" or "Done … after the deadline".
- Units with "Not yet checked by aipolicy" are counted separately and are never added to any other group.
- There are **no scores, rankings or percentages per government**. Laws differ in how many duties they set and how hard those duties are, so a league table would mislead.

## 8. How you can use this

- **Researchers:** the database is a dated time series of whether governments act on their own AI laws. Each row has its source, its quotation and its full history, and everything is downloadable as CSV (duties, delivery, delivery history and places searched). You can study implementation speed, compare how jurisdictions handle the same duty, or link it to the Provision Matrix and the enforcement data.
- **Public officials:** see which duties similar laws placed on other governments and how they met them. Deadlines are also available as a calendar file.
- **Companies:** many of a law's practical effects wait on the state, for example rules that must be adopted or a regulator that must be named. The calendar labels government deadlines separately from the deadlines that apply to you, so the two are never confused.
- **Journalists and NGOs:** check in minutes whether a government has done what its law required, with the official source or the list of places searched. Quote the status line as shown: "No official notice found as of [date]" is precise; a stronger word would claim more than aipolicy knows.
- **Governments:** if a row is wrong, send us the official notice. Every row has the link "Are you the responsible authority? Send us the official notice." It needs no account. An official address is a lead; the status changes once a person at aipolicy has read the official source. The decision is published in the row's history, usually within the next monthly update.

## 9. What this database does not tell you (limits)

1. "No official notice found as of [date]" means aipolicy did not find one in the places listed, on the date shown. It does not mean the act was not done.
2. Notices that are not online, or that a program cannot read, are missed until a person or the authority points to them.
3. "Done" means an official source shows the act, for example a designation or a published rule. It says nothing about whether the body works well, is funded, or is independent.
4. "Partly" and computed deadlines involve a reading by aipolicy; the rule and the arithmetic are always shown.
5. Only duties written in the coded law are listed. Duties set in implementing rules or other laws are not, unless that text is coded too.
6. For EU countries, "As reported by the European Commission" is the Commission's statement, not the country's own notice.
7. Sources in other languages are read in the original. Quotations carry an aipolicy working translation, which is not official.
8. The first release of each law was checked by a program and an independent AI reading. Every later change is approved by a person. No lawyer of the jurisdiction has reviewed the rows until the method says so.
9. Coverage is the laws listed on the page, not every law of a jurisdiction.
10. Dates are compared at their own precision.

## 10. Coverage at first release

Release 1, as published by the data release of 1 December 2026 (the counts on the pages are read live and may differ after later approvals):

- Six laws: the EU AI Act (current consolidated text), Italy Law 132/2025, the Korea AI Basic Act, Colorado SB 26-189, California SB 53 and Texas HB 149.
- 91 duties were coded from the saved official texts. 87 are published. Two were excluded before publication because the passage creates a body by the law itself (section 3). Two California duties wait for a person, who decides how their yearly deadline is read.
- The 87 published duties have 399 units; 129 are checked by aipolicy. For the EU, two duties on all 27 Member States are tracked country by country: designating authorities (due 2 August 2025) and the list of fundamental-rights bodies (due 2 November 2024). The other Member-State duties (270 units) are listed as "Not yet checked by aipolicy" and added in later releases.

| Law | Duties published | Units | Units checked by aipolicy |
|---|---|---|---|
| EU AI Act | 54 | 366 | 96 |
| Italy Law 132/2025 | 15 | 15 | 15 |
| Korea AI Basic Act | 6 | 6 | 6 |
| California SB 53 | 4 | 4 | 4 |
| Colorado SB 26-189 | 3 | 3 | 3 |
| Texas HB 149 | 5 | 5 | 5 |
| Total | 87 | 399 | 129 |

Units by status: done 31; done after the deadline 8; partly done 13; as reported by the European Commission 14; no official notice found as of 1 December 2026: 8; not yet due 12; not yet checked by aipolicy 313 (270 untracked units, and 43 tracked units: rows not researched yet, and rows that wait for a person). Duties by kind: implementing rules 24; report or review 19; guidance 14; other 7; authority designated 6; register or list 6; sandbox or facility 5; body established 4; plan 2.

The independent check confirmed every quotation (91 of 91); its precision on the fields of each campaign was 1.000 for the duties and 0.991 for delivery, above the release threshold of 0.95. Five rows that said "No official notice found as of 1 December 2026" were not published: in each, a required place showed a passage the coder had read and set aside, and the database allows the status only when every required place showed nothing. They wait for a person.

## 11. Approval

The first release of each law was approved by aipolicy's lead engineer, an AI system (Claude), under a decision of aipolicy's owner, only for rows an independent AI check confirmed against the official source. Rows the check could not confirm, or corrected in a way that changes what the row says, wait for a person. Every later change is approved by a person at aipolicy; each row shows the basis and the date of its approval, not the approver's name.
