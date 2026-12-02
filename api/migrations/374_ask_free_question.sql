-- Ask aipolicy: one free question per free account (owner decision of 2 Dec 2026, docs/architecture/DECISIONS.md;
-- docs/RESEARCH-ASSISTANT.md §8a). Amends the 30 Nov decision (paying subscribers only).
--
--   ask_free_questions   ONE row per reader account that has used (or is using) its free question: the claim is made
--                        before the AI call ('claimed') and becomes 'answered' when the answer is delivered; a claim whose
--                        answer could not be produced is deleted again, so the reader keeps the free question. The day
--                        (UTC) is kept for the daily overall cap on free questions (settings 'ask.free_questions').
--   ask_requests.free    marks an answered request that was a free question (the Cost Control Centre reports them apart).
--
-- PRIVACY: as for migration 299, no question text, answer, filter or address is stored. An account appears by its id
-- only (the admin page shows counts, never accounts). Deleting the account deletes its row (ON DELETE CASCADE).
-- The money is NOT here: a free answer is charged to the operational ledger (share "manual") by the AI gateway.
-- Rollback: DROP TABLE ask_free_questions; ALTER TABLE ask_requests DROP COLUMN free; DELETE FROM settings WHERE key = 'ask.free_questions'.

CREATE TABLE IF NOT EXISTS ask_free_questions (
  account_id  uuid PRIMARY KEY REFERENCES reader_users(id) ON DELETE CASCADE,
  at          timestamptz NOT NULL DEFAULT now(),
  day         date NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')::date,
  channel     text NOT NULL CHECK (channel IN ('research', 'hub')),
  state       text NOT NULL DEFAULT 'claimed' CHECK (state IN ('claimed', 'answered')),
  cost_usd    numeric(12,6) NOT NULL DEFAULT 0 CHECK (cost_usd >= 0)
);
CREATE INDEX IF NOT EXISTS ask_free_questions_day_idx ON ask_free_questions (day);

ALTER TABLE ask_requests ADD COLUMN IF NOT EXISTS free boolean NOT NULL DEFAULT false;

-- The daily overall cap (Super Administrator setting; Cost Control Centre → Ask aipolicy usage). The default of 13 a day
-- is derived in api/src/modules/research-assistant/free.ts (DEFAULT_FREE_DAILY_CAP) and docs/COST-CONTROLS.md §4a.
INSERT INTO settings (key, value, updated_by) VALUES ('ask.free_questions', '{"dailyCap": 13}'::jsonb, 'migration 374 (owner, 2 Dec 2026)')
ON CONFLICT (key) DO NOTHING;
