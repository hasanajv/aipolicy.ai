// One status chip, the same everywhere: live / build / planned (owner decision 1, 1 Dec 2026). Wording in
// content/architecture.json `status`; styles in styles/status.css. A word plus a shape, never colour alone.
import A from '../../content/architecture.json';
import '../../styles/status.css';

export function Status({ s }) {
  if (!s) return null;
  return <span class={`arch-st arch-st--${s}`}><i aria-hidden="true"></i>{A.status[s]}</span>;
}

/** The status of one database on /databases/ and in the diagram (owner decision 2: Live; the Bias Registry In build). */
export const databaseStatus = (id) => A.databaseStatus[id] ?? A.databaseStatus.default;

export default Status;
