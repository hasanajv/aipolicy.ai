// Intelligence Hub → Verification centre. What the sources actually say about each record.
// The engine retrieves every cited source, reads it, and keeps the words that support or contradict each recorded value.
// Here a reviewer finds what needs attention, reads the evidence, asks for a recheck, records a check of their own, and
// marks a case resolved. Nothing on this page approves or publishes: that stays in Verify.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Pager, Field, Dialog, toast, errText, fmtDateTime, ago } from '../../ui.jsx';
import { Pill, KIND, Ext, Select, ReasonDialog, show, num, hashQuery } from './common.jsx';

export const OUTCOME = {
  verified_primary: ['ok', 'Verified: official primary source'], verified_multiple: ['ok', 'Verified: several independent sources'], partially_verified: ['work', 'Partially verified'],
  secondary_only: ['new', 'Secondary source only'], access_blocked: ['off', 'Access blocked'], broken_link: ['bad', 'Broken link'], contradicted: ['bad', 'Contradicted'], outdated: ['bad', 'Outdated'],
  unable_to_verify: ['new', 'Unable to verify'], not_applicable: ['off', 'Not applicable'],
};
export const CHECK = {
  supports: ['ok', 'Supports'], partly_supports: ['work', 'Partly supports'], does_not_support: ['new', 'Does not support'], contradicts: ['bad', 'Contradicts'], retrieved_not_assessed: ['info', 'Retrieved, not assessed'],
  access_blocked: ['off', 'Access blocked'], broken_link: ['bad', 'Broken link'], error: ['bad', 'Error'],
};
const ACCESS = { ok: 'retrieved', not_found: 'not found', blocked_robots: 'refused by robots.txt', blocked_access: 'access refused', challenge: 'anti-robot challenge', timeout: 'no answer in time', too_large: 'too large', refused: 'not a public address', error: 'error' };
const TIER = { 1: 'Tier 1 · official primary', 2: 'Tier 2 · international organisation', 3: 'Tier 3 · reputable secondary', 4: 'Tier 4 · other' };
const CONF = { high: ['ok', 'high'], medium: ['work', 'medium'], low: ['new', 'low'], none: ['off', 'none'], not_assessed: ['off', 'not assessed'] };
const RUN = { queued: ['info', 'Queued'], running: ['work', 'Running'], paused: ['off', 'Paused'], completed: ['ok', 'Completed'], partial: ['new', 'Partial'], failed: ['bad', 'Failed'], cancelled: ['off', 'Cancelled'] };
const VERDICT = { supported: ['ok', 'supported'], contradicted: ['bad', 'contradicted'], not_stated: ['off', 'not stated'] };
const fieldName = (f) => f.replace(/^_/, '').replace(/_on$/, ' date').replace(/_/g, ' ');
const of = (n, d, what) => `${num(n)} of ${num(d)} ${what}`;

/** The latest outcome with its three confidences. Also used on the proposal page in Verify. */
export function OutcomeLine({ v }) {
  if (!v) return <span class="pill pill--off">Not checked against its sources yet</span>;
  return <span><Pill map={OUTCOME} v={v.outcome} /> <span class="muted" style="font-size:12.5px">existence {CONF[v.confidence_existence]?.[1]} · status {CONF[v.confidence_status]?.[1]} · implementation {CONF[v.confidence_implementation]?.[1]}</span></span>;
}

/** One source check: what was requested, what came back, and the words found. */
export function CheckCard({ k }) {
  const [text, setText] = useState(null);
  const claims = (k.claims ?? []).filter((c) => !c.field.startsWith('_')), extra = (k.claims ?? []).filter((c) => c.field.startsWith('_') && (c.quote || c.field === '_document_kind'));
  const load = async () => { const r = await api('GET', `/intel/verification/checks/${k.id}/evidence`); if (r.ok) setText(r.data); else toast(errText(r), 'bad'); };
  return (
    <div class="card card__pad" style="padding:14px">
      <div class="row" style="gap:8px; flex-wrap:wrap; align-items:baseline"><Pill map={CHECK} v={k.outcome} /><span class="pill">{TIER[k.source_tier] ?? 'No tier'}</span><span class="pill">{k.method === 'manual' ? `Manual check by ${k.process}` : k.method === 'browser' ? 'Browser' : 'HTTP'}</span>
        <span class="muted" style="font-size:12.5px">{ACCESS[k.access] ?? k.access}{k.http_status ? ` · HTTP ${k.http_status}` : ''}{k.text_chars ? ` · ${num(k.text_chars)} characters read` : ''} · {fmtDateTime(k.checked_at)} · {k.run_label}</span></div>
      <p style="margin:8px 0 0; font-size:13px; overflow-wrap:anywhere"><Ext href={k.url}>{k.url}</Ext>{k.final_url && k.final_url !== k.url && <span class="muted"> → {k.final_url}</span>}</p>
      {k.page_title && <p class="muted" style="margin:2px 0 0; font-size:12.5px">Page title: {k.page_title}</p>}
      {k.outcome_reason && <p style="margin:8px 0 0; font-size:13px">{k.outcome_reason}</p>}
      {claims.length > 0 && <div class="table-wrap" style="margin-top:10px"><table class="t"><thead><tr><th>Recorded value</th><th>Verdict</th><th>Words in the source</th></tr></thead>
        <tbody>{claims.map((c) => <tr><td style="max-width:260px"><strong>{fieldName(c.field)}</strong><div style="font-size:12.5px">{show(c.claimed)}</div></td>
          <td><Pill map={VERDICT} v={c.verdict} />{c.text_match === true && <div class="muted" style="font-size:12px">found by text match</div>}{c.text_match === false && <div class="muted" style="font-size:12px">not found by text match</div>}</td>
          <td style="font-size:13px; max-width:420px">{c.quote ? <q>{c.quote}</q> : <span class="muted">{c.discarded ? `Discarded: ${c.discarded}` : '—'}</span>}{c.found && <div><strong>Source says:</strong> {c.found}</div>}
            {c.earlier_stage && <div class="muted">Earlier stage in this source: {c.earlier_stage.found} — <q>{c.earlier_stage.quote}</q></div>}</td></tr>)}</tbody></table></div>}
      {extra.length > 0 && <ul style="margin:10px 0 0; padding-left:18px; font-size:13px">{extra.map((c) => <li><strong>{fieldName(c.field)}:</strong> {c.found}{c.quote && <> — <q>{c.quote}</q></>}</li>)}</ul>}
      {k.content_retrieved && <p style="margin:10px 0 0"><Button size="sm" variant="ghost" onClick={load}>Read the stored text</Button> <span class="muted" style="font-size:12px">sha256 {String(k.sha256 ?? '').slice(0, 12)}…</span></p>}
      <Dialog open={!!text} title="Stored text of this source" onClose={() => setText(null)} wide>
        {text && (text.available ? <pre style="white-space:pre-wrap; font-size:12.5px; max-height:60vh; overflow:auto; margin:0">{text.text}</pre> : <p>The text file is not in this installation's storage. The check row and its quotes are kept; fetch the source again with a recheck to store its text here.</p>)}
      </Dialog>
    </div>
  );
}

/** The latest verification of a proposal, for the Verify page: outcome, summary, and each source check. */
export function VerificationEvidence({ type = 'proposal', id }) {
  const { data, loading } = useLoad(`/intel/verification/subjects/${type}/${id}`);
  if (loading && !data) return <Loading rows={2} />;
  if (!data) return null;
  const ids = new Set(data.latest?.check_ids ?? []);
  const checks = data.checks.filter((k) => ids.has(k.id));
  return (
    <section class="card card__pad">
      <div class="row" style="justify-content:space-between; gap:10px; flex-wrap:wrap"><h2 style="font-size:16px; margin:0">Source verification</h2><a href={`#/hub/verification/${type}:${id}`}>Open in the Verification centre</a></div>
      <p style="margin:8px 0 0"><OutcomeLine v={data.latest} /></p>
      {data.latest ? <p style="margin:8px 0 0; font-size:13.5px">{data.latest.summary} <span class="muted">({data.latest.decided_by}, {fmtDateTime(data.latest.created_at)})</span></p>
        : <p class="muted" style="margin:8px 0 0; font-size:13.5px">No source of this proposal has been retrieved and read yet. Its links are claims from the dataset, not evidence.</p>}
      {(data.latest?.contradictions ?? []).length > 0 && <Contradictions rows={data.latest.contradictions} />}
      {checks.length > 0 && <div class="stack" style="gap:10px; margin-top:12px">{checks.map((k) => <CheckCard k={k} />)}</div>}
    </section>
  );
}

const Contradictions = ({ rows }) => (
  <div class="table-wrap" style="margin-top:10px"><table class="t"><thead><tr><th>Field</th><th>Recorded</th><th>Found in the source</th><th>Quote</th></tr></thead>
    <tbody>{rows.map((k) => <tr><td><strong>{fieldName(k.field)}</strong></td><td>{show(k.recorded)}</td><td>{show(k.found)}<div class="muted" style="font-size:12px">{TIER[k.tier] ?? ''}</div></td><td style="font-size:13px; max-width:420px"><q>{k.quote}</q><div><Ext href={k.url}>source</Ext></div></td></tr>)}</tbody></table></div>
);

function Runs() {
  const { data, loading } = useLoad('/intel/verification/runs');
  if (loading && !data) return <Loading />;
  if (!data?.items.length) return <Empty icon="check" title="No verification run yet" text="Recheck selected records, or a whole country, from the list below." />;
  return (
    <div class="table-wrap" tabIndex={0} role="region" aria-label="Verification runs"><table class="t"><thead><tr><th>Run</th><th>Status</th><th>Records</th><th>Institutions</th><th>Sources</th><th>AI</th><th>When</th></tr></thead>
      <tbody>{data.items.map((r) => { const s = r.stats ?? {}; const ok = (p) => (p?.by_outcome?.verified_primary ?? 0) + (p?.by_outcome?.verified_multiple ?? 0);
        return <tr><td style="max-width:320px"><strong>{r.label}</strong><div class="muted" style="font-size:12px">{r.kind} · {r.engine ?? '—'} · by {r.requested_by}</div>{r.error && <div style="font-size:12px">{r.error}</div>}</td>
          <td><Pill map={RUN} v={r.status} />{r.status === 'running' && r.progress?.total ? <div class="muted" style="font-size:12px">{of(r.progress.done ?? 0, r.progress.total, 'done')}</div> : null}</td>
          <td style="font-size:12.5px">{s.records?.assessed ? <>{of(ok(s.records), s.records.assessed, 'verified')}<div class="muted">{of(s.records.by_outcome?.contradicted ?? 0, s.records.assessed, 'contradicted')}</div></> : '—'}</td>
          <td style="font-size:12.5px">{s.institutions?.assessed ? of(ok(s.institutions), s.institutions.assessed, 'verified') : '—'}</td>
          <td style="font-size:12.5px">{s.source_checks?.total ? <>{of(s.source_checks.content_retrieved, s.source_checks.total, 'retrieved')}<div class="muted">{num(s.source_checks.by_method?.browser ?? 0)} by browser</div></> : `${num(r.checks)} checks`}</td>
          <td style="font-size:12.5px">{s.ai?.calls ? <>{num(s.ai.calls)} calls{s.ai.cost_usd != null && <div class="muted">US${s.ai.cost_usd}{s.ai.cost_estimated ? ' (estimate)' : ''}</div>}</> : '—'}</td>
          <td class="muted" style="font-size:12.5px">{fmtDateTime(r.started_at ?? r.created_at)}{r.finished_at && <div>finished {ago(r.finished_at)}</div>}</td></tr>; })}</tbody></table></div>
  );
}

export default function Verification() {
  const [f, setF] = useState({ type: 'proposal', filter: hashQuery().get('filter') ?? 'needs_review', target: '', country: '', q: '', page: 1 });
  const [picked, setPicked] = useState([]);
  const [busy, setBusy] = useState(false);
  const [showRuns, setShowRuns] = useState(false);
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v !== '' && v !== 1)).toString();
  const { data, loading, reload } = useLoad(`/intel/verification/subjects?${qs}`);
  const { data: sum, reload: reloadSum } = useLoad(`/intel/verification/summary?type=${f.type}`);
  const set = (p) => { setPicked([]); setF({ ...f, page: 1, ...p }); };
  const toggle = (id) => setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);
  const recheck = async (scope) => {
    setBusy(true);
    const r = await api('POST', '/intel/verification/recheck', scope);
    setBusy(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast(r.data.started ? `Recheck of ${r.data.subjects} started. Results appear here as each one finishes.` : `Recheck of ${r.data.subjects} queued. The worker starts it within a few minutes and works through it in the background; follow it under Runs.`);
    setPicked([]); setTimeout(() => { reload?.(); reloadSum?.(); }, 4000);
  };
  const key = { proposal: 'proposal_ids', record: 'record_ids', institution: 'institution_ids' }[f.type];
  return (
    <div class="stack">
      <PageHeader title="Verification centre" sub="Each source a record cites is retrieved and read. A record counts as verified only when the retrieved text contains the words that support it. A page that could not be opened verifies nothing, and nothing here approves or publishes a record."
        actions={<Button onClick={() => setShowRuns(!showRuns)}>{showRuns ? 'Hide runs' : 'Runs'}</Button>} />
      {showRuns && <div class="card"><Runs /></div>}
      <div class="chips" role="group" aria-label="What to show">{[['proposal', 'Proposals awaiting approval'], ['record', 'Records'], ['institution', 'Institutions']].map(([k, l]) => <button type="button" class="chip" aria-pressed={f.type === k} onClick={() => set({ type: k, target: '' })}>{l}</button>)}</div>
      <div class="chips" role="group" aria-label="Verification outcome"><button type="button" class="chip" aria-pressed={f.filter === ''} onClick={() => set({ filter: '' })}>All {num(sum?.total ?? 0)}</button>
        {(sum?.filters ?? []).map((x) => <button type="button" class="chip" aria-pressed={f.filter === x.key} onClick={() => set({ filter: x.key })}>{x.label} {num(x.n)}</button>)}</div>
      <div class="toolbar" style="margin:0">
        {f.type === 'proposal' && <Select label="Proposes" value={f.target} onChange={(v) => set({ target: v })} options={{ record: 'Records', institution: 'Institutions' }} />}
        <label class="row" style="gap:6px; font-size:13px">Country <input class="input" style="width:70px" maxLength={3} value={f.country} onInput={(e) => set({ country: e.currentTarget.value.toUpperCase() })} /></label>
        <label class="row" style="gap:6px; font-size:13px">Title <input class="input" style="width:200px" value={f.q} onInput={(e) => set({ q: e.currentTarget.value })} /></label>
        <span style="flex:1" />
        {/^([A-Z]{2}|EU|INT)$/.test(f.country) && <Button loading={busy} title="Published records and institutions of this country, and its proposals awaiting approval" onClick={() => recheck({ countries: [f.country] })}>Recheck all of {f.country}</Button>}
        <Button variant="primary" loading={busy} disabled={!picked.length} onClick={() => recheck({ [key]: picked })}><Icon name="refresh" size={16} />Recheck selected ({picked.length})</Button>
      </div>
      <div class="card">
        {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="check" title="Nothing in this view" text="Choose another outcome above, or run a verification." /> : <>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Subjects">
            <table class="t t--queue"><thead><tr><th><span class="sr">Select</span></th><th>Record</th><th>Country</th><th>Outcome</th><th>What the sources showed</th><th>Checked</th></tr></thead>
              <tbody>{data.items.map((s) => <tr>
                <td><input type="checkbox" aria-label={`Select ${s.title}`} checked={picked.includes(s.id)} onChange={() => toggle(s.id)} /></td>
                <td style="max-width:340px"><a href={`#/hub/verification/${f.type}:${s.id}`}><strong>{s.title}</strong></a><div class="muted" style="font-size:12px">{s.target_type === 'institution' ? 'Institution' : KIND[s.kind] ?? s.kind}{f.type === 'proposal' ? ' · proposal' : ''}</div></td>
                <td>{s.country_name ?? s.country ?? 'International'}</td>
                <td>{s.outcome ? <><Pill map={OUTCOME} v={s.outcome} />{s.needs_human_review && <div class="muted" style="font-size:12px">needs a person</div>}{s.contradictions > 0 && <div style="font-size:12px">{s.contradictions} contradiction{s.contradictions === 1 ? '' : 's'}</div>}</> : <span class="pill pill--off">Unverified</span>}</td>
                <td style="font-size:12.5px; max-width:380px">{s.summary ?? 'No source has been retrieved yet.'}</td>
                <td class="muted" style="font-size:12.5px">{s.verified_at ? <>{ago(s.verified_at)}<div>{s.decided_by}</div></> : '—'}</td>
              </tr>)}</tbody></table>
          </div>
          <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={(p) => setF({ ...f, page: p })} />
        </>}
      </div>
    </div>
  );
}

const BLANK = { url: '', note: '', document_identified: true, claims: [] };
export function VerificationDetail({ id }) {
  const [type, sid] = String(id).split(':');
  const { data, loading, reload } = useLoad(`/intel/verification/subjects/${type}/${sid}`);
  const [dlg, setDlg] = useState(null);
  const [m, setM] = useState(BLANK);
  const [busy, setBusy] = useState(false);
  if (loading && !data) return <Loading />;
  if (!data) return <Empty title="Not found" text="This record is not in the database." />;
  const s = data.subject, v = data.latest, subject = { type, id: sid };
  const latestIds = new Set(v?.check_ids ?? []);
  const post = async (path, body, okText) => {
    setBusy(true);
    const r = await api('POST', `/intel/verification/${path}`, body);
    setBusy(false);
    if (!r.ok) { toast(r.data?.message ?? errText(r), 'bad'); return null; }
    toast(okText(r.data)); reload?.(); return r.data;
  };
  const claim = (field) => m.claims.find((c) => c.field === field) ?? { field, verdict: 'not_stated', quote: '', found: '' };
  const setClaim = (field, p) => setM({ ...m, claims: [...m.claims.filter((c) => c.field !== field), { ...claim(field), ...p }] });
  const sendManual = async () => {
    const claims = m.claims.filter((c) => c.verdict !== 'not_stated' || c.quote).map((c) => ({ field: c.field, verdict: c.verdict, quote: c.quote || null, found: c.found || null }));
    const r = await post('manual-check', { subject, url: m.url.trim(), note: m.note.trim(), document_identified: m.document_identified, claims },
      (d) => (d.content_retrieved ? `Check recorded: ${CHECK[d.outcome]?.[1] ?? d.outcome}${d.discarded.length ? `. ${d.discarded.length} quote(s) were not found in the page and were discarded.` : ''}` : 'The page could not be retrieved from here, so the check is recorded as blocked and supports nothing.'));
    if (r) { setDlg(null); setM(BLANK); }
  };
  return (
    <div class="stack">
      <PageHeader back={{ href: '#/hub/verification', label: 'Verification centre' }} title={s.title} sub={`${s.country_name ?? s.country ?? 'International'} · ${s.target_type === 'institution' ? 'Institution' : KIND[s.kind] ?? s.kind}${type === 'proposal' ? ` · proposal (${s.status})` : ''}`}
        actions={<>{type === 'proposal' && <a class="btn btn--secondary" href={`#/hub/verify/${sid}`}>Open in Verify</a>}
          <Button loading={busy} onClick={() => post('recheck', { [{ proposal: 'proposal_ids', record: 'record_ids', institution: 'institution_ids' }[type]]: [sid] }, () => 'Recheck started. Reload in a minute to see the result.')}><Icon name="refresh" size={16} />Recheck now</Button></>} />
      <section class="card card__pad">
        <p style="margin:0"><OutcomeLine v={v} /></p>
        {v ? <p style="margin:10px 0 0">{v.summary} <span class="muted">({v.decided_by}, {fmtDateTime(v.created_at)}, {v.run_label})</span></p> : <p class="muted" style="margin:10px 0 0">Not verified yet. The links below are claims from the dataset, not evidence.</p>}
        {v && <p class="muted" style="margin:8px 0 0; font-size:13px">Supported with quotes: {v.supported_fields.map(fieldName).join(', ') || 'nothing'} · Not confirmed: {v.unresolved_fields.map(fieldName).join(', ') || 'nothing'} · {v.needs_human_review ? 'Needs a person' : 'No open question'}</p>}
        {(v?.contradictions ?? []).length > 0 && <><h3 style="font-size:14px; margin:14px 0 0">Contradictions</h3><Contradictions rows={v.contradictions} /></>}
        {v && Object.keys(v.proposed_corrections ?? {}).length > 0 && <><h3 style="font-size:14px; margin:14px 0 0">Proposed corrections (not applied)</h3>
          <ul style="margin:6px 0 0; padding-left:18px; font-size:13.5px">{Object.entries(v.proposed_corrections).flatMap(([k, c]) => (Array.isArray(c) ? c : [c]).map((x) => <li><strong>{fieldName(k)}:</strong> {show(x.value)}{x.recorded && <span class="muted"> (recorded: {show(x.recorded)})</span>}{x.quote && <> — <q>{x.quote}</q></>}{x.url && <> <Ext href={x.url}>source</Ext></>}</li>))}</ul>
          <p class="muted" style="margin:6px 0 0; font-size:12.5px">A correction is applied only by an editor, in Verify, after reading the source.</p></>}
        <div class="ih-actions" style="margin-top:14px">
          <Button onClick={() => { setM({ ...BLANK, url: data.sources[0]?.url ?? '' }); setDlg('manual'); }}>Record a manual check</Button>
          {v && <Button onClick={() => setDlg(v.needs_human_review ? 'resolve' : 'reopen')}>{v.needs_human_review ? 'Mark resolved' : 'Mark unresolved'}</Button>}
        </div>
      </section>
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(300px, 1fr)); gap:16px">
        <section class="card card__pad"><h2 style="font-size:16px; margin:0 0 8px">Recorded values</h2>
          <table class="t"><tbody>{data.claims.map((c) => <tr><th scope="row" style="text-align:left; white-space:nowrap">{fieldName(c.field)}</th><td>{c.claimed}</td></tr>)}</tbody></table>
          {s.snapshot?.notes && <p style="font-size:13px; margin:10px 0 0"><strong>Researcher's note:</strong> {s.snapshot.notes}</p>}
          {(s.review_reasons ?? []).length > 0 && <p class="muted" style="font-size:12.5px; margin:10px 0 0">{s.review_reasons.join(' · ')}</p>}</section>
        <section class="card card__pad"><h2 style="font-size:16px; margin:0 0 8px">Cited sources</h2>
          {data.sources.length ? <ul style="margin:0; padding-left:18px; font-size:13.5px">{data.sources.map((x) => <li style="overflow-wrap:anywhere"><Ext href={x.url}>{x.url}</Ext><div class="muted" style="font-size:12px">{TIER[x.tier]} · listed as {x.role}</div></li>)}</ul> : <p class="muted">No source link.</p>}
          <p class="muted" style="font-size:12.5px; margin:10px 0 0">The tier comes from the address of the source, not from how the dataset labels it.</p></section>
      </div>
      <section class="stack" style="gap:10px"><h2 style="font-size:16px; margin:0">Source checks ({data.checks.length})</h2>
        {!data.checks.length && <p class="muted">No source has been checked.</p>}
        {data.checks.filter((k) => latestIds.has(k.id)).map((k) => <CheckCard k={k} />)}
        {data.checks.some((k) => !latestIds.has(k.id)) && <details><summary>Earlier checks ({data.checks.filter((k) => !latestIds.has(k.id)).length})</summary><div class="stack" style="gap:10px; margin-top:10px">{data.checks.filter((k) => !latestIds.has(k.id)).map((k) => <CheckCard k={k} />)}</div></details>}
      </section>
      <section class="card"><div class="card__pad" style="padding-bottom:0"><h2 style="font-size:16px; margin:0">History ({data.history.length})</h2><p class="muted" style="font-size:12.5px; margin:4px 0 0">Every run adds a row. Earlier results are never changed.</p></div>
        <div class="table-wrap"><table class="t"><thead><tr><th>When</th><th>Run</th><th>Outcome</th><th>By</th><th>Summary</th></tr></thead>
          <tbody>{data.history.map((h) => <tr><td class="muted" style="font-size:12.5px">{fmtDateTime(h.created_at)}</td><td style="font-size:12.5px">{h.run_label}<div class="muted">{h.run_kind}</div></td><td><Pill map={OUTCOME} v={h.outcome} />{!h.needs_human_review && <div class="muted" style="font-size:12px">resolved</div>}</td><td style="font-size:12.5px">{h.decided_by}</td><td style="font-size:12.5px; max-width:460px">{h.summary}</td></tr>)}</tbody></table></div></section>

      <Dialog open={dlg === 'manual'} title="Record a manual check" onClose={() => setDlg(null)} wide
        footer={<><Button variant="ghost" onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" loading={busy} disabled={!/^https?:\/\/\S+$/.test(m.url.trim()) || m.note.trim().length < 5} onClick={sendManual}>Record the check</Button></>}>
        <p style="margin:0; font-size:13.5px">The page is retrieved again from here and every quote you enter must be in it, word for word. If the page cannot be retrieved from here, the check is recorded as blocked and supports nothing.</p>
        <Field label="Source address"><input class="input" type="url" value={m.url} onInput={(e) => setM({ ...m, url: e.currentTarget.value })} /></Field>
        <label class="check"><input type="checkbox" checked={m.document_identified} onChange={(e) => setM({ ...m, document_identified: e.currentTarget.checked })} />This page is, or is clearly about, this {s.target_type === 'institution' ? 'body' : 'instrument'}</label>
        {data.claims.map((c) => { const x = claim(c.field); return <div class="row" style="gap:8px; align-items:flex-start; flex-wrap:wrap; margin-top:8px">
          <div style="width:170px; font-size:13px"><strong>{fieldName(c.field)}</strong><div class="muted" style="font-size:12px">{c.claimed}</div></div>
          <select class="select" style="width:140px" aria-label={`Verdict for ${fieldName(c.field)}`} value={x.verdict} onChange={(e) => setClaim(c.field, { verdict: e.currentTarget.value })}><option value="not_stated">not stated</option><option value="supported">supported</option><option value="contradicted">contradicted</option></select>
          <input class="input" style="flex:1; min-width:200px" placeholder="Exact words from the page" aria-label={`Quote for ${fieldName(c.field)}`} value={x.quote} onInput={(e) => setClaim(c.field, { quote: e.currentTarget.value })} />
          {x.verdict === 'contradicted' && <input class="input" style="width:170px" placeholder="Value the source gives" aria-label={`Value found for ${fieldName(c.field)}`} value={x.found} onInput={(e) => setClaim(c.field, { found: e.currentTarget.value })} />}</div>; })}
        <Field label="Note" hint="Required. What you read and what you conclude. Kept in the history and the audit log."><textarea class="textarea" value={m.note} maxLength={2000} onInput={(e) => setM({ ...m, note: e.currentTarget.value })} /></Field>
      </Dialog>
      <ReasonDialog open={dlg === 'resolve' || dlg === 'reopen'} title={dlg === 'resolve' ? 'Mark this verification resolved' : 'Mark this verification unresolved'} confirm={dlg === 'resolve' ? 'Mark resolved' : 'Mark unresolved'} min={5} label="Note"
        text="The outcome itself does not change: it follows from the source checks. Your note is added to the history."
        onClose={() => setDlg(null)} onConfirm={async (note) => !!(await post('resolve', { subject, resolved: dlg === 'resolve', note }, () => 'Saved.'))} />
    </div>
  );
}
