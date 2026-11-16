-- Experiments Lab: soft and full launch, amendments, announcements and study invitations.
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS phase text CHECK (phase IN ('soft','full'));
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS announce jsonb NOT NULL DEFAULT '{}';      -- { email, banner, news } chosen at full launch
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS protocol_version integer NOT NULL DEFAULT 1;
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS soft_launched_at timestamptz;
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS full_launched_at timestamptz;
UPDATE experiments SET phase = 'full', full_launched_at = launched_at WHERE launched_at IS NOT NULL AND phase IS NULL;

ALTER TABLE experiment_responses ADD COLUMN IF NOT EXISTS pilot boolean NOT NULL DEFAULT false;            -- answered during the soft launch
ALTER TABLE experiment_responses ADD COLUMN IF NOT EXISTS protocol_version integer NOT NULL DEFAULT 1;

-- Changes after approval: each is a new protocol version with its reason, kept and shown publicly.
CREATE TABLE IF NOT EXISTS experiment_amendments (
  id             bigserial PRIMARY KEY,
  experiment_id  uuid NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
  version        integer NOT NULL,
  reason         text NOT NULL,
  fingerprint    text NOT NULL,
  previous       jsonb NOT NULL,            -- the protocol before this change
  changed        text[] NOT NULL DEFAULT '{}',
  amended_by     text NOT NULL,
  at             timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS experiment_amendments_exp_idx ON experiment_amendments (experiment_id, version);

-- One e-mail invitation per study to newsletter subscribers, sent by the worker in batches.
CREATE TABLE IF NOT EXISTS experiment_invitations (
  experiment_id  uuid PRIMARY KEY REFERENCES experiments(id) ON DELETE CASCADE,
  status         text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sending','sent','failed')),
  recipients     integer NOT NULL DEFAULT 0,
  failures       integer NOT NULL DEFAULT 0,
  created_by     text NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  finished_at    timestamptz
);
CREATE TABLE IF NOT EXISTS experiment_invite_deliveries (
  experiment_id    uuid NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
  subscription_id  bigint NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  status           text NOT NULL CHECK (status IN ('sent','failed')),
  error            text,
  at               timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (experiment_id, subscription_id)
);
-- Subscribers can keep the newsletter but stop study invitations.
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS study_invites boolean NOT NULL DEFAULT true;
