-- Registry: what staff type on a case (internal notes, the reason for holding or declining a report) can name people,
-- so it is encrypted by the application like the report's own text (AES-256-GCM, bound to the report and the field).
-- System-written lines ("assigned to …", "duplicate of AIP-…", "verification: a → b") stay in the plain column.
ALTER TABLE report_events ADD COLUMN IF NOT EXISTS rationale_enc bytea;
