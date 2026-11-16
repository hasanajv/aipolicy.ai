// One record (/v1/intel/records/:id): facts from the official sources kept visually apart from AI-drafted analysis,
// evidence per field, version history and the diff tool (record versions and source-document versions).
import { useEffect, useState } from 'preact/hooks';
import { T, HUB, useApi, useMeta, get, fmtDate, recordHref, countryHref, useWatch, flagOf, statusLabel, subtypeLabel, sectorLabel, themeLabel, fill } from './lib.js';
import { State, StatusBadge, ShareButton, Ext } from './ui.jsx';

const R = T.record, C = T.common;
const FACTS = ['scope', 'regulated_entities', 'technologies', 'risk_classification', 'main_obligations', 'transparency', 'human_oversight', 'data_governance', 'accountability', 'rights_implications', 'penalties', 'objectives', 'budget', 'responsibilities', 'speaker', 'main_positions'];
const ANALYSIS = ['summary', 'summary_detail', 'key_provisions', 'implications'];
const DATES = ['announced_on', 'introduced_on', 'adopted_on', 'published_on', 'in_force_on', 'applicable_on', 'enforcement_on', 'ends_on'];
const show = (v) => (Array.isArray(v) ? v.join('; ') : v === true ? C.yesNo.yes : v === false ? C.yesNo.no : v == null ? '—' : String(v));

function Diff({ id, documents, versions }) {
  const [mode, setMode] = useState('record');
  const [from, setFrom] = useState(''), [to, setTo] = useState('');
  const [doc, setDoc] = useState(documents.find((d) => d.versions > 0)?.id ?? documents[0]?.id ?? '');
  const [res, setRes] = useState(null);
  useEffect(() => {
    if (mode === 'record' && versions.length < 2) return setRes(null);
    if (mode === 'document' && !doc) return setRes(null);
    const q = new URLSearchParams(Object.entries({ from, to, ...(mode === 'document' ? { document: doc } : {}) }).filter(([, v]) => v));
    get(`/records/${id}/diff?${q}`).then(setRes).catch(() => setRes(null));
  }, [mode, from, to, doc]);
  const parts = (ps) => ps.map((p) => (p.t === '+' ? <ins>{p.v}</ins> : p.t === '-' ? <del>{p.v}</del> : <span>{p.v}</span>));
  const opts = res?.versions ?? [];
  return (
    <div class="hb-card">
      <h3 class="hb-h3">{R.diffTitle}</h3>
      <div class="hb-filters" style="padding:10px" role="group" aria-label={R.diffTitle}>
        <label class="hb-field"><span>{T.lists.filters.type}</span><select value={mode} onChange={(e) => { setMode(e.currentTarget.value); setFrom(''); setTo(''); }}>
          <option value="record">{R.diffFields}</option>{!!documents.length && <option value="document">{R.diffDoc}</option>}</select></label>
        {mode === 'document' && documents.length > 1 && <label class="hb-field"><span>{R.documents}</span><select value={doc} onChange={(e) => setDoc(e.currentTarget.value)}>{documents.map((d) => <option value={d.id}>{(d.title_en || d.title || d.url).slice(0, 60)}</option>)}</select></label>}
        {opts.length > 1 && <>
          <label class="hb-field"><span>{R.diffFrom}</span><select value={from || String(res.from?.id ?? res.from)} onChange={(e) => setFrom(e.currentTarget.value)}>{opts.map((v) => <option value={String(v.version ?? v.id)}>{v.version ? fill(R.version, { n: v.version }) : v.id === 'current' ? `${fmtDate(v.at)} (latest)` : fmtDate(v.at)}</option>)}</select></label>
          <label class="hb-field"><span>{R.diffTo}</span><select value={to || String(res.to?.id ?? res.to)} onChange={(e) => setTo(e.currentTarget.value)}>{opts.map((v) => <option value={String(v.version ?? v.id)}>{v.version ? fill(R.version, { n: v.version }) : v.id === 'current' ? `${fmtDate(v.at)} (latest)` : fmtDate(v.at)}</option>)}</select></label>
        </>}
      </div>
      {mode === 'record' && (versions.length < 2 ? <p class="hb-empty">{R.diffNone}</p> : res?.type === 'record' && (res.fields.length ? (
        <div class="hb-table-wrap"><table class="hb-table"><thead><tr><th scope="col">{R.ev.field}</th><th scope="col">{R.diffFrom}</th><th scope="col">{R.diffTo}</th></tr></thead>
          <tbody>{res.fields.map((f) => <tr><th scope="row">{R.facts[f.field] ?? R.dates[f.field] ?? R.analysis[f.field] ?? f.field.replace(/_/g, ' ')}</th>
            {f.words ? <td colspan="2"><div class="hb-diff" style="max-height:220px">{parts(f.words)}</div></td> : <><td><del>{show(f.from)}</del></td><td><ins>{show(f.to)}</ins></td></>}</tr>)}</tbody></table></div>
      ) : <p class="hb-empty">{R.diffNone}</p>))}
      {mode === 'document' && res?.type === 'document' && (res.versions.length < 2 ? <p class="hb-empty">{R.diffDocNone}</p> : <>
        <p class="hb-small" style="margin:0 0 8px"><ins>{res.summary.added} words {R.added}</ins> · <del>{res.summary.removed} words {R.removed}</del>{!!res.datesChanged?.length && <> · {R.datesNew}: {res.datesChanged.join(', ')}</>}</p>
        <div class="hb-diff">{parts(res.parts)}</div></>)}
    </div>
  );
}

export default function RecordPage() {
  const [id, setId] = useState(null);
  useEffect(() => { setId(new URLSearchParams(location.search).get('id')); }, []);
  const s = useApi(id && /^[0-9a-f-]{36}$/.test(id) ? `/records/${id}` : null);
  const meta = useMeta();
  const { w, toggle } = useWatch();
  useEffect(() => { if (s.data?.record) { document.title = `${s.data.record.title} — aipolicy Intelligence Hub`; const h = document.querySelector('.hb-title'); if (h) h.firstChild.textContent = s.data.record.title; } }, [s.data]);
  if (id !== null && !/^[0-9a-f-]{36}$/.test(id ?? '')) return <p class="hb-empty">{R.notFound}</p>;
  if (s.error === 404) return <p class="hb-empty">{R.notFound}</p>;
  const d = s.data, r = d?.record;
  if (d?.merged_into) return <p class="hb-note">{R.merged} <a href={recordHref(d.merged_into)}>{R.goMerged}</a></p>;
  const saved = r && w.records.some((x) => x.id === r.id);
  const evFor = (f) => d.evidence.filter((e) => e.field === f);
  const facts = r ? FACTS.filter((k) => r[k] != null && !(Array.isArray(r[k]) && !r[k].length)) : [];
  const analysis = r ? ANALYSIS.filter((k) => r[k]) : [];
  const originLabel = r?.analysis_origin === 'editor' ? C.editorLabel : r?.analysis_origin === 'mixed' ? C.mixedLabel : C.aiLabel;
  return (
    <State s={s}>
      {r && <article>
        <div class="hb-prof-head" style="margin-bottom:20px">
          <div style="flex:1;min-width:260px">
            <p class="hb-rec__top" style="margin:0 0 6px"><StatusBadge meta={meta} kind={r.kind} status={r.status} /><span>{C.kinds[r.kind]} · {r.type_label}</span>
              {r.country ? <a href={countryHref(r.country_slug)}>{flagOf(r.country)} {r.country_name}</a> : <span>{C.international}</span>}</p>
            <h2 class="visually-hidden">{r.title}</h2>
            {r.title_machine_translated && <p class="hb-small hb-muted" style="margin:2px 0 0">{C.machineTranslation}</p>}
            {r.original_title && r.original_title !== r.title && <p class="hb-rec__orig" lang={r.original_language || undefined}><span class="visually-hidden">{R.originalTitle}: </span>{r.original_title}</p>}
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap" data-no-print>
            <button type="button" class="hb-btn hb-btn--ghost" aria-pressed={saved} onClick={() => toggle('records', { id: r.id, title: r.title, country: r.country })}>{saved ? `✓ ${C.saved}` : C.save}</button>
            <ShareButton />
          </div>
        </div>
        <div class="hb-twocol">
          <div>
            <section class="hb-card hb-block-off hb-section" aria-labelledby="rec-off">
              <h3 class="hb-h3" id="rec-off"><span class="hb-label-off">{C.officialBlock}</span></h3>
              <dl class="hb-kv">
                <dt>{R.type}</dt><dd>{r.type_label}{r.ai_relation ? ` · ${C.aiRelation[r.ai_relation]}` : ''}{r.binding === true ? ` · ${C.binding}` : r.binding === false ? ` · ${C.nonBinding}` : ''}</dd>
                <dt>{R.status}</dt><dd>{statusLabel(meta, r.kind, r.status) ?? '—'}{r.status && meta?.statuses?.legal && r.kind === 'legal' ? '' : ''}</dd>
                {(r.institution_name) && <><dt>{R.institution}</dt><dd>{r.institution_ref ? <a href={`${HUB}/institution/?id=${r.institution_ref}`}>{r.institution_name}</a> : r.institution_name}</dd></>}
                {DATES.filter((k) => r[k]).map((k) => <><dt>{R.dates[k]}</dt><dd>{fmtDate(r[k])} {!!evFor(k).length && <a class="hb-cite" href="#evidence">[{d.evidence.indexOf(evFor(k)[0]) + 1}]</a>}</dd></>)}
                {facts.map((k) => <><dt>{R.facts[k]}</dt><dd>{show(r[k])} {!!evFor(k).length && <a class="hb-cite" href="#evidence">[{d.evidence.indexOf(evFor(k)[0]) + 1}]</a>}</dd></>)}
                {r.official_url && <><dt>{R.officialUrl}</dt><dd><Ext href={r.official_url}>{new URL(r.official_url).hostname}</Ext>{r.gazette_ref ? ` · ${r.gazette_ref}` : ''}</dd></>}
                {(!!r.sectors?.length || !!r.themes?.length) && <><dt>{T.lists.filters.sector} / {T.lists.filters.theme}</dt><dd>{r.sectors.map((x) => <a class="hb-tag" href={`${HUB}/sector/?code=${x}`}>{sectorLabel(meta, x)}</a>)}{r.themes.map((x) => <span class="hb-tag">{themeLabel(meta, x)}</span>)}</dd></>}
                <dt>{C.lastVerified}</dt><dd>{fmtDate(r.last_verified_at) || '—'}{r.verification ? ` · ${C.verifiedBy[r.verification]}` : ''}{r.confidence ? ` · ${T.developments.confidence}: ${r.confidence}` : ''}</dd>
              </dl>
            </section>
            {!!analysis.length && <section class="hb-card hb-block-ai hb-section" aria-labelledby="rec-ai">
              <h3 class="hb-h3" id="rec-ai"><span class="hb-label-ai">{originLabel}</span></h3>
              {analysis.map((k) => <><h4 class="hb-small" style="margin:12px 0 4px;text-transform:uppercase;letter-spacing:.06em;color:#4A4F5C">{R.analysis[k]}</h4><p style="margin:0;line-height:1.65;font-size:15px">{r[k]}</p></>)}
            </section>}
            {!!d.provisions.length && <section class="hb-section" aria-labelledby="rec-prov"><h3 class="hb-h2" id="rec-prov">{R.provisions}</h3><p class="hb-sub">{R.provisionsNote}</p>
              {d.provisions.map((p) => <div class="hb-card" style="margin-bottom:10px"><strong>{p.ref}</strong>{p.heading ? ` — ${p.heading}` : ''}{p.obligation_type && <span class="hb-tag" style="margin-left:8px">{p.obligation_type.replace(/_/g, ' ')}</span>}
                <blockquote class="hb-quote" lang={r.original_language || undefined}>{p.text_original}</blockquote>{p.text_en && <p class="hb-small" style="margin:6px 0 0">{p.text_en}{p.machine_translated ? ` (${C.machineTranslation})` : ''}</p>}</div>)}</section>}
            {(!!d.milestones.length || !!d.implementation.length || !!d.targets.length) && <section class="hb-section hb-grid hb-grid--2">
              {!!d.milestones.length && <div class="hb-card"><h3 class="hb-h3">{R.milestones}</h3><ul class="hb-timeline">{d.milestones.map((m) => <li><div class="hb-tl__meta"><time datetime={m.due_on}>{fmtDate(m.due_on)}</time><span>{m.status}</span></div><p class="hb-tl__head">{m.title}</p></li>)}</ul></div>}
              {!!d.implementation.length && <div class="hb-card"><h3 class="hb-h3">{R.implementation}</h3><ul class="hb-timeline">{d.implementation.map((m) => <li><div class="hb-tl__meta"><time>{fmtDate(m.happened_on)}</time><span>{m.kind.replace(/_/g, ' ')}</span></div><p class="hb-tl__head">{m.title}</p>{m.summary && <p class="hb-tl__sum">{m.summary}</p>}</li>)}</ul></div>}
              {!!d.targets.length && <div class="hb-card"><h3 class="hb-h3">{T.profile.targets}</h3><ul style="margin:0;padding-left:18px;font-size:14px;line-height:1.6">{d.targets.map((t) => <li>{t.target}{t.deadline ? ` (${fmtDate(t.deadline)})` : ''} — <strong>{t.status.replace(/_/g, ' ')}</strong>{t.progress ? `: ${t.progress}` : ''}</li>)}</ul></div>}
            </section>}
            <section class="hb-section" id="evidence" aria-labelledby="rec-ev">
              <h3 class="hb-h2" id="rec-ev">{R.evidence}</h3><p class="hb-sub">{R.evidenceNote}</p>
              <div class="hb-table-wrap"><table class="hb-table"><thead><tr><th scope="col">#</th><th scope="col">{R.ev.field}</th><th scope="col">{R.ev.source}</th><th scope="col">{R.ev.grade}</th><th scope="col">{R.ev.quote}</th><th scope="col">{R.ev.retrieved}</th><th scope="col">{R.ev.found}</th><th scope="col">{R.ev.human}</th></tr></thead>
                <tbody>{d.evidence.map((e, i) => <tr><td class="hb-num">{i + 1}</td><td>{R.facts[e.field] ?? R.dates[e.field] ?? (e.field === 'record' ? C.source : e.field.replace(/_/g, ' '))}</td>
                  <td><Ext href={e.url}>{e.publisher || e.source_title || new URL(e.url).hostname}</Ext>{e.section ? ` · ${e.section}` : ''}{e.page ? ` · p. ${e.page}` : ''}</td>
                  <td title={meta?.grades?.[e.grade]?.label}>{e.grade ?? '—'}{e.grade && meta?.grades?.[e.grade] ? <span class="visually-hidden"> ({meta.grades[e.grade].label})</span> : null}</td>
                  <td style="min-width:220px">{e.quote ? <q lang={r.original_language || undefined}>{e.quote}</q> : '—'}</td><td>{fmtDate(e.retrieved_at) || '—'}</td>
                  <td>{e.quote_found === true ? <span class="hb-yes">{C.yesNo.yes}</span> : e.quote_found === false ? <span class="hb-no">{C.yesNo.no}</span> : '—'}</td><td>{e.human_verified ? C.yesNo.yes : '—'}</td></tr>)}</tbody></table></div>
              {meta?.grades && <p class="hb-small hb-muted" style="margin:8px 0 0">{Object.entries(meta.grades).map(([k, g]) => `${k}: ${g.label}`).join(' · ')}</p>}
            </section>
            <section class="hb-section" aria-labelledby="rec-ver">
              <h3 class="hb-h2" id="rec-ver">{R.versions}</h3>
              <ol class="hb-timeline" reversed>{d.versions.map((v) => <li><div class="hb-tl__meta"><span>{fill(R.version, { n: v.version })}</span><time datetime={v.at}>{fmtDate(v.at)}</time><span>{v.actor}</span></div>
                <p class="hb-tl__sum">{v.reason}{v.changes?.length && v.version > 1 ? ` — ${v.changes.map((c) => R.facts[c.field] ?? R.dates[c.field] ?? c.field.replace(/_/g, ' ')).join(', ')}` : ''}</p></li>)}</ol>
              <Diff id={r.id} documents={d.documents} versions={d.versions} />
            </section>
          </div>
          <div>
            {!!d.relationships.length && <div class="hb-card hb-section"><h3 class="hb-h3">{R.relationships}</h3><ul style="margin:0;padding-left:18px;font-size:14px;line-height:1.6">{d.relationships.map((x) => {
              const out = x.from_id === r.id;
              return <li>{out ? <>{R.rel[x.type]} <a href={recordHref(x.to_id)}>{x.to_title}</a></> : <><a href={recordHref(x.from_id)}>{x.from_title}</a> {R.rel[x.type]} this</>}</li>;
            })}</ul></div>}
            {!!d.institutions.length && <div class="hb-card hb-section"><h3 class="hb-h3">{R.institutions}</h3><ul style="margin:0;padding-left:18px;font-size:14px;line-height:1.6">{d.institutions.map((i) => <li><a href={`${HUB}/institution/?id=${i.id}`}>{i.name}</a> <span class="hb-muted">({i.role})</span></li>)}</ul></div>}
            {!!d.documents.length && <div class="hb-card hb-section"><h3 class="hb-h3">{R.documents}</h3><ul style="margin:0;padding-left:18px;font-size:13.5px;line-height:1.6;word-break:break-word">{d.documents.map((x) => <li><Ext href={x.url}>{x.title_en || x.title || x.url}</Ext>{x.grade ? ` (${x.grade})` : ''}{x.language ? ` · ${x.language}` : ''}{x.fetched_at ? ` · ${fmtDate(x.fetched_at)}` : ''}</li>)}</ul></div>}
            {!!d.developments.length && <div class="hb-card hb-section"><h3 class="hb-h3">{R.developments}</h3><ul class="hb-timeline">{d.developments.map((x) => <li><div class="hb-tl__meta"><time>{fmtDate(x.event_on)}</time></div><p class="hb-tl__head">{x.headline}</p></li>)}</ul></div>}
          </div>
        </div>
      </article>}
    </State>
  );
}
export { subtypeLabel };
