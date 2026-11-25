// The record-level corrections of the pre-publication accuracy audit of 26 November 2026 (every published record was
// compared with its sources by independent auditors). One declarative file per part, applied by idempotent functions:
// a second run changes nothing, and a fresh import (hub:publish-snapshot, the initial collections) calls the same
// functions, so it gives production exactly the state scripts/final-audit-fixes-2026-11-26.mts gives an existing database.
//
// Law & Standards (data/snapshot-2026-11/verification/accuracy-audit-2026-11-26.json):
//   records       field corrections, added and removed sources (each with the auditor's reason and evidence address)
//   merges        the same instrument published twice: the Hub's own merge (archived with a pointer, address forwards)
//   holds         records taken out of publication for the owner (state "awaiting verification", with the reason)
//   labels        the public verification label of every published record, set from THIS audit's result
//   institutions  names, type, website and sources
//   developments  follow by rule: a development of a record that is not published is not public; an editorial correction
//                 of a status is not a development; the one development of a published record mirrors the corrected
//                 record (headline, summary, date, address).
// SQL and the Hub's own functions only (rule R4); no AI, no network.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { mergeRecords, setRecordState, updateRecord } from '../intel/records.js';
import { recordVersion } from '../modules/publishing/versions.js';
import { addHold } from '../modules/publishing/holds.js';
import { observatory } from '../modules/observatory/registry.js';
import { applyCheckCorrections, loadRecord, withdrawForAudit } from '../modules/observatory/store.js';
import { templateSummary } from '../modules/observatory/template-summary.js';

export const AUDIT_BY = 'accuracy-audit-2026-11-26';
export const LAW_AUDIT_FILE = fileURLToPath(new URL('../../data/snapshot-2026-11/verification/accuracy-audit-2026-11-26.json', import.meta.url));
interface Ev { url: string; source_title?: string | null; publisher?: string | null; grade?: string | null; field?: string | null; quote?: string | null }
interface RecordFix { key: string; title: string; why: string; evidence: string; set: Record<string, unknown>; add_evidence: Ev[]; remove_evidence: string[]; development?: { category?: string; event_on?: string } }
interface InstitutionFix { country: string; name: string; why: string; evidence: string; set: Record<string, unknown>; add_evidence: Ev[]; remove_evidence: string[] }
export interface LawAudit { verified_on: string; records: RecordFix[]; merges: { drop: string; keep: string; reason: string; evidence: string }[]; holds: { key: string; title: string; reason: string; evidence: string }[];
  labels: Record<string, string>; institutions: InstitutionFix[] }
export const lawAudit = (file = LAW_AUDIT_FILE): LawAudit => JSON.parse(fs.readFileSync(file, 'utf8'));

export interface Change { dataset: string; id: string; title: string; field: string; from: unknown; to: unknown; evidence: string | null; why: string }
export interface AuditResult { changes: Change[]; held: { dataset: string; id: string; title: string; reason: string }[] }
type Log = (c: Change) => Promise<void> | void;
const VERIFIED = ['verified_primary', 'verified_multiple'];

const recordOf = async (db: Db, key: string) => (await db.query<any>(`SELECT r.* FROM intel_proposals p JOIN intel_records r ON r.id::text = p.target_id::text
  WHERE p.extras->'snapshot'->>'key' = $1 AND p.target_type = 'record' AND p.status = 'approved' AND r.deleted_at IS NULL ORDER BY p.decided_at DESC NULLS LAST LIMIT 1`, [key])).rows[0];

async function evidenceOps(db: Db, col: 'record_id' | 'institution_id', id: string, add: Ev[], remove: string[]) {
  const out: { field: string; from: unknown; to: unknown }[] = [];
  for (const e of add) {
    if ((await db.query(`SELECT 1 FROM intel_evidence WHERE ${col} = $1 AND url = $2 LIMIT 1`, [id, e.url])).rows.length) continue;
    await db.query(`INSERT INTO intel_evidence (${col}, field, quote, url, source_title, publisher, grade, retrieved_at, human_verified, verified_by) VALUES ($1,$2,$3,$4,$5,$6,$7,'2026-11-26T00:00:00Z',false,$8)`,
      [id, e.field ?? 'record', e.quote ?? null, e.url, e.source_title ?? null, e.publisher ?? null, e.grade ?? null, AUDIT_BY]);
    out.push({ field: 'source (added)', from: null, to: e.url });
  }
  for (const url of remove) {
    // a source is never removed when it would leave the item without any
    const others = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM intel_evidence WHERE ${col} = $1 AND url <> $2`, [id, url])).rows[0]!.n;
    const n = others ? (await db.query(`DELETE FROM intel_evidence WHERE ${col} = $1 AND url = $2 RETURNING id`, [id, url])).rows.length : 0;
    if (n) out.push({ field: 'source (removed)', from: url, to: null });
  }
  return out;
}

export async function applyLawAudit(db: Db, o: { log?: Log; audit?: LawAudit } = {}): Promise<AuditResult> {
  const a = o.audit ?? lawAudit();
  const res: AuditResult = { changes: [], held: [] };
  const say = async (c: Change) => { res.changes.push(c); await o.log?.(c); };
  const D = 'law-and-standards';

  // 1. record corrections
  for (const f of a.records) {
    const r = await recordOf(db, f.key);
    if (!r || r.merged_into) continue;
    const reason = `Accuracy audit 26 Nov 2026: ${f.why}`;
    const changes = Object.keys(f.set).length ? await updateRecord(db, r.id, f.set, { actor: AUDIT_BY, reason, correction: true }) : [];
    for (const c of changes) await say({ dataset: D, id: r.id, title: f.title, field: c.field, from: c.from, to: c.to, evidence: f.evidence, why: f.why });
    const ev = await evidenceOps(db, 'record_id', r.id, f.add_evidence, f.remove_evidence);
    if (ev.length) await recordVersion(db, 'intel_records', r.id, { by: AUDIT_BY, reason, origin: AUDIT_BY });
    for (const c of ev) await say({ dataset: D, id: r.id, title: f.title, ...c, evidence: f.evidence, why: f.why });
  }

  // 2. duplicates: the Hub's merge
  for (const m of a.merges) {
    const drop = await recordOf(db, m.drop), keep = await recordOf(db, m.keep);
    if (!drop || !keep || drop.merged_into || keep.merged_into || keep.state !== 'published' || drop.id === keep.id) continue;
    await db.transaction((tx) => mergeRecords(tx, keep.id, drop.id, AUDIT_BY, m.reason));
    await say({ dataset: D, id: drop.id, title: drop.title, field: 'merged_into', from: null, to: `${keep.id} (${keep.title})`, evidence: m.evidence, why: m.reason });
  }

  // 3. holds: out of publication, for the owner
  for (const h of a.holds) {
    const r = await recordOf(db, h.key);
    if (!r || r.state !== 'published') continue;
    await setRecordState(db, r.id, 'awaiting_verification', AUDIT_BY, h.reason);
    res.held.push({ dataset: D, id: r.id, title: r.title, reason: h.reason });
    await say({ dataset: D, id: r.id, title: r.title, field: 'state', from: 'published', to: 'awaiting_verification (held for the owner)', evidence: h.evidence, why: h.reason });
  }

  // 4. public verification labels, from this audit's result
  const at = `${a.verified_on}T00:00:00Z`;
  for (const [key, outcome] of Object.entries(a.labels)) {
    const r = await recordOf(db, key);
    if (!r || r.state !== 'published' || r.merged_into || r.verification_outcome === outcome) continue;
    await db.query(`UPDATE intel_records SET verification_outcome = $2, verification_at = $3, last_verified_at = CASE WHEN $4 THEN $3::timestamptz ELSE NULL END, verified_by = CASE WHEN $4 THEN $5 ELSE verified_by END, updated_at = now() WHERE id = $1`,
      [r.id, outcome, at, VERIFIED.includes(outcome), AUDIT_BY]);
    await recordVersion(db, 'intel_records', r.id, { by: AUDIT_BY, reason: 'Accuracy audit 26 Nov 2026: verification label set from the audit\'s result', origin: AUDIT_BY });
    await say({ dataset: D, id: r.id, title: r.title, field: 'verification_outcome', from: r.verification_outcome, to: outcome, evidence: null, why: 'label set from the result of the audit (which sources the auditor opened)' });
  }

  // 5. institutions
  for (const f of a.institutions) {
    const names = [f.name, f.set.name].filter((x): x is string => typeof x === 'string');
    const i = (await db.query<any>(`SELECT * FROM intel_institutions WHERE country = $1 AND name = ANY($2::text[]) AND deleted_at IS NULL ORDER BY (state = 'published') DESC, created_at LIMIT 1`, [f.country, names])).rows[0];
    if (!i) continue;
    const reason = `Accuracy audit 26 Nov 2026: ${f.why}`;
    const diff = Object.entries(f.set).filter(([k, v]) => (i[k] ?? null) !== (v ?? null));
    if (diff.length) await db.query(`UPDATE intel_institutions SET ${diff.map(([k], n) => `${k} = $${n + 2}`).join(', ')}, updated_at = now() WHERE id = $1`, [i.id, ...diff.map(([, v]) => v ?? null)]);
    const ev = await evidenceOps(db, 'institution_id', i.id, f.add_evidence, f.remove_evidence);
    if (diff.length || ev.length) await recordVersion(db, 'intel_institutions', i.id, { by: AUDIT_BY, reason, origin: AUDIT_BY });
    for (const [k, v] of diff) await say({ dataset: 'law-and-standards/institutions', id: i.id, title: `${f.country}: ${f.name}`, field: k, from: i[k] ?? null, to: v ?? null, evidence: f.evidence, why: f.why });
    for (const c of ev) await say({ dataset: 'law-and-standards/institutions', id: i.id, title: `${f.country}: ${f.name}`, ...c, evidence: f.evidence, why: f.why });
  }

  // 6. developments follow
  const DD = 'law-and-standards/developments';
  const off = async (rows: any[], why: string) => { for (const d of rows) { await db.query(`UPDATE intel_developments SET state = 'verified', published_at = NULL, last_checked_at = now() WHERE id = $1`, [d.id]);
    await say({ dataset: DD, id: d.id, title: d.headline, field: 'state', from: 'published', to: 'verified (not public)', evidence: null, why }); } };
  // 6a. an editorial correction of a status is not an event
  await off((await db.query<any>(`SELECT id, headline FROM intel_developments WHERE state = 'published' AND category = 'status_change' AND (verified_by LIKE 'Source repair%' OR verified_by = $1) ORDER BY id`, [AUDIT_BY])).rows,
    'a correction of the recorded status by a source check, shown as if it were an event');
  // 6b. a development whose record is not published is not public
  await off((await db.query<any>(`SELECT d.id, d.headline FROM intel_developments d JOIN intel_records r ON r.id = d.record_id WHERE d.state = 'published' AND (r.state <> 'published' OR r.merged_into IS NOT NULL OR r.deleted_at IS NOT NULL) ORDER BY d.id`)).rows,
    'the record this development describes is not published');
  // 6c. one development per published record, mirroring the corrected record
  const overrides = new Map<string, RecordFix['development']>();
  for (const f of a.records) if (f.development) { const r = await recordOf(db, f.key); if (r) overrides.set(r.id, f.development); }
  const recs = (await db.query<any>(`SELECT r.id::text AS id, r.title, r.summary, r.official_url, coalesce(r.adopted_on, r.introduced_on, r.published_on, r.announced_on) AS event_on FROM intel_records r
    WHERE r.state = 'published' AND r.merged_into IS NULL AND r.deleted_at IS NULL AND EXISTS (SELECT 1 FROM intel_developments d WHERE d.record_id = r.id AND d.state = 'published' AND d.category <> 'status_change') ORDER BY r.id`)).rows;
  for (const r of recs) {
    const devs = (await db.query<any>(`SELECT id, headline, summary, event_on, source_url, category FROM intel_developments WHERE record_id = $1 AND state = 'published' AND category <> 'status_change' ORDER BY (headline = $2) DESC, created_at, id`, [r.id, r.title])).rows;
    await off(devs.slice(1), 'a second entry for the same instrument in the developments feed');
    const d = devs[0], ov = overrides.get(r.id) ?? {};
    const cited = d.source_url && (await db.query(`SELECT 1 FROM intel_evidence WHERE record_id = $1 AND url = $2 LIMIT 1`, [r.id, d.source_url])).rows.length > 0;
    const want: Record<string, unknown> = { headline: String(r.title).slice(0, 300), summary: r.summary ?? null, event_on: ov.event_on ?? r.event_on ?? null, source_url: r.official_url ?? (cited ? d.source_url : null), category: ov.category ?? d.category };
    const diff = Object.entries(want).filter(([k, v]) => (d[k] ?? null) !== (v ?? null));
    if (!diff.length) continue;
    await db.query(`UPDATE intel_developments SET ${diff.map(([k], n) => `${k} = $${n + 2}`).join(', ')}, last_checked_at = now() WHERE id = $1`, [d.id, ...diff.map(([, v]) => v)]);
    for (const [k, v] of diff) await say({ dataset: DD, id: d.id, title: r.title, field: k, from: d[k] ?? null, to: v ?? null, evidence: r.official_url ?? null, why: 'the development entry is brought in line with the corrected record (text or date that the record\'s sources do not carry is not kept)' });
  }
  return res;
}

// ------------------------------------------------------------------ observatories and Governance
export const OBS_AUDIT_FILE = fileURLToPath(new URL('../../data/snapshot-2026-11/verification/observatories-2026-11-24/accuracy-audit-2026-11-26.json', import.meta.url));
interface SrcAdd { url: string; title?: string; publisher?: string; type?: string; role?: string; quote?: string; like?: number; first?: boolean }
interface ObsFix { dataset: string; id: string; why: string; evidence: string; set: Record<string, unknown>; title_replace?: [string, string][]; url_replace?: [string, string]; add_sources: SrcAdd[]; source_set: [string, Record<string, unknown>][]; remove_sources: string[] }
const CHECK_NAME = 'Accuracy audit 26 Nov 2026';
/** Hosting and publisher notes that had been written into the authority's name (they belong to the source). */
export function authorityOnly(name: string): string {
  return name.replace(/\s*\((?:copy hosted by [^)]*|via govinfo\.gov|RECAP copy|HUDOC|Federal Register via govinfo\.gov|The National Archives, Find Case Law)\)\s*$/i, '').replace(/,\s*via BAILII\s*$/i, '')
    .replace(/\s*\/\s*de Rechtspraak\s*$/i, '').replace(/\s*\/\s*Dziennik Ustaw \(eli\.gov\.pl\)\s*$/i, '').trim();
}

export async function applyObservatoryAudit(db: Db, o: { log?: Log; file?: string } = {}): Promise<AuditResult> {
  const a = JSON.parse(fs.readFileSync(o.file ?? OBS_AUDIT_FILE, 'utf8')) as { records: ObsFix[]; enforcement_decided_on: Record<string, string>; enforcement_case_reference: Record<string, string>;
    holds: { dataset: string; id: string; verdict: string; reason: string; evidence: string }[]; governance: { withdraw: any[]; correct: any[] } };
  const res: AuditResult = { changes: [], held: [] };
  const say = async (c: Change) => { res.changes.push(c); await o.log?.(c); };
  const canon = (v: unknown) => JSON.stringify(v ?? null);

  /** One record: the fix of the file plus the rules by dataset; the template summary follows the corrected fields. */
  const fixRecord = async (dataset: string, id: string, f: Partial<Omit<ObsFix, 'evidence'>> & { why: string; evidence: string | null }) => {
    const d = observatory(dataset);
    const r = d ? await loadRecord(db, d, id) : null;
    if (!d || !r || r.state === 'archived') return;
    const fields: Record<string, unknown> = { ...(f.set ?? {}) };
    let title = String(fields.title ?? r.title);
    for (const [from, to] of f.title_replace ?? []) if (!title.includes(to) && title.includes(from)) title = title.replace(from, to);
    if (title !== r.title) fields.title = title;
    if (f.url_replace) for (const k of Object.keys(r)) if ((r as any)[k] === f.url_replace[0] && d.fields.some((x) => x.name === k)) fields[k] = f.url_replace[1];
    let sources = r.sources.map((x) => ({ ...x }));
    for (const [url, v] of f.source_set ?? []) { const x = sources.find((y) => y.url === url); if (x) Object.assign(x, v); }
    for (const n of f.add_sources ?? []) {
      if (sources.some((x) => x.url === n.url)) continue;
      const like = sources[n.like ?? 0];
      const row = { url: n.url, title: n.title ?? null, publisher: n.publisher ?? null, source_type: n.type ?? like?.source_type ?? 'other', role: n.role ?? (n.first ? like?.role ?? 'supporting' : 'supporting'), quote: n.quote ?? null };
      if (n.first) sources.unshift(row as any); else sources.push(row as any);
    }
    sources = sources.filter((x) => !(f.remove_sources ?? []).includes(x.url));
    const key = (l: typeof sources) => canon(l.map((x) => [x.url, x.title ?? null, x.publisher ?? null, x.source_type ?? null, x.role ?? null, x.quote ?? null]));
    const srcChanged = key(sources) !== key(r.sources);
    const note = `${CHECK_NAME}: ${f.why}`;
    const done = await applyCheckCorrections(db, d, id, { fields, ...(srcChanged ? { sources } : {}) }, AUDIT_BY, note, { allowPublished: true });
    let now = (await loadRecord(db, d, id))!;
    if ((done.changed.length || done.sources) && /fixed sentence template/.test(String(now.method_note ?? ''))) {
      const t = templateSummary(d, now);
      if (t && t !== now.summary) { await applyCheckCorrections(db, d, id, { fields: { summary: t } }, AUDIT_BY, `${CHECK_NAME}: the template summary follows the corrected fields`, { allowPublished: true }); done.changed.push('summary'); now = (await loadRecord(db, d, id))!; }
    }
    for (const k of new Set(done.changed)) if (canon((r as any)[k]) !== canon((now as any)[k])) await say({ dataset, id, title: now.title, field: k, from: (r as any)[k] ?? null, to: (now as any)[k] ?? null, evidence: f.evidence, why: f.why });
    if (done.sources) await say({ dataset, id, title: now.title, field: 'sources', from: r.sources.map((x) => x.url), to: now.sources.map((x) => x.url), evidence: f.evidence, why: f.why });
  };

  for (const f of a.records) await fixRecord(f.dataset, f.id, f);

  // Enforcement, every published record: the authority is the court or authority (hosting notes stay on the source); the
  // decision date and the case reference come from the record's own verified title.
  for (const r of (await db.query<any>(`SELECT o.id, e.authority_name, e.decided_on, e.case_reference, e.procedural_status FROM obs_records o JOIN enf_actions e ON e.id = o.id WHERE o.dataset = 'enforcement' AND o.state = 'published' ORDER BY o.id`)).rows) {
    const set: Record<string, unknown> = {};
    const clean = r.authority_name ? authorityOnly(r.authority_name) : null;
    if (clean && clean !== r.authority_name) set.authority_name = clean;
    if (!r.decided_on && a.enforcement_decided_on[r.id] && ['final_decision', 'under_appeal', 'overturned', 'settled', 'closed_without_finding'].includes(r.procedural_status)) set.decided_on = a.enforcement_decided_on[r.id];
    if (!r.case_reference && a.enforcement_case_reference[r.id]) set.case_reference = a.enforcement_case_reference[r.id];
    if (!Object.keys(set).length) continue;
    const first = (await db.query<{ url: string; publisher: string | null }>(`SELECT url, publisher FROM obs_sources WHERE record_id = $1 ORDER BY position, id LIMIT 1`, [r.id])).rows[0];
    await fixRecord('enforcement', r.id, { set, source_set: set.authority_name && first && first.publisher !== r.authority_name ? [[first.url, { publisher: r.authority_name }]] : [],
      why: 'the authority field names the court or authority (the note on where the copy is hosted stays with the source); decision date and case reference taken from the record\'s own verified title', evidence: first?.url ?? null });
  }
  // Accountability: the main date is never the day the entry was checked.
  for (const r of (await db.query<any>(`SELECT o.id FROM obs_records o JOIN acc_mechanisms m ON m.id = o.id WHERE o.dataset = 'accountability' AND o.date_key IS NOT NULL AND o.date_key = m.status_as_of ORDER BY o.id`)).rows)
    await fixRecord('accountability', r.id, { set: { date_key: null }, why: 'the date shown was the day the entry was checked (status date), not the date of the instrument', evidence: null });

  // Holds: out of publication, into the owner's held list (Review → publication held).
  for (const h of a.holds) {
    const d = observatory(h.dataset);
    const r = d ? await loadRecord(db, d, h.id) : null;
    if (!d || !r || !(await withdrawForAudit(db, d, h.id, AUDIT_BY, h.reason))) continue;
    await addHold(db, { subject_type: 'obs_records', subject_id: h.id, dataset: h.dataset, title: r.title, check_name: CHECK_NAME, checked_on: '2026-11-26', verdict: h.verdict, reason: h.reason, checked_urls: [h.evidence] });
    res.held.push({ dataset: h.dataset, id: h.id, title: r.title, reason: h.reason });
    await say({ dataset: h.dataset, id: h.id, title: r.title, field: 'state', from: 'published', to: 'in_review (held for the owner)', evidence: h.evidence, why: h.reason });
  }

  // Governance observations (found by indicator and jurisdiction: ids differ between databases).
  const G = 'governance-implementation';
  const obsOf = async (x: { indicator: string; jurisdiction: string }) => (await db.query<any>(`SELECT * FROM gov_observations WHERE indicator_id = $1 AND jurisdiction = $2 AND review_state = 'confirmed' ORDER BY id DESC LIMIT 1`, [x.indicator, x.jurisdiction])).rows[0];
  for (const w of a.governance.withdraw) {
    const ob = await obsOf(w);
    if (!ob) continue;
    await db.query(`UPDATE gov_observations SET review_state = 'withdrawn', decision_note = left(concat_ws(' ', decision_note, $2::text), 2000), updated_at = now() WHERE id = $1`, [ob.id, `${w.reason} (${AUDIT_BY})`]);
    const title = `${w.indicator} — ${w.jurisdiction}`;
    await addHold(db, { subject_type: 'gov_observations', subject_id: String(ob.id), dataset: G, title, check_name: CHECK_NAME, checked_on: '2026-11-26', verdict: 'unsupported', reason: w.reason, checked_urls: [w.evidence] });
    res.held.push({ dataset: G, id: String(ob.id), title, reason: w.reason });
    await say({ dataset: G, id: String(ob.id), title, field: 'value', from: `${ob.value_code ?? ob.value_text ?? ob.value_number} (confirmed)`, to: 'withdrawn (not collected)', evidence: w.evidence, why: w.reason });
  }
  for (const c of a.governance.correct) {
    const ob = await obsOf(c);
    if (!ob) continue;
    const set: Record<string, unknown> = { ...(c.set ?? {}) };
    let refs: any[] = Array.isArray(ob.evidence_refs) ? ob.evidence_refs : [];
    if (c.remove_ref_title) refs = refs.filter((x) => x?.title !== c.remove_ref_title);
    if (c.set?.source_url) refs = refs.map((x) => (x?.type === 'intel_records' && refs.length === 1 ? { ...x, official_url: c.set.source_url } : x));
    if (c.add_register_ref && !refs.some((x) => x?.id === c.add_register_ref)) {
      const s = (await db.query<any>(`SELECT s.id, s.name, s.owner, s.level, s.url, (SELECT count(*)::int FROM algo_systems y WHERE y.source_id = s.id) AS n FROM algo_sources s WHERE s.id = $1`, [c.add_register_ref]).catch(() => ({ rows: [] }))).rows[0];
      if (s && s.n > 0) refs = [...refs, { id: s.id, type: 'algo_sources', level: s.level ?? null, owner: s.owner ?? null, title: s.name, dataset: 'algorithm-register', entries_held: s.n, official_url: s.url ?? null }];
    }
    if (canon(refs) !== canon(ob.evidence_refs)) set.evidence_refs = refs;
    const diff = Object.entries(set).filter(([k, v]) => canon(ob[k]) !== canon(v));
    if (!diff.length) continue;
    await db.query(`UPDATE gov_observations SET ${diff.map(([k], n) => `${k} = $${n + 2}${k === 'evidence_refs' ? '::jsonb' : ''}`).join(', ')}, updated_at = now(), decision_note = left(concat_ws(' ', decision_note, $${diff.length + 2}::text), 2000) WHERE id = $1`,
      [ob.id, ...diff.map(([k, v]) => (k === 'evidence_refs' ? JSON.stringify(v) : v)), `${CHECK_NAME}: ${c.why}; the value is unchanged.`]);
    for (const [k, v] of diff) await say({ dataset: G, id: String(ob.id), title: `${c.indicator} — ${c.jurisdiction}`, field: k, from: k === 'evidence_refs' ? (ob.evidence_refs ?? []).map((x: any) => x?.title) : ob[k], to: k === 'evidence_refs' ? (v as any[]).map((x) => x?.title) : v, evidence: c.evidence, why: c.why });
  }
  return res;
}

// ------------------------------------------------------------------ Algorithm Register
export const REGISTER_AUDIT_FILE = fileURLToPath(new URL('../../data/algorithm-register/accuracy-audit-2026-11-26.json', import.meta.url));
export async function applyRegisterAudit(db: Db, o: { log?: Log; file?: string } = {}): Promise<AuditResult> {
  const a = JSON.parse(fs.readFileSync(o.file ?? REGISTER_AUDIT_FILE, 'utf8')) as { systems: { id: string; source: string; set: Record<string, any>; why: string; evidence: string | null }[];
    source_kinds: { ids: string[]; kind: string; why: string }[]; source_links_removed: { id: string; why: string }[]; sources_not_listed: { id: string; why: string }[] };
  const res: AuditResult = { changes: [], held: [] };
  const say = async (c: Change) => { res.changes.push(c); await o.log?.(c); };
  const D = 'algorithm-register';
  for (const f of a.systems) {
    const r = (await db.query<any>(`SELECT * FROM algo_systems WHERE id = $1 AND source_id = $2`, [f.id, f.source])).rows[0];
    if (!r) continue;
    const set: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(f.set)) {
      if (k === '_replace') { const [col, from, to] = v as string[]; if (String(r[col!] ?? '').includes(from!)) set[col!] = String(r[col!]).split(from!).join(to!); }
      else if (k === '_cut_after') { const [col, mark] = v as string[]; const t = String(r[col!] ?? ''); const at = t.indexOf(mark!); if (at >= 0 && t.length > at + mark!.length) set[col!] = t.slice(0, at + mark!.length); }
      else if ((r[k] ?? null) !== (v ?? null)) set[k] = v;
    }
    const keys = Object.keys(set);
    if (!keys.length) continue;
    if ('status' in set && typeof r.notes === 'string') set.notes = r.notes.replace(/status=in_use by rule[^.]*\./, 'status=not_stated: the entry describes an intended use (accuracy audit 26 Nov 2026).');
    const cols = Object.keys(set);
    await db.query(`UPDATE algo_systems SET ${cols.map((k, n) => `${k} = $${n + 2}`).join(', ')}, updated_at = now() WHERE id = $1`, [f.id, ...cols.map((k) => set[k])]);
    await recordVersion(db, 'algo_systems', f.id, { by: AUDIT_BY, reason: `Accuracy audit 26 Nov 2026: ${f.why}`, origin: AUDIT_BY });
    for (const k of keys) await say({ dataset: D, id: f.id, title: r.name_original, field: k, from: r[k] ?? null, to: set[k] ?? null, evidence: f.evidence, why: f.why });
  }
  const S = 'algorithm-register/sources';
  const upd = async (id: string, col: string, to: string | null, why: string) => {
    const r = (await db.query<any>(`SELECT id, name, ${col} AS v FROM algo_sources WHERE id = $1`, [id])).rows[0];
    if (!r || (r.v ?? null) === to) return;
    await db.query(`UPDATE algo_sources SET ${col} = $2, updated_at = now() WHERE id = $1`, [id, to]);
    await say({ dataset: S, id, title: r.name, field: col, from: r.v ?? null, to, evidence: null, why });
  };
  for (const g of a.source_kinds) for (const id of g.ids) await upd(id, 'kind', g.kind, g.why);
  for (const l of a.source_links_removed) await upd(l.id, 'url', null, l.why);
  const hasCol = (await db.query(`SELECT 1 FROM information_schema.columns WHERE table_name = 'algo_sources' AND column_name = 'not_listed_reason'`)).rows.length > 0;
  if (hasCol) for (const n of a.sources_not_listed) await upd(n.id, 'not_listed_reason', `Accuracy audit 26 Nov 2026: ${n.why}`, n.why);
  if (res.changes.some((c) => c.dataset === S)) { const { syncRegistry } = await import('../modules/sources/sync.js'); await syncRegistry(db); }
  return res;
}
