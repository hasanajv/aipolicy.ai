// Writes docs/RESEARCH-DATA.md (data dictionary) from the instrument. Run: npm run codebook
import fs from 'node:fs';
const inst = JSON.parse(fs.readFileSync(new URL('../instrument/report-instrument.json', import.meta.url), 'utf8'));
const esc = (s) => String(s ?? '').replace(/\|/g, '\\|');
let md = `# aipolicy Registry — research data dictionary\n\nInstrument \`${inst.instrument}\`, version \`${inst.version}\`. Generated from the codebook; do not edit by hand.\n\n`;
md += `## How the data is collected\n\n- Anonymous self-report via a 9-step web/app form; all items except those marked **required** are optional.\n- Answers are stored as **codes**, not labels. Labels may be reworded between versions; codes are stable. A code is never reused for a different meaning.\n- Options of items marked *randomised* are shown in random order (anchors such as "Unsure" stay last); the order shown is recorded in \`<item>_presentation_order\` so order effects can be modelled.\n- Respondents are self-selected. The dataset describes **reported experiences**, not prevalence. Do not compute population rates from it.\n\n## Missing-data codes\n\n| Code | Meaning |\n|---|---|\n`;
for (const [k, v] of Object.entries(inst.missingCodes)) md += `| \`${k || '(empty)'}\` | ${esc(v)} |\n`;
md += `\nMulti-select items: \`<item>_answered\` = 0 means the respondent selected nothing; the indicator columns are then empty (not 0).\n\n## Export protections\n\n- One row per report; rows are shuffled. \`research_id\` is random and cannot be linked to a reporter's reference ID.\n- Submission date is reduced to the month. No free text (story, notes, organisation, system, link) is ever exported; the form collects no contact details.\n- k-anonymity (default k = 5) on country × age × gender: small cells are generalised to region (\`k_generalised\` = 1), then age and gender are suppressed (2), then country is suppressed (3).\n- \`scope=internal\`: reports with research consent. \`scope=external\`: only reports whose author also consented to sharing with vetted researchers (\`consent_share\`). Every export is logged with its purpose.\n- \`possible_duplicate\` = 1 when another report has an identical normalised story (keyed fingerprint).\n\n## Items\n\n`;
for (const it of inst.items) {
  md += `### \`${it.id}\` — ${esc(it.label)}\n\nStep ${it.step} (${esc(inst.steps[it.step - 1])}) · ${it.type}${it.required ? ' · **required**' : ''}${it.randomize ? ' · randomised' : ''}${it.specialCategory ? ' · GDPR Art. 9 special-category data' : ''}${it.sensitive ? ' · free text, never exported' : ''}\n\n`;
  if (it.options) {
    const extra = it.options.some((o) => o.value !== undefined) ? 'value' : it.options.some((o) => o.annexIII !== undefined) ? 'annexIII' : it.options.some((o) => o.region !== undefined) ? 'region' : null;
    md += `| Code | Label |${extra ? ` ${extra} |` : ''}\n|---|---|${extra ? '---|' : ''}\n`;
    for (const o of it.options) md += `| \`${o.code}\` | ${esc(o.label)} |${extra ? ` ${esc(o[extra] ?? '')} |` : ''}\n`;
    md += '\n';
  }
}
md += `## Consents\n\n| Column | Wording |\n|---|---|\n`;
for (const c of inst.consents) md += `| \`consent_${c.id}\` | ${esc(c.label)} |\n`;
md += `\nThe SHA-256 (first 16 hex) of the exact consent wording is stored with each report as \`consent_text_hash\`.\n\n## Analyst notes\n\n- \`sector_annex_iii\` is the EU AI Act Annex III point the sector most often falls under. It is an aid for grouping, not a legal classification of the system involved.\n- \`severity\` is an ordinal 1–5 self-rating; treat as ordinal, not interval.\n- \`confidence_value\`, \`timing_value\` and \`people_affected_value\` are ordinal; \`dk\` maps to empty.\n- v1 reports (\`instrument_version\` = 1) are mapped onto the current codes; items added later are empty for them. v2 was a draft that was never live; v3 (3.0.0) is the first version of the coded form in use.\n`;
fs.mkdirSync(new URL('../docs/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('../docs/RESEARCH-DATA.md', import.meta.url), md);
console.log('✓ docs/RESEARCH-DATA.md');
