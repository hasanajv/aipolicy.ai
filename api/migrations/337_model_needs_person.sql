-- Frontier AI & Models, Fable re-check of 1 Dec 2026 (docs/OBSERVATORIES.md §31): a question a person must decide about a
-- model candidate, with the verifier's note (internal; never public). The collector and the backfill never decide it: the
-- admin checklist shows it as a warning until a person has decided and cleared it. Same field as the Safety observatory's
-- frameworks (safety-frameworks needs_person).
-- No AI. Rollback: ALTER TABLE aim_models DROP COLUMN needs_person.
ALTER TABLE aim_models ADD COLUMN IF NOT EXISTS needs_person text CHECK (needs_person IS NULL OR length(needs_person) <= 1200);
