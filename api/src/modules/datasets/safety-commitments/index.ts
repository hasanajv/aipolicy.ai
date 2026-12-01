// Safety Commitments (AI Safety & Alignment observatory; docs/OBSERVATORIES.md §25): definition, the curated instruments,
// collection with the written delivery rule. Candidates only; a person publishes.
import type { Db } from '../../../db.js';
import { linkCommitmentSources } from './collect.js';

export { SAFETY_COMMITMENTS, INSTRUMENT_VOCAB, DELIVERY_VOCAB } from './definition.js';
export { INSTRUMENTS, canonicalDeveloper } from './instruments.js';
export { COMMITMENTS_COLLECT, COMMITMENT_SOURCE, collectCommitments, commitmentCandidates, commitmentSourcesToCollect, deliveryProposal, namedInList, linkCommitmentSources } from './collect.js';

export async function prepareCommitments(db: Db) { return { sources: await linkCommitmentSources(db) }; }
