// A dimension line: a measured span with its label ("ONE MONTHLY CYCLE", "24 OF 31 DIFFER").
//   <DimensionLine>One monthly cycle</DimensionLine>
// `bg` is the colour behind the label when the line does not sit on paper (e.g. "var(--sheet)").
import '../../styles/ds.css';

export function DimensionLine({ children, bg, class: cls = '' }) {
  return <div class={`ds-dim${cls ? ` ${cls}` : ''}`} style={bg ? `--ds-dim-bg:${bg}` : undefined}><span>{children}</span></div>;
}
export default DimensionLine;
