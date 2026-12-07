// Research Publications — the database page (1 Dec 2026, DRAFT): the explorer (dbviz/ObsDatabase.jsx) over
// /v1/research-publications/records and /stats, published records only. The AI Research and AI Safety observatories count
// these records and link here with the same filter (the linking contract): topics (any of a comma list), institution (its
// name), type (→ publication_type), open_access, from/to (months, YYYY-MM). A record opens in the preview drawer; its own
// address is the search for its id.
import T from '../../content/research-publications.json';
import ObsDatabase, { fieldOf } from '../dbviz/ObsDatabase.jsx';
import { Panel, SegBar, Bars } from '../dbviz/Charts.jsx';
import { W, CAT, NEUTRAL, fmtDate } from '../dbviz/lib.js';

const E = T.explorer, C = T.common, F = E.filters, CH = W.chart;
const muted = (code) => /not_stated|^other$|unknown/.test(code);
const words = (v) => String(v).split(',').map((x) => x.replace(/_/g, ' ')).join(', ');
const month = (v) => fmtDate(v);

function charts({ stats, pick, active }) {
  const ty = fieldOf(stats, 'publication_type'), oa = fieldOf(stats, 'open_access');
  return (
    <div class="dv-row dv-row--2">
      {ty && <Panel id="rp-type" title={E.byType} sub={E.byTypeSub} method={E.method} table={{ head: [F.type, CH.count], rows: ty.values.map((v) => [v.label, v.n]) }}>
        <Bars items={ty.values.filter((v) => v.n).sort((a, b) => b.n - a.n).map((v) => ({ ...v, muted: muted(v.code) }))} total={stats.total} onPick={(c) => pick('publication_type', c)} active={active('publication_type')} />
      </Panel>}
      {oa && <Panel id="rp-oa" title={E.openAccess} sub={E.openAccessSub} method={E.method} table={{ head: [F.openAccess, CH.count], rows: oa.values.map((v) => [v.label, v.n]) }}>
        <SegBar parts={oa.values.map((v, i) => ({ ...v, color: muted(v.code) ? NEUTRAL : CAT[i % CAT.length] }))} onPick={(c) => pick('open_access', c)} />
      </Panel>}
    </div>
  );
}

const CFG = {
  dataset: 'research-publications', api: '/v1/research-publications', base: '/research/library/publications/', method: '/research-publications/methodology/', T, dated: true,
  standingNote: E.standingNote,
  noSummary: true,   // not yet listed in /v1/datasets (DRAFT): the at-a-glance header would only find nothing
  filters: [{ name: 'publication_type', label: F.type }, { name: 'open_access', label: F.openAccess }, { name: 'topics_basis', label: F.topicsBasis }],
  linkFilters: [{ name: 'topics', label: F.topics, show: words }, { name: 'institution', label: F.institution }, { name: 'from', label: F.from, show: month }, { name: 'to', label: F.to, show: month }],
  aliases: { type: 'publication_type' },
  recordHref: (id) => `/research/library/publications/?q=${encodeURIComponent(id)}`,
  columns: [
    { label: E.columns.publication, cell: (r) => (r.publication_type === 'preprint' ? <div class="dv-rows__note">{C.preprintNote}</div> : null) },
    { label: E.columns.type, cell: (r) => r.publication_type_label },
    { label: E.columns.published, cell: (r) => (r.published_on ? fmtDate(r.published_on) : '') },
    { label: E.columns.openAccess, when: (has) => has('open_access'), cell: (r) => r.open_access_label },
    { label: E.columns.country, cell: (r) => r.country_name },
  ],
  chips: (r) => [r.labels?.publication_type && { label: r.labels.publication_type, note: r.publication_type === 'preprint' ? C.preprintNote : null }].filter(Boolean),
  facts: (r) => [[T.record.fields.type, r.labels?.publication_type], [T.record.fields.published, r.published_on && fmtDate(r.published_on)], [T.record.fields.openAccess, r.labels?.open_access], [T.record.fields.country, r.country_name]],
  charts,
};
export default function ResearchPublicationsExplorer() { return <ObsDatabase cfg={CFG} />; }
