// One status chip, the same everywhere: Live only (owner decisions of 1 Dec 2026; was live / build / planned). Wording in
// content/architecture.json `status`; styles in styles/status.css. A word plus a shape, never colour alone.
import A from '../../content/architecture.json';
import '../../styles/status.css';

export function Status({ s }) {
  // Everything visible is Live (owner, 1 Dec 2026): only the Live chip is ever shown. What is not live is not shown at
  // all (content/features.json); an item that keeps a non-live status in the content shows no chip.
  if (s !== 'live') return null;
  return <span class={`arch-st arch-st--${s}`}><i aria-hidden="true"></i>{A.status[s]}</span>;
}

/** The status of one database on /databases/ and in the diagram (owner decision 2: Live; the Bias Registry In build). */
export const databaseStatus = (id) => A.databaseStatus[id] ?? A.databaseStatus.default;

export default Status;
