-- Frontier AI & Models, corrections of 1 Dec 2026 (docs/OBSERVATORIES.md §31): the BASIS of a model's date, and the detail
-- of a stated training-compute fact.
--   announced_basis   'announcement' — the developer's first public announcement (newsroom, blog, release notes, the model
--                     card's own release date); 'repository_created' — the creation time of the official repository, a
--                     fallback shown as such ("repository created"). Never inferred: set with the date's source.
--   compute_detail    'training_compute' — the developer states the compute (FLOP, GPU-hours); 'hardware_only' — it states
--                     the hardware only (e.g. "3,800 GPUs"): shown as "partly stated", never counted as compute disclosed.
-- No AI. Rollback: ALTER TABLE aim_models DROP COLUMN announced_basis, DROP COLUMN compute_detail.
ALTER TABLE aim_models
  ADD COLUMN IF NOT EXISTS announced_basis text CHECK (announced_basis IS NULL OR announced_basis IN ('announcement','repository_created')),
  ADD COLUMN IF NOT EXISTS compute_detail  text CHECK (compute_detail IS NULL OR compute_detail IN ('training_compute','hardware_only'));
DO $$ BEGIN
  ALTER TABLE aim_models ADD CONSTRAINT aim_compute_detail_with_fact CHECK (compute_detail IS NULL OR compute_stated IS NOT NULL);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
