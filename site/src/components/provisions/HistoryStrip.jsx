// Changes over time (S2): the history strip inside the cell detail of the matrix (docs/architecture/
// DESIGN-OVER-TIME-AND-STATE-DUTIES.md §2.10). One row per text version of the law, oldest first: stage label, date,
// the value mark (marks.jsx, neutral colours as everywhere), article, the words (open on request). A correction by
// aipolicy or a redefined question is drawn as its own indented line under the text it belongs to, with its label and
// reason: it is never drawn as a new text. A text that never became law, or an earlier draft, carries its standing label.
// No arrow up or down and no colour for a direction; the sentence "It does not rate a change" sits under the strip.
// Complete at rest (no motion); an ordered list, so a screen reader reads it as a list. Wording DRAFT:
// content/law-provisions-changes.json. Read from GET /v1/law-provisions/laws/{id}/provisions/{key}/history, which answers
// only while the history is public (feature provisionHistory; content rule 1): on any error nothing is drawn.
import { useJson, fill, fmtDate } from '../dbviz/lib.js';
import H from '../../content/law-provisions-changes.json';
import { Value } from './marks.jsx';

/** The stage label of a text (an official consolidation says what it is). */
export const stageLabel = (t) => (t?.text_form === 'official_consolidation' ? H.stages.consolidation : H.stages[t?.stage] ?? t?.stage ?? '');
/** The standing label of a text that is not (or not yet) law; null for a law's text. */
export function standingLabel(t) {
  if (!t || t.standing === 'law') return null;
  const date = fmtDate(t.text_date) || '';
  if (t.standing === 'never_law') return fill(H.standings[t.standing_reason] ?? H.standings.withdrawn, { date }).replace(' on .', '.');
  return fill(H.standings[t.standing] ?? '', { date }).replace(' on ;', ';');
}
/** The mark of a change that is not a new text: "Corrected by aipolicy on …: …" or "Question redefined (…)". */
export function changeMark(v) {
  if (v.change_kind === 'correction') return fill(H.marks.correction, { date: fmtDate(v.published_on), reason: v.change_reason ?? '' });
  if (v.change_kind === 'codebook_change') return fill(H.marks.codebook_change, { n: v.codebook_version });
  return v.change_kind === 'text_change' ? H.marks.text_change : '';
}

/** Groups the versions by text: the reading of each text as it stands now, and the corrections and redefinitions made to it. */
export function groupByText(textVersions, versions) {
  const out = [];
  for (const t of [...(textVersions ?? [])].sort((a, b) => a.seq - b.seq)) {
    const vs = versions.filter((v) => v.text_version.id === t.id).sort((a, b) => a.version_no - b.version_no);
    if (!vs.length) continue;
    out.push({ text: t, first: vs[0], current: vs.at(-1), later: vs.slice(1) });
  }
  return out;
}

function Words({ v }) {
  if (!v.quote) return null;
  return (
    <details class="hs-words">
      <summary>{H.strip.expand}</summary>
      <blockquote class="ds-quote" lang={v.quote_language || 'en'}>“{v.quote}”</blockquote>
      {v.quote_translation && <p class="mx-tr"><span class="mx-tr__k">{H.ui.quote}</span> {v.quote_translation}</p>}
    </details>
  );
}

export function StripList({ groups, lawId }) {
  return (
    <ol class="hs-list" aria-label={H.strip.listLabel}>
      {groups.map((g) => {
        const s = standingLabel(g.text);
        return (
          <li class={`hs-row${g.text.is_current ? ' is-current' : ''}${g.text.standing !== 'law' ? ' is-notlaw' : ''}`}>
            <div class="hs-when">
              <span class="hs-stage">{stageLabel(g.text)}</span>
              <span class="hs-date">{g.text.text_date ? fmtDate(g.text.text_date) : ''}</span>
              {g.text.is_current && <span class="ds-tag hs-cur">{H.marks.current}</span>}
              {g.first.change_kind === 'text_change' && <span class="ds-tag hs-new">{H.marks.text_change}</span>}
            </div>
            {s && <p class="hs-standing">{s}</p>}
            <div class="hs-ans"><Value v={g.current.value} size={14} />{g.current.articles && <span class="mx-art">{g.current.articles}</span>}</div>
            <Words v={g.current} />
            {g.later.map((v, i) => (
              <div class={`hs-fix hs-fix--${v.change_kind}`}>
                <p class="hs-fix__k">{changeMark(v)}</p>
                {v.change_kind === 'correction' && (g.later[i - 1] ?? g.first).value !== v.value && <p class="hs-fix__b">{H.marks.before} <Value v={(g.later[i - 1] ?? g.first).value} size={12} /></p>}
              </div>
            ))}
          </li>
        );
      })}
    </ol>
  );
}

/** The strip for one answer; draws nothing while the history is not public or has a single version. */
export default function HistoryStrip({ lawId, provisionKey }) {
  const { data, error, loading } = useJson(lawId && provisionKey ? `/v1/law-provisions/laws/${encodeURIComponent(lawId)}/provisions/${encodeURIComponent(provisionKey)}/history` : null);
  if (error) return null;
  if (loading && !data) return <p class="ds-note hs-load" aria-busy="true">{H.strip.loading}</p>;
  if (!data?.versions?.length) return null;
  const groups = groupByText(data.text_versions, data.versions);
  if (data.versions.length < 2) return null;
  return (
    <section class="hs" aria-labelledby={`hs-h-${provisionKey}`}>
      <p class="ds-key ds-key--ink mx-zoom__k">{H.strip.key}</p>
      <h3 class="hs-h" id={`hs-h-${provisionKey}`}>{H.strip.title}</h3>
      <StripList groups={groups} lawId={lawId} />
      <p class="hs-note">{H.standingSentence}</p>
      <a class="hs-link" href={`/ai-law-provisions/changes/?law=${encodeURIComponent(lawId)}`}>{H.strip.compareLink} →</a>
    </section>
  );
}
