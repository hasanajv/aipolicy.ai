// The title block of a drawing sheet: what the sheet is, and its facts in a two-column grid.
//   <TitleBlock title={<Brand />} tag="Record" cells={[{ k: 'Collected', v: 'monthly' }, { k: 'Last checked', v: '24 Nov 2026' }]} />
// A cell is { k, v } (label and value) or a plain string. Use an even number of cells.
import '../../styles/ds.css';

export function TitleBlock({ title, tag, cells = [], class: cls = '' }) {
  return (
    // The heading row sits outside the <dl> (accessibility layout decision, 8 Dec 2026: a <dl> may hold only dt/dd groups);
    // the <dl> spans both columns as its own two-column grid, so the block looks as before.
    <div class={`ds-titleblock${cls ? ` ${cls}` : ''}`}>
      <div class="ds-titleblock__head"><span>{title}</span>{tag && <small>{tag}</small>}</div>
      <dl class="ds-titleblock__dl">
        {cells.map((c) => (typeof c === 'string' ? <div><dd>{c}</dd></div> : <div><dt>{c.k}</dt><dd>{c.v}</dd></div>))}
      </dl>
    </div>
  );
}
export default TitleBlock;
