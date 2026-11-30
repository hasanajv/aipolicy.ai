-- aipolicy 2.0, Phase 3, WP3.1 — the summaries of the six intelligence observatories that need AI (spec Pillar 2 outputs:
-- "technical development summaries", "safety and alignment briefings", "emerging-risk summaries", "international policy
-- summaries", "socioeconomic impact summaries", "research summaries"; docs/OBSERVATORIES.md §5).
--
-- Each is ONE task of the monthly cycle (mode B), registered SWITCHED OFF (Part VII 7.5: new agents start disabled) and
-- never run by this phase: AI stays off until the owner says "switch AI on", and even then a task runs only when an
-- administrator switches it on with a reason (ai_task_history). When it runs, it may only summarise the observatory's
-- PUBLISHED records of that month, grounded in them, and its draft goes to a person (automation class B). Every other
-- observatory output (tables, timelines, profiles, counts) is a deterministic query and needs no AI.
--
-- Rollback: DELETE FROM ai_task_history WHERE task LIKE 'observatories.%'; DELETE FROM ai_tasks WHERE task LIKE 'observatories.%'.
INSERT INTO ai_tasks (task, area, label, automation_class, enabled, mode, ledger, workflow, agent, pillar, complexity, note, updated_by) VALUES
  ('observatories.frontier_ai.summary', 'observatories', 'Frontier AI & Model Intelligence Observatory: monthly technical development summary (draft for a person)', 'B', false, 'B', 'operational', 'monthly_update', 'intelligence_analysis', '2', 'routine',
   'Registered disabled (migration 292). Monthly cycle only; summarises published records of the month with citations; never states capabilities beyond what the cited sources state.', 'migration 292'),
  ('observatories.ai_safety.summary', 'observatories', 'AI Safety & Alignment Observatory: monthly safety and alignment briefing (draft for a person)', 'B', false, 'B', 'operational', 'monthly_update', 'intelligence_analysis', '2', 'routine',
   'Registered disabled (migration 292). Monthly cycle only; summarises published records of the month with citations.', 'migration 292'),
  ('observatories.ai_risk.summary', 'observatories', 'AI Risk Intelligence Observatory: monthly emerging-risk summary (draft for a person)', 'B', false, 'B', 'operational', 'monthly_update', 'intelligence_analysis', '2', 'routine',
   'Registered disabled (migration 292). Monthly cycle only; keeps documented events, potential risks and speculative scenarios apart exactly as the records classify them; never reclassifies.', 'migration 292'),
  ('observatories.ai_geopolitics.summary', 'observatories', 'AI Geopolitics & Strategic Intelligence Observatory: monthly international policy summary (draft for a person)', 'B', false, 'B', 'operational', 'monthly_update', 'intelligence_analysis', '2', 'routine',
   'Registered disabled (migration 292). Monthly cycle only; no country rankings.', 'migration 292'),
  ('observatories.ai_socioeconomic.summary', 'observatories', 'AI Socioeconomic Impact Observatory: monthly socioeconomic impact summary (draft for a person)', 'B', false, 'B', 'operational', 'monthly_update', 'intelligence_analysis', '2', 'routine',
   'Registered disabled (migration 292). Monthly cycle only; distinguishes correlation from causation as the cited sources do.', 'migration 292'),
  ('observatories.ai_research.summary', 'observatories', 'AI Research Intelligence Observatory: monthly research summary (draft for a person)', 'B', false, 'B', 'operational', 'monthly_update', 'intelligence_analysis', '2', 'routine',
   'Registered disabled (migration 292). Monthly cycle only; cites each publication by its DOI or arXiv identifier.', 'migration 292')
ON CONFLICT (task) DO NOTHING;

INSERT INTO ai_task_history (task, previous, next, reason, changed_by)
SELECT t.task, '{}'::jsonb, jsonb_build_object('enabled', false, 'mode', 'B'), 'aipolicy 2.0 Phase 3: observatory summary registered switched off (new agents start disabled, brief 7.5); monthly cycle only', 'migration 292'
  FROM ai_tasks t WHERE t.task LIKE 'observatories.%' AND NOT EXISTS (SELECT 1 FROM ai_task_history h WHERE h.task = t.task);
