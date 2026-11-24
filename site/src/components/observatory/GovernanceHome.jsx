// AI Governance Implementation Observatory — entrance (listed, migration 146; indexed). Layers, dimensions, counts and the
// jurisdictions in scope listed BY NAME (never ordered or coloured by any value).
import { useState } from 'preact/hooks';
import T from '../../content/governance-implementation.json';
import { useApi, fill } from './lib.js';
import DownloadLink from '../account/DownloadLink.jsx';
import LicenceText from '../LicenceText.jsx';
import { API_BASE } from '../../lib/api.js';
import AU from '../../content/account/ui.json';
import { brandify } from '../Brand.jsx';

const H = T.home, C = T.common, U = T.use;
const API = '/v1/governance-implementation';

/** "Use the data": the same panel, buttons and download gate as every other database (hub.css hd-panel / hd-use / hd-btn;
 *  components/account/DownloadLink.jsx: free reader account, two-minute ticket, logged in reader_downloads). Two files:
 *  the codebook (every indicator with its status, drafts marked) and the confirmed observations only. Never an aggregate. */
function UseData({ licence }) {
  const files = (t) => (
    <p class="hd-use__a">
      <DownloadLink class="hd-btn" data-csv href={`${API_BASE}${API}/${t}.csv`}>{U.formats.csv}</DownloadLink>
      <DownloadLink class="hd-btn hd-btn--line" data-xlsx href={`${API_BASE}${API}/${t}.xlsx`}>{U.formats.xlsx}</DownloadLink>
      <DownloadLink class="hd-btn hd-btn--line" data-json href={`${API_BASE}${API}/${t}.json`}>{U.formats.json}</DownloadLink>
      <DownloadLink class="hd-btn hd-btn--line" data-r href={`${API_BASE}${API}/${t}.r.zip`}>{AU.download.formats.r}</DownloadLink>
    </p>);
  return (
    <section class="hd-panel" aria-labelledby="gv-use" data-use style="margin-top:16px">
      <div class="hd-use">
        <div>
          <h2 class="hd-h" id="gv-use">{U.useTitle}</h2>
          <p class="hd-note">{U.download}</p>
          {licence && <p class="hd-note" data-licence><LicenceText text={licence} /></p>}
          <p class="hd-note"><a href="/governance-implementation/codebook/">{C.codebookLink}</a></p>
        </div>
        <div data-files="codebook">
          <h3 class="hd-h">{C.codebookLink}</h3>
          <p class="hd-note">{brandify(U.codebookNote)}</p>
          {files('codebook')}
          <h3 class="hd-h" style="margin-top:16px">{U.observationsTitle}</h3>
          <p class="hd-note">{U.observationsNote}</p>
          <p class="hd-note">{U.licenceColumns}</p>
          {files('observations')}
        </div>
      </div>
    </section>
  );
}
export default function GovernanceHome() {
  const { data: meta, error } = useApi(`${API}/meta`);
  const { data: js } = useApi(`${API}/jurisdictions`);
  const [q, setQ] = useState('');
  if (error) return <p>{C.offline}</p>;
  if (!meta) return <p aria-busy="true">…</p>;
  const list = (js?.items ?? []).filter((j) => !q || j.name.toLowerCase().includes(q.toLowerCase()) || j.code.toLowerCase() === q.toLowerCase());
  return (
    <div>
      <p>{fill(H.counts, { approved: meta.counts.indicators_approved, draft: meta.counts.indicators_draft, obs: meta.counts.public_observations })}</p>
      <section class="hb-card" style="margin-bottom:16px"><h2>{H.layersTitle}</h2>
        <dl class="hb-kv">{meta.layers.map((l) => <div><dt>{l.label}</dt><dd>{l.definition}</dd></div>)}</dl></section>
      <section class="hb-card" style="margin-bottom:16px"><h2>{H.dimensionsTitle}</h2>
        <dl class="hb-kv">{meta.dimensions.map((d) => <div><dt><a href={`/governance-implementation/codebook/?dimension=${d.id}`}>{d.label}</a></dt><dd>{d.definition}</dd></div>)}</dl></section>
      <section class="hb-card"><h2>{H.jurisdictionsTitle}</h2>
        <p><small>{H.jurisdictionsNote}</small></p>
        <label class="hb-field"><span>{H.search}</span><input type="search" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label>
        <ul style="columns:14rem;padding-left:1.2em">{list.map((j) => <li><a href={`/governance-implementation/jurisdiction/?code=${j.code}`}>{j.name}</a>{j.has_public_observations ? <small> · {H.hasObservations}</small> : null}</li>)}</ul>
      </section>
      <UseData licence={meta.licence_scope} />
    </div>
  );
}
