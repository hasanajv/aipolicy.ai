# aipolicy architecture visual: three concept directions

Prototypes for the owner to choose from. Each file is a standalone page with a mock hero (compact version) and the "How aipolicy is built" section (expanded version); the phone layout switches in under 760 px. All figures are sample figures and are labelled as such on the page.

| | File | Size (HTML + CSS + JS, unminified, fonts excluded) |
|---|---|---|
| A | `concept-a.html` The Assay | 40 KB |
| B | `concept-b.html` The Constellation | 37 KB |
| C | `concept-c.html` The Blueprint | 38 KB |

Open with `?still` to load paused. `window.__clk.seek(0..1)` scrubs the animation; in C, `window.__setP(0..1)` scrubs the scroll reveal.

**Recommendation: C, The Blueprint**, borrowing A's "follow one record" stepper for the expanded version. Reasons are at the end.

## What every concept shows

The same mechanism, the same words, the same status scale (Live / In build / Planned, AI off):

1. Public sources, free and official only (five kinds).
2. One monthly cycle: collect, check against the source, evidence class, review gate where a person approves. One sample record in five is visibly held in review, so the gate is seen to do something.
3. The Knowledge Engine, one shared record (Search index live; Records and Links in build).
4. Four arms on the same record (Databases live, Observatories in build, Research & Analysis live, News & Publications in build).
5. What you can use (Search, Data & API, Citations live; Alerts, Ask aipolicy in build).
6. Corrections from readers going back to checking; Advisory outside, behind a firewall, seeing published records only.

## What was checked

| Check | Result |
|---|---|
| Layouts | 1440 and 390, no horizontal overflow in any concept |
| Motion | 60 fps measured in headless Chromium while playing; per-frame writes are `transform` and `opacity` only |
| Reduced motion | Loads paused in a complete state; Play still works if the reader asks for it |
| Keyboard | Every control reachable by Tab; visible focus ring; Enter/Space and Esc work on B's lenses and C's layers; A's stepper is a native range input |
| Text alternative | "Show as a list" in every concept, plus a `noscript` sentence |
| Console | No page errors |

Not checked: Firefox and Safari, a real screen reader, real touch devices, and contrast with a measuring tool (colours are the site's own tokens, which pass AA on paper, but the small labels below were not audited).

Known rough edges across all three: some labels on the phone layouts are 8 to 9.5 px mono, which is below what the site should ship; the diagrams are drawn by JavaScript, so the site version needs server rendering to show without scripts.

## A. The Assay

**Idea.** Four isometric plates: documents drop from the sources plate, pass under a scanner (quote, date, evidence class), stop at a gate with a person beside it, and become blocks on a dark record plate that feeds four coloured arm tiles. In the hero the plates are stacked; expanded, they open into a diagonal cascade with a "Follow one record" stepper of eight captions.

**Why it beats the current diagram.** The current one is boxes and arrows that say a check happens; this one shows a document being checked, approved or held. The stepper gives a non-expert a single story to follow instead of a map to decode.

**Accessibility and performance.** Stepper is a range input with previous/next buttons; captions go to a live region only when the reader steps. Five tokens and four dots are moved per frame. Callouts are plain text beside the plates, never skewed.

**Effort to bring into the site.** About 3 to 4 days. One Preact component with two layout configs (stack, cascade), status and counts from `architecture.json` and the API, SVG rendered on the server, animation attached on the client.

**Risks.** The isometric look is the furthest from the site's flat editorial style and may read as "tech product". The cascade is tall (about 780 px at desktop). Plate contents are small, so the callouts carry the meaning. The firewall and Advisory sit in a corner and feel less integrated than in C.

## B. The Constellation

**Idea.** The Knowledge Engine is a dark disc ringed like an instrument: sources stream to one gate on the rim, approved records enter as points and link up across five lanes (law, authority, enforcement, incident, remedy). The four arms are four lenses on the same disc; hover or tap a point to trace its chain, or pick a lens to see what that arm looks at.

**Why it beats the current diagram.** It is the only one that shows what is distinctive about the platform: records linked from law to practice, and four arms as views of one record rather than four silos. It is also the most striking image of the three.

**Accessibility and performance.** Lenses are keyboard buttons with `aria-pressed`; points are pointer-only, so three "trace a sample" buttons give keyboard users the same result, with a text readout. About 25 points and 30 links; per-frame work is a handful of opacity changes.

**Effort to bring into the site.** About 4 to 5 days, more if the points should be real records. Needs an editorial decision on what each lens highlights.

**Risks.** Truthfulness is the main one: Links are in build, so the network shown is illustrative. The prototype says so, but the picture still promises more than is live today. Which records each lens highlights is my assumption, not a documented rule. A dark disc is a strong departure in a light hero. The five-second read is weaker than A or C: it looks beautiful before it looks clear.

## C. The Blueprint

**Idea.** "How aipolicy is built" drawn literally as an architect's section: public sources are the foundations, the ground floor is a checking hall with a person at the gate and an AI switch set to off, the first floor is the archive, the second floor has four rooms, and the roof terrace is open to everyone. Advisory is a separate building next door, and the firewall is an actual wall.

**Why it beats the current diagram.** The metaphor matches the headline, so the picture explains itself: built on public sources, a person at the gate, one archive under four rooms. Every hard-to-draw idea becomes a familiar object (firewall as a wall, human review as the one solid figure in the drawing, monthly cycle as a dimension line). It is the closest to the site's paper-and-ink editorial feel.

**Accessibility and performance.** "Peel a layer" buttons isolate one floor and show its items with status pills in a live region. The expanded drawing assembles from the foundations up as it scrolls into view; with reduced motion it is simply complete. Lightest per-frame work of the three.

**Effort to bring into the site.** About 2 to 3 days. One parametric drawing function already serves hero, desktop and phone; it maps directly onto the existing `layers`, `arms` and `advisory` keys in `architecture.json`.

**Risks.** It reads bottom to top, against the usual top-down habit; the numbered levels and the build-up reveal mitigate this but it should be tested with a few readers. The drawing is dense, and the hero version has the smallest labels. "Records" and "Links" are drawn as full shelves while marked in build, which could overstate them; they could be drawn as outlines until live.

## Recommendation

**Choose C, The Blueprint.**

- **Clearest in five seconds.** A building has a ground, a door with a guard, a store and rooms. No legend is needed, and it stays readable as a still image, which matters for reduced motion, social cards and the About page.
- **Most truthful by construction.** The firewall, the person at the gate and "AI off" are objects in the drawing, not labels beside it. B's network leans on links that are still in build.
- **Most on brand and cheapest.** Ink on paper with red annotations is already the site's voice, and it is the smallest integration job.

Two things worth carrying over:

- **From A:** the eight-step "Follow one record" stepper, driving the record that already travels through C's checking hall. It is the best single interaction in the set.
- **From B:** keep the constellation for the day law-in-action links go live, as the visual for the Knowledge Engine itself rather than for the whole platform.

If the owner wants more motion and spectacle in the hero than C offers, A is the second choice.

## Files

- `concept-a.html`, `concept-b.html`, `concept-c.html`: the prototypes (need the `fonts/` folder beside them).
- `src/`: sources (`base.css`, `base.js`, `page.html` shared; `a|b|c.{css,html,js}` per concept); `build.cjs` assembles them.
- `shots/`: screenshots at device scale factor 2, named `{a|b|c}-{1440|390}-{state}-{compact|expanded}.png`.
  - `rest`, `mid`: at rest and mid-animation.
  - `seq1` to `seq6`: six motion frames; `{k}-{width}-motion-sheet.png` puts them on one sheet.
  - `interact-*`: A stepper, B lens and trace, C peeled layer; `c-1440-scroll-25/50/75.png` is the scroll reveal.
  - `reducedmotion`, `keyboard-focus`: the accessibility states.
- `shot.cjs`, `seq.cjs`, `sheet.cjs`: the Playwright scripts that produced them. `_sheet.html`, `dbg.cjs` and `patch1.py` are leftover scratch files and can be deleted.
