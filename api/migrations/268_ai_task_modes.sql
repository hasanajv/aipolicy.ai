-- aipolicy 2.0, Phase 1 (brief Part IV, Part V 5.2, Part VII 7.5; docs/architecture/AIPOLICY-2.0-AUDIT.md §4 and R1;
-- docs/COST-CONTROLS.md §3). Every AI task gets its operating mode:
--   A       daily AI news (the explicitly authorised daily workflow)
--   B       the monthly full-update cycle (collection, extraction, verification, analysis, the newsletter)
--   C       Ask aipolicy: user-triggered, paying subscribers only
--   manual  started by a person on a screen (illustrations, Lab summaries and benchmark, briefings)
-- and, per Part VII 7.5, every task other than daily news and the monthly cycle starts SWITCHED OFF. In particular the
-- free paths to AI spend found by the audit are switched off: intel.ask (Ask Intelligence Hub), intel.search (an
-- embedding per anonymous search) and news.daily (the Daily Briefing, a second daily AI product).
-- An administrator switches a task on in the Cost Control Centre or Settings → AI tasks, with a reason (ai_task_history).
--
-- Gap number: depends only on 192 and 221. AI itself stays paused until the owner says "switch AI on".
ALTER TABLE ai_tasks ADD COLUMN IF NOT EXISTS mode text NOT NULL DEFAULT 'manual';
ALTER TABLE ai_tasks DROP CONSTRAINT IF EXISTS ai_tasks_mode_check;
ALTER TABLE ai_tasks ADD CONSTRAINT ai_tasks_mode_check CHECK (mode IN ('A','B','C','manual'));

UPDATE ai_tasks SET mode = 'A' WHERE task IN ('news.assess','news.write','news.verify','news.embed','news.daily');
UPDATE ai_tasks SET mode = 'B' WHERE task IN ('intel.extract','intel.verify','intel.embed','weekly.select','weekly.write','incidents.draft','register.suggest');
UPDATE ai_tasks SET mode = 'C' WHERE task IN ('ask_aipolicy','intel.ask');
UPDATE ai_tasks SET mode = 'manual' WHERE task IN ('news.image','intel.briefing','intel.search','weekly.section','experiments.summary','experiments.arm2');

-- Off by default: everything except daily news (A) and the monthly cycle (B); plus the Daily Briefing and the two
-- not-yet-built tasks. History rows record each change with its reason.
INSERT INTO ai_task_history (task, previous, next, reason, changed_by)
SELECT task, jsonb_build_object('enabled', enabled), jsonb_build_object('enabled', false),
       'aipolicy 2.0 Phase 1: only daily news and the monthly cycle are on by default; ' || CASE WHEN task IN ('intel.ask','intel.search') THEN 'a free path to AI spend (audit R1)' WHEN task = 'news.daily' THEN 'a second daily AI product (audit §4)' ELSE 'new or manual agents start disabled (brief 7.5)' END,
       'migration 268'
  FROM ai_tasks WHERE enabled AND (mode IN ('C','manual') OR task IN ('news.daily','incidents.draft','register.suggest'));
UPDATE ai_tasks SET enabled = false, updated_by = 'migration 268', updated_at = now()
 WHERE enabled AND (mode IN ('C','manual') OR task IN ('news.daily','incidents.draft','register.suggest'));
