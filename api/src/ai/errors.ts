// Errors of the AI gateway. Kept in their own module so that the budget, catalogue and limits modules can throw them
// without importing the gateway (ai/llm.ts), which imports them.

/** No AI call was made: switched off, paused, unpriced model, a limit or a budget refused it. Never a provider error. */
export class AiUnavailable extends Error { constructor(msg = 'No AI provider is configured') { super(msg); this.name = 'AiUnavailable'; } }

/** The cost ledger refused the reservation. `code` tells the caller why (shown to administrators; Ask maps it to a 402/429). */
export type BudgetCode = 'operational_cap' | 'operational_share' | 'hard_stop' | 'nonessential_stopped' | 'essential_only' | 'ask_user_allowance' | 'ask_revenue_allocation'
  | 'ask_not_entitled' | 'ask_account_required' | 'concurrency' | 'user_concurrency' | 'user_requests' | 'switched_off' | 'manual_approval'
  /** aipolicy 2.0 Phase 4: the monthly cycle's ONE reservation (modules/automation/window.ts) cannot cover the request. */
  | 'cycle_hold';
export class BudgetRefused extends AiUnavailable {
  constructor(public code: BudgetCode, msg: string) { super(msg); this.name = 'BudgetRefused'; }
}

/** The same idempotency key was used before: the request is not executed (and not billed) a second time. */
export class DuplicateRequest extends AiUnavailable {
  constructor(public key: string) { super(`This request was already received (idempotency key ${key.slice(0, 12)}…); it is not run or billed twice`); this.name = 'DuplicateRequest'; }
}

/** A configured token, document, batch or size limit refused the request before any provider was contacted. */
export class LimitExceeded extends AiUnavailable {
  constructor(public limit: string, msg: string) { super(msg); this.name = 'LimitExceeded'; }
}
