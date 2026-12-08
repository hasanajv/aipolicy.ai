# DRAFT — Legal actions concerning AI systems in 2026: what the 28 published records show

> **Draft for the owner. Not published, not approved, not for the website.** Wording follows the platform's rules
> (neutral, no evaluative words about named parties; open matters marked unproven) but has not been through a wording
> pack. Every number below is produced by `api/scripts/analysis/enforcement-2026.mjs` from published records only; the
> chart data is in `docs/analysis/enforcement-2026/`. Nothing here is peer-reviewed.

## Why this topic, and why this title

The topic asked for was "Enforcement against AI rules in 2026". The counts were checked first:

- The AI Enforcement & Litigation Tracker holds **117 published records**; **28** have a main date in 2026. That is
  enough to describe what is recorded, not enough to measure a trend or compare countries.
- The tracker's public export does **not** carry the legal basis of each action, so this draft cannot say which laws
  were enforced, or how many actions rest on AI-specific rules rather than on data protection, consumer, competition,
  copyright or other general law. Record titles show examples of several (data protection, consumer protection,
  copyright, the EU Digital Services Act in [EN-E602BCA1], the US TAKE IT DOWN Act in [EN-02BA80D4]), but no count is given.
- So the title describes what the data supports: *legal actions concerning AI systems* recorded with a 2026 date.
  The larger datasets (Algorithm Register, 9,985 entries) are stronger in volume but are about government use of
  algorithms, not enforcement.

## What was counted

- **Records:** published records of the tracker in its public JSON export, as captured in the preview data snapshot of
  8 Dec 2026, 10:32 UTC (`api/data/analysis/enforcement-published-2026-12-08.json`, sha256 in `numbers.json`).
  Held records (not published) are not counted.
- **Year:** a record counts for 2026 when its *main date* is in 2026 (the decision date, else the date the matter was
  opened). 12 of the 28 also have a decision date in 2026.
- **Unit:** one record is one legal action as recorded. Related actions (for example, separate lawsuits by different
  states about the same service) are separate records. Counts are not weighted by size, money or people affected.
- **Rules:** every grouping is a written rule on public fields, listed in `numbers.json` (`rules`) and in the script.

## Headline findings

**1. 28 of 117 published records are dated 2026; 16 of them are open matters in which nothing has been decided.**
By stage: 8 investigations, 7 complaints or lawsuits filed, 1 preliminary finding (16 open, all unproven); 8 decisions or
judgments; 2 decisions under appeal (not final); 2 settlements (no finding). By quarter of the main date: Q1 3, Q2 11,
Q3 6, Q4 8 — this reflects where research has been done so far, not when actions happened (see Limits).
*Data:* `by-stage-2026.csv`, `by-quarter-2026.csv`, `status-by-finding-2026.csv`.

**2. Recorded actions are in 8 jurisdictions; half are in the United States.**
United States 14, Italy 5, Canada 2, Germany 2, European Union 2, Austria 1, United Kingdom 1, Netherlands 1.
This is where records exist, not where enforcement happens: many authorities have not been read yet.
*Data:* `by-jurisdiction-2026.csv`.

**3. In the United States, state attorneys general appear in 11 of the 14 records; the Federal Trade Commission in 3.**
The 11: investigations or letters by the attorneys general of California ([EN-694B1092]), New York ([EN-D6973DD9]),
Texas ([EN-293E3B3D]) and the Florida Office of Statewide Prosecution ([EN-3D9730F9]); lawsuits brought by the attorneys
general of Florida ([EN-9EEF1284]), Arizona ([EN-22682FE5]), Texas ([EN-97A3B045]), California ([EN-71AEB231]),
Virginia ([EN-038228EC]) and Oregon ([EN-D6757696]); and one multistate case settled with one defendant ([EN-A5D4FFE5]).
FTC: [EN-02BA80D4], [EN-D7BF4FC7], [EN-32FD4F21] (the last is an information-gathering study, not an enforcement case,
as its record states). No other US federal agency appears among the 2026 records.
*Data:* `by-body-type-2026.csv`; rule in `numbers.json` (`body_rules`).

**4. Outside the United States, data protection authorities appear in 7 of the 14 records.**
Italy's Garante 4 ([EN-D9BC48C8], [EN-23CBDAC0], [EN-AE0CF364], [EN-0520FECB]), the Office of the Privacy Commissioner
of Canada 2 ([EN-E6553C48], [EN-ED16476D]), the Dutch Autoriteit Persoonsgegevens 1 ([EN-DD66E265]). The other 7: courts
5 (claimant not a public body: [EN-536E42B8], [EN-5F0B25B8]; claimant not named in the record: [EN-79B20D75],
[EN-147DFD07], [EN-871B802F]), Italy's competition authority 1 ([EN-FD19F4F7]), the European Commission 1 ([EN-E602BCA1]).

**5. Eleven of the 28 records concern two general-purpose generative AI services; 9 of those 11 are open.**
6 records name an OpenAI entity as respondent (5 of them name ChatGPT): [EN-3D9730F9], [EN-E6553C48], [EN-9EEF1284],
[EN-22682FE5], [EN-97A3B045], [EN-71AEB231]. 5 records name Grok: [EN-694B1092], [EN-E602BCA1], [EN-ED16476D],
[EN-038228EC], [EN-D6757696]. Two of the eleven are decided, both by the Office of the Privacy Commissioner of Canada,
which found the complaints well-founded ([EN-E6553C48]: "well-founded and conditionally resolved"; [EN-ED16476D]:
"well-founded and not resolved"; the respondents' recorded positions are below). The other nine are investigations or
lawsuits: **the allegations in them are unproven**. Two records name Suno ([EN-536E42B8] decided, [EN-FD19F4F7] open).
*Data:* `respondents-named-2026.csv`, `ai-systems-named-2026.csv`.

**6. Of the 12 matters that reached a decision or settlement, 6 record a violation found, 1 a claim rejected; 2
settlements record no finding.** The remaining 3: one warning with the finding not stated in the sources
([EN-D9BC48C8]) and two fines whose *finding* field is empty ([EN-147DFD07], [EN-DD66E265] — a data gap, see the list
for the owner). Sanctions recorded: fines 3, settlement payments 2, orders to comply or stop 2, warnings 3 (two of them
in open matters: [EN-694B1092], [EN-02BA80D4]), ban on further processing 1, other measure 1;
11 records have no sanction recorded (mostly open matters). Amounts are not a field of the public export and are not
added up; they are given only as the records state them (table below).
*Data:* `by-sanction-type-2026.csv`, `records-2026.csv` (column `outcome`).

**7. For 15 of the 16 open matters, the record says no public statement of the respondent was found in the sources
consulted.** One open record notes a company step reported by the authority ([EN-D6973DD9]). Before any publication,
each open matter needs a fresh search for the respondent's public position (the platform's rule for pending
matters, CLAUDE.md rule 6).
*Data:* `open-matters-respondent-position-2026.csv`.

## Open matters (16) — unproven

No court or authority has decided these matters. An investigation, a complaint or a lawsuit is not a finding of
wrongdoing; what is stated is the authority's or plaintiff's account.

| Record | Date | Where | Stage | Respondent's position (as recorded) |
|---|---|---|---|---|
| [EN-694B1092] California AG investigation and cease-and-desist letter, Grok images | 2026-01 | US-CA | investigation | none found in the sources consulted |
| [EN-D6973DD9] New York AG letter to Instacart on algorithmic pricing | 2026-01-08 | US-NY | investigation | Instacart announced it was ending "item price tests" (per the AG's release) |
| [EN-E602BCA1] European Commission DSA proceedings against X concerning Grok | 2026-01-26 | EU | investigation | none found |
| [EN-3D9730F9] Florida statewide prosecutor, criminal investigation concerning OpenAI/ChatGPT | 2026-04-21 | US-FL | investigation | none found |
| [EN-02BA80D4] FTC warning letters to 12 "nudify" tool providers | 2026-05-20 | US | preliminary finding | none found |
| [EN-293E3B3D] Texas AG investigation, Meta AI glasses | 2026-05-20 | US-TX | investigation | none found |
| [EN-9EEF1284] Florida v. OpenAI and its chief executive | 2026-06-01 | US-FL | lawsuit filed | none found |
| [EN-23CBDAC0] Garante request to a national school body on a generative AI trial | 2026-06-03 | IT | investigation | none found |
| [EN-FD19F4F7] Italian competition authority investigation of Suno's terms | 2026-10-06 | IT | investigation | none found |
| [EN-22682FE5] Arizona v. OpenAI | 2026-10-14 | US-AZ | lawsuit filed | none found |
| [EN-97A3B045] Texas v. OpenAI and its chief executive | 2026-10-23 | US-TX | lawsuit filed | none found |
| [EN-32FD4F21] FTC Section 6(b) study of personalised pricing (study, not an enforcement case) | 2026-10-28 | US | investigation | none found |
| [EN-871B802F] CJEU reference, Like Company v Google (C-250/25) | 2026-11-03 | EU (HU referral) | reference pending | not stated in the Court's press release |
| [EN-71AEB231] California v. OpenAI | 2026-11-16 | US-CA | lawsuit filed | none found |
| [EN-038228EC] Virginia v. SpaceX entities and X Corp., Grok images | 2026-11-23 | US-VA | lawsuit filed | none found |
| [EN-D6757696] Oregon v. SpaceX entities and X Corp., Grok images | 2026-11-23 | US-OR | lawsuit filed | none found |

## Decided, settled or under appeal (12)

| Record | Date | Where | Stage | Finding | Outcome as recorded | Respondent's position (as recorded) |
|---|---|---|---|---|---|---|
| [EN-79B20D75] UK High Court, judicial review of police live facial recognition | 2026-04-21 | GB | decided | claim rejected | review dismissed; policy held lawful | — |
| [EN-E6553C48] Privacy Commissioner of Canada and Quebec CAI, OpenAI/ChatGPT training data | 2026-05-06 | CA | decided | violation found | well-founded and conditionally resolved (some points unresolved) | OpenAI acknowledged that the models could disclose personal information in some circumstances and made commitments |
| [EN-D9BC48C8] Garante warning to a start-up, AI plug-in detecting employee stress | 2026-05-28 | IT | decided | not stated | warning; no fine | — |
| [EN-ED16476D] Privacy Commissioner of Canada, X Corp. and xAI, Grok image generation | 2026-06-11 | CA | decided | violation found | well-founded, not resolved; five recommendations | respondents disagreed with the conclusions; committed to four recommendations |
| [EN-A5D4FFE5] States' RealPage case, settlement with LivCor | 2026-06-18 | US | settled | no finding | USD 7 million, subject to court approval | — |
| [EN-147DFD07] Austrian Supreme Administrative Court, Österreichische Post "party affinity" score | 2026-06-24 | AT | decided | (field empty) | fine set at EUR 13 million | the company argued it had not acted culpably (as recorded by the court) |
| [EN-AE0CF364] Garante, Character Technologies (Character.AI) | 2026-07-03 | IT | decided | violation found | fine of EUR 158,000 and order to comply | the company contested the violations |
| [EN-0520FECB] Garante, broadcaster R.T.I., AI-altered image and voice | 2026-07-23 | IT | under appeal | violation found | reprimand and ban on further processing; no fine | the company argued viewers were told the videos were not authentic |
| [EN-536E42B8] Munich Regional Court I, GEMA v Suno | 2026-07-31 | DE | decided | violation found | claims predominantly granted for six works | the defendant contested protection and reproduction (as reported by the court) |
| [EN-DD66E265] Autoriteit Persoonsgegevens, Uber | 2026-08-21 | NL | under appeal | (field empty) | fine of EUR 824,990,000, appealed | Uber has appealed |
| [EN-D7BF4FC7] FTC consent orders, "Active Listening" marketing claims | 2026-08-27 | US | settled | no finding | payments totalling USD 930,000; bar on misrepresentation | — |
| [EN-5F0B25B8] Cologne Regional Court, consumer association v messaging-app provider | 2026-09-17 | DE | decided | violation found | injunction | the defendant argued it was not the right defendant and that processing was lawful |

Decisions under appeal are not final.

## Limits (to be printed with any version of this analysis)

1. **Scope, not coverage.** The tracker covers jurisdictions in scope; it does not hold every action in them. The
   research notes of the two 2026 research rounds say that only a few listings were read completely back to
   1 January 2025 (the FTC's press releases; Italy's Garante AI topic listing; Spain's AEPD feed; France's CNIL
   sanctions list; the UK ICO enforcement list; the European Commission's press corner for AI terms; Korea's PIPC
   English list; Australia's eSafety Commissioner). Everything else — most national authorities, almost all courts,
   Brazil, Japan, China, India, Singapore, many US states — was read partly or not at all. **A jurisdiction with no
   record is a jurisdiction not yet researched as often as one with no action.**
2. **No trend.** The research notes state that the dataset "cannot be called complete back to any date" and that
   charts over time should not show a trend. The quarter counts and the 2025/2026 counts (28 each) show research
   effort, not change.
3. **Lag.** Records were published on 24 Nov (4 of the 28) and 7–8 Dec 2026 (24 of the 28). Actions from late 2026 are
   still being added; the research notes list further 2026 actions found but not yet written up.
4. **Not individually reviewed.** All 28 records (all 117) carry the review state "published under owner decision, not
   individually reviewed by a person; from an official source, not individually verified" in their public metadata.
   The external sample audit (`docs/audit/`) has not happened yet.
5. **Held records are excluded.** Records held for review (for example, unproven allegations where the respondent's
   position was not found at the time, or records naming private individuals) are not counted.
6. **Fields not in the public export:** legal basis, alleged violation, sanction amount and currency. Hence no counts
   by law and no sums of money.
7. **Main date** is the decision date if there is one, else the opening date; some sources give only a publication date
   (the records' notes say so).
8. **Grouping rules are text rules** on authority, plaintiff, respondent and system names (in `numbers.json`). They were
   checked by hand against all 28 records for this draft; they are not a classification by a person.

## Reproduce

```
cd api
node scripts/analysis/enforcement-2026.mjs            # reads the committed snapshot; writes docs/analysis/enforcement-2026/
```

To refresh from a newer capture: decode the tracker's export from the preview data (`<data-src>/dl/enforcement--export.json.gz.b64.txt`,
base64 then gunzip) and run with `--in <file> --meta <data-src>/extra.json`. Same input gives byte-identical output.

Chart data (all in `docs/analysis/enforcement-2026/`, each row with its record ids): `by-year-all-records.csv`
(for the coverage note only, not a trend chart), `by-quarter-2026.csv`, `by-month-2026.csv`, `by-jurisdiction-2026.csv`,
`by-body-type-2026.csv`, `by-stage-2026.csv`, `status-by-finding-2026.csv`, `by-sanction-type-2026.csv`,
`respondents-named-2026.csv`, `ai-systems-named-2026.csv`, `open-matters-respondent-position-2026.csv`,
`records-2026.csv`, `numbers.json`.

## For the owner only: data issues found while drafting (not for publication)

1. **A private individual is named in a published record title.** [EN-79B20D75]'s title gives the case name with the
   claimants' surnames. One claimant appears to be a private individual. Under the platform's rule (no names of private
   individuals) the title should give the case without the names (for example, "R (on the application of two claimants)
   v Commissioner of Police of the Metropolis [2026] EWHC 915 (Admin)"). This draft does not repeat the names. Not
   changed: needs your decision and a correction entry (rule 7).
2. **Finding field empty on two decided records with fines:** [EN-147DFD07] and [EN-DD66E265].
3. **[EN-DD66E265] should be re-checked against its source** before any use: the recorded fine (EUR 824,990,000) is by
   far the largest amount in the tracker, and the title combines a 2026 decision with a 2023 court reference.
4. **[EN-32FD4F21]** is an FTC study that its own record says is "not an enforcement case": its inclusion in the tracker
   (procedural status "investigation") is a scope question for the method page.
5. **Respondent position:** 15 of 16 open 2026 matters say none was found; a fresh search is needed before publication.

[EN-694B1092]: https://aipolicy.ai/enforcement/record/?id=EN-694B1092
[EN-D6973DD9]: https://aipolicy.ai/enforcement/record/?id=EN-D6973DD9
[EN-E602BCA1]: https://aipolicy.ai/enforcement/record/?id=EN-E602BCA1
[EN-3D9730F9]: https://aipolicy.ai/enforcement/record/?id=EN-3D9730F9
[EN-79B20D75]: https://aipolicy.ai/enforcement/record/?id=EN-79B20D75
[EN-E6553C48]: https://aipolicy.ai/enforcement/record/?id=EN-E6553C48
[EN-02BA80D4]: https://aipolicy.ai/enforcement/record/?id=EN-02BA80D4
[EN-293E3B3D]: https://aipolicy.ai/enforcement/record/?id=EN-293E3B3D
[EN-D9BC48C8]: https://aipolicy.ai/enforcement/record/?id=EN-D9BC48C8
[EN-9EEF1284]: https://aipolicy.ai/enforcement/record/?id=EN-9EEF1284
[EN-23CBDAC0]: https://aipolicy.ai/enforcement/record/?id=EN-23CBDAC0
[EN-ED16476D]: https://aipolicy.ai/enforcement/record/?id=EN-ED16476D
[EN-A5D4FFE5]: https://aipolicy.ai/enforcement/record/?id=EN-A5D4FFE5
[EN-147DFD07]: https://aipolicy.ai/enforcement/record/?id=EN-147DFD07
[EN-AE0CF364]: https://aipolicy.ai/enforcement/record/?id=EN-AE0CF364
[EN-0520FECB]: https://aipolicy.ai/enforcement/record/?id=EN-0520FECB
[EN-536E42B8]: https://aipolicy.ai/enforcement/record/?id=EN-536E42B8
[EN-DD66E265]: https://aipolicy.ai/enforcement/record/?id=EN-DD66E265
[EN-D7BF4FC7]: https://aipolicy.ai/enforcement/record/?id=EN-D7BF4FC7
[EN-5F0B25B8]: https://aipolicy.ai/enforcement/record/?id=EN-5F0B25B8
[EN-FD19F4F7]: https://aipolicy.ai/enforcement/record/?id=EN-FD19F4F7
[EN-22682FE5]: https://aipolicy.ai/enforcement/record/?id=EN-22682FE5
[EN-97A3B045]: https://aipolicy.ai/enforcement/record/?id=EN-97A3B045
[EN-32FD4F21]: https://aipolicy.ai/enforcement/record/?id=EN-32FD4F21
[EN-871B802F]: https://aipolicy.ai/enforcement/record/?id=EN-871B802F
[EN-71AEB231]: https://aipolicy.ai/enforcement/record/?id=EN-71AEB231
[EN-038228EC]: https://aipolicy.ai/enforcement/record/?id=EN-038228EC
[EN-D6757696]: https://aipolicy.ai/enforcement/record/?id=EN-D6757696
