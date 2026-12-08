// GET /v1/features — the runtime source of "Everything visible is Live" (owner decision 1 Dec 2026; CLAUDE.md rule 1).
//
// The website and the app decide at build time what they show (site/src/content/features.json). This endpoint says, at
// run time, whether each feature's prerequisites exist on THIS server, so that the owner (docs/ACTIVATION-CHECKLIST.md),
// the admin panel and the app can see what may be switched on. It never switches anything on by itself.
// Feature profiles (owner decision 1 Dec 2026, "Launch configuration"): the launch build shows the launch features in
// present tense; on the launch day their prerequisites are switched on here, on the server, the same day. Where one is
// missing at run time the page shows the feature's own operational message (docs/ACTIVATION-CHECKLIST.md).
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
  // an owner decision, not a server prerequisite (2 Dec 2026): the Pricing page is hidden in every profile until the owner
  // switches it on again in site/src/content/features.json; subscriptions themselves still follow 'payments'
  pricingPage: [],
  monthlySignup: ['email'],
  accounts: ['email'],
  alerts: ['email', 'alertsOperator'],
  advisoryReviews: ['reviewMethod', 'responsiblePerson'],
  researchLab: ['ethicsApproval', 'launchedStudy'],
  researchReports: ['firstReport'],
  // data-driven on the site: shown by itself once site/src/content/press-coverage.json has an entry ("onWhenData")
  pressCoverage: ['firstCoverage'],
  // data-driven on the site (site/src/content/law-provisions-history-live.json, written by the data-release step
  // text-versions-import); the API's own switch lpm_settings.public_api_history decides whether its routes answer
  provisionHistory: [],
  // data-driven on the site (site/src/content/state-duties-live.json, written by the data-release step
  // state-duties-first-release once a first release is approved); the API's own switch sd_settings.public_api decides
  // whether its routes answer
  stateDuties: [],
  // data-driven on the site (site/src/content/where-to-turn-live.json, written by jobs/where-to-turn-live.ts once the go-live
  // threshold is met: since 8 Dec 2026 the owner's bar of decision 14, 50 routes, 10 sources, 5 jurisdictions); ds_datasets.public decides whether its routes are listed
  whereToTurn: [],
  // data-driven on the site (site/src/content/commitments-tracker-live.json, written by jobs/commitments-tracker-live.ts once
  // every promise of the 2023 and 2024 commitments is recorded and checked); ds_datasets.public decides the listing
  commitmentsTracker: [],
  // data-driven on the site (site/src/content/public-procurement-live.json, written by jobs/public-procurement-live.ts once
  // one jurisdiction is complete for 2024-2026 with checked records and its search rules published); ds_datasets.public decides the listing
  publicProcurement: [],
  // Phase 6: data-driven on the site (site/src/content/accountability-index-live.json, once the first edition is published with the owner's OK)
  accountabilityIndex: [],
  // Phase 9 A: data-driven on the site (site/src/content/office-lookup-live.json, written by `npm run office-lookup:live` once
  // 10 countries have both indexed offices and checked Where to turn routes and every automatic name merge is checked)
  officeLookup: [],
  // Phase 9 B: charts others can embed; on since 8 Dec 2026 (owner decision 2: CC BY 4.0), no server prerequisite
  chartEmbeds: [],
  // Phase 10: Bills step by step, Compare proposals and the debate pages are data-driven on the site (each shown once its
  // records pass their check); owner decisions, not server prerequisites
  billsStepByStep: [],
  compareProposals: [],
  debatePages: [],
  // Phase 8 A2: risk profiles are shown by themselves once a profile passes its link check (rp_link_checks)
  riskProfiles: [],
};
export type Prerequisite = 'ai' | 'payments' | 'email' | 'registryOperator' | 'hosting' | 'alertsOperator' | 'reviewMethod' | 'responsiblePerson' | 'ethicsApproval' | 'launchedStudy' | 'firstReport' | 'firstCoverage';
const DECLARED: Record<Exclude<Prerequisite, 'ai' | 'payments' | 'email'>, string> = {
  registryOperator: 'FEATURE_REGISTRY_OPERATOR', hosting: 'FEATURE_HOSTING', alertsOperator: 'FEATURE_ALERTS_OPERATOR',
  reviewMethod: 'FEATURE_REVIEW_METHOD', responsiblePerson: 'FEATURE_RESPONSIBLE_PERSON', ethicsApproval: 'FEATURE_ETHICS_APPROVAL', launchedStudy: 'FEATURE_LAUNCHED_STUDY', firstReport: 'FEATURE_FIRST_REPORT', firstCoverage: 'FEATURE_FIRST_COVERAGE',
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
    return c.json({ note: 'ready = every prerequisite exists on this server. A feature is shown publicly only once it is also switched on in the site build (site/src/content/features.json: feature profile launch or prelaunch, PUBLIC_FEATURE_PROFILE). A launch build shows its features; this endpoint is the runtime truth of whether each can operate.', prerequisites: have, features });
  });
  return app;
}
