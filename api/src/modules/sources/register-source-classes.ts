// Algorithm Register sources that were LISTED but not ingested (algo_sources.ingested = false): their "kind of record"
// is the default official_register (constants.ts kindOf), which says nothing about the publisher, so the registry would
// class every one of them as an official register (tier 1). This list gives the publisher's real class, checked on the
// publisher's own pages in the source audit of 24 Nov 2026 (reports/SOURCE-AUDIT-REGISTER-SOURCES-2026-11-24.md).
// Applied by the sync (sync.ts fromRegister) only while a person has not edited the row (managed_in_registry).
// Sources not listed here keep the default (official register, tier 1): every one of them was confirmed as one.
import type { Category } from './vocab.js';
export interface RegisterSourceClass { category: Category; official: boolean; tier: 1 | 2 | 3 | 4; trusted?: boolean }
export const REGISTER_SOURCE_BASIS = 'audit: register-source-classes.ts (2026-11-24)';
export const NOT_INGESTED_CLASSES: Record<string, RegisterSourceClass> = {
  'no-ki-oversikt': { category: 'government', official: true, tier: 1 },
  'x-arxiv-2604-15514': { category: 'research', official: false, tier: 3 },
  'x-onconcourse-demos': { category: 'other', official: false, tier: 4, trusted: false },
  'mx-cide-repositorio-algoritmos': { category: 'research', official: false, tier: 3 },
  'us-ms-ai-inventory-report': { category: 'government', official: true, tier: 1 },
  'us-boston-ai-inventory': { category: 'government', official: true, tier: 1 },
  'us-ga-ai-tool-directory': { category: 'government', official: true, tier: 1 },
  'br-cnj-sinapses-models': { category: 'government', official: true, tier: 1 },
  'br-cnj-pesquisa-ia-earlier-waves': { category: 'government', official: true, tier: 1 },
  'co-dashboard-marco-etico-ia': { category: 'government', official: true, tier: 1 },
  'algorithmwatch-automating-society': { category: 'civil_society', official: false, tier: 3 },
  'de-maki': { category: 'government', official: true, tier: 1 },
  'x-cfa-gov-ai-landscape': { category: 'civil_society', official: false, tier: 3 },
  'x-ainow-algorithmic-accountability': { category: 'civil_society', official: false, tier: 3 },
  'x-tag-register-canada': { category: 'research', official: false, tier: 3 },
  'es-eticas-oasi': { category: 'civil_society', official: false, tier: 3 },
  'eu-ai-act-database': { category: 'government', official: true, tier: 1 },
  'gb-plp-tag-register': { category: 'civil_society', official: false, tier: 3 },
  'idb-fairlac-observatorio': { category: 'igo', official: false, tier: 2 },
  'wb-govtech-dataset': { category: 'igo', official: false, tier: 2 },
  'us-longbeach-genai-registry': { category: 'government', official: true, tier: 1 },
  'us-tx-dir-ads-ai-inventory': { category: 'government', official: true, tier: 1 },
  'us-va-ai-registry': { category: 'government', official: true, tier: 1 },
  'us-ky-lrc-ai-report': { category: 'parliament', official: true, tier: 1 },
  'x-madialder-federal-inventory-log': { category: 'other', official: false, tier: 4 },
  'x-eff-atlas-of-surveillance': { category: 'civil_society', official: false, tier: 3 },
  'x-epic-government-ai': { category: 'civil_society', official: false, tier: 3 },
  'x-cdt-inventory-research': { category: 'civil_society', official: false, tier: 3 },
  'itu-un-ai-actions': { category: 'igo', official: false, tier: 2 },
  'au-dta-ai-transparency-statements': { category: 'government', official: true, tier: 1 },
  'nz-algorithm-charter-other-agencies': { category: 'government', official: true, tier: 1 },
  'co-uniandes-sda-colombia': { category: 'research', official: false, tier: 3 },
  'latam-uniandes-ia-alc': { category: 'research', official: false, tier: 3 },
  'oecd-opsi-case-study-library': { category: 'igo', official: false, tier: 2 },
  'aiid-ai-incident-database': { category: 'civil_society', official: false, tier: 3 },
  'uk-plp-tag-register': { category: 'civil_society', official: false, tier: 3 },
  'us-algorithm-tips': { category: 'research', official: false, tier: 3 },
};
