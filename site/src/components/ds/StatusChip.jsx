// The one public status: Live (owner decision 1 Dec 2026, "Everything visible is Live"; CLAUDE.md rule 1).
// There is no other state to pass: what is not live is not shown, so it has no chip. A word and a shape, never colour alone.
//   <StatusChip />            <StatusChip onDark />            <StatusChip live={record.status === 'live'} />
import A from '../../content/architecture.json';
import '../../styles/ds.css';

export function StatusChip({ live = true, onDark = false, class: cls = '' }) {
  if (!live) return null;
  return <span class={`ds-live${onDark ? ' ds-live--on-dark' : ''}${cls ? ` ${cls}` : ''}`}>{A.status.live}</span>;
}
export default StatusChip;
