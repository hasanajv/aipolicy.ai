-- aipolicy 2.0, Phase 3, WP3.3 — the one AI task of the Analysis engine (spec Pillar 4.6 "evidence summaries", "research
-- briefings"): a monthly written summary of the engine's DETERMINISTIC outputs (signals, early-warning indicators, gap
-- tables), each sentence grounded in the records the output cites, as a DRAFT for a person.
--
-- Registered SWITCHED OFF and never run by this phase (Part VII 7.5: new agents start disabled; AI stays off until the
-- owner says "switch AI on"; even then an administrator switches the task on with a reason). Monthly cycle only (mode B).
-- Every number, table and signal of the engine is computed without AI (api/src/modules/analysis/**); this task may only
-- describe them, never add a number, a ranking or a causal claim.
--
-- Migration number borrowed from the Phase 4 range (295–296) for WP3.3; 296 is not used.
-- Rollback: DELETE FROM ai_task_history WHERE task = 'analysis.summary'; DELETE FROM ai_tasks WHERE task = 'analysis.summary'.
INSERT INTO ai_tasks (task, area, label, automation_class, enabled, mode, ledger, workflow, agent, pillar, complexity, note, updated_by) VALUES
  ('analysis.summary', 'analysis', 'Analysis engine: monthly evidence summary of the signals, early-warning indicators and gap tables (draft for a person)', 'B', false, 'B', 'operational', 'monthly_update', 'intelligence_analysis', '4', 'routine',
   'Registered disabled (migration 295). Monthly cycle only; describes the deterministic outputs of the month with the records they cite; never adds a number, a ranking, a prediction or a causal claim.', 'migration 295')
ON CONFLICT (task) DO NOTHING;

INSERT INTO ai_task_history (task, previous, next, reason, changed_by)
SELECT t.task, '{}'::jsonb, jsonb_build_object('enabled', false, 'mode', 'B'), 'aipolicy 2.0 Phase 3: analysis summary registered switched off (new agents start disabled, brief 7.5); monthly cycle only', 'migration 295'
  FROM ai_tasks t WHERE t.task = 'analysis.summary' AND NOT EXISTS (SELECT 1 FROM ai_task_history h WHERE h.task = t.task);
