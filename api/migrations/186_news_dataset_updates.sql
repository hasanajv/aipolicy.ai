-- M7.6 AIPolicy News: dataset updates as newsroom candidates, and a public corrections history per article
-- (docs/AIPOLICY-NEWS.md §11; brief §13 "corrections, source history, versioning").
--
--   news_dataset_updates   one row per record newly published in a public database (Incident Map, Law & Standards,
--                          the observatories, approved Governance indicators) — the Algorithm Register, whose entries
--                          arrive by the hundred from official registers, as one row per register jurisdiction and day.
--                          Found by a fixed rule (news/dataset-updates.ts), offered to the editors: an editor adds one to
--                          the stories (a 'discovered' story with the record's public page as its source item) or
--                          dismisses it with a reason. NEVER published or drafted automatically (AI is off; even when it
--                          is on, a story still needs an editor's approval). A record that stops being public before an
--                          editor decided is marked 'withdrawn' and is not offered.
--   corr_entries (185)     gains the existing public correction and update notes of articles (news_stories.corrections,
--                          unchanged and still shown on the article as before), linked to the article version that carried
--                          the note; from now on news/publish.ts writes each new note there as well.
--
-- Only records first published after this migration count as "new" (settings news.dataset_updates.since), so the
-- records already published are not offered again. Additive; no AI.

CREATE TABLE IF NOT EXISTS news_dataset_updates (
  id            bigserial PRIMARY KEY,
  key           text NOT NULL UNIQUE,                  -- <dataset>:<record id>, or algorithm-register:<jurisdiction>:<day>
  dataset       text NOT NULL,
  subject_type  text,                                  -- NULL for a group of Register entries
  subject_id    text,
  record_ids    text[] NOT NULL DEFAULT '{}',
  item_count    integer NOT NULL DEFAULT 1 CHECK (item_count >= 1),
  title         text NOT NULL,
  country       text,
  page_url      text,                                  -- the public page on aipolicy.ai
  published_at  timestamptz NOT NULL,                  -- when the record became public on aipolicy
  state         text NOT NULL DEFAULT 'new' CHECK (state IN ('new','offered','dismissed','withdrawn')),
  story_id      uuid REFERENCES news_stories(id) ON DELETE SET NULL,
  decided_by    text,
  decided_at    timestamptz,
  reason        text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT news_update_dismissed_with_reason CHECK (state <> 'dismissed' OR (reason IS NOT NULL AND btrim(reason) <> '' AND decided_by IS NOT NULL AND decided_at IS NOT NULL)),
  CONSTRAINT news_update_offered_by_a_person CHECK (state <> 'offered' OR (decided_by IS NOT NULL AND decided_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS news_dataset_updates_state_idx ON news_dataset_updates (state, published_at DESC);

INSERT INTO settings (key, value) VALUES ('news.dataset_updates', jsonb_build_object('since', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')))
  ON CONFLICT (key) DO NOTHING;

-- The existing article notes, as public history entries (once; a second run of this migration adds nothing).
INSERT INTO corr_entries (dataset, subject_type, subject_id, kind, entry_date, summary, version, version_source, origin, state, created_by, created_at, published_by, published_at)
SELECT 'news', 'news_stories', s.id::text, CASE WHEN n->>'kind' = 'update' THEN 'update' ELSE 'correction' END,
       (n->>'at')::timestamptz::date, left(btrim(n->>'text'), 1000), v.version, CASE WHEN v.version IS NULL THEN NULL ELSE 'news_story_versions' END,
       'backfill:news_stories.corrections', 'published', coalesce(v.editor, 'an editor (name not recorded with the note)'), (n->>'at')::timestamptz,
       coalesce(v.editor, 'an editor (name not recorded with the note)'), (n->>'at')::timestamptz
FROM news_stories s
CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(s.corrections) = 'array' THEN s.corrections ELSE '[]'::jsonb END) AS n
LEFT JOIN LATERAL (SELECT x.version, x.editor FROM news_story_versions x WHERE x.story_id = s.id AND x.note = n->>'text' ORDER BY x.version DESC LIMIT 1) v ON true
WHERE char_length(btrim(coalesce(n->>'text', ''))) >= 5 AND (n->>'at') IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM corr_entries e WHERE e.subject_type = 'news_stories' AND e.subject_id = s.id::text AND e.origin = 'backfill:news_stories.corrections'
                  AND e.summary = left(btrim(n->>'text'), 1000) AND e.published_at = (n->>'at')::timestamptz);
