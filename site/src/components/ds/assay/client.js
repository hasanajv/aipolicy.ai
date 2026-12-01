// The Assay's behaviour (components/ds/assay/Assay.jsx). The drawing is complete without this file. It follows the
// stepper named by data-stepper: the ring moves to the step's numbered point (a transform, eased; at once with reduced
// motion), that point is filled, and the artefact panel and the step cards of the same step are shown as current.
//   [data-as-artifacts="#stepper"] > [data-i]      one panel per step: only the current one is shown
//   [data-as-cards="#stepper"] button[data-i]      the step cards: a card moves the stepper
const qa = (s, r) => [...(r || document).querySelectorAll(s)];
function show(stepperSel, i) {
  qa(`[data-ds-assay][data-stepper="${stepperSel}"]`).forEach((fig) => {
    fig.dataset.step = String(i);
    qa('svg', fig).forEach((svg) => {
      const wp = svg.querySelector(`.as-wp[data-i="${i}"]`), ring = svg.querySelector('.as-ring');
      qa('.as-wp', svg).forEach((g) => g.classList.toggle('is-on', g === wp));
      if (wp && ring) ring.style.transform = `translate(${wp.dataset.x}px,${wp.dataset.y}px)`;
    });
  });
  qa(`[data-as-artifacts="${stepperSel}"] > [data-i]`).forEach((p) => { p.hidden = p.dataset.i !== String(i); });
  qa(`[data-as-cards="${stepperSel}"] button[data-i]`).forEach((b) => (b.dataset.i === String(i) ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')));
}
function start() {
  document.addEventListener('ds:step', (e) => { const el = e.target; if (el?.id) show(`#${el.id}`, e.detail.index + 1); });
  document.addEventListener('click', (e) => {
    const b = e.target instanceof Element ? e.target.closest('[data-as-cards] button[data-i]') : null; if (!b) return;
    const st = document.querySelector(b.closest('[data-as-cards]').dataset.asCards); if (!st) return;
    const input = st.querySelector('input[type="range"]');
    if (input) { input.value = b.dataset.i; input.dispatchEvent(new Event('input', { bubbles: true })); }
    const fig = document.querySelector(`[data-ds-assay][data-stepper="#${st.id}"]`);
    (fig?.closest('section') ?? st).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  });
  qa('[data-ds-assay][data-stepper]').forEach((fig) => show(fig.dataset.stepper, Number(fig.dataset.step || 1)));
}
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start(); }
