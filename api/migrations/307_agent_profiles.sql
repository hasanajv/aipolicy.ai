-- aipolicy 2.0 Phase 4, WP4.4: the AI Agent Management centre (brief Part VII 7.5; docs/AGENTS-AND-APPROVALS.md).
-- Every AI task of the registry (ai_tasks, migrations 192, 221, 268, 274, 280, 292, 295) is one row of the centre. What
-- the centre shows beyond the registry is stored here, on the same rows (the registry is extended, not duplicated):
--   purpose      what the agent does, in plain words
--   prompt_name  the prompt file / editable prompt it uses (api/prompts/<name>.md, prompt_versions.name), so the centre
--                can show the active prompt version; NULL = the task has no prompt of its own (embeddings, images, raw calls)
--   schedule     the default schedule in plain words (Mode A daily, Mode B within the monthly cycle, on request, …).
--                The schedule itself is set by the automation core (WP4.1); this is the label the centre shows.
--
-- Additive: no row is switched on or off, no model or limit changes, nothing is deleted. AI stays paused.
-- Rollback: ALTER TABLE ai_tasks DROP COLUMN purpose, DROP COLUMN prompt_name, DROP COLUMN schedule.

ALTER TABLE ai_tasks ADD COLUMN IF NOT EXISTS purpose text CHECK (purpose IS NULL OR char_length(purpose) <= 600);
ALTER TABLE ai_tasks ADD COLUMN IF NOT EXISTS prompt_name text CHECK (prompt_name IS NULL OR prompt_name ~ '^[a-z][a-z0-9-]{1,60}$');
ALTER TABLE ai_tasks ADD COLUMN IF NOT EXISTS schedule text CHECK (schedule IS NULL OR char_length(schedule) <= 200);

UPDATE ai_tasks t SET purpose = coalesce(t.purpose, v.purpose), prompt_name = coalesce(t.prompt_name, v.prompt_name), schedule = coalesce(t.schedule, v.schedule)
  FROM (VALUES
    ('news.assess',        'Scores collected news items for relevance and novelty so an editor sees the strongest candidates first.', 'news-assessor', 'Mode A: once a day, in the daily news window'),
    ('news.daily',         'Daily selection of the day''s stories (the former Daily Briefing). Switched off: a second daily AI product (audit §4).', 'news-daily', 'Mode A: daily (switched off)'),
    ('news.write',         'Drafts a news article from its verified sources. Every draft goes to an editor; nothing is published by AI.', 'news-writer', 'Mode A: once a day, up to five articles'),
    ('news.verify',        'Checks a draft against its sources (grounding check) before it reaches the editor.', 'news-verifier', 'Mode A: with each draft'),
    ('news.image',         'Illustration of an article, only when an editor asks for one.', NULL, 'On request (an editor)'),
    ('news.embed',         'Embeddings that link related articles.', NULL, 'Mode A: with each article'),
    ('intel.extract',      'Extracts a proposal from an official document for Law & Standards. A proposal is always verified by a person.', 'intel-extractor', 'Mode B: within the monthly cycle'),
    ('intel.verify',       'Verifies a Law & Standards record against its official source; differences go to a person.', 'intel-verify', 'Mode B: within the monthly cycle'),
    ('intel.search',       'Embedding of a search query for semantic search. Switched off: a free path to AI spend (audit R1).', NULL, 'Manual (switched off)'),
    ('intel.ask',          'The former Ask Intelligence Hub, merged into Ask aipolicy. Switched off (audit R1).', 'intel-assistant', 'Mode C: paying subscribers only (switched off)'),
    ('intel.briefing',     'Briefings on Law & Standards for staff, started on the AI briefings page.', 'intel-briefing', 'Manual: started by a person'),
    ('intel.embed',        'Embeddings of Law & Standards records for semantic search.', NULL, 'Mode B: within the monthly cycle'),
    ('weekly.select',      'Ranks the month''s published records and articles for the aipolicy Monthly draft.', 'weekly-selector', 'Mode B: once a month, within the monthly cycle'),
    ('weekly.section',     'Redrafts one section of the aipolicy Monthly draft when an editor asks.', 'weekly-editor', 'Manual: started by an editor'),
    ('weekly.write',       'Drafts the aipolicy Monthly edition. The owner reads, edits and publishes it; nothing is sent by AI.', 'weekly-editor', 'Mode B: once a month, within the monthly cycle'),
    ('experiments.summary','Summarises open answers of a Research Lab study for the researchers.', 'results-writer', 'Manual: started by a researcher'),
    ('experiments.arm2',   'The model benchmark arm of a Research Lab study (raw calls, recorded as made).', NULL, 'Manual: started by a researcher'),
    ('incidents.draft',    'Structured draft of an Incident Map case from a candidate''s source (not built while AI is off).', NULL, 'Mode B (not built)'),
    ('register.suggest',   'Suggested codes for Algorithm Register entries, shown only as suggestions (not built while AI is off).', NULL, 'Mode B (not built)'),
    ('ask_aipolicy',       'Ask aipolicy: answers a paying subscriber''s question from published records, with citations.', 'ask-aipolicy', 'Mode C: on a paying subscriber''s question'),
    ('analysis.summary',   'Describes the month''s deterministic analysis outputs (signals, early warnings, gap tables) with the records they cite. Draft for a person.', NULL, 'Mode B: once a month, within the monthly cycle')
  ) AS v(task, purpose, prompt_name, schedule)
 WHERE t.task = v.task;

UPDATE ai_tasks SET purpose = coalesce(purpose, 'Monthly summary of the observatory''s published records of the month, with citations. Draft for a person; nothing is published by AI.'),
                    schedule = coalesce(schedule, 'Mode B: once a month, within the monthly cycle')
 WHERE task LIKE 'observatories.%.summary';
