// The Intelligence Hub's front door (/intelligence-hub/ and the app's AI Hub tab): the Hub's seven databases as large
// panels, each a single link, in two headed groups (owner's database placement of 24 Nov 2026, finishing package item 1;
// the list is content/arms/databases.json `hub`): "Laws and enforcement" (the Global AI Law & Standards Database, the AI
// Enforcement & Litigation Tracker, the Standards Implementation Tracker) and "Public-sector AI" (the Global Algorithm
// Register, the AI Impact Assessment Registry, the AI Procurement & Vendor Database, the AI Governance Implementation
// Observatory); then the note that the Hub is a living database, with the links to the coverage view, to profiles and
// comparisons and to the research assistant ("Ask aipolicy", in build). The two original panels (Law & Standards,
// Register) read their figures from their own APIs (/v1/intel/stats and /v1/algorithms/dashboard); the observatories
// theirs from their own /meta. The databases are never mixed. The AI Incident Map, the AI System Evaluation & Audit
// Observatory and the AI Accountability & Remedy Observatory belong to the AI Bias arm (/registry/, BiasDatabases.jsx),
// which reuses the observatory panel exported here. Website and app show the same entrance.
import { useApi, num } from './lib.js';
import { U, ROOT, AR, useAr, longDate } from './register/lib.jsx';
import Motif from './Motif.jsx';   // one decorative motif per database, by panel id (owner's request of 24 Nov 2026)
import DB from '../../content/arms/databases.json';   // which database is shown where (owner, 24 Nov 2026)
import CV from '../../content/hub/coverage.json';   // the one link to the public coverage view (owner decision 18 Nov 2026, item 9)
import { links as PFL } from '../../content/hub/intelligence.json';   // link to Profiles and comparisons (owner approval 24 Nov 2026, A1.2)
import ENF from '../../content/enforcement.json';
import PROC from '../../content/procurement.json';
import IAR from '../../content/impact-assessments.json';
import EVO from '../../content/evaluations.json';
import STD from '../../content/standards-implementation.json';
import ACC from '../../content/accountability.json';
import GOV from '../../content/governance-implementation.json';
import { useApi as useObs } from '../observatory/lib.js';
import { brandify } from '../Brand.jsx';

const E = U.entrance, V = E.living;
const day = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '');

/** One database. The name is the link, stretched over the whole panel (one tab stop, one clear accessible name). */
function Panel({ id, t, href, figures, state, motif = id, level = 'h2' }) {
  const H = level;
  return (
    <article class={`he-panel he-panel--${id}`} data-panel={id} aria-labelledby={`he-${id}-name`}>
      <p class="he-top"><span class="he-tag" aria-hidden="true">{t.tag}</span><span class="he-kicker">{t.kicker}</span></p>
      <Motif kind={motif} />
      <H class="he-name" id={`he-${id}-name`}><a class="he-link" href={href} aria-describedby={`he-${id}-text`}>{t.name}</a></H>
      <p class="he-text" id={`he-${id}-text`}>{t.text}</p>
      <p class="he-foot">{t.foot}</p>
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

/** The record observatories: name, explorer lede, the devNote's last sentence; "Records published" and "Countries"
 *  (owner's instruction of 18 Nov 2026, evening; Changelog v1.13.3–v1.13.7). Figures from each one's /meta, published
 *  records only, so 0 until a person publishes one. Each panel's motif is its own (Motif.jsx, kind = the panel id). */
const recordPanel = (T, s) => ({ t: { tag: T.panel.tag, kicker: T.panel.kicker, name: T.common.name, text: T.explorer.lede, foot: T.common.devNote.split('. ').pop() },
  figures: [[T.panel.figures.records, s.data?.records?.records], [T.panel.figures.countries, s.data?.records?.countries]] });
/** The AI Governance Implementation Observatory (migration 146) is an indicator framework, not a list of records: its
 *  figures are "Indicators approved" and "Jurisdictions with confirmed values" (counts of approved codebook entries and
 *  of jurisdictions with at least one value a person has confirmed — never a score), and the panel's foot is the last
 *  sentence of its standing note ("It is not a ranking, and it has no overall score or index."). */
const governancePanel = (T, s) => ({ t: { tag: T.panel.tag, kicker: T.panel.kicker, name: T.common.name, text: T.home.lede, foot: T.common.standingNote.split('. ').pop() },
  figures: [[T.panel.figures.indicators, s.data?.counts?.indicators_approved], [T.panel.figures.jurisdictions, s.data?.counts?.jurisdictions_with_confirmed_values]] });
const OBS = { enforcement: { T: ENF }, procurement: { T: PROC }, 'impact-assessments': { T: IAR }, evaluations: { T: EVO }, 'standards-implementation': { T: STD },
  accountability: { T: ACC }, 'governance-implementation': { T: GOV, shape: governancePanel } };

/** One observatory's panel (Hub entrance and the AI Bias arm page). */
export function ObservatoryPanel({ id, level = 'h2' }) {
  const o = OBS[id], s = useObs(`/v1/${id}/meta`), { t, figures } = (o.shape ?? recordPanel)(o.T, s);
  return <Panel id={id} t={t} href={`/${id}/`} state={stateOf(s)} figures={figures} level={level} />;
}

/** The Hub's two original databases, each with its own figures (read once by the entrance, which also needs them for
 *  the living-database table). */
function LawPanel({ level, law }) {
  const I = law.data?.indicators, F = E.law.figures;
  return <Panel id="law" t={E.law} href={`${ROOT}/law-and-standards/`} state={stateOf(law)} level={level}
    figures={[[F.jurisdictions, I?.jurisdictions?.value], [F.records, law.data?.records], [F.laws, I?.laws_in_force?.value], [F.institutions, I?.institutions?.value]]} />;
}
function RegisterPanel({ level, reg }) {
  const R = reg.data?.totals, G = E.register.figures;
  return <Panel id="register" t={E.register} href={`${AR}/`} state={stateOf(reg)} level={level}
    figures={[[G.systems, R?.systems], [G.countries, R?.countries], [G.official, R?.official_entries], [G.sources, R?.sources]]} />;
}
const HubPanel = ({ dataset, level, law, reg }) => (dataset === 'law-and-standards' ? <LawPanel level={level} law={law} />
  : dataset === 'algorithm-register' ? <RegisterPanel level={level} reg={reg} /> : <ObservatoryPanel id={dataset} level={level} />);

/** The research assistant, one small line (the page's own title and "in build"; CLAUDE.md rule 4). Also on the AI Bias arm page. */
export const ResearchAssistantLink = ({ class: cls }) => <p class={cls} data-research-assistant-link><a href={DB.researchAssistant.href}>{brandify(DB.researchAssistant.label)}</a> {DB.researchAssistant.inBuild}</p>;

export default function HubEntrance({ app = false }) {
  const law = useApi('/stats'), lawDash = useApi('/dashboard'), reg = useAr('/dashboard');
  const sch = lawDash.data?.schedule;
  return (
    <div class={app ? 'he he--app' : 'he'}>
      {DB.hub.groups.map((g) => (
        <section class="he-group" data-group={g.id} aria-labelledby={`he-group-${g.id}`}>
          <h2 class="he-group__h" id={`he-group-${g.id}`}>{g.title}</h2>
          <div class="he-panels" role="group" aria-labelledby={`he-group-${g.id}`}>
            {g.items.map((x) => <HubPanel dataset={x.dataset} level="h3" law={law} reg={reg} />)}
          </div>
        </section>
      ))}

      <section class="he-living" aria-labelledby="he-living" data-living>
        <div class="he-living__text">
          <h2 class="he-living__h" id="he-living"><span class="hd-dot" aria-hidden="true" />{V.title}</h2>
          <p>{V.text}</p>
        </div>
        <div class="he-living__dates">
          <table>
            <caption class="visually-hidden">{V.tableCaption}</caption>
            <thead><tr><th scope="col">{V.database}</th><th scope="col">{V.asOf}</th><th scope="col">{V.next}</th></tr></thead>
            <tbody>
              <tr data-db="law"><th scope="row"><a href={`${ROOT}/law-and-standards/`}>{V.lawRow}</a></th>
                <td data-as-of>{law.data?.generated_at ? day(law.data.generated_at) : law.loading ? '…' : V.unknown}</td>
                <td data-next>{sch?.enabled && sch.next_run_at ? day(sch.next_run_at) : lawDash.loading ? '…' : sch ? V.notScheduled : V.unknown}</td></tr>
              <tr data-db="register"><th scope="row"><a href={`${AR}/`}>{V.registerRow}</a></th>
                <td data-as-of>{reg.data?.data_as_of ? longDate(reg.data.data_as_of) : reg.loading ? '…' : V.unknown}</td>
                <td data-next>{reg.data?.next_update ? longDate(reg.data.next_update) : reg.loading ? '…' : reg.data ? V.notScheduled : V.unknown}</td></tr>
            </tbody>
          </table>
          <p class="he-living__cad"><span>{V.cadenceLabel}</span> {V.cadence}</p>
          <p class="he-living__cad" data-coverage-link><a href={`${ROOT}/coverage/`}>{CV.hubLink}</a> — {CV.hubLinkNote}</p>
          <p class="he-living__cad" data-profiles-link><a href={`${ROOT}/profiles/`}>{PFL.label}</a> — {brandify(PFL.note)}</p>
          <ResearchAssistantLink class="he-living__cad" />
        </div>
      </section>
    </div>
  );
}
