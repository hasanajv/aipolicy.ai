import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Field, Icon, fmtDateTime, toast, errText, saveBlob } from '../ui.jsx';

export default function Research() {
  const { data, loading, reload } = useLoad('/research/exports');
  const [scope, setScope] = useState('internal');
  const [k, setK] = useState(5);
  const [purpose, setPurpose] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const run = async () => {
    setErr('');
    if (purpose.trim().length < 10) return setErr('Describe the purpose in a sentence (at least 10 characters). It is kept with the export record.');
    setBusy(true);
    const r = await api('POST', '/research/export', { scope, k: Number(k), purpose: purpose.trim() }, { file: true });
    setBusy(false);
    if (!r.ok) return setErr(errText(r));
    saveBlob(r); toast('Export downloaded and recorded'); setPurpose(''); reload();
  };
  const el = data?.eligible;
  return (
    <div class="stack" style="gap:20px">
      <PageHeader title="Research data" sub="Download the registry as a de-identified spreadsheet (CSV) for analysis. It never contains reference IDs, the reporters’ own words, organisation names or exact dates." />
      <div class="split">
        <section class="card">
          <div class="card__head"><h2>New export</h2></div>
          <div class="card__pad stack">
            <fieldset style="border:0; padding:0; margin:0" class="stack">
              <legend style="font-size:13px; font-weight:600; margin-bottom:8px">Who is it for?</legend>
              <label class="radio-card"><input type="radio" name="scope" checked={scope === 'internal'} onChange={() => setScope('internal')} />
                <div><strong>Our own team</strong><span>Reports where the person agreed to research use{el ? ` — ${el.internal} reports` : ''}.</span></div></label>
              <label class="radio-card"><input type="radio" name="scope" checked={scope === 'external'} onChange={() => setScope('external')} />
                <div><strong>An outside partner</strong><span>Only reports where the person also agreed to sharing; duplicates removed{el ? ` — ${el.external} reports` : ''}. Use under a signed data-sharing agreement.</span></div></label>
            </fieldset>
            <Field label="Privacy level (k)" hint="Any combination of country, age band and gender shared by fewer than k people is blurred (country → region, then demographics removed). Higher is safer. Use at least 10 for outside partners.">
              <select class="select" value={k} onChange={(e) => setK(e.currentTarget.value)}>
                {[3, 5, 10, 15, 20].map((n) => <option value={n}>k = {n}{n === 5 ? ' (standard)' : n === 10 ? ' (recommended for partners)' : ''}</option>)}
              </select>
            </Field>
            <Field label="Purpose" hint="Required. For example: “Quarterly descriptive statistics for the board”.">
              <textarea class="textarea" style="min-height:70px" value={purpose} onInput={(e) => setPurpose(e.currentTarget.value)} maxLength={300} />
            </Field>
            {scope === 'external' && Number(k) < 10 && <div class="notice notice--warn"><Icon name="alert" size={18} />For outside partners we recommend k = 10 or more.</div>}
            {err && <div class="notice notice--red"><Icon name="alert" size={18} />{err}</div>}
            <div class="row"><Button variant="primary" loading={busy} onClick={run}><Icon name="download" size={16} />Download CSV</Button><span class="muted" style="font-size:12.5px">Your name, the purpose and the row count are recorded.</span></div>
          </div>
        </section>
        <section class="card">
          <div class="card__head"><h2>Previous exports</h2></div>
          {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="chart" title="No exports yet" /> : (
            <ul class="activity">
              {data.items.map((x) => <li style="flex-direction:column; gap:2px">
                <span><strong>{x.exported_by || 'API token'}</strong> · {x.scope === 'external' ? 'outside partner' : 'own team'} · k={x.k} · {x.row_count} rows</span>
                <span class="muted" style="font-size:12.5px">{x.purpose}</span>
                <span class="muted" style="font-size:12px">{fmtDateTime(x.exported_at)}</span>
              </li>)}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
