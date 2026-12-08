# CLAUDE.md

## ⚠ Content rules (non-negotiable)
The site has been through a credibility pass. Every claim must stay inside what aipolicy can prove today. Keep these rules in the new codebase's `CLAUDE.md`:

1. **Everything shown is Live; what cannot operate is not shown (owner decision, 1 Dec 2026).** A public feature appears only when it actually operates, and is then labelled Live. A feature that is built but cannot operate yet (it needs the AI switch, a payment or e-mail account, a responsible person, or hosting) is hidden from public pages until it can, never labelled as operating. Facts that are not yet true are not claimed anywhere: the registry is not open, the advisory board is not seated, nothing is externally peer-reviewed.
2. **"100+" = scope, not coverage.** Always "jurisdictions in scope", never "countries tracked".
3. **"Peer-reviewed" only as intent** ("built for peer review", "submitted for peer review").
4. **Features not yet operating:** Intelligence Hub alerts are e-mail alerts (daily or weekly), never "real-time"; they are not shown publicly or sold until they operate. "Ask aipolicy" (the research assistant chat): one free question per free account, then paying subscribers only, with a daily cap on free questions (owner decisions of 30 Nov and 2 Dec 2026); it is not shown publicly until AI is switched on (rule 1). The Pricing page is hidden for now (owner, 2 Dec 2026).
5. **Sample data stays labelled.** Registry charts = "sample shapes, not live data". Research monthly-report previews = "Specimen — section N".
6. **Named case studies** (Home): every card cites a public source; pending litigation is marked unproven with the subject's position. Keep the standing note above the cases. Never add a quote or allegation without a primary source.
7. **Corrections are public.** Any substantive copy change to a claim gets a dated Changelog entry (see v1.4.0–v1.4.2 for the format).
8. **Firewall.** Advisory does not certify developers whose systems Research examines — do not write copy implying otherwise.

## Working rule

Never change site copy without asking me first. Exception (owner, 8 Dec 2026): the wording and layout proposals listed in `docs/prompts/OWNER-DECISIONS-2026-12-08.md` may be decided and applied by Claude.

Main branch until 31 Dec 2026 (owner, 8 Dec 2026): every piece of work Claude has approved and fully tested is merged to `main` without asking. Nothing is left waiting for confirmation or hidden on the platform, except what cannot operate (AI off until "switch AI on", payments, e-mail sending). Decisions: `docs/prompts/OWNER-DECISIONS-2026-12-08.md`.

Every finished change is always published (owner, 2 Dec 2026): as soon as a change is built and checked, the previews it affects (website, app, admin panel) are republished at their usual links, and the owner is told what is now visible. Changes are never left waiting unpublished; if two jobs touch the same pages, publish as soon as the first is finished and again after the second.

Everything is saved (owner, 8 Dec 2026): all work is kept unless the owner and Claude agree that something is deleted. Research, check and judge steps write each record or decision to their file the moment it is done (never only at the end) and continue from that file after a restart. Work in progress is committed and pushed to GitHub at least every 15 minutes (research files by an automatic save), and every finished step is committed and pushed straight away. Before stopping or restarting any job, its unsaved work is saved first. Nothing is deleted, overwritten or discarded without that agreement.

Going live (owner, 7 Dec 2026): whenever work on setting the platform live starts, first remind the owner of the hosting note at the top of `docs/GO-LIVE-HETZNER-NETLIFY.md` (Render alone can run everything; Netlify, Supabase, Vercel are optional; Hetzner + Netlify is the cheaper existing plan; credit programs).
