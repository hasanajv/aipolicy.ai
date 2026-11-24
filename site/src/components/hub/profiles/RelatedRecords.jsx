// "Related records in other databases" on a record page (Phase 5, M5.2): only links a person has confirmed, both
// directions, both records public (GET /v1/intelligence/related/:type/:id). Renders nothing while there are none. Shown on
// the listed record pages since the owner approved its wording on 24 Nov 2026 (A1.3; intelligence.json
// related.showOnListedPages: true). The observatories' own record pages already list confirmed links under their approved
// "Related records" heading (now in both directions).
import { useEffect, useState } from 'preact/hooks';
import { API_BASE, apiEnabled } from '../../../lib/api.js';
// Named imports only: the listed record pages ship these two entries, not the rest of the content file.
import { related as R, relationLabels as RL } from '../../../content/hub/intelligence.json';

export default function RelatedRecords({ type, id, force = false }) {
  const [links, setLinks] = useState([]);
  const on = force || R.showOnListedPages === true;
  useEffect(() => {
    if (!on || !apiEnabled || !id) return;
    let live = true;
    fetch(`${API_BASE}/v1/intelligence/related/${encodeURIComponent(type)}/${encodeURIComponent(id)}`, { credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then((r) => (r.ok ? r.json() : { links: [] })).then((d) => live && setLinks(d.links ?? [])).catch(() => {});
    return () => { live = false; };
  }, [type, id, on]);
  if (!on || !links.length) return null;
  return (
    <section class="hd-panel" aria-labelledby="pf-rel-h" data-related-records={links.length}>
      <h2 class="hd-h" id="pf-rel-h">{R.title}</h2>
      <p class="hd-note">{R.note}</p>
      <ul class="pf-list">{links.map((l) => <li><span>{RL[l.relation]?.[l.direction] ?? l.relation_label}: </span><a href={l.record.url}>{l.record.title}</a></li>)}</ul>
    </section>
  );
}
