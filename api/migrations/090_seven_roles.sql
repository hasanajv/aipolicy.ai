-- M6.6 — the seven roles of brief §14.7. Additive only; no account changes role here.
--
--   * Two new stored roles join the five existing ones: 'researcher' (Researcher: Research Lab and the independence
--     register, no Registry cases) and 'reviewer' (Read-only reviewer). Mapping of the existing roles onto the brief:
--     super_admin → Super Administrator (the owner's account stays Super Administrator), admin → Administrator,
--     analyst → Research Analyst, editor → Editor, advisor → Advisor. Nobody gains or loses access.
--   * The rights of each role are a table in code (api/src/admin/permissions.ts: role → capability), reviewed and
--     tested with the code; the database holds only who has which role. Role changes are written to admin_audit by
--     the panel (Super Administrators only) and by the command line (npm run admin:role).
ALTER TABLE staff_users DROP CONSTRAINT IF EXISTS staff_users_role_check;
ALTER TABLE staff_users ADD CONSTRAINT staff_users_role_check
  CHECK (role IN ('super_admin','admin','analyst','editor','researcher','advisor','reviewer'));
