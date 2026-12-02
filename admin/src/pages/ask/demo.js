// Demo build only: SAMPLE DATA for Cost Control Centre → Ask aipolicy (invented figures; the page says so: `demo: true`).
// Shapes follow api/src/modules/research-assistant/ask.ts askUsage(). Nothing is live.
let freeCap = 13;
/** Demo: the Super Administrator's cap change (sample state, this browser tab only). */
export function setFreeCapDemo(n) { freeCap = n; return { daily_cap: n, updated_by: 'Demo Super Administrator', updated_at: new Date().toISOString() }; }
export function askUsageDemo(period, canEdit = false) {
  return {
    demo: true, live: false, period, in_build: true,
    ledger: { per_user_usd: 3, paying_accounts: 0, paying_cap_usd: 0, revenue_usd: 0, reserve_usd: 0, revenue_backed_usd: 0, allocation_usd: 0, spent_usd: 0, reserved_usd: 0, remaining_usd: 0, in_flight: 0, pct: 0 },
    cost_vs_revenue: { revenue_usd: 0, ask_ai_cost_usd: 0, contribution_after_ask_ai_usd: 0, cost_per_paying_account_usd: null, unused_allowances_usd: 0 },
    operational_spent_usd: 0,
    users: [
      { reader: 'reader-sample0001', spent_usd: 0, reserved_usd: 0, ai_answers: 0, evidence_answers: 4, refusals: 1, remaining_usd: 3, at_limit: false },
    ],
    users_at_limit: 0,
    requests: { ai: 0, evidence_only: 4, by_day: [{ day: `${period}-01`, mode: 'evidence_only', n: 4 }] },
    refusals: [{ reason: 'not_entitled', channel: 'research', n: 2 }, { reason: 'rate_limited_minute', channel: 'research', n: 1 }],
    privacy: 'No question text, answer, filter or address is stored. Readers appear only as pseudonyms.',
    // One free question per free account (owner, 2 Dec 2026): sample figures, labelled as such by the page (demo: true).
    free: {
      daily_cap: freeCap, updated_by: null, updated_at: null, today: 3,
      month: { questions: 9, answered: 9, cost_usd: 0.0126, by_day: [{ day: `${period}-01`, n: 9, answered: 9, cost_usd: 0.0126 }] },
      accounts_used_ever: 9, refusals: [{ reason: 'free_question_used', n: 2 }],
      estimate: { model: 'claude-haiku-5-5', price_confirmed: false, price_per_mtok: { input: 0.1, output: 0.5 }, input_tokens: 5000, output_tokens: 2500, attempts: 2,
        per_attempt_usd: 0.00175, reserved_usd: 0.0035, manual_share_usd: 3, free_budget_usd: 1.5, days: 31, derived_daily_cap: 13, default_daily_cap: 13 },
    },
    can_edit_free: !!canEdit,
  };
}
