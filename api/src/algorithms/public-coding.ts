// What of the Register's coded fields is public (owner, 24 Nov 2026: "Hide until a person checks"; migration 205;
// docs/ALGORITHM-REGISTER.md "What is public of the coded fields").
//
// Policy area, function and role in decisions (automation_level) are public only when the register itself states the
// value (basis source_field / extracted) or a person has confirmed it (basis human_confirmed). A keyword-rule value is
// withheld: code null, basis `not_checked`. "Not coded" / "not stated" stays as it is (it is no claim). Technology is
// unchanged. The view algo_public_coding (migration 205) gives the public value per entry; every public reader of these
// three fields joins it (`PUBLIC_JOIN`, alias pc) and reads pc.* instead of the stored columns. The admin keeps
// everything (it reads algo_systems).

/** The three fields that are withheld when only a keyword rule gives them, with their basis columns. */
export const WITHHELD_FIELDS = [['policy_area', 'policy_area_basis'], ['function', 'function_basis'], ['automation_level', 'automation_basis']] as const;
export const WITHHELD_FIELD_NAMES: string[] = WITHHELD_FIELDS.flat();
/** The public basis of a withheld value. */
export const NOT_CHECKED = 'not_checked';
/** Bases under which a value of the three fields is shown. */
export const SHOWN_BASES = ['source_field', 'extracted', 'human_confirmed', 'not_coded'] as const;

/** Join of the public values; the systems table must be aliased `alias` (s by default). */
export const publicJoin = (alias = 's') => `JOIN algo_public_coding pc ON pc.system_id = ${alias}.id`;
export const PUBLIC_JOIN = publicJoin('s');
/** The public values as extra columns (for queries that read s.*). */
export const PUBLIC_COLS = WITHHELD_FIELD_NAMES.map((f) => `pc.${f} AS pub_${f}`).join(', ');

/** A row read with PUBLIC_COLS → the same row with the public values in place of the stored ones (pub_* removed). */
export function withPublicCoding<T extends Record<string, any>>(r: T): T {
  const out: Record<string, any> = { ...r };
  for (const f of WITHHELD_FIELD_NAMES) { out[f] = r[`pub_${f}`] ?? null; delete out[`pub_${f}`]; }
  return out as T;
}

/**
 * The fields of a public change record: the three fields and their bases are left out (a stored change of them may be a
 * keyword-rule value). A "changed" record left with no field is not public (SQL condition, `ch` = algo_changes).
 */
export const publicChangeFields = (fields: any[] | null | undefined) => (fields ?? []).filter((f) => !WITHHELD_FIELD_NAMES.includes(f?.field));
export const PUBLIC_CHANGE_SQL = `NOT (ch.change = 'changed' AND jsonb_array_length(ch.fields) > 0 AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(ch.fields) AS f(x)
  WHERE NOT (f.x->>'field' = ANY(ARRAY[${WITHHELD_FIELD_NAMES.map((f) => `'${f}'`).join(',')}]::text[]))))`;
