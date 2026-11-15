-- Approved briefings go out at send_after (the worker sends them); NULL = only when an admin presses "Send now".
ALTER TABLE briefings ADD COLUMN IF NOT EXISTS send_after timestamptz;
