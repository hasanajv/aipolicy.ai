// Vocabularies of the canonical entities (M1.7; docs/ENTITIES-AND-EVIDENCE.md §2). Plain data and pure functions.
import crypto from 'node:crypto';

export const TYPES = {
  CTRY: 'Country', JUR: 'Jurisdiction (sub-national, supranational or international)', AUTH: 'Public authority', DEPT: 'Department or unit of an authority',
  INST: 'Institution (public-authority status not coded)', ORG: 'Organisation (legal form not established)', CO: 'Company',
  SYS: 'AI system', MOD: 'AI model', LAW: 'Law or regulation', STD: 'Standard', CASE: 'Legal case', PUB: 'Research publication',
  // aipolicy 2.0 knowledge graph (migration 287, table ent_types): the node kinds of Pillar 3 that had no type
  GOV: 'Government', REG: 'Regulator', IO: 'International organisation', RINST: 'Research institution', PERS: 'Researcher or named person',
  RISK: 'Risk or type of harm (coding vocabulary)', POL: 'Policy', TECH: 'Technology (coding vocabulary)',
} as const;
export type EntityType = keyof typeof TYPES;
export const isType = (t: unknown): t is EntityType => typeof t === 'string' && t in TYPES;

export const STATUSES = { candidate: 'Candidate (not yet confirmed by a person)', active: 'Active', historical: 'Historical', merged: 'Merged into another entity', rejected: 'Rejected (not an entity)' } as const;
export const CONFIDENCE = { high: 'From a reference list or a dataset record', medium: 'From a structured field of an official register', low: 'From a free-text field' } as const;
export const ALIAS_KINDS = { name: 'Preferred name', alias: 'Other name', spelling: 'Other spelling found in a source', translation: 'Translation', historical: 'Former name', abbreviation: 'Abbreviation', legal_form_variant: 'Legal-form variant' } as const;
export type AliasKind = keyof typeof ALIAS_KINDS;
export const MATCH = { dataset_ref: 'Is the dataset record itself', same_name: 'Same folded name in the same scope', created: 'New candidate created from this name', ambiguous: 'Several entities carry this name (not resolved)', not_a_name: 'Not an organisation name', person: 'Assigned by a person' } as const;
export const ROLES = { public_body: 'Public body (Register entry)', developer: 'Developer', deployer: 'Deployer', issuing_institution: 'Issuing institution', subnational_unit: 'Sub-national unit' } as const;

/** Types that are matched against each other. Names fold-equal within one group and one scope are one entity. */
export const GROUP: Record<EntityType, string> = { CTRY: 'place', JUR: 'place', AUTH: 'public', INST: 'public', DEPT: 'dept', ORG: 'org', CO: 'org', SYS: 'system', MOD: 'model', LAW: 'law', STD: 'law', CASE: 'case', PUB: 'pub',
  GOV: 'public', REG: 'public', IO: 'public', RINST: 'org', PERS: 'person', RISK: 'concept', POL: 'law', TECH: 'concept' };

export const newEntityId = (type: EntityType) => `E-${type}-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

/**
 * Parts of a field that names organisations. Lists are separated by ';' in the sources (Register developers, Incident
 * Map deployers); a trailing web address ("Oribi B.V. – https://…") is kept as a signal, not as part of the name.
 */
export function splitNames(raw: string): { name: string; url: string | null }[] {
  return raw.split(/\s*;\s*/).map((p) => {
    const m = /^(.*?)\s*[–—-]?\s*(https?:\/\/\S+)\s*$/.exec(p);
    return m && m[1] ? { name: m[1].trim(), url: m[2]! } : { name: p.trim(), url: null };
  }).filter((p) => p.name.length > 0);
}

/** A Register public body written "Agency — unit" by the importer (US federal and NYC inventories, and others): the agency and its unit. */
export function splitBody(raw: string): { authority: string; unit: string | null } {
  const i = raw.indexOf(' — ');
  if (i <= 0) return { authority: raw.trim(), unit: null };
  const unit = raw.slice(i + 3).trim();
  return { authority: raw.slice(0, i).trim(), unit: unit || null };
}

// Values that describe the absence or kind of a developer rather than name one. Folded (lower case, no accents).
const NOT_NAMES = new Set(['n/a', 'na', 'none', 'unknown', 'not stated', 'not known', 'not specified', 'unspecified', 'tbd', 'tbc', '-', '--', '?', 'other', 'others', 'various',
  'multiple', 'several', 'external', 'external vendor', 'vendor', 'contractor', 'third party', 'third-party', 'in-house', 'in house', 'inhouse', 'internal', 'internally', 'internally developed',
  'self', 'own development', 'commercial', 'commercial off-the-shelf', 'cots', 'open source', 'open-source', 'proprietary', 'yes', 'no', 'nvt', 'onbekend', 'niet van toepassing', 'intern', 'extern']);

/** True when the text is not an organisation's name (an empty marker, a category word, a bare address, too short or too long). */
export function notAName(name: string): boolean {
  const f = name.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().replace(/[.:;,]+$/, '');
  if (f.length < 2 || f.length > 200) return true;
  if (NOT_NAMES.has(f)) return true;
  if (/^https?:\/\//.test(f) || /^[\d\W_]+$/.test(f)) return true;
  return false;
}

/** An abbreviation the source gives in trailing brackets: "State Board of Elections (SBE)" → SBE. */
export function trailingAbbreviation(name: string): string | null {
  const m = /\(([A-Z][A-Z0-9&.\-]{1,11})\)\s*$/.exec(name);
  return m ? m[1]! : null;
}

/** Status of an entity seeded from a dataset record: active only when a person (not a bulk publication) reviewed it. */
export function seededStatus(published: boolean, verifiedBy: string | null | undefined): 'active' | 'candidate' {
  if (!published || !verifiedBy) return 'candidate';
  return /^snapshot\b|import|publication$/i.test(verifiedBy.trim()) ? 'candidate' : 'active';
}
