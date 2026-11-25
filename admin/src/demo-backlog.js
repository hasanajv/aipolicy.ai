// Demo backend for the pages built on 23 Nov 2026 (AI tasks M4.7, Legal status M2.5, Search synonyms M5.7).
// Sample data only, marked "(sample)"; nothing is sent anywhere; AI stays paused in the demo too.
const tasks = [
  ['news.write', 'news', 'AI Policy News: draft an article (always to the editor)'], ['news.verify', 'news', 'AI Policy News: grounding check of a draft'],
  ['intel.extract', 'hub', 'Law & Standards: extract a proposal from a document (always reviewed)'], ['weekly.write', 'newsletter', 'aipolicy Monthly: draft the edition'],
].map(([task, area, label]) => ({ task, area, label, automation_class: 'B', enabled: true, openai_model: null, max_output_tokens: null, daily_usd: null, monthly_usd: null, max_calls_per_day: null, note: null,
  updated_by: 'migration 192', updated_at: new Date().toISOString(), usage: { dayUsd: 0, monthUsd: 0, dayCalls: 0 } }));
const history = [];
const RA_PAGE = { visible: true, updated_by: 'migration 220', updated_at: null };
const statusItems = [
  { id: '00000000-0000-4000-8000-000000000001', title: 'Act on Algorithmic Accountability (sample)', country: 'NL', kind: 'legal', subtype: 'law', native_status: 'adopted', record_state: 'published',
    legal_status_brief: 'in_force', basis: 'rule', derived_status: 'in_force', ambiguous: true, reasons: ['Recorded "adopted" with an entry-into-force date in the past (2025-03-01)'], awaiting_person: true, mapping_stale: false },
  { id: '00000000-0000-4000-8000-000000000002', title: 'Instrument without a status (sample)', country: 'DE', kind: 'legal', subtype: 'law', native_status: null, record_state: 'published',
    legal_status_brief: null, basis: null, derived_status: null, ambiguous: true, reasons: ['No status is recorded'], awaiting_person: true, mapping_stale: false },
];
const VOCAB = { in_force: 'In force', adopted_not_in_force: 'Adopted, not in force', draft_proposal: 'Draft / proposal', repealed: 'Repealed', superseded: 'Superseded', expired: 'Expired', withdrawn: 'Withdrawn', guidance: 'Guidance', standard: 'Standard', strategy_policy: 'Strategy / policy' };
const synonyms = [['GDPR', 'General Data Protection Regulation', 'en'], ['AI Act', 'Artificial Intelligence Act', 'en'], ['DSGVO', 'Datenschutz-Grundverordnung', 'de']]
  .map(([term, expands_to, language], i) => ({ id: i + 1, term, expands_to, language, note: null, state: 'proposed', proposed_by: 'migration 194', proposed_at: new Date().toISOString(), approved_by: null, approved_at: null }));

export function backlogDemo({ method, p, seg, body, me, can, ok, bad, log }) {
  if (seg[0] === 'automation' && seg[1] === 'research-assistant') {
    if (!can('automation')) return bad(403, 'not_allowed');
    if (seg[2] === 'page' && method === 'POST') { if (!body?.reason || body.reason.length < 3) return bad(400, 'invalid'); RA_PAGE.visible = !!body.visible; RA_PAGE.updated_by = me.name; RA_PAGE.updated_at = new Date().toISOString(); log(RA_PAGE.visible ? 'showed the research assistant page' : 'hid the research assistant page'); return ok({ ...RA_PAGE }); }
    return ok({ page: { ...RA_PAGE, url: '/research-assistant/', in_build: true }, ai_mode: { available: false, state: 'paused', ai_paused: true, task: { task: 'ask_aipolicy', enabled: false }, changed_on: 'Settings → AI tasks (task ask_aipolicy) and AI & automation (master control)',
        built: { grounded_on: 'the guided answer only (published records, figures and tables)', tools: ['search_records', 'count_records', 'get_record'], max_tool_calls_per_answer: 3, records_given_to_the_model: 12, earlier_questions_kept: 4, grounding_check: true,
          falls_back_to_guided_answer: true, streaming: true, usage_log: 'AI usage log, task ask_aipolicy, one reference per answer' } },
      capabilities: { engine: 'guided: written rules over published records, no AI',
        intents: [['list', 12], ['count', 9], ['which_countries', 24], ['compare', 13], ['trend', 33], ['distribution', 32], ['lookup', 16], ['profile', 20], ['definition', 55]].map(([intent, rule_words]) => ({ intent, rule_words })),
        rules: { themes: 12, sectors: 22, structured_fields: 44, field_value_rules: 150, groups: 35, named_instruments: 11, languages_for_jurisdiction_names: 12 },
        understands: ['kind of question', 'databases', 'jurisdictions, regions and groups', 'sectors', 'years and periods', 'amounts', 'values of structured fields', 'negation', 'named laws, cases and organisations', 'spelling', 'follow-up questions'],
        answers_with: ['sentences from fixed templates', 'tables by jurisdiction, year and field', 'charts', 'the records behind every number', 'what the data cannot show', 'verification of the records', 'next questions', 'citation and methods note'],
        rules_published_at: '/v1/research-assistant/meta' },
      questions: { days: 30, asked: 21, answered: 16, by_intent: [{ intent: 'list', asked: 9, answered: 6 }, { intent: 'which_countries', asked: 5, answered: 5 }, { intent: 'trend', asked: 3, answered: 3 }, { intent: 'definition', asked: 2, answered: 2 }, { intent: 'compare', asked: 2, answered: 0 }],
        unanswered: [{ intent: 'list', outcome: 'no_match', reason: 'no_record_matches', n: 2 }, { intent: 'compare', outcome: 'no_match', reason: 'words_in_no_record', n: 2 }, { intent: 'list', outcome: 'declined', reason: 'nothing_matched', n: 1 }] },
      usage: { days: 30, totals: [{ event: 'ask', n: 21 }, { event: 'results', n: 9 }, { event: 'export_csv', n: 2 }], by_day: [], by_dataset: [], saved_sessions: 1, readers_with_sessions: 1 },
      notes: ['Sample counts (demo). Counts only: no question, filter, reader or address is recorded.'] });
  }
  if (seg[0] === 'automation' && seg[1] === 'ai') {
    if (!can('automation')) return bad(403, 'not_allowed');
    if (p === '/automation/ai/tasks') return ok({ control: { paused: true, dailyUsd: 1.5, monthlyUsd: 45, spentTodayUsd: 0, spentMonthUsd: 0, editable_here: false }, tasks, history,
      notes: ['Sample tasks (demo). The master control applies first and is changed only in AI & automation.', 'A task limit can only refuse more calls, never allow more.'] });
    if (seg[2] === 'tasks' && method === 'PUT') {
      const t = tasks.find((x) => x.task === decodeURIComponent(seg[3] ?? ''));
      if (!t) return bad(404, 'not_found');
      if (!body?.reason || body.reason.length < 3) return bad(400, 'invalid');
      const { reason, ...patch } = body; Object.assign(t, patch, { updated_by: me.name, updated_at: new Date().toISOString() });
      history.unshift({ task: t.task, reason, changed_by: me.name, changed_at: new Date().toISOString() }); log(`changed AI task ${t.task}`);
      return ok(t);
    }
    if (p === '/automation/ai/operations') return ok({ items: [], counts: {} });
    return bad(404, 'not_found');
  }
  if (seg[0] === 'intel' && seg[1] === 'legal-status') {
    if (!can('hub')) return bad(403, 'not_allowed');
    if (method === 'GET') return ok({ summary: { total: 2, ambiguous: 2, awaiting: statusItems.filter((i) => i.awaiting_person).length, awaiting_published: statusItems.filter((i) => i.awaiting_person).length, stale: 0,
      derived_at: new Date().toISOString(), by: [], vocabulary: VOCAB }, page: 1, items: statusItems });
    if (seg[2] === 'sync') return ok({ records: statusItems.length, created: 0, updated: 0, unchanged: statusItems.length, ambiguous: 2 });
    const i = statusItems.find((x) => x.id === seg[2]);
    if (!i) return bad(404, 'not_found');
    if (!body?.note || !VOCAB[body.brief_status]) return bad(400, 'invalid');
    Object.assign(i, { legal_status_brief: body.brief_status, basis: 'person', awaiting_person: false, mapped_by: me.name }); log('mapped a legal status (sample)');
    return ok({ ok: true });
  }
  if (seg[0] === 'datasets' && seg[1] === 'search-synonyms') {
    if (!can('datasets')) return bad(403, 'not_allowed');
    if (method === 'GET') return ok({ items: synonyms, note: 'Sample synonyms (demo). Only approved synonyms are applied to the public search.' });
    if (!seg[2]) { if (!body?.term || !body?.expands_to) return bad(400, 'invalid'); synonyms.push({ id: synonyms.length + 1, ...body, note: null, state: 'proposed', proposed_by: me.name, proposed_at: new Date().toISOString(), approved_by: null, approved_at: null }); return ok({ id: synonyms.length, state: 'proposed' }); }
    const s = synonyms.find((x) => x.id === Number(seg[2]));
    if (!s) return bad(404, 'not_found');
    Object.assign(s, { state: body.state, ...(body.state === 'approved' ? { approved_by: me.name, approved_at: new Date().toISOString() } : {}) });
    return ok({ id: s.id, state: s.state });
  }
  return null;
}
