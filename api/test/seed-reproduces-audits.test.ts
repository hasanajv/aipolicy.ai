// The repository seeds reproduce the audited data of 24 November 2026 on an EMPTY database (reports/
// SOURCE-AUDIT-LAW-2026-11-24.md with its two repairs, SOURCE-AUDIT-INCIDENTS-OBSERVATORIES-2026-11-24.md,
// SOURCE-AUDIT-REGISTER-SOURCES-2026-11-24.md), with the fixes of the final data and link audit of 25 November 2026
// (FINAL-DATA-LINK-AUDIT-2026-11-25.md, section 5 and "Applied 25 Nov"). The expected counts and values are those of the audited database copies
// (and of the integrated copy built from them): a fresh import must give production exactly the audited data.
//
// Law & Standards: the seed rows carry every source and quoted passage of a repaired row ("evidence"), the Hub values the
// snapshot columns cannot express ("hub"), the key a corrected title was first imported under ("key") and institution
// details ("institution_details"); the hold list holds exactly the items held in the audited copy.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll } from 'vitest';
import { setup } from './helpers.js';
import { importSnapshot } from '../src/intel/snapshot.js';
import { importVerification } from '../src/intel/verify-export.js';
import { publishSnapshot, sourceAuditHolds } from '../src/intel/snapshot-publish.js';
import { importSnapshot as importIncidents } from '../src/incidents/import.js';
import { importSnapshot as importRegister } from '../src/algorithms/import.js';
import { runSourcesSync } from '../src/jobs/sources-sync.js';
import { importCandidateSnapshot, publishInitialCollections } from '../src/jobs/initial-collections-2026-11.js';
import { syncReview } from '../src/modules/review/sync.js';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'snapshot-2026-11');
type Ctx = Awaited<ReturnType<typeof setup>>;
const n = async (ctx: Ctx, sql: string, p: unknown[] = []) => (await ctx.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${sql}`, p)).rows[0]!.n;

describe('Law & Standards: a fresh import and publication of the seed gives the audited set', () => {
  let ctx: Ctx;
  let unmatched: string[];
  beforeAll(async () => {
    ctx = await setup();
    await importSnapshot(ctx.db, DIR);
    unmatched = (await importVerification(ctx.db)).unmatched;
    await publishSnapshot(ctx.db);
  }, 300_000);
  const rec = async (key: string) => (await ctx.db.query<any>(`SELECT p.status AS proposal, r.* FROM intel_proposals p LEFT JOIN intel_records r ON r.id::text = p.target_id::text
    WHERE p.extras->'snapshot'->>'key' = $1`, [key])).rows[0];
  const evidence = async (id: string) => (await ctx.db.query<{ url: string; quote: string | null }>(`SELECT url, quote FROM intel_evidence WHERE record_id = $1`, [id])).rows;

  it('publishes 285 records (291 less three merged duplicates and three records held by the accuracy audit of 26 Nov 2026) and 143 institutions; 98 records and 6 institutions wait for an editor', async () => {
    expect(await n(ctx, `intel_records WHERE state = 'published'`)).toBe(285);
    expect(await n(ctx, `intel_records WHERE state = 'archived' AND merged_into IS NOT NULL`)).toBe(3);
    expect(await n(ctx, `intel_records WHERE state = 'awaiting_verification'`)).toBe(3);
    expect(await n(ctx, `intel_institutions WHERE state = 'published'`)).toBe(143);
    expect(await n(ctx, `intel_proposals WHERE status = 'pending' AND target_type = 'record'`)).toBe(98);
    expect(await n(ctx, `intel_proposals WHERE status = 'pending' AND target_type = 'institution'`)).toBe(6);
    // every key the stored source checks and the hold list use is a key of the import (corrected titles keep theirs)
    expect(unmatched).toEqual([]);
    const keys = new Set((await ctx.db.query<{ k: string }>(`SELECT extras->'snapshot'->>'key' AS k FROM intel_proposals`)).rows.map((r) => r.k));
    for (const k of sourceAuditHolds().keys()) expect(keys.has(k)).toBe(true);
    expect(sourceAuditHolds().size).toBe(98);
  });

  it('releases the rows the old two-link seed kept back, with all their sources and quoted passages', async () => {
    const sv = await rec('2026-11/instrument/SV//law-for-the-promotion-of-artificial-intelligence-and-technologies-legislative-decree-234');
    expect(sv).toMatchObject({ proposal: 'approved', state: 'published', status: 'in_force', adopted_on: '2025-02-26', in_force_on: '2025-03' });
    // three sources (the decree, the ANIA regulation that dates it, a law-firm note): more than the old seed could carry
    const svEv = await evidence(sv.id);
    expect(svEv).toHaveLength(3);
    expect(svEv.filter((e) => /^https:\/\/www\.jurisprudencia\.gob\.sv\//.test(e.url))).toHaveLength(2);
    const kigali = await rec('2026-11/international/africa_declaration_ai_2025');
    expect(kigali).toMatchObject({ state: 'published', adopted_on: '2025-04-04', official_url: 'https://c4ir.rw/docs/Africa-Declaration-on-Artificial-Intelligence.pdf' });
    expect((await evidence(kigali.id)).filter((e) => e.quote).length).toBe(9);
    for (const k of ['2026-11/international/reaim_2026_a_coruna', '2026-11/international/reaim_call_to_action_2023', '2026-11/international/santiago_declaration_2023',
      '2026-11/instrument/US/california/california-ai-transparency-act-sb-942-as-amended-by-ab-853', '2026-11/international/china_global_ai_governance_action_plan',
      '2026-11/international/global_digital_compact', '2026-11/international/delhi_ai_impact_declaration',
      '2026-11/instrument/KR//framework-act-on-the-development-of-artificial-intelligence-and-establishment-of-a-foundation-for-trust-ai-basic-act']) expect((await rec(k)).state).toBe('published');
    expect((await rec('2026-11/international/reaim_2026_a_coruna')).adopted_on).toBe('2026-02');
    // no published record cites a sponsored page or the unreadable aggregator; Wikipedia only beside an official text
    // (the Vatican note, verified on vatican.va by the audit), as in the audited copy
    expect(await n(ctx, `intel_evidence e JOIN intel_records r ON r.id = e.record_id WHERE r.state = 'published' AND e.url ~ '(sponsored-content|regulations\\.ai)'`)).toBe(0);
    expect((await ctx.db.query<{ country: string }>(`SELECT DISTINCT r.country FROM intel_evidence e JOIN intel_records r ON r.id = e.record_id WHERE r.state = 'published' AND e.url ~ 'wikipedia\\.org'`)).rows).toEqual([{ country: 'VA' }]);
  });

  it('carries the Hub values and keys the snapshot columns cannot express', async () => {
    const uk = await rec('2026-11/instrument/GB//regulating-for-growth-bill-regulatory-sandbox-powers');
    expect(uk).toMatchObject({ status: 'announced', announced_on: '2026-05-13', official_url: 'https://www.gov.uk/government/speeches/the-kings-speech-2026' });
    // a corrected title keeps the key it was imported, verified and audited under
    const dz = await rec('2026-11/instrument/DZ//national-artificial-intelligence-strategy-2025-2030');
    expect(dz).toMatchObject({ title: 'National Artificial Intelligence Strategy (draft)', status: 'in_preparation', announced_on: '2026-05-25', official_url: null, state: 'published' });
    const au = await rec('2026-11/instrument/AU//criminal-code-amendment-deepfake-sexual-material-act-2024');
    expect(au).toMatchObject({ adopted_on: '2024-09-02', in_force_on: '2024-09-03' });
    const inesia = (await ctx.db.query<any>(`SELECT original_name, state FROM intel_institutions WHERE country = 'FR' AND name = 'INESIA'`)).rows[0];
    expect(inesia).toEqual({ original_name: "Institut national pour l'évaluation et la sécurité de l'intelligence artificielle", state: 'published' });
  });

  it('cites no address the final audit of 25 Nov 2026 found dead and moved (developments, institution sources)', async () => {
    // reports/FINAL-DATA-LINK-AUDIT-2026-11-25.md; scripts/final-audit-fixes-2026-11-25.mts repairs a database built before it
    const dead = '(gov\\.cn/zhengceku/202310/content_6908045|smartnation\\.gov\\.sg/nais/|pdpc\\.gov\\.sg/guidelines-and-consultation/2024/02/|srbija\\.gov\\.rs/tekst/en/151323/)';
    expect(await n(ctx, `intel_developments WHERE state = 'published' AND source_url ~ $1`, [dead])).toBe(0);
    expect(await n(ctx, `intel_evidence e JOIN intel_institutions i ON i.id = e.institution_id WHERE e.url ~ 'smartnation\\.gov\\.sg/nais/'`)).toBe(0);
    expect(await n(ctx, `intel_evidence e JOIN intel_institutions i ON i.id = e.institution_id WHERE i.country = 'SG' AND e.url = 'https://www.smartnation.gov.sg/initiatives/national-ai-strategy/'`)).toBeGreaterThan(0);
  });

  it('applies the final audit fixes the owner approved on 25 Nov 2026 (dead secondary links, duplicate, developments, status, wording)', async () => {
    // reports/FINAL-DATA-LINK-AUDIT-2026-11-25.md, "Applied 25 Nov"; scripts/final-audit-fixes-2026-11-25.mts does the same to a database built before it
    const dead = '^(https://www\\.nippon\\.com/en/news/yjj2025122300289|https://cms\\.law/en/per/publication/inteligencia-artificial-el-10-de-setiembre|https://www\\.legal500\\.com/developments/thought-leadership/legislative-updates-in-the-field-of-artificial-intelligence-and-personal-data-regulation-uzbekistan|https://www\\.srbija\\.gov\\.rs/tekst/en/151323/|https://law\\.ungovr\\.org/ai/(ps|tj))';
    expect(await n(ctx, `intel_evidence e JOIN intel_records r ON r.id = e.record_id WHERE r.state = 'published' AND e.url ~ $1`, [dead])).toBe(0);
    expect(await n(ctx, `intel_evidence e JOIN intel_institutions i ON i.id = e.institution_id WHERE i.state = 'published' AND e.url ~ $1`, [dead])).toBe(0);
    // every item keeps a source: the two Japanese institutions and the Basic Plan keep the Cabinet Office plan
    expect(await n(ctx, `intel_evidence e JOIN intel_institutions i ON i.id = e.institution_id WHERE i.country = 'JP' AND i.state = 'published' AND e.url = 'https://www8.cao.go.jp/cstp/ai/ai_plan/aiplan_eng_20260714.pdf'`)).toBe(2);
    for (const c of ['PE', 'UZ', 'RS', 'PS', 'TJ']) expect(await n(ctx, `intel_evidence e JOIN intel_institutions i ON i.id = e.institution_id WHERE i.country = $1 AND i.state = 'published'`, [c])).toBeGreaterThan(0);
    // the duplicate China action plan forwards to the international record of the same instrument (merged, never deleted)
    const cn = await rec('2026-11/instrument/CN//global-ai-governance-action-plan');
    const intl = await rec('2026-11/international/china_global_ai_governance_action_plan');
    expect(cn).toMatchObject({ state: 'archived', merged_into: intl.id, deleted_at: null });
    expect(intl).toMatchObject({ state: 'published', merged_into: null });
    expect((await ctx.callAnon('GET', `/v1/intel/records/${cn.id}`)).status).toBe(301);
    // the two lapsed bills keep the platform's "not stated" status (no value of the status list fits a bill that fell)
    expect((await ctx.db.query<any>(`SELECT public_key, status FROM intel_records WHERE public_key IN ('artificial-intelligence-regulation-bill-hl-gb', 'artificial-intelligence-and-data-act-aida-part-3-of-bill-c-27-ca') ORDER BY 1`)).rows)
      .toEqual([{ public_key: 'artificial-intelligence-and-data-act-aida-part-3-of-bill-c-27-ca', status: null }, { public_key: 'artificial-intelligence-regulation-bill-hl-gb', status: null }]);
    // no development shows an address its record does not cite
    expect(await n(ctx, `intel_developments d JOIN intel_records r ON r.id = d.record_id WHERE r.state = 'published' AND d.source_url IS NOT NULL AND d.source_url IS DISTINCT FROM r.official_url
      AND NOT EXISTS (SELECT 1 FROM intel_evidence e WHERE e.record_id = r.id AND e.url = d.source_url)`)).toBe(0);
    // no public history line names an internal file
    expect(await n(ctx, `intel_record_versions WHERE reason ~ '\\((reports|docs)/'`)).toBe(0);
  });

  it('applies the accuracy audit of 26 Nov 2026 (corrections, duplicates, holds, labels, institutions, developments)', async () => {
    // data/snapshot-2026-11/verification/accuracy-audit-2026-11-26.json; scripts/final-audit-fixes-2026-11-26.mts does the same to a database built before it
    const ie = await rec('2026-11/instrument/IE//regulation-of-artificial-intelligence-bill-2026');
    expect(ie).toMatchObject({ title: 'Regulation of Artificial Intelligence Act 2026 (No. 31 of 2026)', subtype: 'law', status: 'adopted', adopted_on: '2026-07-21', official_url: 'https://data.oireachtas.ie/ie/oireachtas/act/2026/31/eng/enacted/a3126.pdf' });
    expect(await rec('2026-11/instrument/MN//national-strategy-for-artificial-intelligence-and-big-data')).toMatchObject({ status: 'in_preparation', adopted_on: null, announced_on: '2025-09-24' });
    expect((await rec('2026-11/instrument/FR//eu-law-adaptation-bill-ddadue-article-35-designation-of-national-authorities-for-the-ai-act')).official_url).toBe('https://www.senat.fr/dossier-legislatif/pjl25-118.html');
    expect(await rec('2026-11/instrument/LK//ai-sri-lanka-2028-national-strategy-on-ai')).toMatchObject({ status: 'adopted', adopted_on: '2024-08-26' });
    // duplicates forward to the kept record; the wrong-country record and the two unopened sources wait for the owner
    const nist = await rec('2026-11/international/nist_ai_rmf'), us = await rec('2026-11/instrument/US//nist-ai-risk-management-framework-ai-rmf-1-0-and-generative-ai-profile');
    expect(nist).toMatchObject({ state: 'archived', merged_into: us.id });
    expect((await rec('2026-11/international/cen_cenelec_jtc21')).state).toBe('archived');
    for (const k of ['2026-11/instrument/LA//draft-national-artificial-intelligence-strategy-2025-2030-version-5', '2026-11/instrument/NZ//algorithm-charter-for-aotearoa-new-zealand', '2026-11/instrument/AU//australia-s-ai-ethics-principles'])
      expect((await rec(k)).state).toBe('awaiting_verification');
    // every published record carries the label of the audit, in the existing vocabulary
    expect((await ctx.db.query<any>(`SELECT verification_outcome AS o, count(*)::int AS n FROM intel_records WHERE state = 'published' GROUP BY 1 ORDER BY 1`)).rows)
      .toEqual([{ o: 'partially_verified', n: 1 }, { o: 'secondary_only', n: 101 }, { o: 'verified_primary', n: 183 }]);
    // institutions: successor bodies, accents, the abolished ministry
    expect(await n(ctx, `intel_institutions WHERE country = 'BR' AND name = 'Ministério da Ciência, Tecnologia e Inovação'`)).toBe(1);
    expect((await ctx.db.query<any>(`SELECT status FROM intel_institutions WHERE country = 'SI' AND name LIKE 'Ministry of Digital Transformation (abolished%'`)).rows).toEqual([{ status: 'abolished' }]);
    expect((await ctx.db.query<any>(`SELECT website FROM intel_institutions WHERE country = 'FR' AND name = 'INESIA'`)).rows).toEqual([{ website: null }]);
    // developments: one per published record, mirroring it; none of a record that is not published; no editorial status change
    expect(await n(ctx, `intel_developments d JOIN intel_records r ON r.id = d.record_id WHERE d.state = 'published' AND (r.state <> 'published' OR r.merged_into IS NOT NULL)`)).toBe(0);
    expect(await n(ctx, `intel_developments WHERE state = 'published'`)).toBe(285);
    expect(await n(ctx, `intel_developments d JOIN intel_records r ON r.id = d.record_id WHERE d.state = 'published' AND (d.headline <> left(r.title, 300) OR d.summary IS DISTINCT FROM r.summary)`)).toBe(0);
    // a second run changes nothing
    const { applyLawAudit } = await import('../src/jobs/accuracy-audit-2026-11-26.js');
    expect((await applyLawAudit(ctx.db)).changes).toEqual([]);
  });

  it('keeps the held items held', async () => {
    for (const k of ['2026-11/instrument/RW//africa-declaration-on-artificial-intelligence', '2026-11/instrument/PH//artificial-intelligence-development-and-regulation-act-house-substitute-bill',
      '2026-11/instrument/AE//federal-law-on-smart-health-applications-and-ai-in-the-health-sector', '2026-11/instrument/OM//royal-decree-50-2026-establishing-a-special-zone-for-artificial-intelligence-in-muscat'])
      expect(await rec(k)).toMatchObject({ proposal: 'pending', id: null });
  });
});

describe('Incident Map: a fresh preview import of the seed gives the audited set', () => {
  let ctx: Ctx;
  beforeAll(async () => {
    ctx = await setup();
    await importIncidents(ctx.db, { publish: 'preview', env: { NODE_ENV: 'development' } as NodeJS.ProcessEnv });
  }, 300_000);

  it('publishes 183 cases; the case the audit sent back and the held case stay in review', async () => {
    expect(await n(ctx, `im_cases WHERE state = 'published'`)).toBe(183);
    expect(await n(ctx, `im_cases WHERE state = 'in_review'`)).toBe(2);
    const raine = (await ctx.db.query<any>(`SELECT state, hold_reason FROM im_cases WHERE key = 'us-raine-v-openai-chatgpt-wrongful-death'`)).rows[0];
    expect(raine.state).toBe('in_review');
    expect(raine.hold_reason).toMatch(/^Source audit 24 Nov 2026/);
  });

  it('carries the corrections of the accuracy audit of 26 Nov 2026 in the snapshot', async () => {
    const c = async (id: string) => (await ctx.db.query<any>(`SELECT * FROM im_cases WHERE id = $1`, [id])).rows[0];
    expect((await c('IM-ACCBCA')).summary).toMatch(/^The Berlin data protection authority announced on 31 May 2023/);
    expect(await n(ctx, `im_cases WHERE summary ~ '^Delete the last sentence'`)).toBe(0);
    expect(await c('IM-3A3D65')).toMatchObject({ legal_status: 'regulator_decision_under_appeal', state: 'published' });
    expect(await c('IM-582414')).toMatchObject({ legal_status: 'pending_litigation', status_source_url: 'https://www.justice.gov/opa/pr/justice-department-requires-realpage-end-sharing-competitively-sensitive-information-and' });
    expect(await c('IM-7F30D8')).toMatchObject({ date_key: '2024-06-20', status_as_of: '2024-07-09' });
    expect((await c('IM-B0D083')).subject_position).toMatch(/^Earnest denies/);
    expect(await c('IM-BDF619')).toMatchObject({ legal_status: 'court_ruling_under_appeal', state: 'published' });
    expect(await n(ctx, `im_cases WHERE case_name ~ '(QUD451|BCSC 285|86/2024|23-A-04860|ZAGPPHC|W256 2235360)'`)).toBe(0);
  });

  it('cites the moved official addresses', async () => {
    const urls = (await ctx.db.query<{ url: string }>(`SELECT s.url FROM im_sources s JOIN im_cases c ON c.id = s.case_id WHERE c.key = 'gb-bridges-south-wales-police-facial-recognition'`)).rows.map((r) => r.url);
    expect(urls).toContain('https://caselaw.nationalarchives.gov.uk/ewca/civ/2020/1058');
    expect(await n(ctx, `im_sources WHERE url ~ '(bailii\\.org|sfcityattorney\\.org|lancaster\\.crimewatchpa\\.com)'`)).toBe(0);
  });
});

describe('Algorithm Register and source registry: a fresh import of the seed gives the audited set', () => {
  let ctx: Ctx;
  beforeAll(async () => {
    ctx = await setup();
    await importRegister(ctx.db, { by: 'test' });
    await runSourcesSync(ctx.db, 'test');
  }, 600_000);

  it('stores the 21 coded-field corrections as proposals, withheld publicly, never as a person\'s confirmation', async () => {
    expect(await n(ctx, 'algo_systems')).toBe(9821);
    expect(await n(ctx, 'algo_coding_proposals WHERE closed_at IS NULL')).toBe(21);
    expect(await n(ctx, 'algo_coding_confirmations')).toBe(0);
    const p = (await ctx.db.query<any>(`SELECT code FROM algo_coding_proposals WHERE system_id = 'AR-917E78F2A5' AND field = 'automation_level'`)).rows[0];
    expect(p.code).toBe('no_decision_about_individuals');
    const pub = (await ctx.db.query<any>(`SELECT automation_level, automation_basis FROM algo_public_coding WHERE system_id = 'AR-917E78F2A5'`)).rows[0];
    expect(pub).toEqual({ automation_level: null, automation_basis: 'not_checked' });
  });

  it('lists the working addresses the final audit of 25 Nov 2026 found for the source list', async () => {
    const src = async (id: string) => (await ctx.db.query<any>(`SELECT url, data_url, mandate FROM algo_sources WHERE id = $1`, [id])).rows[0];
    for (const [id, host, ds] of [['us-nyc-algorithmic-tools', 'data.cityofnewyork.us', 'jaw4-yuem'], ['us-ny-state-ai-inventory', 'data.ny.gov', 'fgvt-qr4i'], ['us-ct-ai-inventory', 'data.ct.gov', '8kut-uzcx'],
      ['us-sf-ai-use-inventory', 'data.sf.gov', '9tj4-z32q'], ['es-ct-registre-ia', 'analisi.transparenciacatalunya.cat', '2auv-ctwd']]) expect((await src(id!)).data_url).toBe(`https://${host}/resource/${ds}.csv`);
    expect(await n(ctx, `algo_sources WHERE data_url LIKE '%/rows.csv?accessType=DOWNLOAD'`)).toBe(0);
    expect((await src('nl-algoritmeregister')).mandate).toContain('https://zoek.officielebekendmakingen.nl/kst-26643-950.html');
    expect(await n(ctx, `algo_sources WHERE mandate LIKE '%rijksoverheid.nl/documenten/kamerstukken/2022/12/21/kamerbrief-over-het-algoritmeregister%' OR mandate LIKE '%https://guides.data.gouv.fr/autres-ressources-utiles/%'`)).toBe(0);
    expect(await n(ctx, `algo_sources WHERE mandate LIKE '%https://guides.data.gouv.fr/guides/autres-ressources-utiles/les-algorithmes-publics-pourquoi-et-comment-les-expliquer/fiche-pratique-linventaire-des-principaux-traitements-algorithmiques%'`)).toBe(7);
    // Eticas OASI stays listed, without an address (no current page exists)
    expect(await src('es-eticas-oasi')).toMatchObject({ url: null });
    expect((await ctx.db.query<any>(`SELECT website FROM src_sources WHERE legacy_table = 'algo_sources' AND legacy_id = 'es-eticas-oasi'`)).rows[0]).toEqual({ website: null });
  });

  it('applies the accuracy audit of 26 Nov 2026 to the register and its source list', async () => {
    expect(await n(ctx, `algo_systems WHERE source_id = 'us-md-ai-inventory' AND status = 'not_stated'`)).toBe(68);
    expect(await n(ctx, `algo_systems WHERE source_id = 'ca-qc-portrait-ia' AND name_original = 'Solution IA pour soutenir la prévention sur le décrochage scolaire' AND source_updated = '2026-11-24'`)).toBeGreaterThanOrEqual(42);
    expect((await ctx.db.query<any>(`SELECT src_status, status FROM algo_systems WHERE id = 'AR-B4A7D5D74C'`)).rows).toEqual([{ src_status: 'En desuso', status: 'decommissioned' }]);
    expect(await n(ctx, `algo_sources WHERE NOT ingested AND kind = 'official_register' AND id IN ('aiid-ai-incident-database', 'x-eff-atlas-of-surveillance', 'oecd-opsi-case-study-library', 'itu-un-ai-actions')`)).toBe(0);
    expect((await ctx.db.query<any>(`SELECT url FROM algo_sources WHERE id IN ('no-ki-oversikt', 'x-tag-register-canada', 'x-onconcourse-demos', 'mx-cide-repositorio-algoritmos')`)).rows.every((r) => r.url === null)).toBe(true);
    expect(await n(ctx, `algo_sources WHERE not_listed_reason IS NOT NULL`)).toBe(12);
  });

  it('classes the listed-but-not-taken-in sources by their publisher', async () => {
    const row = async (id: string) => (await ctx.db.query<any>(`SELECT category, official, authority_tier, trusted FROM src_sources WHERE id = $1`, [id])).rows[0];
    expect(await row('x-onconcourse-demos')).toEqual({ category: 'other', official: false, authority_tier: 4, trusted: false });
    expect(await row('es-eticas-oasi')).toEqual({ category: 'civil_society', official: false, authority_tier: 3, trusted: true });
    expect(await row('oecd-opsi-case-study-library')).toEqual({ category: 'igo', official: false, authority_tier: 2, trusted: true });
    expect(await n(ctx, `src_sources WHERE authority_basis = 'audit: register-source-classes.ts (2026-11-24)'`)).toBe(37);
  });
});

describe('Observatories: a fresh import of the candidates and the verdicts gives the published initial collections', () => {
  let ctx: Ctx;
  let first: Awaited<ReturnType<typeof publishInitialCollections>>;
  beforeAll(async () => {
    ctx = await setup();
    await importCandidateSnapshot(ctx.db);
    first = await publishInitialCollections(ctx.db);
    await syncReview(ctx.db, 'test');
  }, 900_000);

  it('publishes per dataset exactly what passed the check and the checklist, and holds the rest', async () => {
    const by = Object.fromEntries(first.observatories.map((o) => [o.dataset, [o.published.length, o.held.length + o.blocked.length]]));
    expect(by).toEqual({ 'impact-assessments': [192, 81], enforcement: [76, 57], accountability: [30, 3], 'standards-implementation': [40, 1], evaluations: [14, 2] });
    expect(first.governance.indicators.approved).toHaveLength(41);
    expect(first.governance.indicators.reworded.sort()).toEqual(['GOV-ENF-03', 'GOV-LEG-01', 'GOV-LEG-02', 'GOV-LEG-03', 'GOV-OVR-01', 'GOV-RCP-01', 'GOV-REG-01', 'GOV-REG-03']);
    expect(first.governance.observations.published).toHaveLength(79);
    expect(first.governance.observations.held).toHaveLength(53);
    // the public API (GET /v1/datasets) shows the same counts
    const list = await (await ctx.callAnon('GET', '/v1/datasets')).json() as { items: { id: string; records: Record<string, number> | null }[] };
    const rec = (id: string) => list.items.find((x) => x.id === id)?.records;
    expect([rec('impact-assessments')?.records, rec('enforcement')?.records, rec('accountability')?.records, rec('standards-implementation')?.records, rec('evaluations')?.records]).toEqual([192, 75, 28, 40, 14]);   // after the accuracy audit of 26 Nov 2026: one duplicate and two unopened sources held
    expect(rec('governance-implementation')).toMatchObject({ indicators_approved: 41, observations: 76 });
    expect(list.items.some((x) => x.id === 'procurement')).toBe(false);
  });

  it('records the approval as the owner\'s decision after the check, never as a person\'s review', async () => {
    expect(await n(ctx, `obs_records WHERE state = 'published' AND (approval_basis <> 'owner_decision' OR approved_by_staff IS NOT NULL OR approval_decision <> 'Owner decision of 24 November 2026, after an independent source check')`)).toBe(0);
    expect(await n(ctx, `ev_verification v JOIN obs_records o ON o.id = v.subject_id WHERE v.current AND v.dimension = 'human_review' AND o.state = 'published' AND v.value <> 'bulk_published_no_individual_review'`)).toBe(0);
    expect(await n(ctx, `gov_indicators WHERE status = 'approved' AND approval_basis = 'owner_decision' AND approved_by_staff IS NULL AND version = 2`)).toBe(41);
    expect(await n(ctx, `gov_indicators WHERE concat(name, concept, operational_definition, source_description, coding_rules, limitations) LIKE '%awaiting a researcher%'`)).toBe(0);
    expect(await n(ctx, `gov_observations WHERE review_state = 'confirmed' AND (confirmation_basis <> 'owner_decision' OR source_url LIKE 'https://aipolicy.ai/%')`)).toBe(0);
    expect(await n(ctx, `gov_public_observations`)).toBe(76);   // three GOV-LEG-01 values withdrawn by the accuracy audit of 26 Nov 2026
    // every summary written by the template is marked as such in the record's provenance
    expect(await n(ctx, `obs_records WHERE state = 'published' AND (btrim(summary) = '' OR method_note NOT LIKE '%fixed sentence template%')`)).toBe(0);
  });

  it('names no internal file in public text, and gives IA-F97517B5\'s sources their documents\' titles (final audit 25 Nov 2026)', async () => {
    const FN = '\\((reports|docs)/';
    for (const [t, c] of [['obs_records', 'approval_decision'], ['ev_verification', 'basis'], ['gov_indicators', 'methodology_ref'], ['gov_indicators', 'approval_note'], ['gov_indicator_approvals', 'methodology_ref'],
      ['gov_indicator_approvals', 'note'], ['gov_observations', 'decision_note'], ['gov_observations', 'confirmation_decision']]) expect(await n(ctx, `${t} WHERE ${c} ~ $1`, [FN]), `${t}.${c}`).toBe(0);
    expect(await n(ctx, `gov_indicators WHERE status = 'approved' AND methodology_ref = 'Owner decision of 24 November 2026, after an independent source check'`)).toBe(41);
    const gov = await (await ctx.callAnon('GET', '/v1/governance-implementation/indicators/GOV-LEG-01')).text();
    expect(gov).not.toMatch(/DECISIONS\.md|reports\/VERIFY/);
    expect(gov).toContain('Owner decision of 24 November 2026, after an independent source check');
    const titles = (await ctx.db.query<{ title: string }>(`SELECT title FROM obs_sources WHERE record_id = 'IA-F97517B5' ORDER BY position`)).rows.map((r) => r.title);
    expect(titles).toContain('Gender-Based Analysis Plus - Automated triage and positive eligibility determinations of International Experience Canada Work Permit Applications');
    expect(titles).toContain('Peer Review of the International Experience Canada Work Permit Eligibility Model - Executive Summary (English)');
    expect(titles.some((t) => /https?:\/\//.test(t))).toBe(false);
  });

  it('applies the checker\'s values exactly and the owner\'s accepted proposals', async () => {
    const one = async (sql: string, p: unknown[] = []) => (await ctx.db.query<any>(sql, p)).rows[0];
    expect(await one(`SELECT authority_name FROM enf_actions WHERE id = 'EN-02F6CE61'`)).toEqual({ authority_name: 'Ofcom' });
    expect(await one(`SELECT independence FROM evo_evaluations WHERE id = 'EV-67BCC701'`)).toEqual({ independence: 'self_reported_by_developer' });
    expect(await one(`SELECT independence FROM evo_evaluations WHERE id = 'EV-31A3A859'`)).toEqual({ independence: 'self_reported_by_developer' });
    expect(await n(ctx, `std_adoptions x JOIN obs_records o ON o.id = x.id WHERE o.country = 'NL' AND x.evidence_type = 'other'`)).toBe(26);
    expect(await n(ctx, `ia_assessments x JOIN obs_records o ON o.id = x.id WHERE o.country = 'CA' AND o.state = 'published' AND x.risk_level_basis = 'checked_in_document'`)).toBe(39);
    expect(await one(`SELECT as_of FROM gov_observations WHERE id = 129`)).toEqual({ as_of: '2026-11-17' });
    expect(await one(`SELECT as_of FROM gov_observations WHERE id = 128`)).toEqual({ as_of: '2026-11-17' });
    expect(await one(`SELECT status_as_of FROM ia_assessments WHERE id = 'IA-003E8E3C'`)).toEqual({ status_as_of: '2026-04-14' });
  });

  it('applies the accuracy audit of 26 Nov 2026 to the observatories and Governance, and a second run changes nothing', async () => {
    const one = async (sql: string, p: unknown[] = []) => (await ctx.db.query<any>(sql, p)).rows[0];
    expect(await one(`SELECT o.title, a.authority_name FROM obs_records o JOIN ia_assessments a ON a.id = o.id WHERE o.id = 'IA-05AB2C4C'`))
      .toEqual({ title: 'State of Connecticut — All — Algorithmic or AI impact assessment: Microsoft Office 365', authority_name: 'State of Connecticut — All' });
    expect(await n(ctx, `obs_records WHERE dataset = 'impact-assessments' AND state = 'published' AND title = 'Small Business Administration — OCIO: Office of the Chief Information Officer — Algorithmic or AI impact assessment: Developer Code Assistant AI'`)).toBe(0);
    expect(await one(`SELECT o.title, e.case_reference FROM obs_records o JOIN enf_actions e ON e.id = o.id WHERE o.id = 'EN-9B4AFD71'`)).toMatchObject({ case_reference: 'Case No. CGC-25-628528; JCCP No. 5431' });
    expect(await one(`SELECT authority_name, decided_on FROM enf_actions WHERE id = 'EN-9F1D7A03'`)).toEqual({ authority_name: 'Indiana Supreme Court', decided_on: '2019-06-26' });
    expect(await n(ctx, `enf_actions e JOIN obs_records o ON o.id = e.id WHERE o.state = 'published' AND e.authority_name ~* '(copy hosted by|via govinfo|via BAILII|RECAP copy)'`)).toBe(0);
    expect(await one(`SELECT procedural_status FROM enf_actions WHERE id = 'EN-601259E2'`)).toEqual({ procedural_status: 'under_appeal' });
    expect(await one(`SELECT state FROM obs_records WHERE id = 'EN-F33703AF'`)).toEqual({ state: 'in_review' });
    expect(await n(ctx, `obs_records o JOIN acc_mechanisms m ON m.id = o.id WHERE o.date_key IS NOT NULL AND o.date_key = m.status_as_of`)).toBe(0);
    expect(await one(`SELECT independence FROM evo_evaluations WHERE id = 'EV-C9C1BF08'`)).toEqual({ independence: 'independent_stated' });
    expect(await one(`SELECT organisation_name FROM std_adoptions WHERE id = 'ST-905E1176'`)).toEqual({ organisation_name: 'Scottish Water' });
    expect((await ctx.db.query<any>(`SELECT jurisdiction FROM gov_observations WHERE indicator_id = 'GOV-LEG-01' AND jurisdiction IN ('CY', 'US', 'IN') AND review_state = 'confirmed'`)).rows).toEqual([]);
    expect(await n(ctx, `pub_holds WHERE check_name = 'Accuracy audit 26 Nov 2026' AND state = 'held'`)).toBe(6);
    const { applyObservatoryAudit } = await import('../src/jobs/accuracy-audit-2026-11-26.js');
    expect((await applyObservatoryAudit(ctx.db)).changes).toEqual([]);
  });

  it('lists every held record in the Review list with the checker\'s reason, and a second run changes nothing', async () => {
    expect(await n(ctx, `pub_holds WHERE state = 'held'`)).toBe(203);
    expect(await n(ctx, `rev_tasks WHERE queue = 'publication_held' AND state <> 'resolved'`)).toBe(203);
    expect(await n(ctx, `rev_tasks WHERE queue LIKE 'observatory_%' AND state <> 'resolved'`)).toBe(0);
    const again = await publishInitialCollections(ctx.db);
    expect(again.observatories.map((o) => o.published.length + o.blocked.length)).toEqual([0, 0, 0, 0, 0]);
    expect(again.governance.observations.published).toHaveLength(0);
    expect(await n(ctx, `pub_holds`)).toBe(203);
    expect(await n(ctx, `obs_records WHERE state = 'published'`)).toBe(349);
  });
});
