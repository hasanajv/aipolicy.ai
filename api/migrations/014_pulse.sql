-- Registry pulse: a fortnightly public snapshot of a few headline figures (report page and app).
-- Snapshots are kept, so each published figure stays exactly as it was shown.
CREATE TABLE IF NOT EXISTS registry_pulse (
  id            bigserial PRIMARY KEY,
  period_start  date NOT NULL,
  period_end    date NOT NULL,
  data          jsonb NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  created_by    text NOT NULL DEFAULT 'schedule'
);
CREATE INDEX IF NOT EXISTS registry_pulse_created_idx ON registry_pulse (created_at DESC);
