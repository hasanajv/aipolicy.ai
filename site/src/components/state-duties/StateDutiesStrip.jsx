// "Duties on the state under this law": a strip on the AI Law Provision Matrix's law view and on a Law & Standards record
// page (design §3.7). A link to the per-law page, never a copy of its rows. Shown only while the feature operates
// (features.json stateDuties) and only for a law that has published duties; nothing while loading or for any other law.
// Counts are units (method §7); the groups are those of the deadlines page. Wording DRAFT: content/state-duties.json.
import { useEffect, useState } from 'preact/hooks';
import '../../styles/state-duties.css';
import { on } from '../../lib/features.js';
import { apiEnabled, getJson } from '../dbviz/lib.js';
import T from '../../content/state-duties.json';
import { fill } from './StatusLine.jsx';

export default function StateDutiesStrip({ law = null, fromRecord = false }) {
  const [s, setS] = useState(null);
  useEffect(() => {
    if (!on('stateDuties') || !apiEnabled) return;
    const rec = fromRecord ? new URLSearchParams(location.search).get('id') : null;
    getJson('/v1/state-duties/meta').then(async (m) => {
      const l = (m.laws ?? []).find((x) => (law && x.id === law) || (rec && x.record_id === rec));
      if (!l) return setS(null);
      const d = await getJson(`/v1/state-duties/deadlines?law=${encodeURIComponent(l.id)}`);
      const units = (await getJson(`/v1/state-duties/laws/${encodeURIComponent(l.id)}`)).duties.flatMap((x) => x.units);
      setS({ l, g: d.groups, notChecked: units.filter((u) => u.status === 'not_assessed').length });
    }).catch(() => setS(null));
  }, [law]);
  if (!s) return null;
  const S = T.strip;
  return (
    <aside class="sd-strip" aria-labelledby={`sd-strip-${s.l.id}`}>
      <h2 id={`sd-strip-${s.l.id}`}>{S.title}</h2>
      <p>{fill(S.text, { n: s.l.duties })} {fill(S.groups, { done: s.g.done, passed: s.g.deadline_passed, soon: s.g.due_soon, notChecked: s.notChecked })}</p>
      <p><a href={s.l.page}>{S.link} <span aria-hidden="true">→</span></a></p>
    </aside>
  );
}
