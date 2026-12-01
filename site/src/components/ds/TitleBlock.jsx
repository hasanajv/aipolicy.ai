// The title block of a drawing sheet: what the sheet is, and its facts in a two-column grid.
//   <TitleBlock title={<Brand />} tag="Record" cells={[{ k: 'Collected', v: 'monthly' }, { k: 'Last checked', v: '24 Nov 2026' }]} />
// A cell is { k, v } (label and value) or a plain string. Use an even number of cells.
import '../../styles/ds.css';

export function TitleBlock({ title, tag, cells = [], class: cls = '' }) {
  return (
    <dl class={`ds-titleblock${cls ? ` ${cls}` : ''}`}>
      <div class="ds-titleblock__head"><span>{title}</span>{tag && <small>{tag}</small>}</div>
      {cells.map((c) => (typeof c === 'string' ? <div>{c}</div> : <div><dt>{c.k}</dt><dd>{c.v}</dd></div>))}
    </dl>
  );
}
export default TitleBlock;
