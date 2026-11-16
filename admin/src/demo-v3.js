// Demo answers for the admin v3 screens: report overview and Excel, experiment response table and Excel,
// Intelligence Hub overview, source headlines, and story pictures. Excel files are built in the browser.
import CRAWL from '../../api/editions/2026-11-15-crawl.json';
import PROMPT from '../../api/prompts/news-writer.md?raw';

const count = (arr, f) => { const m = new Map(); for (const x of arr) for (const k of [].concat(f(x))) m.set(k, (m.get(k) ?? 0) + 1); return [...m.entries()].map(([k, n]) => ({ k: String(k), n })).sort((a, b) => b.n - a.n); };

export async function workbook(title, about, sheets) {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const cover = wb.addWorksheet('About'); cover.getColumn(1).width = 110;
  cover.addRow([title]).font = { bold: true, size: 14 };
  cover.addRow([`Exported ${new Date().toISOString().replace('T', ' ').slice(0, 16)} UTC · DEMO: sample data`]);
  cover.addRow([]); for (const l of about) cover.addRow([l]);
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name, { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.columns = s.columns.map(([header, key, width]) => ({ header, key, width: width ?? 16 }));
    for (const r of s.rows) ws.addRow(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Array.isArray(v) ? v.join('; ') : v])));
    ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }; ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF161A22' } };
    if (s.rows.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: s.columns.length } };
  }
  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

export async function demoV3({ method, p, seg, q, body, ok, bad, log, reports, experiments, team, SOURCES, stories, can, briefings }) {
  // ---------------------------------------------------------------- audience (sample figures: the demo has no visitors)
  if (p === '/audience') {
    let seed = 3; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const weeks = Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) - 7 * (11 - i)); const v = Math.round(180 + i * 38 + r() * 60);
      return { week: d.toISOString().slice(0, 10), visitors: v, app_visitors: Math.round(v * (0.18 + r() * 0.06)), views: Math.round(v * (2.6 + r())), new_subscribers: Math.round(4 + i * 0.8 + r() * 5), reports: Math.round(r() * 4), responses: Math.round(20 + r() * 25) }; });
    const top = (arr) => arr.map(([k, n]) => ({ k, n }));
    return ok({ weeks, days: [], topPages: top([['/', 812], ['/newsroom/', 604], ['/intelligence-hub/', 341], ['/report-bias/', 222], ['/newsroom/story/', 198], ['/research/', 121], ['/about/', 96]]),
      topStories: stories.filter((x) => x.status === 'proposed').slice(0, 5).map((x, i) => ({ k: x.headline, id: x.id, n: 140 - i * 22 })),
      referrers: top([['Direct or unknown', 1110], ['google.com', 402], ['linkedin.com', 188], ['news.ycombinator.com', 61], ['iapp.org', 33]]),
      devices: top([['desktop', 1180], ['mobile', 590], ['tablet', 54]]), platforms: top([['web', 1520], ['app', 304]]),
      totals: { subscribers: 46, pending: 3, unsubscribed: 2, reports: reports.length, responses: experiments.reduce((a, e) => a + e.responses.length, 0), stories: 0, counting_since: weeks[0].week },
      paid: { available: false } });
  }
  if (p === '/subscribers/overview') {
    const weeks = Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setUTCDate(d.getUTCDate() - 7 * (11 - i)); return { week: d.toISOString().slice(0, 10), joined: [1, 2, 0, 3, 2, 4, 3, 5, 4, 6, 5, 7][i], left: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0][i] }; });
    const b = briefings?.[0];
    return ok({ totals: { confirmed: 46, pending: 3, new7: 7, unsubscribed: 2, unsubscribed7: 0 }, weeks, sources: [{ k: '/', n: 21 }, { k: '/newsroom/', n: 14 }, { k: '/intelligence-hub/', n: 7 }, { k: 'app', n: 4 }],
      latest: b ? { id: b.id, title: b.title, status: b.status, week_start: b.week_start, week_end: b.week_end, send_after: b.send_after, sent_at: b.sent_at, recipients: b.recipients } : null });
  }
  if (p === '/desk/prompt') return ok({ name: 'news-editor', version: 'demo', text: PROMPT, model: 'gpt-6-luna' });

  // ---------------------------------------------------------------- bias reports
  if (p === '/reports/stats') {
    if (!can('reports')) return bad(403, 'not_allowed');
    const weeks = Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 7 * (11 - i)); const k = d.toISOString().slice(0, 10); return { k, n: reports.filter((r) => Math.abs(new Date(r.submitted_on) - d) < 3.5 * 864e5).length }; });
    return ok({ byStatus: count(reports, (r) => r.status), bySector: count(reports, (r) => r.sector).slice(0, 8), byCountry: count(reports, (r) => r.country).slice(0, 8),
      bySeverity: count(reports, (r) => r.severity).sort((a, b) => a.k.localeCompare(b.k)), weekly: weeks, timing: { first_action_days: 1.8 }, total: reports.length });
  }
  if (p === '/reports.xlsx') {
    if (!can('reports')) return bad(403, 'not_allowed');
    const list = reports.filter((r) => (!q.status || (q.status === 'open' ? !['published', 'merged', 'rejected'].includes(r.status) : r.status === q.status)) && (!q.sector || r.sector === q.sector) && (!q.country || r.country === q.country));
    const nameOf = (id) => team.find((t) => t.id === id)?.name ?? '';
    const rows = list.map((r) => ({ ref: r.ref, status: r.status, submitted_on: r.submitted_on, assignee: nameOf(r.assignee_id), sector: r.sector, decision: r.decisionOutcome, country: r.country, timing: r.timing,
      ai: r.aiInvolvement, confidence: r.confidence, role: r.role, age: r.age, gender: r.gender, severity: r.severity, basis: r.biasBasis, evidence: r.evidence, wanted: r.desiredOutcomes, help: r.want_help ? 'yes' : 'no' }));
    const blob = await workbook('aipolicy Registry: bias reports', ['One row per report with its coded answers, status and handling.', 'Left out on purpose: the reporter’s own words, organisation and system names, links and contact details.'], [
      { name: 'Reports', rows, columns: [['Reference', 'ref', 14], ['Status', 'status'], ['Submitted', 'submitted_on', 12], ['Assigned to', 'assignee', 18], ['Sector', 'sector', 30], ['Decision outcome', 'decision', 34], ['Country', 'country'],
        ['When', 'timing', 20], ['AI involvement', 'ai', 40], ['Confidence', 'confidence'], ['Reporter role', 'role', 26], ['Age band', 'age'], ['Gender', 'gender'], ['Severity', 'severity'], ['Basis of bias', 'basis', 34], ['Evidence', 'evidence', 24], ['Outcome wanted', 'wanted', 34], ['Wants help', 'help']] },
      { name: 'Summary', rows: [...count(list, (r) => r.status).map((x) => ({ b: 'Status', ...x })), ...count(list, (r) => r.sector).map((x) => ({ b: 'Sector', ...x })), ...count(list, (r) => r.country).map((x) => ({ b: 'Country', ...x }))],
        columns: [['Breakdown', 'b'], ['Value', 'k', 40], ['Reports', 'n']] },
      { name: 'Change log', rows: list.flatMap((r) => r.events.map((e) => ({ ref: r.ref, at: e.occurred_at, who: e.actor, what: e.action, from: e.from_status, to: e.to_status, why: e.rationale }))),
        columns: [['Reference', 'ref', 14], ['When', 'at', 24], ['Who', 'who', 18], ['What', 'what'], ['From', 'from'], ['To', 'to'], ['Reason', 'why', 50]] },
    ]);
    log('downloaded bias reports (Excel)');
    return { ok: true, status: 200, blob, name: `aipolicy-bias-reports-${new Date().toISOString().slice(0, 10)}.xlsx` };
  }
  // ---------------------------------------------------------------- experiments
  if (seg[0] === 'experiments' && seg[1] && (seg[2] === 'responses' || seg[2] === 'responses.xlsx')) {
    if (!can('experiments')) return bad(403, 'not_allowed');
    const e = experiments.find((x) => x.id === seg[1]);
    if (!e) return bad(404, 'not_found');
    const vname = Object.fromEntries(e.design.conditions.map((v) => [v.id, v.name]));
    const label = (qq, c) => qq.options?.find((o) => o.code === c)?.label ?? c;
    const answers = (r) => Object.fromEntries(e.design.questions.map((qq) => { const v = r.answers[qq.id]; return [qq.id, v === undefined ? null : qq.type === 'multi' ? [].concat(v).map((x) => label(qq, x)).join('; ') : qq.type === 'single' ? label(qq, v) : v]; }));
    if (seg[2] === 'responses') {
      const page = Math.max(1, Number(q.page) || 1); const all = e.responses.slice().reverse();
      return ok({ total: all.length, page, pageSize: 50, questions: e.design.questions.map((qq) => ({ id: qq.id, prompt: qq.prompt, type: qq.type })),
        items: all.slice((page - 1) * 50, page * 50).map((r, i) => ({ n: all.length - (page - 1) * 50 - i, version: vname[r.condition] ?? r.condition, month: r.day.slice(0, 7), answers: answers(r) })) });
    }
    const rows = e.responses.map((r, i) => ({ n: i + 1, version: vname[r.condition] ?? r.condition, month: r.day.slice(0, 7), ...answers(r) }));
    const summary = e.design.questions.flatMap((qq) => e.design.conditions.flatMap((v) => {
      const rs = e.responses.filter((r) => r.condition === v.id && r.answers[qq.id] !== undefined);
      if (qq.options) return qq.options.map((o) => { const n = rs.filter((r) => [].concat(r.answers[qq.id]).includes(o.code)).length; return { q: qq.id, version: v.name, answer: o.label, n, pct: rs.length ? Math.round((n / rs.length) * 1000) / 10 : 0 }; });
      if (qq.type === 'scale') { const vals = rs.map((r) => Number(r.answers[qq.id])); const m = vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length); return [{ q: qq.id, version: v.name, answer: 'mean', n: m.toFixed(2), pct: '' }]; }
      return [];
    }));
    const blob = await workbook(`aipolicy Research: ${e.title}`, [`${e.responses.length} responses. Rows by month only.`], [
      { name: 'Responses', rows, columns: [['Respondent', 'n', 11], ['Version', 'version', 22], ['Month', 'month', 10], ...e.design.questions.map((qq) => [`${qq.id}: ${qq.prompt}`.slice(0, 100), qq.id, 28])] },
      { name: 'Summary', rows: summary, columns: [['Question', 'q'], ['Version', 'version', 20], ['Answer', 'answer', 30], ['Count / mean', 'n'], ['% of answered', 'pct']] },
      { name: 'Codebook', rows: e.design.questions.flatMap((qq) => (qq.options ?? [{ code: '', label: qq.type }]).map((o) => ({ q: qq.id, prompt: qq.prompt, code: o.code, label: o.label }))), columns: [['Question', 'q'], ['Question text', 'prompt', 50], ['Code', 'code'], ['Label', 'label', 40]] },
      { name: 'Change log', rows: e.events.map((x) => ({ at: x.at, who: x.actor, what: x.action, note: x.note })), columns: [['When', 'at', 24], ['Who', 'who', 18], ['What', 'what', 20], ['Note', 'note', 50]] },
    ]);
    log('downloaded experiment responses (Excel)', e.title);
    return { ok: true, status: 200, blob, name: `aipolicy-experiment-${e.slug}.xlsx` };
  }
  // ---------------------------------------------------------------- Intelligence Hub overview
  if (p === '/policy/overview') {
    if (!can('hub')) return bad(403, 'not_allowed');
    const policy = SOURCES.filter((s) => s.purpose === 'policy' || s.purpose === 'both');
    return ok({ coverage: { countries: 198, covered: 11, instruments: 14, in_force: 6, binding: 8, waiting: 3, waiting_official: 1, crawler_finds: 15 },
      byRegion: [['Africa', 54, 1, 2], ['Americas', 35, 3, 3], ['Asia', 49, 5, 5], ['Europe', 45, 2, 3], ['Global', 1, 1, 1], ['Oceania', 14, 1, 1]].map(([region, countries, covered, instruments]) => ({ region, countries, covered, instruments })),
      byStage: [{ k: 'In force', n: 6 }, { k: 'Published', n: 5 }, { k: 'Enacted', n: 1 }, { k: 'In negotiation', n: 1 }, { k: 'Proposed', n: 1 }],
      recent: [{ at: new Date(Date.now() - 864e5).toISOString(), actor: 'Lea Rossi', action: 'stage', to_stage: 'Enacted', title: 'Sample: Framework Act on AI', country: 'KR', id: 'x' }],
      sources: policy, searches: { n: 196, ok: 0, last: null }, lastRun: null });
  }
  // ---------------------------------------------------------------- AI Policy News: source headlines and pictures
  if (seg[0] === 'newsroom' && seg[1] === 'sources' && seg[3] === 'items') {
    const items = (CRAWL.sourceItems?.[seg[2]] ?? []).map((i) => ({ ...i, story_status: null }));
    return ok({ items });
  }
  if (seg[0] === 'desk' && seg[1] === 'stories' && (seg[3] === 'images' || seg[3] === 'image')) {
    const s = stories.find((x) => x.id === seg[2]);
    if (!s) return bad(404, 'not_found');
    if (seg[3] === 'images') return ok({ current: s.image, candidates: [], canGenerate: false });
    if (body?.kind === 'none') { s.image = null; return ok({ image: null }); }
    return bad(503, 'ai_unavailable');
  }
  return null;
}
