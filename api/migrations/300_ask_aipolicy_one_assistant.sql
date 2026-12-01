-- aipolicy 2.0 Phase 5 — ONE assistant: the former Intelligence Hub "Ask" (POST /v1/intel/ask) is now an alias of Ask
-- aipolicy (POST /v1/research-assistant/answer): same entitlement check, same retrieval, same AI task (ask_aipolicy),
-- same Ask ledger. The task intel.ask is no longer called by any code; its row stays (history of ai_runs, the agents
-- page) and stays switched off. Nothing is switched on. Rollback: restore the label of migration 279.
UPDATE ai_tasks SET enabled = false,
  label = 'Former Ask Intelligence Hub: merged into Ask aipolicy (task ask_aipolicy); not called any more'
WHERE task = 'intel.ask';
