# Handoff: aipolicy.ai public website

> **Status, November 2026.** This file is the original design handoff and is kept for the design rules below. The
> platform has since been built: `site/` (website and app screens, Astro), `api/` (server), `admin/` (staff panel),
> `app/` (iOS/Android shell), `deploy/` (server setup). To put it online follow [`docs/LAUNCH-CHECKLIST.md`](docs/LAUNCH-CHECKLIST.md);
> for how the parts fit together read [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). Sentences below such as "No framework
> exists yet" or "forms — currently front-end only" describe the handoff moment, not today.

## Overview
Public website for aipolicy — a Swiss-based research project on AI accountability, pre-launch (Bern, Switzerland). Four arms: **Bias Registry** (public incident reporting), **Research**, **Intelligence Hub** (subscription regulatory database), **Advisory** (paid audits). A cross-arm **Alignment programme** page ties them together. Methodology, Changelog, Privacy, Data Request and Imprint carry the project's trust and legal commitments.

## About the design files
Files in `pages/` are **design references built in HTML** — they show the intended look, copy and behaviour. They are not production code. Recreate them in a real framework.

- No framework exists yet. Recommended: **Astro** (content-heavy, mostly static, islands for the few interactive parts) or **Next.js** if the registry intake, auth and Hub search will share one app.
- Each `.dc.html` opens directly in a browser for reference (keep `support.js` beside them).
- Structure inside each file: markup between `<x-dc>` tags; a `class Component` script at the bottom holds data arrays (cases, arms, ledger rows, FAQ items) and small UI state. **Lift that data into content files** (MDX / JSON / CMS) rather than hard-coding.
- `{{ name }}` holes and `<sc-for>` / `<sc-if>` are the reference runtime's templating — map to your framework's loops/conditionals.
- `<dc-import name="X">` = reuse of sibling file `X.dc.html` (e.g. `Logo`, `ArmPage` — the shared template behind Registry, Research, IntelligenceHub, Advisory).

## Fidelity
**High-fidelity.** Final colours, type, spacing, copy and interactions. Recreate pixel-faithfully. **Copy is final and legally reviewed in spirit — do not rewrite it** (see Content rules).

## ⚠ Content rules (non-negotiable)
The site has been through a credibility pass. Every claim must stay inside what aipolicy can prove today. Keep these rules in the new codebase's `CLAUDE.md`:

1. **Pre-launch tense.** The registry is not live, the advisory board is not seated, nothing is externally peer-reviewed. Use "built for", "in development", "in build", "planned". Never describe these as operating.
2. **"100+" = scope, not coverage.** Always "jurisdictions in scope", never "countries tracked".
3. **"Peer-reviewed" only as intent** ("built for peer review", "submitted for peer review").
4. **In-build features:** Intelligence Hub real-time alerts and "Ask aipolicy" must always carry "in build" and must not be sold as part of a subscription.
5. **Sample data stays labelled.** Registry charts = "sample shapes, not live data". Research monthly-report previews = "Specimen — section N".
6. **Named case studies** (Home): every card cites a public source; pending litigation is marked unproven with the subject's position. Keep the standing note above the cases. Never add a quote or allegation without a primary source.
7. **Corrections are public.** Any substantive copy change to a claim gets a dated Changelog entry (see v1.4.0–v1.4.2 for the format).
8. **Firewall.** Advisory does not certify developers whose systems Research examines — do not write copy implying otherwise.

## Screens
Public: `Home`, `Services`, `Alignment`, `About`, `Contact`, `Registry`, `Research`, `IntelligenceHub`, `Advisory`, `Methodology`, `ReportBias` (incident intake form), `News`, `Press`, `Changelog`, `Privacy`, `DataRequest`, `Imprint`, `NotFound`.
Signed-in: `Auth`, `Account`, `Admin`.
Shared parts: `Logo`, `LogoSymbol`, `ArmPage` (arm-page template).
Not a site page: `BusinessCard` (print asset).

Global layout on every public page:
- **Header**: sticky, `rgba(246,243,236,0.92)` + `backdrop-filter: blur(8px)`, bottom border `#DCD6C8`, max-width 1440px. Logo left · nav (Home, Services, Alignment, About, Contact; active item weight 600 + 2px `#B23B2E` underline) · account icon (36px circle) + primary CTA "Report AI Bias".
- Nav wraps under 640px. **To do:** replace with a proper mobile menu — five items is too many for the wrap.
- **Footer**: `#EDE8DB`, 4 columns (brand blurb + addresses · Initiative · Resources · status), legal row below.
- Skip-to-content link and `:focus-visible` outline (2px `#B23B2E`, offset 2px) on all pages.

Alignment page (newest; most argued-over content): hero with "gap we measure" panel and a **Stage of work** disclaimer → four-arm grid → filterable tracked-threads grid (All / Technical / Policy / Theory) → dark **Claims ledger** (claim · what verification requires · status chip) → four positions → three "Take part" cards.

## Interactions
- Home headline: first word rotates **Fair → Accountable → Explainable** + fixed "AI, for all." (~4s cycle). Open decision: owner may swap "Explainable" for "Contestable" (Alignment page calls explainability contested).
- Home stat counters animate up on scroll (`data-count-to`).
- Card hover: `translateY(-3px)` + `box-shadow 0 16px 32px rgba(22,26,34,0.1)`, 0.2s ease. CTA arrows nudge `translateX(3px)`.
- Pulsing status dot: opacity 0.3↔1, 1.8s ease-in-out infinite.
- All motion disabled under `prefers-reduced-motion`.
- Alignment thread filter: client-side, `aria-pressed` on buttons.
- ReportBias, Contact, DataRequest, Auth: forms — currently front-end only. Backend requirements are in `internal/Backend Readiness Spec`.

## Design tokens
Colours
- Paper `#F6F3EC` · paper-2 `#EFEAE0` · paper-3 (footer/sections) `#EDE8DB`
- Ink `#161A22` · body `#3A3F4B` · muted `#4A4F5C` · rule `#DCD6C8`
- Accent red `#B23B2E` · hover `#8E2E24` · red on dark `#E8785A`
- Teal `#2F5D62` (Hub / evaluation) · brown `#7A5C3E` (Research / contested)
- Dark section `#161A22`, dark rule `#2A2F3A`, dark body `#C9CDD6`, dark muted `#8890A0`/`#A8AEBA`

Type
- **Sora** (Google Fonts, 400–800) for everything. Mono labels: `'SF Mono','Roboto Mono',monospace`, 10–11px, letter-spacing 0.1–0.12em, uppercase.
- H1 `clamp(30px,4.4vw,52px)` 700–800, tracking −0.02em, line-height ~1.06
- H2 `clamp(22px,2.9vw,32px)` 700, tracking −0.015em, line-height 1.14
- Eyebrow 13px 700, tracking 0.14em, uppercase, `#B23B2E`
- Body 15–17px, line-height 1.6; small 12.5–13.5px
- `text-wrap: pretty` on headings and paragraphs

Shape & spacing
- Radius: 2px on buttons; cards square-cornered; icon buttons fully round
- Borders 1px `#DCD6C8`; arm accent = 2px top or left border in the arm colour
- Section padding 56–76px vertical; container max-width 1440px (1180px for narrower sections), 32px side padding
- Grids: `repeat(auto-fit, minmax(260–330px, 1fr))`, gap 16–18px

## Assets
`assets/`: `favicon.svg`, `og-image.png`, `brand-kit/` (social banners: four-arms 1080×1080, registry 1200×630, report-bias 1200×630, trust-stat 1080×1350). Logo is code-drawn in `Logo.dc.html` / `LogoSymbol.dc.html` — export as SVG.

## Internal — do not deploy
`internal/` holds the Strategic Assessment and Backend Readiness Spec. Candid working documents. **Exclude from any build or deploy.** The readiness spec lists what the backend must do before launch claims hold — read it before building forms, auth or the registry.

## Open owner decisions (not for the developer to settle)
- Named advisory board and team page content
- Legal structure (foundation vs. operating company) — Methodology promises publication once filed
- Headline word "Explainable" vs. "Contestable"
