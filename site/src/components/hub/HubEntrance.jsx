// The Intelligence Hub's front door (/intelligence-hub/ and the app's AI Hub tab): the Hub's databases (historically six; 8 in 4 groups since Phase 1) as large
// panels, each a single link, in two headed groups (owner's database placement of 24 Nov 2026, finishing package item 1;
// the list is content/arms/databases.json `hub`): "Laws and enforcement" (the AI Law & Standards Database, the AI
// Enforcement & Litigation Tracker, the Standards Implementation Tracker) and "Public-sector AI" (the Global Algorithm
// Register, the AI Impact Assessment Registry, the AI Governance Implementation
// Observatory); then the note that the Hub is a living database, with the links to the coverage view, to profiles and
// comparisons and to the research assistant ("Ask aipolicy", in build). The two original panels (Law & Standards,
// Register) read their figures from their own APIs (/v1/intel/stats and /v1/algorithms/dashboard); the observatories
// theirs from their own /meta. The databases are never mixed. The AI Incident Map, the AI System Evaluation & Audit
// Observatory and the AI Accountability & Remedy Observatory belong to the AI Bias arm (/registry/, BiasDatabases.jsx),
// which reuses the observatory panel exported here. Website and app show the same entrance.
import { on, shown } from '../../lib/features.js';
import { dbText } from '../../lib/database-count.js';   // the Hub's count of databases is computed, never typed (8 Dec 2026)
import { useIm } from '../incident/lib.jsx';
import IMT from '../../content/incident-map.json';
import { useApi, num } from './lib.js';
import { U, ROOT, AR, useAr } from './register/lib.jsx';
import Motif from './Motif.jsx';   // one decorative motif per database, by panel id (owner's request of 24 Nov 2026)
import DB from '../../content/arms/databases.json';   // which database is shown where (owner, 24 Nov 2026)
import CV from '../../content/hub/coverage.json';   // the one link to the public coverage view (owner decision 18 Nov 2026, item 9)
import { links as PFL } from '../../content/hub/intelligence.json';   // link to Profiles and comparisons (owner approval 24 Nov 2026, A1.2)
import ENF from '../../content/enforcement.json';
import IAR from '../../content/impact-assessments.json';
import EVO from '../../content/evaluations.json';
import STD from '../../content/standards-implementation.json';
import ACC from '../../content/accountability.json';
import WTT from '../../content/where-to-turn.json';
import PPR from '../../content/public-procurement.json';
import GOV from '../../content/governance-implementation.json';
import { useApi as useObs } from '../observatory/lib.js';
import { brandify } from '../Brand.jsx';

const E = U.entrance, V = E.living;
const day = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '');

/** One database. The name is the link, stretched over the whole panel (one tab stop, one clear accessible name). */
function Panel({ id, t, href, figures, state, motif = id, level = 'h2', parts }) {
  const H = level;
  return (
    <article class={`he-panel he-panel--${id}`} data-panel={id} aria-labelledby={`he-${id}-name`}>
      <p class="he-top"><span class="he-tag" aria-hidden="true">{t.tag}</span><span class="he-kicker">{t.kicker}</span></p>
      <Motif kind={motif} />
      <H class="he-name" id={`he-${id}-name`}><a class="he-link" href={href} aria-describedby={`he-${id}-text`}>{t.name}</a></H>
      <p class="he-text" id={`he-${id}-text`}>{t.text}</p>
      <p class="he-foot">{E.cardNote}{parts?.length > 0 && <><br /><span class="he-parts">{C.labels.parts}: {parts.join(' · ')}</span></>}</p>
      <dl class="he-figs" data-figures={state} aria-label={E.figuresLabel}>
        {figures.map(([label, value]) => (
          <div class="he-fig"><dt class="he-fig__l">{label}</dt><dd class="he-fig__n" data-value={value ?? ''}>{value != null ? num(value) : <span class="he-fig__dash" aria-hidden="true">–</span>}</dd></div>
        ))}
      </dl>
      {state !== 'ok' && <p class="he-figs__state" role="status">{state === 'loading' ? E.figuresLoading : state === 'offline' ? E.figuresOffline : E.figuresError}</p>}
      <p class="he-open" aria-hidden="true">{E.open} <span>→</span></p>
    </article>
  );
}
const stateOf = (s) => (s.data ? 'ok' : s.error === 'offline' ? 'offline' : s.error ? 'error' : 'loading');

/** The record observatories: name, explorer lede, the shared card note (E.cardNote); "Records published" and "Countries"
 *  (owner's instruction of 18 Nov 2026, evening; Changelog v1.13.3–v1.13.7). Figures from each one's /meta, published
 *  records only, so 0 until a person publishes one. Each panel's motif is its own (Motif.jsx, kind = the panel id). */
const recordPanel = (T, s) => ({ t: { tag: T.panel.tag, kicker: T.panel.kicker, name: T.common.name, text: T.explorer.lede },
  figures: [[T.panel.figures.records, s.data?.records?.records], [T.panel.figures.countries, s.data?.records?.countries]] });
/** The AI Governance Implementation Observatory (migration 146) is an indicator framework, not a list of records: its
 *  figures are "Indicators approved" and "Jurisdictions with confirmed values" (counts of approved codebook entries and
 *  of jurisdictions with at least one value a person has confirmed — never a score); its foot is the shared card note, as
 *  on every card (owner approval of 25 Nov 2026; "not a ranking" stays in the standing note on its own pages). */
const governancePanel = (T, s) => ({ t: { tag: T.panel.tag, kicker: T.panel.kicker, name: T.common.name, text: T.home.lede },
  figures: [[T.panel.figures.indicators, s.data?.counts?.indicators_approved], [T.panel.figures.jurisdictions, s.data?.counts?.jurisdictions_with_confirmed_values]] });
const OBS = { enforcement: { T: ENF }, 'impact-assessments': { T: IAR }, evaluations: { T: EVO }, 'standards-implementation': { T: STD },
  accountability: { T: ACC }, 'governance-implementation': { T: GOV, shape: governancePanel },
  // Databases 9 and 10 (Phase 2 A and C, 7 Dec 2026), shown only once their switches are on. Where to turn has no panel texts
  // of its own: its kicker is its own "inDevelopment" line and its figure labels are the shared ones (no new wording).
  'where-to-turn': { T: { ...WTT, panel: { tag: 'W', kicker: WTT.common.inDevelopment, figures: ACC.panel.figures } } }, 'public-procurement': { T: PPR } };

/** One observatory's panel (Hub entrance and the AI Bias arm page). */
/** Each Hub panel's address (content/arms/databases.json `hub`; moved pages since the Phase 1 regrouping, 7 Dec 2026). */
const HUB_HREF = Object.fromEntries(DB.hub.groups.flatMap((g) => g.items).map((x) => [x.dataset, x.href]));
// `name`: the database (content/arms/databases.json cards) whose approved name, one-liner and page the panel shows.
export function ObservatoryPanel({ id, level = 'h2', name, parts }) {
  const o = OBS[id], s = useObs(`/v1/${id}/meta`), { t, figures } = (o.shape ?? recordPanel)(o.T, s);
  return <Panel id={id} t={name ? named(name, t) : t} parts={parts} href={name ? card(name).page : HUB_HREF[id] ?? `/${id}/`} state={stateOf(s)} figures={figures} level={level} />;
}

/** The Hub's two original databases, each with its own figures (read once by the entrance). The living-database table
 *  reads every Hub database's date of the data and next update from GET /v1/datasets (owner approval of 25 Nov 2026). */
function LawPanel({ level, law, t = E.law, parts }) {
  const I = law.data?.indicators, F = E.law.figures;
  return <Panel id="law" t={t} parts={parts} href={`${ROOT}/law-and-standards/`} state={stateOf(law)} level={level}
    figures={[[F.jurisdictions, I?.jurisdictions?.value], [F.records, law.data?.records], [F.laws, I?.laws_in_force?.value], [F.institutions, I?.institutions?.value]]} />;
}
function RegisterPanel({ level, reg, t = E.register, parts }) {
  const R = reg.data?.totals, G = E.register.figures;
  return <Panel id="register" t={t} parts={parts} href={`${AR}/`} state={stateOf(reg)} level={level}
    figures={[[G.systems, R?.systems], [G.countries, R?.countries], [G.official, R?.official_entries], [G.sources, R?.sources]]} />;
}
// Phase 1 regrouping (owner, 7 Dec 2026): the entrance shows the 8 databases in their 4 groups (content/arms/databases.json
// `cards`: approved names and one-line descriptions). A database made from several (Rules in Practice Tracker, Global
// Algorithm Register, AI Law & Standards Database) is one panel; its parts are named on it, never shown as panels of their own.
const C = DB.cards;
const card = (key) => C.items[key];
/** The approved name and one-liner of a database, on its panel's tag and kicker. */
const named = (key, t) => ({ ...t, tag: String(card(key).n), name: card(key).name, text: card(key).oneLine });
const partsOf = (key) => (card(key).parts ?? []).filter(shown).map((p) => p.label);
function IncidentHubPanel({ level }) {
  const s = useIm('/dashboard'), t = s.data?.totals, P = IMT.outside.panel;
  return <Panel id="incident-map" motif="incident" t={named('incident-map', { kicker: P.kicker })} href={card('incident-map').page} state={stateOf(s)} level={level}
    figures={[[P.figures.cases, t?.cases], [P.figures.countries, t?.countries]]} />;
}
/** The aipolicy Bias Registry (shown only once reporting operates): its one public figure, the reports in the published
 *  statistics (GET /v1/registry/stats; a dash until the statistics are published). */
function BiasHubPanel({ level }) {
  const s = useObs('/v1/registry/stats'), B = DB.biasRegistry;
  return <Panel id="bias-registry" motif="bias" t={named('bias-registry', { kicker: B.kicker })} href={card('bias-registry').page} state={stateOf(s)} level={level}
    figures={[[B.figures.total, s.data?.live ? s.data.total : null]]} />;
}
function HubPanel({ dataset: key, level, law, reg }) {
  const parts = partsOf(key);
  if (key === 'law-and-standards') return <LawPanel level={level} law={law} t={named(key, E.law)} parts={parts} />;
  if (key === 'algorithm-register') return <RegisterPanel level={level} reg={reg} t={named(key, E.register)} parts={parts} />;
  if (key === 'incident-map') return <IncidentHubPanel level={level} />;
  if (key === 'bias-registry') return <BiasHubPanel level={level} />;
  if (key === 'rules-in-practice') return <ObservatoryPanel id="governance-implementation" level={level} name={key} parts={parts} />;
  return <ObservatoryPanel id={key} level={level} name={key} parts={parts} />;
}
/** The groups and databases of the entrance; the Bias Registry only once it operates (content rule 1). */
const HUB_GROUPS = C.groups.map((g) => ({ id: g.id, title: g.title, items: g.items.filter((k) => (k !== 'bias-registry' || on('biasReporting')) && (k !== 'where-to-turn' || on('whereToTurn')) && (k !== 'public-procurement' || on('publicProcurement'))) }));
/** The dataset whose date of the data and next update a database's row shows (its main or first part). */
const ROW_DATASET = { 'rules-in-practice': 'governance-implementation' };

/** The research assistant, one small line (the page's own title and "in build"; CLAUDE.md rule 4). Also on the AI Bias arm page. */
// Shown only once Ask aipolicy operates (content/features.json ask; everything visible is Live).
export const ResearchAssistantLink = ({ class: cls }) => !on('ask') ? null : <p class={cls} data-research-assistant-link><a href={DB.researchAssistant.href}>{brandify(DB.researchAssistant.label)}</a></p>;

/** The Hub's databases in their headed groups (8 in 4 since Phase 1) (content/arms/databases.json `hub`). Also on the Databases arm
 *  page (/databases/, WP3.4), one heading level lower. */
export function HubGroups({ headLevel = 'h2', panelLevel = 'h3', idPrefix = 'he-group' }) {
  const law = useApi('/stats'), reg = useAr('/dashboard'), H = headLevel;
  return HUB_GROUPS.map((g) => (
    <section class="he-group" data-group={g.id} aria-labelledby={`${idPrefix}-${g.id}`}>
      <H class="he-group__h" id={`${idPrefix}-${g.id}`}>{g.title}</H>
      <div class="he-panels" role="group" aria-labelledby={`${idPrefix}-${g.id}`}>
        {g.items.map((x) => <HubPanel dataset={x} level={panelLevel} law={law} reg={reg} />)}
      </div>
    </section>
  ));
}

export default function HubEntrance({ app = false }) {
  const ds = useObs('/v1/datasets');
  // The living-database table: the six Hub databases in the order of the entrance (content/arms/databases.json), each
  // with its date of the data and its next update as GET /v1/datasets publishes them (next_update null: not scheduled).
  const byId = Object.fromEntries((ds.data?.items ?? []).map((d) => [d.id, d]));
  const rows = HUB_GROUPS.flatMap((g) => g.items).map((k) => ({ key: k, dataset: ROW_DATASET[k] ?? k, href: card(k).page, label: card(k).name }));
  return (
    <div class={app ? 'he he--app' : 'he'}>
      <HubGroups />

      {/* App build (owner, 30 Nov 2026: the AI Hub shows datasets only): the database panels; the living-database
          table and its links stay on the website (each database page states its own date and update). */}
      {!app && <section class="he-living" aria-labelledby="he-living" data-living>
        <div class="he-living__text">
          <h2 class="he-living__h" id="he-living"><span class="hd-dot" aria-hidden="true" />{V.title}</h2>
          <p>{dbText(V.text)}</p>
        </div>
        <div class="he-living__dates">
          <table>
            <caption class="visually-hidden">{V.tableCaption}</caption>
            <thead><tr><th scope="col">{V.database}</th><th scope="col">{V.asOf}</th><th scope="col">{V.next}</th></tr></thead>
            <tbody>
              {rows.map((x) => { const d = byId[x.dataset]; return (
              <tr data-db={x.key}><th scope="row"><a href={x.href}>{x.label}</a></th>
                <td data-as-of>{d?.data_as_of ? day(d.data_as_of) : ds.loading ? '…' : V.unknown}</td>
                <td data-next>{d?.update?.next_update ? day(d.update.next_update) : ds.loading ? '…' : V.notScheduled}</td></tr>); })}
            </tbody>
          </table>
          <p class="he-living__cad"><span>{V.cadenceLabel}</span> {V.cadence}</p>
          <p class="he-living__cad" data-coverage-link><a href={`${ROOT}/coverage/`}>{CV.hubLink}</a> — {CV.hubLinkNote}</p>
          <p class="he-living__cad" data-profiles-link><a href={`${ROOT}/profiles/`}>{PFL.label}</a> — {brandify(PFL.note)}</p>
          <ResearchAssistantLink class="he-living__cad" />
        </div>
      </section>}
    </div>
  );
}
