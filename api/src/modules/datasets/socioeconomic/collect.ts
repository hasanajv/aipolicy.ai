// Collection of the AI Socioeconomic Impact Observatory's trackers (docs/OBSERVATORIES.md §30.4). Candidates only; a person
// publishes; no AI; nothing inferred beyond the written rules.
//   * int-socio-key-studies: (1) the curated key studies are read from OpenAlex and held as Research Publications records
//     through that record type's own path (an existing record is reused, never duplicated); (2) every Research Publications
//     record that meets the written evidence rules (rules.ts) becomes an evidence candidate pointing to it.
//   * eu-eurostat-isoc-eb-ai: the series of EUROSTAT_SERIES from Eurostat's API (JSON-stat), one candidate per series and
//     geography and RELEASE (the producer's update date): a new release is a new candidate, the values stay as published.
//   * int-socio-survey-toplines: each question of the curated toplines is read table by table; one candidate per country
//     and kept answer, with the row as published.
// SCHEDULE: only inside the monthly cycle (mode B); queued by jobs/observatories-collect.ts.
import { z } from 'zod';
import type { Db } from '../../../db.js';
import type { Fetcher } from '../../../core/http.js';
import { collectSource, NotCollectableError, registerConnector } from '../../connectors/registry.js';
import type { CollectedItem, Connector, ConnectorSource } from '../../connectors/types.js';
import { defineJob } from '../../jobs/registry.js';
import { PermanentJobError } from '../../jobs/queue.js';
import { collectable } from '../../sources/vocab.js';
import { createRecord } from '../../observatory/store.js';
import { quoteFound, sourceText } from '../../observatory/quote-check.js';
import { observatory as scaffold } from '../../observatory/registry.js';
import { publicationPort } from './publications-port.js';
import { PUBLIC_OPINION_AI, SOCIOECONOMIC_EVIDENCE, SOCIOECONOMIC_INDICATORS } from './definition.js';
import { EUROSTAT_SERIES, PEW_COUNTRIES, STUDIES, SURVEYS } from './curated.js';
import { codePublication, findingSentence, outcomeDescription, TOPIC_OUTCOME } from './rules.js';
import { EUROSTAT_API, EUROSTAT_SOURCE, SOCIO_DATASETS, STUDIES_SOURCE, SURVEYS_SOURCE } from './sources.js';

const by = (sourceId: string) => ({ name: `socioeconomic collection (${sourceId})`, kind: 'system' as const });
/** At most this many rule-coded evidence candidates a run (a person reviews each; the rest wait for the next run). */
export const EVIDENCE_MAX_PER_RUN = 40;

// ------------------------------------------------------------------ connectors
export const studiesConnector: Connector = {
  id: 'socio-key-studies', label: 'OpenAlex records of the curated key studies', family: 'api', methods: ['api_json'], rowGuard: false,
  appliesTo: (s: ConnectorSource) => s.id === STUDIES_SOURCE,
  async collect(_src, ctx) {
    const items: CollectedItem[] = [], notes: string[] = [];
    for (const s of STUDIES) {
      const res = await ctx.http.request(`https://api.openalex.org/works/${s.openalex}`, { accept: 'application/json' });
      if (!res.ok) { notes.push(`${s.openalex}: HTTP ${res.status}`); continue; }
      let w: any;
      try { w = JSON.parse(res.body.toString('utf8')); } catch { notes.push(`${s.openalex}: not JSON`); continue; }
      items.push({ url: `https://openalex.org/${s.openalex}`, title: w.title ?? w.display_name ?? null, published: w.publication_date ?? null, key: `study:${s.openalex}`, fields: { work: w } });
    }
    return { items, documents: [], notes };
  },
};
registerConnector(studiesConnector);

/** JSON-stat 2.0 (Eurostat) → one series per geography: periods, values and flags as published. */
export function readJsonStat(d: any): { updated: string | null; label: string | null; dims: Record<string, Record<string, string>>; series: { geo: string; geoLabel: string; periods: string[]; values: string[]; flags: string[] }[] } {
  const ids: string[] = d.id ?? [], size: number[] = d.size ?? [];
  const idx = (dim: string) => d.dimension?.[dim]?.category?.index ?? {};
  const lab = (dim: string) => d.dimension?.[dim]?.category?.label ?? {};
  const stride = ids.map((_, i) => size.slice(i + 1).reduce((a, b) => a * b, 1));
  const geoCodes = Object.keys(idx('geo')).sort((a, b) => idx('geo')[a] - idx('geo')[b]);
  const times = Object.keys(idx('time')).sort((a, b) => idx('time')[a] - idx('time')[b]);
  const series = geoCodes.map((g) => {
    const values: string[] = [], flags: string[] = [];
    for (const t of times) {
      let flat = 0;
      ids.forEach((dim, i) => { flat += (dim === 'geo' ? idx('geo')[g] : dim === 'time' ? idx('time')[t] : 0) * stride[i]!; });
      const v = d.value?.[String(flat)] ?? (Array.isArray(d.value) ? d.value[flat] : undefined);
      values.push(v == null ? ':' : String(v));
      flags.push(String(d.status?.[String(flat)] ?? ''));
    }
    return { geo: g, geoLabel: lab('geo')[g] ?? g, periods: times, values, flags };
  });
  const dims = Object.fromEntries(ids.map((k) => [k, lab(k)]));
  return { updated: d.updated ?? null, label: d.label ?? null, dims, series };
}
export const eurostatConnector: Connector = {
  id: 'eurostat-ai-series', label: 'Eurostat dissemination API: the official AI series (JSON-stat)', family: 'api', methods: ['api_json'], rowGuard: false,
  appliesTo: (s: ConnectorSource) => s.id === EUROSTAT_SOURCE,
  async collect(_src, ctx) {
    const items: CollectedItem[] = [], notes: string[] = [];
    for (const s of EUROSTAT_SERIES) {
      const url = `${EUROSTAT_API}${s.dataset}?format=JSON&lang=EN&${new URLSearchParams(s.filters).toString()}`;
      const res = await ctx.http.request(url, { accept: 'application/json', maxBytes: 10_000_000 });
      if (!res.ok) { notes.push(`${s.key}: HTTP ${res.status}`); continue; }
      let d: any;
      try { d = JSON.parse(res.body.toString('utf8')); } catch { notes.push(`${s.key}: not JSON`); continue; }
      const js = readJsonStat(d);
      const kept = js.series.filter((x) => (/^[A-Z]{2}$/.test(x.geo) && x.geo !== 'EA') || x.geo === 'EU27_2020');
      notes.push(`${s.key} (${s.dataset}, updated ${js.updated}): ${kept.length} geographies kept of ${js.series.length} (euro-area and older aggregates left out)`);
      for (const x of kept) items.push({ url, title: `${s.label} — ${x.geoLabel}`, published: js.updated, key: `eurostat:${s.key}:${x.geo}`, fields: { series: s, js: { updated: js.updated, dims: js.dims }, row: x } });
    }
    return { items, documents: [], notes };
  },
};
registerConnector(eurostatConnector);

/** One question's table of a Pew topline (text extracted from the PDF): the country labels and the rows of values,
 *  paired one to one in the order printed. Null when the table does not read cleanly. */
export function toplineTable(text: string, anchor: string, columns: number): { label: string; period: string; values: string[]; row: string }[] | null {
  const lines = text.split(/\n/).map((l) => l.replace(/\s+/g, ' ').trim());
  // the line where the question's words end (they may run over several lines)
  const at = lines.findIndex((_, i) => !!quoteFound(lines.slice(Math.max(0, i - 4), i + 1).join(' '), anchor));
  if (at < 0) return null;
  const LABEL = /^(.+?) ((?:Spring|Summer|Fall|Autumn|Winter|January|February|March|April|May|June|July|August|September|October|November|December), \d{4})$/;
  let i = at + 1;
  while (i < lines.length && !LABEL.test(lines[i]!)) { i++; if (i - at > 12) return null; }
  const labels: { label: string; period: string }[] = [];
  while (i < lines.length && LABEL.test(lines[i]!)) { const m = LABEL.exec(lines[i]!)!; labels.push({ label: m[1]!, period: m[2]! }); i++; }
  const rows: string[][] = [];
  while (i < lines.length && rows.length < labels.length) {
    const l = lines[i]!;
    // a row of values; the PDF may run the page footer ("PEW RESEARCH CENTER …") into the last row, so only the leading numbers count
    const m = /^(\d+(?: \d+)*)(?:[A-Z][A-Za-z].*)?$/.exec(l);
    if (m) { const v = m[1]!.split(' '); if (v.length !== columns) return null; rows.push(v); }
    else if (l && rows.length) break;
    i++;
  }
  if (!labels.length || rows.length !== labels.length) return null;
  return labels.map((x, k) => ({ ...x, values: rows[k]!, row: `${x.label} ${x.period} ${rows[k]!.join(' ')}` }));
}
export const toplinesConnector: Connector = {
  id: 'survey-toplines', label: 'Published survey toplines (curated): each question read table by table', family: 'html', methods: ['html_listing'], rowGuard: false,
  appliesTo: (s: ConnectorSource) => s.id === SURVEYS_SOURCE,
  async collect(_src, ctx) {
    const items: CollectedItem[] = [], notes: string[] = [];
    for (const sv of SURVEYS) {
      const report = await sourceText(ctx.http, sv.report_url);
      const fieldwork = sv.fieldwork.filter((f) => report.ok && quoteFound(report.text, f.quote));
      if (fieldwork.length < sv.fieldwork.length) notes.push(`${sv.key}: ${sv.fieldwork.length - fieldwork.length} fieldwork statement(s) not found on the report page; the results are proposed without fieldwork dates`);
      const t = await sourceText(ctx.http, sv.url);
      if (!t.ok) { notes.push(`${sv.key}: ${t.error}`); continue; }
      for (const q of sv.questions) {
        const table = toplineTable(t.text, q.anchor, q.columns.length);
        if (!table) { notes.push(`${sv.key} ${q.key}: the table does not read cleanly (the topline changed: a person checks it)`); continue; }
        for (const r of table) for (const col of q.keep) {
          const ci = q.columns.indexOf(col);
          items.push({ url: sv.url, title: `${r.label} — ${col}`, published: sv.published_on, key: `${q.key}:${r.label}:${col}`,
            fields: { survey: sv, question: q, row: r, column: col, value: r.values[ci], fieldwork: fieldwork.find((f) => (r.label === 'U.S.' ? f.countries === 'US' : f.countries === 'others')) ?? null } });
        }
        notes.push(`${sv.key} ${q.key}: ${table.length} countries read`);
      }
    }
    return { items, documents: [], notes };
  },
};
registerConnector(toplinesConnector);

// ------------------------------------------------------------------ candidates
export type SocioStats = { source_id: string; ok: boolean; error: string | null; error_class: string | null; items: number; matched: number; created: number; existing: number;
  skipped: Record<string, number>; refused: number; publications_created?: number; notes: string[] };
const skip = (s: SocioStats, why: string) => { s.skipped[why] = (s.skipped[why] ?? 0) + 1; };
async function create(db: Db, def: any, input: any, sourceId: string, stats: SocioStats) {
  try { const r = await createRecord(db, def, input, by(sourceId)); if (r.created) stats.created++; else stats.existing++; return r; }
  catch (e) { stats.refused++; stats.notes.push(`refused ${input.key}: ${(e as Error).message.slice(0, 200)}`); return null; }
}
/** The Research Publications record of an OpenAlex work (by DOI, arXiv id or OpenAlex id). */
async function publicationOf(db: Db, f: { doi: string | null; arxiv_id: string | null; openalex_id: string | null }) {
  return (await db.query<{ id: string }>(`SELECT t.id FROM rp_publications t JOIN obs_records o ON o.id = t.id WHERE o.state <> 'rejected' AND (($1::text IS NOT NULL AND lower(t.doi) = lower($1))
    OR ($2::text IS NOT NULL AND regexp_replace(t.arxiv_id, 'v\\d+$', '') = $2) OR ($3::text IS NOT NULL AND t.openalex_id = $3)) ORDER BY (o.state = 'published') DESC LIMIT 1`,
    [f.doi, f.arxiv_id?.replace(/v\d+$/, '') ?? null, f.openalex_id])).rows[0]?.id ?? null;
}

const OPEN_LICENCE = /^(cc-by|cc-by-sa|cc0|public-domain)\b/i;
async function evidenceCandidate(db: Db, sourceId: string, stats: SocioStats, pubId: string, p: { title: string; abstract: string | null; abstract_licence: string | null; doi: string | null; url: string | null },
  c: { method: string; outcomes: string[]; countries: string[]; sectors: string[]; sample: string | null; quote: string | null; outcome: string | null; basis: string; review: string;
    first?: { on: string; url?: string; basis: string } | null }) {
  const licensed = !!p.abstract && !!p.abstract_licence && OPEN_LICENCE.test(p.abstract_licence);
  const quote = licensed && c.quote && quoteFound(p.abstract!, c.quote) ? c.quote : null;
  const finding = quote ?? c.outcome ?? outcomeDescription(c.method, c.outcomes);
  return create(db, SOCIOECONOMIC_EVIDENCE, { key: `evidence:${pubId}`, origin: `collector:${sourceId}`, origin_ref: p.url,
    fields: { title: p.title.slice(0, 600), country: c.countries.length === 1 && c.countries[0] !== 'XX' ? c.countries[0] : null, publication_id: pubId, method: c.method, outcomes: c.outcomes,
      study_countries: c.countries, sectors: c.sectors, sample_stated: c.sample, finding, finding_basis: quote ? 'abstract_quote' : 'outcome_description', finding_source_url: p.url,
      first_public_on: c.first?.on ?? null, first_public_url: c.first?.url ?? null, first_public_basis: c.first?.basis ?? null,
      selection_basis: c.basis, review_note: c.review },
    sources: [{ url: p.url ?? `https://aipolicy.ai/observatories/ai-research/?q=${encodeURIComponent(pubId)}`, title: p.title.slice(0, 500), source_type: 'research_record', role: 'establishes_status', origin: `collector:${sourceId}`,
      quote: quote ?? null, supports: quote ? 'the finding, quoted from the abstract (licence allows reuse)' : 'the study' }] }, sourceId, stats);
}

/** Turn collected items into candidates (also used by the tests with items in hand). */
export async function socioCandidatesFromItems(db: Db, sourceId: string, items: CollectedItem[], stats: SocioStats) {
  if (sourceId === STUDIES_SOURCE) {
    // (1) curated key studies: hold the publication in Research Publications (its own path), then code it
    const pubStats = { source_id: 'int-openalex-api', ok: true, error: null, error_class: null, items: 0, kept: 0, created: 0, existing: 0, skipped_no_topic: 0, documents: 0, entities_created: 0, notes: [] as string[] };
    for (const it of items) {
      const s = STUDIES.find((x) => `study:${x.openalex}` === it.key);
      const f = s ? publicationPort().fromOpenAlex((it.fields as any)?.work, `curated key study (socioeconomic evidence, ${s.openalex})`) : null;
      if (!s || !f) { skip(stats, 'OpenAlex record not readable'); continue; }
      let pubId = await publicationOf(db, f);
      if (!pubId) {
        // the Research Publications path admits a work only by its topic rules; a curated key study is admitted by the list
        await publicationPort().hold(db, 'int-openalex-api', [f], pubStats);
        pubId = await publicationOf(db, f);
        if (!pubId) {
          // no topic rule of the taxonomy matched the abstract: held under the curated list's own basis
          await createRecord(db, scaffold('research-publications')!, { key: f.doi ? `doi:${f.doi.toLowerCase()}` : `openalex:${f.openalex_id}`, origin: `collector:${sourceId}`, origin_ref: f.landing_url,
            fields: { title: f.title, authors: f.authors, affiliations: f.affiliations.map((a) => a.name), venue: f.venue, publication_type: f.publication_type, published_on: f.published_on, doi: f.doi, arxiv_id: f.arxiv_id,
              openalex_id: f.openalex_id, landing_url: f.landing_url, abstract: f.abstract, abstract_source_url: f.abstract_source_url, abstract_licence: f.abstract_licence, source_categories: f.source_categories,
              topics: s.outcomes.includes('education') ? ['education'] : s.outcomes.includes('employment') ? ['employment'] : ['productivity'], topics_basis: 'person', open_access: f.open_access, language: f.language,
              selection_basis: `curated key study of the AI Socioeconomic Impact Observatory (socioeconomic/curated.ts); topics from its curated coding`,
              review_note: 'A curated key study of the socioeconomic evidence tracker. Check the metadata against the publication\'s own record, then publish or reject.' },
            sources: [{ url: `https://openalex.org/${f.openalex_id}`, title: f.title, publisher: 'OpenAlex', source_type: 'bibliographic_index', role: 'supporting', date: f.published_on, origin: `collector:${sourceId}` },
              ...(f.doi ? [{ url: `https://doi.org/${f.doi}`, title: f.title, publisher: f.venue, source_type: 'publisher_record', role: 'establishes_status', date: f.published_on, origin: `collector:${sourceId}` }] : [])] },
            by(sourceId));
          pubId = await publicationOf(db, f);
        }
        if (pubId) stats.publications_created = (stats.publications_created ?? 0) + 1;
      }
      if (!pubId) { skip(stats, 'publication could not be held'); continue; }
      stats.matched++;
      await evidenceCandidate(db, sourceId, stats, pubId, { title: f.title, abstract: f.abstract, abstract_licence: f.abstract_licence, doi: f.doi, url: f.doi ? `https://doi.org/${f.doi}` : f.landing_url },
        { method: s.method, outcomes: s.outcomes, countries: s.countries, sectors: s.sectors, sample: s.sample ?? null, quote: s.quote ?? null, outcome: s.outcome, first: s.first ?? null,
          basis: `curated key study (socioeconomic/curated.ts ${s.openalex})`, review: `${s.flag ? `PERSON TO CONFIRM: ${s.flag} ` : ''}Curated key study. Check the method, outcomes, countries and sample against the paper (${f.doi ? `https://doi.org/${f.doi}` : f.landing_url}); add the countries the abstract does not state.` });
    }
    // (2) the written evidence rules over every Research Publications record not coded yet
    const pubs = (await db.query<any>(`SELECT o.id, o.title, t.abstract, t.abstract_licence, t.doi, t.topics, coalesce(t.landing_url, CASE WHEN t.doi IS NOT NULL THEN 'https://doi.org/' || t.doi END) AS url
      FROM obs_records o JOIN rp_publications t ON t.id = o.id WHERE o.dataset = 'research-publications' AND o.state IN ('candidate','in_review','published')
        AND NOT EXISTS (SELECT 1 FROM sev_studies s JOIN obs_records so ON so.id = s.id WHERE s.publication_id = o.id AND so.state <> 'rejected')
        AND NOT EXISTS (SELECT 1 FROM obs_records e WHERE e.dataset = 'socioeconomic-evidence' AND e.key = 'evidence:' || o.id)
      ORDER BY o.created_at DESC, o.id LIMIT 2000`)).rows;
    let coded = 0;
    for (const p of pubs) {
      const topicOutcomes = (p.topics ?? []).map((x: string) => TOPIC_OUTCOME[x]).filter(Boolean);
      const r = codePublication({ title: p.title, abstract: p.abstract, doi: p.doi, topics: p.topics ?? [] });
      if (!r.coding) { skip(stats, `rule: ${r.reason}`); continue; }
      if (!topicOutcomes.length && !r.coding.outcomes.some((o) => ['employment', 'productivity', 'wages', 'education', 'public_services', 'welfare'].includes(o))) { skip(stats, 'rule: no socioeconomic outcome'); continue; }
      if (coded >= EVIDENCE_MAX_PER_RUN) { skip(stats, 'over the monthly cap'); continue; }
      coded++; stats.matched++;
      const licensed = !!p.abstract && !!p.abstract_licence && OPEN_LICENCE.test(p.abstract_licence);
      await evidenceCandidate(db, sourceId, stats, p.id, { title: p.title, abstract: p.abstract, abstract_licence: p.abstract_licence, doi: p.doi, url: p.url },
        { ...r.coding, sectors: [], quote: licensed ? findingSentence(p.abstract) : null, outcome: null, basis: `written evidence rules (rules.ts): ${r.coding.matched}`.slice(0, 1000),
          review: 'Coded by the written evidence rules from the abstract. Check that it is an empirical study of AI, then the method, outcomes, countries, sectors and sample against the paper; reject it otherwise.' });
    }
    return;
  }
  if (sourceId === EUROSTAT_SOURCE) {
    for (const it of items) {
      const f = it.fields as any;
      if (!f?.row || !f.js?.updated) continue;
      const s = f.series, row = f.row, release = String(f.js.updated).slice(0, 10);
      if (!row.values.some((v: string) => v !== ':')) { skip(stats, 'no published value'); continue; }
      stats.matched++;
      const indicator = Object.values(f.js.dims.indic_is ?? {})[0] as string ?? s.label;
      const unit = Object.values(f.js.dims.unit ?? {})[0] as string ?? '';
      const extra = ['size_emp', 'ind_type', 'nace_r2'].map((k) => Object.values(f.js.dims[k] ?? {})[0]).filter(Boolean).join('; ');
      await create(db, SOCIOECONOMIC_INDICATORS, { key: `eurostat:${s.dataset}:${s.key}:${row.geo}:${release}`, origin: `collector:${EUROSTAT_SOURCE}`, origin_ref: it.url,
        fields: { title: `${s.label} — ${row.geoLabel}`.slice(0, 400), country: /^[A-Z]{2}$/.test(row.geo) ? (row.geo === 'EL' ? 'GR' : row.geo === 'UK' ? 'GB' : row.geo) : 'EU',
          producer: 'Eurostat', dataset_code: s.dataset, series_key: `${s.dataset}:${s.key}:${row.geo}`, indicator_label: `${indicator}${extra ? ` (${extra})` : ''}`.slice(0, 600), unit,
          geo_code: row.geo, geo_label: row.geoLabel, periods: row.periods, obs_values: row.values, obs_flags: row.periods.map((pd: string, i: number) => (row.flags[i] ? `${pd}:${row.flags[i]}` : null)).filter(Boolean), release_date: release, source_url: it.url,
          table_url: `https://ec.europa.eu/eurostat/databrowser/view/${s.dataset}/default/table`, licence_stated: 'CC BY 4.0 (Eurostat reuse policy)',
          selection_basis: `EUROSTAT_SERIES ${s.key}; release ${release}`,
          review_note: `Eurostat ${s.dataset} (${s.key}), ${row.geoLabel}, release ${release}. Compare one value with the producer's table (${`https://ec.europa.eu/eurostat/databrowser/view/${s.dataset}/default/table`}) and publish.` },
        sources: [{ url: it.url, title: `Eurostat ${s.dataset}: ${s.label}`, publisher: 'Eurostat', source_type: 'statistical_api', role: 'establishes_status', date: release, source_id: EUROSTAT_SOURCE, origin: `collector:${EUROSTAT_SOURCE}`, supports: 'the values as published' }] },
        sourceId, stats);
    }
    return;
  }
  if (sourceId === SURVEYS_SOURCE) {
    for (const it of items) {
      const f = it.fields as any;
      if (!f?.row || f.value == null) continue;
      const iso = PEW_COUNTRIES[f.row.label];
      if (!iso) { skip(stats, `country label not in the list (${f.row.label})`); continue; }
      stats.matched++;
      const fw = f.fieldwork;
      await create(db, PUBLIC_OPINION_AI, { key: `survey:${f.question.key}:${iso}:${f.column}`, origin: `collector:${sourceId}`, origin_ref: f.survey.url,
        fields: { title: `${f.survey.organisation} ${f.survey.published_on.slice(0, 4)} — ${f.row.label} — ${f.column}`.slice(0, 400), country: iso, survey: f.survey.survey, organisation: f.survey.organisation,
          question_key: f.question.key, question_wording: f.question.wording, answer: f.column, field_start: fw?.start ?? null, field_end: fw?.end ?? null, published_on: f.survey.published_on,
          sample_stated: fw?.sample ?? `National sample (${f.row.period}; see the organisation's methodology)`, result_value: Number(f.value), result_text: `${f.value}%`, source_url: f.survey.url, source_quote: f.row.row,
          selection_basis: `curated survey ${f.survey.key}, question ${f.question.key}; table read from the topline`,
          review_note: `Open the topline (${f.survey.url}), find the question and the row "${f.row.row}", and check the value ${f.value} under "${f.column}".` },
        sources: [{ url: f.survey.url, title: `${f.survey.survey}: topline`, publisher: f.survey.organisation, source_type: 'survey_report', role: 'establishes_status', date: f.survey.published_on, source_id: sourceId, origin: `collector:${sourceId}`, quote: f.row.row, supports: 'the result as published' },
          { url: f.survey.report_url, title: 'Report', publisher: f.survey.organisation, source_type: 'survey_report', role: 'supporting', date: f.survey.published_on, origin: `collector:${sourceId}`, ...(fw ? { quote: fw.quote, supports: 'fieldwork and sample' } : {}) }] },
        sourceId, stats);
    }
  }
}

export async function collectSocio(db: Db, sourceId: string, o: { fetcher?: Fetcher; jobId?: number | null } = {}): Promise<SocioStats> {
  const link = (await db.query<any>(`SELECT bool_or(l.collect) AS collect, min(s.access) AS access FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id
    WHERE l.dataset = ANY($2::text[]) AND l.source_id = $1`, [sourceId, [...SOCIO_DATASETS]])).rows[0];
  if (!link || link.collect == null) throw new NotCollectableError(`${sourceId} is not a source of the AI Socioeconomic trackers`);
  if (!link.collect) throw new NotCollectableError(`${sourceId} is read by a person for the AI Socioeconomic trackers (collection is off)`);
  if (!collectable(link.access)) throw new NotCollectableError(`${sourceId}: only free public sources are collected`);
  const r = await collectSource(db, sourceId, { fetcher: o.fetcher, jobId: o.jobId ?? null, actor: 'socioeconomic collection', keepItems: true });
  const stats: SocioStats = { source_id: sourceId, ok: r.ok, error: r.error ?? null, error_class: r.error_class ?? null, items: r.items, matched: 0, created: 0, existing: 0, skipped: {}, refused: 0, notes: r.notes };
  if (!r.ok) return stats;
  await socioCandidatesFromItems(db, sourceId, r.all ?? [], stats);
  return stats;
}

export const SOCIO_COLLECT = defineJob<z.ZodObject<{ source_id: z.ZodString }>, { fetcher?: Fetcher }>({
  type: 'socioeconomic_collect_source', label: 'AI Socioeconomic Impact trackers: collect one source into the review queue (candidates only; monthly cycle)', queue: 'collect', dataset: 'socioeconomic-evidence', area: 'observatories', class: 'A',
  payload: z.object({ source_id: z.string().min(1).max(200) }), leaseMinutes: 30, maxAttempts: 3, priority: 7,
  idempotencyKey: (p) => `socioeconomic-collect:${p.source_id}:${new Date().toISOString().slice(0, 7)}`,
  concurrencyKey: (p) => `source:${p.source_id}`,
  run: async (ctx, p) => {
    let r;
    try { r = await collectSocio(ctx.db, p.source_id, { fetcher: ctx.deps?.fetcher, jobId: ctx.job.id }); }
    catch (e) { if (e instanceof NotCollectableError) throw new PermanentJobError(e.message, 'validation'); throw e; }
    await ctx.log(r.ok ? 'info' : 'warn', r.ok ? `${r.items} items, ${r.matched} matched, ${r.created} new candidates` : `${r.error_class}: ${r.error}`);
    if (!r.ok && ['network', 'http_5xx'].includes(r.error_class ?? '')) throw Object.assign(new Error(r.error ?? 'collection failed'), { errorClass: r.error_class });
    return r;
  },
});
export { SOCIO_DATASETS };
