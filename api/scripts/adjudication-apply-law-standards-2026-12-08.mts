// Applies the final decisions of the independent judges on the 138 held or candidate Law & Standards items (owner decision 17
// of 8 Dec 2026: no human review queue; every held or candidate record gets a final publish/reject decision from
// independent judges).
//
//   npx tsx scripts/adjudication-apply-law-standards-2026-12-08.mts --db <DATABASE_URL> [--dry] [--skip-post] [--report <file.json>]
//
// Input: data/research-2026-12/adjudication/law-standards-final.jsonl (one decision per item; judges A and B plus the
// tie-breaker). Three kinds of item:
//   - intel_record  (78, state awaiting_verification): records held by the snapshot source check;
//   - intel_proposal (57, status pending): Law & Standards candidates;
//   - threshold:N   (6, lpm_threshold_values state candidate): figures of the Law Provision Matrix.
// A fix whose final value is a field value (judge A, both judges, or the tie-breaker) is applied as it stands. Judge B's
// fixes are often instructions in prose ("replace with ...", "add '...'"); each of those is turned into a value below
// (PLANS), or recorded as not applied with the reason (NOT_APPLIED). A B-only fix with neither stops the run.
//
// How it writes (the Law & Standards functions, so record versions, the shared version history and the activity log are kept):
//   - record, publish: intel/records.ts updateRecord (a new version whose reason carries the provenance: owner decision 17,
//     the line of the final file, both judges' decisions and the basis; added sources stored as evidence and linked to the
//     version), then setRecordState 'published'. The actor's name starts with "import", so the record is labelled
//     "not yet reviewed by a person" (modules/evidence/verification.ts isBulkActor; its law_reviews row stays not reviewed).
//   - proposal, publish: intel/records.ts applyProposal with the fixes as edits (automatic: the approval is not a person's).
//   - record, reject: setRecordState 'rejected' with the reason (never deleted). Proposal, reject: rejectProposal.
//   - threshold value: the fix (field update), then decideThresholdValues under the AI-check account (basis
//     first_release_ai_checked, naming the judges' file); the database guard of migration 359 checks the rule.
//   - every decision: an activity-log line (admin_audit).
// Afterwards the unified review list (rev_tasks) and the search index are brought in step, so the admin review screens no
// longer list these items as waiting.
// Idempotent: an item already in its final state is left as it is.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../src/db.js';
import { openDb } from '../src/open-db.js';
import { audit } from '../src/admin/auth.js';
import { applyProposal, rejectProposal, setRecordState, updateRecord } from '../src/intel/records.js';
import { decideThresholdValues } from '../src/modules/datasets/law-provisions/thresholds.js';
import { aiCheckAccount } from '../src/modules/verification/ai-check-account.js';
import { statusesFor, type Kind } from '../src/intel/taxonomy.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FINAL = path.resolve(HERE, '../data/research-2026-12/adjudication/law-standards-final.jsonl');
export const ACTOR = 'import (adjudication 2026-12-08, owner decision 17: independent judges, not yet reviewed by a person)';
const STAFF = { id: null as unknown as string, name: ACTOR };
const REOPENED = '2026-12-08T00:00:00.000Z';
const DATE = /^\d{4}(-\d{2}(-\d{2})?)?$/;
const DATE_FIELDS = ['announced_on', 'introduced_on', 'adopted_on', 'published_on', 'in_force_on', 'applicable_on', 'enforcement_on', 'ends_on'];

interface Src { url: string; title?: string; claim: string; quote?: string; note?: string }
interface Plan {
  /** field values that replace the judges' wording (B's instructions turned into values, or a status mapped to the kind's vocabulary) */
  set?: Record<string, unknown>;
  /** [field, old, new]: a text replacement (the old text must be found exactly once) */
  replace?: [string, string, string][];
  /** sentences appended to the summary */
  append?: string[];
  /** a sentence appended to the detailed summary (worded dates, source notes) */
  detail?: string[];
  /** sources added as evidence */
  addSources?: Src[];
  /** listed sources the judges found do not support the record (kept, annotated) */
  notSupporting?: string[];
  /** fixes handled by this plan (not taken from the file as they stand) */
  handled?: string[];
}
// Fixes not turned into a value, with the reason (recorded in the report).
const NOT_APPLIED: Record<string, Record<string, string>> = {
  '3d245547-6169-4f3d-88b1-84d16c955651': { official_url: 'Judge A\'s address (cac.gov.cn, 17 Sep 2026) is the item on version 3.0 of the framework (the same address as proposal 9fb2ae85), not version 2.0; the official address is left as it was and the reprint of the 2.0 release is added as a source.' },
  '2cad4a58-d0f8-41fa-8691-b10cab26bb46': { subtype: 'The vocabulary has no subtype for a binding administrative directive; the subtype is left as it was and the type is stated in the detailed summary.' },
  '58df7000-faf7-40f5-a239-79517b5eb23c': { title: 'Judge B: "keep"; the formal title was given only with an ellipsis, so it is not written.' },
  '1f0ff029-5616-4720-a49e-00945bd64f38': { summary: 'Judge B: name the four tiers; the summary already names them (critical, high, limited, minimal or no risk).' },
};
const NOT_APPLIED_PREFIX: Record<string, Record<string, string>> = {   // proposals, by id prefix
  'proposal:bef6a180': { summary: 'Judge B: "keep; quote basis".' },
  'proposal:7bd26a58': { summary: 'Judge B: "keep".' },
  'proposal:1e375e23': { published_on: 'Judge B: "keep 2026-10-19" (the record was already published on 8 Dec 2026).' },
  'proposal:bf528005': { title: 'Judge B: keep 2025-2029; the other period is noted in the detailed summary.' },
};

const PLANS: Record<string, Plan> = {
  '860432ef-9f2c-4317-99dc-b0cfff501933': { set: { kind: 'policy', status: 'adopted' }, handled: [] },   // subtype policy_statement is a policy subtype
  '62561ad1-f1a3-452d-9ce4-067b1a4ca28f': { set: { kind: 'policy', subtype: 'policy_statement', status: 'adopted' }, handled: ['subtype', 'sources'],
    addSources: [{ url: 'https://mediaoffice.ae/en/news/2025/april/14-04/mohammed-bin-rashid-chairs-uae-cabinet', title: 'Mohammed bin Rashid chairs UAE Cabinet (14 April 2025)', claim: 'Cabinet approval of the Regulatory Intelligence Office, 14 April 2025' },
      { url: 'https://www.wam.ae/en/article/bj6abdw-uae-cabinet-chaired-mohammed-bin-rashid-approves', title: 'UAE Cabinet chaired by Mohammed bin Rashid approves ... (WAM)', claim: 'Cabinet approval of the Regulatory Intelligence Office, 14 April 2025' }],
    detail: ['Type: a Cabinet decision creating an office; not an executive order with a number.'] },
  'ce2218f0-fddf-4845-8c76-cc0c9edb13d1': { set: { announced_on: '2017-10' }, handled: ['sources', 'adopted_on'],
    addSources: [{ url: 'https://ai.gov.ae/strategy/', title: 'UAE National Strategy for Artificial Intelligence 2031', claim: 'Official strategy page' },
      { url: 'https://u.ae/-/media/AI-publications/UAE-National-Strategy-for-Artificial-Intelligence-2031.pdf', title: 'UAE National Strategy for Artificial Intelligence 2031 (PDF)', claim: 'Official strategy text' }],
    detail: ['Dates: vision first announced in October 2017; strategy approved by the Cabinet in 2019.'] },
  '4e5e9684-36f5-4c7f-aed8-c08859b6408a': { set: { adopted_on: '2025-09-11' }, handled: ['adopted_on', 'sources'],
    addSources: [{ url: 'https://www.semafor.com/article/09/12/2025/albania-appoints-first-ai-minister-to-oversee-public-procurement', title: 'Albania appoints first AI minister to oversee public procurement', claim: 'Announcement of 11 September 2025' }],
    detail: ['Dates: sources differ by one day (announced 11 September 2025; in office 12 September 2025).'] },
  'cc364c2c-99eb-4b8a-b4c2-f4a4438c4b9f': { handled: ['sources', 'summary_add'], append: ['Parliament voted on 7 April 2026 (first reading per ARKA). IRIS Merlin reports final adoption, a new Article 9.1 on labelling synthetic content, and entry into force on 28 April 2026; not confirmed from an opened official text.'],
    addSources: [{ url: 'https://arkatelecom.am/en/news/telecom/armenia-to-introduce-mandatory-labeling-of-ai-content-on-television/', title: 'Armenia to introduce mandatory labeling of AI content on television (ARKA, 7 April 2026)', claim: 'Parliament adopted the labelling amendments (first reading)', quote: 'broadcasters and audiovisual service providers will be required to label television content created using artificial intelligence' },
      { url: 'https://merlin.obs.coe.int/article/10537', title: 'IRIS Merlin 10537 (European Audiovisual Observatory)', claim: 'Final adoption, new Article 9.1 and entry into force on 28 April 2026, as reported; seen in search results only (HTTP 403 when opened)' }],
    notSupporting: ['https://panarmenian.net/m/eng/news/332384/'] },
  '17173d00-f470-4980-8c28-196c4ee4f5e6': { handled: ['summary'], append: ['The government page now says the principles evolved into the 10 guardrails of the Voluntary AI Safety Standard (September 2024).'] },
  'f1b512f5-3e60-4ead-adfe-5ea892eb9252': { set: { published_on: '2024-09-05' }, handled: ['published_on', 'summary'],
    replace: [['summary', 'The government did not proceed with it.', 'With the National AI Plan (2 December 2025) the government said it would not proceed with these proposals at this time and would rely on existing laws.']],
    detail: ['Dates: consultation opened 5 September 2024 and closed 4 October 2024.'] },
  'e5666e8d-d90f-47ef-b96b-8e0c5651ca24': { detail: ['Dates: no single entry-into-force date; some sections take effect 18 months after notification in the gazette.'] },
  '44b5efae-f023-4e8d-8b14-91ade963971f': { handled: ['summary_add', 'summary'], append: ['Approved as a proposal by the Shura Council in April 2024; the government was to draft it as formal legislation within six months and refer it to Parliament; later progress not verified.'] },
  'dd39ad2c-af96-4cdc-b6cf-a9ed3d57da79': { set: { scope: 'Applies to government entities' }, handled: ['scope'] },
  '2cad4a58-d0f8-41fa-8691-b10cab26bb46': { handled: ['subtype'], detail: ['Type: a mandatory Treasury Board policy instrument (directive), not a statute or regulation.'] },
  '3d245547-6169-4f3d-88b1-84d16c955651': { handled: ['official_url', 'sources'],
    addSources: [{ url: 'http://cpc.people.com.cn/n1/2025/0916/c64387-40564753.html', title: 'AI Safety Governance Framework 2.0 released (People\'s Daily, CPC news, 16 September 2025)', claim: 'Release of version 2.0 on 15 September 2025' }] },
  'b13f8e28-18ff-41d0-93f9-c5e75830ddda': { handled: ['sources'], addSources: [{ url: 'https://en.people.cn/n3/2026/0305/c90000-20431958.html', title: 'People\'s Daily (5 March 2026)', claim: 'The 15th Five-Year Plan and AI Plus' }] },
  'e186eec6-3043-4673-83c8-b4cd683e8c66': { handled: ['sources', 'introduced_on', 'title'], set: { introduced_on: '2026-07-21', title: 'Bill 025 of 2026 (Cámara) regulating artificial intelligence in Colombia' },
    addSources: [{ url: 'https://www.redjurista.com/Compilaciones2018/gacetasCongreso/2026/gc_1445_2026.pdf', title: 'Gaceta del Congreso 1445 of 2026', claim: 'Bill 025 of 2026 (Cámara) filed on 21 July 2026' }],
    notSupporting: ['https://www.asuntoslegales.com.co/analisis/ivan-dario-marrugo-4092298/colombia-sin-ley-de-ia-la-ultima-legislatura-de-este-congreso-arranca-con-una-deuda-pendiente-4186611'] },
  '80646548-bb6a-4aba-b9d8-5c16569ddf39': { set: { status: 'lapsed' }, handled: ['status', 'introduced_on', 'summary'],
    replace: [['summary', 'classifying AI systems into four levels by impact and designating a national authority.', 'designating a national authority.']],
    append: ['Archived at the end of the legislature and re-filed as PL 025/2026 Cámara.'], detail: ['Dates: re-filed in July 2025 (reported 29 July 2025).'] },
  '7935a364-8330-42f9-8af6-6ebb883b91c1': { handled: ['sources'], addSources: [{ url: 'https://normograma.mintic.gov.co/mintic/compilacion/docs/CONPES_DNP_4144_2025.htm', title: 'CONPES 4144 de 2025 (MinTIC legal compilation)', claim: 'Text of CONPES 4144' }] },
  '5ece22f2-9eda-48a3-82fd-5486d8c1f9bf': { handled: ['summary', 'introduced_on'], append: ['Not yet adopted.'] },
  'b5cb1f7c-9463-4f77-b7a4-31d50965b207': { set: { adopted_on: '2026-08-05' }, handled: ['source_url', 'sources', 'adopted_on'],
    addSources: [{ url: 'https://techafricanews.com/2026/08/11/algeria-moves-to-implement-national-ai-strategy-with-inter-ministerial-roadmap/', title: 'Algeria moves to implement national AI strategy with inter-ministerial roadmap', claim: 'The inter-ministerial roadmap' }],
    detail: ['Dates: 5 August 2026 is the date of the inter-ministerial meeting.'] },
  '38102677-7ed8-480d-9248-bc0a625a3a6d': { handled: ['summary'], replace: [['summary', 'as of the sources found.', 'as of the sources found (September 2026).']] },
  '3c6934bc-725d-4543-b3ba-e60cc77daf57': { set: { status: 'announced' }, handled: ['status'] },   // "in preparation" is a policy status; for a legal instrument announced with no text: announced
  '28c2fcee-41a1-4306-bc1f-cc6a112110dd': { handled: ['source_url', 'summary'], append: ['Drafting was reported complete on 27 July 2026; it awaits the President\'s signature and was not found signed as of 8 December 2026.'],
    addSources: [{ url: 'https://digitalpolicyalert.org/event/42278-ministry-of-communication-and-digital-affairs-announced-completion-of-drafting-of-presidential-regulation-to-govern-artificial-intelligence-utilisation', title: 'Digital Policy Alert: completion of drafting announced', claim: 'Drafting reported complete on 27 July 2026' }] },
  '220f47a8-05e7-4774-910d-d6428d3c0232': { set: { adopted_on: '2020-08-10' }, handled: ['sources', 'adopted_on'],
    addSources: [{ url: 'https://oecd.ai/en/dashboards/policy-initiatives/national-ai-strategy-4627', title: 'OECD.AI policy initiatives: National AI Strategy (Indonesia)', claim: 'The strategy and its date' }] },
  '49ffbea3-e1b0-4f02-855d-f6c09290d7b6': { set: { kind: 'policy', subtype: 'policy_statement', status: 'adopted' }, handled: ['sources', 'subtype'],
    addSources: [{ url: 'https://en.globes.co.il/en/article-1001552634', title: 'Globes', claim: 'Government Resolution No. 4255' }], detail: ['Type: a government resolution.'] },
  'd2112d81-979e-43ae-9d2d-32f0d32f702e': { handled: ['sources'],
    addSources: [{ url: 'https://www.pearlcohen.com/israeli-privacy-regulator-issues-guidelines-on-privacy-enhancing-technologies-in-ai-systems/', title: 'Israeli privacy regulator issues guidelines on privacy-enhancing technologies in AI systems (Pearl Cohen, 28 January 2026)', claim: 'Guide released by the Privacy Protection Authority in late December 2025' }],
    notSupporting: ['https://regulations.ai/regulations/RAI-IL-NA-SUMMARY-2026'] },
  'fa26185b-3833-45be-99db-6c51aeabd8a6': { handled: ['summary'], append: ['Approved by the Supreme Council of the Cultural Revolution.'] },
  '7110cb51-de6a-468b-9d90-b23b12231f8a': { handled: ['sources'], addSources: [{ url: 'https://www.asiae.co.kr/en/article/2023122021093202269', title: 'Asia Economy (20 December 2023)', claim: 'Adoption of Article 82-8 in December 2023' }] },
  '8b0ce58b-4e11-423a-9fb4-880302e7f1e4': { handled: ['sources'],
    addSources: [{ url: 'https://digital.nemko.com/regulations/kuwait-ai-regulation', title: 'Kuwait AI regulation (Nemko Digital)', claim: 'Kuwait has formally launched the draft strategy', quote: 'Kuwait has formally launched the draft' },
      { url: 'https://dig.watch/resource/the-kuwait-national-ai-strategy-2025-2028-draft', title: 'The Kuwait National AI Strategy 2025-2028 (draft) (Digital Watch)', claim: 'The draft strategy' }],
    notSupporting: ['https://www.kslaw.com/news-and-insights/from-sand-to-silicon-the-gccs-strategic-pivot-to-artificial-intelligence'] },
  '0303864f-7750-4172-9969-1de8a8352ad6': { handled: [] },
  '3744a927-dbc7-468e-90fb-b824140d57ee': { handled: ['sources'], addSources: [{ url: 'https://www.ey.com/en_kz/technical/tax-alerts/2025/12/law-on-artificial-intelligence-kazakhstan', title: 'Law on artificial intelligence (EY Kazakhstan, December 2025)', claim: 'The companion law' }] },
  '74134528-9986-476c-920b-cd359cfcbf76': { handled: ['sources'], addSources: [{ url: 'https://digitalpolicyalert.org/change/14088-establishment-of-national-agency-for-artificial-intelligence-in-draft-law-on-ai-governance', title: 'Digital Policy Alert: national AI agency in a draft law on AI governance', claim: 'The bill of 17 April 2024' }] },
  'fe320c03-a3a8-4ac0-8d39-9f1dd7a1d1c9': { handled: ['introduced_on'], detail: ['Dates: announced for presentation on 22 April 2026.'] },
  '2f094c40-58f3-43ae-916d-812914250c2d': { handled: ['sources'], detail: ['Source note: airmap.my is an independent archive of the roadmap; the official publisher is MOSTI (mastic.mosti.gov.my).'] },
  'de2e7969-c31f-453a-beee-1e4146d9ad26': { handled: ['sources'], addSources: [{ url: 'https://www.malaysia.gov.my/en/my-initiative/whole-government-digital-services/tadbir-urus/national-guidelines-on-artificial-intelligence-governance-and-ethics-aige', title: 'National Guidelines on AI Governance and Ethics (malaysia.gov.my)', claim: 'Official page of the guidelines' }] },
  '75a6f23e-b6d7-4e93-bd33-89900859620c': { handled: ['sources'], addSources: [{ url: 'https://www.allenandgledhill.com/perspectives/publications/bulletins-malaysia/2026/mcmc-issues-risk-mitigation-code-and-child-protection-code-under-the-online-safety-act-2025/', title: 'MCMC issues Risk Mitigation Code and Child Protection Code under the Online Safety Act 2025 (Allen & Gledhill)', claim: 'The Risk Mitigation Code under the Act' }] },
  '6fd37494-b22e-4129-a8b2-0f9ba9250b5e': { handled: ['summary', 'sources'], append: ['Not enacted as of the sources found (July 2026): earlier announcements of imminent assent, in November 2025 and early 2026, did not happen.'] },
  '04dce93c-67fb-4013-bf05-def93f59ea2c': { set: { published_on: '2025-06-30' }, handled: ['sources', 'published_on'],
    addSources: [{ url: 'https://www.regjeringen.no/id3112327/', title: 'Consultation on the draft AI Act (regjeringen.no)', claim: 'Official consultation page, 30 June 2025' }], detail: ['Dates: consultation opened 30 June 2025.'] },
  '5d0f52ce-d52c-40f5-9d2b-0726373130a1': { set: { adopted_on: '2025-07-08' }, handled: ['sources', 'adopted_on'],
    addSources: [{ url: 'https://www.mbie.govt.nz/business-and-employment/business/support-for-business/responsible-ai-guidance-for-businesses', title: 'Responsible AI guidance for businesses (MBIE)', claim: 'Official page of the guidance' }] },
  '1fb910a1-dcbd-4d83-a45a-3ff75aed58b5': { handled: ['sources'],
    addSources: [{ url: 'https://timesofoman.com/article/150123-oman-launches-national-artificial-intelligence-programme', title: 'Oman launches National Artificial Intelligence Programme (Times of Oman, 22 September 2024)', claim: 'Programme launched on 22 September 2024; covers 2024-2026' }],
    notSupporting: ['https://blog.decree.om/2024/omans-national-artificial-intelligence-policy/'] },
  'a1907f8c-058a-4e1b-a657-7b3f63695de0': { handled: ['adopted_on'], detail: ['Dates: reported on 1 May 2026.'] },
  'c5c7fc47-60bd-41c3-a8a3-0660a4b1a63d': { handled: ['summary'], append: ['The regulation has 36 articles in six titles.'] },
  '58df7000-faf7-40f5-a239-79517b5eb23c': { handled: ['title'] },
  '52a3879b-84bc-4441-acaa-d45a78e3232e': { handled: ['summary'], append: ['The six pillars are taken from the strategy text; they were not found in the source re-opened on 8 December 2026.'] },
  '666c2edd-3219-459e-90b1-c7fd6dfa006d': { handled: ['summary', 'sources'], append: ['The content-labelling, training-data and sovereign or national model duties apply from 1 March 2027.'],
    addSources: [{ url: 'https://tass.com/society/2180163', title: 'TASS', claim: 'Dates of application' }] },
  '89e624d6-fe89-401e-8fea-6307a45a7fdf': { set: { in_force_on: '2021-01' }, handled: ['in_force_on'] },
  '1f0ff029-5616-4720-a49e-00945bd64f38': { handled: ['summary'] },
  'c0e702bc-544b-4cc4-8e11-3546efb70ea7': { handled: ['sources'], addSources: [{ url: 'https://aiverifyfoundation.sg/resources/mgf-gen-ai/', title: 'Model AI Governance Framework for Generative AI (AI Verify Foundation)', claim: 'Official page of the framework' }] },
  '54ae0629-ddee-418e-af85-3fb819be1ef2': { handled: ['summary_add', 'adopted_on', 'summary'], append: ['The Generative AI guideline was issued later; its year is not confirmed.', 'The centre is now named the AI Governance Practice Center (AIGPC).'] },
  '93aab455-a249-40ce-bd51-1df548745995': { handled: ['summary'], append: ['As reported in the press; the official text in the Grand National Assembly was not read.'] },
  '8b6a427d-a34d-42c4-917e-9627498ce5be': { handled: ['sources'], addSources: [{ url: 'https://ai.taiwan.gov.tw/news/executive-yuan-announces-artificial-intelligence-plan/', title: 'Executive Yuan announces Artificial Intelligence plan', claim: 'The plan for 2023-2026' }] },
  'f1f105f7-98b8-4d61-9c97-529207ccacdb': { handled: ['summary_add', 'summary'], append: ['A court challenge by SpaceXAI (formerly xAI) on First Amendment grounds is pending; unproven.'] },
  '413cb5a8-3755-4aeb-b9c0-762b4104cae0': { set: { adopted_on: '2024-08-09', official_url: 'https://www.ilga.gov/Legislation/publicacts/view/103-0804' }, handled: ['adopted_on', 'official_url'] },
  '45587447-c51a-4db3-889d-04e6e051961a': { set: { gazette_ref: 'Decree No. DCCII' }, handled: ['sources', 'gazette_ref'],
    addSources: [{ url: 'https://vaticanstate.va/en/news/1301-the-governorate-of-vatican-city-state-s-guidelines-on-artificial-intelligence.html', title: 'The Governorate of Vatican City State\'s guidelines on artificial intelligence', claim: 'Official page of the guidelines' }] },
  '34cf6944-a48b-4fbe-9ade-31b581adeb5f': { handled: ['summary'], append: ['It uses a three-tier risk classification.'] },
  'd046c063-4c15-48e8-86f0-e10e757929be': { handled: ['source_url', 'sources', 'summary'],
    replace: [['summary', 'which were then developed and largely superseded by the standalone 2025 AI Law.', 'and these provisions continue to apply alongside the AI Law in force from 1 March 2026 (Allen & Gledhill).']],
    addSources: [{ url: 'https://english.luatvietnam.vn/law-on-digital-technology-industry-no-71-2025-qh15-dated-june-14-2025-of-the-national-assembly-405695-doc1.html', title: 'Law on Digital Technology Industry No. 71/2025/QH15 (LuatVietnam)', claim: 'Text and dates of the law' }] },
  '564409ce-e5ce-4764-997b-e4a4dbc85c82': { handled: ['sources'], addSources: [{ url: 'https://web-api-backend.clad.org/uploads/declaracion-lahabana-es-2023.pdf', title: 'Declaración de La Habana 2023 (CLAD)', claim: 'Approval of the charter, November 2023' }] },

  // ---------------------------------------------------------------- proposals
  'proposal:76f97ea5-8c35-4687-b690-1f4198b02c1d': { handled: ['title'],
    set: { summary: 'Interim final rule of the Bureau of Industry and Security (BIS) setting a framework for exports of advanced computing chips and of closed AI model weights. BIS announced its rescission on 13 May 2025; no Federal Register rule formalising the rescission is cited, so the record does not say repealed.' },
    addSources: [{ url: 'https://www.bis.gov/press-release/department-commerce-rescinds-biden-era-artificial-intelligence-diffusion-rule-strengthens-chip-related', title: 'Department of Commerce rescinds Biden-era Artificial Intelligence Diffusion Rule (BIS, 13 May 2025)', claim: 'Rescission announced on 13 May 2025',
      quote: 'Today, the Department of Commerce (DOC) announced a rescission of the Biden Administration’s AI Diffusion Rule' }] },
  'proposal:18a980ac-935c': { set: { published_on: null, adopted_on: '2023-09-13' }, handled: ['published_on', 'adopted_on'], detail: ['Dates: 21 September 2023 is the entry into force; the Official Journal date is not on the source page.'] },
  'proposal:b4f2d9b4-ae27': { handled: ['in_force_on'], detail: ['Dates: in force 7 October 2022 for the listed instructions; other parts later (phased).'] },
  'proposal:b885aee6-6120': { handled: ['in_force_on'], detail: ['Dates: in force 17 November 2023; one instruction effective 1 January 2026.'] },
  'proposal:c61ca05b-bc6f': { set: { published_on: '2024-09-05' }, handled: ['summary_add', 'published_on', 'sources'], summaryFrom: 'fc3cf99c-da1d-48d0-b7a5-578d910a7c00',
    append: ['Entry into force is not confirmed: the Dutch government Treaty Database lists two of the five ratifications it needs (8 December 2026).'],
    detail: ['Dates: opened for signature on 5 September 2024 in Vilnius.'],
    addSources: [{ url: 'https://treatydatabase.overheid.nl/en/Treaty/Details/013947.html', title: 'Treaty Database (Netherlands): treaty 013947', claim: 'Date and place of conclusion (5 September 2024, Vilnius)', quote: 'Date of conclusion 05-09-2024' },
      { url: 'https://treatydatabase.overheid.nl/en/Treaty/Details/013947_p.html', title: 'Treaty Database (Netherlands): treaty 013947, parties', claim: 'Signatures and ratifications' },
      { url: 'https://www.coe.int/en/web/artificial-intelligence/the-framework-convention-on-artificial-intelligence', title: 'The Framework Convention on Artificial Intelligence (Council of Europe)', claim: 'Summary and signatories (from the duplicate snapshot entry fc3cf99c)' }] } as Plan & { summaryFrom: string },
  'proposal:3bbdcc36-a71b': { set: { enforcement_on: '2023-07-05' }, handled: ['enforcement_on', 'sources'],
    addSources: [{ url: 'https://www.nyc.gov/site/dca/about/automated-employment-decision-tools.page', title: 'Automated Employment Decision Tools (NYC Department of Consumer and Worker Protection)', claim: 'Enforcement from 5 July 2023' }] },
  'proposal:b11fe535-a113': { set: { in_force_on: '2008-10-03' }, handled: ['in_force_on', 'ai_relation'] },   // ai_relation: "general law, AI-relevant" = indirect (already)
  'proposal:fb09ed82-f6db': { handled: ['summary'], append: ['Law firms summarise it as barring covered operators from using student information to train generative AI systems; the bill text was not read.'] },
  'proposal:41411661-e699': { set: { gazette_ref: 'Statutes of 2026, Chapter 860', in_force_on: '2027-01-01' }, handled: ['gazette_ref', 'in_force_on'], detail: ['Dates: in force 1 January 2027 as reported by law firms; the bill text was not read.'] },
  'proposal:1e375e23-e060': { handled: ['published_on'] },
  'proposal:9fb2ae85-3043': { handled: ['summary'], append: ['The issuing body is not stated in the source read.'] },
  'proposal:bef6a180-0737': { handled: ['summary'] },
  'proposal:e63f187c-c115': { handled: ['summary_add', 'status'], append: ['A Senate committee rejected the bill in October 2026 (reported); the plenary outcome is not verified.'] },
  'proposal:bf528005-4a06': { handled: ['title'], detail: ['Some reports give the period as 2025-2030.'] },
  'proposal:4272744b-2456': { set: { adopted_on: '2026-05-21' }, handled: ['summary', 'adopted_on', 'in_force_on'], replace: [['summary', 'reported to target', 'covers']],
    detail: ['Dates: approved by the National Assembly on 21 May 2026; the law is dated 4 August 2026 and took effect on publication.'] },
  'proposal:a63e85cc-6ff3': { set: { status: 'adopted' }, handled: ['status'] },   // policy vocabulary: "Adopted or published"
  'proposal:4a068420-8ccc': { set: { status: 'vetoed', ends_on: '2025-03-24' }, handled: ['status', 'sources'],   // legal vocabulary: the Governor's veto (judges: "expired")
    addSources: [{ url: 'https://iapp.org/news/a/virginia-governor-vetoes-ai-bill', title: 'Virginia governor vetoes AI bill (IAPP)', claim: 'Veto of 24 March 2025' }] },
  'proposal:0bf52e21-e83f': { set: { published_on: '2023-07-05' }, handled: ['published_on'] },
  'proposal:515f74ef-024f': { handled: ['summary'], set: { summary: 'Initiative to amend Articles 4, 6, 25, 26 and 73 of the Constitution so that Congress can issue a general law on artificial intelligence; one of several reported initiatives on the subject.' } },
  'proposal:8eae67d0-d173': { handled: ['summary'], set: { summary: 'Draft presidential regulation on AI ethics, prepared with the roadmap regulation; drafting reported complete on 27 July 2026; not signed as of the sources found.' } },
  'proposal:ef923152-8131': { set: { official_url: 'https://www.mbie.govt.nz/business-and-employment/economic-growth/digital-policy/new-zealands-ai-strategy-investing-with-confidence' }, handled: ['official_url'] },
  'proposal:0c04daf1-d0ca': { handled: ['in_force_on'], detail: ['Dates: in force 3 November 2025; the transition for existing users ended on 3 August 2026.'] },
  'proposal:876b25da-d12a': { set: { title: 'Draft Organic Law (Proyecto de Ley Orgánica) for the good use and governance of artificial intelligence (121/000096)' }, handled: ['title'] },
  'proposal:74a4aadc-6fc9': { set: { adopted_on: '2022-07-27' }, handled: ['adopted_on', 'sources', 'summary_add'], append: ['Its AI provisions were replaced by Law 5321/2026.'],
    addSources: [{ url: 'https://oecd.ai/en/dashboards/policy-initiatives/law-n-49612022-emerging-information-and-communication-technologies-and-societies-enhancing-digital-governance-and-other-provisions-3368', title: 'OECD.AI policy initiatives: Law 4961/2022', claim: 'The law and its date' }] },
  'proposal:7bd26a58-f80a': { handled: ['summary'] },
  'proposal:a1ffc4e0-f3d3': { handled: ['summary', 'sources'], append: ['The official text was not read; entry into force is not verified.'] },
  'proposal:7fbee8b5-35e4': { handled: ['binding'] },
  'proposal:1b108946-5352': { handled: ['summary'], replace: [['summary', 'an implementation plan of projects', 'an implementation plan of 68 projects']] },
  'proposal:e8d36a50-f1f9': { handled: [] },
  'proposal:75585e9b-48f6': { handled: [] },
};
const planFor = (id: string): Plan | undefined => PLANS[id] ?? Object.entries(PLANS).find(([k]) => id.startsWith(k))?.[1];
const notAppliedFor = (id: string) => ({ ...(NOT_APPLIED[id] ?? {}), ...(Object.entries(NOT_APPLIED_PREFIX).find(([k]) => id.startsWith(k))?.[1] ?? {}) });

// ------------------------------------------------------------------ helpers
interface Fix { field: string; value: unknown; quote?: string; from: string; b_value?: unknown }
interface Decision { id: string; title: string; decision: 'publish' | 'reject'; basis: string; reason: string; fixes: Fix[]; redact_names: string[] }
const readFinal = (): (Decision & { line: number })[] => fs.readFileSync(FINAL, 'utf8').split('\n').map((l, i) => [l, i + 1] as const).filter(([l]) => l.trim()).map(([l, line]) => ({ ...JSON.parse(l), line }));
const judgeOf = (d: Decision, j: 'A' | 'B') => (d.basis.startsWith('agreed') ? d.decision : j === 'A' ? 'reject' : 'publish');   // every disagreement was A reject, B publish (final.md)
const sentence = (s: string) => s.trim().replace(/\s+/g, ' ');

/** The field patch, sources and notes for one decision: values from the file, turned instructions from PLANS. */
function buildPatch(d: Decision, cur: Record<string, any>) {
  const plan = planFor(d.id) ?? {};
  const handled = new Set(plan.handled ?? []);
  const notApplied = notAppliedFor(d.id);
  const patch: Record<string, unknown> = {};
  const skipped: { field: string; why: string }[] = [];
  for (const f of d.fixes) {
    if (handled.has(f.field) || f.field in (plan.set ?? {})) continue;
    if (notApplied[f.field]) { skipped.push({ field: f.field, why: notApplied[f.field]! }); continue; }
    // judge B's fix is taken as it stands only when it is already a plain value (a date, an address, a status word)
    const plain = (DATE_FIELDS.includes(f.field) && (f.value === null || DATE.test(String(f.value)))) || (f.field === 'official_url' && /^https:\/\/\S+$/.test(String(f.value)))
      || (f.field === 'status' && /^[a-z_]+$/.test(String(f.value))) || (f.field === 'confidence' && ['high', 'medium', 'low'].includes(String(f.value)));
    if (f.from.startsWith('B') && !plain) throw new Error(`${d.id}: judge B's fix of ${f.field} has no plan: ${JSON.stringify(f.value)}`);
    if (['sources', 'source_url', 'summary_add', 'provision_key'].includes(f.field)) throw new Error(`${d.id}: fix ${f.field} needs a plan`);
    let v = f.value;
    if (DATE_FIELDS.includes(f.field) && v != null && !DATE.test(String(v))) throw new Error(`${d.id}: ${f.field} "${v}" is not a date`);
    if (f.field === 'binding' && typeof v !== 'boolean') throw new Error(`${d.id}: binding "${v}"`);
    patch[f.field] = v;
  }
  Object.assign(patch, plan.set ?? {});
  const text = (field: string) => String(patch[field] ?? cur[field] ?? '');
  for (const [field, from, to] of plan.replace ?? []) {
    const t = text(field);
    if (t.includes(to) && !t.includes(from)) continue;   // already applied
    const n = t.split(from).length - 1;
    if (n !== 1) throw new Error(`${d.id}: the text to replace in ${field} was found ${n} times: "${from}"`);
    patch[field] = t.replace(from, to);
  }
  const from = (plan as any).summaryFrom as string | undefined;
  if (from) patch.summary = `__FROM__${from}`;   // resolved by the caller (needs the database)
  for (const a of from ? [] : plan.append ?? []) { const t = text('summary').trim(); if (!t.includes(sentence(a))) patch.summary = `${t}${t ? ' ' : ''}${sentence(a)}`; }
  for (const a of plan.detail ?? []) { const t = text('summary_detail').trim(); if (!t.includes(sentence(a))) patch.summary_detail = `${t}${t ? ' ' : ''}${sentence(a)}`; }
  // a status must belong to the kind's vocabulary
  const kind = (patch.kind ?? cur.kind) as Kind;
  const status = (patch.status ?? cur.status) as string | null;
  if (status && !(statusesFor(kind) as Record<string, string>)[status]) throw new Error(`${d.id}: status "${status}" is not a status of a ${kind} record`);
  for (const f of DATE_FIELDS) if (patch[f] != null && !DATE.test(String(patch[f]))) throw new Error(`${d.id}: ${f} "${patch[f]}" is not a date`);
  return { patch, plan, skipped };
}

async function addEvidence(db: Db, recordId: string, proposalId: string | null, plan: Plan, d: Decision & { line: number }) {
  const ids: number[] = [];
  for (const s of plan.addSources ?? []) {
    if ((await db.query(`SELECT 1 FROM intel_evidence WHERE record_id = $1 AND url = $2`, [recordId, s.url])).rows.length) continue;
    const { rows } = await db.query<{ id: number }>(`INSERT INTO intel_evidence (record_id, proposal_id, field, claim, quote, url, source_title, grade, retrieved_at, quote_found, human_verified, verified_by)
      VALUES ($1,$2,'record',$3,$4,$5,$6,NULL,$7,$8,false,$9) RETURNING id`,
      [recordId, proposalId, `${s.claim} (source added by the independent judges, adjudication line ${d.line})`, s.quote ?? null, s.url, s.title ?? null, REOPENED, s.quote ? true : null, ACTOR]);
    ids.push(Number(rows[0]!.id));
  }
  for (const url of plan.notSupporting ?? []) {
    await db.query(`UPDATE intel_evidence SET claim = $3 WHERE record_id = $1 AND url = $2 AND coalesce(claim, '') NOT LIKE 'Listed by the research snapshot; the independent judges found%'`,
      [recordId, url, 'Listed by the research snapshot; the independent judges found this page does not support the record (8 Dec 2026); kept for the record, replaced by the sources they re-opened.']);
  }
  return ids;
}

export interface Outcome { id: string; line: number; type: string; decision: string; before: string; after: string; changed: string[]; skipped?: { field: string; why: string }[]; record_id?: string; note?: string }

export async function applyLawStandardsAdjudication(db: Db, o: { dry?: boolean; log?: (s: string) => void } = {}) {
  const log = o.log ?? (() => {});
  const out: Outcome[] = [];
  const finals = readFinal();
  if (finals.length !== 138) throw new Error(`expected 138 decisions, found ${finals.length}`);
  const names = finals.flatMap((d) => d.redact_names ?? []).map((n) => n.toLowerCase());
  const aiCheck = o.dry ? null : await aiCheckAccount(db);
  const proposalRecord = new Map<string, string>();   // proposal id → the record it became

  // ---- pass 1: records and proposals (a threshold value may hang on a proposal)
  for (const d of finals.filter((x) => !x.id.startsWith('threshold:'))) {
    const isProposal = d.id.startsWith('proposal:');
    const id = isProposal ? d.id.slice(9) : d.id;
    const provenance = `owner decision 17 of 8 Dec 2026; data/research-2026-12/adjudication/law-standards-final.jsonl line ${d.line}; judge A ${judgeOf(d, 'A')}, judge B ${judgeOf(d, 'B')}; ${d.basis}`;
    const reason = `Rejected by the independent judges (${provenance}): ${d.reason}`.slice(0, 2000);
    if (!isProposal) {
      const cur = (await db.query<any>(`SELECT * FROM intel_records WHERE id = $1`, [id])).rows[0];
      if (!cur) throw new Error(`${id}: record not found`);
      const target = d.decision === 'publish' ? 'published' : 'rejected';
      if (cur.state === target) { out.push({ id: d.id, line: d.line, type: 'record', decision: d.decision, before: cur.state, after: cur.state, changed: [], note: 'already in its final state' }); continue; }
      if (cur.state !== 'awaiting_verification') throw new Error(`${id}: state ${cur.state}, expected awaiting_verification`);
      if (d.decision === 'reject') {
        if (!o.dry) {
          await db.transaction(async (tx) => { await setRecordState(tx, id, 'rejected', ACTOR, reason); });
          await audit({ db }, STAFF, 'rejected a Law & Standards record (independent judges, owner decision 17; unpublished, kept)', id, { line: d.line, basis: d.basis });
        }
        out.push({ id: d.id, line: d.line, type: 'record', decision: 'reject', before: cur.state, after: o.dry ? cur.state : 'rejected', changed: [], note: d.reason.slice(0, 300) });
        log(`${d.id}: reject`); continue;
      }
      const { patch, plan, skipped } = buildPatch(d, cur);
      const pub = JSON.stringify(Object.values({ ...cur, ...patch })).toLowerCase();
      if (names.some((n) => pub.includes(n))) throw new Error(`${id}: a private individual's name would be published`);
      let changed: string[] = Object.keys(patch).filter((k) => JSON.stringify(cur[k] ?? null) !== JSON.stringify(patch[k] ?? null));
      if (!o.dry) {
        await db.transaction(async (tx) => {
          const evIds = await addEvidence(tx, id, null, plan, d);
          const ch = await updateRecord(tx, id, patch, { actor: ACTOR, reason: `Fixes of the independent judges applied (${provenance}).${evIds.length ? ` ${evIds.length} source(s) added.` : ''}`, evidenceIds: evIds, verification: 'automatic', correction: true });
          changed = ch.map((c) => c.field);
          if (evIds.length) changed.push(`evidence +${evIds.length}`);
          await setRecordState(tx, id, 'published', ACTOR, `Published under owner decision 17 (no human review queue) after the decision of the independent judges: not yet reviewed by a person. ${provenance}.`);
        });
        await audit({ db }, STAFF, 'published a Law & Standards record (independent judges, owner decision 17; not yet reviewed by a person)', id, { line: d.line, basis: d.basis, fields: changed });
      }
      out.push({ id: d.id, line: d.line, type: 'record', decision: 'publish', before: cur.state, after: o.dry ? cur.state : 'published', changed, ...(skipped.length ? { skipped } : {}) });
      log(`${d.id}: publish (${changed.join(', ') || 'no field changes'})`);
    } else {
      const p = (await db.query<any>(`SELECT * FROM intel_proposals WHERE id = $1`, [id])).rows[0];
      if (!p) throw new Error(`${id}: proposal not found`);
      const final = d.decision === 'publish' ? 'approved' : 'rejected';
      if (p.status === final) {
        if (p.target_id) proposalRecord.set(id, p.target_id);
        out.push({ id: d.id, line: d.line, type: 'proposal', decision: d.decision, before: p.status, after: p.status, changed: [], note: 'already in its final state', record_id: p.target_id ?? undefined }); continue;
      }
      if (!['pending', 'needs_research'].includes(p.status)) throw new Error(`${id}: status ${p.status}, expected pending (final ${final})`);
      if (d.decision === 'reject') {
        if (!o.dry) {
          await rejectProposal(db, id, ACTOR, reason);
          await audit({ db }, STAFF, 'rejected a Law & Standards proposal (independent judges, owner decision 17; unpublished, kept)', id, { line: d.line, basis: d.basis });
        }
        out.push({ id: d.id, line: d.line, type: 'proposal', decision: 'reject', before: p.status, after: o.dry ? p.status : 'rejected', changed: [], note: d.reason.slice(0, 300) });
        log(`${d.id}: reject`); continue;
      }
      const cur = { ...p.fields };
      const { patch, plan, skipped } = buildPatch(d, cur);
      if (typeof patch.summary === 'string' && patch.summary.startsWith('__FROM__')) {
        const src = (await db.query<any>(`SELECT fields FROM intel_proposals WHERE id = $1`, [patch.summary.slice(8)])).rows[0];
        if (!src?.fields?.summary) throw new Error(`${id}: no summary on ${patch.summary.slice(8)}`);
        const base = String(src.fields.summary).trim();
        patch.summary = [base, ...(plan.append ?? []).map(sentence)].join(' ');
      }
      const pub = JSON.stringify(Object.values({ ...cur, ...patch, title: patch.title ?? p.title })).toLowerCase();
      if (names.some((n) => pub.includes(n))) throw new Error(`${id}: a private individual's name would be published`);
      const changed = Object.keys(patch).filter((k) => JSON.stringify(cur[k] ?? null) !== JSON.stringify(patch[k] ?? null));
      let recordId: string | undefined;
      if (!o.dry) {
        recordId = await applyProposal(db, id, { actor: ACTOR, automatic: true, publish: true, edits: patch,
          note: `Approved and published under owner decision 17 (no human review queue) after the decision of the independent judges: not yet reviewed by a person. Fixes applied: ${changed.join(', ') || 'none'}. ${provenance}.` });
        const evIds = await db.transaction(async (tx) => addEvidence(tx, recordId!, id, plan, d));
        if (evIds.length) await updateRecord(db, recordId, {}, { actor: ACTOR, reason: `${evIds.length} source(s) added by the independent judges (${provenance}).`, evidenceIds: evIds, verification: 'automatic', correction: true });
        await audit({ db }, STAFF, 'published a Law & Standards proposal (independent judges, owner decision 17; not yet reviewed by a person)', id, { line: d.line, basis: d.basis, record: recordId, fields: changed, sources_added: evIds.length });
        proposalRecord.set(id, recordId);
      }
      out.push({ id: d.id, line: d.line, type: 'proposal', decision: 'publish', before: p.status, after: o.dry ? p.status : 'approved', changed: [...changed, ...((plan.addSources ?? []).length ? [`evidence +${plan.addSources!.length}`] : [])], record_id: recordId, ...(skipped.length ? { skipped } : {}) });
      log(`${d.id}: publish (${changed.join(', ') || 'no field changes'})`);
    }
  }

  // ---- pass 2: threshold values of the Law Provision Matrix
  for (const d of finals.filter((x) => x.id.startsWith('threshold:'))) {
    const vid = Number(d.id.slice(10));
    const v = (await db.query<any>(`SELECT * FROM lpm_threshold_values WHERE id = $1`, [vid])).rows[0];
    if (!v) throw new Error(`${d.id}: not found`);
    const target = d.decision === 'publish' ? 'published' : 'rejected';
    if (v.state === target) { out.push({ id: d.id, line: d.line, type: 'threshold', decision: d.decision, before: v.state, after: v.state, changed: [], note: 'already in its final state' }); continue; }
    if (v.state !== 'candidate') throw new Error(`${d.id}: state ${v.state}, expected candidate`);
    const set: Record<string, unknown> = {};
    for (const f of d.fixes) {
      if (f.field === 'provision_key') set.provision_key = f.value;
      else if (f.field === 'status' && vid === 6) {
        // the vocabulary has no "rescission announced": the value stays "rescinded" (its quote is the announcement), and the
        // date basis says what the judges found
        set.date_basis = 'BIS announced the rescission on 13 May 2025 and said it would publish a regulation formalising it; no such Federal Register rule is cited, and the rule is not enforced (independent judges, 8 Dec 2026).';
        if (!v.event_date) set.event_date = '2025-05-13';
      } else throw new Error(`${d.id}: fix ${f.field} has no handling`);
    }
    if (!v.record_id && v.proposal_id) {
      const rid = proposalRecord.get(v.proposal_id) ?? (await db.query<any>(`SELECT target_id FROM intel_proposals WHERE id = $1 AND status = 'approved'`, [v.proposal_id])).rows[0]?.target_id;
      if (rid) set.record_id = rid; else if (!o.dry) throw new Error(`${d.id}: its instrument (proposal ${v.proposal_id}) is not a record`);
    }
    const changed = Object.keys(set).filter((k) => JSON.stringify(v[k] ?? null) !== JSON.stringify(set[k] ?? null));
    const ref = `owner decision 17 of 8 Dec 2026: independent judges A and B (${d.basis}), data/research-2026-12/adjudication/law-standards-final.jsonl line ${d.line}`;
    if (!o.dry) {
      await db.transaction(async (tx) => {
        if (changed.length) {
          const keys = changed;
          await tx.query(`UPDATE lpm_threshold_values SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')}, updated_at = now() WHERE id = $1`, [vid, ...keys.map((k) => set[k])]);
        }
        if (d.decision === 'publish') {
          const r = await decideThresholdValues(tx, [vid], 'approve', { kind: 'ai_check', name: aiCheck!.name, staffId: aiCheck!.id }, `Published under owner decision 17 after the decision of the independent judges; not reviewed by a person.`, { approvalRef: ref });
          if (r.refused.length) throw new Error(`${d.id}: refused: ${r.refused.map((x) => x.reason).join('; ')}`);
        } else {
          await decideThresholdValues(tx, [vid], 'reject', { kind: 'ai_check', name: aiCheck!.name, staffId: aiCheck!.id }, `Rejected by the independent judges: ${d.reason}`.slice(0, 1500));
        }
      });
      await audit({ db }, STAFF, `${d.decision === 'publish' ? 'published' : 'rejected'} a threshold value of the Law Provision Matrix (independent judges, owner decision 17; AI-check account, not reviewed by a person)`, String(vid), { line: d.line, fields: changed });
    }
    out.push({ id: d.id, line: d.line, type: 'threshold', decision: d.decision, before: v.state, after: o.dry ? v.state : target, changed });
    log(`${d.id}: ${d.decision} (${changed.join(', ') || 'no field changes'})`);
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const arg = (name: string) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; };
  const url = arg('--db') ?? process.env.DATABASE_URL;
  if (!url) { console.error('Give the database with --db or DATABASE_URL.'); process.exit(2); }
  const dry = process.argv.includes('--dry');
  const db = await openDb(url);
  try {
    const before = (await db.query<{ state: string; n: number }>(`SELECT state, count(*)::int AS n FROM intel_records WHERE deleted_at IS NULL GROUP BY 1 ORDER BY 1`)).rows;
    const out = await applyLawStandardsAdjudication(db, { dry, log: (s) => console.log(s) });
    const after: Record<string, unknown> = {};
    if (!dry && !process.argv.includes('--skip-post')) {   // --skip-post: run the review and search sync as separate processes (memory)
      const step = async (name: string, f: () => Promise<unknown>) => { try { after[name] = await f(); } catch (e) { after[name] = { error: (e as Error).message.slice(0, 300) }; } };
      await step('review_tasks', async () => { const { syncReview } = await import('../src/modules/review/sync.js'); await syncReview(db, 'adjudication-apply'); return { ok: true }; });
      await step('search', async () => { const { runSearchSync } = await import('../src/jobs/search-sync.js'); await runSearchSync(db, 'adjudication-apply'); return { ok: true }; });
    }
    const counts = (await db.query<{ state: string; n: number }>(`SELECT state, count(*)::int AS n FROM intel_records WHERE deleted_at IS NULL GROUP BY 1 ORDER BY 1`)).rows;
    const proposals = (await db.query<{ status: string; n: number }>(`SELECT status, count(*)::int AS n FROM intel_proposals GROUP BY 1 ORDER BY 1`)).rows;
    const thresholds = (await db.query<{ state: string; n: number }>(`SELECT state, count(*)::int AS n FROM lpm_threshold_values GROUP BY 1 ORDER BY 1`)).rows;
    const tasks = await db.query<{ queue: string; n: number }>(`SELECT queue, count(*)::int AS n FROM rev_tasks WHERE queue IN ('hub_proposal','law_review','legal_status_brief') AND state <> 'resolved' GROUP BY 1 ORDER BY 1`).then((r) => r.rows).catch(() => null);
    const summary = { publish: out.filter((x) => x.decision === 'publish').length, reject: out.filter((x) => x.decision === 'reject').length, already_final: out.filter((x) => x.note === 'already in its final state').length };
    const report = { date: '2026-12-08', dry, actor: ACTOR, input: 'data/research-2026-12/adjudication/law-standards-final.jsonl', summary, records_before: before, records_after: counts, proposals_after: proposals, thresholds_after: thresholds, open_review_tasks: tasks, after, outcomes: out };
    console.log(JSON.stringify({ summary, records_before: before, records_after: counts, proposals_after: proposals, thresholds_after: thresholds, open_review_tasks: tasks, after }, null, 1));
    if (arg('--report')) fs.writeFileSync(arg('--report')!, JSON.stringify(report, null, 1) + '\n');
  } finally { await db.close?.(); }
}
