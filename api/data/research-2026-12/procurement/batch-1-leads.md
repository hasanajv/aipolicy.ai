# Procurement, batch 1: leads and open points (7 Dec 2026)

Nothing here is a finding. These are things the researcher could not confirm or did not reach.

## Could not be confirmed

- **Buyer behind a publishing account (10 Contracts Finder records, held).** The portal shows "BIP SOLUTIONS LIMITED", "TRINITY PREMIUM AUTO LLC" or a person's name where the buyer should be. The notice text often names the real buyer (for example "BlueLight Commercial, on behalf of … Police"). Each needs the buyer set by hand from the notice text.
- **Same award on both portals (32 records flagged).** Pairs carry `possible_duplicate_of`; decide which notice is the main one at import.
- **Link to the Global Algorithm Register.** A name match (same public body, shared words in the title) against the November 2026 snapshot gave one wrong match and no good one. A proper match needs the system name and supplier compared by hand, for example the GOV.UK site search contracts against the register's "GOV.UK site search" entry, and police live facial recognition contracts against register entries for the same force.
- **Ambient voice technology, predictive analytics, virtual agents** bought with no AI words in the notice (held as uncertain): the owner decides whether the rule should count them.

## Not reached

- Human-readable notice pages and attached contract documents on both portals (HTTP 403 from this environment; see `BLOCKED.md`).
- Tender notices without an award, pipeline notices, and all years before 2024.
- Devolved portals (Public Contracts Scotland, Sell2Wales, eTendersNI) were not searched directly.

## For the next round

- Add the same rules for tender-stage notices (Find a Tender `stages=tender`, Contracts Finder statuses "Open" and "Closed").
- Consider adding search terms seen in the notices but not in the list: "agentic", "ambient scribe/AVT", "transcription and summarisation", "Magic Notes"/"Beam Notes" style product names are found today only because the notices also say "AI".
