// Public AI Procurement Database (database 10, group "The systems"; Monday prompt of 7 Dec 2026, Phase 2 C;
// docs/PROCUREMENT.md; migration 379). Configuration only, on the shared observatory scaffold (modules/observatory).
//
// ONE RECORD = ONE CONTRACT AWARD OR TENDER, as one official notice states it. A notice counts only when the notice itself
// describes an AI or automated-decision system (the quoted words are why_ai_quote); generic IT is excluded. Every value is
// the notice's; a field with no support reads "not stated" (rule 7). The plain summary is ours and is marked.
// register_status 'not_found' ("bought but not registered") is internal: a lead in admin only, never published.
// Published under decision P after the independent check passed (label: not yet reviewed by a person). No AI.
import { defineObservatory } from '../../observatory/registry.js';
import type { CheckItem, FieldDef, FullRecord, VocabMap } from '../../observatory/types.js';

export const NOT_STATED = 'not stated';
export const SUMMARY_MARK = 'summary: aipolicy';
export const NOTICE_KIND: VocabMap = {
  award: { label: 'Contract award', definition: 'A notice that a contract was awarded to one or more suppliers.' },
  tender: { label: 'Tender', definition: 'A notice inviting offers; no supplier chosen yet.' },
};
export const PORTAL: VocabMap = {
  ted: { label: 'Tenders Electronic Daily (EU)' }, sam_gov: { label: 'SAM.gov (US federal)' }, usaspending: { label: 'USAspending (US federal)' },
  contracts_finder: { label: 'Contracts Finder (UK)' }, find_a_tender: { label: 'Find a Tender (UK)' }, other_official: { label: 'Other official portal' },
};
export const BUYER_LEVEL: VocabMap = {
  supranational: { label: 'International or EU body' }, national: { label: 'National' }, regional: { label: 'Regional or state' }, local: { label: 'Local' }, other: { label: 'Other public body' },
};
export const REGISTER_STATUS: VocabMap = {
  linked: { label: 'Linked to a Register entry' }, not_found: { label: 'Not found in the Register (lead for review, never published)' }, not_checked: { label: 'Register not checked yet' },
};
export const SOURCE_TYPES: VocabMap = {
  official_notice: { label: 'The official notice' }, official_portal_record: { label: 'Official portal record (award or spending data)' },
  buyer_page: { label: 'Page of the public buyer' }, official_register: { label: 'Official register' }, other: { label: 'Other' },
};
export const OFFICIAL_SOURCE_TYPES = ['official_notice', 'official_portal_record', 'buyer_page', 'official_register'];
/** The two classification families of the search rules (docs/PROCUREMENT.md §3). */
export const CPV_FAMILIES = ['48000000', '72000000'] as const;

/** The fields that carry the notice's words and should each have a supporting quote (docs/PROCUREMENT.md §2). */
export const QUOTED_FIELDS = ['buyer_name', 'suppliers', 'purpose_quote', 'value_amount', 'procedure_type', 'notice_date', 'award_date', 'contract_period'] as const;

const FIELDS: FieldDef[] = [
  { name: 'title', label: 'Title', kind: 'text', table: 'common', required: true, max: 300, help: 'The notice title as published (shortened where needed).' },
  { name: 'summary', label: 'Summary', kind: 'longtext', table: 'common', max: 3000, help: 'Not shown publicly; the plain summary is "purpose_summary".' },
  { name: 'country', label: 'Country of the buyer', kind: 'country', table: 'common', required: true, filter: true, help: 'ISO code; "EU" for an EU institution.' },
  { name: 'notice_kind', label: 'Kind of notice', kind: 'enum', table: 'specific', vocab: NOTICE_KIND, required: true, filter: true, facet: true },
  { name: 'portal', label: 'Portal', kind: 'enum', table: 'specific', vocab: PORTAL, required: true, filter: true, facet: true },
  { name: 'search_jurisdiction', label: 'Search jurisdiction', kind: 'text', table: 'specific', max: 10, help: 'EU, US or UK: whose search rules found it.' },
  { name: 'buyer_name', label: 'Buyer', kind: 'text', table: 'specific', required: true, max: 400, visibility: 'identity' },
  { name: 'buyer_level', label: 'Level of the buyer', kind: 'enum', table: 'specific', vocab: BUYER_LEVEL, filter: true, facet: true },
  { name: 'buyer_level_stated', label: 'Kind of buyer (notice\'s words)', kind: 'text', table: 'specific', max: 300 },
  { name: 'suppliers', label: 'Supplier(s)', kind: 'list', table: 'specific', help: 'As the notice names them; none for an open tender.' },
  { name: 'purpose_quote', label: 'Purpose (quoted from the notice)', kind: 'longtext', table: 'specific', required: true, max: 6000 },
  { name: 'purpose_summary', label: 'Plain summary (ours)', kind: 'longtext', table: 'specific', max: 1000, help: 'Ours, never the notice\'s: shown with "summary: aipolicy".' },
  { name: 'value_amount', label: 'Value', kind: 'number', table: 'specific', help: 'As stated; empty when the notice states none.' },
  { name: 'value_currency', label: 'Currency', kind: 'currency', table: 'specific' },
  { name: 'value_label', label: 'What the value is', kind: 'text', table: 'specific', max: 200, help: 'The notice\'s label, e.g. "awarded value", "estimated value".' },
  { name: 'procedure_type', label: 'Procedure', kind: 'text', table: 'specific', max: 300 },
  { name: 'notice_date', label: 'Notice date', kind: 'date', table: 'specific', visibility: 'identity', help: 'Not required for publication (docs/PROCUREMENT.md §2): a USAspending award has no notice; then "not stated".' },
  { name: 'award_date', label: 'Award date', kind: 'date', table: 'specific' },
  { name: 'contract_start', label: 'Contract start', kind: 'date', table: 'specific' },
  { name: 'contract_end', label: 'Contract end', kind: 'date', table: 'specific' },
  { name: 'contract_period', label: 'Contract period (notice\'s words)', kind: 'text', table: 'specific', max: 300 },
  { name: 'notice_id', label: 'Official notice id', kind: 'text', table: 'specific', required: true, max: 200, visibility: 'identity' },
  { name: 'notice_url', label: 'Official notice', kind: 'url', table: 'specific', required: true, visibility: 'identity' },
  { name: 'related_notice_ids', label: 'Related notices', kind: 'list', table: 'specific' },
  { name: 'classification_codes', label: 'Classification codes (as stated)', kind: 'list', table: 'specific' },
  { name: 'cpv_families', label: 'Software or IT-services family', kind: 'list', table: 'specific', help: 'Set by rule from the codes: 48000000 (software), 72000000 (IT services).' },
  { name: 'why_ai_quote', label: 'Why it counts as AI (the notice\'s words)', kind: 'longtext', table: 'specific', required: true, max: 3000 },
  { name: 'matched_terms', label: 'Search terms that matched', kind: 'list', table: 'specific' },
  { name: 'search_rules_version', label: 'Search rules', kind: 'text', table: 'specific', max: 20 },
  { name: 'register_entry_id', label: 'Global Algorithm Register entry', kind: 'text', table: 'specific', max: 40, help: 'AR-… where the same system is in the Register.' },
  { name: 'date_retrieved', label: 'Date retrieved', kind: 'date', table: 'specific', required: true },
  { name: 'register_status', label: 'Register check', kind: 'enum', table: 'specific', public: false, vocab: REGISTER_STATUS },
  { name: 'register_note', label: 'How the Register was searched', kind: 'longtext', table: 'specific', public: false, max: 2000 },
  { name: 'possible_duplicate_of', label: 'Possible duplicate of', kind: 'text', table: 'specific', public: false, max: 200 },
  { name: 'check_status', label: 'Independent check', kind: 'enum', table: 'specific', public: false, vocab: { passed: { label: 'Passed' }, uncertain: { label: 'Uncertain' }, failed: { label: 'Failed' } } },
  { name: 'check_notes', label: 'Notes of the check', kind: 'longtext', table: 'specific', public: false, max: 4000 },
  { name: 'held_reason', label: 'Why it is held', kind: 'longtext', table: 'specific', public: false, max: 2000 },
  { name: 'research_notes', label: 'Research notes', kind: 'longtext', table: 'specific', public: false, max: 4000 },
  { name: 'research_id', label: 'Research line', kind: 'text', table: 'specific', public: false, max: 120 },
];

const filled = (v: unknown) => typeof v === 'string' ? v.trim() !== '' && v.trim().toLowerCase() !== NOT_STATED : Array.isArray(v) ? v.length > 0 : v != null;
/** Fields with a value but no supporting quote (claim:<field>). */
export function unquotedFields(r: FullRecord | Record<string, any>): string[] {
  const quoted = new Set(((r as any).claims ?? []).filter((c: any) => c.quote).map((c: any) => c.field));
  return QUOTED_FIELDS.filter((f) => filled(r[f]) && !quoted.has(f) && f !== 'purpose_quote');
}

/** Fixed rule: the CPV families of the search rules present among the stated codes (never guessed). */
export function cpvFamilies(codes: unknown): string[] {
  const list = Array.isArray(codes) ? codes.map(String) : [];
  const out = new Set<string>();
  for (const c of list) {
    const d = c.replace(/^\s*CPV[:\s]*/i, '').match(/^(\d{8})/)?.[1];
    if (!d) continue;
    if (d.startsWith('48')) out.add('48000000');
    if (d.startsWith('72')) out.add('72000000');
  }
  return CPV_FAMILIES.filter((f) => out.has(f));
}

/** Review risk (the owner's queue is sorted by it): high = held or the check not passed, or a likely duplicate;
 *  medium = a field without its quote, no value stated, or the Register not checked; low otherwise. */
export function reviewRisk(r: Record<string, any>, unquoted: number): { level: 'high' | 'medium' | 'low'; rank: number; reasons: string[] } {
  const reasons: string[] = [];
  if (r.held_reason) reasons.push(`held: ${String(r.held_reason).slice(0, 200)}`);
  if (r.check_status && r.check_status !== 'passed') reasons.push(`independent check: ${r.check_status}`);
  if (!r.check_status) reasons.push('independent check not recorded');
  if (r.possible_duplicate_of) reasons.push(`possible duplicate of ${r.possible_duplicate_of}`);
  const high = reasons.length > 0;
  if (unquoted) reasons.push(`${unquoted} field(s) without a supporting quote`);
  if (r.value_amount == null) reasons.push('no value stated');
  if (!r.register_status || r.register_status === 'not_checked') reasons.push('Register not checked');
  const level = high ? 'high' : reasons.length ? 'medium' : 'low';
  return { level, rank: level === 'high' ? 0 : level === 'medium' ? 1 : 2, reasons };
}

function checklist(r: FullRecord): CheckItem[] {
  const items: CheckItem[] = [];
  const notice = filled(r.notice_id) && filled(r.notice_url);
  items.push({ id: 'notice', ok: notice, blocking: true, text: notice ? 'The official notice is linked, with its id' : 'The official notice id and link are needed' });
  const ai = filled(r.why_ai_quote);
  items.push({ id: 'why_ai', ok: ai, blocking: true, text: ai ? 'The notice\'s own words show it is an AI or automated-decision system' : 'Quote the notice\'s words that describe an AI or automated-decision system (generic IT is excluded)' });
  const purpose = filled(r.purpose_quote);
  items.push({ id: 'purpose', ok: purpose, blocking: true, text: purpose ? 'The purpose is quoted from the notice' : 'The purpose needs the notice\'s words' });
  const unq = unquotedFields(r);
  items.push({ id: 'quotes', ok: !unq.length, warn: true, text: unq.length ? `Fields without a supporting quote: ${unq.join(', ')}` : 'Every field has its supporting quote' });
  if (r.value_amount != null && !filled(r.value_currency)) items.push({ id: 'currency', ok: false, warn: true, text: 'A value is recorded without its currency' });
  if (r.register_entry_id) items.push({ id: 'register', ok: true, text: `Linked to the Global Algorithm Register entry ${r.register_entry_id}` });
  if (r.check_status && r.check_status !== 'passed') items.push({ id: 'check', ok: false, warn: true, text: `The independent check was not passed (${r.check_status}): held for the owner` });
  if (r.held_reason) items.push({ id: 'held', ok: false, warn: true, text: `Held for the owner: ${String(r.held_reason).slice(0, 300)}` });
  return items;
}

function normalise(r: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  if (r.classification_codes !== undefined) out.cpv_families = cpvFamilies(r.classification_codes);
  if (r.register_entry_id !== undefined) out.register_status = r.register_entry_id ? 'linked' : (r.register_status === 'linked' ? 'not_checked' : r.register_status ?? null);
  const d = r.award_date ?? r.notice_date;
  if (d) out.date_key = d;
  return out;
}

export const PUBLIC_PROCUREMENT = defineObservatory({
  dataset: 'public-procurement', recordType: 'ppr_contracts', prefix: 'PP', label: 'Contract', plural: 'Public AI Procurement Database', apiPath: '/v1/public-procurement', slug: 'public-procurement', area: 'observatories',
  fields: FIELDS, sourceTypes: SOURCE_TYPES, officialSourceTypes: OFFICIAL_SOURCE_TYPES, statusField: 'notice_kind', publicSummary: false,
  checklist, normalise,
  searchText: (r) => [r.buyer_name, ...(Array.isArray(r.suppliers) ? r.suppliers : []), r.purpose_quote, r.purpose_summary, r.notice_id, r.why_ai_quote].filter(Boolean).join(' '),
  card: (r) => ({ buyer: r.buyer_name ?? null, suppliers: r.suppliers ?? [], notice_kind: r.notice_kind ?? null, notice_kind_label: NOTICE_KIND[r.notice_kind]?.label ?? null,
    portal_label: PORTAL[r.portal]?.label ?? null, value_amount: r.value_amount ?? null, value_currency: r.value_currency ?? null, notice_url: r.notice_url ?? null, register_entry_id: r.register_entry_id ?? null }),
  keywords: ['artificial intelligence', 'machine learning', 'automated decision', 'algorithm', 'chatbot', 'large language model', 'computer vision', 'facial recognition', 'procurement', 'tender', 'contract award'],
  staleAfterDays: 183,
  sorts: { buyer: 'lower(x.buyer_name)', notice: 'x.notice_date', value: 'x.value_amount', kind: 'x.notice_kind' },
  methodology: {
    wording: 'approved',   // decision P (owner, 2 Dec 2026): published for this job, listed in docs/WORDING-PACK-MONDAY.md for review
    rules: [
      { id: 'one_notice', text: 'One record is one contract award or tender, as one official notice states it.' },
      { id: 'counts_as_ai', text: 'A notice counts only when the notice itself describes an AI or automated-decision system. The words that matched are quoted. Generic IT is excluded.' },
      { id: 'search_rules', text: 'Notices are found with written search rules (keyword lists in the notice language and classification codes), published before the search and changed only with a dated, explained new version.' },
      { id: 'sources', text: 'Every record links to the official notice on the public portal. Other trackers and news are never cited as the source.' },
      { id: 'not_stated', text: 'Every field is as the notice states it. A field the notice does not address reads "not stated". The plain summary is ours and is marked.' },
      { id: 'review', text: 'A record is published after an independent check against its notice. Until a person has reviewed it, it is labelled as not yet reviewed by a person.' },
    ],
    limitations: ['Not every public purchase of AI is published as a notice, and a purchase described in other words is not found.', 'A notice is not proof that a system was delivered or used.'],
  },
});
