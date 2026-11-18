// The Research Lab lifecycle (brief §11, milestone M7.1), derived from the existing study states plus the gate records.
//
//   DRAFT → PROTOCOL REVIEW → ETHICS APPROVAL → TRANSLATION REVIEW → PILOT → SECOND REVIEW → FULL LAUNCH → FIELDWORK
//   → ANALYSIS → PUBLICATION → ARCHIVE
//
// `status` and `phase` keep their meaning (migration 051 explains the mapping); this module only reads them. The gates
// are switched on by the `lab.gates` setting (all OFF by default, owner decision 18 Nov 2026): when the ethics gate is on,
// a soft or full launch needs an approved (or exempt) ethics record for the CURRENT protocol fingerprint; when off, the
// launch screens warn that no ethics approval is recorded. Translation review and the second review after the pilot are
// informational unless their own switch is on.
import type { languageStatus } from './i18n.js';
type LanguageStatus = ReturnType<typeof languageStatus>[number];

export const LAB_STAGES = [
  ['draft', 'Draft'], ['protocol_review', 'Protocol review'], ['ethics_approval', 'Ethics approval'], ['translation_review', 'Translation review'],
  ['pilot', 'Pilot'], ['second_review', 'Second review'], ['full_launch', 'Full launch'], ['fieldwork', 'Fieldwork'],
  ['analysis', 'Analysis'], ['publication', 'Publication'], ['archive', 'Archive'],
] as const;
export type LabStage = (typeof LAB_STAGES)[number][0];

/** Who records the ethics decision: 'super_admin' = the owner signs each study himself (owner decision 18 Nov 2026,
 *  night, item 4; migration 115); 'anyone' = anyone in the Research area, naming the approving body (the M7.1 default). */
export type EthicsApprover = 'super_admin' | 'anyone';
export interface GateSettings { ethicsRequired: boolean; translationReviewRequired: boolean; secondReviewRequired: boolean; ethicsApprover: EthicsApprover }
export const DEFAULT_GATES: GateSettings = { ethicsRequired: false, translationReviewRequired: false, secondReviewRequired: false, ethicsApprover: 'anyone' };
export const parseGates = (v: unknown): GateSettings => {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  return { ethicsRequired: o.ethicsRequired === true, translationReviewRequired: o.translationReviewRequired === true, secondReviewRequired: o.secondReviewRequired === true,
    ethicsApprover: o.ethicsApprover === 'super_admin' ? 'super_admin' : 'anyone' };
};

export const ETHICS_DECISIONS = ['approved', 'approved_with_conditions', 'not_approved', 'exempt'] as const;
export type EthicsDecision = (typeof ETHICS_DECISIONS)[number];
/** Decisions that allow fieldwork. */
export const ETHICS_CLEARS: readonly EthicsDecision[] = ['approved', 'approved_with_conditions', 'exempt'];
export interface EthicsRecord { id: number | string; protocol_fingerprint: string; protocol_version: number; decision: EthicsDecision; recorded_at: string | Date; signed_by_owner?: boolean }
export interface GateRecord { gate: string; decision: string; protocol_fingerprint: string | null; recorded_at: string | Date }

/** The decision that counts for a protocol fingerprint: the latest one recorded for it (null when none). With
 *  `ownerOnly` (approver = the owner as Super Administrator) only the records he signed count. */
export function currentEthics<T extends EthicsRecord>(records: T[], fingerprint: string, ownerOnly = false): T | null {
  const mine = records.filter((r) => r.protocol_fingerprint === fingerprint && (!ownerOnly || r.signed_by_owner === true));
  mine.sort((a, b) => new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime() || Number(b.id) - Number(a.id));
  return mine[0] ?? null;
}
export const ethicsClears = (r: EthicsRecord | null) => !!r && ETHICS_CLEARS.includes(r.decision);

/** Offered translations that nobody has marked as reviewed (the source language never counts). */
export const unreviewedLanguages = (langs: LanguageStatus[]) => langs.filter((l) => !l.source && l.offered && !l.reviewed);

/** The second review after the pilot: the latest "approved" record made after the soft launch, for the current protocol. */
export function secondReviewDone(gates: GateRecord[], fingerprint: string, softLaunchedAt: string | Date | null): boolean {
  const since = softLaunchedAt ? new Date(softLaunchedAt).getTime() : 0;
  const list = gates.filter((g) => g.gate === 'second_review' && new Date(g.recorded_at).getTime() >= since)
    .sort((a, b) => new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime());
  return !!list[0] && list[0].decision === 'approved' && list[0].protocol_fingerprint === fingerprint;
}

export interface LifecycleFacts {
  status: string; phase: string | null; results_public: boolean; archived_at: string | Date | null; full_launched_at: string | Date | null; soft_launched_at: string | Date | null;
  ethicsOk: boolean; translationsOk: boolean; secondReview: boolean;
}
export type StepState = 'done' | 'now' | 'todo' | 'skipped' | 'missing';
/** Where a study stands, and the state of every step (missing = passed without a record, e.g. no ethics record). */
export function labLifecycle(f: LifecycleFacts): { stage: LabStage; steps: { id: LabStage; label: string; state: StepState }[] } {
  const fielded = ['live', 'paused'].includes(f.status);
  const stage: LabStage = f.archived_at ? 'archive'
    : f.status === 'closed' ? (f.results_public ? 'publication' : 'analysis')
    : fielded && f.phase !== 'soft' ? 'fieldwork'
    : fielded ? (f.secondReview ? 'full_launch' : 'pilot')
    : f.status === 'approved' ? (!f.ethicsOk ? 'ethics_approval' : !f.translationsOk ? 'translation_review' : 'pilot')
    : f.status === 'review' ? 'protocol_review' : 'draft';
  const at = LAB_STAGES.findIndex(([k]) => k === stage);
  const piloted = !!f.soft_launched_at;
  const steps = LAB_STAGES.map(([id, label], i) => {
    let state: StepState = i < at ? 'done' : i === at ? 'now' : 'todo';
    if (i < at && id === 'ethics_approval' && !f.ethicsOk) state = 'missing';
    if (i < at && id === 'translation_review' && !f.translationsOk) state = 'missing';
    if (i < at && (id === 'pilot' || id === 'second_review') && !piloted) state = 'skipped';
    if (i < at && id === 'second_review' && piloted && !f.secondReview && f.full_launched_at) state = 'missing';
    if (i < at && id === 'publication' && !f.results_public) state = 'skipped';
    return { id, label, state };
  });
  return { stage, steps };
}
