// GET /v1/features — the runtime source of "Everything visible is Live" (owner decision 1 Dec 2026; CLAUDE.md rule 1).
//
// The website and the app decide at build time what they show (site/src/content/features.json). This endpoint says, at
// run time, whether each feature's prerequisites exist on THIS server, so that the owner (docs/ACTIVATION-CHECKLIST.md),
// the admin panel and the app can see what may be switched on. It never switches anything on by itself.
//
// Prerequisites read from the running configuration: AI (a provider configured, AI_ENABLED, not paused in the admin
// panel), payments (a usable Stripe key, commerce/stripe.ts), e-mail (SMTP_URL). Prerequisites only a person can declare
// (a registry operator, a review method and a responsible person, an approved and launched study, an alerts operator,
// production hosting, a first published research report) are read from FEATURE_<NAME>=1 environment variables, set by the owner when they exist.
// Public, cacheable, nothing personal and no secret: booleans only.
import { Hono } from 'hono';
import type { Deps, Env } from '../app.js';
import { readAiControl } from '../ai/control.js';
import { commerceConfigFromEnv, paymentsStatus } from '../commerce/stripe.js';

/** Each feature of site/src/content/features.json with the prerequisites it needs (keep the two lists in step). */
export const FEATURE_NEEDS: Record<string, readonly Prerequisite[]> = {
  ask: ['ai', 'payments'],
  biasReporting: ['registryOperator', 'hosting'],
  aiWriting: ['ai'],
  subscriptions: ['payments'],
  monthlySignup: ['email'],
  accounts: ['email'],
  alerts: ['email', 'alertsOperator'],
  advisoryReviews: ['reviewMethod', 'responsiblePerson'],
  researchLab: ['ethicsApproval', 'launchedStudy'],
  researchReports: ['firstReport'],
};
export type Prerequisite = 'ai' | 'payments' | 'email' | 'registryOperator' | 'hosting' | 'alertsOperator' | 'reviewMethod' | 'responsiblePerson' | 'ethicsApproval' | 'launchedStudy' | 'firstReport';
const DECLARED: Record<Exclude<Prerequisite, 'ai' | 'payments' | 'email'>, string> = {
  registryOperator: 'FEATURE_REGISTRY_OPERATOR', hosting: 'FEATURE_HOSTING', alertsOperator: 'FEATURE_ALERTS_OPERATOR',
  reviewMethod: 'FEATURE_REVIEW_METHOD', responsiblePerson: 'FEATURE_RESPONSIBLE_PERSON', ethicsApproval: 'FEATURE_ETHICS_APPROVAL', launchedStudy: 'FEATURE_LAUNCHED_STUDY', firstReport: 'FEATURE_FIRST_REPORT',
};

export async function prerequisites(deps: Deps, env: NodeJS.ProcessEnv = process.env): Promise<Record<Prerequisite, boolean>> {
  const status = deps.ai?.status();
  const aiConfigured = !!status?.enabled && status.providers.some((p) => p.configured);
  const aiOn = aiConfigured && deps.cfg.ai.enabled && !(await readAiControl(deps.db, !!deps.cfg.ai.startPaused)).paused;
  const declared = Object.fromEntries(Object.entries(DECLARED).map(([k, v]) => [k, env[v] === '1'])) as Record<keyof typeof DECLARED, boolean>;
  return { ai: aiOn, payments: paymentsStatus(deps.commerce ?? commerceConfigFromEnv(env)).ready, email: !!deps.cfg.mail.smtpUrl, ...declared };
}

export function featureRoutes(deps: Deps) {
  const app = new Hono<Env>();
  app.get('/', async (c) => {
    const have = await prerequisites(deps);
    const features = Object.fromEntries(Object.entries(FEATURE_NEEDS).map(([k, needs]) => [k, { ready: needs.every((n) => have[n]), needs: Object.fromEntries(needs.map((n) => [n, have[n]])) }]));
    c.header('Cache-Control', 'public, max-age=60');
    return c.json({ note: 'ready = every prerequisite exists on this server. A feature is shown publicly only once it is also switched on in the site build (site/src/content/features.json).', prerequisites: have, features });
  });
  return app;
}
