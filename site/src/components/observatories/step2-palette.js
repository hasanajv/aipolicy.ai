// Series colours of the AI Safety and AI Geopolitics charts (step 2; docs/OBSERVATORIES.md §27). By the entity, never by rank.
// Checked with the dataviz validator against the white chart surface (1 Dec 2026):
//   status (delivery):  #00707B done · #5FA8AE done after the stated date · #B47A12 partial · #B23B2E no public evidence found ·
//                       #3B66B0 not yet due · #8C8577 not yet assessed — adjacent CVD ΔE ≥ 10.5, normal-vision ΔE ≥ 15.1;
//                       #5FA8AE is below 3:1 contrast, so every cell also carries its label in text and the table view;
//   categorical:        #00707B, #B23B2E, #B47A12, #3B66B0 in this fixed order; #8C8577 for "other / not stated" only.
// The brand teal sits below the validator's chroma floor (an aesthetic warning kept for the brand, as in §22); legends,
// labels and tables carry identity, never colour alone.
export const STEP2_COLOR = {
  // evidence of delivery
  done: '#00707B', done_after_due: '#5FA8AE', partial: '#B47A12', no_public_evidence: '#B23B2E', not_yet_due: '#3B66B0', not_assessed: '#8C8577',
  // framework versions
  first: '#00707B', revision: '#B47A12', current: '#00707B', earlier: '#8C8577',
  // threshold standing
  applies: '#00707B', guidance: '#B47A12', withdrawn: '#B23B2E',
  // export controls and chip policy
  export_rule: '#00707B', entity_listing: '#B23B2E', licence_policy: '#3B66B0', equipment_control: '#B47A12', subsidy_industrial: '#8C8577',
  // investments
  public_investment: '#00707B', public_private_mobilisation: '#B47A12',
  // instruments
  seoul_frontier_2024: '#00707B', us_voluntary_2023: '#B23B2E', eu_gpai_code_2025: '#3B66B0',
  // jurisdictions (bars split by jurisdiction)
  US: '#00707B', EU: '#3B66B0', NL: '#B47A12', CN: '#B23B2E',
};
/** Text on a filled mark: white on the dark fills, ink on the light ones. */
export const INK_ON = { done_after_due: '#161A22', partial: '#161A22', not_assessed: '#161A22', guidance: '#161A22', revision: '#161A22', equipment_control: '#161A22', public_private_mobilisation: '#161A22', subsidy_industrial: '#161A22', earlier: '#161A22', NL: '#161A22' };
export const inkOn = (k) => INK_ON[k] ?? '#FFFFFF';
export const step2Color = (k) => STEP2_COLOR[k] ?? '#8C8577';
