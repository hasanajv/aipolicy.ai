-- aipolicy 2.0, Phase 1 (brief Part VII 7.8–7.9): the Finance Administrator role. Additive: no account changes role.
-- Financial settings (budgets, thresholds, per-user limit, model prices and assignments, fixed costs, the global AI
-- switches) may be changed only by a Super Administrator, an Administrator (the brief's Platform Administrator) or a
-- Finance Administrator (api/src/admin/permissions.ts, capability finance:edit). Every change is in the activity log.
ALTER TABLE staff_users DROP CONSTRAINT IF EXISTS staff_users_role_check;
ALTER TABLE staff_users ADD CONSTRAINT staff_users_role_check
  CHECK (role IN ('super_admin','admin','analyst','editor','researcher','advisor','reviewer','finance_admin'));
