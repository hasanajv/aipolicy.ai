// Compare proposals as CSV (Monday prompt of 7 Dec 2026, Phase 10 C), written at build time from content/debates-live.json
// (published rows only). "Not yet researched" is never written as "Not addressed". Same columns as GET /v1/debates/compare.csv.
import { LIVE } from '../../../../lib/debates.js';

const esc = (v) => { const s = String(v ?? ''); const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };

export function GET() {
  const head = ['row', 'kind', 'date', ...LIVE.columns.flatMap((c) => [c.label, `${c.label}: quote`, `${c.label}: link`, `${c.label}: what is missing`]), 'review'];
  const lines = [head.map(esc).join(',')];
  for (const r of LIVE.compare) {
    lines.push([r.name, r.kind_label ?? r.kind, r.date, ...LIVE.columns.flatMap((c) => { const x = r.cells[c.key] ?? { value: 'not_researched' }; return x.value === 'not_researched' ? ['not yet researched', '', '', ''] : [x.value, x.quote, x.url, x.missing]; }), r.review ?? 'reviewed by a person'].map(esc).join(','));
  }
  return new Response(`﻿${lines.join('\n')}\n`, { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
}
