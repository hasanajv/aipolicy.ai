-- "Ask aipolicy" AI answering mode (docs/RESEARCH-ASSISTANT.md §5; docs/AI-TASKS.md): a new row of the AI task registry,
-- SWITCHED OFF. Its own budget fields (model, output tokens, daily and monthly spend, calls per day) are left unset: the
-- owner's master control (pause, daily and monthly ceiling for all AI) still applies first, and the gate in ai/llm.ts is
-- not changed. AI stays paused until the owner says "switch AI on"; this task additionally stays off until an
-- administrator switches it on in Settings → AI tasks (with a reason, recorded in ai_task_history).
INSERT INTO ai_tasks (task, area, label, automation_class, enabled, note, updated_by) VALUES
  ('ask_aipolicy', 'assistant', 'Ask aipolicy (in build): answers from published records with citations', 'B', false,
   'Off by default (migration 221). Runs only through the AI gate; retrieval over published records only.', 'migration 221')
ON CONFLICT (task) DO NOTHING;
