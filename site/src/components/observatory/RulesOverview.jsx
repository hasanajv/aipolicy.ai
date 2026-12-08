// Rules in Practice Tracker (database 2): the overview of its three parts on its front page (Track A, 8 Dec 2026). Each part
// with what it records (its own lede) and its published counts, read when the page opens: /v1/datasets (governance
// implementation, standards implementation) and /v1/state-duties/meta (duties on the state). A count that cannot be read
// is left out, never guessed.
import { useEffect, useState } from 'preact/hooks';
import { API_BASE, apiEnabled } from '../../lib/api.js';
import R from '../../content/rules-overview.json';

const fmt = (n) => Number(n).toLocaleString('en-GB');
const fill = (t, v) => (Object.keys(v).every((k) => v[k] != null) ? t.replace(/\{(\w+)\}/g, (m, k) => fmt(v[k])) : null);
const get = (u) => fetch(`${API_BASE}${u}`, { credentials: 'omit', referrerPolicy: 'no-referrer' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

export default function RulesOverview({ parts }) {
  const [f, set] = useState({});
  useEffect(() => {
    if (!apiEnabled) return;
    Promise.all([get('/v1/datasets'), get('/v1/state-duties/meta')]).then(([ds, sd]) => {
      const rec = (id) => (ds?.items ?? []).find((d) => d.id === id)?.records ?? {};
      const g = rec('governance-implementation'), s = rec('standards-implementation');
      set({
        'governance-implementation': fill(R.figures['governance-implementation'], { observations: g.observations, jurisdictions: g.jurisdictions }),
        'standards-implementation': fill(R.figures['standards-implementation'], { records: s.records, countries: s.countries }),
        'state-duties': sd?.laws ? fill(R.figures['state-duties'], { duties: sd.laws.reduce((n, l) => n + (l.duties ?? 0), 0), laws: sd.laws.length }) : null,
      });
    });
  }, []);
  return (
    <section class="hb-section" aria-labelledby="rip-parts-h" data-rules-overview>
      <h2 class="hb-h2" id="rip-parts-h">{R.partsTitle}</h2>
      <div class="hb-grid hb-grid--3">
        {parts.map((p) => (
          <div class="hb-card" data-part={p.key}>
            <h3 class="hb-h3"><a href={p.href}>{p.label}</a></h3>
            <p class="hb-small" style="margin:0 0 8px;line-height:1.55">{p.text}</p>
            {f[p.key] && <p class="hb-small" style="margin:0 0 8px" data-figures><strong>{f[p.key]}</strong></p>}
            <p class="hb-small" style="margin:0"><a href={p.href}>{R.open} →</a>{p.method && <> · <a href={p.method}>{R.method}</a></>}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
