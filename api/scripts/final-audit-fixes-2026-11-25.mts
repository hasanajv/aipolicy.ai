// Fixes of the final data and link audit of 25 November 2026 (reports/FINAL-DATA-LINK-AUDIT-2026-11-25.md).
// Reproducible and idempotent: run it again and nothing changes. No record is deleted here; nothing is unpublished
// except the one duplicate record, which is merged (archived with a pointer, its address forwards), never deleted.
//
//   npx tsx scripts/final-audit-fixes-2026-11-25.mts --db <DATABASE_URL> [--dry-run]
//
// Part 1 (25 Nov 2026, first run), and only this:
//   1. Dead links that the record itself had already replaced. The Law & Standards source repair of 24 November 2026 gave
//      four records a working official address, but three copies of the old, now dead address stayed public:
//      the record's entry under "Developments" (intel_developments.source_url), the evidence list of the Governance
//      observations derived from the record (gov_observations.evidence_refs[].official_url), and, for Singapore, the
//      country-level source attached to two institutions (intel_evidence.url). Each is set to the address in MOVED below:
//      the publisher's own address, already the record's official source, opened on 25 November 2026 (HTTP 200).
//   2. The coverage matrix (GET /v1/coverage, "Coverage by jurisdiction") is recomputed: it was last computed on
//      24 November 2026 09:07 UTC, before the observatories were published, and showed 0 published records for six
//      databases that GET /v1/datasets reports as populated.
//   3. The search index and the versioned dataset snapshots follow, as after every publication step.
// A fresh import needs none of step 1 for records and observations (the seed already carries the working official
// addresses; developments and derived observations are created from them); the one seed line behind the institution
// link is corrected in data/snapshot-2026-11/east_asia_pacific.json (test/seed-reproduces-audits.test.ts).
//
// Part 2 (25 Nov 2026, owner's approval "Yes, fix all" of the audit's section 5), and only this:
//   A. DEAD_SECONDARY: eight dead or mismatched secondary source links of published Law & Standards items are removed
//      (the evidence row; the full row goes into the activity log). Each item keeps at least one other source that opened
//      on 25 Nov 2026 (WORKING); an item that would keep none is held for an editor instead (state "awaiting
//      verification", as the source audit of 24 Nov 2026 did) and its link is left in place.
//   B/C. REGISTER_SOURCES: the Algorithm Register source list. The five Socrata data files move from the retired export
//      address (HTTP 410 "feature_deprecated") to the dataset's SODA address /resource/<id>.csv (the collector,
//      src/algorithms/adapters/open-data.ts, reads the same address); the Dutch mandate letter and the French guide page
//      get the publisher's current official address of the same document; Eticas OASI keeps its entry without an
//      address (no current page exists). The source registry (src_sources) follows by its own sync.
//   F1. The duplicate China "Global AI Governance Action Plan" is merged into the international record by the Hub's own
//      merge (applySnapshotMerges, data/snapshot-2026-11/verification/final-audit-2026-11-25.json).
//   F2. UK AI (Regulation) Bill [HL] and Canada's AIDA: their status stays empty, the platform's "not stated" value (see
//      STATUS_CHECKED; the official sources say the bills ended with their session, a state the status list has no value
//      for). Only an activity-log line records the check.
//   F3. IA-F97517B5: two source titles that were cut off inside a web address get the documents' own titles from the
//      publisher's catalogue (open.canada.ca).
//   F4. DEVELOPMENT_ADDRESSES: ten developments still showed an address their record no longer cites; each now shows the
//      record's current official address (none, where the source repair removed it).
//   T. Public text that named internal files ("docs/architecture/DECISIONS.md", "reports/VERIFY-…md",
//      "reports/SOURCE-REPAIR-…md") now reads "Owner decision of 24 November 2026, after an independent source check" or
//      simply leaves the file name out (publicWording). Current values and the public Law & Standards history are
//      rewritten; the admin-only history tables (rec_versions, pub_events, obs_history) and the holds keep their text.
//      The Governance decision log (gov_indicator_approvals) is append-only; its trigger is switched off for this one
//      text update inside a transaction and switched on again, and the old text goes into the activity log.
//   Then coverage, the search index and the dataset snapshots are recomputed.
// A fresh import reproduces all of Part 2 from the seed and the code (test/seed-reproduces-audits.test.ts).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../src/open-db.js';
import type { Db } from '../src/db.js';
import { runCoverage } from '../src/jobs/coverage.js';
import { syncSearch } from '../src/modules/search/sync.js';
import { snapshotAll } from '../src/jobs/dataset-snapshots.js';
import { setRecordState } from '../src/intel/records.js';
import { applySnapshotMerges } from '../src/intel/snapshot-publish.js';
import { recordVersion } from '../src/modules/publishing/versions.js';
import { syncRegistry } from '../src/modules/sources/sync.js';
import { OWNER_DECISION_TEXT } from '../src/jobs/initial-collections-2026-11.js';
import '../src/modules/datasets/index.js';
import { observatory } from '../src/modules/observatory/registry.js';

const BY = 'final-audit-fixes-2026-11-25';
/** old (dead) address → the publisher's working address, with what the audit saw on 25 November 2026. */
export const MOVED: { from: string; to: string; evidence: string; institutions?: boolean }[] = [
  { from: 'https://www.gov.cn/zhengceku/202310/content_6908045.htm', to: 'https://www.gov.cn/zhengce/zhengceku/202310/content_6908045.htm',
    evidence: 'Old address HTTP 404. New address HTTP 200 on the same site with the same document number (content_6908045), page title "关于印发《科技伦理审查办法（试行）》的通知"; it is the record\'s official source since the repair of 24 Nov 2026.' },
  { from: 'https://www.smartnation.gov.sg/nais/', to: 'https://www.smartnation.gov.sg/initiatives/national-ai-strategy/', institutions: true,
    evidence: 'Old address HTTP 404. New address HTTP 200 on the same site, page title "National AI Strategy | Smart Nation Singapore"; it is the record\'s official source since the repair of 24 Nov 2026.' },
  { from: 'https://www.pdpc.gov.sg/guidelines-and-consultation/2024/02/advisory-guidelines-on-use-of-personal-data-in-ai-recommendation-and-decision-systems',
    to: 'https://www.pdpc.gov.sg/-/media/files/pdpc/pdf-files/advisory-guidelines/advisory-guidelines-on-the-use-of-personal-data-in-ai-recommendation-and-decision-systems.pdf',
    evidence: 'Old address (the announcement page) HTTP 404. New address HTTP 200 on the same site: the guidelines themselves (PDF); it is the record\'s official source since the repair of 24 Nov 2026.' },
  { from: 'https://www.srbija.gov.rs/tekst/en/151323/strategy-for-the-development-of-artificial-intelligence-in-the-republic-of-serbia-for-the-period-2020-2025.php',
    to: 'https://ai.gov.rs/vest/en/1296/serbia-adopts-strategy-for-the-development-of-artificial-intelligence-for-the-period-20252030.php',
    evidence: 'Old address redirects to the government home page (and was the 2020-2025 strategy, not the 2025-2030 strategy the entry is about). New address HTTP 200, the Serbian government\'s AI portal, page title "Serbia Adopts Strategy for the Development of Artificial Intelligence for the Period 2025–2030"; it is the record\'s official source since the repair of 24 Nov 2026. Applied to the record\'s development and derived observation only, not to the institution that cites the 2020-2025 text.' },
];

// ------------------------------------------------------------------ Part 2 data (owner's approval of 25 Nov 2026)

/** A. Dead or mismatched secondary links of published Law & Standards items (audit 5.A), as found on 25 Nov 2026. */
export const DEAD_SECONDARY: { url: string; subject: 'record' | 'institution'; country: string; found: string }[] = [
  { url: 'https://www.nippon.com/en/news/yjj2025122300289', subject: 'record', country: 'JP', found: 'HTTP 404 (news item expired), again on 25 Nov 2026' },
  { url: 'https://www.nippon.com/en/news/yjj2025122300289', subject: 'institution', country: 'JP', found: 'HTTP 404 (news item expired), again on 25 Nov 2026' },
  { url: 'https://cms.law/en/per/publication/inteligencia-artificial-el-10-de-setiembre-vence-el-primer-plazo-de-adecuacion-a-la-ley-n.-31814-para-los-sectores-de-salud-educacion-justicia', subject: 'institution', country: 'PE', found: 'HTTP 410 Gone, again on 25 Nov 2026' },
  { url: 'https://www.legal500.com/developments/thought-leadership/legislative-updates-in-the-field-of-artificial-intelligence-and-personal-data-regulation-uzbekistan/', subject: 'institution', country: 'UZ', found: 'HTTP 404, again on 25 Nov 2026' },
  { url: 'https://www.srbija.gov.rs/tekst/en/151323/strategy-for-the-development-of-artificial-intelligence-in-the-republic-of-serbia-for-the-period-2020-2025.php', subject: 'institution', country: 'RS', found: 'forwards to the government home page, again on 25 Nov 2026' },
  { url: 'https://law.ungovr.org/ai/ps', subject: 'institution', country: 'PS', found: 'mismatch: forwards to lexlint.io/law, a commercial product page that does not name the institution (25 Nov 2026)' },
  { url: 'https://law.ungovr.org/ai/tj', subject: 'institution', country: 'TJ', found: 'mismatch: forwards to lexlint.io/law, a commercial product page that does not name the institution (25 Nov 2026)' },
];
/** Addresses of the items' other sources that opened (HTTP 200, the cited page) on 25 Nov 2026, before the removal. */
export const WORKING = new Set([
  'https://www8.cao.go.jp/cstp/ai/ai_plan/aiplan_eng_20260714.pdf',
  'https://www.gob.pe/institucion/pcm/normas-legales/7133522-115-2025-pcm',
  'https://kun.uz/en/news/2026/01/21/uzbekistan-tightens-oversight-of-ai-with-penalties-for-data-misuse',
  'https://kun.uz/en/news/2026/03/16/uzbekistan-introduces-ethical-guidelines-for-ai-use',
  'https://www.mofo.com/artificial-intelligence/uzbekistan',
  'https://cms.law/en/int/expert-guides/ai-regulation-scanner/serbia',
  'https://www.trade.gov/market-intelligence/west-bank-palestinian-national-strategy-artificial-intelligence',
  'https://timesca.com/un-adopts-ai-resolution-for-central-asia-at-tajikistans-initiative/',
]);

const SODA = (host: string, id: string) => ({ from: `https://${host}/api/views/${id}/rows.csv?accessType=DOWNLOAD`, to: `https://${host}/resource/${id}.csv` });
const SODA_EVIDENCE = 'The platform retired the export address in October 2026 (HTTP 410, "code": "feature_deprecated"); the dataset\'s SODA address answers HTTP 200 with the same rows (25 Nov 2026). The collector reads it (src/algorithms/adapters/open-data.ts).';
/** B and C. The Algorithm Register source list: field, old value (or text), new value (null = no address). */
export const REGISTER_SOURCES: { id: string; field: 'data_url' | 'url' | 'mandate'; from: string; to: string | null; evidence: string }[] = [
  { id: 'us-nyc-algorithmic-tools', field: 'data_url', ...SODA('data.cityofnewyork.us', 'jaw4-yuem'), evidence: SODA_EVIDENCE },
  { id: 'us-ny-state-ai-inventory', field: 'data_url', ...SODA('data.ny.gov', 'fgvt-qr4i'), evidence: SODA_EVIDENCE },
  { id: 'us-ct-ai-inventory', field: 'data_url', ...SODA('data.ct.gov', '8kut-uzcx'), evidence: SODA_EVIDENCE },
  { id: 'us-sf-ai-use-inventory', field: 'data_url', ...SODA('data.sf.gov', '9tj4-z32q'), evidence: SODA_EVIDENCE },
  { id: 'es-ct-registre-ia', field: 'data_url', ...SODA('analisi.transparenciacatalunya.cat', '2auv-ctwd'), evidence: SODA_EVIDENCE },
  { id: 'nl-algoritmeregister', field: 'mandate', from: 'https://www.rijksoverheid.nl/documenten/kamerstukken/2022/12/21/kamerbrief-over-het-algoritmeregister', to: 'https://zoek.officielebekendmakingen.nl/kst-26643-950.html',
    evidence: 'Old address HTTP 404 (also its new rijksoverheid.nl form). New address HTTP 200: the official publication of the same letter, Kamerstuk 26 643 nr. 950, "Brief van de Staatssecretaris van Binnenlandse Zaken en Koninkrijksrelaties", Den Haag, 21 december 2022, on the register published that day at algoritmes.overheid.nl (officielebekendmakingen.nl, the government\'s official publication site).' },
  ...['fr-la-rochelle-ville', 'fr-la-rochelle-cda', 'fr-idf-region', 'fr-antibes', 'fr-nantes-metropole', 'fr-paris', 'fr-lille-mel'].map((id) => ({ id, field: 'mandate' as const,
    from: 'https://guides.data.gouv.fr/autres-ressources-utiles/les-algorithmes-publics-pourquoi-et-comment-les-expliquer/fiche-pratique-linventaire-des-principaux-traitements-algorithmiques',
    to: 'https://guides.data.gouv.fr/guides/autres-ressources-utiles/les-algorithmes-publics-pourquoi-et-comment-les-expliquer/fiche-pratique-linventaire-des-principaux-traitements-algorithmiques',
    evidence: 'Old address HTTP 404 (the guide was reorganised under /guides/). New address HTTP 200 on the same site (listed in guides.data.gouv.fr/guides/sitemap-pages.xml), page title "Fiche pratique : l\'inventaire des principaux traitements algorithmiques | Guides de data.gouv.fr"; it states the CRPA obligation for bodies with more than 50 FTE / communes of more than 3,500 inhabitants.' })),
  { id: 'es-eticas-oasi', field: 'url', from: 'https://eticasfoundation.org/oasi/register/', to: null,
    evidence: 'Old address HTTP 404 (also /oasi/). The Eticas Foundation\'s current site (eticasfoundation.org, sitemap of 31 pages, 25 Nov 2026) has no OASI page: no current official address exists. The source stays listed (not taken in) without an address.' },
];

/** F2. Checked on 25 Nov 2026 in the official sources; no status of the Hub's list fits, so it stays "not stated". */
export const STATUS_CHECKED: { public_key: string; finding: string }[] = [
  { public_key: 'artificial-intelligence-regulation-bill-hl-gb', finding: 'UK Parliament Bills API (bills-api.parliament.uk/api/v1/Bills/3942): current stage "1st reading" (House of Lords, 4 March 2025), not withdrawn, not defeated, not an Act, included only in session 2024-26, which ended on 29 April 2026 (whatson-api.parliament.uk sessions list). The bill ended with the session; the Hub\'s legal status list has no value for a bill that fell ("withdrawn" means withdrawn before adoption), so the status stays not stated.' },
  { public_key: 'artificial-intelligence-and-data-act-aida-part-3-of-bill-c-27-ca', finding: 'LEGISinfo (parl.ca/legisinfo/en/bill/44-1/c-27): "The information below relates to a prior session", 44th Parliament, 1st session, 22 November 2021 to 6 January 2025; last stage consideration in committee; report stage, third reading and every Senate stage "Not reached". The bill ended with the session; the Hub\'s legal status list has no value for a bill that died on the Order Paper, so the status stays not stated.' },
];

/** F3. Source titles cut off inside a web address → the documents' own titles in the publisher's catalogue. */
export const SOURCE_TITLES: { record: string; urlPart: string; title: string }[] = [
  { record: 'IA-F97517B5', urlPart: '/resource/073492ef-c9a2-4e9c-b9f7-92f1140ce62e/', title: 'Gender-Based Analysis Plus - Automated triage and positive eligibility determinations of International Experience Canada Work Permit Applications' },
  { record: 'IA-F97517B5', urlPart: '/resource/e8f6ca6b-c2ca-42c7-97d8-394fe7663382/', title: 'Peer Review of the International Experience Canada Work Permit Eligibility Model - Executive Summary (English)' },
];
const TITLE_EVIDENCE = 'Resource names in the publisher\'s catalogue (open.canada.ca/data/api/action/package_show?id=b4a417f7-5040-4328-9863-bb8bbb8568c3), 25 Nov 2026.';

/** F4. Development addresses the record no longer cites (audit 5.E.4), each brought to the record's current official address. */
export const DEVELOPMENT_ADDRESSES = [
  'https://www.legisquebec.gouv.qc.ca/en/document/cs/p-39.1', 'https://www.bk.admin.ch/en/regulation', 'https://www.gesetze-im-internet.de/ki-mig/BJNR0DF0B0026.html',
  'https://digital-strategy.ec.europa.eu/en/policies/code-practice-ai-generated-content', 'https://moc.gov.gh/2026/04/24/ghana-launches-national-ai-strategy-to-drive-digital-transformation-and-economic-growth/',
  'https://www.raadvanstate.nl/publicaties/consultaties/wetsvoorstel-uitvoeringswet-ai/', 'https://www.eld.gov.sg/', 'https://zakon.rada.gov.ua/laws/show/1556-2020-%D1%80',
  'https://www.nysenate.gov/legislation/bills/2025/S6953', 'https://leginfo.legislature.ca.gov/faces/billNavClient.xhtml?bill_id=202320240SB942',
];

/** T. Public wording without internal file names. Pure; idempotent (a text without them is returned unchanged). */
export function publicWording(t: string): string {
  return t
    .replace(/Owner decision of 24 Nov 2026 \(docs\/architecture\/DECISIONS\.md, "Publish the initial collections after checking"\), after the independent (?:source check|check of the definitions) \(reports\/[A-Za-z0-9._-]*\)/g, OWNER_DECISION_TEXT)
    .replace(/Owner decision 24 Nov 2026: published after independent source check \(reports\/[A-Za-z0-9._-]*\)\./g, `${OWNER_DECISION_TEXT}.`)
    .replace(/Owner decision 24 Nov 2026: approved after independent check \(reports\/[A-Za-z0-9._-]*\);/g, `${OWNER_DECISION_TEXT};`)
    .replace(/ ?\((?:reports|docs)\/(?:architecture\/)?(?:[A-Z][A-Z0-9_]*(?:-[A-Za-z0-9_]*)+(?:\.md)?|[A-Z][A-Z0-9_-]*\.md)(?:, "[^"]*")?\)/g, '')
    // a stored text that had been cut inside the file name lost the closing bracket of the decision (ev_verification.basis)
    .split(`(${OWNER_DECISION_TEXT}: `).join(`(${OWNER_DECISION_TEXT}): `);
}
/** Public text columns that carried internal file names on 25 Nov 2026 (key column, text column). */
const TEXT_COLUMNS: { table: string; key: string; column: string; appendOnly?: string }[] = [
  { table: 'obs_records', key: 'id', column: 'approval_decision' },
  { table: 'ev_verification', key: 'id', column: 'basis' },
  { table: 'gov_indicators', key: 'id', column: 'methodology_ref' },
  { table: 'gov_indicators', key: 'id', column: 'approval_note' },
  { table: 'gov_indicator_approvals', key: 'id', column: 'methodology_ref', appendOnly: 'gov_indicator_approvals_append_only' },
  { table: 'gov_indicator_approvals', key: 'id', column: 'note', appendOnly: 'gov_indicator_approvals_append_only' },
  { table: 'gov_observations', key: 'id', column: 'decision_note' },
  { table: 'gov_observations', key: 'id', column: 'confirmation_decision' },
  { table: 'intel_record_versions', key: 'id', column: 'reason' },
];
const FILE_NAME = String.raw`\((reports|docs)/`;

export interface Part2Counts { secondary_removed: number; held: number; register_fields: number; merged: number; status_checked: number; titles: number; developments: number; texts: Record<string, number>; registry_updated: number }

export async function applyPart2(db: Db, o: { dry: boolean; log: (action: string, target: string, detail: Record<string, unknown>) => Promise<void>; print: (s: string) => void }): Promise<Part2Counts> {
  const { dry, log, print } = o;
  const out: Part2Counts = { secondary_removed: 0, held: 0, register_fields: 0, merged: 0, status_checked: 0, titles: 0, developments: 0, texts: {}, registry_updated: 0 };
  const dead = new Set(DEAD_SECONDARY.map((d) => d.url));

  // A. dead secondary links
  for (const d of DEAD_SECONDARY) {
    const t = d.subject === 'record' ? 'intel_records' : 'intel_institutions', col = d.subject === 'record' ? 'record_id' : 'institution_id';
    const rows = (await db.query<any>(`SELECT e.*, s.id::text AS subject_id, ${d.subject === 'record' ? 's.title' : 's.name'} AS subject_name FROM intel_evidence e JOIN ${t} s ON s.id = e.${col}
      WHERE e.url = $1 AND s.country = $2 AND s.state = 'published' AND s.deleted_at IS NULL ORDER BY e.id`, [d.url, d.country])).rows;
    for (const e of rows) {
      const others = (await db.query<{ url: string }>(`SELECT DISTINCT url FROM intel_evidence WHERE ${col} = $1 AND id <> $2`, [e.subject_id, e.id])).rows.map((r) => r.url).filter((u) => !dead.has(u));
      const working = others.filter((u) => WORKING.has(u));
      if (!working.length) {
        // would be left without a working source: hold it for an editor, keep the link
        const reason = `Final audit 25 Nov 2026: held for an editor. Its source ${d.url} is dead (${d.found}) and no other source opened on 25 Nov 2026.`;
        if (!dry) {
          if (d.subject === 'record') await setRecordState(db, e.subject_id, 'awaiting_verification', BY, reason);
          else { await db.query(`UPDATE intel_institutions SET state = 'awaiting_verification', updated_at = now() WHERE id = $1`, [e.subject_id]); await recordVersion(db, 'intel_institutions', e.subject_id, { by: BY, reason, origin: BY }); }
        }
        await log('held a Law & Standards item left without a working source (final audit 25 Nov 2026)', e.subject_id, { item: e.subject_name, url: d.url, found: d.found, other_sources: others });
        print(`HELD ${d.subject} · ${d.country} · ${e.subject_name} · no other working source`); out.held++;
        continue;
      }
      if (!dry) {
        await db.query(`DELETE FROM intel_evidence WHERE id = $1`, [e.id]);
        await recordVersion(db, t, e.subject_id, { by: BY, reason: `Final audit 25 Nov 2026: dead secondary source removed (${d.url})`, origin: BY });
      }
      const row: Record<string, unknown> = { ...e };
      delete row.subject_id; delete row.subject_name;
      await log(`removed a dead secondary source of a Law & Standards ${d.subject} (final audit 25 Nov 2026)`, e.subject_id, { item: e.subject_name, country: d.country, url: d.url, found: d.found, kept_working_sources: working, removed_row: row });
      print(`secondary source removed · ${d.subject} · ${d.country} · ${e.subject_name} · ${d.url} (keeps ${working.length} working: ${working.join(', ')})`); out.secondary_removed++;
    }
  }

  // B and C. Algorithm Register source list
  for (const r of REGISTER_SOURCES) {
    const cur = (await db.query<any>(`SELECT id, url, data_url, mandate FROM algo_sources WHERE id = $1`, [r.id])).rows[0];
    if (!cur) { print(`register source ${r.id} not in this database`); continue; }
    const old: string | null = cur[r.field];
    let next: string | null;
    if (r.field === 'mandate') { if (!old || !old.includes(r.from)) continue; next = old.split(r.from).join(r.to ?? ''); }
    else { if (old !== r.from) continue; next = r.to; }
    if (!dry) await db.query(`UPDATE algo_sources SET ${r.field} = $2, updated_at = now() WHERE id = $1`, [r.id, next]);
    await log(`corrected a dead address in the Algorithm Register source list (final audit 25 Nov 2026)`, r.id, { field: r.field, from: r.from, to: r.to, evidence: r.evidence });
    print(`register source · ${r.id} · ${r.field} · ${r.from} → ${r.to ?? '(no address)'}`); out.register_fields++;
  }
  if (out.register_fields && !dry) { const s = await syncRegistry(db); out.registry_updated = s.stats.updated; print(`source registry synchronised (${s.stats.updated} updated)`); }

  // F1. duplicate China record: the Hub's merge
  if (!dry) for (const m of await applySnapshotMerges(db, BY)) {
    await log('merged a duplicate Law & Standards record into the record of the same instrument (final audit 25 Nov 2026)', m.dropped_id, { merged_into: m.kept_id, drop_key: m.drop, keep_key: m.keep });
    print(`merged · ${m.drop} → ${m.keep}`); out.merged++;
  }
  else {
    const n = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM intel_records WHERE public_key = 'global-ai-governance-action-plan-cn' AND merged_into IS NULL AND state = 'published'`)).rows[0]!.n;
    if (n) { print('merged · 2026-11/instrument/CN//global-ai-governance-action-plan → 2026-11/international/china_global_ai_governance_action_plan'); out.merged += n; }
  }

  // F2. status of two lapsed bills: checked, stays "not stated"
  for (const s of STATUS_CHECKED) {
    const r = (await db.query<any>(`SELECT id::text AS id, title, status FROM intel_records WHERE public_key = $1 AND state = 'published' AND merged_into IS NULL`, [s.public_key])).rows[0];
    if (!r || r.status != null) continue;
    const seen = (await db.query(`SELECT 1 FROM admin_audit WHERE actor_name = $1 AND target = $2 AND action LIKE 'checked the status%'`, [BY, r.id])).rows.length;
    if (seen) continue;
    await log('checked the status of a Law & Standards record in the official source; it stays not stated (final audit 25 Nov 2026)', r.id, { title: r.title, finding: s.finding });
    print(`status checked · ${r.title} · stays not stated`); out.status_checked++;
  }

  // F3. cut-off source titles
  for (const s of SOURCE_TITLES) {
    const rows = (await db.query<any>(`SELECT id, title FROM obs_sources WHERE record_id = $1 AND position($2 in url) > 0 AND title IS DISTINCT FROM $3`, [s.record, s.urlPart, s.title])).rows;
    for (const r of rows) {
      if (!dry) await db.query(`UPDATE obs_sources SET title = $2 WHERE id = $1`, [r.id, s.title]);
      await log('replaced a cut-off source title by the document\'s own title (final audit 25 Nov 2026)', s.record, { source_id: r.id, from: r.title, to: s.title, evidence: TITLE_EVIDENCE });
      print(`source title · ${s.record} · ${s.title}`); out.titles++;
    }
  }

  // F4. developments that show an address their record no longer cites
  const devs = (await db.query<any>(`SELECT d.id, d.headline, d.source_url, r.official_url, r.id::text AS record_id FROM intel_developments d JOIN intel_records r ON r.id = d.record_id
    WHERE d.source_url = ANY($1::text[]) AND d.source_url IS DISTINCT FROM r.official_url AND r.state = 'published'
      AND NOT EXISTS (SELECT 1 FROM intel_evidence e WHERE e.record_id = r.id AND e.url = d.source_url) ORDER BY d.id`, [DEVELOPMENT_ADDRESSES])).rows;
  for (const d of devs) {
    if (!dry) await db.query(`UPDATE intel_developments SET source_url = $2, last_checked_at = now() WHERE id = $1`, [d.id, d.official_url]);
    await log('brought the address of a development in line with its record (final audit 25 Nov 2026)', d.id, { headline: d.headline, record: d.record_id, from: d.source_url, to: d.official_url });
    print(`development · ${d.headline.slice(0, 70)} · ${d.source_url} → ${d.official_url ?? '(none: the record cites no official address)'}`); out.developments++;
  }

  // T. internal file names in public text
  const obsTouched = new Map<string, Set<string>>();
  for (const c of TEXT_COLUMNS) {
    const rows = (await db.query<any>(`SELECT ${c.key}::text AS k, ${c.column} AS v${c.table === 'obs_records' ? ', dataset' : ''} FROM ${c.table} WHERE ${c.column} ~ $1`, [FILE_NAME])).rows;
    const changes = rows.map((r) => ({ ...r, nv: publicWording(r.v) })).filter((r) => r.nv !== r.v);
    if (!changes.length) continue;
    out.texts[`${c.table}.${c.column}`] = changes.length;
    print(`text · ${c.table}.${c.column} · ${changes.length} row(s) without internal file names`);
    if (dry) continue;
    const apply = async (tx: Db) => {
      if (c.appendOnly) await tx.query(`ALTER TABLE ${c.table} DISABLE TRIGGER ${c.appendOnly}`);
      for (const r of changes) await tx.query(`UPDATE ${c.table} SET ${c.column} = $2 WHERE ${c.key}::text = $1`, [r.k, r.nv]);
      if (c.appendOnly) await tx.query(`ALTER TABLE ${c.table} ENABLE TRIGGER ${c.appendOnly}`);
    };
    if (c.appendOnly) await db.transaction(apply); else await apply(db);
    if (c.table === 'obs_records') for (const r of changes) { const s = obsTouched.get(r.dataset) ?? new Set<string>(); s.add(r.k); obsTouched.set(r.dataset, s); }
    // one log line per column, with every old text (the activity log is append-only and keeps them)
    await log('removed internal file names from public text (final audit 25 Nov 2026)', `${c.table}.${c.column}`,
      { rows: changes.length, to_examples: [...new Set(changes.map((r) => r.nv))].slice(0, 5), from: Object.fromEntries(changes.map((r) => [r.k, r.v])) });
  }
  // the shared record versions follow the observatory records whose text changed
  if (!dry) for (const [dataset, ids] of obsTouched) {
    const def = observatory(dataset);
    if (def) await recordVersion(db, def.recordType, [...ids], { by: BY, reason: 'Final audit 25 Nov 2026: internal file names removed from the approval text; no value changed', origin: BY });
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const arg = (name: string) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; };
  const url = arg('--db') ?? process.env.DATABASE_URL;
  if (!url) { console.error('Give the database with --db or DATABASE_URL.'); process.exit(2); }
  const dry = process.argv.includes('--dry-run');
  const db = await openDb(url);
  try {
    let changed = 0;
    const log = async (action: string, target: string, detail: Record<string, unknown>) => {
      if (!dry) await db.query(`INSERT INTO admin_audit (actor_id, actor_name, action, target, detail) VALUES (NULL, $1, $2, $3, $4::jsonb)`, [BY, action, target, JSON.stringify(detail)]);
    };
    console.log('Part 1 (dead addresses already replaced in the record):');
    for (const m of MOVED) {
      // 1a. Developments: only where the development belongs to a published record whose official address is the new one.
      const devs = (await db.query<{ id: string; headline: string }>(`SELECT d.id, d.headline FROM intel_developments d JOIN intel_records r ON r.id = d.record_id
        WHERE d.source_url = $1 AND r.official_url = $2`, [m.from, m.to])).rows;
      for (const d of devs) {
        if (!dry) await db.query(`UPDATE intel_developments SET source_url = $2, last_checked_at = now() WHERE id = $1`, [d.id, m.to]);
        await log('replaced a dead source address of a development (final audit 25 Nov 2026)', d.id, { headline: d.headline, from: m.from, to: m.to, evidence: m.evidence });
        console.log(`development · ${d.headline.slice(0, 70)} · ${m.from} → ${m.to}`); changed++;
      }
      // 1b. Governance observations: the copy of the record's official address kept in the evidence list.
      const obs = (await db.query<{ id: number; indicator_id: string; jurisdiction: string; evidence_refs: any[] }>(`SELECT id, indicator_id, jurisdiction, evidence_refs FROM gov_observations
        WHERE jsonb_typeof(evidence_refs) = 'array' AND evidence_refs @> $1::jsonb`, [JSON.stringify([{ official_url: m.from }])])).rows;
      for (const o of obs) {
        const refs = [];
        for (const ref of o.evidence_refs) {
          if (ref?.official_url !== m.from || ref?.type !== 'intel_records') { refs.push(ref); continue; }
          const now = (await db.query<{ official_url: string | null }>(`SELECT official_url FROM intel_records WHERE id::text = $1 AND state = 'published'`, [String(ref.id)])).rows[0];
          refs.push(now?.official_url === m.to ? { ...ref, official_url: m.to } : ref);
        }
        if (JSON.stringify(refs) === JSON.stringify(o.evidence_refs)) continue;
        if (!dry) await db.query(`UPDATE gov_observations SET evidence_refs = $2::jsonb, updated_at = now(),
          decision_note = left(concat_ws(' ', decision_note, $3::text), 2000) WHERE id = $1`, [o.id, JSON.stringify(refs),
          `Final audit 25 Nov 2026: the address of an evidence record was brought in line with the record's current official address (${m.to}); the value is unchanged.`]);
        await log('replaced a dead evidence address of a governance observation (final audit 25 Nov 2026)', String(o.id), { indicator: o.indicator_id, jurisdiction: o.jurisdiction, from: m.from, to: m.to, evidence: m.evidence });
        console.log(`governance observation ${o.id} · ${o.indicator_id} ${o.jurisdiction} · ${m.from} → ${m.to}`); changed++;
      }
      // 1c. Institutions: the country-level source (same publisher, same page moved).
      if (m.institutions) {
        const ev = (await db.query<{ id: string; name: string }>(`SELECT e.id, i.name FROM intel_evidence e JOIN intel_institutions i ON i.id = e.institution_id WHERE e.url = $1`, [m.from])).rows;
        for (const e of ev) {
          if (!dry) await db.query(`UPDATE intel_evidence SET url = $2, source_title = coalesce(nullif(source_title, ''), 'National AI Strategy') WHERE id = $1`, [e.id, m.to]);
          await log('replaced a dead source address of an institution (final audit 25 Nov 2026)', String(e.id), { institution: e.name, from: m.from, to: m.to, evidence: m.evidence });
          console.log(`institution source · ${e.name} · ${m.from} → ${m.to}`); changed++;
        }
      }
    }
    console.log(`${dry ? 'Would change' : 'Changed'}: ${changed} address(es).`);

    console.log('Part 2 (owner\'s approval of 25 Nov 2026):');
    const p2 = await applyPart2(db, { dry, log, print: (s) => console.log(s) });
    const n2 = p2.secondary_removed + p2.held + p2.register_fields + p2.merged + p2.titles + p2.developments + Object.values(p2.texts).reduce((a, b) => a + b, 0);
    console.log(`${dry ? 'Would change' : 'Changed'}: ${p2.secondary_removed} secondary source(s) removed, ${p2.held} item(s) held, ${p2.register_fields} register source field(s), ${p2.merged} record(s) merged, `
      + `${p2.status_checked} status check(s) logged, ${p2.titles} source title(s), ${p2.developments} development address(es), ${Object.values(p2.texts).reduce((a, b) => a + b, 0)} text(s) without internal file names.`);
    changed += n2;

    if (!dry) {
      // 2. Coverage: when the last run is older than the last publication of an observatory record or observation, or
      // when this run changed published Law & Standards data (the merge changes the counts).
      const stale = (await db.query<{ stale: boolean }>(`SELECT coalesce((SELECT max(started_at) FROM cov_runs WHERE ok), 'epoch'::timestamptz)
        < greatest(coalesce((SELECT max(published_at) FROM obs_records WHERE state = 'published'), 'epoch'::timestamptz),
                   coalesce((SELECT max(confirmed_at) FROM gov_observations WHERE review_state = 'confirmed'), 'epoch'::timestamptz)) AS stale`)).rows[0]!.stale;
      if (stale || n2) { const r = await runCoverage(db, BY); console.log(`Coverage recomputed (${r.cells} cells).`); } else console.log('Coverage is up to date.');
      // 3. Public views follow.
      if (changed || stale) {
        await syncSearch(db, BY);
        console.log('Search index brought in step.');
        const cfg = { registryPublicMin: Number(process.env.REGISTRY_PUBLIC_MIN ?? 50), registryCellMin: Number(process.env.REGISTRY_CELL_MIN ?? 10) };
        const snaps = await snapshotAll(db, cfg, [], BY);
        for (const s of snaps) if (s.created) console.log(`snapshot · ${s.dataset} · ${s.version}`);
      }
    }
  } finally { await db.close(); }
}
