// Relationships of the AI Accountability & Remedy Observatory (M3.23; brief §4.9, §5), as PROPOSED links only, and only
// where two signals agree. All are stored on the mechanism:
//
//   mechanism → the Law & Standards record of its legal basis (intel_records; HAS_LEGAL_BASIS)
//       signal 1  the instrument number the legal basis names ("Regulation (EU) 2016/679") is in the record's title;
//       signal 2  the record's official address identifies the same instrument (EUR-Lex ELI or CELEX).
//       (Candidates from the Law & Standards seed carry this link already: seed origin + the same official address.)
//   mechanism → Enforcement record (obs_records of the Enforcement tracker; RELATES_TO)
//       signal 1  the same institution: the authority as the Enforcement record names it is one of the institution's names;
//       signal 2  the Enforcement record cites a document on the institution's own website.
//   mechanism → Incident Map case (im_cases; RELATES_TO)
//       signal 1  the case cites a document on the institution's own website;
//       signal 2  the case's title, summary, outcome or legal status names the institution.
//       Both only in the institution's country (a guard, not a signal).
//
// A person confirms or rejects every link in the record editor; nothing is confirmed automatically (store.ts refuses a
// confirmation by a system actor, and the database refuses a confirmed link without the person, migration 075). One signal
// alone proposes nothing; a co-mention is never a relationship; a mechanism matching more than MAX_PER_RECORD targets of one
// kind is ambiguous and gets none. A link is not evidence that the mechanism was used in that case. Reads the other datasets
// in SQL only (module rule R1).
import type { Db } from '../../../db.js';
import { proposeLink, type Actor } from '../../observatory/store.js';
import { ACCOUNTABILITY } from './definition.js';
import { INSTITUTION_PAGES } from './sources.js';

export const MAX_PER_RECORD = 20;
export const LINKER: Actor = { name: 'accountability relationships (two-signal rule)', kind: 'system' };

export const fold = (s: unknown) => String(s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[’‘`]/g, "'").toLowerCase().replace(/\s+/g, ' ').trim();
/** An authority as a record names it, without a trailing explanation in brackets or a "via …" note ("Data Protection Commission (Ireland)"). */
export const bareName = (s: unknown) => fold(s).replace(/\s*\((?:[^)]*)\)\s*$/, '').replace(/,?\s+via\s+.*$/, '').trim();
export const hostOf = (u: string) => { try { return new URL(u).host.toLowerCase().replace(/^www\./, ''); } catch { return ''; } };
const onHost = (u: string, host: string) => { const h = hostOf(u); return !!h && (h === host || h.endsWith(`.${host}`)); };
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const namesIn = (text: string, aliases: string[]) => aliases.some((a) => new RegExp(`(^|[^\\p{L}\\p{N}])${esc(fold(a))}($|[^\\p{L}\\p{N}])`, 'u').test(fold(text)));
/** The instrument an address identifies: ELI (eli/reg/2016/679) or CELEX (32016R0679) → "2016/679". */
export function instrumentOfUrl(u: string | null | undefined) {
  const s = String(u ?? '');
  const eli = /eur-lex\.europa\.eu\/eli\/(?:reg|dir|dec)(?:_impl|_del)?\/(\d{4})\/(\d+)/i.exec(s);
  if (eli) return `${eli[1]}/${Number(eli[2])}`;
  const celex = /(?:celex[/:=]|CELEX%3A)3(\d{4})[RLD](\d{4})/i.exec(s);
  return celex ? `${celex[1]}/${Number(celex[2])}` : null;
}
export const instrumentsNamed = (t: string) => [...new Set([...String(t ?? '').matchAll(/\b(?:Regulation|Directive|Decision)\s+\((?:EU|EC|EEC)\)\s+(?:No\s+)?(\d{4})\/(\d+)\b/g)].map((m) => `${m[1]}/${Number(m[2])}`))];

type Proposal = { record_id: string; target_type: 'intel_records' | 'obs_records' | 'im_cases'; target_id: string; relation: 'HAS_LEGAL_BASIS' | 'RELATES_TO'; basis: string; signals: string[] };
async function propose(db: Db, list: Proposal[], what: string) {
  const per = new Map<string, number>();
  for (const p of list) per.set(p.record_id, (per.get(p.record_id) ?? 0) + 1);
  let proposed = 0;
  for (const p of list) {
    if ((per.get(p.record_id) ?? 0) > MAX_PER_RECORD) continue;
    if (await proposeLink(db, ACCOUNTABILITY, p.record_id, { target_type: p.target_type, target_id: p.target_id, relation: p.relation, basis: p.basis,
      note: `Proposed by rule (two signals): ${p.signals.join(' + ')} (${what}). A link is not evidence that the mechanism was available or used in that case.` }, LINKER)) proposed++;
  }
  return { candidates: list.length, proposed, ambiguous_records: [...per.values()].filter((n) => n > MAX_PER_RECORD).length };
}
const exists = async (db: Db, id: string, type: string, target: string, relation: string) =>
  (await db.query(`SELECT 1 FROM obs_links WHERE record_id = $1 AND target_type = $2 AND target_id = $3 AND relation = $4`, [id, type, target, relation])).rows.length > 0;
async function mechanisms(db: Db) {
  return (await db.query<any>(`SELECT o.id, o.country, o.origin, o.origin_ref, x.institution_name, x.institution_status, x.legal_basis_instrument, x.legal_basis_source, x.guidance_url
    FROM obs_records o JOIN acc_mechanisms x ON x.id = o.id WHERE o.dataset = 'accountability' AND o.state NOT IN ('rejected','archived') ORDER BY o.id`)).rows;
}
const pageOf = (m: any) => (m.origin === 'seed:institution-page' ? INSTITUTION_PAGES.find((p) => p.key === m.origin_ref) : null)
  ?? (m.institution_status === 'named' ? INSTITUTION_PAGES.find((p) => p.country === m.country && namesIn(m.institution_name ?? '', [p.institution, ...p.aliases])) : null);

/** mechanism → Law & Standards record of its legal basis. */
export async function proposeLawLinks(db: Db) {
  const laws = (await db.query<any>(`SELECT r.id::text AS id, r.title, r.official_url FROM intel_records r WHERE r.deleted_at IS NULL AND r.merged_into IS NULL AND r.official_url IS NOT NULL ORDER BY r.id`)).rows;
  const out: Proposal[] = [];
  for (const m of await mechanisms(db)) {
    const named = instrumentsNamed(m.legal_basis_instrument ?? '');
    if (!named.length) continue;
    for (const l of laws) {
      const inst = named.find((n) => new RegExp(`(^|[^\\d/])${esc(n)}(?![\\d])`).test(String(l.title)));
      if (!inst) continue;                                                 // signal 1: the instrument number in the title
      if (instrumentOfUrl(l.official_url) !== inst) continue;              // signal 2: the official address is that instrument
      if (await exists(db, m.id, 'intel_records', l.id, 'HAS_LEGAL_BASIS')) continue;
      out.push({ record_id: m.id, target_type: 'intel_records', target_id: l.id, relation: 'HAS_LEGAL_BASIS', basis: 'shared_entity_and_name',
        signals: [`the instrument ${inst} named by the legal basis is in the title`, 'its official address identifies the same instrument'] });
    }
  }
  return propose(db, out, 'Law & Standards record of the legal basis');
}

/** mechanism → Enforcement records of the same institution. */
export async function proposeEnforcementLinks(db: Db) {
  const enf = (await db.query<any>(`SELECT o.id, o.country, x.authority_name, coalesce((SELECT array_agg(s.url) FROM obs_sources s WHERE s.record_id = o.id), '{}') AS urls
    FROM obs_records o JOIN enf_actions x ON x.id = o.id WHERE o.dataset = 'enforcement' AND o.state NOT IN ('rejected','archived') AND x.authority_name IS NOT NULL ORDER BY o.id`)).rows;
  const out: Proposal[] = [];
  for (const m of await mechanisms(db)) {
    const p = pageOf(m);
    if (!p) continue;
    const names = [p.institution, ...p.aliases].map(fold);
    for (const e of enf) {
      if (e.country && e.country !== p.country) continue;
      if (!names.includes(bareName(e.authority_name)) && !names.includes(fold(e.authority_name))) continue;   // signal 1: the same institution
      if (!(e.urls ?? []).some((u: string) => onHost(u, p.host))) continue;                                     // signal 2: a document on its website
      if (await exists(db, m.id, 'obs_records', e.id, 'RELATES_TO')) continue;
      out.push({ record_id: m.id, target_type: 'obs_records', target_id: e.id, relation: 'RELATES_TO', basis: 'shared_entity_and_name',
        signals: ['the authority of the Enforcement record is the same institution', `the Enforcement record cites a document on ${p.host}`] });
    }
  }
  return propose(db, out, 'Enforcement record of the same institution');
}

/** mechanism → Incident Map cases that cite the institution's website and name it. */
export async function proposeIncidentLinks(db: Db) {
  const cases = (await db.query<any>(`SELECT c.id, c.country, concat_ws(' ', c.title, c.summary, c.outcome, c.legal_status) AS text,
      coalesce((SELECT array_agg(s.url) FROM im_sources s WHERE s.case_id = c.id), '{}') AS urls
    FROM im_cases c WHERE c.merged_into IS NULL ORDER BY c.id`)).rows;
  const out: Proposal[] = [];
  for (const m of await mechanisms(db)) {
    const p = pageOf(m);
    if (!p) continue;
    for (const c of cases) {
      if (c.country !== p.country) continue;
      if (!(c.urls ?? []).some((u: string) => onHost(u, p.host))) continue;                                      // signal 1: a document on its website
      if (!namesIn(c.text ?? '', [p.institution, ...p.aliases])) continue;                                      // signal 2: the case names it
      if (await exists(db, m.id, 'im_cases', c.id, 'RELATES_TO')) continue;
      out.push({ record_id: m.id, target_type: 'im_cases', target_id: c.id, relation: 'RELATES_TO', basis: 'shared_entity_and_name',
        signals: [`the case cites a document on ${p.host}`, 'the case names the institution'] });
    }
  }
  return propose(db, out, 'Incident Map case');
}

export async function proposeAllLinks(db: Db) {
  return { laws: await proposeLawLinks(db), enforcement: await proposeEnforcementLinks(db), incidents: await proposeIncidentLinks(db) };
}
