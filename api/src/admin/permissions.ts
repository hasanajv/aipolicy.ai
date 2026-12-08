// M6.6 — the seven-role permission matrix (brief §14.7), in ONE table.
//
//   * ROLE_CAPABILITIES (role → capabilities) is the only place where rights are granted. Everything else is derived
//     from it: the area map (AREAS in auth.ts, used by the existing guards and by the admin menu), the read-only
//     matrix on the Team & roles page (GET /admin/api/roles) and the route guard below.
//   * ROUTE_CAPABILITIES (admin route → capability) says which capability every admin route needs: `read` for GET/HEAD,
//     `write` for everything else. `enforceRouteCapabilities` runs on EVERY admin request after sign-in and refuses a
//     route that has no row (deny by default); the route inventory test (test/admin-routes.test.ts) fails for a route
//     without a row and proves the guard for every route × every role.
//   * Least privilege: a capability not listed for a role is refused. The two new roles (Researcher, Read-only
//     reviewer) start with the minimum the brief gives them; the read-only reviewer holds no write capability at all.
//   * Mapping of the stored roles (no account changed role in the migration; nobody gained or lost access):
//       super_admin → Super Administrator (the owner, Valon Hasanaj), admin → Administrator,
//       analyst → Research Analyst, editor → Editor, advisor → Advisor; new: researcher → Researcher,
//       reviewer → Read-only reviewer.
//   * Role changes are made only by a Super Administrator (`team:assign_roles`) and are always written to the activity
//     log (admin/routes.ts /team, the CLI admin:role). An Administrator may add a person only as a Read-only reviewer.
//
// Why a table in code and not in the database: the matrix is reviewed and tested with the code, and nobody can grant
// themselves a right with a database write that bypasses the activity log. Assignments (who has which role) are data
// (staff_users.role); the rights of a role are code.
import type { MiddlewareHandler } from 'hono';

/** Stored roles (staff_users.role). */
export type Role = 'super_admin' | 'admin' | 'analyst' | 'editor' | 'researcher' | 'advisor' | 'reviewer' | 'finance_admin';
// aipolicy 2.0 Phase 1 (migration 278): Finance Administrator, for the Cost Control Centre (brief Part VII 7.8–7.9).
export const ROLES: readonly Role[] = ['super_admin', 'admin', 'analyst', 'editor', 'researcher', 'advisor', 'reviewer', 'finance_admin'];

/** The brief's names for the stored roles, with what each may do in plain words (shown on the Team & roles page). */
export const ROLE_INFO: Record<Role, { label: string; brief: string; help: string }> = {
  super_admin: { label: 'Super Administrator', brief: 'Super Administrator', help: 'Everything an Administrator can do, plus the system owner’s tools: assigning roles, write-only secrets, restricted settings, other Super Administrators’ accounts, every staff session, anchoring the activity log.' },
  admin: { label: 'Administrator', brief: 'Platform Administrator', help: 'Every area, the team (without assigning roles), the activity log, automation and the configuration centre (without secrets and restricted settings).' },
  analyst: { label: 'Research Analyst', brief: 'Research Analyst', help: 'Bias Registry cases and the Incident Map, Research Lab, research outputs and research data, the independence register, sources and datasets, general enquiries.' },
  editor: { label: 'Editor', brief: 'Editor', help: 'Law & Standards (Intelligence Hub), aipolicy News, aipolicy Monthly (editions; research outputs are in Research) and its subscribers, Audience, sources and datasets, general enquiries.' },
  researcher: { label: 'Researcher', brief: 'Researcher', help: 'Research Lab studies and their data, research outputs, the independence register, and the approval of Governance Implementation indicators. No Bias Registry cases, no Advisory.' },
  advisor: { label: 'Advisor', brief: 'Advisor', help: 'Advisory engagements and client enquiries. Never sees Registry reports or unpublished research (the firewall).' },
  finance_admin: { label: 'Finance Administrator', brief: 'Finance Administrator', help: 'The Cost Control Centre: the AI cost ledgers, budgets and thresholds, the Ask aipolicy allowance, model prices and assignments, fixed platform costs and the global AI switches (every change in the activity log). Commerce: catalogue drafts, subscriptions, customers and deals, licences, invoices, customer API keys and revenue (prices and publishing stay with the Super Administrator). System health, read-only. No records or cases; subscribers appear under a pseudonym.' },
  reviewer: { label: 'Read-only reviewer', brief: 'Read-only reviewer', help: 'Reads published and queued work in Law & Standards, the Incident Map, News, aipolicy Monthly, observatories, sources, datasets and jobs. Cannot change anything; no Registry cases, research data, Advisory, subscribers or enquiries.' },
};

/** Areas of the admin panel. Each has a `view` and an `edit` capability (`<area>:view`, `<area>:edit`). */
export const AREA_KEYS = ['dashboard', 'audience', 'reports', 'incidents', 'experiments', 'research', 'firewall', 'hub', 'news', 'advisory', 'enquiries',
  'newsletter', 'subscribers', 'datasets', 'observatories', 'sources', 'coverage', 'team', 'automation', 'jobs', 'health', 'activity', 'security', 'config', 'finance', 'commerce'] as const;
export type Area = (typeof AREA_KEYS)[number];

export const AREA_LABEL: Record<Area, string> = {
  dashboard: 'Home and the review list', audience: 'Audience', reports: 'Bias Registry cases (decrypted text, messages, coding)', incidents: 'AI Incident Map',
  experiments: 'Research Lab and research outputs', research: 'Registry research exports (k-anonymous)', firewall: 'Independence register (firewall)', hub: 'Law & Standards, Algorithm Register (Intelligence Hub)',
  news: 'aipolicy News', advisory: 'Advisory engagements', enquiries: 'Contact enquiries', newsletter: 'aipolicy Monthly editions', subscribers: 'aipolicy Monthly subscribers (e-mail addresses)',
  datasets: 'Dataset metadata and data quality', observatories: 'Observatories (Enforcement & Litigation, …)', sources: 'Source registry, entities, evidence',
  coverage: 'Coverage matrix and population report (M4.11)',
  team: 'Team (accounts, resets, sessions)', automation: 'AI & automation settings', jobs: 'Automation control centre (jobs)', health: 'System health and alerts (M6.8)', activity: 'Activity log (read, verify the chain)',
  security: 'Security tools (every session, sign everyone out, anchor)', config: 'Configuration centre (typed settings)',
  finance: 'Cost Control Centre (AI cost ledgers, budgets, model catalogue, fixed costs, global AI switches)',
  commerce: 'Commerce (catalogue, subscriptions, customers and deals, licences, invoices, customer API keys, revenue)',
};

/** Capabilities that are not a plain area view/edit. */
export const SPECIAL = {
  'team:assign_roles': 'Assign or change a role (any role), incl. adding a person with a role other than Read-only reviewer',
  'config:restricted': 'Change restricted settings (retention, security notifications)',
  'config:secrets': 'Set, clear and rotate write-only secrets',
  'observatories:approve_indicators': 'Approve or withdraw a Governance Implementation indicator (researchers): the decision is recorded with person, date and methodology reference',
  'ai:switch_on': 'Switch AI on (unpause), typing "switch AI on" as confirmation; every Administrator can pause (owner, 30 Nov 2026)',
  'automation:confirm_cost_increase': 'Confirm a schedule change that runs something more often or costs more, and turn the monthly cycle schedule on (aipolicy 2.0 Phase 4; Administrators propose)',
  'commerce:publish': 'The owner’s commercial decisions: set a price, publish or retire a product, authorise a trial, the grace period and premium API endpoints, licence access before payment (aipolicy 2.0 Phase 6)',
} as const;
export type Capability = `${Area}:view` | `${Area}:edit` | keyof typeof SPECIAL;

const both = (...areas: Area[]): Capability[] => areas.flatMap((a) => [`${a}:view`, `${a}:edit`] as Capability[]);
const view = (...areas: Area[]): Capability[] => areas.map((a) => `${a}:view` as Capability);

// The stored roles' areas on 18 Nov 2026 (auth.ts AREAS before M6.6), so nobody gains or loses access:
//   admin: every area except security; analyst: reports (+ Incident Map), experiments, research, firewall, enquiries,
//   datasets, observatories, sources, jobs; editor: audience, hub, news, enquiries, newsletter (+ subscribers),
//   datasets, observatories, sources, jobs; advisor: advisory, enquiries. Everyone: dashboard.
// Jobs: analysts and editors read the jobs of their own areas; controls were admin-only inside admin/jobs.ts and are
// now the capability jobs:edit (admins). Config is new (admins; secrets and restricted settings: super admins).
const ADMIN: Capability[] = both('dashboard', 'audience', 'reports', 'incidents', 'experiments', 'research', 'firewall', 'hub', 'news', 'advisory', 'enquiries',
  'newsletter', 'subscribers', 'datasets', 'observatories', 'sources', 'coverage', 'team', 'automation', 'jobs', 'health', 'activity', 'config', 'finance');

/** THE permission table: role → capabilities. */
export const ROLE_CAPABILITIES: Record<Role, readonly Capability[]> = {
  // aipolicy 2.0 Phase 6: commerce (revenue, customers, payments) is the Super Administrator's and the Finance
  // Administrator's only (task brief: "Finance Administrator + Super Administrator access"); prices and publishing are the owner's.
  super_admin: [...ADMIN, ...both('security', 'commerce'), 'team:assign_roles', 'config:restricted', 'config:secrets', 'observatories:approve_indicators', 'ai:switch_on', 'automation:confirm_cost_increase', 'commerce:publish'],
  admin: ADMIN,
  analyst: [...both('dashboard', 'reports', 'incidents', 'experiments', 'research', 'firewall', 'enquiries', 'datasets', 'observatories', 'sources'), ...view('jobs')],
  editor: [...both('dashboard', 'audience', 'hub', 'news', 'enquiries', 'newsletter', 'subscribers', 'datasets', 'observatories', 'sources'), ...view('jobs')],
  researcher: [...both('dashboard', 'experiments', 'firewall'), 'observatories:approve_indicators'],   // M3.25: researchers approve Governance indicators
  advisor: both('dashboard', 'advisory', 'enquiries'),
  // Read-only: view only; the review list too (it is filtered to these areas). No write capability at all.
  reviewer: view('dashboard', 'incidents', 'hub', 'news', 'newsletter', 'datasets', 'observatories', 'sources', 'jobs'),
  // Financial settings only (brief 7.8): Super Administrators and Administrators (Platform Administrator) hold finance too.
  finance_admin: [...both('dashboard', 'finance', 'commerce'), ...view('health')],
};

export const ALL_CAPABILITIES: Capability[] = [...AREA_KEYS.flatMap((a) => [`${a}:view`, `${a}:edit`] as Capability[]), ...(Object.keys(SPECIAL) as Capability[])];

const GRANTS = new Map<Role, Set<Capability>>(ROLES.map((r) => [r, new Set(ROLE_CAPABILITIES[r])]));
/** Whether a stored role holds a capability. Unknown roles hold nothing. */
export const can = (role: string, cap: Capability) => GRANTS.get(role as Role)?.has(cap) ?? false;
export const capabilitiesOf = (role: string): Capability[] => [...(GRANTS.get(role as Role) ?? [])];
/** Roles that may open an area (they hold `<area>:view`): the derived area map. */
export const rolesWith = (cap: Capability): Role[] => ROLES.filter((r) => can(r, cap));

/** Roles an Administrator without `team:assign_roles` may give a NEW person (least privilege). */
export const UNPRIVILEGED_ROLE: Role = 'reviewer';

// ------------------------------------------------------------------ route → capability
/** A route's guard: 'public' (signing in/out), 'session' (own account: any signed-in person), or capabilities. */
export type RouteGuard = 'public' | 'session' | { read: Capability; write: Capability };
const rw = (area: Area): RouteGuard => ({ read: `${area}:view`, write: `${area}:edit` });

/** Path below /admin/api → guard. The first matching row wins. A route with no row is refused for everyone. */
export const ROUTE_CAPABILITIES: [RegExp, RouteGuard][] = [
  [/^\/auth\/(login|login\/code|login\/recovery|logout)$/, 'public'],   // signing in (password, code, recovery code) and out
  [/^\/auth\//, 'session'],                             // own account (password, two-step, recovery codes, own sessions)
  [/^\/(dashboard|meta)$/, rw('dashboard')],
  [/^\/dashboard\/actions$/, rw('dashboard')],
  [/^\/dashboard\/(today|platform)$/, rw('dashboard')],   // Home "Today" and the platform map (25 Nov 2026): each part filtered by capability inside
  [/^\/app-releases(\/|$)/, rw('config')],              // the downloadable aipolicy app: versions, upload, make current (owner and administrators)          // M6.1 the prioritised action queue (each entry filtered by capability inside)
  [/^\/system-health(\/|$)/, rw('health')],             // M6.8 system health; running the checks now = health:edit
  [/^\/workspaces\/[^/]+\/update-run$/, { read: 'datasets:view', write: 'automation:edit' }],   // an update of ONE database on demand (25 Nov 2026): who may start updates
  [/^\/workspaces(\/|$)/, rw('datasets')],               // M6.3 dataset workspaces (read-only); each dataset also needs its own area's view inside
  [/^\/source-health(\/|$)/, rw('sources')],             // M6.4 source health dashboard (read-only)
  [/^\/grouping\/counts$/, rw('dashboard')],           // Phase 1 (7 Dec 2026): menu record counts per dataset of the 8 + 4 grouping (counts only, read-only)
  [/^\/search(\/|$)/, rw('dashboard')],                  // M6.5 universal admin search: scopes filtered by capability inside; saving a search = dashboard:edit
  [/^\/corrections(\/|$)/, rw('dashboard')],            // M7.5 corrections and organisation responses: limited inside to the datasets of the person's areas (view to read, the area's edit to decide)
  [/^\/review(\/|$)/, rw('dashboard')],                 // M1.12 review list, M6.2 decisions: filtered to the person's areas inside; decide/assign/defer/sync = edit, then the dataset's own route decides
  [/^\/experiments(\/|$)/, rw('experiments')],
  [/^\/research-outputs(\/|$)/, rw('experiments')],   // M7.3 research outputs and their links to Evaluation records (moved from the Weekly area)
  [/^\/intel(\/|$)/, rw('hub')],                        // Law & Standards, verification, law review, monthly run, Algorithm Register
  [/^\/law-provisions(\/|$)/, rw('hub')],               // AI Law Provision Matrix: cell review = hub:edit; import: administrators; the public API switch: Super Administrator (checked in the route)
  [/^\/state-duties(\/|$)/, rw('hub')],                 // Duties on the state (S3): review = hub:edit; import: administrators; the public API switch: Super Administrator (checked in the route)
  [/^\/incidents(\/|$)/, rw('incidents')],              // AI Incident Map
  [/^\/assignees$/, { read: 'reports:view', write: 'reports:edit' }],
  [/^\/(reports|reports\.xlsx|inbox)(\/|$)/, rw('reports')],
  [/^\/engagements(\/|$)/, rw('advisory')],
  [/^\/firewall(\/|$)/, rw('firewall')],
  [/^\/automation(\/|$)/, rw('automation')],
  [/^\/monthly-update(\/|$)/, rw('automation')],          // the owner's "Run monthly update": Super Administrators and Administrators (start/cancel = automation:edit)
  [/^\/agents(\/|$)/, rw('automation')],                 // aipolicy 2.0 WP4.4 Agent Management centre: switching an agent on and model changes need ai:switch_on (Super Administrator, checked in the route); switching off = automation:edit
  [/^\/update-approvals(\/|$)/, rw('dashboard')],        // aipolicy 2.0 WP4.4 Update Approval Centre: each list and each decision goes through the queue's own route and capability
  [/^\/commerce(\/|$)/, rw('commerce')],                  // aipolicy 2.0 Phase 6 commerce: Finance and Super Administrators; prices, publishing, trials, settings: commerce:publish (checked in the route)
  [/^\/cost-control(\/|$)/, rw('finance')],                // aipolicy 2.0 Cost Control Centre: changes = finance:edit (Super, Platform and Finance Administrators)
  [/^\/jobs(\/|$)/, rw('jobs')],                        // M4.2 automation control centre: controls = jobs:edit
  [/^\/audience$/, rw('audience')],
  [/^\/readers$/, rw('audience')],                       // reader accounts: counts only, read-only (finishing package item 6, 24 Nov 2026)
  [/^\/news(\/|$)/, rw('news')],
  [/^\/newsletter(\/|$)/, rw('newsletter')],
  [/^\/(subscribers|subscribers\.csv)(\/|$)/, rw('subscribers')],
  [/^\/research(\/|$)/, rw('research')],
  [/^\/enquiries(\/|$)/, rw('enquiries')],
  [/^\/roles$/, rw('team')],                            // M6.6 the matrix, read-only
  [/^\/team(\/|$)/, rw('team')],                        // role changes additionally need team:assign_roles (checked in the route)
  [/^\/activity(\/|$)/, rw('activity')],                // the log; verifying the chain = activity:edit
  [/^\/security\//, rw('security')],                    // Super Administrator only
  [/^\/config\/secrets(\/|$)/, { read: 'config:view', write: 'config:secrets' }],   // M6.7 write-only secrets
  [/^\/config(\/|$)/, rw('config')],                    // M6.7 typed settings (restricted ones: config:restricted, checked in the route)
  [/^\/api-access(\/|$)/, rw('config')],                // M8.4 public API keys and usage analytics: administrators
  [/^\/datasets(\/|$)/, rw('datasets')],
  [/^\/sources(\/|$)/, rw('sources')],                  // incl. M4.10 suggested sources (decisions: administrators, checked in the route)
  [/^\/coverage(\/|$)/, rw('coverage')],               // M4.11 coverage matrix and population report: administrators only
  [/^\/entities(\/|$)/, rw('sources')],
  [/^\/duplicates(\/|$)/, rw('sources')],                // M4.9 duplicate review: pairs limited to the person's datasets; deciding needs that dataset's edit right
  [/^\/relationships(\/|$)/, rw('sources')],            // M5.1 relationship review list: limited to records of the person's areas; deciding needs the edit right of both areas; batches low-risk only
  [/^\/intel-observatories(\/|$)/, rw('observatories')],   // aipolicy 2.0 Pillar 2: the six intelligence observatories; risk-evidence decisions need observatories:edit
  [/^\/analysis(\/|$)/, rw('sources')],                // aipolicy 2.0 Analysis engine: outputs and coverage; recompute and settings: administrators; switches and methodology approval: Super Administrator (checked in the route)
  [/^\/knowledge(\/|$)/, rw('sources')],               // aipolicy 2.0 Knowledge Engine: figures, cross-database duplicates (deciding needs the edit right of both databases), run now: administrators
  [/^\/register-systems(\/|$)/, rw('hub')],              // M2.8 canonical Register systems (admin only; recomputing now: administrators)
  [/^\/evidence(\/|$)/, rw('sources')],
  [/^\/changes(\/|$)/, rw('sources')],                  // M4.8 change detection: suggestions limited to the person's datasets inside; run now: administrators
  [/^\/observatories(\/|$)/, rw('observatories')],
  [/^\/accountability-index(\/|$)/, rw('experiments')],
  [/^\/office-lookup(\/|$)/, rw('hub')],   // Phase 9: the office lookup (institutions, merges, coverage notes, letter templates) and chart embed loads   // Phase 6: Research → Index (the aipolicy AI Accountability Index); publishing and withholding: the owner (checked in the route)
  [/^\/where-to-turn(\/|$)/, rw('observatories')],
  [/^\/public-procurement(\/|$)/, rw('observatories')],   // Public AI Procurement Database: the owner's review (admin/public-procurement.ts)
  [/^\/commitments-tracker(\/|$)/, rw('observatories')],   // Commitments Tracker: the owner's review (admin/commitments-tracker.ts)       // Where to turn (database 9): the owner's review of decision P (admin/where-to-turn.ts)
  [/^\/numbers(\/|$)/, rw('observatories')],         // Phase 8 A: "In numbers" of every database and observatory (read only)
  [/^\/risk-profiles(\/|$)/, rw('observatories')],   // Phase 8 A2: risk profiles and their link review queue (a verdict needs observatories:edit)
  [/^\/debates(\/|$)/, rw('observatories')],   // Phase 10 B-E: bills, compare proposals, debate pages, key texts (admin/debates.ts)
  [/^\/held(\/|$)/, rw('observatories')],                // records held by the independent source check (migration 257): approve and publish, edit, keep held, reject
  // M3.25–M3.27 AI Governance Implementation Observatory: the researchers' decisions, then the workspace
  [/^\/governance\/approval(\/|$)/, { read: 'observatories:approve_indicators', write: 'observatories:approve_indicators' }],
  [/^\/governance(\/|$)/, rw('observatories')],
];

export const guardOf = (path: string): RouteGuard | undefined => ROUTE_CAPABILITIES.find(([re]) => re.test(path))?.[1];
const isRead = (method: string) => method === 'GET' || method === 'HEAD';
/** The capability a request needs, 'public'/'session', or undefined when the route has no row. */
export function capabilityFor(method: string, path: string): Capability | 'public' | 'session' | undefined {
  const g = guardOf(path);
  if (!g || typeof g === 'string') return g;
  return isRead(method.toUpperCase()) ? g.read : g.write;
}

/** Runs after requireStaff on every admin request: the route's capability, or 403. A route without a row: 403. */
export function enforceRouteCapabilities(prefix = '/admin/api'): MiddlewareHandler<{ Variables: { staff: { accountRole: string } } }> {
  return async (c, next) => {
    const path = c.req.path.startsWith(prefix) ? c.req.path.slice(prefix.length) : c.req.path;
    const need = capabilityFor(c.req.method, path);
    if (need === 'public' || need === 'session') return next();
    if (!need) return c.json({ error: 'not_allowed', reason: 'no_capability_declared' }, 403);
    if (!can(c.get('staff').accountRole, need)) return c.json({ error: 'not_allowed', capability: need }, 403);
    await next();
  };
}

/** The matrix for the Team & roles page (read-only). */
export function matrix() {
  return {
    roles: ROLES.map((r) => ({ id: r, ...ROLE_INFO[r] })),
    capabilities: [
      ...AREA_KEYS.flatMap((a) => [{ id: `${a}:view`, area: a, label: `${AREA_LABEL[a]}: view` }, { id: `${a}:edit`, area: a, label: `${AREA_LABEL[a]}: change` }]),
      ...Object.entries(SPECIAL).map(([id, label]) => ({ id, area: id.split(':')[0], label })),
    ],
    grants: Object.fromEntries(ROLES.map((r) => [r, [...ROLE_CAPABILITIES[r]]])),
    rules: [
      'Enforced on the server for every admin route; a route without a declared capability is refused.',
      'Only a Super Administrator assigns or changes roles; every change is written to the activity log and signs the person out.',
      'An Administrator may add a person only as a Read-only reviewer; a Super Administrator then assigns the role.',
      'The last active Super Administrator cannot be demoted or deactivated.',
    ],
  };
}
