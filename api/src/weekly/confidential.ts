// aipolicy Monthly (formerly the Weekly) — the information eligibility layer. It runs in code, before anything is sent to a model, and again
// on the finished edition. It does not rely on the model to recognise confidential material.
//
//   classification   every record gets one of public, public_with_approval, internal, confidential, restricted,
//                    unknown — from rules over the module's own publication state (collect.ts), never guessed
//   eligibility      only public, and public_with_approval once an authorised person approved it, may go further;
//                    unknown is treated as not eligible
//   minimisation     only title, short summary, country, dates, type, status and public links are ever passed on
//   scan             personal or internal details in the text (e-mail addresses, phone numbers, account and ID
//                    numbers, internal links, confidentiality markers) block the record and are listed for review
export const CLASSES = ['public', 'public_with_approval', 'internal', 'confidential', 'restricted', 'unknown'] as const;
export type Classification = (typeof CLASSES)[number];

const PATTERNS: [string, RegExp][] = [
  ['email address', /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i],
  ['phone number', /(?<![\w.])(\+\d{1,3}[\s.-]?)?(\(?\d{2,4}\)?[\s.-]?){2,4}\d{3,4}(?![\w.])/],
  ['IBAN or account number', /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}\b/],
  ['identity number', /\b(\d{3}-\d{2}-\d{4}|\d{2}\.\d{2}\.\d{2}-\d{3}\.\d{2}|[A-Z]{1,2}\d{6,9}[A-Z]?)\b/],
  ['IP address', /\b(?:\d{1,3}\.){3}\d{1,3}\b/],
  ['internal link', /(localhost|127\.0\.0\.1|\/admin\/|#\/|preview_key=|token=|\.internal\b|staging\.)/i],
  ['confidentiality marker', /\b(confidential|internal only|do not (share|distribute|publish)|not for (publication|distribution)|embargoed?|restricted|draft – not for|privileged)\b/i],
  ['internal note', /\b(note to self|internal note|reviewer comment|peer[- ]review report|TODO|FIXME)\b/i],
];

/** What in this text looks personal or internal. Years and plain counts are not flagged as phone numbers. */
export function scan(text: string | null | undefined): string[] {
  if (!text) return [];
  const found = new Set<string>();
  for (const [label, re] of PATTERNS) {
    const m = text.match(re);
    if (!m) continue;
    if (label === 'phone number') {
      const digits = m[0].replace(/\D/g, '');
      if (digits.length < 9 || /^(19|20)\d{2}$/.test(digits) || /^\d{4}\s?-\s?\d{4}$/.test(m[0].trim())) continue;   // years, ranges
    }
    if (label === 'identity number' && /^[A-Z]{1,2}\d{6,9}$/.test(m[0]) && /\b(ISO|IEC|EN|CEN)\b/.test(text)) continue;   // standards numbers
    found.add(label);
  }
  return [...found];
}

export function eligibility(c: Classification, approvedBy: string | null, findings: string[]) {
  if (findings.length) return { eligible: false, reason: `Blocked: ${findings.join(', ')} found in the text` };
  if (c === 'public') return { eligible: true, reason: 'Public' };
  if (c === 'public_with_approval') return approvedBy ? { eligible: true, reason: `Public with approval (approved by ${approvedBy})` } : { eligible: false, reason: 'Needs approval before it can be used' };
  if (c === 'unknown') return { eligible: false, reason: 'Classification uncertain: excluded' };
  return { eligible: false, reason: `${c[0]!.toUpperCase()}${c.slice(1)}: never sent to the writing model` };
}

/** The minimum a model may see of a record. */
export function minimal(c: { cite: string; module: string; title: string; summary: string | null; country: string | null; region: string | null; topic: string | null; dev_type: string | null; status_label: string | null; event_date: string | null; published_date: string | null; url: string | null; internal_url: string | null }) {
  return { id: c.cite, module: c.module, title: c.title, summary: (c.summary ?? '').slice(0, 700), country: c.country, region: c.region, topic: c.topic, type: c.dev_type, status: c.status_label,
    event_date: c.event_date, published: c.published_date, source_url: c.url, platform_url: c.internal_url };
}
