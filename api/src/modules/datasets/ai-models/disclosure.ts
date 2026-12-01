// Model Disclosure (Frontier AI & Models observatory, step 2; migration 335; docs/OBSERVATORIES.md §31). What a developer
// PUBLISHED about a model release, as facts with sources — never a score, a ranking or an aggregate beyond a count per
// item. The facts are columns of the model record itself (no parallel list).
//
// HOW IT STAYS CURRENT: every model candidate a collector creates carries DISCLOSURE_CHECKLIST in its review note; the
// reviewer fills the disclosure fields from the developer's own materials while approving the model (admin → AI Models →
// the record), sets "Disclosure checked on" and lists the materials read. A model approved without the check simply does
// not appear in the Disclosure tracker. Expected load: 5–15 frontier releases a month, about 10 minutes each.
import type { VocabMap } from '../../observatory/types.js';

/** The disclosure items, in the order the tracker shows them. */
export const DISCLOSURE_ITEMS: VocabMap = {
  model_card: { label: 'Model or system card', definition: 'The developer published a model card, system card or safety report for the model (link).' },
  training_compute: { label: 'Training compute', definition: 'The developer states the compute used to train the model (as stated, e.g. in FLOP or GPU-hours).' },
  safety_evaluations: { label: 'Safety evaluation results', definition: 'The developer publishes results of safety or dangerous-capability evaluations (biology, cybersecurity, autonomy …), as stated.' },
  external_testing: { label: 'External or government testing', definition: 'The developer states that external evaluators or a government body tested the model before deployment.' },
  safety_framework: { label: 'Safety framework referenced', definition: 'The developer refers to its own safety framework (e.g. a responsible scaling policy or preparedness framework) for this model.' },
  legal_regimes: { label: 'Legal regimes named', definition: 'The developer names the legal regimes it says apply (e.g. the EU AI Act, its Code of Practice), as stated.' },
};
/** The domains of the evaluation results, as the developer names them. */
export const EVAL_DOMAINS: VocabMap = {
  bio: { label: 'Biology and chemistry' }, cyber: { label: 'Cybersecurity' }, autonomy: { label: 'Autonomy and self-improvement' }, other: { label: 'Other' },
};
/** The value of one item for one model. */
export const DISCLOSURE_STATE: VocabMap = {
  stated: { label: 'Published', definition: 'Found in the developer\'s published materials, with the source\'s words.' },
  partial: { label: 'Partly stated', definition: 'The developer states the hardware used (e.g. a number of GPUs) but not the training compute (FLOP or GPU-hours).' },
  not_found: { label: 'Not found', definition: 'Not found in the developer\'s published materials we checked, as of the date of the check (the materials are listed).' },
};

/** The reviewer's checklist, appended to every model candidate's review note (how the tracker stays current). */
export const DISCLOSURE_CHECKLIST = 'Disclosure (Model Disclosure tracker): from the developer\'s own materials, record with the source and its exact words — model or system card (link); training compute as stated; safety or dangerous-capability evaluation results (biology, cybersecurity, autonomy) as stated; external or government pre-deployment testing as stated; the safety framework referred to; the licence; the legal regimes the developer says apply. Leave an item empty when you did not find it, list the materials you read and set "Disclosure checked on".';

/** SQL of one item's state over aim_models t (stated / not found after a check / nothing before a check). */
export const disclosureState = (statedSql: string) => `CASE WHEN ${statedSql} THEN 'stated' WHEN t.disclosure_checked_on IS NOT NULL THEN 'not_found' END`;
/** The training-compute state: a hardware-only statement is "partly stated" (never counted as compute disclosed). */
export const COMPUTE_STATE = `CASE WHEN t.compute_stated IS NOT NULL AND t.compute_detail = 'hardware_only' THEN 'partial' WHEN t.compute_stated IS NOT NULL THEN 'stated' WHEN t.disclosure_checked_on IS NOT NULL THEN 'not_found' END`;
/** SQL of the items a model's developer published (an enum_list of DISCLOSURE_ITEMS codes). */
export const DISCLOSED_SQL = `array_remove(ARRAY[CASE WHEN t.model_card_url IS NOT NULL THEN 'model_card' END, CASE WHEN t.compute_stated IS NOT NULL AND coalesce(t.compute_detail, 'training_compute') = 'training_compute' THEN 'training_compute' END,
  CASE WHEN t.evals_stated IS NOT NULL THEN 'safety_evaluations' END, CASE WHEN t.external_testing_stated IS NOT NULL THEN 'external_testing' END,
  CASE WHEN t.framework_stated IS NOT NULL THEN 'safety_framework' END, CASE WHEN t.legal_regimes_stated IS NOT NULL THEN 'legal_regimes' END]::text[], NULL)`;
