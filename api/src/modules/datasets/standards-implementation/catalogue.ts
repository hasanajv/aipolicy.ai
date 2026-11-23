// The tracker's small catalogue of standard VERSIONS (std_standards, migration 135): free public metadata only — reference,
// version, official title, publishing body, date, whether the text is sold — never the text of a standard. One row per
// version: "versions are separate", so ISO/IEC 42001:2023 and a later edition are two rows, and a source that names
// "ISO 42001" without a year is linked to neither.
//
// The rows are written here (a written list, reviewed in code), and upserted by the prepare step; a row's metadata comes
// from a free public page checked on 23 Nov 2026 (`metadata_url`), from the official act that publishes its reference, or,
// where the publisher's catalogue refused automated requests (iso.org answered a challenge page), from the reference
// itself (number and year) with the address left for a person to add. The families' match rules are the written rules
// by which the seed recognises a standard in a register entry or an official act (no AI).
import type { Db } from '../../../db.js';

export interface CatalogueRow {
  id: string; family: string; reference: string; version: string; title: string; body: string;
  standard_kind: string; standard_scope: 'ai_specific' | 'general_standard'; published_on: string | null; text_access: 'paid' | 'free' | 'not_stated';
  metadata_url: string | null; metadata_source_id?: string | null; note?: string | null;
}
/** A family of versions and the written rule that finds it in a text. `v` captures the version where the text states it. */
export interface Family { family: string; label: string; re: RegExp; versionOf?: (m: RegExpExecArray) => string | null }

const ISO_NOTE = 'iso.org answered a challenge page to an automated request (23 Nov 2026): metadata as the reference states it (number and year); the catalogue address is added by a person.';
const ISO = (id: string, ref: string, year: string, title: string, scope: 'ai_specific' | 'general_standard', body = 'ISO/IEC JTC 1/SC 42 (ISO and IEC)'): CatalogueRow => ({
  id, family: ref.toLowerCase().replace(/[^a-z0-9]+/g, '-'), reference: ref, version: year, title, body, standard_kind: 'international_standard', standard_scope: scope,
  published_on: year, text_access: 'paid', metadata_url: null, note: ISO_NOTE });

export const CATALOGUE: CatalogueRow[] = [
  ISO('iso-iec-42001-2023', 'ISO/IEC 42001', '2023', 'Information technology — Artificial intelligence — Management system', 'ai_specific'),
  ISO('iso-iec-23894-2023', 'ISO/IEC 23894', '2023', 'Information technology — Artificial intelligence — Guidance on risk management', 'ai_specific'),
  ISO('iso-iec-22989-2022', 'ISO/IEC 22989', '2022', 'Information technology — Artificial intelligence — Artificial intelligence concepts and terminology', 'ai_specific'),
  ISO('iso-iec-23053-2022', 'ISO/IEC 23053', '2022', 'Framework for Artificial Intelligence (AI) Systems Using Machine Learning (ML)', 'ai_specific'),
  ISO('iso-iec-42005-2025', 'ISO/IEC 42005', '2025', 'Information technology — Artificial intelligence (AI) — AI system impact assessment', 'ai_specific'),
  ISO('iso-iec-42006-2025', 'ISO/IEC 42006', '2025', 'Information technology — Artificial intelligence — Requirements for bodies providing audit and certification of artificial intelligence management systems', 'ai_specific'),
  { id: 'en-18286-2026', family: 'en-18286', reference: 'EN 18286', version: '2026', title: 'Artificial intelligence – Quality management system for EU AI Act regulatory purposes', body: 'CEN and CENELEC (Joint Technical Committee 21)',
    standard_kind: 'european_standard', standard_scope: 'ai_specific', published_on: '2026', text_access: 'paid', metadata_url: 'https://eur-lex.europa.eu/eli/dec_impl/2026/2274/oj',
    note: 'Reference and title as the Annex of Commission Implementing Decision (EU) 2026/2274 lists them; the CEN-CENELEC catalogue disallows automated access (robots.txt). The text is sold by national standards bodies.' },
  { id: 'nist-ai-100-1-1.0', family: 'nist-ai-rmf', reference: 'NIST AI 100-1 (AI RMF)', version: '1.0', title: 'Artificial Intelligence Risk Management Framework (AI RMF 1.0)', body: 'US National Institute of Standards and Technology (NIST)',
    standard_kind: 'framework_or_guidance', standard_scope: 'ai_specific', published_on: '2023-01', text_access: 'free', metadata_url: 'https://www.nist.gov/itl/ai-risk-management-framework', metadata_source_id: null,
    note: 'NIST public information; a framework for voluntary use, not a standard of a standards body.' },
  { id: 'nist-ai-600-1-2024', family: 'nist-ai-600-1', reference: 'NIST AI 600-1', version: '2024', title: 'Artificial Intelligence Risk Management Framework: Generative Artificial Intelligence Profile', body: 'US National Institute of Standards and Technology (NIST)',
    standard_kind: 'framework_or_guidance', standard_scope: 'ai_specific', published_on: '2024-07', text_access: 'free', metadata_url: 'https://www.nist.gov/itl/ai-risk-management-framework' },
  { id: 'ieee-7000-2021', family: 'ieee-7000', reference: 'IEEE 7000', version: '2021', title: 'IEEE Standard Model Process for Addressing Ethical Concerns during System Design', body: 'IEEE Standards Association',
    standard_kind: 'international_standard', standard_scope: 'ai_specific', published_on: '2021-09-15', text_access: 'free', metadata_url: 'https://standards.ieee.org/ieee/7000/6781/',
    note: 'IEEE SA page (23 Nov 2026): "Active Standard", "Published: 2021-09-15", "Access via the IEEE Get Program" (free access) or by subscription. Metadata only.' },
  { id: 'gb-45438-2025', family: 'gb-45438', reference: 'GB 45438', version: '2025', title: 'Cybersecurity technology — Labelling method for content generated by artificial intelligence', body: 'State Administration for Market Regulation and Standardization Administration of China',
    standard_kind: 'national_standard', standard_scope: 'ai_specific', published_on: '2025', text_access: 'not_stated', metadata_url: null, note: 'Title as the Law & Standards record holds it; a person adds the official address.' },
  // general standards that algorithm registers name for AI and algorithmic systems
  { id: 'w3c-wcag-2.1', family: 'wcag', reference: 'WCAG', version: '2.1', title: 'Web Content Accessibility Guidelines (WCAG) 2.1', body: 'World Wide Web Consortium (W3C)',
    standard_kind: 'web_standard', standard_scope: 'general_standard', published_on: '2018-06-05', text_access: 'free', metadata_url: 'https://www.w3.org/TR/WCAG21/' },
  { id: 'w3c-wcag-2.2', family: 'wcag', reference: 'WCAG', version: '2.2', title: 'Web Content Accessibility Guidelines (WCAG) 2.2', body: 'World Wide Web Consortium (W3C)',
    standard_kind: 'web_standard', standard_scope: 'general_standard', published_on: '2023-10-05', text_access: 'free', metadata_url: 'https://www.w3.org/TR/WCAG22/',
    note: 'W3C Recommendation of 5 October 2023; the page shows the edition of 12 December 2024 of the same version 2.2.' },
  ISO('iso-iec-27001-2022', 'ISO/IEC 27001', '2022', 'Information security, cybersecurity and privacy protection — Information security management systems — Requirements', 'general_standard', 'ISO/IEC JTC 1/SC 27 (ISO and IEC)'),
  ISO('iso-31000-2018', 'ISO 31000', '2018', 'Risk management — Guidelines', 'general_standard', 'ISO (TC 262)'),
  ISO('iso-14971-2019', 'ISO 14971', '2019', 'Medical devices — Application of risk management to medical devices', 'general_standard', 'ISO (TC 210) and IEC (SC 62A)'),
  ISO('iso-iec-19794-5-2011', 'ISO/IEC 19794-5', '2011', 'Information technology — Biometric data interchange formats — Part 5: Face image data', 'general_standard', 'ISO/IEC JTC 1/SC 37 (ISO and IEC)'),
];

const year = (m: RegExpExecArray) => m.groups?.v ?? null;
/** The written match rules. The version is read only where the text states it right with the reference. */
export const STANDARD_FAMILIES: Family[] = [
  { family: 'iso-iec-42001', label: 'ISO/IEC 42001', re: /\bISO\s*(?:\/\s*IEC\s*)?42001(?:\s*:\s*(?<v>\d{4}))?/gi, versionOf: year },
  { family: 'iso-iec-23894', label: 'ISO/IEC 23894', re: /\bISO\s*(?:\/\s*IEC\s*)?23894(?:\s*:\s*(?<v>\d{4}))?/gi, versionOf: year },
  { family: 'iso-iec-22989', label: 'ISO/IEC 22989', re: /\bISO\s*(?:\/\s*IEC\s*)?22989(?:\s*:\s*(?<v>\d{4}))?/gi, versionOf: year },
  { family: 'iso-iec-23053', label: 'ISO/IEC 23053', re: /\bISO\s*(?:\/\s*IEC\s*)?23053(?:\s*:\s*(?<v>\d{4}))?/gi, versionOf: year },
  { family: 'iso-iec-42005', label: 'ISO/IEC 42005', re: /\bISO\s*(?:\/\s*IEC\s*)?42005(?:\s*:\s*(?<v>\d{4}))?/gi, versionOf: year },
  { family: 'iso-iec-42006', label: 'ISO/IEC 42006', re: /\bISO\s*(?:\/\s*IEC\s*)?42006(?:\s*:\s*(?<v>\d{4}))?/gi, versionOf: year },
  { family: 'en-18286', label: 'EN 18286', re: /\b(?:pr)?EN\s*18286(?:\s*:\s*(?<v>\d{4}))?/g, versionOf: (m) => (/^pr/i.test(m[0]) ? null : year(m)) },
  { family: 'nist-ai-rmf', label: 'NIST AI RMF', re: /\b(?:NIST\s+AI\s+RMF|NIST\s+AI\s+100-1|AI\s+Risk\s+Management\s+Framework)(?:\s*\(?\s*(?:AI\s+RMF\s*)?(?<v>\d\.\d))?/gi, versionOf: year },
  { family: 'nist-ai-600-1', label: 'NIST AI 600-1', re: /\bNIST\s+AI\s+600-1\b/gi },
  { family: 'ieee-7000', label: 'IEEE 7000', re: /\bIEEE\s*(?:Std\s*)?7000(?![.\d])(?:\s*[-:]\s*(?<v>\d{4}))?/gi, versionOf: year },
  { family: 'gb-45438', label: 'GB 45438', re: /\bGB\s*45438(?:\s*[-:]\s*(?<v>\d{4}))?/gi, versionOf: year },
  { family: 'wcag', label: 'WCAG', re: /\bWCAG\s*(?<v>\d\.\d)?/g, versionOf: year },
  { family: 'iso-iec-27001', label: 'ISO/IEC 27001', re: /\bISO\s*(?:\/\s*IEC\s*)?27001(?:\s*:\s*(?<v>\d{4}))?/gi, versionOf: year },
  { family: 'iso-31000', label: 'ISO 31000', re: /\bISO\s*31000(?:\s*:\s*(?<v>\d{4}))?/gi, versionOf: year },
  { family: 'iso-14971', label: 'ISO 14971', re: /\b(?:EN\s+)?ISO\s*14971(?:\s*:\s*(?<v>\d{4}))?/gi, versionOf: year },
  { family: 'iso-iec-19794-5', label: 'ISO/IEC 19794-5', re: /\bISO\s*(?:\/\s*IEC\s*)?19794\s*[-:]\s*5(?:\s*:\s*(?<v>\d{4}))?/gi, versionOf: year },
];

export interface StandardMatch { family: string; label: string; text: string; version: string | null; index: number; row: CatalogueRow | null; familyRow: CatalogueRow | null }
/** The catalogue standards a text names (pure): one per family and stated version, in order of appearance. */
export function matchStandards(text: string): StandardMatch[] {
  const out: StandardMatch[] = [];
  const seen = new Set<string>();
  for (const f of STANDARD_FAMILIES) {
    f.re.lastIndex = 0;
    for (const m of text.matchAll(f.re)) {
      const version = f.versionOf ? f.versionOf(m as RegExpExecArray) : null;
      const k = `${f.family}:${version ?? ''}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const rows = CATALOGUE.filter((c) => c.family === f.family);
      out.push({ family: f.family, label: f.label, text: m[0].trim(), version, index: m.index ?? 0, row: version ? rows.find((c) => c.version === version) ?? null : null, familyRow: rows[0] ?? null });
    }
  }
  return out.sort((a, b) => a.index - b.index);
}

/** Upsert the written catalogue (idempotent; a person's later note on a row is kept). */
export async function upsertCatalogue(db: Db, by = 'standards catalogue') {
  let created = 0;
  for (const c of CATALOGUE) {
    const patterns = STANDARD_FAMILIES.filter((f) => f.family === c.family).map((f) => f.re.source);
    const r = await db.query(`INSERT INTO std_standards (id, reference, version, title, body, standard_kind, standard_scope, published_on, text_access, metadata_url, metadata_source_id, patterns, note, added_by)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::text[],$13,$14)
      ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, body = EXCLUDED.body, standard_kind = EXCLUDED.standard_kind, standard_scope = EXCLUDED.standard_scope, published_on = EXCLUDED.published_on,
        text_access = EXCLUDED.text_access, metadata_url = coalesce(std_standards.metadata_url, EXCLUDED.metadata_url), patterns = EXCLUDED.patterns, updated_at = now()
      RETURNING (xmax = 0) AS inserted`,
      [c.id, c.reference, c.version, c.title, c.body, c.standard_kind, c.standard_scope, c.published_on, c.text_access, c.metadata_url, c.metadata_source_id ?? null, patterns, c.note ?? null, by]);
    if ((r.rows[0] as any)?.inserted) created++;
  }
  const total = Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM std_standards`)).rows[0]!.n);
  return { created, total };
}

/** The act an EU Official Journal address names, as "oj:YYYY/N" (ELI or OJ L act-by-act number), or null. */
export function ojActKey(url: string): string | null {
  const u = decodeURIComponent(String(url));
  const eli = /eur-lex\.europa\.eu\/eli\/(?:reg|dir|dec|reg_impl|dec_impl|reg_del|dir_del|dec_del|dir_impl)\/(\d{4})\/(\d+)/i.exec(u);
  if (eli) return `oj:${eli[1]}/${Number(eli[2])}`;
  const oj = /OJ:L_(\d{4})(\d{5})\b/i.exec(u);
  if (oj) return `oj:${oj[1]}/${Number(oj[2])}`;
  return null;
}
