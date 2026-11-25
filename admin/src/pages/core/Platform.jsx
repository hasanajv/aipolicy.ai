// Platform map (owner, 25 Nov 2026: "make sure that the admin panel is addressing in backscene all what the platform
// offers"; docs/ADMIN-CONTROL-CENTRE.md §13.9): every public feature, where it is on the website or in the API, the admin
// page that manages or monitors it (only the links your role may open), and a live figure. GET /dashboard/platform.
import { useState } from 'preact/hooks';
import { useLoad, PageHeader, Loading, Empty, Button, Pill, Icon } from '../../ui.jsx';
import { num } from '../intel/common.jsx';

const HOW = { managed: ['ok', 'Managed here'], monitored: ['new', 'Monitored here'], outside: ['off', 'Outside the admin'] };
export default function Platform() {
  const { data, loading, reload } = useLoad('/dashboard/platform');
  const [q, setQ] = useState('');
  if (loading && !data) return <div class="card"><Loading rows={8} /></div>;
  if (!data) return <div class="card"><Empty title="Could not load the platform map"><Button onClick={reload}>Try again</Button></Empty></div>;
  const rows = data.features.filter((f) => !q || `${f.group} ${f.feature} ${f.public}`.toLowerCase().includes(q.toLowerCase()));
  const groups = [...new Set(rows.map((f) => f.group))];
  return <div class="stack">
    <PageHeader title="Platform map" sub="Everything the public platform offers, and where you manage or watch it in this panel." />
    <div class="toolbar"><label class="search"><span class="sr">Filter the features</span><Icon name="search" size={16} /><input class="input" type="search" placeholder="Filter: news, API, app…" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label></div>
    {groups.map((g) => <section class="card"><div class="card__head"><h2>{g}</h2></div>
      <div class="table-wrap" tabIndex={0} role="region" aria-label={`${g}: public features`}><table class="t"><thead><tr><th>Public feature</th><th>On the platform</th><th>In the admin</th><th>Now</th></tr></thead>
        <tbody>{rows.filter((f) => f.group === g).map((f) => <tr><td><strong>{f.feature}</strong><div style="margin-top:4px"><Pill tone={HOW[f.how][0]}>{HOW[f.how][1]}</Pill></div></td>
          <td class="muted" style="font-size:12.5px; max-width:300px">{f.public}</td>
          <td>{f.admin.length ? f.admin.map((a) => <div>{a.allowed ? <a href={a.href}>{a.label}</a> : <span class="muted" title="Not part of your role">{a.label}</span>}</div>)
            : <span class="muted" style="font-size:12.5px">{f.how === 'outside' ? 'Website content files; changed only with your approval' : '—'}</span>}</td>
          <td>{f.monitor == null ? <span class="muted">—</span> : <>{num(f.monitor)} <span class="muted" style="font-size:12.5px">{f.unit}</span></>}</td></tr>)}</tbody></table></div></section>)}
    <p class="muted" style="margin:0; font-size:13px">{data.note}</p>
  </div>;
}
