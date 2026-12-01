// The home page as redesigned in the design pass (owner decisions of 1 Dec 2026: the Blueprint on the home page with
// the "follow one record" stepper; Start here by audience; "Everything visible is Live"; design/design-pass/home.html).
//
// Rendered on the server only (no client directive in pages/index.astro): every section, the drawings included, is in
// the HTML and complete without JavaScript. What moves is added by small scripts: components/ds/enhance.js (peel,
// stepper, reveals, tap-to-define), components/ds/blueprint/client.js (the drawing's motion) and the film slot's
// script in pages/index.astro. The one island on the page is "What is new" (components/home/HomeLive.jsx), which
// reads published data from the API in the browser.
//
// Sections: hero (name, one line, two buttons, film slot, compact Blueprint) · In plain words · Start here (six
// doors) · Why aipolicy (four things you can check) · How aipolicy is built (expanded Blueprint, peel, stepper, list)
// · [slot "live": What is new] · Four arms.
// Wording: content/home.json (name, tag, buttons, the four arms), content/home-design.json and content/blueprint.json
// (DRAFT, docs/WORDING-PACK-DESIGN-PASS.md). A link to a page of a feature that is off is left out (lib/features.js).
// The earlier home page's "Priority sectors" block is not part of the approved design; its wording stays in
// content/home.json (the app home and the Incident Map use it).
import home from '../content/home.json';
import H from '../content/home-design.json';
import ARCH from '../content/architecture.json';
import { Brand } from './Brand.jsx';
import { hiddenHref } from '../lib/features.js';
import { Blueprint } from './ds/blueprint/Blueprint.jsx';
import { blueprintData } from './ds/blueprint/data.js';
import { PeelLayers, PeelPanels } from './ds/PeelLayers.jsx';
import { Stepper } from './ds/Stepper.jsx';
import { StatusChip } from './ds/StatusChip.jsx';
import { PlainWords } from './ds/PlainWords.jsx';
import '../styles/ds.css';
import '../styles/home-ds.css';

const P = home.page, B = blueprintData();
const ARM_LIVE = Object.fromEntries(ARCH.arms.map((a) => [a.href, a.status === 'live']));
const open = (l) => l && l.href && !hiddenHref(l.href);
const Arrow = () => <span class="ds-btn__arr" aria-hidden="true">→</span>;

// The film's title card as a drawing: the poster until the film's own poster image is in public/video/.
function PosterDrawing({ play }) {
  return (
    <svg viewBox="0 0 160 90" aria-hidden="true" focusable="false">
      <rect width="160" height="90" fill="#161A22" />
      <path d="M0 70h160M20 70V38h70v32M90 50h34v20M20 54h70M38 38v-10h34v10" fill="none" stroke="#F6F3EC" stroke-opacity=".5" stroke-width="1" />
      <rect x="128" y="24" width="5" height="50" fill="#E8785A" opacity=".8" />
      {play && <><circle cx="80" cy="45" r="17" fill="#B23B2E" /><path d="M75 37l14 8-14 8z" fill="#fff" /></>}
    </svg>
  );
}

/**
 * The film slot. `film`: { available, poster, short } decided at build time from the files in public/video/
 * (pages/index.astro). With the film: a button-like link that opens the player in a dialog; the video is not requested
 * before that (preload="none", sources set on open), it never plays by itself, and it starts with sound only because
 * the reader pressed Watch. Without JavaScript the link opens the film file. Without the film files nothing is
 * rendered (lead decision, 1 Dec 2026): no poster and no promise to watch.
 */
function FilmSlot({ film }) {
  const F = H.film, poster = film.poster ? <img src={F.files.poster} alt="" width="160" height="90" loading="lazy" decoding="async" /> : <PosterDrawing play />;
  if (!film.available) return null;
  return (
    <>
      <a class="hm-film" href={F.files.mp4} data-film-open aria-haspopup="dialog" aria-controls="hm-film">
        <span class="hm-film__poster">{poster}{film.poster && <span class="hm-film__play" aria-hidden="true"></span>}</span>
        <span class="hm-film__t"><b>{F.label}</b><small>{F.meta}</small></span>
      </a>
      <dialog class="hm-filmd" id="hm-film" aria-labelledby="hm-film-h">
        <div class="hm-filmd__in">
          <div class="hm-filmd__top"><h2 id="hm-film-h">{F.title}</h2><button class="hm-filmd__x" type="button" data-film-close aria-label={F.close}>×</button></div>
          <video class="hm-filmd__v" controls playsinline preload="none" poster={film.poster ? F.files.poster : undefined} data-film
            data-full={JSON.stringify({ mp4: F.files.mp4, webm: film.webm ? F.files.webm : null, vtt: film.captions ? F.files.captions : null })}
            data-short={film.short ? JSON.stringify({ mp4: F.files.shortMp4, webm: null, vtt: film.shortCaptions ? F.files.shortCaptions : null }) : undefined}
            data-captions-label={F.captionsLabel}>
            <p>{F.fallback} <a href={F.files.mp4}>{F.open}</a></p>
          </video>
          {film.short && (
            <div class="hm-filmd__cuts" role="group" aria-label={F.title}>
              <button class="ds-tb" type="button" data-film-cut="full" aria-pressed="true">{F.full}</button>
              <button class="ds-tb" type="button" data-film-cut="short" aria-pressed="false">{F.short}</button>
            </div>
          )}
        </div>
      </dialog>
    </>
  );
}

// The four small drawings of "Why aipolicy" (decorative; the heading and text carry the meaning).
const GLYPH = {
  text: <svg viewBox="0 0 64 48" aria-hidden="true" focusable="false"><rect x="6" y="5" width="34" height="38" fill="#FDFBF7" stroke="#161A22" stroke-width="1.4" /><path d="M11 13h24M11 19h24M11 31h18M11 37h12" stroke="#9AA0AC" /><rect x="10" y="22.5" width="26" height="5" fill="#F3C9BF" /><path d="M40 25h12" stroke="#161A22" /><circle cx="40" cy="25" r="2.6" fill="#B23B2E" /><circle cx="56" cy="25" r="4.5" fill="none" stroke="#B23B2E" stroke-width="1.6" /></svg>,
  gate: <svg viewBox="0 0 64 48" aria-hidden="true" focusable="false"><path d="M8 40h48" stroke="#161A22" stroke-width="1.6" /><path d="M34 40V14" stroke="#161A22" stroke-width="2" /><path d="M34 22h18" stroke="#B23B2E" stroke-width="3.4" stroke-linecap="round" /><circle cx="34" cy="13" r="3.4" fill="#3E8A91" /><rect x="12" y="24" width="12" height="15" fill="#fff" stroke="#161A22" stroke-width="1.2" /><path d="M15 29h6M15 33h6" stroke="#3E8A91" stroke-width="1.6" /><circle cx="22" cy="37" r="3.6" fill="#B23B2E" stroke="#fff" /></svg>,
  linked: <svg viewBox="0 0 64 48" aria-hidden="true" focusable="false"><rect x="5" y="9" width="24" height="30" fill="#161A22" /><g fill="#E8785A"><rect x="9" y="13" width="5" height="6" /><rect x="16" y="13" width="5" height="6" /><rect x="9" y="22" width="5" height="6" /><rect x="16" y="22" width="5" height="6" /><rect x="9" y="31" width="5" height="4" /></g><path d="M29 24h8" stroke="#161A22" stroke-dasharray="2 2" /><circle cx="48" cy="24" r="11" fill="#FDFBF7" stroke="#2F5D62" stroke-width="1.5" /><path d="M41 27l4-5 4 3 5-7" fill="none" stroke="#2F5D62" stroke-width="1.6" /></svg>,
  noscore: <svg viewBox="0 0 64 48" aria-hidden="true" focusable="false"><path d="M8 40h48" stroke="#161A22" stroke-width="1.6" /><g fill="#00707B"><path d="M12 40V26a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v14z" /><path d="M24 40V18a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v22z" /><path d="M36 40V30a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v10z" /></g><path d="M48 9l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7z" fill="none" stroke="#4A4F5C" stroke-width="1.3" /><path d="M41 22l15-12" stroke="#B23B2E" stroke-width="1.8" /></svg>,
};

// "Peel a layer": the notes of each level, and the list form of the whole drawing.
const pad2 = (k) => String(k).padStart(2, '0');
const PANELS = [
  { key: '0', kicker: B.whole.key, title: B.whole.title, text: B.whole.text },
  ...B.levels.map((l) => ({ key: String(l.k), kicker: `${B.levelWord} ${pad2(l.k)} · ${l.floor}`, title: l.name, text: l.text, items: l.items })),
];
const Live = ({ on }) => (on ? <> <StatusChip /></> : null);

export default function HomePage({ film = { available: false }, live }) {
  const doors = H.start.doors.filter(open);
  const level = (k) => B.levels.find((l) => l.k === k);
  return (
    <div class="hm" data-no-justify>
      {/* ---------------------------------------------------------------- hero */}
      <section class="hm-hero">
        <div class="ds-wrap hm-hero__g">
          <div class="hm-hero__copy">
            <h1 class="hm-hero__brand"><Brand /></h1>
            <p class="hm-hero__tag"><span class="hm-ai">{home.kineticWords[0]}</span> {P.hero.titleRest}</p>
            <p class="hm-hero__l">{H.hero.line}</p>
            <div class="hm-hero__btns">
              {open(P.hero.primary) && <a class="ds-btn" href={P.hero.primary.href}>{P.hero.primary.label} <Arrow /></a>}
              {open(P.hero.secondary) && <a class="ds-btn ds-btn--ink" href={P.hero.secondary.href}>{P.hero.secondary.label} <Arrow /></a>}
            </div>
            <FilmSlot film={film} />
          </div>
          <figure class="hm-hero__fig" aria-label={H.hero.figure}>
            <Blueprint variant="compact" id="bp-hero" />
            <figcaption class="hm-figfoot">
              <a href="#built">{H.hero.seeBuilt} <span aria-hidden="true">↓</span></a>
              <button class="ds-tb" type="button" data-bp-play data-pause={B.ui.pause} data-play={B.ui.play} hidden>{B.ui.pause}</button>
            </figcaption>
          </figure>
        </div>
      </section>

      {/* ---------------------------------------------------------------- in plain words */}
      <div class="hm-plain"><div class="ds-wrap ds-wrap--r"><PlainWords page="home" /></div></div>

      {/* ---------------------------------------------------------------- start here: six doors */}
      {doors.length > 0 && (
        <section class="ds-band hm-start" id="start" aria-labelledby="start-h">
          <div class="ds-wrap ds-wrap--r">
            <div class="ds-sec-head"><p class="ds-key">{H.start.key}</p><h2 id="start-h">{H.start.title}</h2><p>{H.start.intro}</p></div>
            <ul class="hm-tiles">
              {doors.map((d) => (
                <li>
                  <a href={d.href} class="hm-tile">
                    <span class="hm-tile__door" aria-hidden="true">{d.letter}</span>
                    <span class="hm-tile__who">{d.who}</span>
                    <b>{d.title}</b>
                    <span class="hm-tile__l">{d.text}</span>
                    <span class="hm-tile__go">{H.start.startsAt} {d.go} <span aria-hidden="true">→</span></span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* ---------------------------------------------------------------- why aipolicy */}
      <section class="ds-band ds-band--tint hm-why" aria-labelledby="why-h">
        <div class="ds-wrap ds-wrap--r">
          <div class="ds-sec-head"><p class="ds-key">{H.why.key}</p><h2 id="why-h">{H.why.title}</h2></div>
          <ol class="hm-whys">
            {H.why.items.map((w) => <li data-ds-reveal>{GLYPH[w.glyph]}<div><h3>{w.title}</h3><p>{w.text}</p></div></li>)}
          </ol>
        </div>
      </section>

      {/* ---------------------------------------------------------------- how aipolicy is built: the expanded Blueprint */}
      <section class="ds-band hm-built" id="built" aria-labelledby="built-h">
        {/* the earlier diagram's address, still linked from About (content/architecture.json about.diagramHref) */}
        <span id="architecture"></span>
        <div class="ds-wrap">
          <div class="hm-built__head">
            <div><p class="ds-key">{B.ui.kicker}</p><h2 id="built-h">{B.ui.title}</h2><p>{B.ui.intro}</p></div>
            <Stepper id="built-steps" title={B.ui.follow} label={B.ui.followLabel} steps={B.steps} labels={{ prev: B.ui.prev, next: B.ui.next, range: B.ui.range }} />
          </div>
          <div class="hm-bar">
            <PeelLayers id="built-peel" panels="built-read" label={B.ui.peel} groupLabel={B.ui.peelGroup}
              layers={B.levels.map((l) => ({ key: String(l.k), label: `${pad2(l.k)} ${l.peel}` }))} whole={{ label: B.whole.peel }} />
            <div class="hm-tools"><StatusChip /><button class="ds-tb" type="button" data-bp-play data-pause={B.ui.pause} data-play={B.ui.play} hidden>{B.ui.pause}</button></div>
          </div>
          <Blueprint variant="expanded" id="bp-built" stepper="built-steps" peel="built-peel" />
          <PeelPanels id="built-read" layers={PANELS} class="hm-read" />
          <p class="ds-note">{B.ui.note}</p>
          <details class="ds-alt">
            <summary>{B.ui.list}</summary>
            <h3>{B.ui.listTitle}</h3>
            <ol>
              <li><span class="ds-alt__n">01</span><b>{level(1).name}</b>{level(1).text}<ul>{level(1).items.map((x) => <li>{x.label}</li>)}</ul></li>
              <li><span class="ds-alt__n">02</span><b>{B.ui.listCycle}</b>{level(2).text}<ul>{level(2).items.map((x) => <li>{x.label}<Live on={x.live} /></li>)}</ul></li>
              <li><span class="ds-alt__n">03</span><b>{B.ui.listArchive}</b>{level(3).text}<ul>{level(3).items.map((x) => <li>{x.label}<Live on={x.live} /></li>)}</ul></li>
              <li><span class="ds-alt__n">04</span><b>{level(4).name}</b><ul>{B.arms.map((a) => <li><a href={a.href}>{a.name}</a><Live on={a.live} /> · {a.text}</li>)}</ul></li>
              <li><span class="ds-alt__n">05</span><b>{level(5).name}</b><ul>{B.uses.map((u) => <li><a href={u.href}>{u.label}</a><Live on /></li>)}</ul></li>
              <li><span class="ds-alt__n">+</span><b>{B.ui.outside}</b><ul>{B.ui.outsideItems.map((t) => <li>{t}<Live on /></li>)}</ul></li>
            </ol>
          </details>
        </div>
      </section>

      {/* ---------------------------------------------------------------- what is new (island; nothing without the API) */}
      {live}

      {/* ---------------------------------------------------------------- four arms, one record */}
      <section class="ds-band hm-arms-band" id="arms" aria-labelledby="arms-h">
        <div class="ds-wrap ds-wrap--r">
          <div class="ds-sec-head"><p class="ds-key">{H.arms.key}</p><h2 id="arms-h">{H.arms.title}</h2><p>{H.arms.intro}</p></div>
          <ul class="hm-arms">
            {P.hero.arms.filter(open).map((a) => {
              const x = H.arms.items[a.href] ?? { links: [] };
              return (
                <li style={`--a:${a.color}`}>
                  <span class="hm-arms__n ds-mono" aria-hidden="true">{a.num}</span>
                  <h3><a href={a.href}>{a.name}</a></h3>
                  <StatusChip live={ARM_LIVE[a.href]} />
                  <p>{a.text}</p>
                  <ul>{x.links.filter(open).map((l) => <li><a href={l.href}>{l.label}</a></li>)}</ul>
                  {x.more && <a class="hm-more" href={a.href}>{x.more} <span aria-hidden="true">→</span></a>}
                </li>
              );
            })}
          </ul>
        </div>
      </section>
    </div>
  );
}
