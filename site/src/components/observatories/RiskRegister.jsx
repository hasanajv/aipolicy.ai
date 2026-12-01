// The AI Risk Intelligence Observatory's risk register as category cards (step 2; docs/OBSERVATORIES.md §29), shown above
// the register's table. Everything on a card comes from the tracker's own items (served by the API, or the review
// preview's snapshot): the definition in an official source's words, the count of statements per evidence level, the
// strongest statement quoted, and links — never copies — to the AI Incident Map cases and the security-incident reports of
// the category. A category's level is the strongest level among its statements (documented events, then potential risk,
// then speculative scenario): the written rule of the tracker's notes, applied to what the page shows. Nothing is scored.
import { useMemo, useState } from 'preact/hooks';
import { useGet, dateText, num } from '../arms/obs/data.js';
import { LevelKey, LEVEL } from './ValueCharts.jsx';
import W from '../../content/arms/observatories.json';
import './value-charts.css';

const R = W.riskRegister ?? {};
const ORDER = ['documented_events', 'potential_risk', 'speculative_scenario'];
const fill = (s, o) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => (o[k] ?? ''));
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

export function RiskRegister({ src, def, O }) {
  const r = useGet(src, `/trackers/${def.key}?pageSize=100&sort=category`);
  const inc = useGet(src, '/trackers/incidents?pageSize=1');
  const [only, setOnly] = useState('');
  const cb = def.fields.find((f) => f.key === 'category')?.codebook ?? {};
  const levels = def.fields.find((f) => f.key === 'level')?.codebook ?? {};
  const cards = useMemo(() => {
    const items = r.data?.items ?? [];
    const incN = Object.fromEntries((inc.data?.facets?.categories ?? []).map((x) => [x.value, x.n]));
    return Object.entries(cb).map(([key, c]) => {
      const mine = items.filter((it) => it.values.category === key);
      const definition = mine.find((it) => it.values.role === 'definition') ?? null;
      const stmts = mine.filter((it) => it.values.role === 'assessment');
      const counts = Object.fromEntries(ORDER.map((l) => [l, stmts.filter((s) => s.values.level === l).length]));
      const level = ORDER.find((l) => counts[l] > 0) ?? null;
      const lead = level ? stmts.filter((s) => s.values.level === level).sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')))[0] : null;
      const any = mine[0];
      return { key, label: c.label, gloss: c.definition, definition, stmts, counts, level, lead, sources: new Set(stmts.map((s) => s.values.source)).size,
        im: any?.values.incident_map ?? null, imUrl: any?.values.incident_map_url ?? null, reports: incN[key] ?? 0 };
    });
  }, [r.data, inc.data]);
  if (r.state === 'failed') return <p class="obs-small" role="alert">{O.failed}</p>;
  if (!r.data) return <p class="obs-small" aria-busy="true">{O.loading}</p>;
  if (!r.data.total) return null;
  const shown = cards.filter((c) => !only || c.level === only || (only === 'none' && !c.level));
  const tally = Object.fromEntries(ORDER.map((l) => [l, cards.filter((c) => c.level === l).length]));
  return (
    <section class="rr" aria-labelledby="rr-h" data-no-justify>
      <div class="rr__head">
        <h4 id="rr-h" class="obs-h4">{R.title}</h4>
        <p class="rr__rule">{R.rule}</p>
        <div class="vc-tabs rr__filter" role="group" aria-label={R.filter}>
          <button type="button" class="vc-tab" aria-pressed={!only} onClick={() => setOnly('')}>{R.all} <span class="rr__fn">{num(cards.length)}</span></button>
          {ORDER.map((l) => <button type="button" class="vc-tab" aria-pressed={only === l} onClick={() => setOnly(only === l ? '' : l)}><LevelKey k={l} size={10} /> {levels[l]?.label ?? l} <span class="rr__fn">{num(tally[l])}</span></button>)}
        </div>
      </div>
      <ul class="rr__grid">
        {shown.map((c) => (
          <li class={`rr-card${c.level ? ` rr-card--${c.level}` : ' rr-card--none'}`} style={c.level ? `--c:${LEVEL[c.level].color}` : ''}>
            <div class="rr-card__top">
              <h5 class="rr-card__name">{c.label}</h5>
              {c.level ? <span class={`rr-level rr-level--${LEVEL[c.level].mark}`}><LevelKey k={c.level} size={10} />{levels[c.level]?.label}</span> : <span class="rr-level rr-level--none">{R.noStatement}</span>}
            </div>
            {c.definition ? (
              <blockquote class="rr-card__def"><span class="obs-quote__label">{R.definition}</span>“{c.definition.values.quote}”
                <cite>{c.definition.values.publisher}{c.definition.values.date ? `, ${dateText(c.definition.values.date)}` : ''}{c.definition.values.source_url && <> · <a href={c.definition.values.source_url} target="_blank" rel="noopener noreferrer">{host(c.definition.values.source_url)}</a></>}</cite></blockquote>
            ) : <p class="rr-card__def rr-card__def--none">{c.gloss} <span class="obs-small">({R.noDefinition})</span></p>}
            <div class="rr-card__levels" aria-label={ORDER.map((l) => `${levels[l]?.label}: ${c.counts[l]}`).join(', ')}>
              {ORDER.map((l) => <span class={`rr-seg${c.counts[l] ? '' : ' is-zero'}`}><LevelKey k={l} size={9} /><b>{num(c.counts[l])}</b><span>{levels[l]?.label}</span></span>)}
            </div>
            {c.lead && <blockquote class="rr-card__lead"><span class="obs-quote__label">{fill(R.strongest, { level: levels[c.level]?.label?.toLowerCase() ?? '' })}</span>“{c.lead.values.quote}”
              <cite>{c.lead.values.publisher}{c.lead.values.date ? `, ${dateText(c.lead.values.date)}` : ''}{c.lead.review_state && <span class={`obs-state obs-state--${c.lead.review_state}`}>{O.preview.state[c.lead.review_state]}</span>}</cite></blockquote>}
            <p class="rr-card__links">
              <a href={`?t=${def.key}&category=${encodeURIComponent(c.key)}#trackers`}>{fill(R.statements, { n: num(c.stmts.length + (c.definition ? 1 : 0)), sources: num(c.sources) })} →</a>
              {c.imUrl ? <a href={c.imUrl}>{fill(R.incidentMap, { n: num(c.im ?? 0) })} →</a> : <span class="rr-card__muted">{R.noIncidentMap}</span>}
              {c.reports > 0 && <a href={`?t=incidents&categories=${encodeURIComponent(c.key)}#trackers`}>{fill(R.reports, { n: num(c.reports) })} →</a>}
            </p>
          </li>
        ))}
      </ul>
      <p class="obs-small rr__foot">{R.foot}</p>
    </section>
  );
}
