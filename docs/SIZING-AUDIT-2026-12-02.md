# Sizing audit: laptop and desktop screens (2 Dec 2026)

Question from the owner: "Does the website look good, and at what percentage? I want the home page to look good on a
laptop screen or PC."

## Short answer

- **Leave the browser at 100 %.** The site is designed for 100 % zoom. After this pass the home page fits well on every
  common laptop and desktop screen at 100 %.
- **What looks good:** on a laptop (1366, 1440 or 1536 wide), browser zoom from **90 % to 110 %**. On a 1920 × 1080 PC
  monitor, **90 % to 125 %**. Windows display scaling of 100 %, 125 % or 150 % is fine.
- **At 125 % on a laptop** (or 150 % Windows scaling with 110 % zoom) the window is narrower than 1240 points, so the
  menu folds into the ☰ button. This is intended and it still looks right; the hero still fits.
- Nothing scrolls sideways at any size we tested.

## How we tested

The launch build of the site, opened in Chrome (Playwright) at the sizes a browser really sees after the operating
system's scaling: 1280 × 720, 1366 × 768, 1440 × 900, 1536 × 864 (a 1920 × 1080 laptop at 125 % Windows scaling, the
most common laptop setup), 1680 × 1050, 1920 × 1080 and 2560 × 1440. Browser zoom of 90 %, 110 % and 125 % was tested
at 1536 × 864 and 1920 × 1080. Because a real browser window loses about 110 points of height to the tabs, the
address bar and the taskbar, we also tested the "real window" of four screens (for example 1366 × 657 on a
1366 × 768 laptop). Also checked: /databases/, the AI Law Provision Matrix and the AI Risk observatory at 1366 × 768
and 1920 × 1080.

## Home page, before and after

"Hero" = heading, one line, two buttons, the film monitor and its two buttons ("Download the app", "Subscribe").
Heights are measured from the top of the window.

| Screen (browser zoom) | Before | After |
|---|---|---|
| 1280 × 720 small laptop | Fits the screen, but in a real window (609 high) the film's two buttons are cut off by about 40 points. Heading 46. | Fits in the real window (film buttons end at 540). Heading 44, line 19. |
| 1366 × 768 common laptop | Fits the screen; in a real window (657) the film buttons just touch the bottom edge and the next section is hidden. | Fits with room to spare (real window: film buttons end at 578, next section starts at 624). |
| 1440 × 900 MacBook Air | Good. | Good; heading 47, slightly larger film. |
| 1536 × 864 laptop at 125 % Windows | Good, but a lot of empty space at the sides; the film's switches stacked and the film's line was cut ("cap…"). | Good; heading 49, film 608 wide, film line readable, switches side by side. |
| 1680 × 1050 | Hero looks small for the screen. | Heading 52, line 20.6. |
| 1920 × 1080 PC at 100 % | Hero looks small (heading 46 on a big screen); the hero and the sections below it start at different left edges. | Heading 56, line 21.6; hero and all sections share one 1320-wide column, centred, lined up. |
| 2560 × 1440 | Content is a narrow 1300 strip; heading 46. | Same centred 1320 column; heading 58, line 22 (they stop growing here, on purpose). |
| 1536 × 864 at 90 % (1707 wide) | Good. | Good. |
| 1536 × 864 at 110 % (1396 wide) | Good. | Good. |
| 1536 × 864 at 125 % (1229 wide) | Menu folds into ☰ (intended). In a real window the film buttons are cut off. | Menu folds into ☰ (intended); hero fits (film buttons end at 568 of 691). |
| 1920 × 1080 at 90 / 110 / 125 % | Good, but small hero and empty sides at 90–110 %. | Good; the hero scales with the window. |

Also at every size, before and after: the menu stays on one line wherever it is shown (1241 wide and up, including
1280); the four-arm cards stay four in a row, 280–300 wide, text 14.5, easy to read; the hero line stays two short
sentences per line (about 39 characters, a comfortable length). Phones and tablets: unchanged layout, no sideways
scroll (390, 768, 1024 checked); on tablets the heading is now a little smaller (38–39 instead of 46), in proportion.

## Other pages (/databases/, AI Law Provision Matrix, AI Risk observatory)

Good at 1366 × 768 and 1920 × 1080: menu on one line, headings and text at comfortable sizes, no sideways scroll, the
content column is centred on wide screens. No change needed.

## Issues found

1. **The hero did not adapt to the screen.** Heading, line, film and spacing had fixed sizes. On short laptop windows the
   film's buttons fell below the fold; on big monitors the hero looked small with wide empty margins.
2. **The film monitor's bottom strip was cramped.** The two switches ("Full film · 2 minutes", "Short version · 60
   seconds") stacked on top of each other and the line describing the film was cut off.
3. **Different left edges on wide screens.** The hero was 1300 wide and the sections below 1244, so their left edges
   did not line up.
4. On a narrow film (short laptop window) "Download the app" broke onto two lines.

## Fixes (CSS only, no wording changed)

- `site/src/styles/home-ds.css`
  - Hero padding follows the window height (28–64 above, 32–72 below).
  - Film column follows the window width **and** height (460–680 wide), so heading, line, buttons and film fit in the
    first screen of a 1366 × 768 or 1536 × 864 laptop, even with browser bars.
  - Heading grows smoothly from 38 to 58 and the line from 18 to 22 with the screen width; gap between text and film
    36–56.
  - One content width for the whole home page: 1320, centred (hero and every section line up).
- `site/src/styles/hero-film.css`
  - The film's line takes the first row of the monitor's bottom strip and the two switches sit side by side under it.
  - When the film column is narrow, the two buttons under the film keep their words on one line (the small arrows are
    dropped).

## Screenshots

In the working folder (`scratchpad/sizing/shots/`): first screen before and after at 1366 × 768, 1536 × 864 and
1920 × 1080 (`before-home-*.png`, `after-home-*.png`); every size, zoom and real-window case, full pages, and the three
other pages in `before/` and `after/`, with measurements in `*-metrics.json`.
