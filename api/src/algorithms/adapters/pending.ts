// M2.9 Register adapters for carried-forward sources (docs/ALGORITHM-REGISTER.md "New adapters, switched off"):
// the seven French inventories on data.gouv.fr (ODAP, La Rochelle ×2, Île-de-France, Antibes, Nantes Métropole, Paris),
// the Swiss federal list of AI projects (CSV), Chile's Repositorio de Algoritmos Públicos (JSON API) and the Basque
// catalogue (XLSX). Ports of the research collectors europe/collect_fr.py, europe/collect_ch.py,
// europe/collect_es_pv.py and rest_of_world/collect_cl_goblab.py: the same file gives the same row.
//
// SWITCHED OFF: these adapters are NOT in ADAPTERS (index.ts), so the monthly refresh does not run them and their
// sources stay "carried forward". Each is proven against the files the baseline was built from (test/register-adapters
// .test.ts: dry-run equality with the snapshot entries). Before one is switched on, run it LIVE on the real server and
// compare with the baseline (`npm run register:compare-adapter -- <key>`, a dry run that writes nothing); the sandbox
// these were built in cannot resolve public names. Switching on = moving the adapter into ADAPTERS after that run.
import type { Adapter, AdapterContext } from './types.js';
import { Row, newRow, csvRecords, utf8, clip, strip, cp, cleanContactEU, isoSeconds } from './common.js';
import * as derive from '../derive.js';
import crypto from 'node:crypto';

const stableId = (...parts: (string | null | undefined)[]) => crypto.createHash('sha1').update(parts.map((p) => p || '').join('|'), 'utf8').digest('hex').slice(0, 16);
const PYSPACE = /[\s\u001c-\u001f\u0085]+/gu;
const one = (v: string, n: number) => cp(v.replace(PYSPACE, ' ')).slice(0, n).join('');
const join = (sep: string, xs: (string | null | undefined)[]) => xs.filter((x): x is string => !!x).join(sep);
const has = <T>(m: Record<string, T>, k: string) => Object.prototype.hasOwnProperty.call(m, k);
const need = (records: Record<string, unknown>[], ...cols: string[]) => {
  if (!records.length) throw new Error('the file has no rows');
  const missing = cols.filter((c) => !(c in records[0]!));
  if (missing.length) throw new Error(`the file no longer has the column(s): ${missing.join(', ')}`);
};

// ================================================================= France (data.gouv.fr)
const FR_EMPTY = /^\s*(|non renseigné|pas d['’]informations?|information (inconnue|indisponible)|n\/?a|non applicable|manque d'informations)\s*$/iu;
const fv = (x: unknown): string | null => { const s = strip(String(x ?? '')); return FR_EMPTY.test(s) ? null : s; };
const frYear = (x: unknown): string | null => {
  const s = fv(x);
  if (!s) return null;
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return /^\d{4}(-\d{2}){0,2}$/.test(s) ? s : null;
};
const TECH_SRC: Record<string, string> = { 'apprentissage automatique': 'machine_learning', 'algorithme par règles': 'rule_based', 'apprentissage automatique + algorithme par règles': 'mixed', 'système de règles déterministe': 'rule_based' };
const FUNC_SRC: Record<string, string> = { 'calcul socio-fiscal': 'eligibility_or_entitlement_decision', 'appariement et allocation des ressources': 'matching_or_allocation' };
const AUTO_SRC: Record<string, string> = { 'décision automatisée': 'fully_automated_decision', 'aide à la décision': 'human_decides_with_support', "outil d'aide à la décision": 'human_decides_with_support', 'traitement automatisé': 'fully_automated_decision' };
const pyLower = (s: string) => s.toLowerCase();

function frBase(sid: string, rid: string, url: string, body: string | null, name: string, level: string, btype: string | null, unit: string | null, retrieved: string): Row {
  return newRow({ source_id: sid, source_record_id: rid, entry_url: url, retrieved_at: retrieved, jurisdiction: 'FR', level, public_body_type: btype, subnational_unit: unit, public_body: body, name_original: strip(name), language: 'fr' });
}
function frCode(r: Row, textPf: string, cats: string | null | undefined, techText: string | null | undefined, autoText: string | null | undefined) {
  [r.policy_area, r.policy_area_basis] = derive.policyArea(textPf, cats);
  if (r.function === 'not_coded') [r.function, r.function_basis] = derive.functionOf(textPf);
  if (r.technology === 'not_stated') [r.technology, r.technology_basis] = derive.technology(techText, 'fr');
  if (r.automation_level === 'not_stated') [r.automation_level, r.automation_basis] = derive.automationLevel(autoText);
}
type K = Record<string, string>;
function odapLike(rows: Record<string, string>[], sid: string, url: string, K: K, retrieved: string, o: { fixedBody?: string; level?: string; btype?: string | null; unit?: string | null } = {}): (Row & { _notes: string[] })[] {
  return rows.map((a) => {
    const g = (k: string) => a[has(K, k) ? K[k]! : k];
    const body = o.fixedBody || fv(g('porteuse')) || 'Not stated';
    const r = frBase(sid, a.id!, `${url}#id=${a.id}`, body, g('nom') ?? '', o.level ?? 'national', o.btype ?? null, o.unit ?? null, retrieved) as Row & { _notes: string[] };
    const desc = fv(g('description'));
    r.description_original = clip(desc)[0];
    r.src_category = fv(g('domaine'));
    r.src_status = fv(g('etat'));
    r.status = derive.status(g('etat'));
    r.start_date = has(K, 'deploiement') ? frYear(g('deploiement')) : frYear(g('lancement'));
    r.end_date = has(K, 'fin') ? frYear(g('fin')) : null;
    const conc = fv(g('concepteurs'));
    r.developer = conc;
    if (conc) {
      const port = derive.normText(o.fixedBody || g('porteuse') || '');
      const parts = conc.split(';').filter((p) => strip(p)).map((p) => strip(derive.normText(p.replace(/\(.*?\)/g, ''))));
      const inside = parts.map((p) => !!p && (port.includes(p) || p.includes(port)));
      r.developer_type = inside.every(Boolean) ? 'in_house' : inside.some(Boolean) ? 'mixed' : 'external';
    }
    const aipd = strip(g('aipd') ?? '');
    if (/^(oui|https?:\/\/|non \(mais réalisée\))/i.test(aipd)) r.impact_assessment = 'yes';
    if (fv(aipd)) r.impact_assessment_detail = 'AIPD publique : ' + aipd;
    const dcp = pyLower(strip(g('dcp') ?? ''));
    r.personal_data = dcp.startsWith('oui') ? 'yes' : dcp.startsWith('non') ? 'no' : 'not_stated';
    r.legal_basis_original = clip(fv(g('cadre')), 2000)[0];
    r.source_updated = has(K, 'consultation') ? frYear(g('consultation')) : null;
    const meth = strip(g('methode') ?? '');
    const t = TECH_SRC[pyLower(meth)];
    if (t) { r.technology = t; r.technology_basis = 'source_field'; }
    const fin = strip(g('finalite') ?? '');
    const f = FUNC_SRC[pyLower(fin)];
    if (f) { r.function = f; r.function_basis = 'source_field'; }
    frCode(r, join(' ', [r.name_original, desc, fin]), r.src_category, join(' ', [meth, fv(g('filiation')), desc]), meth);
    const notes: string[] = [];
    for (const [lab, k] of [['Finalité', 'finalite'], ['Soumis au CRPA', 'crpa'], ['Obligation CRPA remplie', 'crpa_ok'], ['Date de lancement', 'lancement'], ['Méthode algorithmique', 'methode'],
      ['Utilisateurs', 'utilisateurs'], ['Code source', 'code_source'], ['Sources ODAP', 'nos_sources']] as const) {
      if (has(K, k) && fv(g(k))) notes.push(`${lab}: ${one(strip(g(k)!), 300)}`);
    }
    r._notes = notes;
    return r;
  });
}
const finish = (rows: (Row & { _notes?: string[] })[], first: string) => rows.map((r) => { const { _notes, ...rest } = r; return { ...rest, notes: [first, ...(_notes ?? [])].join('; ') } as Row; });

/** data.gouv.fr: the dataset's description (its resources), then the resource with this title. */
async function dataGouvResource(ctx: AdapterContext, datasetId: string, title: string) {
  const meta = await ctx.get(`https://www.data.gouv.fr/api/1/datasets/${datasetId}/`, { accept: 'application/json' });
  const d = JSON.parse(utf8(meta.data));
  const res = (d.resources ?? []).find((x: any) => x.title === title);
  if (!res?.url) throw new Error(`the dataset ${datasetId} no longer lists the resource "${title}"`);
  const file = await ctx.get(res.url, { accept: 'text/csv,application/json,*/*;q=0.5' });
  return { file, raw: [{ name: `dataset_${datasetId}.json`, url: meta.url, data: meta.data }, { name: title, url: file.url, data: file.data }] };
}
const ODAP_K: K = { nom: 'Nom', description: 'Description', porteuse: 'Administration(s) porteuse(s)', domaine: 'Domaine', etat: 'Etat', deploiement: 'Date de déploiement', lancement: 'Date de lancement',
  fin: 'Date de fin', concepteurs: 'Concepteur(s)', aipd: 'AIPD publique', dcp: 'Traitement de DCP', cadre: 'Cadre légal', consultation: 'Date de consultation', methode: 'Méthode algorithmique', finalite: 'Finalité',
  filiation: 'Filiation ou modèle fondateur', crpa: 'Soumis au CRPA ?', crpa_ok: 'Obligation CRPA remplie', utilisateurs: 'Utilisateur(s)', code_source: 'Code source', nos_sources: 'Nos sources' };
const LR_K: K = { nom: 'nom', description: 'description', domaine: 'domaine', etat: 'etat', lancement: 'date_lancement', concepteurs: 'concepteurs', aipd: 'aipd_publique', dcp: 'traitement_dcp', cadre: 'cadre_legal',
  methode: 'methode_algorithmique', finalite: 'finalite', filiation: 'filiation_modele_fondateur', crpa: 'crpa', crpa_ok: 'obligation_crpa_remplie', utilisateurs: 'utilisateurs', code_source: 'code_source' };

export function mapOdap(records: Record<string, string>[], retrieved: string): Row[] {
  return finish(odapLike(records, 'fr-odap-inventaire', 'https://www.data.gouv.fr/datasets/inventaire-des-algorithmes-publics-de-lodap', ODAP_K, retrieved),
    'source_type: non-official open database (Observatoire des algorithmes publics, CC0); compiled by ODAP from public documents, not declared by the administration itself');
}
export function mapLaRochelle(records: Record<string, string>[], sid: 'fr-la-rochelle-ville' | 'fr-la-rochelle-cda', retrieved: string): Row[] {
  const [body, url] = sid === 'fr-la-rochelle-ville' ? ['Ville de La Rochelle', 'https://www.data.gouv.fr/datasets/registre-des-algorithmes-de-la-ville-de-la-rochelle']
    : ["Communauté d'Agglomération de La Rochelle", 'https://www.data.gouv.fr/datasets/registre-des-algorithmes-de-la-communaute-d-agglomeration-de-l'];
  return finish(odapLike(records, sid, url, LR_K, retrieved, { fixedBody: body, level: 'local', btype: 'municipality', unit: 'La Rochelle' }), 'public body taken from the dataset publisher (file has no body column)');
}
export function mapIdf(records: Record<string, string>[], retrieved: string): Row[] {
  const sid = 'fr-idf-region', url = 'https://www.data.gouv.fr/datasets/inventaire-des-principaux-algorithmes-de-la-region-ile-de-france';
  return records.map((a) => {
    const g = (k: string) => fv(a[k]);
    const name = g("Description > Nom de l'algorithme");
    const r = frBase(sid, stableId(sid, name), url, g("Collectivité > Nom de l'administration concernée"), name ?? '', 'regional', 'regional_government', 'Île-de-France', retrieved);
    const desc = join('\n\n', [g('Description > Contexte global'), g("Description > Finalité de l'algorithme")]);
    r.description_original = clip(desc || null)[0];
    r.src_category = g('Collectivité > Direction/service porteur');
    r.human_oversight_original = join(' | ', [g("Description > Niveau d'automatisation"), g("Description > Comment et quand l'algorithme intervient-il dans la prise de décision ?")]) || null;
    r.legal_basis_original = g('Description > Délibération cadre');
    r.contact_original = cleanContactEU(g("Collectivité > Contact au sein de l'administration concernée"));
    r.source_updated = g('Métadonnées > Date de mise à jour des informations');
    const lv = pyLower(g("Description > Niveau d'automatisation") ?? '');
    if (has(AUTO_SRC, lv)) { r.automation_level = AUTO_SRC[lv]; r.automation_basis = 'source_field'; }
    const ty = g("Fonctionnement > Type d'algorithme") ?? '';
    if (has(TECH_SRC, pyLower(ty))) { r.technology = TECH_SRC[pyLower(ty)]; r.technology_basis = 'source_field'; }
    frCode(r, join(' ', [name, desc]), null, join(' ', [ty, g("Fonctionnement > Opérations effectuées par l'algorithme")]), null);
    r.notes = join('; ', [ty ? `Type d'algorithme: ${ty}` : null, g('État de la documentation') ? `État de la documentation: ${g('État de la documentation')}` : null,
      g('Description > Lien vers la démarche') ? `Lien vers la démarche: ${g('Description > Lien vers la démarche')}` : null, 'status and start date not given by the source']);
    return r;
  });
}
export function mapAntibes(records: Record<string, string>[], retrieved: string): Row[] {
  const sid = 'fr-antibes', url = 'https://www.data.gouv.fr/datasets/algorithmes-mis-en-oeuvre-par-la-ville-dantibes';
  return records.map((a) => {
    const g = (k: string) => fv(a[k]);
    const name = g("NOM DE L'ALGORITHME");
    const r = frBase(sid, stableId(sid, name), url, "Ville d'Antibes", name ?? '', 'local', 'municipality', 'Antibes', retrieved);
    const desc = join('\n\n', [g("FINALITES DE L'ALGORITHME"), g('CONTEXTE GLOBAL')]);
    r.description_original = clip(desc || null)[0];
    r.src_category = g('MISSION CONCERNEE');
    const mode = g("MODE DE CONTRIBUTION DE L'ALGORITHME A LA PRISE DE DECISION");
    r.human_oversight_original = clip(join(' | ', [mode, g("PARTIE DU PROCESSUS PRISE EN CHARGE PAR L'ALGORITHME")]) || null, 3000)[0];
    if (has(AUTO_SRC, pyLower(mode ?? ''))) { r.automation_level = AUTO_SRC[pyLower(mode!)]; r.automation_basis = 'source_field'; }
    r.legal_basis_original = clip(g('FONDEMENT JURIDIQUE'), 2000)[0];
    r.source_updated = g('DATE DE MISE A JOUR');
    frCode(r, join(' ', [name, desc]), null, g("OPERATIONS EFFECTUEES PAR L'ALGORITHME"), null);
    r.notes = `public body written as 'Antibes' (COLL_NOM) in the file; direction: ${g('DIRECTION GESTIONNAIRE') || 'n/s'}; status, start date and developer not given by the source`;
    return r;
  });
}
export function mapMinimal(items: any[], sid: 'fr-nantes-metropole' | 'fr-paris', retrieved: string): Row[] {
  const [body, unit, url] = sid === 'fr-paris' ? ['Ville de Paris', 'Paris', 'https://www.data.gouv.fr/datasets/algorithmes-de-la-ville-de-paris']
    : ['Nantes Métropole', 'Nantes Métropole', 'https://www.data.gouv.fr/datasets/algorithmes-de-nantes-metropole'];
  return items.map((a) => {
    const r = frBase(sid, String(a.identifiant), `${url}#identifiant=${a.identifiant}`, body, a.nom_algorithme, 'local', 'municipality', unit, retrieved);
    r.description_original = clip(fv(a.description))[0];
    frCode(r, join(' ', [a.nom_algorithme, a.description]), null, a.description, null);
    r.notes = join('; ', ['public body taken from the dataset publisher (file has no body column)', a.url ? `service page: ${a.url}` : null, a.licence ? `source code licence: ${a.licence}` : null,
      a.specification || a.logigramme || a.code_source ? 'specification/flowchart/source code files attached in the source dataset' : null, 'status, dates, developer not given by the source']);
    return r;
  });
}
const frAdapter = (name: string, sid: string, datasetId: string, title: string, parse: (data: Buffer, retrieved: string) => { rows: Row[]; n: number }): Adapter => ({
  name, sources: [sid],
  async run(ctx) {
    const { file, raw } = await dataGouvResource(ctx, datasetId, title);
    const out = parse(file.data, isoSeconds(ctx.now));
    return { rows: { [sid]: out.rows }, raw, entriesInSource: { [sid]: out.n } };
  },
});
const csvOf = (data: Buffer, delim = ',', enc: 'utf-8' | 'windows-1252' = 'utf-8') => csvRecords(enc === 'utf-8' ? utf8(data) : new TextDecoder('windows-1252').decode(data), delim, false);
export const frOdap = frAdapter('ODAP inventory of public algorithms (France)', 'fr-odap-inventaire', '6731d28824d7487da339f547', 'Inventaire Odap V2',
  (d, at) => { const rec = csvOf(d); need(rec, 'id', 'Nom'); return { rows: mapOdap(rec, at), n: rec.length }; });
export const frLaRochelleVille = frAdapter('La Rochelle (city) algorithm register', 'fr-la-rochelle-ville', '692fe013da8235bf77eb69e5', 'registre_traitements_algo_vlr.csv',
  (d, at) => { const rec = csvOf(d); need(rec, 'id', 'nom'); return { rows: mapLaRochelle(rec, 'fr-la-rochelle-ville', at), n: rec.length }; });
export const frLaRochelleCda = frAdapter('La Rochelle (agglomeration) algorithm register', 'fr-la-rochelle-cda', '692f8033d84647bd5c16218c', 'registre_traitements_algo_cda.csv',
  (d, at) => { const rec = csvOf(d); need(rec, 'id', 'nom'); return { rows: mapLaRochelle(rec, 'fr-la-rochelle-cda', at), n: rec.length }; });
export const frIdf = frAdapter('Île-de-France Region algorithm inventory', 'fr-idf-region', '654b08cdbafc5d5fb1ea1a01', 'inventaire-des-algorithmes-region-ile-de-france.csv',
  (d, at) => { const rec = csvOf(d, ';'); need(rec, "Description > Nom de l'algorithme"); return { rows: mapIdf(rec, at), n: rec.length }; });
export const frAntibes = frAdapter('Antibes algorithms', 'fr-antibes', '601415b2c0afd4b5f8be9d0c', 'antibes-daio-acces-algorithmes-recueil-202301.csv',
  (d, at) => { const rec = csvOf(d, ',', 'windows-1252'); need(rec, "NOM DE L'ALGORITHME"); return { rows: mapAntibes(rec, at), n: rec.length }; });
export const frNantes = frAdapter('Nantes Métropole algorithms', 'fr-nantes-metropole', '5f7d05344b6a6a1625d147ef', '244400404_algorithmes-nantes-metropole.json',
  (d, at) => { const items = JSON.parse(utf8(d)); if (!Array.isArray(items) || !items.length) throw new Error('the file has no rows'); return { rows: mapMinimal(items, 'fr-nantes-metropole', at), n: items.length }; });
export const frParis = frAdapter('Ville de Paris algorithms', 'fr-paris', '61fb53ade6661cea9e952885', 'algorithmes.json',
  (d, at) => { const items = JSON.parse(utf8(d)); if (!Array.isArray(items) || !items.length) throw new Error('the file has no rows'); return { rows: mapMinimal(items, 'fr-paris', at), n: items.length }; });

// ================================================================= Switzerland (Bundeskanzlei, KI-Projekte der Bundesverwaltung)
const CH_FILE_URL = 'https://www.bk.admin.ch/dam/de/sd-web/hmohIr7ZqPaX/KI-Projekte%20der%20Bundesverwaltung%20CSV.csv';
const CH_FILE_DATE = '2026-09-10';   // the date shown next to the CSV on https://www.bk.admin.ch/de/projekte (the collector's value)
const CH_ORG_EMAILS = new Set(['it@swissmedic.ch', 'helpline@eda.admin.ch']);
// The "Projektleitung" values the collector's author reviewed by hand because they contain a personal name, keyed by the
// first 16 hex characters of the SHA-256 of the value as published (so no name is kept in the code): value → its form
// without the name.
const CH_LEAD_CLEAN: Record<string, string> = {
  'c2ab6c8711324aa2': 'Abteilung Innovation und Partnerschaften, Konsularische Direktion',
  '8fb9a104bfa7e1a7': 'Armee Stab; RUAG AG',
  '3b15025ef09c1c02': 'RUAG AG; Armee Stab',
  '13778882047fda8d': 'Leiter Daten- und Informationsmanagement, RSIT, armasuisse',
  '68c83c28d8ca6d0b': 'Digital production, Agroscope',
  'bdbd50dc628483d7': 'Leiter IT-Office bei TCIT',
  'ed1cf1bb9fefa453': 'University of Neuchâtel',
};
const leadHash = (v: string) => crypto.createHash('sha256').update(v, 'utf8').digest('hex').slice(0, 16);
const CH_DESC: [string, string][] = [['Problemstellung', 'Projektbeschreibung - Problemstellung'], ['Lösungsansatz', 'Projektbeschreibung - Lösungsansatz'], ['Motivation', 'Projektbeschreibung - Motivation'],
  ['Nutzen', 'Projektbeschreibung - Nutzen'], ['Output', 'Projektbeschreibung - Output'], ['Zielgruppe', 'Projektbeschreibung - Zielgruppe']];
const CH_BODY_TYPE: [RegExp, string][] = [[/zoll und grenzsicherheit|\bbazg\b/u, 'tax_or_customs'], [/überwachung post- und fernmeldeverkehr/u, 'police_or_justice'],
  [/^bundesamt|staatssekretariat|finma|wettbewerbskommission|stiftungsaufsicht|finanzverwaltung|^bit$|information service center/u, 'agency_or_regulator']];
const CH_STOP: Record<string, Set<string>> = {
  de: new Set('der die das und für mit von werden wird ist eine einer zur zum auf den des im nicht sowie durch bei'.split(' ')),
  fr: new Set('le la les des et pour dans une un est sont du au aux par sur qui que avec ce cette'.split(' ')),
  en: new Set('the and of to for is are with in on by this that which from as be an'.split(' ')),
  it: new Set('il la le di e per un una che con del della dei sono nel alla gli'.split(' ')),
};
const chs = (x: unknown): string | null => { if (x == null) return null; const s = strip(String(x).replace(/ /g, ' ')); return s || null; };
export function chLanguage(text: string, sprachen: string | null): [string, string] {
  const codes = pyLower(sprachen ?? '').split(/[;,\s]+/u).filter((c) => has(CH_STOP, c));
  if (codes.length === 1) return [codes[0]!, 'source_field'];
  const words = pyLower(text ?? '').match(/[a-zàâäçéèêëîïôöùûüœ']+/gu) ?? [];
  const cand = codes.length ? codes : Object.keys(CH_STOP);
  const score: Record<string, number> = Object.fromEntries(cand.map((c) => [c, words.filter((w) => CH_STOP[c]!.has(w)).length]));
  let best = cand[0]!;
  for (const c of cand) if (score[c]! > score[best]!) best = c;
  if (score[best] === 0) return [codes.length ? codes[0]! : 'de', 'default'];
  return [best, 'stopword_rule'];
}
const chDate = (d: unknown) => { const s = chs(d); if (!s) return null; const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(s); return m ? `${m[3]}-${m[2]}-${m[1]}` : s; };
const EMAIL = /[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/g;
export function mapCh(all: Record<string, string>[], retrieved: string): Row[] {
  const SID = 'ch-bund-ki-projekte';
  return all.filter((a) => chs(a.Projektname) && chs(a.ID)).map((a) => {
    const g = (k: string) => chs(a[k]);
    const pl = g('Projektleitung'), lead = pl && has(CH_LEAD_CLEAN, leadHash(pl)) ? CH_LEAD_CLEAN[leadHash(pl)]! : pl;
    const dept = g('Einsetzende Einrichtungen - Departement'), amt = g('Einsetzende Einrichtungen - Amt'), bereich = g('Einsetzende Einrichtungen - Bereich'), andere = g('Einsetzende Einrichtungen - Andere');
    const body = join(' — ', [dept, amt]) || bereich || andere || lead || 'Bundesverwaltung (Einrichtung in der Quelle nicht angegeben)';
    const r = newRow({ source_id: SID, source_record_id: g('ID'), entry_url: `${CH_FILE_URL}#ID=${g('ID')}`, retrieved_at: retrieved, source_updated: CH_FILE_DATE, jurisdiction: 'CH', level: 'national', public_body: body, name_original: g('Projektname') });
    const t = pyLower(amt ?? '');
    if (amt) { for (const [rx, code] of CH_BODY_TYPE) if (rx.test(t)) { r.public_body_type = code; break; } }
    else if (dept && /departement|bundeskanzlei/u.test(pyLower(dept))) r.public_body_type = 'ministry_or_department';
    const parts = CH_DESC.map(([lab, col]) => [lab, g(col)] as const);
    const desc = parts.filter(([, v]) => v).map(([lab, v]) => `${lab}: ${v}`).join('\n\n');
    const [d, trunc] = clip(desc || null);
    r.description_original = d;
    const plain = parts.map(([, v]) => v).filter(Boolean).join(' ');
    [r.language] = chLanguage(plain || r.name_original!, g('Sprachen'));
    if (r.language === 'en') r.name_en = r.name_original;
    r.src_category = g('Themenfelder');
    r.src_status = g('Projektstatus');
    r.status = derive.status(r.src_status);
    const start = g('Startdatum '), exact = pyLower(g('Genaues Startdatum (Monat, Jahr)') ?? '');
    if (start) r.start_date = exact === 'false' ? cp(start).slice(0, 4).join('') : start;
    const closed = pyLower(g('Schluss des Projekts') ?? ''), end = chDate(a.Enddatum);
    if (end && closed === 'true') r.end_date = end;
    const c = g('Ansprechpersonen');
    if (c) {
      if (pyLower(c).startsWith('für angaben zur ansprechperson')) r.contact_original = c.replace(/\.\.\s*$/u, '.');
      else r.contact_original = [...new Set((c.match(EMAIL) ?? []).filter((e) => CH_ORG_EMAILS.has(pyLower(e))))].join('; ') || null;
    }
    const ml = g('Komponenten des Maschinellen Lernens / Optimierung des Outputs');
    const techText = join(' ', [ml, r.src_category, g('Projektbeschreibung - Lösungsansatz')]);
    const textPf = join(' ', [r.name_original, plain]);
    [r.policy_area, r.policy_area_basis] = derive.policyArea(textPf, null);
    [r.function, r.function_basis] = derive.functionOf(`${textPf} ${r.src_category ?? ''}`);
    [r.technology, r.technology_basis] = derive.technology(techText, r.language);
    const bet = g('Projektbeschreibung - Beteiligte Einrichtungen');
    r.notes = join('; ', ['No explicit reuse licence stated by the source; shown with attribution to the source', 'list of AI PROJECTS of the federal administration (voluntary entries), not only systems in use',
      g('Sprachen') ? `Sprachen (source): ${g('Sprachen')}` : null, g('Link') ? `project website (source field Link): ${g('Link')}` : null,
      bereich ? `Bereich: ${one(bereich, 250)}` : null, andere ? `Einsetzende Einrichtungen - Andere: ${one(andere, 250)}` : null, lead ? `Projektleitung: ${one(lead, 250)}` : null,
      bet ? `Beteiligte Einrichtungen (role not specified by source): ${one(bet, 400)}` : null, g('Datentyp') ? `Datentyp: ${one(g('Datentyp')!, 250)}` : null, ml ? `ML-Komponenten: ${one(ml, 250)}` : null,
      start ? `start_date is the PROJECT start (Startdatum ${start}; Genaues Startdatum=${exact || 'n/s'})` : null, closed ? `Schluss des Projekts=${closed}` : null,
      end ? `Enddatum (project end) ${end}${closed === 'true' ? '' : ' — project not closed, so not used as end_date'}` : null, trunc ? 'description truncated to 4000 characters' : null,
      c && !pyLower(c).startsWith('für angaben') ? 'named contact persons in source not ingested (personal data)' : null]);
    return r;
  });
}
export const chBundKi: Adapter = {
  name: 'Swiss federal administration AI projects', sources: ['ch-bund-ki-projekte'],
  async run(ctx) {
    const file = await ctx.get(CH_FILE_URL, { accept: 'text/csv,text/plain' });
    const records = csvRecords(utf8(file.data), ';', true);
    need(records, 'Projektname', 'ID', 'Startdatum ');
    const rows = mapCh(records, isoSeconds(ctx.now));
    return { rows: { 'ch-bund-ki-projekte': rows }, raw: [{ name: 'ki_projekte_bund.csv', url: file.url, data: file.data }], entriesInSource: { 'ch-bund-ki-projekte': rows.length },
      notes: [`source_updated is the date shown next to the file on the publisher's page when the adapter was written (${CH_FILE_DATE}); check it against the page on the live comparison`] };
  },
};

// ================================================================= Basque Country (Open Data Euskadi, XLSX)
const PV_URL = 'https://opendata.euskadi.eus/catalogo/-/catalogo-de-algoritmos-y-sistemas-de-ia/';
const PV_FILE = 'https://opendata.euskadi.eus/contenidos/ds_registros/catalogo_algoritmos_ia/opendata/catalogo_algoritmos_ia.xlsx';
const PV_NA = /^\s*(no procede\.?|no aplica\.?| |)\s*$/iu;
const p2 = (n: number) => String(n).padStart(2, '0');
/** A cell as Python's str() of the openpyxl value (data_only). */
export function pyCell(v: any): string | null {
  if (v == null) return null;
  if (v instanceof Date) return `${v.getUTCFullYear()}-${p2(v.getUTCMonth() + 1)}-${p2(v.getUTCDate())} ${p2(v.getUTCHours())}:${p2(v.getUTCMinutes())}:${p2(v.getUTCSeconds())}`;
  if (typeof v === 'boolean') return v ? 'True' : 'False';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'object') {
    if (Array.isArray(v.richText)) return v.richText.map((x: any) => x.text).join('');
    if ('result' in v) return pyCell(v.result);
    if ('text' in v) return pyCell(v.text);
  }
  return String(v);
}
const pvs = (x: string | null): string | null => { if (x == null) return null; const s = strip(x); return PV_NA.test(s) ? null : s; };
export function mapPv(rows: (string | null)[][], retrieved: string): Row[] {
  const out: Row[] = [];
  for (const a of rows) {
    if (a[0] == null || a[0] === '') continue;   // continuation line: an extra dataset of the previous system
    const s = (i: number) => pvs(a[i] ?? null);
    const r = newRow({ source_id: 'es-pv-catalogo-algoritmos', source_record_id: a[0], entry_url: `${PV_URL}#id=${a[0]}`, retrieved_at: retrieved, jurisdiction: 'ES', level: 'regional', subnational_unit: 'Euskadi',
      public_body_type: 'regional_government', language: 'es', name_original: strip(String(a[1])) });
    r.public_body = join(' — ', [s(7), s(6)]) || 'Gobierno Vasco';
    r.description_original = clip(s(5))[0];
    r.src_category = s(2);
    r.src_status = s(3);
    r.status = derive.status(a[3]);
    const d = a[4] != null ? strip(a[4]) : '';
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(d);
    r.start_date = m ? `${m[3]}-${m[2]}-${m[1]}` : /^\d{4}$/.test(d) ? d : null;
    r.developer = s(10);
    r.developer_type = r.developer ? 'external' : 'not_stated';
    r.src_risk_label = s(22);
    r.human_oversight_original = clip(s(19), 3000)[0];
    const techText = join(' ', [s(14), s(15), s(16), s(17)]);
    const textPf = join(' ', [r.name_original, s(5)]);
    [r.policy_area, r.policy_area_basis] = derive.policyArea(textPf, r.src_category);
    [r.function, r.function_basis] = derive.functionOf(`${textPf} ${s(15) ?? ''}`);
    [r.technology, r.technology_basis] = derive.technology(techText, 'es');
    [r.automation_level, r.automation_basis] = derive.automationLevel(r.human_oversight_original);
    r.notes = join('; ', [s(9) ? `technical body: ${s(9)}` : null, s(15) ? `Tipo de algoritmo: ${one(s(15)!, 200)}` : null, s(23) ? `risk measurement procedure: ${one(s(23)!, 200)}` : null,
      'named responsible person in source not ingested (personal data)', 'Basque-language version of the same catalogue is in sheet Katalogoa of the source file']);
    out.push(r);
  }
  return out;
}
export async function readPvSheet(data: Buffer): Promise<(string | null)[][]> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data as never);
  const ws = wb.getWorksheet('Catálogo');
  if (!ws) throw new Error('the workbook no longer has the sheet "Catálogo"');
  const out: (string | null)[][] = [];
  for (let n = 3; n <= ws.rowCount; n++) {
    const vals = ws.getRow(n).values as any[];
    out.push(Array.from({ length: Math.max(24, vals.length - 1) }, (_, i) => pyCell(vals[i + 1])));
  }
  return out;
}
export const esPvCatalogo: Adapter = {
  name: 'Basque public-sector catalogue of algorithms and AI systems', sources: ['es-pv-catalogo-algoritmos'],
  async run(ctx) {
    const file = await ctx.get(PV_FILE, { accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,*/*;q=0.5' });
    const rows = mapPv(await readPvSheet(file.data), isoSeconds(ctx.now));
    if (!rows.length) throw new Error('the file has no rows');
    return { rows: { 'es-pv-catalogo-algoritmos': rows }, raw: [{ name: 'catalogo_algoritmos_ia.xlsx', url: file.url, data: file.data }], entriesInSource: { 'es-pv-catalogo-algoritmos': rows.length } };
  },
};

// ================================================================= Chile (GobLab UAI, Repositorio de Algoritmos Públicos, JSON API)
const CL_BODYTYPE: Record<string, string> = { Municipalidad: 'municipality', Municipal: 'municipality', 'Poder Judicial': 'police_or_justice', Escuela: 'education_body' };
const clClean = (v: unknown): string | null => { if (v == null) return null; const s = strip(String(v).replace(/[ \t\r\f\v]+/g, ' ')); return s || null; };
const clIsoMy = (s: unknown) => {
  const t = typeof s === 'string' ? s : '';
  let m = /^(\d{1,2})\/(\d{4})$/.exec(t);
  if (m) return `${m[2]}-${p2(Number(m[1]))}`;
  m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return clClean(s);
};
export function mapCl(recs: any[], retrieved: string): { rows: Row[]; skipped: number } {
  const SID = 'cl-goblab-algoritmos-publicos', out: Row[] = [];
  let skipped = 0;
  for (const r of recs) {
    const inst = (r.instituciones ?? []).filter((i: any) => clClean(i?.nombre));
    if (!inst.length) { skipped++; continue; }
    const types = new Set(inst.map((i: any) => i.tipo_institucion).filter(Boolean));
    const btypes = new Set([...types].map((t) => (has(CL_BODYTYPE, t as string) ? CL_BODYTYPE[t as string]! : null)));
    const btype = btypes.size === 1 ? [...btypes][0]! : null;
    const regions: string[] = (r.region ?? []).map((x: any) => x.nombre);
    const todo = regions.length === 1 && regions[0] === 'Todo Chile';
    const level = btype === 'municipality' ? 'local' : todo ? 'national' : 'other_public';
    const est = r.estadoconocido_set ?? [], last = est.length ? est[est.length - 1] : {};
    const cats = (r.categorias ?? []).map((c: any) => `${c.nombre}: ${c.clasificacion}`);
    const dipres = (r.categorias ?? []).filter((c: any) => c.nombre === 'Clasificación DIPRES').map((c: any) => c.clasificacion);
    const ejec = (r.ejecutores ?? []).filter((x: any) => clClean(x?.nombre)).map((x: any) => x.nombre);
    const text = join(' . ', [r.nombre, r.objetivo, r.descripcion]);
    const descRaw = join('\n\n', [r.objetivo ? `Objetivo: ${r.objetivo}` : null, r.descripcion]);
    const fn = derive.functionFromLabel(r.tipo_tarea) ?? derive.functionOf(text);
    const notes = ['academic repository (GobLab UAI) compiled from public sources of the institutions; not a state-run register', `declared as AI in source ("se declara como IA"): ${r.IA_declarada ? 'yes' : 'no'}`];
    if (r.tipo_tarea) notes.push(`source task type: ${r.tipo_tarea}`);
    if (r.tipo_producto) notes.push(`source process type: ${r.tipo_producto}`);
    if (r.uso_herramientas_eticas) notes.push('source flags "usa herramientas éticas" (applied GobLab ethical tools)');
    if (est.length > 1) notes.push(`source lists ${est.length} status records; the last is used`);
    if (level !== 'local' && regions.length && !todo) notes.push(`regions of operation: ${regions.join(', ')}`);
    let notesOut = notes.join(' | ');
    let desc = descRaw ? strip(descRaw.replace(/[ \t]+/g, ' ')) || null : null;
    if (desc && cp(desc).length > 4000) { const n = cp(desc).length; desc = cp(desc).slice(0, 4000).join(''); notesOut = `${notesOut} | description truncated to 4000 of ${n} characters`; }
    const e = newRow({ source_id: SID, source_record_id: String(r.id), entry_url: `https://algoritmospublicos.cl/repositorio/${r.slug}`, retrieved_at: retrieved, source_updated: clIsoMy(last.actualizado),
      jurisdiction: 'CL', level, subnational_unit: level === 'local' && regions.length && !todo ? regions.join(', ') : null, public_body: inst.map((i: any) => strip(i.nombre)).join(' ; '), public_body_type: btype,
      name_original: strip(r.nombre), name_en: null, language: 'es', description_original: desc, src_category: cats.join(' ; ') || null, src_status: clClean(last.estado), status: derive.status(last.estado),
      start_date: clIsoMy(r.lanzamiento), developer: ejec.join(' ; ') || null, developer_type: ejec.length ? 'external' : 'not_stated',
      personal_data: r.uso_datos_personales === true ? 'yes' : r.uso_datos_personales === false ? 'no' : 'not_stated', function: fn[0], function_basis: fn[1], notes: notesOut });
    [e.policy_area, e.policy_area_basis] = derive.policyArea(text, dipres);
    [e.technology, e.technology_basis] = derive.technology(text, 'es');
    [e.automation_level, e.automation_basis] = derive.automationLevel(join(' . ', [e.human_oversight_original, e.description_original]));
    out.push(e);
  }
  return { rows: out, skipped };
}
export const clGoblab: Adapter = {
  name: 'Chile, Repositorio de Algoritmos Públicos (GobLab UAI)', sources: ['cl-goblab-algoritmos-publicos'],
  async run(ctx) {
    const recs: any[] = [], raw = [];
    for (let page = 1; page <= 60; page++) {
      const res = await ctx.get(`https://algoritmospublicos.cl/api/proyectos/?page=${page}`, { accept: 'application/json' });
      const j = JSON.parse(utf8(res.data));
      raw.push({ name: `api_proyectos_p${page}.json`, url: res.url, data: res.data });
      if (!Array.isArray(j.results)) throw new Error('the API answer has no "results" list');
      recs.push(...j.results);
      if (!j.next) break;
      if (page === 60) throw new Error('more than 60 pages: stopped (the API may have changed)');
    }
    const m = mapCl(recs, isoSeconds(ctx.now));
    return { rows: { 'cl-goblab-algoritmos-publicos': m.rows }, raw, entriesInSource: { 'cl-goblab-algoritmos-publicos': recs.length }, notes: [`${m.skipped} record(s) without a named institution skipped (as the collector does)`] };
  },
};

/** Built, fixture-tested and switched OFF (not in ADAPTERS): see the header. Key → adapter. */
export const PENDING_ADAPTERS: Record<string, Adapter> = { frOdap, frLaRochelleVille, frLaRochelleCda, frIdf, frAntibes, frNantes, frParis, chBundKi, esPvCatalogo, clGoblab };
