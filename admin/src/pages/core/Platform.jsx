// Platform map (owner, 25 Nov 2026: "make sure that the admin panel is addressing in backscene all what the platform
// offers"; docs/ADMIN-CONTROL-CENTRE.md §13.9): every public feature, where it is on the website or in the API, the admin
// page that manages or monitors it (only the links your role may open), and a live figure. GET /dashboard/platform.
// Since 8 Dec 2026 (owner decisions 7, 8, 12, 13) it also says whether each public feature is ON on the website and the app,
// and in plain words why the others are off (AI, payments and e-mail sending are not set up; a database below its bar).
import { useState } from 'preact/hooks';
import { useLoad, PageHeader, Loading, Empty, Button, Pill, Icon } from '../../ui.jsx';
import { num } from '../intel/common.jsx';

const HOW = { managed: ['ok', 'Managed here'], monitored: ['new', 'Monitored here'], outside: ['off', 'Outside the admin'] };
/** On or off on the public website and app (null: this server has no copy of the website's switch file). */
function OnOff({ on, why }) {
  if (on == null) return <Pill tone="off">On or off: not known on this server</Pill>;
  return on ? <Pill tone="ok">On, public</Pill> : <span title={why ?? ''}><Pill tone="off">Off</Pill></span>;
}
/** The feature's name from its internal label: before the first bracket, and before the colon when that is still long. */
const short = (l) => { const a = l.split(' (')[0]; return a.length > 48 ? a.split(':')[0] : a; };
/** Every public switch of the website and the app, on first, with the plain reason why the others are off. */
function Switches({ list }) {
  if (list === undefined) return null;
  if (list === null) return <div class="notice notice--info"><Icon name="info" size={18} /><span>This server has no copy of the website’s switch file, so the panel cannot say which public features are on.</span></div>;
  const on = list.filter((x) => x.on), off = list.filter((x) => !x.on);
  return <section class="card"><div class="card__head"><h2>Public features: on or off</h2><span class="muted">{on.length} on · {off.length} off</span></div>
    <div class="card__pad stack" style="gap:10px">
      <p class="muted" style="margin:0; font-size:13px">Anything that can operate is switched on (your decisions 7 and 8 of 8 Dec 2026). What stays off cannot operate yet: AI stays off until you say “switch AI on”, and payments and e-mail sending are not set up yet. A database or page that is “shown by itself” appears once its published records meet the bar.</p>
      <div class="table-wrap" tabIndex={0} role="region" aria-label="Public features: on or off"><table class="t"><thead><tr><th>Feature</th><th>Now</th><th>Why it is off</th></tr></thead>
        <tbody>{[...on, ...off].map((x) => <tr><td>{short(x.label)}</td><td>{x.on ? <Pill tone="ok">On</Pill> : <Pill tone="off">Off</Pill>}</td><td class="muted" style="font-size:12.5px">{x.on ? '—' : x.why}</td></tr>)}</tbody></table></div>
    </div></section>;
}

export default function Platform() {
  const { data, loading, reload } = useLoad('/dashboard/platform');
  const [q, setQ] = useState('');
  if (loading && !data) return <div class="card"><Loading rows={8} /></div>;
  if (!data) return <div class="card"><Empty title="Could not load the platform map"><Button onClick={reload}>Try again</Button></Empty></div>;
  const rows = data.features.filter((f) => !q || `${f.group} ${f.feature} ${f.public}`.toLowerCase().includes(q.toLowerCase()));
  const groups = [...new Set(rows.map((f) => f.group))];
  return <div class="stack">
    <PageHeader title="Platform map" sub="Everything the public platform offers, whether it is switched on, and where you manage or watch it in this panel." />
    <Switches list={data.switches} />
    <div class="toolbar"><label class="search"><span class="sr">Filter the features</span><Icon name="search" size={16} /><input class="input" type="search" placeholder="Filter: news, API, app…" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label></div>
    {groups.map((g) => <section class="card"><div class="card__head"><h2>{g}</h2></div>
      <div class="table-wrap" tabIndex={0} role="region" aria-label={`${g}: public features`}><table class="t"><thead><tr><th>Public feature</th><th>On the platform</th><th>In the admin</th><th>Now</th></tr></thead>
        <tbody>{rows.filter((f) => f.group === g).map((f) => <tr><td><strong>{f.feature}</strong><div class="row" style="margin-top:4px; gap:6px; flex-wrap:wrap"><Pill tone={HOW[f.how][0]}>{HOW[f.how][1]}</Pill>{f.switch && <OnOff on={f.on} why={f.why_off} />}</div></td>
          <td class="muted" style="font-size:12.5px; max-width:300px">{f.public}</td>
          <td>{f.admin.length ? f.admin.map((a) => <div>{a.allowed ? <a href={a.href}>{a.label}</a> : <span class="muted" title="Not part of your role">{a.label}</span>}</div>)
            : <span class="muted" style="font-size:12.5px">{f.how === 'outside' ? 'Website content files; changed only with your approval' : '—'}</span>}</td>
          <td>{f.monitor == null ? <span class="muted">—</span> : <>{num(f.monitor)} <span class="muted" style="font-size:12.5px">{f.unit}</span></>}</td></tr>)}</tbody></table></div></section>)}
    <p class="muted" style="margin:0; font-size:13px">{data.note}</p>
  </div>;
}
