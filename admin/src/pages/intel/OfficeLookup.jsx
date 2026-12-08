// "Look up a public office" (working name; Monday prompt of 7 Dec 2026, Phase 9 A) and chart embeds (Phase 9 B):
// whether the public tool can go on (10 countries with offices and Where to turn routes, every automatic merge checked),
// the institutions with their names and links (each edit is logged), the name merges to check, the coverage notes per
// country (a "does not publish" claim needs a dated check with a source), the letter templates (only Fable's two checks
// put one live; the database refuses anything else) and how often each embedded chart is loaded, per site.
import { useState } from 'preact/hooks';
import { api, useLoad, Loading, Empty, Button, Dialog, Field, Pager, Search, Tabs, PageHeader, toast, errText, fmtDateTime, useDebounced } from '../../ui.jsx';
import { num } from './common.jsx';

const TABS = [{ id: 'offices', label: 'Institutions' }, { id: 'merges', label: 'Name merges' }, { id: 'coverage', label: 'Coverage notes' }, { id: 'templates', label: 'Letter templates' }, { id: 'embeds', label: 'Chart embeds' }];
const MS = { unchecked: ['warn', 'Not checked'], checked_same: ['ok', 'Same office'], checked_different: ['bad', 'Different offices'], unclear: ['off', 'Unclear'] };
const TS = { offline: ['off', 'Offline'], live: ['ok', 'Live'], rechecking: ['warn', 'Being re-checked'] };
const pill = (m, k) => { const [c, l] = m[k] ?? ['off', k]; return <span class={`pill pill--${c}`}>{l}</span>; };

export default function OfficeLookup() {
  const [tab, setTab] = useState('offices');
  const { data: d, loading, reload } = useLoad('/office-lookup');
  const [busy, setBusy] = useState(false);
  const build = async () => { setBusy(true); const r = await api('POST', '/office-lookup/build'); setBusy(false); if (!r.ok) return toast(errText(r), 'bad'); toast(`Index rebuilt: ${num(r.data.bodies ?? 0)} offices`); reload(); };
  const s = d?.status;
  return (
    <div class="stack">
      <PageHeader eyebrow="Global Algorithm Register" title="Look up a public office" sub="The public offices behind the published systems, with their rights routes, coverage notes and letter templates. The public tool is shown on the website once the threshold below is met; on since 8 Dec 2026."
        actions={<Button variant="primary" loading={busy} onClick={build}>Rebuild the index</Button>} />
      {loading && !d ? <Loading rows={3} /> : d && <section class="card"><div class="card__pad">
        <p style="margin:0 0 6px"><strong>{s.met ? 'The threshold is met: the public tool is on.' : 'The threshold is not met: the public tool is off until it is.'}</strong>{s.sample && ' (Demo: the figures below are samples; on or off is the real state.)'}</p>
        <ul style="margin:0; padding-left:18px; font-size:14px">
          <li>Countries with offices and published Where to turn routes: <strong>{s.countries.length}</strong> of {s.threshold.countries} needed{s.countries.length ? ` (${s.countries.map((c) => c.name).join(', ')})` : ''}.</li>
          <li>Automatic name merges: {num(s.merges.automatic)}, of which {num(s.merges.unchecked)} not checked yet{s.merges.error_rate != null ? `; error rate among checked ${(s.merges.error_rate * 100).toFixed(1)}%` : ''} (all must be checked and the rate under {s.threshold.mergeErrorRate * 100}%).</li>
          <li>{num(d.counts.offices)} offices in {num(d.counts.countries)} countries · {num(d.counts.gone)} no longer in the register · {num(d.counts.proposals)} proposed merges · {num(d.counts.broken_links)} broken links · built {d.counts.built_at ? fmtDateTime(d.counts.built_at) : 'never'}.</li>
        </ul></div></section>}
      <Tabs tabs={TABS} value={tab} onChange={setTab} label="Look up a public office" />
      {tab === 'offices' && <Offices />}
      {tab === 'merges' && <Merges onChange={reload} />}
      {tab === 'coverage' && d && <Coverage rows={d.coverage} onChange={reload} />}
      {tab === 'templates' && d && <Templates rows={d.templates} onChange={reload} />}
      {tab === 'embeds' && <Embeds />}
    </div>
  );
}

function Offices() {
  const [q, setQ] = useState(''), [country, setCountry] = useState(''), [page, setPage] = useState(1), [dlg, setDlg] = useState(null), [busy, setBusy] = useState(false);
  const dq = useDebounced(q);
  const { data: d, loading, reload } = useLoad(`/office-lookup/bodies?page=${page}${country ? `&country=${country}` : ''}${dq ? `&q=${encodeURIComponent(dq)}` : ''}`);
  const open = async (id) => { const r = await api('GET', `/office-lookup/bodies/${id}`); if (!r.ok) return toast(errText(r), 'bad'); const b = r.data.body; setDlg({ ...r.data, f: { name: b.name, abbreviations: (b.abbreviations ?? []).join(', '), parent: b.parent ?? '', website: b.website ?? '', contact_page: b.contact_page ?? '', note: '' } }); };
  const save = async () => {
    const f = dlg.f;
    setBusy(true);
    const r = await api('PATCH', `/office-lookup/bodies/${dlg.body.id}`, { name: f.name.trim(), abbreviations: f.abbreviations.split(',').map((x) => x.trim()).filter(Boolean), parent: f.parent.trim() || null, website: f.website.trim() || null, contact_page: f.contact_page.trim() || null, ...(f.note.trim() ? { note: f.note.trim() } : {}) });
    setBusy(false);
    if (!r.ok) return toast(r.data?.message || errText(r), 'bad');
    toast('Saved and logged'); setDlg(null); reload();
  };
  const set = (k) => (e) => setDlg({ ...dlg, f: { ...dlg.f, [k]: e.currentTarget.value } });
  return (
    <section class="card"><div class="card__head"><h2>Institutions</h2><span class="muted" style="font-size:13px">{d ? `${num(d.total)} found` : ''}</span></div>
      <div class="card__pad" style="padding-bottom:0"><div class="toolbar" style="margin-bottom:10px">
        <Search value={q} onInput={(v) => { setQ(v); setPage(1); }} placeholder="Search a name or abbreviation" />
        <input class="input" style="max-width:110px" aria-label="Country code" placeholder="Country (FR)" value={country} onInput={(e) => { setCountry(e.currentTarget.value.trim().toUpperCase().slice(0, 3)); setPage(1); }} /></div>
        <p class="muted" style="margin:0 0 12px; font-size:13px">Names come from the published systems. A correction you make here is kept through every monthly rebuild and logged with your name.</p></div>
      {loading && !d ? <Loading rows={5} /> : !d?.items.length ? <Empty icon="list" title="No office yet" sub="Rebuild the index after a register refresh." /> :
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Institutions"><table class="t"><thead><tr><th>Office</th><th>Country</th><th>Level</th><th>Systems</th><th>Links</th><th></th></tr></thead>
          <tbody>{d.items.map((x) => <tr class={x.gone_at ? 'is-off' : ''}>
            <td style="min-width:220px; max-width:420px"><strong>{x.name}</strong><div class="muted" style="font-size:12.5px"><span class="ref" style="font-size:12px">{x.id}</span>{x.abbreviations?.length ? ` · ${x.abbreviations.join(', ')}` : ''}{x.forms > 1 ? ` · ${x.forms} written forms` : ''}{x.gone_at ? ' · no longer in the register' : ''}</div></td>
            <td>{x.jurisdiction}</td><td>{x.level}{x.region ? ` · ${x.region}` : ''}</td><td>{num(x.systems)}{x.withdrawn ? <span class="muted"> (+{x.withdrawn} withdrawn)</span> : ''}</td>
            <td>{x.link_status === 'broken' ? <span class="pill pill--bad">Broken</span> : x.website ? <span class="pill pill--ok">Set</span> : <span class="muted">none</span>}</td>
            <td style="text-align:right"><Button size="sm" onClick={() => open(x.id)}>Edit</Button></td></tr>)}</tbody></table></div>}
      {d && <Pager page={d.page} total={d.total} pageSize={50} onPage={setPage} />}
      <Dialog wide open={!!dlg} title="Edit an office" onClose={() => setDlg(null)} footer={<><Button variant="ghost" onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" loading={busy} onClick={save}>Save</Button></>}>
        {dlg && <div class="stack" style="gap:12px">
          <div class="muted" style="font-size:13px">{dlg.body.id} · {dlg.body.jurisdiction} · {dlg.body.level}{dlg.body.region ? ` · ${dlg.body.region}` : ''}</div>
          <Field label="Name"><input class="input" value={dlg.f.name} onInput={set('name')} /></Field>
          <Field label="Abbreviations (comma-separated)"><input class="input" value={dlg.f.abbreviations} onInput={set('abbreviations')} /></Field>
          <Field label="Parent body"><input class="input" value={dlg.f.parent} onInput={set('parent')} /></Field>
          <Field label="Official website (https)"><input class="input" value={dlg.f.website} onInput={set('website')} /></Field>
          <Field label="Contact or data protection page (https)"><input class="input" value={dlg.f.contact_page} onInput={set('contact_page')} /></Field>
          <Field label="Why (internal, logged)"><input class="input" value={dlg.f.note} onInput={set('note')} /></Field>
          {dlg.aliases.length > 0 && <div style="font-size:13px"><strong>Written forms and abbreviations searched</strong><div class="muted">{dlg.aliases.map((a) => a.alias).join(' · ')}</div></div>}
          {dlg.changes.length > 0 && <div style="font-size:12.5px; max-height:140px; overflow:auto"><strong>Changes</strong>{dlg.changes.map((l) => <div class="muted">{fmtDateTime(l.at)} · {l.by} · {l.field}{l.note ? `: ${l.note}` : ''}</div>)}</div>}
        </div>}
      </Dialog>
    </section>
  );
}

function Merges({ onChange }) {
  const [status, setStatus] = useState('unchecked');
  const { data: d, loading, reload } = useLoad(`/office-lookup/merges?status=${status}`);
  const check = async (id, st) => { const r = await api('POST', `/office-lookup/merges/${id}`, { status: st }); if (!r.ok) return toast(errText(r), 'bad'); toast(r.data.note || 'Recorded'); reload(); onChange?.(); };
  return (
    <section class="card"><div class="card__head"><h2>Name merges</h2>
      <select class="select" aria-label="Status" value={status} onChange={(e) => setStatus(e.currentTarget.value)}>{Object.entries(MS).map(([k, [, l]]) => <option value={k}>{l}</option>)}</select></div>
      <div class="card__pad" style="padding-bottom:0"><p class="muted" style="margin:0 0 12px; font-size:13px">Two written forms that differ only in accents, case or spacing are joined automatically; forms that are only close are proposed and never joined until checked. The whole list is also checked by Fable (npm run office-lookup merges-export / merges-import).</p></div>
      {loading && !d ? <Loading rows={4} /> : !d?.items.length ? <Empty icon="check" title="Nothing here" /> :
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Name merges"><table class="t"><thead><tr><th>Country</th><th>Written forms</th><th>Kind</th><th>Status</th><th></th></tr></thead>
          <tbody>{d.items.map((m) => <tr><td>{m.jurisdiction}</td><td style="min-width:240px">{m.variant_a}<br />{m.variant_b}</td><td>{m.kind === 'auto_same_norm' ? 'Joined automatically' : m.kind === 'proposed' ? 'Proposed' : 'By staff'}</td>
            <td>{pill(MS, m.status)}{m.checked_by && <div class="muted" style="font-size:12px">{m.checked_by}, {fmtDateTime(m.checked_at)}</div>}</td>
            <td style="white-space:nowrap; text-align:right"><div class="row" style="justify-content:flex-end"><Button size="sm" onClick={() => check(m.id, 'checked_same')}>Same</Button><Button size="sm" onClick={() => check(m.id, 'checked_different')}>Different</Button><Button size="sm" variant="ghost" onClick={() => check(m.id, 'unclear')}>Unclear</Button></div></td></tr>)}</tbody></table></div>}
    </section>
  );
}

function Coverage({ rows, onChange }) {
  const [dlg, setDlg] = useState(null), [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const checks = dlg.checks.filter((c) => c.url.trim());
    const r = await api('PUT', `/office-lookup/coverage/${dlg.jurisdiction}`, { note: dlg.note.trim() || null, checks });
    setBusy(false);
    if (!r.ok) return toast(errText(r), 'bad');
    toast('Saved'); setDlg(null); onChange?.();
  };
  const addCheck = () => setDlg({ ...dlg, checks: [...dlg.checks, { claim: 'no_list:local', url: '', checked_on: new Date().toISOString().slice(0, 10) }] });
  const setCheck = (i, k, v) => setDlg({ ...dlg, checks: dlg.checks.map((c, j) => j === i ? { ...c, [k]: v } : c) });
  return (
    <section class="card"><div class="card__head"><h2>Coverage notes</h2></div>
      <div class="card__pad" style="padding-bottom:0"><p class="muted" style="margin:0 0 12px; font-size:13px">Which levels each country's published registers cover. Where nothing is found, the public page says “no list found in our sources”; it says the government does not publish one only after a dated check with the official page.</p></div>
      {!rows.length ? <Empty icon="list" title="No country yet" sub="Rebuild the index." /> :
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Coverage notes"><table class="t"><thead><tr><th>Country</th><th>Levels with a list</th><th>Note</th><th>Dated checks</th><th></th></tr></thead>
          <tbody>{rows.map((r) => <tr><td>{r.country_name}</td><td>{(r.levels ?? []).join(', ') || <span class="muted">none</span>}</td><td style="max-width:320px; font-size:13px">{r.note || <span class="muted">none</span>}</td><td>{(r.checks ?? []).length}</td>
            <td style="text-align:right"><Button size="sm" onClick={() => setDlg({ jurisdiction: r.jurisdiction, name: r.country_name, note: r.note ?? '', checks: r.checks ?? [] })}>Edit</Button></td></tr>)}</tbody></table></div>}
      <Dialog wide open={!!dlg} title={dlg ? `Coverage note: ${dlg.name}` : ''} onClose={() => setDlg(null)} footer={<><Button variant="ghost" onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" loading={busy} onClick={save}>Save</Button></>}>
        {dlg && <div class="stack" style="gap:12px">
          <Field label="Public note (plain words, no judgement)"><textarea class="textarea" style="min-height:70px" value={dlg.note} onInput={(e) => setDlg({ ...dlg, note: e.currentTarget.value })} /></Field>
          <strong style="font-size:13px">Dated checks that a level has no published list</strong>
          {dlg.checks.map((c, i) => <div class="row" style="flex-wrap:wrap; gap:6px">
            <select class="select" aria-label="Level" value={c.claim} onChange={(e) => setCheck(i, 'claim', e.currentTarget.value)}>{['national', 'regional', 'local'].map((l) => <option value={`no_list:${l}`}>No {l} list</option>)}</select>
            <input class="input" style="flex:1; min-width:200px" aria-label="Official page checked (https)" placeholder="https://…" value={c.url} onInput={(e) => setCheck(i, 'url', e.currentTarget.value)} />
            <input class="input" type="date" aria-label="Checked on" value={c.checked_on} onInput={(e) => setCheck(i, 'checked_on', e.currentTarget.value)} /></div>)}
          <div><Button size="sm" onClick={addCheck}>Add a dated check</Button></div>
        </div>}
      </Dialog>
    </section>
  );
}

function Templates({ rows, onChange }) {
  const off = async (id) => { const reason = window.prompt('Why take this template offline? (internal)'); if (!reason || reason.trim().length < 3) return; const r = await api('POST', `/office-lookup/templates/${id}/offline`, { reason: reason.trim() }); if (!r.ok) return toast(errText(r), 'bad'); toast('Offline'); onChange?.(); };
  return (
    <section class="card"><div class="card__head"><h2>Letter templates</h2></div>
      <div class="card__pad" style="padding-bottom:0"><p class="muted" style="margin:0 0 12px; font-size:13px">A template goes live only when Fable's check of every sentence against the law and of every translation has passed; the database refuses anything else. A changed text or a change in the law takes it offline again. Load the texts with npm run office-lookup templates.</p></div>
      {!rows.length ? <Empty icon="doc" title="No template loaded" /> :
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Letter templates"><table class="t"><thead><tr><th>Template</th><th>Law</th><th>Languages</th><th>Checks</th><th>Status</th><th></th></tr></thead>
          <tbody>{rows.map((t) => <tr><td><strong>{t.id}</strong><div class="muted" style="font-size:12.5px">{(t.jurisdictions ?? []).join(', ')} · {t.sentences} sentences</div></td>
            <td style="max-width:260px; font-size:13px">{t.law}{t.articles ? ` (${t.articles})` : ''}{t.version_date ? <div class="muted">version of {t.version_date}</div> : <div class="muted">version not checked</div>}</td>
            <td>{t.languages}</td><td style="font-size:13px">Law: {t.check_law ?? 'not run'}<br />Translations: {t.check_translation ?? 'not run'}</td>
            <td>{pill(TS, t.status)}{t.status_reason && <div class="muted" style="font-size:12px; max-width:240px">{t.status_reason}</div>}</td>
            <td style="text-align:right">{t.status !== 'offline' && <Button size="sm" variant="danger" onClick={() => off(t.id)}>Take offline</Button>}</td></tr>)}</tbody></table></div>}
    </section>
  );
}

function Embeds() {
  const { data: d, loading } = useLoad('/office-lookup/embeds');
  return (
    <section class="card"><div class="card__head"><h2>Chart embeds</h2></div>
      <div class="card__pad" style="padding-bottom:0"><p class="muted" style="margin:0 0 12px; font-size:13px">How often each embedded chart was loaded, per site and month. Only the site's address is counted: no cookies, no visitor details.</p></div>
      {loading && !d ? <Loading rows={3} /> : !d?.items.length ? <Empty icon="chart" title="No embedded chart loaded yet" /> :
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Chart embeds"><table class="t"><thead><tr><th>Month</th><th>Chart</th><th>Site</th><th>Loads</th></tr></thead>
          <tbody>{d.items.map((x) => <tr><td>{x.month}</td><td><span class="ref">{x.chart_id}</span></td><td>{x.host}</td><td>{num(x.n)}</td></tr>)}</tbody></table></div>}
    </section>
  );
}
