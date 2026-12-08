# The intro film: scene index (version 4, Phase 7, 8 Dec 2026)

`intro-v3.html` is about 95 KB. Never read or rewrite it whole: find the lines below with `grep -n` and read them with `sed -n 'a,bp'`.
Line numbers are those of 8 Dec 2026; re-run `grep -n "data-beat=\|^function \|^FXS.push" intro-v3.html` after an edit.

## What decides what is shown
| File | What it holds |
|---|---|
| `film-beats.json` (hand-edited) | Every beat: id, template, chapter (rail), feature key, seconds per cut (`main`, `short`; 0 = left out). |
| `film-data.json` / `film-data.js` (generated) | Built by `build-film-data.mjs` from `site/src/content/`: features.json (both profiles, onWhenData), arms/databases.json `cards` (8 databases in 4 groups, Phase 2 additions with their switches, the "Compare proposals" view), arms/observatories.json (the 4 observatories), research/library-ui.json, navigation.json, app-promo.json, home.json (kinetic words). The QR code to https://aipolicy.ai/get-app/ is made with the site's own `qrcode` package. The app chapter appears only when `FILM_API` is set and `GET /v1/app/latest` returns a version. |
| `render.cjs` | `frames` (one JPEG per frame, `window.seek(t)`) and `check` (the check report plus one labelled still per beat). |
| `../render-all.sh` | The one command: data → checks → contact sheets → frames → music → encodes → captions → archive → install. `--if-changed` (monthly update) and `--check-only`. |
| `music.py`, `captions.py` | Original synthesised music timed to the edit; WebVTT captions from the on-screen text of the same timeline. |

A beat appears in a variant exactly when its `feature` is on in that profile (`?v=pre` = prelaunch, `?v=launch` = launch). Items inside a list carry their own feature key and drop out the same way. Preview a switched-off feature with `&force=<key>` (never for a published render).

## Templates (lines 787–887)
| Template | Function | Used by | Shows |
|---|---|---|---|
| list | `tplGroups` (812) / `tplCards` (828), text `TPL_TEXT` (798) | d1 databases, o1 observatories, r1 research, u1 for you | Chapter kicker, heading, a count sentence from the number of names shown; grouped names arriving in sequence (cards with one-liners for the observatories). |
| feature | `tplFeature` (838) | ol "Was an algorithm used on me?" (officeLookup; off today) | Icon, name, one line, a small drawing; a search box typed out when the beat has `typed`. Text lives in film-beats.json. |
| app | `tplApp` (849) | ap (only with a current app version) | Download sign and the QR code, which draws itself in. No store badges. |
| end / kinetic word | FXS at 878 | b1 brand card, c1 end card (`data-kinetic`) | "Fair AI, for all." then "Safe AI, for all.": only the red word changes, half-way through the beat. Captions read "Fair and safe AI, for all." (`kineticStill`). |
| templates() | 859 | all | Adds each template beat's `.tx` and `.vis` to the stage; the generic engine (`index`, `seek`, 891–945) animates them. |

## Hand-made scenes (kept as they were, where they still fit)
| Beat | Body lines | Code | What it shows |
|---|---|---|---|
| p1 problem | 369–376 | build (726), FXS 971 | Scattered documents gather into one red point. |
| b1 brand | 377–384 | FXS 983, kinetic 878 | Logo; the point becomes the dot of the "i"; tag line with kinetic word. |
| h1–h4, a0 the building | 385–414 | `buildBld` 660, `planBld` 996, `camAt` 1017, FXS 1022 | Sources → checking hall (review gate: "WHAT FAILS IS HELD") → archive → four arms → terrace; "follow one record". The camera flies into each arm's room when its chapter starts. |
| d2 record close-up | 416–437 | FXS 1061 | EN-F500A251 (AI Enforcement & Litigation Tracker), SyRI judgment. |
| dx, d3 Provision Matrix | 438–465 | FXS 1063 | Not in the cuts since v4 (0 s): close-ups only where the owner listed them. Kept for reuse. |
| o2 chart | 467–481 | FXS 1082 | Not in the cuts since v4. |
| o3 AI Safety & Risk close-up | 482–487 | build (security grid), FXS 1086 | Key question on documented misuse and attacks; layout only, no figures. |
| r3, r4 Ask aipolicy | 490–520 | FXS 1091 | Launch only (`ask`). Question typed, answer cites its record. |
| rb Report AI bias | 521–541 | FXS 1108 | Launch only (`biasReporting`). |
| rl Research Lab | 542–554 | FXS 1111 | Launch only (`researchLab`). |
| n1 news | 555–569 | build | Today's top stories (bars, no headlines); aipolicy monthly row only with `monthlySignup`. |
| f1 independence | 571–577 | planBld (firewall) | Advisory behind a firewall. Main cut only. |
| c1 end card | 578–585 | kinetic 878 | Logo, kinetic tag line, aipolicy.ai. |

## Engine and checks
- DATA block 591–630; timeline 641 (`TL`, `ORDER`, `TOTAL`); chapter rail `chrome` 946 (a chapter with no beat in the variant has no rail segment).
- Check mode `?check=1` (`check`, 1117): seeks to 62% of every beat and reports text outside the stage, outside its card, cut off, or overlapping other text; one JSON report (`window.CHECK`, printed to the console). `&label=1` shows the beat id for contact sheets.

## Enhancements in v4 (owner, 4 Dec 2026: "enhanced in animations if and when you think it is appropriate")
1. List scenes: items arrive in sequence (one template, so every list gains it).
2. The kinetic red word on the brand and end cards, as on the website (no number is ever animated).
3. The QR code draws itself in (app template), and the office search is typed out (feature template with `typed`). Both wait for their features to be live.
4. The chapter rail shows only the chapters present in the variant.
