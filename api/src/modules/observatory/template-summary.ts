// Template summaries (owner decision of 24 Nov 2026, "Publish the initial collections after checking"; reports/
// PUBLICATION-2026-11-24.md). The initial collections had no summaries. A summary is written from a FIXED sentence
// template that only reads the record's own fields (after the independent source check): the labels of its coded values,
// the names and dates it holds and the number of its sources. No AI, no new facts, no wording of our own about what the
// source says beyond those fields — the same approach as the Bias Registry template summaries (docs/DATASETS.md). Each
// summary written this way is marked in the record's provenance (method_note, the trail line, the version reason) with
// TEMPLATE_MARK, so it is never mistaken for an editor's text; an editor who rewrites it replaces it.
//
// Also: the required fields that may stay empty when a record is published by the owner's decision (or approved later by
// a person from the held list): fields the initial collections never filled and the source check did not cover. They are
// not invented; the completeness rule (modules/publishing/field-visibility.ts) hides them publicly while fewer than half
// of the published records have them.
import type { FullRecord, ObservatoryDef } from './types.js';
import { countryName } from './public.js';

export const TEMPLATE_MARK = 'Summary generated from a fixed sentence template using only this record\'s own checked fields (no AI, no new facts), 24 Nov 2026';

/** Required fields that may stay empty under the owner's decision of 24 Nov 2026, per observatory (documented in docs/DATASETS.md). */
export const DECISION_RELAXED_REQUIRED: Record<string, string[]> = {
  enforcement: ['alleged_violation', 'action_type', 'decided_on', 'appeal_status', 'final_status', 'finding'],
  'impact-assessments': ['legal_framework', 'sector', 'risks_status', 'affected_groups_status', 'consultation_status', 'mitigation_status', 'oversight_status', 'monitoring_status'],
  evaluations: ['evaluation_type', 'category', 'evaluator_kind', 'sector', 'version_status', 'configuration_status', 'tested_status', 'methodology_status', 'benchmark_status', 'sample_status',
    'population_status', 'task_status', 'groups_status', 'results_status', 'findings_status', 'limitations_status', 'uncertainty_status', 'replication_status'],
  'standards-implementation': ['version_status'],
  accountability: ['eligibility_status', 'procedure_status', 'time_limits_status', 'costs_status', 'human_review_status', 'appeal_status', 'remedies_status', 'languages_status', 'accessibility_status'],
};
/** Checklist items that only say a coded value is still empty ("no claim recorded yet", "legal basis not checked"): under
 *  the same decision they stay open and are shown as such publicly, never filled in by us. Every other item blocks. */
export const DECISION_RELAXED_ITEMS: Record<string, string[]> = {
  'standards-implementation': ['claim_recorded'],
  accountability: ['legal_basis_checked'],
};

const label = (d: ObservatoryDef, field: string, v: unknown) => (v == null || v === '' ? null : d.fields.find((f) => f.name === field)?.vocab?.[String(v)]?.label ?? null);
// A name that carries its own quotation marks keeps them as SINGLE marks inside ours (never “"Party affinity" …”).
const q = (s: unknown) => `“${String(s).trim().replace(/["“”„«»]([^"“”„«»]*)["“”„«»]/g, '‘$1’')}”`;
const n = (r: FullRecord) => `${r.sources.length} cited source${r.sources.length === 1 ? '' : 's'}`;
const where = (r: FullRecord) => (r.country ? ` (${countryName(r.country)})` : '');
const lc = (s: string | null) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const join = (parts: (string | null | false | undefined)[]) => parts.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();

/** The template summary of a record, or null when its dataset has no template or a field the template needs is empty. */
export function templateSummary(d: ObservatoryDef, r: FullRecord): string | null {
  switch (d.dataset) {
    case 'enforcement': {
      if (!r.respondent_name || !r.procedural_status) return null;
      const kind = label(d, 'action_type', r.action_type) ?? 'Proceedings';
      const status = label(d, 'procedural_status', r.procedural_status);
      const pending = ['investigation', 'complaint', 'preliminary_finding'].includes(r.procedural_status);
      const finding = r.finding && r.finding !== 'none' ? label(d, 'finding', r.finding) : null;
      return join([`${kind}${r.authority_name ? ` ${r.action_type === 'litigation' ? 'before' : 'by'} ${r.authority_name}` : ''} concerning ${r.respondent_name}${where(r)}${r.ai_system_name ? `, about ${q(r.ai_system_name)}` : ''}.`,
        `Procedural status as recorded: ${lc(status)}${r.status_as_of ? `, as of ${r.status_as_of}` : ''}.`,
        finding ? `Finding as recorded: ${lc(finding)}.` : null,
        pending ? 'Nothing has been decided: the claims are allegations, not findings.' : null,
        `This entry rests on ${n(r)}.`]);
    }
    case 'impact-assessments': {
      if (!r.authority_name) return null;
      const kind = label(d, 'assessment_type', r.assessment_type);
      return join([`${r.authority_name}${where(r)}: ${kind && r.assessment_type !== 'not_stated' ? lc(kind) : 'an impact assessment'}${r.ai_system_name ? ` concerning the system ${q(r.ai_system_name)}` : ''}, as listed in the cited sources.`,
        `Completion as the sources state it: ${lc(label(d, 'completion_status', r.completion_status) ?? 'not stated')}.`,
        `Public availability of the document: ${lc(label(d, 'document_availability', r.document_availability) ?? 'not stated')}.`,
        r.risk_level_stated ? `Level stated in the document: ${q(r.risk_level_stated)}.` : null,
        r.status_as_of ? `Status as of ${r.status_as_of}; this entry rests on ${n(r)}.` : `This entry rests on ${n(r)}.`]);
    }
    case 'evaluations': {
      if (!r.system_name) return null;
      const kind = label(d, 'evaluation_type', r.evaluation_type);
      return join([`${q(r.system_name)}: ${kind && r.evaluation_type !== 'not_stated' ? lc(kind) : 'an evaluation'}${r.evaluator_name ? `, carried out by ${r.evaluator_name}` : ''}, as the cited report states${where(r)}.`,
        `Independence as recorded: ${lc(label(d, 'independence', r.independence) ?? 'not stated')}.`,
        `Public availability of the report: ${lc(label(d, 'report_availability', r.report_availability) ?? 'not stated')}.`,
        r.status_as_of ? `Status as of ${r.status_as_of}; this entry rests on ${n(r)}.` : `This entry rests on ${n(r)}.`]);
    }
    case 'standards-implementation': {
      if (!r.standard_reference) return null;
      const who = r.adopting_body_name ?? r.organisation_name ?? null;
      return join([`${who ? `${who}${where(r)}: the` : 'The'} cited source names the standard ${q(r.standard_reference)}${r.version_status === 'stated' && r.standard_version ? ` (version ${r.standard_version})` : ''}.`,
        `What the source states, as recorded: ${lc(label(d, 'adoption_status', r.adoption_status) ?? 'not stated')}.`,
        `Kind of evidence: ${lc(label(d, 'evidence_type', r.evidence_type) ?? 'not stated')}.`,
        r.status_as_of ? `Status as of ${r.status_as_of}; this entry rests on ${n(r)}.` : `This entry rests on ${n(r)}.`]);
    }
    case 'accountability': {
      const kind = label(d, 'mechanism_type', r.mechanism_type);
      if (!kind) return null;
      return join([`${kind}${r.institution_name ? ` — ${r.institution_name}` : ''}${where(r)}.`,
        r.legal_basis_instrument ? `Legal basis named: ${r.legal_basis_instrument}${r.legal_basis_provision ? `, ${r.legal_basis_provision}` : ''}.` : null,
        `Legal basis as recorded: ${lc(label(d, 'legal_basis_status', r.legal_basis_status) ?? 'not checked')}; practical availability as recorded: ${lc(label(d, 'practical_status', r.practical_status) ?? 'not assessed')}.`,
        r.status_as_of ? `Last verified ${r.status_as_of}; this entry rests on ${n(r)}.` : `This entry rests on ${n(r)}.`]);
    }
    default: return null;
  }
}
