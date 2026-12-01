// The design system's behaviour (components/ds/; styles/ds.css). The components are plain HTML that is complete
// without this file; this only enhances it. One copy per page (components/ds/DsRuntime.astro). Everything that reacts to
// a click or a key is delegated from the document, so it also works on HTML that a Preact island renders later;
// what must be measured (reveals, leader lines) is set up by enhance(root), which an island may call again:
//   import { enhance } from '../ds/enhance.js'   or   window.dsEnhance?.(element)
//
// Events (bubbling CustomEvents, for drawings and islands to listen to):
//   ds:peel  on the [data-ds-peel] group     detail { key }            key '0' = the whole
//   ds:step  on the [data-ds-stepper] element detail { index, user }   index from 0
//   ds:tab   on the [data-ds-figure] element  detail { key }
// Methods: stepperElement.dsStep(index, { silent })   moves a stepper from code (silent: no event, no announcement).
const q = (s, r) => (r || document).querySelector(s), qa = (s, r) => [...(r || document).querySelectorAll(s)];
const rm = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: true };

// ---- reveal on scroll: only what is below the fold starts hidden; complete with reduced motion
let io;
function reveals(root) {
  const els = qa('[data-ds-reveal]:not([data-ds-seen])', root);
  if (!els.length) return;
  els.forEach((e) => e.setAttribute('data-ds-seen', ''));
  if (rm.matches || !('IntersectionObserver' in window)) return;
  io = io || new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.remove('is-pending'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  const vh = innerHeight;
  els.forEach((e) => { if (e.getBoundingClientRect().top > vh * 0.92) { e.classList.add('is-pending'); io.observe(e); } });
}

// ---- leader lines: connect [data-lead="id"] (the note) to [data-anchor="id"] (the point) inside [data-ds-leaders].
// Off when the container's CSS sets --ds-leaders: off (narrow screens: the numbered markers carry the link instead).
function leaders(root) {
  qa('[data-ds-leaders]:not([data-ds-drawn])', root).forEach((box) => {
    box.setAttribute('data-ds-drawn', '');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'ds-leaders__svg'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
    box.appendChild(svg);
    const draw = () => {
      if (getComputedStyle(box).getPropertyValue('--ds-leaders').trim() === 'off') { svg.innerHTML = ''; return; }
      const b = box.getBoundingClientRect(); let s = '', nl = 0, nr = 0;
      qa('[data-lead]', box).forEach((n) => {
        const a = q(`[data-anchor="${CSS.escape(n.dataset.lead)}"]`, box); if (!a) return;
        const r = n.getBoundingClientRect(), t = a.getBoundingClientRect(); if (!r.width || !t.width) return;
        const left = r.left < t.left, x1 = (left ? r.right : r.left) - b.left, y1 = r.top - b.top + 11;
        const x2 = (left ? t.left : t.right) - b.left + (left ? -2 : 2), y2 = t.top - b.top + Math.min(t.height / 2, 16);
        const k = left ? nl++ : nr++, gx = left ? x1 + 16 + k * 11 : x1 - 16 - k * 11;
        s += `<g data-for="${n.dataset.lead}"><path d="M${x1.toFixed(1)} ${y1.toFixed(1)}H${gx.toFixed(1)}V${y2.toFixed(1)}H${x2.toFixed(1)}"/><circle cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" r="3.5"/></g>`;
      });
      svg.innerHTML = s;
    };
    draw();
    if ('ResizeObserver' in window) new ResizeObserver(draw).observe(box);
    addEventListener('resize', draw);
    if (document.fonts?.ready) document.fonts.ready.then(draw);
    box.dsRedraw = draw;
  });
}
// a note that is hovered or focused lights its line and its point
function hot(e, on) {
  const n = e.target.closest?.('[data-lead]'); if (!n) return;
  const box = n.closest('[data-ds-leaders]'); if (!box) return;
  const id = CSS.escape(n.dataset.lead);
  q(`.ds-leaders__svg g[data-for="${id}"]`, box)?.classList.toggle('is-hot', on);
  q(`[data-anchor="${id}"]`, box)?.classList.toggle('is-hot', on);
  n.classList.toggle('is-hot', on);
}

// ---- layers: show one .ds-layer[data-k] of a container, with a short enter transition
function showLayer(box, key) {
  qa('.ds-layer[data-k]', box).forEach((l) => {
    if (l.closest('[data-ds-layers]') !== box) return;
    const on = l.dataset.k === String(key);
    if (on && l.hidden) { l.hidden = false; if (!rm.matches) { l.classList.add('is-entering'); requestAnimationFrame(() => requestAnimationFrame(() => l.classList.remove('is-entering'))); } }
    else if (!on) l.hidden = true;
  });
}

// ---- peel: a group of aria-pressed buttons; pressing the pressed one returns to the whole ('0')
function peel(group, key, from) {
  const cur = group.dataset.dsKey || '0';
  const next = from === 'button' && String(key) === cur ? '0' : String(key);
  group.dataset.dsKey = next;
  qa('button[data-k]', group).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === next && next !== '0')));
  const panels = group.dataset.dsPanels && q(group.dataset.dsPanels);
  if (panels) showLayer(panels, next);
  group.dispatchEvent(new CustomEvent('ds:peel', { bubbles: true, detail: { key: next } }));
}

// ---- stepper: one step shown at a time; a range input and previous / next
function step(el, i, { silent = false, user = false } = {}) {
  const items = qa(':scope > [data-ds-steps] > li', el), n = items.length; if (!n) return;
  i = Math.max(0, Math.min(n - 1, i));
  if (Number(el.dataset.dsIndex) === i && !user) return;
  el.dataset.dsIndex = String(i);
  items.forEach((li, k) => { li.hidden = k !== i; });
  const range = q('input[type="range"]', el), count = q('[data-ds-count]', el);
  if (range && document.activeElement !== range) range.value = String(i + 1);
  if (range) range.setAttribute('aria-valuetext', `${i + 1} / ${n}: ${q('[data-ds-step-title]', items[i])?.textContent ?? ''}`);
  if (count) count.textContent = `${String(i + 1).padStart(2, '0')} / ${String(n).padStart(2, '0')}`;
  // announced only once the reader steps (never while an animation drives the caption)
  q('[data-ds-steps]', el).setAttribute('aria-live', user ? 'polite' : 'off');
  if (!silent) el.dispatchEvent(new CustomEvent('ds:step', { bubbles: true, detail: { index: i, user } }));
}
function steppers(root) {
  qa('[data-ds-stepper]:not([data-ds-ready])', root).forEach((el) => {
    el.setAttribute('data-ds-ready', '');
    el.dsStep = (i, o) => step(el, i, o);
    step(el, Number(el.dataset.dsStart ?? 0), { silent: true });
  });
}

// ---- chart tooltip (hover and keyboard focus); the text is plain
let tip;
function showTip(t, x, y) {
  if (!tip) { tip = document.createElement('div'); tip.className = 'ds-tip'; tip.setAttribute('role', 'status'); document.body.appendChild(tip); }
  tip.textContent = t.dataset.tip; tip.classList.add('is-on');
  const r = tip.getBoundingClientRect();
  tip.style.left = `${Math.max(8, Math.min(innerWidth - r.width - 8, x + 12))}px`; tip.style.top = `${Math.max(8, y - r.height - 12)}px`;
}

// ---- glossary: a marked word opens its short meaning (the link itself leads to the glossary without JavaScript)
let pop, popFor;
function closePop(focus) {
  if (!pop) return;
  pop.remove(); pop = null;
  if (popFor) { popFor.setAttribute('aria-expanded', 'false'); if (focus) popFor.focus(); }
  popFor = null;
}
function openPop(a) {
  closePop();
  popFor = a; a.setAttribute('aria-expanded', 'true');
  pop = document.createElement('div'); pop.className = 'ds-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', a.dataset.term || a.textContent);
  const t = document.createElement('p'); t.className = 'ds-pop__t'; t.textContent = a.dataset.term || a.textContent;
  const d = document.createElement('p'); d.textContent = a.dataset.def;
  const more = document.createElement('a'); more.href = a.getAttribute('href'); more.textContent = `${a.dataset.more || 'Open in the glossary'} →`;
  const x = document.createElement('button'); x.type = 'button'; x.className = 'ds-pop__x'; x.setAttribute('aria-label', a.dataset.close || 'Close'); x.textContent = '×';
  x.addEventListener('click', () => closePop(true));
  pop.append(x, t, d, more);
  document.body.appendChild(pop);
  const r = a.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
  const left = Math.max(12, Math.min(scrollX + innerWidth - w - 12, scrollX + r.left));
  const below = r.bottom + h + 12 < innerHeight || r.top < h + 12;
  pop.style.left = `${left}px`; pop.style.top = `${below ? scrollY + r.bottom + 8 : scrollY + r.top - h - 8}px`;
  x.focus({ preventScroll: true });
}

export function enhance(root) { reveals(root); leaders(root); steppers(root); }

let started = false;
export function start() {
  if (started || typeof document === 'undefined') return;
  started = true;
  document.documentElement.classList.add('ds-js');
  document.addEventListener('click', (e) => {
    const t = e.target instanceof Element ? e.target : null; if (!t) return;
    const term = t.closest('a.ds-term[data-def]');
    if (term && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) { e.preventDefault(); if (popFor === term) closePop(true); else openPop(term); return; }
    if (pop && !t.closest('.ds-pop')) closePop();
    const mb = t.closest('[data-ds-plain] [data-ds-more]');
    if (mb) { const open = mb.closest('[data-ds-plain]').classList.toggle('is-open'); mb.setAttribute('aria-expanded', String(open)); mb.textContent = open ? mb.dataset.less : mb.dataset.more; return; }
    const pb = t.closest('[data-ds-peel] button[data-k]');
    if (pb) { peel(pb.closest('[data-ds-peel]'), pb.dataset.k, 'button'); return; }
    const tb = t.closest('[data-ds-tabs] button[data-k]');
    if (tb) { tab(tb); return; }
    const sb = t.closest('[data-ds-stepper] button[data-ds-go]');
    if (sb) { const el = sb.closest('[data-ds-stepper]'); step(el, Number(el.dataset.dsIndex || 0) + Number(sb.dataset.dsGo), { user: true }); }
  });
  document.addEventListener('input', (e) => {
    const r = e.target instanceof Element && e.target.matches('[data-ds-stepper] input[type="range"]') ? e.target : null;
    if (r) step(r.closest('[data-ds-stepper]'), Number(r.value) - 1, { user: true });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (pop) { closePop(true); return; }
      qa('[data-ds-peel]').forEach((g) => { if ((g.dataset.dsKey || '0') !== '0') peel(g, '0'); });
      return;
    }
    const tb = e.target instanceof Element ? e.target.closest('[data-ds-tabs] button[data-k]') : null;
    if (tb && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      const all = qa('button[data-k]', tb.closest('[data-ds-tabs]')), n = all[(all.indexOf(tb) + (e.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length];
      n.focus(); tab(n); e.preventDefault();
    }
  });
  document.addEventListener('pointerover', (e) => hot(e, true));
  document.addEventListener('pointerout', (e) => hot(e, false));
  document.addEventListener('focusin', (e) => {
    hot(e, true);
    const t = e.target.closest?.('[data-tip]'); if (t) { const r = t.getBoundingClientRect(); showTip(t, r.left + r.width / 2, r.top); }
  });
  document.addEventListener('focusout', (e) => { hot(e, false); tip?.classList.remove('is-on'); });
  document.addEventListener('pointermove', (e) => { const t = e.target.closest?.('[data-tip]'); if (t) showTip(t, e.clientX, e.clientY); else tip?.classList.remove('is-on'); });
  enhance(document);
  window.dsEnhance = enhance;
}
function tab(b) {
  const tl = b.closest('[data-ds-tabs]'), fig = tl.closest('[data-ds-layers]') || tl.parentElement;
  qa('button[data-k]', tl).forEach((x) => { const on = x === b; x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1; });
  showLayer(fig, b.dataset.k);
  fig.dispatchEvent(new CustomEvent('ds:tab', { bubbles: true, detail: { key: b.dataset.k } }));
}

start();
