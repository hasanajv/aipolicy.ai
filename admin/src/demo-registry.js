// Demo backend for the Registry (Bias reports), in the browser: the same shapes as api/src/admin/registry.ts,
// from invented sample reports coded with the real codebook. Every story is marked "Sample text".
import inst from '../../site/src/content/survey/report-instrument.json';

const byId = Object.fromEntries(inst.items.map((it) => [it.id, it]));
const labelOf = (id, code) => byId[id]?.options?.find((o) => o.code === code)?.label ?? code;
const CLOSED = ['published', 'merged', 'rejected'];
const FLAGS = {
  safety: 'Health or safety harm', legal: 'Legal trouble', ongoing: 'Still affecting the person', wide_impact: 'Hundreds or more affected', evidence: 'Has evidence',
  ai_disclosed: 'Told a system decided', comparator: 'Knows someone treated differently', minor: 'Reporter under 18', wants_help: 'Wants help', insider: 'Insider or whistleblower',
  no_redress: 'Could not find how to challenge', transparency_gap: 'Not told, or reasons refused', identifiers_in_text: 'Text may contain identifiers',
};
const VERIFICATION = ['unverified', 'plausible', 'corroborated', 'verified', 'not_credible'];
const FRAMEWORKS = {
  eu_ai_act: 'EU AI Act', gdpr_art22: 'GDPR Art. 22 (automated decisions)', gdpr_transparency: 'GDPR Art. 13–15 (information, access)', eu_equality: 'EU equality directives',
  national_equality: 'National equality or anti-discrimination law', consumer: 'Consumer protection', sector: 'Sector rules (credit, insurance, health, employment)', human_rights: 'Human rights law (ECHR, ICCPR)',
};

// [status, sector, outcome, country, ai, basis, severity, harm, ongoing, org, story, extra answers]
const PROFILES = [
  ['received', 'health', 'care_delayed', 'NL', 'told', ['language_accent', 'nationality_migration'], '5', ['health_safety', 'psychological'], 'yes', 'Sample Health Line', 'The triage chatbot did not understand my description of chest pain in my second language and told me to rest at home. I went to the emergency room the next day.', { comparator: 'yes', evidence: ['correspondence'] }],
  ['received', 'biometrics', 'authorities', 'GB', 'human_with_tool', ['race_ethnicity'], '5', ['legal', 'reputation', 'psychological'], 'yes', '', 'I was stopped by police after a facial recognition match at a train station. It was not me. You can reach me on +44 7700 900123.', { evidence: ['witness'] }],
  ['received', 'credit', 'denied', 'DE', 'told', ['age'], '4', ['financial', 'opportunity'], 'no', 'Sample Bank AG', 'I applied for a small loan through the bank app and was refused within seconds. The letter said the decision was automatic and gave no reason. I have a stable pension.', { challenge: 'no_route', evidence: ['decision_document'] }],
  ['screening', 'credit', 'worse_terms', 'DE', 'strong_suspicion', ['age', 'socioeconomic'], '3', ['financial'], 'dk', 'sample bank', 'My credit limit was cut overnight with a generic message. Friends my age got the same message the same week.', { people_affected: 'hundreds' }],
  ['triage', 'employment_recruitment', 'denied', 'GB', 'strong_suspicion', ['disability'], '4', ['opportunity', 'psychological'], 'yes', 'Sample Hiring Ltd', 'I applied for 40 jobs through the same video interview platform and was rejected every time within an hour. I have a stammer and the platform scores speech.', { disclosure: 'no' }],
  ['triage', 'public_services', 'flagged', 'NL', 'told', ['nationality_migration'], '5', ['financial', 'legal', 'psychological'], 'yes', 'Sample Benefits Agency', 'My childcare benefit was stopped and I was flagged for fraud by a risk score. I had to pay back money I did not owe.', { explanation: 'refused', evidence: ['decision_document', 'correspondence'] }],
  ['in_review', 'housing', 'denied', 'US', 'strong_suspicion', ['race_ethnicity', 'socioeconomic'], '4', ['access'], 'no', 'Sample Screening Inc.', 'Every application through the tenant screening service was rejected. The landlord said the score was too low but nobody could tell me why.', { people_affected: 'hundreds', challenge: 'no_route' }],
  ['in_review', 'education', 'worse_terms', 'FR', 'unsure', ['socioeconomic'], '3', ['opportunity'], 'no', '', 'My grade was moderated down by an algorithm based on my school’s past results, not my own work.', { challenge: 'upheld' }],
  ['verifying', 'insurance', 'worse_terms', 'IT', 'strong_suspicion', ['gender_sex'], '2', ['financial'], 'no', 'Sample Insurer', 'My car insurance quote was much higher than my partner’s for the same car and address.', { comparator: 'yes' }],
  ['published', 'credit', 'denied', 'AT', 'told', ['age', 'disability'], '4', ['financial'], 'no', 'Sample Bank AG', 'Loan refused automatically, twice, no reasons, no human I could talk to.', { explanation: 'none', human_review: 'no' }],
  ['published', 'migration_border', 'denied', 'CH', 'told', ['nationality_migration'], '4', ['access', 'legal'], 'yes', '', 'My visa application was rejected after an automated risk check. The decision letter only listed a code.', { disclosure: 'after', explanation: 'generic' }],
  ['held', 'employment_management', 'employment_action', 'ES', 'told', ['health'], '4', ['opportunity', 'financial'], 'no', 'Sample Delivery App', 'I was deactivated by the delivery app after my rating fell while I was ill. The message said it was automatic.', { challenge: 'pending' }],
  ['merged', 'credit', 'denied', 'DE', 'strong_suspicion', ['age'], '3', ['financial'], 'no', 'SAMPLE BANK', 'Refused for an overdraft by the online form after I entered my date of birth. Approved instantly when my son applied.', { comparator: 'yes' }],
  ['rejected', 'moderation', 'restricted', 'IN', 'unsure', ['religion_belief'], '2', ['reputation'], 'dk', '', 'My posts about a religious festival were removed automatically several times while similar posts stayed up.', {}],
  ['received', 'justice', 'authorities', 'US', 'human_with_tool', ['race_ethnicity', 'criminal_record'], '5', ['legal'], 'yes', '', 'A risk score was used at my bail hearing and I was kept in custody. My lawyer could not see how the score was made.', { people_affected: 'thousands_plus', explanation: 'refused' }],
  ['in_review', 'public_services', 'care_delayed', 'KE', 'unsure', ['dk'], '3', ['access'], 'dk', '', 'My application for support has been “processing” for months and the system gives no explanation.', {}],
];

const has = (a, id, code) => (Array.isArray(a[id]) ? a[id].includes(code) : a[id] === code);
const mayContainIdentifiers = (t) => /[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(t) || /(?:\+|\b)\d[\d\s().-]{7,}\d\b/.test(t);
function triage(a, wantHelp, story) {
  const f = new Set(); let p = Math.max(0, Number(a.severity) - 1);
  if (has(a, 'harm_types', 'health_safety')) { f.add('safety'); p += 2; }
  if (has(a, 'harm_types', 'legal') || has(a, 'decision_outcome', 'authorities')) { f.add('legal'); p += 1; }
  if (has(a, 'ongoing', 'yes')) { f.add('ongoing'); p += 1; }
  if (has(a, 'people_affected', 'hundreds') || has(a, 'people_affected', 'thousands_plus')) { f.add('wide_impact'); p += 1; }
  if ((a.evidence ?? []).some((c) => c !== 'none_yet')) { f.add('evidence'); p += 1; }
  if (has(a, 'ai_involvement', 'told')) { f.add('ai_disclosed'); p += 1; }
  if (has(a, 'comparator', 'yes')) { f.add('comparator'); p += 1; }
  if (has(a, 'age', 'u18')) { f.add('minor'); p += 1; }
  if (wantHelp) f.add('wants_help');
  if (has(a, 'challenge', 'no_route')) f.add('no_redress');
  if (has(a, 'disclosure', 'no') || has(a, 'explanation', 'refused')) f.add('transparency_gap');
  if (mayContainIdentifiers(story)) f.add('identifiers_in_text');
  return { priority: Math.min(10, p), flags: [...f] };
}
const orgKey = (o) => (o ? o.toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\b(ag|inc|ltd|gmbh|llc|sa)\b/g, '').trim() : null);

function sections(r) {
  return inst.steps.slice(0, -1).map((title, i) => ({
    title,
    items: inst.items.filter((it) => it.step === i + 1 && (it.type === 'single' || it.type === 'multi')).map((it) => {
      const v = r.answers[it.id]; const codes = Array.isArray(v) ? v : v ? [v] : [];
      return { id: it.id, question: it.label, codes, answer: codes.map((c) => labelOf(it.id, c)), specialCategory: !!it.specialCategory };
    }),
  }));
}

/** Rebuilds the demo's report list (in place, so the dashboard and research export see the same reports). */
export function seedRegistry(reports, { team, uuid, refCode, day, daysAgo, rnd }) {
  const old = reports.splice(0, reports.length);
  PROFILES.forEach(([status, sector, outcome, country, ai, basis, sev, harm, ongoing, org, story, extra], i) => {
    const src = old[i] ?? old[0];
    const answers = {
      sector, decision_outcome: outcome, country, timing: ['lt_1m', '1_6m', '6_12m'][i % 3], channel: ['online', 'bot', 'staff', 'online'][i % 4],
      ai_involvement: ai, confidence: ['5', '4', '3'][i % 3], disclosure: ['before', 'after', 'no', 'dk', 'on_request'][i % 5], explanation: ['generic', 'none', 'specific', 'not_asked', 'none'][i % 5],
      human_review: ['dk', 'no', 'yes', 'offered_not_done'][i % 4], system_type: [['scoring'], ['risk_fraud'], ['biometric_id'], ['dk']][i % 4],
      bias_basis: basis, identifies: 'yes', comparator: 'dk', severity: sev, harm_types: harm, ongoing, people_affected: ['just_me', 'handful', 'dk'][i % 3],
      challenge: ['no', 'no_route', 'pending', 'overturned', 'upheld'][i % 5], reported_elsewhere: [['organisation'], ['none'], ['regulator', 'organisation']][i % 3],
      desired_outcomes: ['correction', ...(i % 2 ? ['policy_change'] : [])], evidence: i % 3 ? ['correspondence'] : ['none_yet'],
      role: 'self', age: i === 0 ? 'u18' : ['45_54', '55_64', '25_34', '35_44'][i % 4], gender: ['female', 'male', 'pnts'][i % 3], ...extra,
    };
    const wantHelp = i % 4 === 1;
    const text = 'Sample text. ' + story;
    const t = triage(answers, wantHelp, text);
    const ago = i < 3 ? i : 2 + Math.floor(rnd() * 40);
    reports.push({
      ...src, id: src?.id ?? uuid(), ref: src?.ref ?? refCode(), status, answers, priority: t.priority, flags: t.flags, org_key: orgKey(org),
      sector: labelOf('sector', sector), country: labelOf('country', country), decision_outcome: labelOf('decision_outcome', outcome), severity: Number(sev),
      bias_basis: basis.map((c) => labelOf('bias_basis', c)), submitted_on: day(ago), expires_on: day(ago - 730), want_help: wantHelp,
      assignee_id: status === 'received' ? null : team[1 + (i % 2)].id,
      story: text, notes: i % 5 === 2 ? 'Sample text. I can provide the rejection letters if needed.' : null, org: org || null, system: i % 4 === 0 ? 'Sample screening tool' : null, link: null,
      consents: { research: true, publish: i % 6 !== 5, share: i % 2 === 0, quote: i % 7 === 3, version: 'draft-1' },
      coding: { verification: status === 'published' ? 'verified' : status === 'verifying' ? 'corroborated' : status === 'in_review' ? 'plausible' : status === 'rejected' ? 'not_credible' : 'unverified',
        aiRole: status === 'published' ? 'confirmed' : 'unknown', frameworks: status === 'published' ? ['eu_ai_act', 'gdpr_art22'] : [], tags: status === 'published' ? ['credit scoring'] : [],
        duplicateOf: null, summary: status === 'published' ? 'Sample text. Automated loan refusal with no reasons; lender confirmed scoring; two similar reports.' : '', updatedBy: status === 'published' ? 'Demo analyst A' : null,
        updatedAt: status === 'published' ? daysAgo(2).toISOString() : null,
        // sample: a report that reached a reviewer's status was coded by that reviewer; one still "received" or "held" was not
        codedAt: ['published', 'verifying', 'in_review', 'rejected'].includes(status) ? daysAgo(Math.max(0, ago - 1), 12).toISOString() : null },
      meta: { channel: i % 3 ? 'web' : 'app', minutes: 3 + (i % 5) },
      events: [
        { actor: 'system', action: 'received', from_status: null, to_status: 'received', rationale: null, occurred_at: daysAgo(ago, 9).toISOString() },
        ...(status === 'received' ? [] : [{ actor: 'Demo analyst A', action: 'status', from_status: 'received', to_status: status, occurred_at: daysAgo(Math.max(0, ago - 1), 11).toISOString(),
          rationale: { held: 'Sample text. Waiting for the reporter to share the deactivation message.', merged: 'duplicate of an earlier report', rejected: 'Sample text. Outside scope: no sign of an automated decision.' }[status] ?? null }]),
        ...(src?.events ?? []).filter((e) => e.action === 'note'),
      ],
      messages: src?.messages ?? [],
    });
  });
  const dupe = reports.find((r) => r.status === 'merged'); const keep = reports.find((r) => r.org_key === dupe.org_key && r !== dupe);
  dupe.coding.duplicateOf = keep.ref;
  dupe.events[1].rationale = `duplicate of ${keep.ref}`;
}

export function demoRegistry({ method, p, seg, q, body, ok, bad, log, reports, team, me, nameOf, can, paged, workbook }) {
  if (!(seg[0] === 'reports' || p === '/reports.xlsx' || p === '/inbox')) return null;
  if (!can('reports')) return bad(403, 'not_allowed');
  const open = (r) => !CLOSED.includes(r.status);
  const unread = (r) => r.messages.filter((m) => m.from === 'reporter' && !m.readAt).length;
  const VIEWS = {
    open, triage: (r) => r.status === 'received', high: (r) => open(r) && r.priority >= 7, unassigned: (r) => open(r) && !r.assignee_id,
    mine: (r) => open(r) && r.assignee_id === me.id, waiting: (r) => unread(r) > 0, help: (r) => open(r) && r.want_help, closed: (r) => !open(r), all: () => true,
    review: (r) => ['screening', 'triage', 'in_review', 'verifying'].includes(r.status), approved: (r) => r.status === 'published', declined: (r) => ['held', 'merged', 'rejected'].includes(r.status),
  };
  const verif = (r) => r.coding.verification;
  // The rule of the server's view registry_public_reports (migration 371; owner decision of 1 Dec 2026): a report is in the
  // public statistics only when its author agreed, it is not declined or merged, A REVIEWER HAS SAVED A CODING for it
  // (codedAt), and that coding is not "Not credible". A reviewer's "Unverified" counts; the default "unverified" of a
  // report nobody coded does not.
  const inPublicStatistics = (r) => r.consents.publish && !['rejected', 'merged'].includes(r.status) && !!r.coding.codedAt && verif(r) !== 'not_credible';
  const filter = (list) => {
    list = list.filter(VIEWS[q.view] ?? open);
    if (q.status) list = list.filter((r) => r.status === q.status);
    if (q.sector) list = list.filter((r) => r.sector === q.sector);
    if (q.country) list = list.filter((r) => r.country === q.country);
    if (q.basis) list = list.filter((r) => r.bias_basis.includes(q.basis));
    if (q.flag) list = list.filter((r) => r.flags.includes(q.flag));
    if (q.verification) list = list.filter((r) => verif(r) === q.verification);
    if (q.severity) list = list.filter((r) => r.severity >= Number(q.severity));
    if (q.q) list = list.filter((r) => r.ref.includes(q.q.trim().toUpperCase().replace(/^AIP-?/, '')));
    return list;
  };
  const ageDays = (r) => Math.round((Date.now() - new Date(r.submitted_on).getTime()) / 864e5);
  const count = (arr) => { const m = new Map(); arr.forEach((k) => m.set(k, (m.get(k) ?? 0) + 1)); return [...m].map(([k, n]) => ({ k, n })).sort((a, b) => b.n - a.n); };
  const tally = (id) => count(reports.flatMap((r) => [].concat(r.answers[id] ?? []))).map((x) => ({ k: labelOf(id, x.k), code: x.k, n: x.n }));

  if (p === '/reports') {
    let list = filter(reports.slice());
    list.sort(q.sort === 'newest' ? (a, b) => b.submitted_on.localeCompare(a.submitted_on) : q.sort === 'oldest' ? (a, b) => a.submitted_on.localeCompare(b.submitted_on)
      : (a, b) => b.priority - a.priority || a.submitted_on.localeCompare(b.submitted_on));
    const pg = paged(list.map((r) => ({ id: r.id, ref: r.ref, status: r.status, priority: r.priority, flags: r.flags, sector: r.sector, decision_outcome: r.decision_outcome, country: r.country,
      severity: r.severity, bias_basis: r.bias_basis, submitted_on: r.submitted_on, age_days: ageDays(r), want_help: r.want_help, redacted: false, assignee: nameOf(r.assignee_id), verification: verif(r), unread: unread(r) })), q.page);
    return ok({ ...pg, sectors: [...new Set(reports.map((r) => r.sector))].sort(), countries: [...new Set(reports.map((r) => r.country))].sort(),
      bases: [...new Set(reports.flatMap((r) => r.bias_basis))].sort(), flags: FLAGS, verification: VERIFICATION });
  }
  if (p === '/reports/views') return ok(Object.fromEntries(Object.entries(VIEWS).map(([k, f]) => [k, reports.filter(f).length])));
  if (p === '/reports/stats') {
    const weeks = Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 7 * (11 - i)); const k = d.toISOString().slice(0, 10); return { k, n: reports.filter((r) => Math.abs(new Date(r.submitted_on) - d) < 3.5 * 864e5).length }; });
    const openR = reports.filter(open);
    const bucket = (r) => { const a = ageDays(r); return a <= 2 ? '0–2 days' : a <= 7 ? '3–7 days' : a <= 30 ? '8–30 days' : 'over 30 days'; };
    return ok({
      total: reports.length, open: openR.length, high: openR.filter((r) => r.priority >= 7).length,
      byStatus: count(reports.map((r) => r.status)), bySector: count(reports.map((r) => r.sector)).slice(0, 10), byCountry: count(reports.map((r) => r.country)).slice(0, 10),
      byBasis: count(reports.flatMap((r) => r.bias_basis)), bySeverity: count(reports.map((r) => String(r.severity))).sort((a, b) => a.k.localeCompare(b.k)),
      flags: count(openR.flatMap((r) => r.flags)).map((f) => ({ ...f, label: FLAGS[f.k] })), verification: count(reports.map(verif)),
      backlog: ['0–2 days', '3–7 days', '8–30 days', 'over 30 days'].map((k) => ({ k, n: openR.filter((r) => bucket(r) === k).length })).filter((x) => x.n),
      challenge: tally('challenge'), disclosure: tally('disclosure'), explanation: tally('explanation'), harm: tally('harm_types'), weekly: weeks, timing: { first_action_days: 1.4 },
    });
  }
  if (p === '/reports/public-preview') {
    const K = 3, MIN = 50, hide = (n) => (n < K ? null : n);
    const elig = reports.filter(inPublicStatistics);
    const cells = (id) => (byId[id].options ?? []).filter((o) => !['pnts', 'other'].includes(o.code)).map((o) => ({ code: o.code, label: o.label, n: hide(elig.filter((r) => [].concat(r.answers[id] ?? []).includes(o.code)).length) })).sort((a, b) => (b.n ?? -1) - (a.n ?? -1));
    const regions = count(elig.map((r) => byId.country.options.find((o) => o.code === r.answers.country)?.region).filter(Boolean)).map((x) => ({ label: x.k, n: hide(x.n) }));
    const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - (11 - i)); const m = d.toISOString().slice(0, 7); return { month: m, n: hide(elig.filter((r) => r.submitted_on.startsWith(m)).length) }; });
    return ok({ live: false, threshold: MIN, cellMin: K, asOf: new Date().toISOString().slice(0, 10), total: elig.length, reportsTotal: reports.length, reportsConsented: reports.filter((r) => r.consents.publish).length,
      inPublicStatistics: elig.length, receivedNotYetCoded: reports.filter((r) => r.consents.publish && !['rejected', 'merged'].includes(r.status) && !r.coding.codedAt).length,
      breakdowns: { sector: cells('sector'), decision_outcome: cells('decision_outcome'), bias_basis: cells('bias_basis'), harm_types: cells('harm_types'), system_type: cells('system_type'), severity: cells('severity') }, regions, monthly: months, rights: {} });
  }
  if (p === '/reports/pulse') {
    const elig = reports.filter(inPublicStatistics);
    const pct = (n, d) => Math.round((n / d) * 100);
    const top = count(elig.map((r) => r.answers.sector)).slice(0, 3).map((x) => ({ label: labelOf('sector', x.k), pct: pct(x.n, elig.length) }));
    const g = count(elig.flatMap((r) => r.answers.bias_basis).filter((c) => c !== 'dk'))[0];
    const share = (item, hit, ex) => { const a = elig.map((r) => r.answers[item]).filter((v) => v && !ex.includes(v)); return a.length ? pct(a.filter((v) => hit.includes(v)).length, a.length) : null; };
    const facts = [['not_told', share('disclosure', ['no', 'on_request', 'after'], ['dk']), elig.length], ['no_reasons', share('explanation', ['none', 'refused', 'generic'], ['not_asked']), elig.length], ['ongoing', share('ongoing', ['yes'], ['dk']), elig.length]]
      .filter(([, v]) => v != null).map(([id, v, of]) => ({ id, pct: v, of }));
    const preview = { live: true, total: elig.length, newInPeriod: null, topSectors: top, topGround: g ? { label: labelOf('bias_basis', g.k), pct: pct(g.n, elig.length) } : null, rising: null, facts };
    if (method === 'POST') { log('updated the Bias Registry pulse'); return ok({ live: false }); }
    return ok({ published: { live: false, threshold: 50, publishedAt: new Date(Date.now() - 3 * 864e5).toISOString() }, preview, threshold: 50 });
  }
  if (p === '/reports.xlsx') {
    const list = filter(reports.slice());
    const cols = inst.items.filter((it) => it.type === 'single' || it.type === 'multi');
    const rows = list.map((r) => ({ ref: r.ref, status: r.status, priority: r.priority, flags: r.flags.map((f) => FLAGS[f]).join('; '), verification: verif(r), submitted_on: r.submitted_on, assignee: nameOf(r.assignee_id),
      ...Object.fromEntries(cols.map((it) => [it.id, [].concat(r.answers[it.id] ?? []).map((c) => labelOf(it.id, c)).join('; ')])) }));
    return workbook('aipolicy Bias Registry: reports (demo)', ['Sample data only.', 'Left out on purpose: the reporter’s own words, organisation and system names, links and messages.'],
      [{ name: 'Reports', rows, columns: [['Reference', 'ref'], ['Status', 'status'], ['Priority (0–10)', 'priority'], ['Flags', 'flags'], ['Verification', 'verification'], ['Submitted', 'submitted_on'], ['Assigned to', 'assignee'],
        ...cols.map((it) => [it.label, it.id])].map(([h, k]) => [h, k, 22]) }]).then((blob) => { log('downloaded bias reports (Excel)'); return { ok: true, status: 200, blob, name: `aipolicy-bias-reports-${new Date().toISOString().slice(0, 10)}.xlsx` }; });
  }
  if (p === '/inbox') {
    const last = (r) => r.messages.at(-1)?.sentAt;
    return ok({
      items: reports.filter((r) => unread(r)).map((r) => ({ id: r.id, ref: r.ref, status: r.status, sector: r.sector, priority: r.priority, unread: unread(r), last_at: last(r) })),
      recent: reports.filter((r) => r.messages.length).sort((a, b) => last(b).localeCompare(last(a))).map((r) => ({ id: r.id, ref: r.ref, status: r.status, sector: r.sector, messages: r.messages.length, last_at: last(r) })),
    });
  }
  const r = reports.find((x) => x.id === seg[1]);
  if (!r) return bad(404, 'not_found');
  const now = () => new Date().toISOString();
  if (method === 'GET') {
    const rel = (f) => reports.filter((x) => x !== r && f(x)).map((x) => ({ id: x.id, ref: x.ref, status: x.status, submitted_on: x.submitted_on, sector: x.sector }));
    const out = { id: r.id, ref: r.ref, status: r.status, submittedOn: r.submitted_on, expiresOn: r.expires_on, redacted: false, instrumentVersion: inst.version, priority: r.priority,
      assignee: r.assignee_id ? { id: r.assignee_id, name: nameOf(r.assignee_id) } : null, flags: r.flags.map((f) => ({ code: f, label: FLAGS[f] })), sections: sections(r),
      text: { story: r.story, notes: r.notes, org: r.org, system: r.system, link: r.link }, consents: r.consents, wantHelp: r.want_help, meta: r.meta, coding: { ...r.coding },
      related: { sameOrganisation: rel((x) => r.org_key && x.org_key === r.org_key), sameText: [] }, events: r.events, messages: r.messages.map((m) => ({ ...m })),
      options: { statuses: ['received', 'screening', 'triage', 'in_review', 'verifying', 'published', 'held', 'merged', 'rejected'], needsReason: ['held', 'merged', 'rejected'], verification: VERIFICATION, aiRole: ['unknown', 'likely', 'confirmed', 'not_ai'], frameworks: FRAMEWORKS } };
    r.messages.forEach((m) => { if (m.from === 'reporter' && !m.readAt) m.readAt = now(); });
    log('opened report', r.ref);
    return ok(out);
  }
  if (seg[2] === 'coding') {
    if (!VERIFICATION.includes(body.verification)) return bad(400, 'invalid');
    const before = r.coding.verification;
    Object.assign(r.coding, { verification: body.verification, aiRole: body.aiRole, frameworks: body.frameworks, tags: body.tags.map((t) => t.toLowerCase()), summary: body.summary, updatedBy: me.name, updatedAt: now() });
    r.coding.codedAt ??= now();   // the first coding a reviewer saves (the duplicate action below does not set it)
    r.events.push({ actor: me.name, action: 'coded', rationale: before !== body.verification ? `verification: ${before} → ${body.verification}` : 'coding updated', occurred_at: now() });
    log('updated the coding of a report', r.ref); return ok({ ok: true });
  }
  if (seg[2] === 'duplicate') {
    const m = /^AIP-?([0-9A-Z]{6})/.exec((body.of || '').toUpperCase().replace(/\s/g, ''));
    const t = m && reports.find((x) => x.ref === `AIP-${m[1]}` && x !== r);
    if (!t) return bad(404, 'not_found');
    r.events.push({ actor: me.name, action: 'status', from_status: r.status, to_status: 'merged', rationale: `duplicate of ${t.ref}`, occurred_at: now() });
    r.status = 'merged'; r.coding.duplicateOf = t.ref; log('marked a report as a duplicate', r.ref); return ok({ ok: true, of: t.ref });
  }
  return null;   // status, assign, note, messages: handled by the general demo backend
}
