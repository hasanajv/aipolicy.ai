import { writeFileSync } from 'node:fs';
const A='/home/user/aipolicy.ai/design_handoff_aipolicy_site/api/src/';
const ser = (o:any):any => JSON.parse(JSON.stringify(o, (k,v)=> typeof v==='function' ? 'FN:'+v.toString() : v instanceof RegExp ? 'RE:'+v.source : v));
const { openPglite, wrapPglite } = await import(A+'db-pglite.ts');
const { migrate } = await import(A+'migrate.ts');
await import(A+'modules/datasets/index.ts');
const IM = await import(A+'incidents/constants.ts');
const AL = await import(A+'algorithms/constants.ts');
const TX = await import(A+'intel/taxonomy.ts');
const WB = await import(A+'intel/export-workbook.ts');
const ST = await import(A+'intel/stats.ts');
const LP = await import(A+'modules/datasets/law-provisions/codebook.ts');
const GV = await import(A+'modules/datasets/governance-implementation/codebook.ts');
const KR = await import(A+'modules/knowledge/records.ts');
await import(A+'incidents/public-fields.ts'); await import(A+'algorithms/public-fields.ts'); await import(A+'intel/public-fields.ts'); await import(A+'modules/datasets/governance-implementation/public-fields.ts');
const FV = await import(A+'modules/publishing/field-visibility.ts');
const DI = await import(A+'routes/dictionary.ts');
const RG = await import(A+'routes/registry.ts');
const db = wrapPglite(await openPglite());
await migrate(db);
const dicts:any = {};
const ids = ['incident-map','law-and-standards','algorithm-register','governance-implementation','bias-registry', ...(await import(A+'modules/datasets/index.ts')).OBSERVATORY_DEFS.map((d:any)=>d.dataset)];
for (const id of ids) { try { dicts[id] = await DI.dictionaryTables(db, id); } catch (e:any) { dicts[id] = {error: String(e.message)}; } }
const lpm = (await db.query(`SELECT * FROM lpm_provisions LIMIT 0`).catch(()=>({rows:[]}))).rows;
const out = {
  incidents: { PUBLIC_ENUMS: IM.PUBLIC_ENUMS, STATUS_GROUPS: IM.STATUS_GROUPS, FIELD_LABELS: IM.FIELD_LABELS, REQUIRED_FIELDS: IM.REQUIRED_FIELDS, INTERNAL_FIELDS: IM.INTERNAL_FIELDS, TEXT_FIELDS: IM.TEXT_FIELDS, ARRAY_FIELDS: IM.ARRAY_FIELDS, NUMBER_FIELDS: IM.NUMBER_FIELDS,
    CODEBOOK: IM.CODEBOOK, METHODOLOGY: IM.METHODOLOGY, EXPORT_COLUMNS: IM.EXPORT_COLUMNS, DEFAULT_SETTINGS: IM.DEFAULT_SETTINGS, STATES: IM.STATES, OFFICIAL_SOURCE_TYPES: IM.OFFICIAL_SOURCE_TYPES, CONFIDENCE: IM.CONFIDENCE },
  algorithms: { KINDS: AL.KINDS, ENUMS: AL.ENUMS, FIELD_LABELS: AL.FIELD_LABELS, CODEBOOK: AL.CODEBOOK, DESCRIPTION_RULE: AL.DESCRIPTION_RULE, WITHHELD_RULE: AL.WITHHELD_RULE, SPEC_FIELDS: AL.SPEC_FIELDS, EXPORT_COLUMNS: AL.EXPORT_COLUMNS, BODY_TYPES: AL.BODY_TYPES, DEVELOPER_TYPES: AL.DEVELOPER_TYPES },
  intel: { KINDS: TX.KINDS, SUBTYPES: TX.SUBTYPES, LEGAL_STATUSES: TX.LEGAL_STATUSES, POLICY_STATUSES: TX.POLICY_STATUSES, CONSULTATION_STATUSES: TX.CONSULTATION_STATUSES, CASE_STATUSES: TX.CASE_STATUSES, AGREEMENT_STATUSES: TX.AGREEMENT_STATUSES,
    SECTORS: TX.SECTORS, THEMES: TX.THEMES, INSTITUTION_TYPES: TX.INSTITUTION_TYPES, DEVELOPMENT_CATEGORIES: TX.DEVELOPMENT_CATEGORIES, FINDINGS: TX.FINDINGS, DIMENSIONS: TX.DIMENSIONS, GRADES: TX.GRADES,
    RECORD_COLS: WB.RECORD_COLS, INSTITUTION_COLS: WB.INSTITUTION_COLS, STATS_METHODOLOGY: ST.METHODOLOGY },
  lpm: { THEMES: LP.THEMES, VALUES: LP.VALUES, CODEBOOKS: LP.CODEBOOKS, RULES_V3: LP.RULES_V3, QUOTE_MAX: LP.QUOTE_MAX, STALE_AFTER_DAYS: LP.STALE_AFTER_DAYS },
  gov: { LAYERS: GV.LAYERS, VALUE_STATUSES: GV.VALUE_STATUSES, UPDATE_FREQUENCIES: GV.UPDATE_FREQUENCIES, VALUE_TYPES: GV.VALUE_TYPES, CODEBOOK: GV.CODEBOOK },
  ke: { EVIDENCE_CLASSES: KR.EVIDENCE_CLASSES, FIELD_MAP: KR.FIELD_MAP, evidenceClassOf: KR.evidenceClassOf },
  fieldSpecs: FV.fieldSpecs(),
  registryAggregates: RG.aggregateFields(10),
  dicts,
};
writeFileSync(process.argv[2]+'/native.json', JSON.stringify(ser(out), null, 1));
const ke = (await db.query(`SELECT * FROM ke_evidence_classes`).catch((e:any)=>({rows:[{err:String(e)}]}))).rows;
const vd = (await db.query(`SELECT conrelid::regclass::text t, pg_get_constraintdef(oid) d FROM pg_constraint WHERE conrelid = 'ev_verification'::regclass`)).rows;
writeFileSync(process.argv[2]+'/ke.json', JSON.stringify({ke, vd}, null, 1));
console.log('ok', Object.entries(dicts).map(([k,v]:any)=>k+':'+(v?.error ?? (v? v.map((t:any)=>t.fields.length).join('/') : 'null'))).join(' '));
process.exit(0);
