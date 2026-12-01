// The marks of the AI Law Provision Matrix (design pass, 1 Dec 2026): the SHAPE carries the answer, the colour repeats
// it (amber and grey are close for some readers, so colour is never the only carrier). Used by the matrix, the
// comparison sheet, the cell detail, the definitions view and the worked examples of the methodology page.
import T from '../../content/law-provisions.json';

export const VALUE_KEYS = ['present', 'partial', 'absent', 'not_applicable', 'unclear'];
export const VALUE_COLOR = { present: '#00707B', partial: '#B47A12', absent: '#8C8577', not_applicable: '#8C8577', unclear: '#4A4F5C' };
/** The word for a value ("Present", "Partly", "Not found" …); no value → "No published answer". */
export const valueLabel = (v) => (v ? T.legend[v] ?? v : T.design.legend.none);

/** One mark as inline SVG. `v`: a value key, or nothing for "no published answer". Always beside or behind a word. */
export function Mark({ v, size = 15 }) {
  const p = { width: size, height: size, viewBox: '0 0 16 16', 'aria-hidden': 'true', focusable: 'false', class: `mxm mxm--${v ?? 'none'}` };
  if (v === 'present') return <svg {...p}><circle cx="8" cy="8" r="6.5" fill="#00707B" /></svg>;
  if (v === 'partial') return <svg {...p}><circle cx="8" cy="8" r="5.8" fill="#FDFBF7" stroke="#B47A12" stroke-width="1.5" /><path d="M8 2.2a5.8 5.8 0 0 0 0 11.6z" fill="#B47A12" /></svg>;
  if (v === 'absent') return <svg {...p}><circle cx="8" cy="8" r="3.6" fill="none" stroke="#8C8577" stroke-width="1.4" /></svg>;
  if (v === 'not_applicable') return <svg {...p}><path d="M4 8h8" stroke="#8C8577" stroke-width="1.6" /></svg>;
  if (v === 'unclear') return <svg {...p}><text x="8" y="13" text-anchor="middle" font-size="14" font-weight="700" fill="#4A4F5C" font-family="Sora, sans-serif">?</text></svg>;
  return <svg {...p}><path d="M5.5 5.5l5 5M10.5 5.5l-5 5" stroke="#BDB6A6" stroke-width="1.2" /></svg>;
}

/** A mark with its word (legend, cell detail, comparison sheet). */
export function Value({ v, size = 15 }) {
  return <span class={`mx-v mx-v--${v ?? 'none'}`}><Mark v={v} size={size} />{valueLabel(v)}</span>;
}
