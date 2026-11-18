// Sources & datasets → Data quality (M1.14): per dataset, from the latest report run: missing required and optional
// fields, invalid values (vocabularies, dates, country codes, web addresses), records without sources, outdated and
// never-checked records, licences, and how many records not yet published would pass the checks. Read-only: nothing is
// corrected here; open a record in its own dataset to fix it. Only the datasets of your own areas are shown.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Pager, toast, errText, fmtDateTime } from '../../ui.jsx';
import { Select, num } from '../intel/common.jsx';

const CHECK = { missing_required: 'Required field missing', invalid_date: 'Not a valid date', invalid_country: 'Not a valid country or jurisdiction code', invalid_url: 'Not a valid web address', unknown_value: 'Not in the vocabulary',
  no_source: 'No source recorded', no_licence: 'No licence recorded', outdated: 'Outdated (last check too old)', never_checked: 'Never checked' };
const SEV = { error: 'Error', warning: 'Warning', info: 'Info' };
const LINK = { intel_records: (id) => `#/hub/records/${id}`, im_cases: (id) => `#/incident-map/case/${id}`, intel_institutions: () => '#/hub/directory', algo_systems: () => '#/hub/register', algo_sources: () => '#/hub/register', ds_datasets: () => '#/datasets' };
const list = (o) => Object.entries(o ?? {}).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k.replace(/_/g, ' ')} ${num(n)}`).join(' · ') || 'none';

export default function Quality() {
  const { data: s, loading, reload } = useLoad('/datasets/quality');
  const [f, setF] = useState({ dataset: '', check: '', severity: '', page: 1 });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v !== '' && v !== 1)).toString();
  const { data: iss, loading: il, reload: reloadIssues } = useLoad(`/datasets/quality/issues${qs ? `?${qs}` : ''}`);
  const [busy, setBusy] = useState('');
  const run = async (path, msg) => { setBusy(path); const r = await api('POST', path); setBusy(''); if (!r.ok) return toast(errText(r), 'bad'); toast(msg); reload(); reloadIssues(); };
  const set = (p) => setF({ ...f, page: 1, ...p });
  return (
    <div class="stack">
      <PageHeader title="Data quality" sub="What each dataset is missing or holds in an invalid form, which records have no source, and which have not been checked for too long. Checked every night with the shared validation rules; nothing is changed automatically."
        actions={<><Button loading={busy === '/datasets/quality/run'} onClick={() => run('/datasets/quality/run', 'Data quality report updated')}><Icon name="refresh" size={15} />Run the report now</Button>
          <Button variant="ghost" loading={busy === '/datasets/quality/derive'} onClick={() => run('/datasets/quality/derive', 'Verification dimensions and record versions recomputed')}>Recompute verification and versions</Button></>} />
      {loading && !s ? <div class="card"><Loading /></div> : s && <>
        {!s.run ? <div class="card"><Empty icon="list" title="No report yet" text="Run the report now, or wait for the nightly run." /></div> : <>
          <p class="muted" style="margin:0; font-size:13px">Latest report {fmtDateTime(s.run.finished_at)} ({s.run.run_by}).{s.licences?.datasets_without_licence?.length ? ` No licence recorded yet for: ${s.licences.datasets_without_licence.join(', ')} (owner decision pending).` : ''}</p>
          <div class="grid grid--2">{s.datasets.map((d) => <section class="card card__pad"><h2 class="nr-h">{d.label}</h2>
            {d.records == null ? <p class="muted" style="margin:0">Not in the latest report.</p> : <dl class="kv">
              <div><dt>Records checked</dt><dd>{num(d.records)} ({list(d.by_pub_state)})</dd></div>
              <div><dt>Required fields missing</dt><dd>{list(d.missing_required_by_field)}</dd></div>
              <div><dt>Invalid values</dt><dd>{list(d.invalid_by_field)}</dd></div>
              <div><dt>Without sources</dt><dd>{num(d.without_sources)}</dd></div>
              <div><dt>Outdated</dt><dd>{num(d.outdated)} · never checked {num(d.never_checked)}<div class="muted" style="font-size:12px">Last check: {d.last_checked}; outdated after {d.stale_after_days} days.</div></dd></div>
              <div><dt>Optional fields not filled</dt><dd style="font-size:13px">{list(d.missing_optional_by_field)}</dd></div>
              {d.not_published > 0 && <div><dt>Not yet published</dt><dd>{num(d.not_published)}, of which {num(d.ready_for_publication)} pass the checks</dd></div>}
            </dl>}</section>)}</div>
        </>}
        <div class="toolbar" style="margin:0">
          <Select label="Dataset" value={f.dataset} onChange={(x) => set({ dataset: x })} options={Object.fromEntries(s.datasets.map((d) => [d.dataset, d.label.replace(/ (record|institution|case|entry)$/, '')]))} />
          <Select label="Check" value={f.check} onChange={(x) => set({ check: x })} options={CHECK} />
          <Select label="Severity" value={f.severity} onChange={(x) => set({ severity: x })} options={SEV} />
        </div>
        <div class="card">
          {il && !iss ? <Loading /> : !iss?.items.length ? <Empty icon="check" title="No issue matches" /> : <>
            <div class="table-wrap" tabIndex={0} role="region" aria-label="Data quality issues"><table class="t"><thead><tr><th>Record</th><th>Check</th><th>Detail</th><th>Severity</th></tr></thead>
              <tbody>{iss.items.map((i) => <tr><td style="max-width:320px"><a href={(LINK[i.subject_type] ?? (() => '#/datasets'))(i.subject_id)}><strong>{i.title ?? i.subject_id}</strong></a>
                <div class="muted" style="font-size:12px">{i.subject_id}{i.pub_state ? ` · ${s.pub_states?.[i.pub_state] ?? i.pub_state}` : ''}</div></td>
                <td style="font-size:13px">{CHECK[i.check_id] ?? i.check_id}{i.field ? ` · ${i.field.replace(/_/g, ' ')}` : ''}</td><td style="font-size:13px">{i.detail}</td><td>{SEV[i.severity]}</td></tr>)}</tbody></table></div>
            <Pager page={iss.page} total={iss.total} pageSize={iss.pageSize} onPage={(page) => setF({ ...f, page })} />
          </>}
        </div>
      </>}
    </div>
  );
}
