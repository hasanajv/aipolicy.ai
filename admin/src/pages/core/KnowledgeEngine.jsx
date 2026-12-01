// Settings → Sources & data quality → Knowledge Engine (aipolicy 2.0 Phase 2; docs/KNOWLEDGE-ENGINE.md §7). Every figure is
// read live from the database (GET /admin/api/knowledge/summary): records per database and evidence class, the public
// records' gaps (no source address, no last-verified date), the graph's nodes and edges (public and all), the relationship
// proposals still waiting for a person, and the queue of possible duplicates ACROSS databases, decided here one by one
// with a reason. Nothing is merged: "same" and "related" record a confirmed relationship between the two records. No AI.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Pager, Pill, toast, errText, fmtDateTime } from '../../ui.jsx';
import { Select, num } from '../intel/common.jsx';

const CLASS_TONE = { verified: 'ok', official_unverified: 'info', secondary_reporting: 'work', research_finding: 'info', ai_generated_interpretation: 'bad', unverified_submission: 'bad', not_classified: 'off' };
const CLASS_SHORT = { verified: 'Verified', official_unverified: 'Official, not verified', secondary_reporting: 'Secondary', research_finding: 'Research', ai_generated_interpretation: 'AI interpretation', unverified_submission: 'Submission', not_classified: 'Not classified' };
const CLASSES = Object.keys(CLASS_SHORT);
const STATES = { open: 'Open', deferred: 'Deferred', same: 'Same subject', related: 'Related', different: 'Different', superseded: 'Superseded', all: 'All' };
const DECISIONS = [['same', 'Same subject', 'primary'], ['related', 'Related', 'secondary'], ['different', 'Different', 'secondary'], ['defer', 'Later', 'ghost']];
const DATASET = { 'law-and-standards': 'Law & Standards', 'incident-map': 'AI Incident Map', 'algorithm-register': 'Algorithm Register', 'impact-assessments': 'Impact Assessments', evaluations: 'Evaluations',
  enforcement: 'Enforcement', accountability: 'Accountability', 'standards-implementation': 'Standards Implementation', 'governance-implementation': 'Governance Implementation' };
const label = (s) => String(s ?? '').replace(/_/g, ' ');

function CrossPair({ id }) {
  const { data, loading, reload } = useLoad(`/knowledge/cross-duplicates/${id}`);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState('');
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data?.pair) return <div class="card"><Empty icon="search" title="Pair not found" text="It may belong to a database your role does not open." /></div>;
  const p = data.pair;
  const decide = async (decision) => {
    if (!reason.trim()) return toast('Give a reason: it is kept with the decision.', 'bad');
    setBusy(decision);
    const r = await api('POST', `/knowledge/cross-duplicates/${id}/decide`, { decision, reason });
    setBusy('');
    if (!r.ok) return toast(errText(r), 'bad');
    toast('Decision recorded'); setReason(''); reload();
  };
  const side = (x, title) => <section class="card card__pad"><h2 class="nr-h">{title}</h2>{!x ? <p class="muted">The record is no longer in the common layer.</p> : <dl class="kv">
    <div><dt>Database</dt><dd>{DATASET[x.dataset] ?? x.dataset} · {x.record_id}</dd></div>
    <div><dt>Title</dt><dd><strong>{x.title}</strong></dd></div>
    <div><dt>Country</dt><dd>{x.country ?? '—'}</dd></div>
    <div><dt>Institution</dt><dd>{x.responsible_institution ?? '—'}</dd></div>
    <div><dt>Organisation</dt><dd>{x.organisation ?? '—'}</dd></div>
    <div><dt>Dates</dt><dd>{x.published_on ?? '—'}{x.adopted_on ? ` · ${x.adopted_on}` : ''}</dd></div>
    <div><dt>Source</dt><dd style="word-break:break-all">{x.source_url ? <a href={x.source_url} target="_blank" rel="noopener noreferrer">{x.source_url}</a> : '—'}<div class="muted" style="font-size:12px">{label(x.source_type)} · {label(x.source_authority)}</div></dd></div>
    <div><dt>Evidence class</dt><dd><Pill tone={CLASS_TONE[x.evidence_class ?? 'not_classified']}>{CLASS_SHORT[x.evidence_class ?? 'not_classified']}</Pill></dd></div>
    <div><dt>Publication</dt><dd>{label(x.pub_state)}{x.is_public ? ' (public)' : ''}</dd></div>
  </dl>}</section>;
  return (
    <div class="stack">
      <PageHeader title="Possible duplicate across databases" back={{ href: '#/knowledge-engine', label: 'Knowledge Engine' }}
        sub={`Score ${p.score} (${p.band}) · ${STATES[p.state] ?? p.state}. ${data.note}`} />
      <section class="card card__pad"><h2 class="nr-h">Why the rules propose it</h2><ul style="margin:0">{(p.reasons ?? []).map((r) => <li>{r.label} <span class="muted">({r.weight > 0 ? '+' : ''}{r.weight})</span></li>)}</ul></section>
      <div class="grid grid--2">{side(data.left, 'Left')}{side(data.right, 'Right')}</div>
      {['open', 'deferred'].includes(p.state) ? <section class="card card__pad"><h2 class="nr-h">Your decision</h2>
        <label class="field"><span>Reason (kept with the decision)</span><textarea rows={3} value={reason} onInput={(e) => setReason(e.currentTarget.value)} maxLength={2000} /></label>
        <div class="toolbar" style="margin:8px 0 0">{DECISIONS.map(([d, l, v]) => <Button variant={v} loading={busy === d} onClick={() => decide(d)}>{l}</Button>)}</div>
      </section> : <p class="muted">Decided by {p.decided_by} on {fmtDateTime(p.decided_at)}: {p.decision_note}</p>}
    </div>
  );
}

export default function KnowledgeEngine({ id }) {
  return id ? <CrossPair id={id} /> : <Overview />;
}

function Overview() {
  const { data: s, loading, reload } = useLoad('/knowledge/summary');
  const [f, setF] = useState({ state: 'open', page: 1 });
  const { data: q, loading: ql, reload: reloadQ } = useLoad(`/knowledge/cross-duplicates?state=${f.state}&page=${f.page}`);
  const [busy, setBusy] = useState(false);
  const run = async () => { setBusy(true); const r = await api('POST', '/knowledge/run'); setBusy(false); if (!r.ok) return toast(errText(r), 'bad'); toast('Knowledge Engine updated'); reload(); reloadQ(); };
  const rows = s ? Object.entries(s.records) : [];
  const pubNodes = s?.graph?.public?.nodes ?? [];
  const cats = [...new Set(pubNodes.map((n) => n.category))].sort();
  const nodeN = (c, k) => pubNodes.filter((n) => n.category === c && n.kind === k).reduce((a, n) => a + n.n, 0);
  const rels = [...new Set((s?.graph?.public?.edges ?? []).map((e) => e.relation))].sort();
  const edgeN = (r, b) => (s.graph.public.edges.find((e) => e.relation === r && e.basis === b)?.n ?? 0);
  return (
    <div class="stack">
      <PageHeader title="Knowledge Engine" sub="The common record layer over every database (except the Bias Registry), the evidence class of each record, the knowledge graph that links records, organisations, countries, laws, risks and technologies, and possible duplicates across databases. Read live; fixed rules, no AI."
        actions={s?.can_run && <Button loading={busy} onClick={run}><Icon name="refresh" size={15} />Run now</Button>} />
      {loading && !s ? <div class="card"><Loading /></div> : s && <>
        <section class="card card__pad">
          <h2 class="nr-h">Records and evidence classes</h2>
          <p class="muted" style="margin:0 0 8px; font-size:13px">Public records per database by evidence class (all records in brackets). A class comes from verification values the platform already keeps; a record no rule can classify is "not classified".</p>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Records by evidence class"><table class="t"><thead><tr><th>Database</th><th>Public (all)</th>{CLASSES.map((c) => <th>{CLASS_SHORT[c]}</th>)}<th>Public without source address</th><th>Public without last-verified date</th></tr></thead>
            <tbody>{rows.map(([d, r]) => <tr><td>{DATASET[d] ?? d}</td><td>{num(r.public)} <span class="muted">({num(r.total)})</span></td>
              {CLASSES.map((c) => <td>{r.public_by_class[c] ? num(r.public_by_class[c]) : '—'}{r.by_class[c] && r.by_class[c] !== r.public_by_class[c] ? <span class="muted"> ({num(r.by_class[c])})</span> : ''}</td>)}
              <td>{num(r.public_without_source_url)}</td><td>{num(r.public_without_last_verified)}</td></tr>)}</tbody></table></div>
          <details style="margin-top:8px"><summary>How each class is decided</summary><ul>{s.evidence_classes.map((c) => <li><strong>{c.label}</strong>: {c.definition} <span class="muted">Rule: {c.rule}.</span></li>)}</ul></details>
        </section>
        <div class="grid grid--2">
          <section class="card card__pad"><h2 class="nr-h">Graph: public nodes</h2>
            <div class="table-wrap"><table class="t"><thead><tr><th>Category</th><th>Records</th><th>Entities</th></tr></thead>
              <tbody>{cats.map((c) => <tr><td>{label(c)}</td><td>{num(nodeN(c, 'record'))}</td><td>{num(nodeN(c, 'entity'))}</td></tr>)}</tbody></table></div>
            <p class="muted" style="font-size:12px">All nodes, public or not: {num((s.graph.all?.nodes ?? []).reduce((a, n) => a + n.n, 0))}. Graph content hash {s.graph_hash}.</p>
          </section>
          <section class="card card__pad"><h2 class="nr-h">Graph: public edges</h2>
            <div class="table-wrap"><table class="t"><thead><tr><th>Relation</th><th>Stated by a record</th><th>Confirmed by a person</th></tr></thead>
              <tbody>{rels.map((r) => <tr><td>{label(r)}</td><td>{num(edgeN(r, 'stated'))}</td><td>{num(edgeN(r, 'confirmed'))}</td></tr>)}</tbody></table></div>
            <p class="muted" style="font-size:12px">Relationship proposals waiting for a person (never in the public graph): {num(s.relationship_proposals_waiting)} — <a href="#/relationships">Links between records</a>.</p>
          </section>
        </div>
        <section class="card card__pad"><h2 class="nr-h">Runs</h2>
          {!s.runs.length ? <p class="muted" style="margin:0">Not run yet{s.can_run ? ': use "Run now".' : '.'}</p> : <ul style="margin:0">{s.runs.map((r) => <li>{r.kind === 'graph' ? 'Graph' : 'Duplicates across databases'}: {fmtDateTime(r.finished_at ?? r.started_at)} by {r.run_by}{r.error ? <Pill tone="bad">failed</Pill> : ''}
            {r.kind === 'graph' && r.stats?.edges_current != null ? ` · ${num(r.stats.edges_current)} stated edges` : ''}{r.kind === 'cross_duplicates' && r.stats?.open != null ? ` · ${num(r.stats.open)} open pairs, ${num(r.stats.derived_skipped)} known origins skipped` : ''}</li>)}</ul>}
          <p class="muted" style="font-size:12px; margin:6px 0 0">Duplicates within one database: <a href="#/duplicates">Possible duplicates</a> ({num((s.within_database_duplicates ?? []).filter((d) => ['open', 'deferred'].includes(d.state)).reduce((a, d) => a + d.n, 0))} open).</p>
        </section>
      </>}
      <div class="toolbar" style="margin:0"><Select label="Duplicates across databases" value={f.state} onChange={(x) => setF({ state: x || 'open', page: 1 })} options={STATES} all={null} /></div>
      <div class="card">
        {ql && !q ? <Loading /> : !q?.items?.length ? <Empty icon="check" title="No pair in this list" text="Pairs are proposed by fixed rules (same source document, same title in the same country, same organisation, close dates); a record and the record it was compiled from are never proposed." /> : <>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Possible duplicates across databases"><table class="t"><thead><tr><th>Left</th><th>Right</th><th>Score</th><th>Reasons</th><th>State</th></tr></thead>
            <tbody>{q.items.map((i) => <tr>
              <td style="max-width:300px"><a href={`#/knowledge-engine/cross/${i.id}`}><strong>{i.left_title}</strong></a><div class="muted" style="font-size:12px">{DATASET[i.left_dataset] ?? i.left_dataset} · {i.left_id}</div></td>
              <td style="max-width:300px"><strong>{i.right_title}</strong><div class="muted" style="font-size:12px">{DATASET[i.right_dataset] ?? i.right_dataset} · {i.right_id}</div></td>
              <td>{i.score} <span class="muted">{i.band}</span></td>
              <td style="font-size:13px">{(i.reasons ?? []).filter((r) => r.weight > 0).map((r) => r.label).slice(0, 3).join('; ')}</td>
              <td>{STATES[i.state] ?? i.state}</td></tr>)}</tbody></table></div>
          <Pager page={q.page} total={q.total} pageSize={q.pageSize} onPage={(page) => setF({ ...f, page })} />
        </>}
      </div>
    </div>
  );
}
