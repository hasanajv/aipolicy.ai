// The dedicated, clearly named account under which first-release approvals are recorded (owner decision of 1 Dec 2026:
// "Approvals are recorded under a dedicated, clearly named staff account (\"aipolicy first release — AI-checked\"),
// audit-logged, and reversible from the admin"). It cannot sign in (no password, inactive) and is of kind 'ai_check': the
// database lets it approve first-release items only (migration 359).
import type { Db } from '../../db.js';

export const FIRST_RELEASE_ACCOUNT = { email: 'first-release@aipolicy.invalid', name: 'aipolicy first release — AI-checked' } as const;

export async function aiCheckAccount(db: Pick<Db, 'query'>): Promise<{ id: string; name: string }> {
  const r = (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password, active, account_kind) VALUES ($1, $2, 'reviewer', '!', false, false, 'ai_check')
    ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, active = false, password_hash = '!', account_kind = 'ai_check' RETURNING id`, [FIRST_RELEASE_ACCOUNT.email, FIRST_RELEASE_ACCOUNT.name])).rows[0]!;
  return { id: r.id, name: FIRST_RELEASE_ACCOUNT.name };
}
