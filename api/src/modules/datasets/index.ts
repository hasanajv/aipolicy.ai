// Every observatory built on the shared scaffold (M3.0; docs/OBSERVATORY-SCAFFOLD.md). Importing this file defines
// them, which wires each into the shared layers (record versions, review list). The API, the admin routes, the worker
// and the sync jobs import it once. New observatories: one folder under modules/datasets/ and one line here.
import { SCAFFOLD_DATASETS } from '../targets/registry.js';
import { ENFORCEMENT } from './enforcement/definition.js';
import './enforcement/collect.js';
import { IMPACT_ASSESSMENTS } from './impact-assessments/definition.js';
import './impact-assessments/collect.js';
import { EVALUATIONS } from './evaluations/definition.js';
import './evaluations/collect.js';
import { STANDARDS_IMPLEMENTATION } from './standards-implementation/definition.js';
import './standards-implementation/collect.js';
import { ACCOUNTABILITY } from './accountability/definition.js';
// Monday prompt Phase 2 A (7 Dec 2026): Where to turn, database 9 (docs/WHERE-TO-TURN.md)
import { WHERE_TO_TURN } from './where-to-turn/definition.js';
// Monday prompt Phase 2 B (7 Dec 2026): Commitments Tracker, inside the Frontier AI & Commitments Observatory (docs/COMMITMENTS-TRACKER.md)
import { COMMITMENTS_TRACKER } from './commitments-tracker/definition.js';
// Monday prompt Phase 2 C (7 Dec 2026): Public AI Procurement Database, database 10 (docs/PROCUREMENT.md)
import { PUBLIC_PROCUREMENT } from './public-procurement/definition.js';
// aipolicy 2.0 Phase 3: the two record types of the intelligence observatories (docs/OBSERVATORIES.md)
import { AI_MODELS } from './ai-models/definition.js';
import './ai-models/collect.js';
import { RESEARCH_PUBLICATIONS } from './research-publications/definition.js';
import './research-publications/collect.js';
// Observatories are products (owner, 1 Dec 2026): the developments every observatory follows (docs/OBSERVATORIES.md §0)
import { OBSERVATORY_DEVELOPMENTS } from './observatory-developments/definition.js';
import './observatory-developments/collect.js';
// Step 2 (1 Dec 2026): the AI Safety and AI Geopolitics observatories' own items (docs/OBSERVATORIES.md §25–§26)
import { SAFETY_COMMITMENTS } from './safety-commitments/definition.js';
import './safety-commitments/collect.js';
import { SAFETY_FRAMEWORKS } from './safety-frameworks/definition.js';
import './safety-frameworks/collect.js';
import { STRATEGIC_MEASURES } from './strategic-measures/definition.js';
import './strategic-measures/collect.js';
import './strategic-measures/governance-feed.js';   // feeds Law & Standards (migration 355)
// Step 2 (1 Dec 2026): the AI Risk Intelligence and AI Socioeconomic Impact observatories' own items (docs/OBSERVATORIES.md §29–§30)
import { AI_RISK_REGISTER, AI_SECURITY_INCIDENTS, AI_RISK_ASSESSMENTS } from './ai-risk/definition.js';
import './ai-risk/collect.js';
import { SOCIOECONOMIC_EVIDENCE, SOCIOECONOMIC_INDICATORS, PUBLIC_OPINION_AI } from './socioeconomic/definition.js';
import './socioeconomic/collect.js';
// The evidence tracker holds key studies through Research Publications' own path (no repetition; boundary rule R1)
import { setPublicationPort } from './socioeconomic/publications-port.js';
import { fromOpenAlex } from './research-publications/connectors.js';
import { candidatesFromItems as holdPublications } from './research-publications/collect.js';
setPublicationPort({ fromOpenAlex, hold: (db, sourceId, items, stats) => holdPublications(db as any, sourceId, items as any, stats as any) });

const DEFINED = [ENFORCEMENT, IMPACT_ASSESSMENTS, EVALUATIONS, STANDARDS_IMPLEMENTATION, ACCOUNTABILITY, WHERE_TO_TURN, COMMITMENTS_TRACKER, PUBLIC_PROCUREMENT, AI_MODELS, RESEARCH_PUBLICATIONS, OBSERVATORY_DEVELOPMENTS,
  SAFETY_COMMITMENTS, SAFETY_FRAMEWORKS, STRATEGIC_MEASURES,
  AI_RISK_REGISTER, AI_SECURITY_INCIDENTS, AI_RISK_ASSESSMENTS, SOCIOECONOMIC_EVIDENCE, SOCIOECONOMIC_INDICATORS, PUBLIC_OPINION_AI];
/** Every scaffold dataset, in Target Registry order (modules/targets/registry.ts): a definition the registry does not list,
 *  or a registry entry without a definition, stops the process at start-up. */
export const OBSERVATORY_DEFS = SCAFFOLD_DATASETS.map((id) => {
  const d = DEFINED.find((x) => x.dataset === id);
  if (!d) throw new Error(`Target Registry lists ${id} on the observatory scaffold, but no definition exists (modules/datasets/index.ts).`);
  return d;
});
for (const d of DEFINED) if (!SCAFFOLD_DATASETS.includes(d.dataset)) throw new Error(`Observatory definition ${d.dataset} is not in the Target Registry (modules/targets/registry.ts).`);
