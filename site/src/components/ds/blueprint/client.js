// The Blueprint in the browser (BlueprintRuntime.astro). The drawing is already in the page (draw.js, at build time);
// this file only
//   - moves the documents through the building (transform and opacity, nothing else per frame), on one shared clock
//     that stops when no drawing is on screen, when the tab is hidden and when the reader pauses it; with
//     prefers-reduced-motion it does not start by itself (the drawing stays at its resting frame) but Play still works;
//   - lets the expanded drawing rise from the foundations as it scrolls into view (only when it starts below the fold);
//   - follows a <Stepper> ("follow one record": the followed document gets a red ring, the others dim) and a
//     <PeelLayers> group (one level stays, the others fade);
//   - writes the counts on the four arms from the public API (never a typed-in figure; nothing without the API).
import { layout, frame, rise, drop, PERIOD, REST, STEP_AT, stepAt } from './layout.js';
import { API_BASE, apiEnabled } from '../../../lib/api.js';
import { on } from '../../../lib/features.js';
import DBJ from '../../../content/arms/databases.json';
const DBC = DBJ.cards;

const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const RM = matchMedia('(prefers-reduced-motion: reduce)');
const NS = 'http://www.w3.org/2000/svg';

const clock = { T: REST, playing: false, raf: 0, last: 0 };
const all = [];

function view(div) {
  const svg = $('svg', div), L = layout(svg.dataset.bp);
  const tk = $$('.tk', svg).map((g) => ({ g, t1: $('.t1', g), t2: $('.t2', g), t3: $('.t3', g), seal: $('.seal', g), sh: $('.sh', g), cu: $('.cu', g) }));
  return { div, svg, L, tk, ad: $$('.ad', svg), kp: $$('.kp', svg), lok: $('.lok', svg), lno: $('.lno', svg), fol: $('.fol', svg), lvs: $$('.lv', svg) };
}
const o = (n, v) => { if (n) n.style.opacity = v.toFixed(3); };
const tr = (n, p) => { n.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`; };
const settle = (inst) => inst.views.forEach((v) => v.lvs.forEach((g) => { g.style.opacity = ''; g.style.transform = ''; }));

function paint(inst) {
  for (const v of inst.views) {
    if (v.div.offsetParent === null) continue;          // the drawings of other widths are display:none
    const F = frame(v.L, clock.T, inst.follow);
    v.tk.forEach((t, i) => { const f = F.tk[i]; tr(t.g, f); o(t.g, f.o); o(t.t1, f.t1); o(t.t2, f.t2); o(t.t3, f.t3); o(t.seal, f.seal); o(t.sh, f.sh); o(t.cu, f.cu); });
    v.ad.forEach((c, j) => { tr(c, F.ad[j]); o(c, F.ad[j].o); });
    v.kp.forEach((c) => o(c, F.kp));
    o(v.lok, F.ok); o(v.lno, F.no);
    if (v.fol) { tr(v.fol, F.fol); o(v.fol, F.fol.o); }
  }
  if (inst.stepper && !inst.follow && clock.playing) inst.stepper.dsStep?.(stepAt(clock.T), { silent: true });
}
const paintAll = () => all.forEach((i) => { if (i.visible) paint(i); });

function tick(now) {
  clock.raf = 0;
  if (!clock.playing) return;
  clock.T = (clock.T + (now - clock.last) / 1000 / PERIOD) % 1; clock.last = now;
  paintAll();
  schedule();
}
function schedule() {
  if (clock.raf || !clock.playing || document.hidden || !all.some((i) => i.visible)) return;
  clock.last = performance.now();
  clock.raf = requestAnimationFrame(tick);
}
function syncButtons() {
  $$('[data-bp-play]').forEach((b) => { b.hidden = false; b.textContent = clock.playing ? b.dataset.pause : b.dataset.play; });
}
function play() { clock.playing = true; all.forEach((i) => { i.follow = false; }); syncButtons(); schedule(); }
function pause() { clock.playing = false; syncButtons(); }

// the expanded drawing assembles from the foundations up as it scrolls into view
function reveal(inst) {
  if (RM.matches || inst.variant !== 'expanded') return;
  if (inst.root.getBoundingClientRect().top < innerHeight * 0.9) return;     // already on screen: leave it complete
  const set = (p) => inst.views.forEach((v) => v.lvs.forEach((g) => { const k = Number(g.dataset.k), q = rise(k, p); g.style.opacity = q.toFixed(3); g.style.transform = `translateY(${((1 - q) * -drop(v.L)).toFixed(1)}px)`; }));
  let p = 0;
  const onS = () => {
    if (inst.follow) { done(); return; }
    // it only ever rises: scrolling back up never takes the building apart again
    const r = inst.root.getBoundingClientRect(), vh = innerHeight;
    p = Math.max(p, Math.min(1, (vh - r.top - vh * 0.12) / (Math.min(r.height, vh) * 0.55)));
    set(p);
    if (p >= 1) done();
  };
  const done = () => { window.removeEventListener('scroll', onS); window.removeEventListener('resize', onS); settle(inst); };
  window.addEventListener('scroll', onS, { passive: true }); window.addEventListener('resize', onS); onS();
}

function init(root) {
  const inst = { root, variant: root.dataset.dsBlueprint, views: $$('.ds-bp__v', root).map(view), visible: false, follow: false, stepper: root.dataset.stepper ? $(root.dataset.stepper) : null, peel: root.dataset.peel ? $(root.dataset.peel) : null };
  all.push(inst);
  root.classList.add('is-live');
  if ('IntersectionObserver' in window) new IntersectionObserver((es) => { inst.visible = es[0].isIntersecting; if (inst.visible) { paint(inst); schedule(); } }, { rootMargin: '80px' }).observe(root);
  else inst.visible = true;
  if (inst.peel) {
    inst.peel.addEventListener('ds:peel', (e) => inst.views.forEach((v) => { if (e.detail.key === '0') v.svg.removeAttribute('data-sel'); else v.svg.setAttribute('data-sel', e.detail.key); }));
    // the level notes in the margin of the wide drawing are a second way to peel (pointer only; the buttons are the keyboard way)
    root.addEventListener('click', (e) => { const g = e.target.closest?.('.mg'); if (g) $(`button[data-k="${g.dataset.lv}"]`, inst.peel)?.click(); });
  }
  if (inst.stepper) {
    inst.stepper.addEventListener('ds:step', (e) => {
      if (!e.detail.user) return;
      // follow one record: the clock stops at the step, the followed document is ringed, the whole building is shown
      pause(); inst.follow = true; clock.T = STEP_AT[e.detail.index] ?? REST;
      if (inst.peel && (inst.peel.dataset.dsKey || '0') !== '0') $('button[data-k="0"]', inst.peel)?.click();
      settle(inst);
      paint(inst);
    });
  }
  reveal(inst);
}

// ---- counts on the four arms, from the public API
const getJson = (path) => fetch(`${API_BASE}${path}`, { credentials: 'omit', referrerPolicy: 'no-referrer' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
async function counts() {
  if (!apiEnabled) return;
  const [ds, obs, an, matrix, digest] = await Promise.all(['/v1/datasets', '/v1/observatories', '/v1/analysis/meta', '/v1/law-provisions/meta', '/v1/news/digest'].map(getJson));
  const n = {};
  // Phase 7 (8 Dec 2026): the databases are counted as grouped on the Databases page (content/arms/databases.json
  // `cards.groups`, 8 in 4 groups since Phase 1): one per named database the API lists (a merged one counts once, when
  // any of its parts is listed); a database of a feature that is off is not counted (Bias Registry, Phase 2 additions).
  const listed = new Set((ds?.items ?? []).map((d) => d.id));
  if (matrix?.laws?.length) listed.add('law-provisions');
  const OFF = { 'bias-registry': 'biasReporting', 'where-to-turn': 'whereToTurn', 'public-procurement': 'publicProcurement' };
  const dbs = DBC.groups.flatMap((g) => g.items).filter((id) => !OFF[id] || on(OFF[id]))
    .filter((id) => listed.has(id) || (DBC.items[id]?.parts ?? []).some((p) => p.dataset && listed.has(p.dataset)));
  if (listed.size && dbs.length) n.databases = dbs.length;
  if (obs?.items?.length) n.observatories = obs.items.length;
  if (an?.features) n.research = ['compare', 'timeline', 'trends', 'signals'].filter((k) => an.features[k]?.on).length || undefined;
  $$('[data-bp-count]').forEach((t) => {
    const id = t.dataset.bpCount;
    if (id === 'publications') { if (digest?.day && digest.items?.length) t.textContent = t.closest('[data-news-daily]')?.dataset.newsDaily ?? ''; return; }
    if (!n[id]) return;
    const num = document.createElementNS(NS, 'tspan'); num.setAttribute('class', 'm'); num.setAttribute('font-weight', '700'); num.textContent = String(n[id]);
    t.replaceChildren(num, document.createTextNode(` ${t.dataset.bpUnit}`));
  });
}

function start() {
  const roots = $$('[data-ds-blueprint]');
  if (!roots.length) return;
  roots.forEach(init);
  document.addEventListener('click', (e) => { if (e.target.closest?.('[data-bp-play]')) (clock.playing ? pause : play)(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(); });
  if (!RM.matches && !/[?&]still\b/.test(location.search)) play(); else syncButtons();
  counts();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
