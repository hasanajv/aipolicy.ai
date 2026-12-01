// A stamp: a short dated mark on a sheet ("PUBLISHED · 24 NOV 2026"). `tone="teal"` for a check that passed.
//   <Stamp title="Published" lines={['24 Nov 2026']} />
// A stamp states a fact about the record; it is never decoration and never a status other than what is true.
import '../../styles/ds.css';

export function Stamp({ title, lines = [], tone = 'red', children, class: cls = '' }) {
  return (
    <span class={`ds-stamp${tone === 'teal' ? ' ds-stamp--teal' : ''}${cls ? ` ${cls}` : ''}`}>
      {title && <b>{title}</b>}
      {lines.map((l) => <span>{l}</span>)}
      {children}
    </span>
  );
}
export default Stamp;
