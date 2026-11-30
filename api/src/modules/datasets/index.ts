// Every observatory built on the shared scaffold (M3.0; docs/OBSERVATORY-SCAFFOLD.md). Importing this file defines
// them, which wires each into the shared layers (record versions, review list). The API, the admin routes, the worker
// and the sync jobs import it once. New observatories: one folder under modules/datasets/ and one line here.
import { ENFORCEMENT } from './enforcement/definition.js';
import './enforcement/collect.js';
import { IMPACT_ASSESSMENTS } from './impact-assessments/definition.js';
import './impact-assessments/collect.js';
import { EVALUATIONS } from './evaluations/definition.js';
import './evaluations/collect.js';
import { STANDARDS_IMPLEMENTATION } from './standards-implementation/definition.js';
import './standards-implementation/collect.js';
import { ACCOUNTABILITY } from './accountability/definition.js';
// aipolicy 2.0 Phase 3: the two record types of the intelligence observatories (docs/OBSERVATORIES.md)
import { AI_MODELS } from './ai-models/definition.js';
import './ai-models/collect.js';
import { RESEARCH_PUBLICATIONS } from './research-publications/definition.js';
import './research-publications/collect.js';

export const OBSERVATORY_DEFS = [ENFORCEMENT, IMPACT_ASSESSMENTS, EVALUATIONS, STANDARDS_IMPLEMENTATION, ACCOUNTABILITY, AI_MODELS, RESEARCH_PUBLICATIONS];
