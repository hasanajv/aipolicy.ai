// The "Data analysis" cards of Research & Analysis (/research/). Rendered at build time with every tool; once the API
// answers, a tool the owner has switched off (GET /v1/analysis/meta → features) is removed, so the page never offers a
// feature that is not published. Wording: content/arms/analysis.json (DRAFT).
import { useEffect, useState } from 'preact/hooks';
import { A, apiHref } from './lib.jsx';
import { apiEnabled } from '../../lib/api.js';
import { StatusChip } from '../ds/StatusChip.jsx';   // the one public status (design pass, part 4)

export default function AnalysisTools() {
  const [on, setOn] = useState(null);
  useEffect(() => {
    if (!apiEnabled) return;
    fetch(apiHref('/meta'), { credentials: 'omit' }).then((r) => (r.ok ? r.json() : null)).then((m) => m?.features && setOn(Object.fromEntries(Object.entries(m.features).map(([k, f]) => [k, f.on])))).catch(() => {});
  }, []);
  const tools = A.tools.filter((t) => !on || on[t.feature] !== false);
  return (
    <ul class="arm-cards" data-tools data-no-justify>
      {tools.map((t) => (
        <li class="arm-card" style="--c:#7A5C3E" data-tool={t.id}>
          <p class="an-toolcard__st"><StatusChip /></p>
          <h3 class="arm-card__name"><a href={t.href}>{t.name}</a></h3>
          <p class="arm-card__text">{t.text}</p>
          <p class="arm-card__foot"><span>{A.page.analysis.open}</span><span aria-hidden="true">→</span></p>
        </li>
      ))}
    </ul>
  );
}
