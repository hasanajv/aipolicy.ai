// The Databases arm (/databases/, also the app's Databases tab; WP3.4, owner decision of 30 Nov 2026): the ten
// databases in their two groups, with the existing panels and their live figures, unchanged.
//   AI Bias (content/arms/databases.json `bias`, the order of 25 Nov 2026): AI Incident Map, AI System Evaluation &
//     Audit, AI Accountability & Remedy, Bias Registry (with its "Report AI bias" button).
//   Intelligence Hub: the approved 2-2-2 groups (HubGroups).
// Each group links to its own page (/registry/, /intelligence-hub/), which stays as it is. Group wording:
// content/arms/five-arms.json `databases.groups` (DRAFT).
import IncidentPanel from '../incident/IncidentPanel.jsx';
import { BiasRegistryPanel, useRegistryStats } from '../BiasDatabases.jsx';
import { ObservatoryPanel, HubGroups } from '../hub/HubEntrance.jsx';
import F from '../../content/arms/five-arms.json';

const G = F.databases.groups;

function GroupHead({ id, g }) {
  return (
    <div class="arm-section__head">
      <h2 class="arm-h2" id={`db-${id}`}>{g.title}</h2>
      <a class="arm-more" href={g.href}>{g.open} <span aria-hidden="true">→</span></a>
    </div>
  );
}

export default function DatabasesArm({ app = false }) {
  const st = useRegistryStats();
  return (
    <div class={app ? 'dba dba--app' : 'dba'}>
      <section class="arm-section imp-wrap bdb" aria-labelledby="db-bias" data-group="bias">
        <GroupHead id="bias" g={G.bias} />
        {!app && <p class="arm-note">{G.bias.note}</p>}
        <div class="bdb-list">
          <div id="incident-map"><IncidentPanel bare /></div>
          <div class="he-panels" role="group" aria-labelledby="db-bias">
            <ObservatoryPanel id="evaluations" level="h3" />
            <ObservatoryPanel id="accountability" level="h3" />
          </div>
          <BiasRegistryPanel st={st} href="/registry/#what-reports-show" />
        </div>
      </section>
      <section class="arm-section he" aria-labelledby="db-hub" data-group="hub">
        <GroupHead id="hub" g={G.hub} />
        {!app && <p class="arm-note">{G.hub.note}</p>}
        <HubGroups headLevel="h3" panelLevel="h4" idPrefix="db-hub" />
      </section>
    </div>
  );
}
