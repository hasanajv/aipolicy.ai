-- Source registry: when a source's licence was checked, and where that check is recorded (implementation-status
-- "record checked licences in the source registry"; docs/SOURCE-REGISTRY.md §11).
--
-- The licences an engineer checked were written in the code (code-sources.ts `licence`, the observatory modules'
-- sources.ts notes, the observatory docs) but, for sources registered from a connector table (e.g. `uk-ico`, a newsroom
-- row), never reached src_sources.licence — and src_sources.licence decides the short-quotation limit
-- (modules/observatory/licence.ts, aip_open_reuse_licence, migration 142). The sources-sync now records them
-- (modules/sources/checked-licences.ts and code-sources.ts); these two columns say when and from what.
--
--   licence_checked_on  the date the licence statement was read on the publisher's site (NULL = no check recorded)
--   licence_basis       where the recorded value comes from: 'code: <file>' (written in code, applied by the sync),
--                       'person' (set in the registry by a person: the sync never overwrites it), or NULL (legacy value)
--
-- Additive and idempotent; no row is changed here (the next sources-sync fills them). Rollback: drop both columns.
ALTER TABLE src_sources ADD COLUMN IF NOT EXISTS licence_checked_on date;
ALTER TABLE src_sources ADD COLUMN IF NOT EXISTS licence_basis text;
