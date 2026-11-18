-- M1.12: unified review tasks, read view (brief §14.5; data-architecture.md §8.2; docs/REVIEW-TASKS.md).
--
-- rev_tasks mirrors the open items of every existing review queue, one row per item (or, for the Bias Registry, one
-- row per queue holding only a COUNT and a link: no report content, reference or date of a report is ever copied
-- here). Filled by the idempotent job "review-sync" (src/modules/review/sync.ts) with reconciliation (mirrored open
-- counts = native counts). Decisions are still taken in each module's own screen, to which every task links; an item
-- that leaves its native queue is marked resolved here. The native queues stay authoritative. Rollback: hide the page.
CREATE TABLE IF NOT EXISTS rev_tasks (
  id               bigserial PRIMARY KEY,
  queue            text NOT NULL,                     -- hub_proposal, incident_case, entity_duplicate, registry_reports, …
  dataset          text NOT NULL,                     -- ds_datasets id or module: law-and-standards, incident-map, entities, bias-registry, advisory, research-lab, news, weekly
  area             text NOT NULL,                     -- the admin area whose roles may see the task (admin/auth.ts AREAS)
  admin_only       boolean NOT NULL DEFAULT false,    -- visible to administrators only (e.g. Advisory independence holds)
  subject_type     text,
  subject_id       text,
  kind             text NOT NULL CHECK (kind IN ('new_record','update','editorial_review','held','candidate','duplicate','source_trust','triage','approval','independence')),
  title            text NOT NULL,
  item_count       integer NOT NULL DEFAULT 1 CHECK (item_count >= 0),   -- > 1 only for count-only tasks
  automation_class char(1) NOT NULL CHECK (automation_class IN ('A','B','C')),   -- brief §18
  priority         smallint NOT NULL DEFAULT 5 CHECK (priority BETWEEN 1 AND 9),   -- 1 = most urgent
  risk             text NOT NULL DEFAULT 'normal' CHECK (risk IN ('low','normal','high')),
  reasons          text[] NOT NULL DEFAULT '{}',
  state            text NOT NULL DEFAULT 'open' CHECK (state IN ('open','assigned','deferred','needs_evidence','resolved')),
  native_state     text,                              -- the queue's own state label, verbatim
  assignee         text,                              -- where the native queue records one
  link             text NOT NULL,                     -- the existing admin screen (hash route)
  opened_at        timestamptz,                       -- when the item entered its native queue (age)
  legacy_table     text NOT NULL,
  legacy_id        text NOT NULL,
  content_hash     text NOT NULL,
  first_seen_at    timestamptz NOT NULL DEFAULT now(),
  synced_at        timestamptz NOT NULL DEFAULT now(),
  resolved_at      timestamptz,
  UNIQUE (legacy_table, legacy_id)
);
CREATE INDEX IF NOT EXISTS rev_tasks_queue_idx ON rev_tasks (state, priority, opened_at);
CREATE INDEX IF NOT EXISTS rev_tasks_area_idx ON rev_tasks (area, state);
