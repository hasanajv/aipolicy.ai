// AI Incident Map: the record-level corrections of the pre-publication accuracy audit of 26 November 2026, written into
// the repository snapshot (data/incident-map/snapshot-2026-11/cases.json.gz, demo-cases.json, manifest.json).
//
//   node scripts/incident-audit-patches-2026-11-26.mjs [--check]
//
// Idempotent: every step tests the present value first, so a second run writes nothing. The snapshot is the authority
// for every case the import itself published; scripts/final-audit-fixes-2026-11-26.mts re-imports it into an existing
// database and a fresh import reads it directly. Each patch names the auditor's evidence (the address that was opened).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'incident-map', 'snapshot-2026-11');
const RETRIEVED = '2026-11-26T00:00:00.000Z';
const src = (url, title, publisher, type, date, supports, quote = null) => ({ url, title, publisher, type, date, language: 'en', retrieved_at: RETRIEVED, http_status: 200, supports, quote });

/** id → steps. set: fields; replace: [field, from, to]; source: [index, {…}]; addSource: {…} (at: index); timeline: [index, {…}]; addEvent: {…}; shift: n (timeline source indexes after an insert at 0). */
export const PATCHES = {
  'IM-00846D': { evidence: 'https://www.asiae.co.kr/en/article/2024061313261745572', why: 'the mobile host does not open; the same article on the main host does',
    source: [[1, { url: 'https://www.asiae.co.kr/en/article/2024061313261745572' }]] },
  'IM-06985B': { evidence: 'https://balkaninsight.com/2024/04/03/greek-ministry-fined-over-surveillance-systems-at-asylum-centres/bi/', why: 'editing remnant ", ;" in the summary',
    replace: [['summary', 'for breaches of the GDPR, ; the authority', 'for breaches of the GDPR; the authority']] },
  'IM-099966': { evidence: 'https://www.govinfo.gov/content/pkg/USCOURTS-cand-3_15-cv-03747/pdf/USCOURTS-cand-3_15-cv-03747-16.pdf', why: 'the cited order gives no date for the preliminary approval',
    timeline: [[0, { date: null }, { date: '2020-08-19' }]] },
  'IM-0CC12C': { evidence: 'https://itwire.com/business-it-news/security/oaic-finds-against-7-eleven-over-facial-recognition-usage.html', why: 'the cited report is dated 14 October 2021; the printable link serves an interstitial page',
    set: { date_key: '2021-10-14', status_as_of: '2021-10-14' }, source: [[0, { date: '2021-10-14' }], [1, { url: 'https://natlawreview.com/article/australia-objects-to-7-eleven-s-store-use-facial-recognition-technology' }]],
    timeline: [[2, { date: '2021-10-14' }, { date: '2021-10-13' }]] },
  'IM-32C811': { evidence: 'https://internetfreedom.in/delhi-polices-facial-recognition-flagged-25-jailed-people-at-jantar-mantar-this-dragnet-must-end/', why: 'the police list had 2,873 names; 205 is the subset the newspaper checked',
    replace: [['summary', 'said that of 205 people the police told the Supreme Court its system had identified at a protest site, at least 25 were in jail at the time.',
      'said that of the 205 people facing the gravest charges on a list of 2,873 people that the police told the Supreme Court its system had identified at a protest site, at least 25 were in jail at the time.']] },
  'IM-38C4E8': { evidence: 'https://techcrunch.com/2024/11/15/gms-cruise-to-pay-500000-fine-to-doj-admits-submitting-false-report/', why: 'a second source that opens for the fine and the admission',
    addSource: [src('https://techcrunch.com/2024/11/15/gms-cruise-to-pay-500000-fine-to-doj-admits-submitting-false-report/', 'GM\'s Cruise to pay $500,000 fine to DOJ, admits submitting false report', 'TechCrunch', 'press', '2024-11-15',
      'Press report of the USD 500,000 fine, the admission of a false report and the deferred prosecution agreement.')] },
  'IM-3A3D65': { evidence: 'https://www.garanteprivacy.it/home/docweb/-/docweb-display/docweb/10132048', why: 'the authority\'s own notice records a pending appeal against the decision',
    set: { legal_status: 'regulator_decision_under_appeal', subject_position: 'Luka Inc. has appealed against the decision, as the authority\'s notice records. No public statement by the company was found in the sources consulted.' },
    append: [['summary', ' According to the authority\'s notice, an appeal against the decision is pending; until it is decided the ancillary sanction of publishing the order is not applied. The outcome of the appeal was not found in the sources consulted.']] },
  'IM-3F94E7': { evidence: 'https://ia.acs.org.au/article/2025/australian-man-fined--350k-for-making-ai-deepfakes.html', why: 'the proceeding number is in none of the three cited press reports',
    set: { case_name: 'eSafety Commissioner v [respondent] (Federal Court of Australia, Brisbane; penalty judgment of 26 September 2025)' } },
  'IM-582414': { evidence: 'https://www.justice.gov/opa/pr/justice-department-requires-realpage-end-sharing-competitively-sensitive-information-and', why: 'the cited release shows only a proposed consent judgment awaiting court approval; it is the source that establishes the status',
    set: { legal_status: 'pending_litigation' }, swapSources: [0, 1] },
  'IM-5BA76F': { evidence: 'https://www.justice.gov/crt/case/united-states-v-meta-platforms-inc-fka-facebook-inc-sdny', why: 'official case page that opens and carries every key fact',
    addSource: [src('https://www.justice.gov/crt/case/united-states-v-meta-platforms-inc-fka-facebook-inc-sdny', 'United States v. Meta Platforms, Inc., f/k/a Facebook, Inc. (S.D.N.Y.)', 'US Department of Justice, Civil Rights Division', 'regulator_decision', null,
      'Case page: settlement, its entry on 27 June 2022, the civil penalty and the later compliance targets.', 'The settlement also required Meta to pay a civil penalty of $115,054, the maximum penalty available under the FHA at the time of the settlement.')] },
  'IM-6C3E1E': { evidence: 'https://www.cbc.ca/news/canada/british-columbia/lawyer-chatgpt-fake-precedent-1.7126393', why: 'the neutral citation is in neither cited source',
    set: { case_name: 'Zhang v. Chen (Supreme Court of British Columbia)' } },
  'IM-7F30D8': { evidence: 'https://www.poderjudicial.es/cgpj/es/Poder-Judicial/Noticias-Judiciales/Imponen-la-medida-de-libertad-vigilada-durante-un-ano-a-los-15-menores-acusados-de-manipular-y-difundir-imagenes-de-menores-desnudas-en-Badajoz',
    why: 'the judgment is dated 20 June 2024 and was made public on 9 July 2024; the judgment number is in no cited source',
    set: { case_name: 'Juzgado de Menores de Badajoz, judgment of 20 June 2024 (made public on 9 July 2024)', date_key: '2024-06-20', status_as_of: '2024-07-09' },
    replace: [['summary', 'In July 2024 the juvenile court in Badajoz found', 'In a judgment of 20 June 2024, given by agreement of the parties and made public by the judiciary on 9 July 2024, the juvenile court in Badajoz found']],
    addSource: [{ at: 0, ...src('https://www.poderjudicial.es/cgpj/es/Poder-Judicial/Noticias-Judiciales/Imponen-la-medida-de-libertad-vigilada-durante-un-ano-a-los-15-menores-acusados-de-manipular-y-difundir-imagenes-de-menores-desnudas-en-Badajoz',
      'Imponen la medida de libertad vigilada durante un año a los 15 menores acusados de manipular y difundir imágenes de menores desnudas en Badajoz', 'Consejo General del Poder Judicial', 'official_report', '2024-07-09',
      'Official note of the judiciary: the judgment of 20 June 2024, given by agreement, and the measure imposed.', 'La sentencia del 20 de junio, dictada en conformidad'), language: 'es' }],
    timeline: [[1, { date: '2024-06-20', event: 'Juvenile court in Badajoz places fifteen minors on one year of probation (judgment given by agreement; made public on 9 July 2024).', source: 0 }, { date: '2024-07' }]] },
  'IM-904AD3': { evidence: 'https://blogs.duanemorris.com/classactiondefense/wp-content/uploads/sites/56/2026/07/Clearview-AI-Inc.-Opinion-7.13.26.pdf', why: 'the ruling of 13 July 2026 is shown by the opinion itself, not by a May 2025 article',
    timeline: [[2, { source: 0 }, { source: 1 }]] },
  'IM-91078E': { evidence: 'https://decisions.civilresolutionbc.ca/crt/crtd/en/525448/1/document.do', why: 'the decision was issued on 14 February 2024; the tribunal decision is the primary source',
    set: { date_key: '2024-02-14', status_as_of: '2024-02-14' }, replace: [['summary', 'and, in February 2024, held Air Canada liable', 'and, on 14 February 2024, held Air Canada liable']],
    addSource: [{ at: 0, ...src('https://decisions.civilresolutionbc.ca/crt/crtd/en/525448/1/document.do', 'Moffatt v. Air Canada, 2024 BCCRT 149', 'British Columbia Civil Resolution Tribunal', 'court_ruling', '2024-02-14',
      'The tribunal decision itself: negligent misrepresentation, the amounts ordered, date of issue.', 'Date Issued: February 14, 2024') }],
    timeline: [[0, { date: '2024-02-14', source: 0 }, { date: '2024-02' }]] },
  'IM-930152': { evidence: 'https://www.rnz.co.nz/news/world/465742/australian-court-fines-trivago-45m-for-misleading-customers-on-hotel-pricing-claims', why: 'the A$38 million figure is the ACCC\'s account; the court\'s own estimate as reported is about A$30 million',
    replace: [['summary', 'Trivago admitted that between December 2016 and September 2019 consumers overpaid about A$38 million on such offers.',
      'According to the ACCC, Trivago admitted that between December 2016 and September 2019 consumers overpaid about A$38 million on such offers; the court\'s own estimate, as reported, was about A$30 million.']],
    addSource: [src('https://www.rnz.co.nz/news/world/465742/australian-court-fines-trivago-45m-for-misleading-customers-on-hotel-pricing-claims', 'Australian court fines Trivago $45m for misleading customers on hotel pricing claims', 'RNZ', 'press', '2022-04-22',
      'Press report of the penalty and of the court\'s estimate of what consumers overpaid.', 'The court also estimated that consumers ended up paying about $30m more for their hotel rooms')] },
  'IM-95F080': { evidence: 'https://edscoop.com/adelphi-university-student-ai-lawsuit/', why: 'the cited sources give "Sup.Ct." and "last month" (January 2026), not the day or the county',
    set: { date_key: '2026-01', case_name: 'Matter of Newby v. Adelphi University, 2026 NY Slip Op 26021 (New York Supreme Court, January 2026)' },
    timeline: [[1, { date: '2026-01', event: 'The court annuls the finding and orders expungement, as reported.' }, { date: '2026-01-28' }]] },
  'IM-9F6086': { evidence: 'https://www.cnn.com/2024/04/03/middleeast/israel-gaza-artificial-intelligence-bombing-intl/index.html', why: 'the original CNN report opens; the syndicated copy does not',
    source: [[0, { url: 'https://www.cnn.com/2024/04/03/middleeast/israel-gaza-artificial-intelligence-bombing-intl/index.html', publisher: 'CNN', date: '2024-04-03' }]] },
  'IM-ACCBCA': { evidence: 'https://www.datenschutz-berlin.de/fileadmin/user_upload/pdf/pressemitteilungen/2023/20230531_PM_Bussgeld_Bank.pdf', why: 'the public summary was a leftover editing instruction; the new text is built only from the authority\'s press release',
    set: { summary: 'The Berlin data protection authority announced on 31 May 2023 a fine of 300,000 euros against a bank that had refused to give a customer comprehensible information on the reasons for the automated rejection of his credit card application. The bank cooperated with the authority and accepted the fine. The authority did not name the bank.' },
    source: [[1, { supports: 'Press report of the fine.' }]] },
  'IM-B0D083': { evidence: 'https://bankingjournal.aba.com/2025/08/mass-ag-reaches-settlement-with-earnest-operations-for-2-5m-over-ai-lending-bias/', why: 'the settlement records the company\'s denial',
    set: { subject_position: 'Earnest denies the Attorney General\'s allegations and denies that it violated Massachusetts or federal law, as the settlement document records (reported by ABA Banking Journal).' },
    addSource: [src('https://bankingjournal.aba.com/2025/08/mass-ag-reaches-settlement-with-earnest-operations-for-2-5m-over-ai-lending-bias/', 'Mass. AG reaches settlement with Earnest Operations for $2.5M over AI lending bias', 'ABA Banking Journal', 'press', '2025-08',
      'Report of the settlement, including the company\'s denial recorded in it.', 'Earnest denies the AG’s allegations and further denies that it has violated Massachusetts or federal law.')] },
  'IM-B1DB69': { evidence: 'https://www.bbc.com/news/technology-45809919', why: 'a second source that opens for the main claims of the Reuters report',
    addSource: [src('https://www.bbc.com/news/technology-45809919', 'BBC News report of the Reuters investigation into Amazon\'s recruiting tool', 'BBC News', 'press', '2018-10-10', 'Independent account of the Reuters report: the tool, the bias found and its abandonment.')] },
  'IM-BAB40F': { evidence: 'https://www.govinfo.gov/content/pkg/USCOURTS-idd-1_12-cv-00022/pdf/USCOURTS-idd-1_12-cv-00022-13.pdf', why: 'the opinion gives 3,512 records of which the software could use 733; the fee figure is in another order of the same docket',
    replace: [['summary', '(about two thirds of the sample records were unusable)', '(most of the sample records were unusable: of 3,512 participant records the software could use only 733)']],
    addSource: [src('https://www.govinfo.gov/content/pkg/USCOURTS-idd-1_12-cv-00022/pdf/USCOURTS-idd-1_12-cv-00022-15.pdf', 'K.W. v. Armstrong, No. 1:12-cv-00022-BLW (D. Idaho), order on attorney fees', 'US District Court, District of Idaho (via govinfo.gov)', 'court_ruling', null,
      'The order of the same docket that awards the attorney fees stated in the outcome.')] },
  'IM-BD870E': { evidence: 'https://arlegalaid.org/news-events/newsroom.html/article/2017/01/30/seven-individuals-with-disabilities-continue-the-legal-fight-against-secretive-medicaid-home-care-cuts', why: 'the release is datelined 27 January 2017 and says the suit was filed that day',
    source: [[1, { date: '2017-01-27' }]], timeline: [[1, { date: '2017-01' }, { date: '2017-01-26' }]] },
  'IM-C9DCD1': { evidence: 'https://orf.at/stories/3404475/', why: 'the file numbers and the exact dates of the court decisions are in none of the cited sources',
    set: { date_key: '2025-09', case_name: 'Datenschutzbehörde decision of 19 August 2020; Bundesverwaltungsgericht decisions of 2020 and September 2025; Verwaltungsgerichtshof referral' } },
  'IM-D80630': { evidence: 'https://privacyinternational.org/news-analysis/4778/data-protection-impact-assessments-and-id-systems-2021-kenyan-ruling-huduma', why: 'the case caption is in neither cited source',
    replace: [['case_name', 'Republic v Joe Mucheru, Cabinet Secretary Ministry of ICT & 2 others; ex parte Katiba Institute & another (2021)', 'High Court of Kenya, ruling of 14 October 2021 on an application filed by Katiba Institute']] },
  'IM-DA17A4': { evidence: 'https://www.barandbench.com/news/litigation/us-court-dismisses-defamation-case-against-openai-over-inaccurate-chatgpt-response', why: 'the docket number is in none of the cited sources',
    set: { case_name: 'Walters v. OpenAI, L.L.C. (Superior Court of Gwinnett County, Georgia)' } },
  'IM-E0E534': { evidence: 'https://www.aft.org/press-release/federal-suit-settlement-end-value-added-measures-teacher-termination-houston', why: 'the union release only quotes the court\'s sentence; it does not describe what went to trial',
    replace: [['summary', 'and according to the union allowed the procedural due process claim to go to trial because teachers could not verify their scores.',
      'and, as the union quotes the decision, stated that the district\'s teachers "have no meaningful way to ensure correct calculation of their EVAAS scores".']] },
  'IM-EEE35F': { evidence: 'https://iej.org.za/?p=995', why: 'the neutral citation is in none of the cited sources',
    replace: [['case_name', ', [2025] ZAGPPHC 29', '']] },
  'IM-EF1C19': { evidence: 'https://zoek.officielebekendmakingen.nl/ah-tk-20202021-3052.pdf', why: 'the range of the score is not in the cited texts; the source says "risk of fraud"; the ANP report is the second source',
    replace: [['what_the_system_did', 'Generated a risk score between 0 and 1 for each', 'Generated a risk score for each'], ['subject_position', 'estimates a risk of unlawfulness', 'estimates the risk of fraud']],
    source: [[2, { supports: 'Use since 2017, 315 inputs, ranking of all recipients 2017-2021, Accenture involvement.' }]], timeline: [[1, { source: 1 }, { source: 0 }]] },
  'IM-0EF993': { evidence: 'https://noyb.eu/en/ai-hallucinations-chatgpt-created-fake-child-murderer', why: 'the sources confirm only that a complaint was filed and received, not that an investigation was opened',
    set: { legal_status: 'reported_only' } },
  'IM-6A31B5': { evidence: 'https://news.bloomberglaw.com/litigation/character-ai-google-agree-to-settle-teen-chatbot-harm-lawsuits', why: 'the sources report an agreement to settle with undisclosed terms; a concluded settlement is not shown',
    set: { legal_status: 'pending_litigation' } },
  'IM-BDF619': { evidence: 'https://www.courtlistener.com/docket/71252521/porcha-woodruff-v-city-of-detroit-mi/', why: 'the plaintiff appealed: Sixth Circuit No. 25-1788, appealed from E.D. Mich. 5:23-cv-11886, notice of appeal filed 30 August 2025 (docket archive opened 26 November 2026)',
    set: { legal_status: 'court_ruling_under_appeal', status_as_of: '2026-09-08' },
    replace: [['outcome', 'The plaintiff\'s lawyer said an appeal was planned.', 'The plaintiff appealed to the US Court of Appeals for the Sixth Circuit (No. 25-1788).']],
    append: [['summary', ' The plaintiff appealed to the US Court of Appeals for the Sixth Circuit (No. 25-1788, notice of appeal filed on 30 August 2025); no decision on the appeal appears in the docket record consulted, whose last listed filing is dated 8 September 2026.']],
    addSource: [src('https://www.courtlistener.com/docket/71252521/porcha-woodruff-v-city-of-detroit-mi/', 'Porcha Woodruff v. City of Detroit, MI, No. 25-1788 (6th Cir.), docket', 'US Court of Appeals for the Sixth Circuit (docket archive hosted by CourtListener / RECAP)', 'court_ruling', '2025-09-02',
      'Docket of the appeal: appealed from E.D. Michigan 5:23-cv-11886, notice of appeal filed 30 August 2025, docketed 2 September 2025.', 'Appealed From: E.D. Michigan ( 5:23-cv-11886 )')],
    addEvent: [{ date: '2025-09-02', event: 'Appeal docketed at the US Court of Appeals for the Sixth Circuit (No. 25-1788).', source: 2 }] },
  'IM-440B04': { evidence: 'https://caselaw.nationalarchives.gov.uk/ewhc/admin/2025/1383', why: 'the address is the National Archives case law service, not BAILII', source: [[1, { publisher: 'The National Archives (Find Case Law)' }]] },
  'IM-4B2CA5': { evidence: 'https://caselaw.nationalarchives.gov.uk/ewca/civ/2020/1058', why: 'the address is the National Archives case law service, not BAILII', source: [[0, { publisher: 'Court of Appeal (Civil Division), via The National Archives (Find Case Law)' }]] },
  'IM-C54BEC': { evidence: 'https://caselaw.nationalarchives.gov.uk/ewca/crim/2021/577', why: 'the address is the National Archives case law service, not BAILII', source: [[0, { publisher: 'Court of Appeal (Criminal Division), via The National Archives (Find Case Law)' }]] },
};

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** Applies the patches to the rows; returns one line per change made (id, field, before, after). Pure apart from mutating `rows`. */
export function applyPatches(rows) {
  const out = [];
  const say = (id, field, from, to) => out.push({ id, field, from, to });
  for (const [id, p] of Object.entries(PATCHES)) {
    const r = rows.find((x) => x.id === id);
    if (!r) throw new Error(`no case ${id} in the snapshot`);
    for (const [f, v] of Object.entries(p.set ?? {})) if (!same(r[f], v)) { say(id, f, r[f], v); r[f] = v; }
    for (const [f, from, to] of p.replace ?? []) { if (String(r[f] ?? '').includes(from) && from !== to) { const n = r[f].split(from).join(to); say(id, f, r[f], n); r[f] = n; } else if (!String(r[f] ?? '').includes(to)) throw new Error(`${id}.${f}: text to replace not found`); }
    for (const [f, text] of p.append ?? []) if (!String(r[f] ?? '').endsWith(text)) { say(id, f, r[f], r[f] + text); r[f] += text; }
    if (p.swapSources) {
      const [a, b] = p.swapSources;
      if (r.sources[0].url !== p.evidence) {
        [r.sources[a], r.sources[b]] = [r.sources[b], r.sources[a]];
        for (const t of r.timeline) t.source = t.source === a ? b : t.source === b ? a : t.source;
        say(id, 'sources (order: the source that establishes the status first)', r.sources[b].url, r.sources[a].url);
      }
    }
    for (const s of p.addSource ?? []) {
      const { at, ...row } = s;
      if (r.sources.some((x) => x.url === row.url)) continue;
      if (at === 0) { r.sources.unshift(row); for (const t of r.timeline) if (t.source != null) t.source += 1; } else r.sources.push(row);
      say(id, `sources (added${at === 0 ? ' as first source' : ''})`, null, row.url);
    }
    for (const [i, v] of p.source ?? []) for (const [k, x] of Object.entries(v)) if (!same(r.sources[i][k], x)) { say(id, `sources[${i}].${k}`, r.sources[i][k], x); r.sources[i][k] = x; }
    for (const [i, v, when] of p.timeline ?? []) {
      const t = r.timeline[i];
      // `when`: the values the event had before the audit (after an insert of a first source the index has moved by one)
      const already = Object.entries(v).every(([k, x]) => same(t[k], x));
      if (already) continue;
      for (const [k, x] of Object.entries(v)) if (!same(t[k], x)) { say(id, `timeline[${i}].${k}`, t[k], x); t[k] = x; }
      void when;
    }
    for (const e of p.addEvent ?? []) if (!r.timeline.some((t) => t.event === e.event)) { const at = r.timeline.findIndex((t) => t.date && e.date && t.date > e.date); r.timeline.splice(at < 0 ? r.timeline.length : at, 0, e); say(id, 'timeline (added)', null, `${e.date}: ${e.event}`); }
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
  const rows = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(DIR, 'cases.json.gz'))).toString('utf8'));
  const changes = applyPatches(rows);
  for (const c of changes) console.log(`${c.id} · ${c.field} · ${JSON.stringify(c.from)?.slice(0, 90)} → ${JSON.stringify(c.to)?.slice(0, 120)}`);
  console.log(`${changes.length} change(s).`);
  if (process.argv.includes('--check') || !changes.length) process.exit(0);
  const manifest = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));
  const json = JSON.stringify(rows);
  const write = (name, data) => { fs.writeFileSync(path.join(DIR, name), data); const b = Buffer.isBuffer(data) ? data : Buffer.from(data); manifest.files[name] = { bytes: b.length, sha256: sha(b) }; };
  write('cases.json.gz', zlib.gzipSync(Buffer.from(json, 'utf8'), { level: 9 }));
  const demoIds = JSON.parse(fs.readFileSync(path.join(DIR, 'demo-cases.json'), 'utf8')).map((r) => r.id);
  write('demo-cases.json', JSON.stringify(demoIds.map((id) => rows.find((r) => r.id === id)), null, 1) + '\n');
  const count = (f) => Object.fromEntries(Object.entries(rows.reduce((m, r) => { const k = f(r); m[k] = (m[k] ?? 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])));
  const GROUPS = { established: ['final_court_ruling', 'regulator_decision', 'official_inquiry_finding', 'acknowledged_by_operator'], alleged_or_pending: ['court_ruling_under_appeal', 'regulator_decision_under_appeal', 'settlement_no_admission', 'pending_litigation', 'regulator_investigation_open'],
    reported: ['study_or_audit_finding', 'reported_only'], not_upheld: ['claim_rejected_or_no_violation_found', 'decision_annulled'] };
  manifest.cases_sha256_uncompressed = sha(json);
  manifest.counts.sources = rows.reduce((n, r) => n + r.sources.length, 0);
  manifest.counts.by_legal_status = count((r) => r.legal_status);
  manifest.counts.by_status_group = count((r) => Object.keys(GROUPS).find((g) => GROUPS[g].includes(r.legal_status)));
  manifest.accuracy_audit = { date: '2026-11-26', applied_by: 'scripts/incident-audit-patches-2026-11-26.mjs', cases_changed: new Set(changes.map((c) => c.id)).size };
  fs.writeFileSync(path.join(DIR, 'manifest.json'), JSON.stringify(manifest, null, 1) + '\n');
  console.log('Snapshot files written.');
}
