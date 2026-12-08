// The changing word of the home heading (owner, 7 Dec 2026): "Fair AI, for all." and, about five seconds later,
// "Safe AI, for all.", in turn. Only the word changes; the rest of the line stays still. Pure CSS (styles/kinetic.css),
// no script: browsers pause it in hidden tabs. Screen readers and search engines read one stable line ("Fair and safe AI,
// for all."), and people who turn animations off see that line as it is. Words and the still line: content/home.json.
import home from '../../content/home.json';

export const kineticStill = () => home.kineticStill;

export default function KineticWord({ class: cls = '' }) {
  const [a, b] = home.kineticWords;
  // One word (owner, 8 Dec 2026: "Safe AI, for all."): a still word, no animation.
  if (!b) return <span class={`kw kw--still ${cls}`.trim()} aria-hidden="true">{a}</span>;
  const [wa, wb] = home.kineticWidthsEm;
  return (
    <span class={`kw ${cls}`.trim()} aria-hidden="true">
      <span class="kw__turn" style={`--kw-a:${wa}em;--kw-b:${wb}em`}><span class="kw__w kw__w--a">{a}</span><span class="kw__w kw__w--b">{b}</span></span>
      <span class="kw__still">{home.kineticStill}</span>
    </span>
  );
}
