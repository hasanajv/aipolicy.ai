// The verification store (technical backbone review of 1 Dec 2026, §5; migration 360): campaigns and append-only verdicts,
// a deterministic sampler, metrics with a Wilson interval, and the importer for the verdict files of 1 Dec 2026
// (api/data/verification/2026-12-01, copied unchanged from the independent Fable 5.2 checks).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Db } from '../../db.js';

export const VERDICTS = ['confirmed', 'corrected', 'not_found', 'contradicted', 'unreachable', 'out_of_scope', 'needs_person'] as const;
export type Verdict = (typeof VERDICTS)[number];
export type CampaignKind = 'first_release' | 'monthly_sample' | 'recheck' | 'precision_sample';
export interface CampaignInput { targetId: string; kind: CampaignKind; checker: string; ruleVersion?: string | null; sampler?: string; n?: number; seed?: string | null;
  checkedAt?: string | Date; sourceFile?: string | null; sourceSha256?: string | null; note?: string | null; createdBy: string; costUsd?: number | null }
export interface VerdictInput { pid?: string | null; subjectRef: string; field: string; verdict: Verdict; firstVerdict?: string | null; rechecked?: boolean; expected?: string | null; found?: string | null;
  sourceUrl?: string | null; quoteFound?: boolean | null; quoteOffset?: number | null; documentSha256?: string | null; retrievedAt?: string | null; note?: string | null; raw?: unknown }

/**
 * A deterministic sample: the same ids, n and seed always give the same items (sha256 of seed and id, ascending).
 * n >= ids.length returns every id (sorted the same way).
 */
export function drawSample<T extends string>(ids: readonly T[], n: number, seed: string): T[] {
  const key = (id: string) => crypto.createHash('sha256').update(`${seed}\u0000${id}`).digest('hex');
  return [...new Set(ids)].map((id) => [key(id), id] as const).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).slice(0, Math.max(0, n)).map(([, id]) => id);
}

/** Wilson score interval for k successes out of n (z = 1.96). */
export function wilson(k: number, n: number, z = 1.96): { p: number | null; low: number | null; high: number | null } {
  if (n <= 0) return { p: null, low: null, high: null };
  const p = k / n, z2 = z * z, den = 1 + z2 / n, mid = p + z2 / (2 * n), half = z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n);
  return { p, low: (mid - half) / den, high: (mid + half) / den };
}

export async function createCampaign(db: Pick<Db, 'query'>, c: CampaignInput): Promise<number> {
  return (await db.query<{ id: number }>(`INSERT INTO aip_verify_campaigns (target_id, kind, rule_version, sampler, n, seed, checker, status, checked_at, source_file, source_sha256, note, created_by, cost_usd)
    VALUES ($1,$2,$3,$4,$5,$6,$7,'completed',$8,$9,$10,$11,$12,$13) RETURNING id::int AS id`,
    [c.targetId, c.kind, c.ruleVersion ?? null, c.sampler ?? 'all', c.n ?? 0, c.seed ?? null, c.checker, c.checkedAt ? new Date(c.checkedAt).toISOString() : new Date().toISOString(),
      c.sourceFile ?? null, c.sourceSha256 ?? null, c.note ?? null, c.createdBy, c.costUsd ?? null])).rows[0]!.id;
}

export async function addVerdicts(db: Pick<Db, 'query'>, campaignId: number, rows: VerdictInput[]): Promise<number[]> {
  const ids: number[] = [];
  for (const v of rows) {
    ids.push((await db.query<{ id: number }>(`INSERT INTO aip_verdicts (campaign_id, pid, subject_ref, field, verdict, first_verdict, rechecked, expected, found, source_url, quote_found, quote_offset, document_sha256, retrieved_at, note, raw)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb) RETURNING id::int AS id`,
      [campaignId, v.pid ?? null, v.subjectRef, v.field.slice(0, 500), v.verdict, v.firstVerdict ?? null, !!v.rechecked, v.expected ?? null, v.found ?? null, v.sourceUrl ?? null, v.quoteFound ?? null,
        v.quoteOffset ?? null, v.documentSha256 ?? null, v.retrievedAt ?? null, v.note ?? null, JSON.stringify(v.raw ?? {})])).rows[0]!.id);
  }
  await db.query(`UPDATE aip_verify_campaigns SET n = (SELECT count(DISTINCT subject_ref) FROM aip_verdicts WHERE campaign_id = $1) WHERE id = $1`, [campaignId]);
  return ids;
}

export interface Metrics { campaign_id: number; target_id: string; verdicts: number; decided: number; confirmed: number; needs_person: number; precision: number | null;
  precision_ci_low: number | null; precision_ci_high: number | null; quote_found_rate: number | null; reachability: number | null; min_precision: number | null; passes: boolean }
export async function campaignMetrics(db: Pick<Db, 'query'>, campaignId: number): Promise<Metrics | null> {
  const r = (await db.query<any>(`SELECT * FROM aip_quality_metrics WHERE campaign_id = $1`, [campaignId])).rows[0];
  if (!r) return null;
  const num = (x: unknown) => (x == null ? null : Number(x));
  return { ...r, campaign_id: Number(r.campaign_id), precision: num(r.precision), precision_ci_low: num(r.precision_ci_low), precision_ci_high: num(r.precision_ci_high),
    quote_found_rate: num(r.quote_found_rate), reachability: num(r.reachability), min_precision: num(r.min_precision) };
}

/** Every verdict of one item, newest last, with its campaign's check time. */
export async function verdictsOf(db: Pick<Db, 'query'>, pid: string) {
  return (await db.query<{ id: number; campaign_id: number; field: string; verdict: Verdict; rechecked: boolean; checked_at: string; target_id: string; kind: string; checker: string }>(
    `SELECT v.id::int AS id, v.campaign_id::int AS campaign_id, v.field, v.verdict, v.rechecked, c.checked_at, c.target_id, c.kind, c.checker
       FROM aip_verdicts v JOIN aip_verify_campaigns c ON c.id = v.campaign_id WHERE v.pid = $1 AND c.status = 'completed' ORDER BY c.checked_at, v.id`, [pid])).rows;
}

// ------------------------------------------------------------------ the importer for the files of 1 Dec 2026
const OBS_TRACKER_TARGET: Record<string, string> = {
  'security-incidents': 'ai-security-incidents', 'official-indicators': 'socioeconomic-indicators', 'commitments-vs-delivery': 'safety-commitments', 'risk-register': 'ai-risk-register',
  'public-opinion': 'public-opinion-ai', 'evidence-studies': 'socioeconomic-evidence', 'safety-frameworks': 'safety-frameworks', 'official-assessments': 'ai-risk-assessments',
  'public-investments': 'strategic-measures',
  // moved to Law & Standards by migration 355 (the dividing rule): the verdicts follow the item to its database
  'export-controls': 'law-and-standards', 'compute-thresholds': 'law-thresholds',
};
/** A checker's final verdict in the store's vocabulary. A "needs a person" whose first pass found the value wrong (or not
 *  found) is recorded as such: the item as stored was not confirmed. */
export function mapVerdict(final: string | undefined, first?: string | undefined): Verdict {
  const f = (final ?? first ?? '').toLowerCase();
  if (f === 'confirmed') return 'confirmed';
  if (f === 'needs_person') return first === 'wrong' ? 'contradicted' : first === 'unverifiable' ? 'not_found' : 'needs_person';
  if (f === 'wrong' || f === 'contradicted') return 'contradicted';
  if (f === 'unverifiable' || f === 'not_found') return 'not_found';
  if (f === 'corrected') return 'corrected';
  if (f === 'unreachable') return 'unreachable';
  if (f === 'out_of_scope' || f === 'removed') return 'out_of_scope';
  return 'needs_person';
}
const s = (v: unknown) => (v == null || v === '' ? null : String(v));

interface Group { targetId: string; rows: VerdictInput[] }
/** The reader of a manifest entry: its `reader` field, else its file name (the three files of the first import). */
const READERS: Record<string, string> = { 'matrix-cells.json': 'matrix-cells', 'frontier-findings.json': 'frontier-findings', 'observatories-findings.json': 'observatories-findings' };
export const readerOf = (entry: { file: string; reader?: string }) => entry.reader ?? READERS[entry.file] ?? entry.file;
function groupsOf(file: string, data: any[]): Group[] {
  const by = new Map<string, VerdictInput[]>();
  const put = (t: string, v: VerdictInput) => { if (!by.has(t)) by.set(t, []); by.get(t)!.push(v); };
  if (file === 'matrix-cells') {
    for (const c of data) {
      // batch 1–2 files name the provision `provision_key`; the blind check of batch 3 names it `provision` and gives a
      // `final_verdict` (a blind value may differ from the coder's and still be confirmed as defensible)
      const ref = `${c.law}/${c.provision_key ?? c.provision}`;
      const verdict: Verdict = c.final_verdict ? mapVerdict(c.final_verdict) : c.agree === true ? 'confirmed' : c.issue === 'needs_person' || c.needs_person ? 'needs_person' : 'contradicted';
      put('law-provision-matrix', { pid: `lpm:${ref}`, subjectRef: ref, field: c.task ? `value, article and quotation (task ${c.task}${c.kind ? `: ${c.kind}` : ''})` : 'value, article and quotation', verdict,
        firstVerdict: c.first_check ? String(c.first_check.agree ?? c.first_check) : c.final_verdict ? String(c.agree) : null,
        rechecked: !!c.rechecked || c.task === 'B' || c.task === 'patch-1-2', expected: s(c.coder_value), found: s(c.your_value), quoteFound: c.quote_supports ?? c.quote_inside ?? null, note: s(c.note ?? c.issue), raw: c });
    }
  } else if (file === 'frontier-findings') {
    for (const f of data) {
      const target = String(f.file).includes('compute-backfill') ? 'observatory-developments' : 'ai-models';
      put(target, { pid: null, subjectRef: String(f.item_id_or_name), field: String(f.field), verdict: mapVerdict(f.final_verdict, f.verdict), firstVerdict: s(f.verdict), rechecked: !!f.rechecked,
        expected: s(f.stored_value), found: s(f.verified_value), sourceUrl: s(f.source_url), quoteFound: /Quote found/i.test(String(f.note ?? '')) ? true : null, note: s(f.note), raw: f });
    }
  } else if (file === 'observatories-findings') {
    for (const f of data) {
      const target = OBS_TRACKER_TARGET[String(f.tracker)];
      if (!target) throw new Error(`verification import: unknown tracker ${f.tracker}`);
      put(target, { pid: s(f.item_id), subjectRef: String(f.item_id), field: String(f.field), verdict: mapVerdict(f.final_verdict, f.verdict), firstVerdict: s(f.verdict), rechecked: !!f.rechecked,
        expected: s(f.stored), found: s(f.verified), sourceUrl: s(f.source_url), note: [s(f.note), s(f.final_note)].filter(Boolean).join(' — ') || null, raw: f });
    }
  } else throw new Error(`verification import: no reader for ${file}`);
  return [...by.entries()].map(([targetId, rows]) => ({ targetId, rows }));
}

/** URL as compared between a verdict and a record: scheme, "www.", a trailing slash and the fragment do not count. */
export const sameUrlKey = (u: string | null | undefined) => (u ?? '').trim().replace(/#.*$/, '').replace(/^https?:\/\/(www\.)?/i, '').replace(/\/+$/, '').toLowerCase();
const md5hex = (x: string) => crypto.createHash('md5').update(x).digest('hex').toUpperCase();

/**
 * Resolves the platform item each verdict is about, BY STABLE KEYS, never by a scratch database's row ids:
 *   * observatory items: the public id is a pure function of (dataset, origin key) (observatory/store.ts recordIdFor:
 *     prefix + md5("<dataset>|<key>")), so the checker's item id names the origin key; it is kept as the pid and the
 *     first-release job also requires the verdict's source address among the item's sources;
 *   * Frontier backfill entries (the checker gave names): the record of that dataset whose title is the name AND whose
 *     sources include the verdict's address (title alone only when it is unique and the verdict has no address);
 *   * compute thresholds and export controls that moved to Law & Standards (migration 355): the move ledger where the
 *     move happened on this database, otherwise the governance feed's own stable key (`measure:<key>` → threshold value
 *     origin_key `curated:<key>`; `fr:<number>` / `measure:<key>` → the intake proposal's feed_key).
 * A verdict that matches nothing keeps a null pid (it is stored, and approves nothing). raw.matched_by says how it matched.
 */
async function resolvePids(db: Pick<Db, 'query'>, g: Group) {
  const mark = (v: VerdictInput, how: string) => { v.raw = { ...(v.raw as object ?? {}), matched_by: how }; };
  if (g.targetId === 'law-thresholds' || g.targetId === 'law-and-standards') {
    // stable keys of the strategic-measures items the checker saw: GM-<md5 prefix of "strategic-measures|<key>">
    const keys = new Map<string, string>();
    const { CURATED_MEASURES } = await import('../datasets/strategic-measures/curated.js');
    for (const m of CURATED_MEASURES) keys.set(`GM-${md5hex(`strategic-measures|measure:${m.key}`).slice(0, 8)}`, `measure:${m.key}`);
    const props = (await db.query<{ id: string; fk: string | null; fr: string | null }>(`SELECT id::text AS id, extras->>'feed_key' AS fk, extras->>'fr_document_number' AS fr FROM intel_proposals WHERE action = 'create' AND extras ? 'feed_key'`)).rows;
    for (const p of props) if (p.fr) keys.set(`GM-${md5hex(`strategic-measures|fr:${p.fr}`).slice(0, 8)}`, `fr:${p.fr}`);
    for (const v of g.rows) {
      const moved = (await db.query<{ t: string | null; p: string | null; r: string | null }>(`SELECT threshold_id::text AS t, proposal_id::text AS p, record_id::text AS r FROM lsg_moves WHERE obs_id = $1`, [v.subjectRef]).catch(() => ({ rows: [] as any[] }))).rows[0];
      const key = keys.get(v.subjectRef);
      if (g.targetId === 'law-thresholds') {
        if (moved?.t) { v.pid = `TV-${moved.t}`; mark(v, 'lsg_moves'); continue; }
        if (key?.startsWith('measure:')) {
          const tv = (await db.query<{ id: string }>(`SELECT id::text AS id FROM lpm_threshold_values WHERE origin_key = $1`, [`curated:${key.slice(8)}`])).rows[0];
          if (tv) { v.pid = `TV-${tv.id}`; mark(v, `origin_key curated:${key.slice(8)}`); continue; }
        }
      } else {
        if (moved?.p || moved?.r) { v.pid = moved.p ? `proposal:${moved.p}` : `record:${moved.r}`; mark(v, 'lsg_moves'); continue; }
        if (key) {
          const fk = key.startsWith('measure:') ? `curated:${key.slice(8)}` : key;
          const p = props.find((x) => x.fk === fk);
          if (p) { v.pid = `proposal:${p.id}`; mark(v, `feed_key ${fk}`); continue; }
        }
      }
      v.pid = null; mark(v, 'unmatched');
    }
  }
  if (g.targetId === 'ai-models' || g.targetId === 'observatory-developments') {
    // The checker named Frontier entries ("#3 Anthropic — Claude Opus 4 and Claude Sonnet 4", "Gemini 4 Carbon"); records are
    // titled "<model> (<developer>)" and compute items by developer and date. Stable keys here: the source address the
    // checker read, narrowed by the model names; one finding that names several releases is stored once per release.
    const recs = (await db.query<{ id: string; title: string; urls: string[] }>(`SELECT o.id, o.title, coalesce(array_agg(s.url) FILTER (WHERE s.url IS NOT NULL), '{}') AS urls
        FROM obs_records o LEFT JOIN obs_sources s ON s.record_id = o.id WHERE o.dataset = $1 GROUP BY o.id`, [g.targetId])).rows;
    const extra: VerdictInput[] = [];
    for (const v of g.rows) {
      const name = v.subjectRef.replace(/^#\d+\s+/, '').trim();
      const model = name.split(' — ').slice(1).join(' — ').trim() || name;
      const names = model.split(/,\s+|\s+and\s+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
      const titled = recs.filter((r) => { const t = r.title.toLowerCase(); return names.some((n) => t === n || t.startsWith(`${n} (`)); });
      const url = sameUrlKey(v.sourceUrl);
      const hasUrl = (r: { urls: string[] }) => r.urls.some((u) => sameUrlKey(u) === url);
      let hit: { id: string }[] = [], how = 'unmatched';
      if (url && titled.some(hasUrl)) { hit = titled.filter(hasUrl); how = 'model name and source address'; }
      else if (url && !titled.length && recs.filter(hasUrl).length === 1) { hit = recs.filter(hasUrl); how = 'source address'; }
      else if (titled.length && titled.length <= names.length) { hit = titled; how = url ? 'model name (the source address is checked again at approval)' : 'model name'; }
      if (!hit.length) { v.pid = null; mark(v, titled.length ? 'ambiguous name' : 'unmatched'); continue; }
      v.pid = hit[0]!.id; mark(v, how);
      for (const h of hit.slice(1)) { const c: VerdictInput = { ...v, pid: h.id }; mark(c, `${how}; one finding naming ${hit.length} releases`); extra.push(c); }
    }
    g.rows.push(...extra);
  }
  if (SCAFFOLD_ID.test(g.targetId)) for (const v of g.rows) if (v.pid) mark(v, 'item id = md5(dataset|origin key)');
}
const SCAFFOLD_ID = /^(safety-|ai-risk-|ai-security-|socioeconomic-|public-opinion|strategic-measures)/;

/**
 * Imports every verdict file of a folder (its manifest.json lists them with their sha256): one first-release campaign per
 * file and target, its verdicts appended. Idempotent: a campaign already imported from the same file is skipped; a file
 * whose sha256 differs from the manifest is refused.
 */
export async function importVerdictFolder(db: Db, folder: string, o: { by: string; relativeTo?: string }) {
  const manifest = JSON.parse(fs.readFileSync(path.join(folder, 'manifest.json'), 'utf8')) as { campaign_date: string; checker: string;
    files: { file: string; sha256: string; reader?: string; kind?: CampaignKind; supersedes?: string; checked_at?: string; note?: string }[] };
  const rel = (f: string) => path.relative(o.relativeTo ?? path.resolve(folder, '../../..'), path.join(folder, f)).split(path.sep).join('/');
  const out: { file: string; target: string; campaign: number | null; verdicts: number; skipped?: string }[] = [];
  for (const entry of manifest.files) {
    const buf = fs.readFileSync(path.join(folder, entry.file));
    const sha = crypto.createHash('sha256').update(buf).digest('hex');
    if (sha !== entry.sha256) throw new Error(`verification import: ${entry.file} differs from its manifest (sha256)`);
    let data = JSON.parse(buf.toString('utf8')) as any[];
    // A re-check file lists every entry again; only the entries that differ from the file it supersedes are new verdicts.
    if (entry.supersedes) {
      const prev = JSON.parse(fs.readFileSync(path.join(folder, entry.supersedes), 'utf8')) as any[];
      const keyOf = (x: any) => JSON.stringify([x.law ?? x.tracker ?? x.file, x.provision_key ?? x.item_id ?? x.item_id_or_name, x.field ?? null]);
      const before = new Map(prev.map((x) => [keyOf(x), JSON.stringify(x)]));
      data = data.filter((x) => before.get(keyOf(x)) !== JSON.stringify(x));
    }
    for (const g of groupsOf(readerOf(entry), data)) {
      const done = (await db.query<{ id: number }>(`SELECT id::int AS id FROM aip_verify_campaigns WHERE source_file = $1 AND target_id = $2`, [rel(entry.file), g.targetId])).rows[0];
      if (done) { out.push({ file: entry.file, target: g.targetId, campaign: done.id, verdicts: 0, skipped: 'already imported' }); continue; }
      await resolvePids(db, g);
      const id = await db.transaction(async (tx) => {
        const c = await createCampaign(tx, { targetId: g.targetId, kind: entry.kind ?? 'first_release', checker: manifest.checker, sampler: 'all', checkedAt: entry.checked_at ?? `${manifest.campaign_date}T12:00:00Z`,
          sourceFile: rel(entry.file), sourceSha256: sha, note: entry.note ?? 'Imported from the independent check of 1 Dec 2026 (verdict file kept in the repository).', createdBy: o.by });
        await addVerdicts(tx, c, g.rows);
        return c;
      });
      out.push({ file: entry.file, target: g.targetId, campaign: id, verdicts: g.rows.length });
    }
  }
  return out;
}
