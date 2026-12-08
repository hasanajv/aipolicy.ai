// Field-level provenance of backfilled values (migration 388; Track B1 of docs/prompts/DATASET-EXCELLENCE-PLAN.md).
//
// A backfill line fills one empty field of one existing record: {id, record_id, field, value, quote, source_url,
// archive_url, check_result, ...}. The importer (scripts/backfill-import.mts) writes the value through the dataset's own
// write path (a new record version) and the evidence here. The public record answers list it per field, with the note a
// reader needs when the official site could not be opened automatically (verified_via_proxy).
// Reads and writes rec_field_provenance in SQL only (rule R4).
import type { Db } from '../../db.js';

export const BACKFILL_CHECK_RESULTS = ['pass', 'verified_via_proxy'] as const;
export type BackfillCheckResult = (typeof BACKFILL_CHECK_RESULTS)[number];
/** The label every backfilled value carries until a person confirms it. */
export const NOT_REVIEWED_LABEL = 'not yet reviewed by a person';

/** The note shown with a value checked through a proxy source (docs/prompts/DEEP-RESEARCH-PLAN.md, proxy-source rule). */
export const proxyNote = (proxy: string, officialUrl: string) =>
  `Official source could not be opened automatically; checked via ${proxy}. Readers can verify it at ${officialUrl}.`;

/** The proxy source by name, from the researcher's reader note ("... checked via <proxy>. Readers can verify it at ..."),
 *  in proxy_note or else in note; a generic note ("checked via proxy source_url") names the proxy's host instead. */
export function proxyNameOf(l: { proxy_note?: string | null; note?: string | null; source_url: string }): string {
  for (const t of [l.proxy_note, l.note]) {
    const m = t ? /checked via (.+?)\. Readers can verify/.exec(t)?.[1]?.trim() : null;
    if (m && !/^(the )?proxy( source(_url)?)?$/i.test(m)) return m;
  }
  try { return new URL(l.source_url).hostname.replace(/^www\./, ''); } catch { return l.source_url; }
}

/** The gate of a backfill batch, read from its independent check file: imported only when the check states PASSED; a
 *  HELD batch (more than 5% of the checked values failed) is refused. */
export function backfillGate(checkText: string | null): { ok: boolean; reason: string } {
  if (checkText == null) return { ok: false, reason: 'no independent check file' };
  // the gate in bold ("**Gate: PASSED**") or as a heading ("## Gate: PASSED (not held)")
  const gate = (/\*\*Gate[^*]*?:\s*([^*]+)\*\*/i.exec(checkText)?.[1] ?? /^#{1,6}\s*Gate[^:\n]*:\s*(.+)$/im.exec(checkText)?.[1]
    ?? /\bGate[^:*\n]{0,20}:\s*\*\*([^*]+)\*\*/i.exec(checkText)?.[1])?.trim() ?? '';   // also "Gate result: **PASSED, not held.**"
  if (/HELD/i.test(gate) && !/not held/i.test(gate)) return { ok: false, reason: `the check holds the batch: ${gate}` };
  if (!/PASS/i.test(gate)) return { ok: false, reason: `the check file states no PASSED gate (found "${gate || 'nothing'}")` };
  return { ok: true, reason: gate };
}

export interface FieldProvenanceRow {
  field: string; value: string; quote: string; translation: string | null; source_url: string; archive_url: string | null; archive_note: string | null;
  basis: string | null; check_result: BackfillCheckResult; official_url: string | null; proxy_name: string | null; checked_on: string | null; retrieved: string | null;
  version: number | null; imported_at: string; reviewed_at: string | null;
}
export interface PublicFieldProvenance {
  field: string; label: string | null; value: string; quote: string; translation: string | null; source_url: string; archive_url: string | null;
  check_result: BackfillCheckResult; checked_on: string | null; retrieved: string | null; version: number | null;
  reviewed: boolean; review_label: string | null; proxy_note: string | null; official_url: string | null;
}

const day = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === 'string' ? v.slice(0, 10) : null);

/** The public provenance of the backfilled fields of one record. `shows`: the completeness rule (a hidden field is left out). */
export async function publicFieldProvenance(db: Db, subjectType: string, id: string, o: { shows?: (field: string) => boolean; labels?: Record<string, string> } = {}): Promise<PublicFieldProvenance[]> {
  let rows: FieldProvenanceRow[];
  try {
    rows = (await db.query<FieldProvenanceRow>(`SELECT field, value, quote, translation, source_url, archive_url, archive_note, basis, check_result, official_url, proxy_name, checked_on, retrieved, version, imported_at, reviewed_at
      FROM rec_field_provenance WHERE subject_type = $1 AND subject_id = $2 ORDER BY field`, [subjectType, id])).rows;
  } catch (e) {
    if (/rec_field_provenance/.test(String((e as Error).message))) return [];   // a database before migration 388
    throw e;
  }
  return rows.filter((r) => !o.shows || o.shows(r.field)).map((r) => ({
    field: r.field, label: o.labels?.[r.field] ?? null, value: r.value, quote: r.quote, translation: r.translation, source_url: r.source_url, archive_url: r.archive_url,
    check_result: r.check_result, checked_on: day(r.checked_on), retrieved: day(r.retrieved), version: r.version,
    reviewed: !!r.reviewed_at, review_label: r.reviewed_at ? null : NOT_REVIEWED_LABEL,
    proxy_note: r.check_result === 'verified_via_proxy' && r.official_url ? proxyNote(r.proxy_name ?? r.source_url, r.official_url) : null,
    official_url: r.official_url,
  }));
}
