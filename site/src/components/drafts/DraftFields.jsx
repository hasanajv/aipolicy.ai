// Public display of the backend parts built on 23 Nov 2026 (wording in content/drafts/public-fields.json, approved 24 Nov 2026):
// M1.10 verification dimensions, M2.5 brief legal status, M2.2 Incident Map brief fields. Each component renders
// NOTHING unless (a) its block in the draft file is approved (approved: true) and (b) the API returned the field (the
// API returns it only when the matching publication switch is on in Settings → Configuration). Both are on since the
// owner's approval of 24 Nov 2026 (A5.1; migration 200). Styles reuse the record pages' existing classes (no new design).
// Named imports: only these blocks of the draft file are bundled.
import { verificationDimensions, legalStatusBrief, incidentBriefFields } from '../../content/drafts/public-fields.json';
const D = { verificationDimensions, legalStatusBrief, incidentBriefFields };

const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');

function valueText(V, value) {
  const m = /^(confirmed_current_at|stated_as_of):(.+)$/.exec(value ?? '');
  if (m) return fill(V[m[1]] ?? value, { date: m[2] });
  return V[value] ?? null;
}

/** M1.10: one line per dimension; never an overall score. */
export function VerificationDimensions({ dims, hideNotAttempted = false }) {
  const C = D.verificationDimensions;
  if (!C.approved || !Array.isArray(dims) || !dims.length) return null;
  // hideNotAttempted (usability review 1 Dec 2026, fix 20): on a record that already carries an evidence grade, a line that
  // only says "Not tried yet" adds nothing and reads as a gap in the check; it is left out.
  const rows = dims.filter((d) => !(hideNotAttempted && d.value === 'not_attempted')).map((d) => [C.dimensions[d.dimension], valueText(C.values, d.value)]).filter(([l, v]) => l && v);
  if (!rows.length) return null;
  return <>
    <h3 class="rp-sub">{C.heading}</h3>
    <p class="rp-text rp-text--s">{C.intro}</p>
    <dl class="rp-conflist">{rows.map(([l, v]) => <div><dt>{l}</dt><dd><b>{v}</b></dd></div>)}</dl>
  </>;
}

/** M2.5: the brief's legal status next to the recorded one (nothing while an editor has not mapped an ambiguous one). */
export function LegalStatusBrief({ brief }) {
  const C = D.legalStatusBrief;
  if (!C.approved || !brief) return null;
  if (brief.awaiting_review || !brief.code) return <p class="rp-text rp-text--s">{C.awaitingReview}</p>;
  return <p class="rp-text rp-text--s"><b>{C.label}:</b> {C.values[brief.code] ?? brief.code}{C.basis[brief.basis] ? ` · ${C.basis[brief.basis]}` : ''}</p>;
}

/** M2.2: the Incident Map brief fields, as a definition list. */
export function IncidentBrief({ brief }) {
  const C = D.incidentBriefFields;
  if (!C.approved || !brief) return null;
  const F = C.fields;
  const rows = [
    [F.region, brief.region], [F.city, brief.city], [F.investigation_date, brief.investigation_date], [F.proceeding, brief.proceeding],
    [F.subject_position_date, brief.subject_position_date],
    [F.authority, brief.authority ? `${brief.authority.name ?? ''}${brief.authority.role ? ` (${F.authority_role[brief.authority.role] ?? brief.authority.role})` : ''}` : null],
  ].filter(([, v]) => v);
  if (!rows.length) return null;
  return <dl class="rp-conflist">{rows.map(([l, v]) => <div><dt>{l}</dt><dd>{v}</dd></div>)}</dl>;
}
