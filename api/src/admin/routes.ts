// Admin panel API, mounted at /admin/api. Every route needs a signed-in staff member; each area is limited
// to the roles in AREAS (auth.ts). Reading a report's protected text, changing anything, and exporting
// data each write one line to the activity log.
import { changesAdmin, lawTimelineAdmin } from './changes.js';
import crypto from 'node:crypto';
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { hashSecret } from '../crypto.js';
import { JURISDICTIONS, TOPICS } from '../news/classify.js';
import { exportCsv } from '../routes/research.js';
import { SERVICES, STEPS } from './advisory.js';
import { experimentsAdmin } from './experiments.js';
import { intelAdmin } from './intel.js';
import { intelVerifyAdmin } from './intel-verify.js';
import { lawReviewAdmin } from './law-review.js';
import { intelMonthlyAdmin } from './intel-monthly.js';
import { algorithmsAdmin } from './algorithms.js';
import { incidentsAdmin } from './incidents.js';
import { advisoryAdmin } from './advisory.js';
import { newsAdmin } from './news.js';
import { weeklyAdmin } from './weekly.js';
import { researchOutputsAdmin } from './research-outputs.js';
import { researchDraftsAdmin } from './research-drafts.js';
import { monthlyUpdateAdmin } from './monthly-update.js';
import { automationAdmin } from './automation.js';
import { automationSchedulesAdmin } from './automation-schedules.js';
import { aiTasksAdmin } from './ai-tasks.js';
import { costControlAdmin } from './cost-control.js';
import { commerceAdmin } from './commerce.js';
import { askUsageAdmin } from './ask-usage.js';
import { researchAssistantAdmin } from './research-assistant.js';
import { legalStatusAdmin } from './legal-status.js';
import { registerCodingAdmin } from './register-coding.js';
import { searchSynonymsAdmin } from './search-synonyms.js';
import { jobsAdmin, jobsAttention } from './jobs.js';
import { audienceAdmin } from './audience.js';
import { readersAdmin } from './readers.js';
import { datasetsAdmin } from './datasets.js';
import { sourcesAdmin } from './sources.js';
import { suggestionsAdmin } from './suggestions.js';
import { coverageAdmin } from './coverage.js';
import { entitiesAdmin, evidenceAdmin } from './entities.js';
import { dedupAdmin } from './dedup.js';
import { relationshipsAdmin, registerSystemsAdmin } from './relationships.js';
import { knowledgeAdmin } from './knowledge.js';
import { analysisAdmin } from './analysis.js';
import { lawProvisionAdmin } from './law-provisions.js';
import { lawProvisionVersionsAdmin } from './law-provisions-versions.js';
import { stateDutiesAdmin } from './state-duties.js';
import { intelObservatoriesAdmin } from './intel-observatories.js';
import { recordInfoAdmin, qualityAdmin } from './records.js';
import { reviewAdmin } from './review.js';
import { agentsAdmin } from './agents.js';
import { updateApprovalsAdmin } from './update-approvals.js';
import { actionQueue, healthAdmin } from './control.js';
import { registryAdmin, STATUSES, NEEDS_REASON } from './registry.js';
import { authRoutes, csrfGuard, requireStaff, requireArea, audit, areasFor, AREAS, MIN_PASSWORD, isAdminRole, listSessions, revokeSessions, sessionHashOf, type AdminEnv, type Role } from './auth.js';
import { securityAdmin } from './security.js';
import { observatoryAdmin } from './observatory.js';
import { governanceAdmin } from './governance.js';
import { heldAdmin } from './held.js';
import { databaseApprovalsAdmin } from './database-approvals.js';
import { todayAdmin } from './today.js';
import { appReleasesAdmin } from './app-releases.js';
import { configAdmin } from './config.js';
import { apiAccessAdmin } from './api-access.js';
import { snapshotsAdmin } from './snapshots.js';
import { workspacesAdmin } from './workspaces.js';
import { databaseWorkspaceAdmin } from './database-workspace.js';
import { sourceHealthAdmin } from './source-health.js';
import { adminSearchApi } from './admin-search.js';
import { groupingCountsAdmin } from './grouping-counts.js';
import { whereToTurnAdmin } from './where-to-turn.js';
import { accountabilityIndexAdmin } from './accountability-index.js';
import { officeLookupAdmin } from './office-lookup.js';
import { numbersAdmin } from './numbers.js';   // Phase 8: In numbers and risk profiles (link review queue)   // Phase 9: office lookup and chart embeds   // Phase 6: Research → Index
import { commitmentsTrackerAdmin } from './commitments-tracker.js';
import { debatesAdmin } from './debates.js';
import { publicProcurementAdmin } from './public-procurement.js';
import { correctionsAdmin } from './corrections.js';
import { newsDatasetUpdatesAdmin } from './news-dataset-updates.js';
import { newsUpdateArticlesAdmin } from './news-update-articles.js';
import { newsDailyAdmin } from '../news/daily-admin.js';
import { enforceRouteCapabilities, can, matrix, ROLES, UNPRIVILEGED_ROLE } from './permissions.js';

/** Moving a report to one of these needs a written reason (methodology: every dismissal is recorded with a reason). */
const PAGE = 25;
/** Enquiries are routed by what the person picked on the contact form. Advisory requests (prospective clients)
 *  go to advisors and admins only; everything else to analysts and editors. Keeps client contacts out of Research. */
const ADVISORY_INTEREST = `coalesce(interest, '') ILIKE '%advisory%'`;
const enquiryScope = (role: Role) => (role === 'admin' ? 'true' : role === 'advisor' ? ADVISORY_INTEREST : `NOT ${ADVISORY_INTEREST}`);

const page = (v: string | undefined) => Math.max(1, Math.min(10_000, Number(v) || 1));
const like = (q: string) => `%${q.replace(/[%_\\]/g, (m) => '\\' + m)}%`;
const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());
/** Temporary passwords: 4 groups of 4 from an unambiguous alphabet, e.g. "k7mq-x2wp-9rtd-vh3n". */
const tempPassword = () => {
  const a = 'abcdefghjkmnpqrstuvwxyz23456789';
  return Array.from({ length: 4 }, () => Array.from(crypto.randomBytes(4), (b) => a[b % a.length]).join('')).join('-');
};

export function adminApi(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();

  app.use('*', csrfGuard);
  app.route('/auth', authRoutes(deps));
  app.use('*', requireStaff(deps));
  // M6.6: every admin route needs the capability declared for it in admin/permissions.ts (deny by default).
  app.use('*', enforceRouteCapabilities());

  // ---------------------------------------------------------------- overview
  app.get('/dashboard', async (c) => {
    const s = c.get('staff');
    const areas = areasFor(s.role);
    const one = async <T>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0]!;
    const out: Record<string, unknown> = { name: s.name };
    if (areas.includes('reports')) {
      out.reports = await one(`SELECT
          count(*) FILTER (WHERE status = 'received')::int AS new,
          count(*) FILTER (WHERE status IN ('screening','triage','in_review','verifying'))::int AS in_progress,
          count(*) FILTER (WHERE status = 'held')::int AS held,
          count(*) FILTER (WHERE status = 'published')::int AS published,
          count(*) FILTER (WHERE assignee_id = $1 AND status NOT IN ('published','merged','rejected'))::int AS mine,
          count(*) FILTER (WHERE want_help AND status NOT IN ('published','merged','rejected'))::int AS want_help,
          count(*) FILTER (WHERE submitted_on > current_date - 7)::int AS last7
        FROM reports`, [s.id]);
      out.unreadMessages = (await one<{ n: number }>(`SELECT count(DISTINCT report_id)::int AS n FROM report_messages WHERE direction = 'inbound' AND read_at IS NULL`)).n;
      out.weekly = (await db.query(`SELECT to_char(d, 'YYYY-MM-DD') AS week, count(r.id)::int AS n
          FROM generate_series(date_trunc('week', current_date) - interval '7 weeks', date_trunc('week', current_date), interval '1 week') d
          LEFT JOIN reports r ON date_trunc('week', r.submitted_on) = d GROUP BY d ORDER BY d`)).rows;
    }
    if (areas.includes('enquiries')) out.openEnquiries = (await one<{ n: number }>(`SELECT count(*)::int AS n FROM contact_enquiries WHERE handled_at IS NULL AND ${enquiryScope(s.role)}`)).n;
    if (areas.includes('experiments')) out.experiments = await one(`SELECT
        count(*) FILTER (WHERE status = 'live')::int AS live,
        count(*) FILTER (WHERE status = 'review')::int AS review,
        count(*) FILTER (WHERE status = 'review' AND coalesce(submitted_by, '') <> $1)::int AS to_approve,
        count(*) FILTER (WHERE status = 'draft')::int AS drafts,
        (SELECT count(*)::int FROM experiment_responses r JOIN experiments x ON x.id = r.experiment_id WHERE x.status = 'live') AS responses,
        (SELECT count(*)::int FROM experiment_responses WHERE submitted_on > current_date - 7) AS responses7
      FROM experiments`, [s.name]);
    if (areas.includes('hub')) out.hub = await one(`SELECT
        (SELECT count(*)::int FROM news_items WHERE review = 'new') AS to_review,
        (SELECT count(*)::int FROM intel_records WHERE state = 'published' AND deleted_at IS NULL) AS published,
        (SELECT count(*)::int FROM intel_proposals WHERE status = 'pending') AS drafts,
        (SELECT count(*)::int FROM intel_documents WHERE state IN ('retrieved','processing')) AS no_summary,
        (SELECT max(last_success_at) FROM news_sources WHERE hub) AS last_crawl`);
    // Work waiting for a person in the automated pipelines.
    out.queues = await one(`SELECT
        ${areas.includes('news') ? "(SELECT count(*)::int FROM news_stories WHERE status = 'awaiting_verification')" : 'NULL::int'} AS stories,
        ${areas.includes('hub') ? "(SELECT count(*)::int FROM intel_proposals WHERE status = 'pending')" : 'NULL::int'} AS policy,
        ${areas.includes('newsletter') ? "(SELECT count(*)::int FROM newsletter_editions WHERE status IN ('awaiting_approval','blocked'))" : 'NULL::int'} AS briefings,
        NULL::int AS failing_jobs`);
    // No job fails silently (M4.2): jobs of the areas this role covers whose last run failed, stopped or finished with
    // errors, or whose dead letter is not empty. Shown on Home under "Needs you now" and as the Settings count.
    if (areas.includes('jobs')) {
      const att = await jobsAttention(db, areas);
      (out.queues as Record<string, unknown>).failing_jobs = att.attention;
      out.automation = { attention: att.attention, failed_jobs: att.failed_jobs, partial_jobs: att.partial_jobs, dead_letter: att.dead_letter, jobs: att.jobs.slice(0, 10) };
    }
    if (areas.includes('advisory')) out.advisory = await one(`SELECT
        count(*) FILTER (WHERE stage IN ('enquiry','screening','conflict_check','scoping','proposal','approval'))::int AS pipeline,
        count(*) FILTER (WHERE stage IN ('engagement','delivery','report'))::int AS active,
        count(*) FILTER (WHERE independence = 'held')::int AS holds,
        count(*) FILTER (WHERE stage IN ('engagement','delivery','report') AND due_on < current_date + 14)::int AS due_soon
      FROM engagements`);
    if (areas.includes('firewall')) out.firewallOpen = (await one<{ n: number }>('SELECT count(*)::int AS n FROM firewall_entries WHERE closed_at IS NULL')).n;
    // Advisors must not learn about holds from counts (they only see their own "under review" items).
    if (out.advisory && s.role !== 'admin') delete (out.advisory as Record<string, unknown>).holds;
    if (areas.includes('newsletter')) out.newsletter = await one(`SELECT count(*) FILTER (WHERE status = 'confirmed')::int AS confirmed,
        count(*) FILTER (WHERE status = 'pending')::int AS pending,
        count(*) FILTER (WHERE status = 'confirmed' AND confirmed_at > now() - interval '30 days')::int AS new30 FROM subscriptions`);
    if (areas.includes('news')) out.news = await one(`SELECT
        (SELECT count(*)::int FROM news_items WHERE fetched_at > now() - interval '7 days') AS items7,
        (SELECT count(*)::int FROM news_sources WHERE active AND feed_url IS NOT NULL) AS active_sources,
        (SELECT count(*)::int FROM news_sources WHERE active AND last_status IS NOT NULL AND last_status NOT IN ('ok','not_modified')) AS failing`);
    if (areas.includes('activity')) out.activity = (await db.query('SELECT actor_name, action, target, at FROM admin_audit ORDER BY at DESC, id DESC LIMIT 8')).rows.map((r: any) => ({ ...r, at: iso(r.at) }));
    return c.json(out);
  });

  // M6.1: the prioritised action queue of Home (filtered by the viewer's capabilities).
  app.get('/dashboard/actions', async (c) => c.json(await actionQueue(deps, c)));
  app.route('/dashboard', todayAdmin(deps));
  app.use('/app-releases', requireArea('config'));
  app.use('/app-releases/*', requireArea('config'));
  app.route('/app-releases', appReleasesAdmin(deps));   // the downloadable aipolicy app: versions (owner and administrators)   // Home "Today" and the platform map (25 Nov 2026)

  app.get('/meta', (c) => c.json({ frameworks: ['EU AI Act', 'GDPR', 'ISO/IEC 42001', 'NIST AI RMF', 'OECD AI Principles', 'Council of Europe AI Convention', 'UNESCO Recommendation'], services: SERVICES, steps: STEPS, statuses: STATUSES, needsReason: [...NEEDS_REASON], areas: AREAS, minPassword: MIN_PASSWORD, jurisdictions: Object.keys(JURISDICTIONS), topics: Object.keys(TOPICS) }));

  // ---------------------------------------------------------------- the arms' own areas
  app.use('/experiments/*', requireArea('experiments'));
  app.use('/experiments', requireArea('experiments'));
  app.route('/experiments', experimentsAdmin(deps));
  // M7.3 research outputs (moved from the Weekly area): the Research Lab's people (experiments area: admins, analysts, researchers).
  app.use('/research-outputs/*', requireArea('experiments'));
  app.use('/research-outputs', requireArea('experiments'));
  app.route('/research-outputs/drafts', researchDraftsAdmin(deps));   // Research drafts (migration 261): private; the owner approves publication to the library
  app.route('/research-outputs', researchOutputsAdmin(deps));
  app.use('/intel/*', requireArea('hub'));
  app.route('/intel/monthly', intelMonthlyAdmin(deps));   // monthly run and archive (same hub guard as above)
  app.route('/intel/register-coding', registerCodingAdmin(deps));   // M2.10 provenance of the Register's codes, a person's confirmations (same hub guard; internal)
  app.route('/intel/register', algorithmsAdmin(deps));   // the Hub's second database, the Global Algorithm Register (same hub guard)
  app.route('/intel/verification', intelVerifyAdmin(deps));   // the Verification centre (intel-verify.ts); same area as the rest of the Hub
  app.route('/intel/legal-status', legalStatusAdmin(deps));   // M2.5 derived brief legal status; ambiguous records mapped by a person (same hub guard)
  app.route('/intel/law-review', lawReviewAdmin(deps));   // M2.6 primary-source review by editors (same hub guard; reopen: admins)
  app.route('/intel/timeline', lawTimelineAdmin(deps));   // M2.7 legal timeline of a record or institution (same hub guard)
  app.route('/intel/record-info', recordInfoAdmin(deps, ['intel_records', 'intel_institutions', 'algo_systems']));   // M1.9/M1.11 record panels (same hub guard)
  app.route('/intel', intelAdmin(deps));
  // The AI Incident Map: the same people as Bias Reports, plus the read-only reviewer (M6.6: area 'incidents').
  app.use('/incidents/*', requireArea('incidents'));
  app.use('/incidents', requireArea('incidents'));
  app.route('/incidents/record-info', recordInfoAdmin(deps, ['im_cases']));   // M1.9/M1.11 record panels (same incidents guard)
  app.route('/incidents', incidentsAdmin(deps));
  app.route('/', advisoryAdmin(deps));
  app.use('/automation/*', requireArea('automation'));
  app.use('/automation', requireArea('automation'));
  app.route('/automation/ai', aiTasksAdmin(deps));   // M4.7 AI task registry and AI operations (same automation guard)
  app.route('/automation/research-assistant', researchAssistantAdmin(deps));   // "Ask aipolicy" (in build): usage counts and the page switch (same automation guard)
  app.route('/automation', automationSchedulesAdmin(deps));   // aipolicy 2.0 Phase 4: modes, schedules, the monthly cycle (same automation guard; docs/AUTOMATION.md)
  app.route('/automation', automationAdmin(deps));
  app.use('/monthly-update', requireArea('automation'));
  app.use('/monthly-update/*', requireArea('automation'));
  app.route('/cost-control/ask-usage', askUsageAdmin(deps));   // aipolicy 2.0 Phase 5: Ask aipolicy usage (same finance guard; read-only)
  app.route('/cost-control', costControlAdmin(deps));   // aipolicy 2.0 Cost Control Centre (finance area: Super, Platform and Finance Administrators)
  app.route('/commerce', commerceAdmin(deps));   // aipolicy 2.0 Phase 6 commerce (commerce area: Finance and Super Administrators; owner decisions: commerce:publish)
  app.route('/monthly-update', monthlyUpdateAdmin(deps));   // the owner's "Run monthly update" (Super Administrators and Administrators)
  app.use('/jobs', requireArea('jobs'));
  app.use('/jobs/*', requireArea('jobs'));
  app.route('/jobs', jobsAdmin(deps));   // automation control centre (M4.2)
  app.use('/audience', requireArea('audience'));
  app.route('/audience', audienceAdmin(deps));
  app.use('/readers', requireArea('audience'));
  app.route('/readers', readersAdmin(deps));   // reader accounts, counts only (finishing package item 6)
  app.use('/news/*', requireArea('news'));
  app.route('/news/dataset-updates', newsDatasetUpdatesAdmin(deps));
  app.route('/news/update-articles', newsUpdateArticlesAdmin(deps));   // Phase 4: "aipolicy update" articles (Accept, Edit, Unpublish; never delete)   // M7.6 newly published records offered to the newsroom (news area)
  app.route('/news/daily-runs', newsDailyAdmin(deps));   // aipolicy 2.0 WP4.3 Mode A: the daily AI window's runs (news area; changes: administrators)
  app.route('/news', newsAdmin(deps));
  app.use('/newsletter/*', requireArea('newsletter'));
  app.route('/newsletter', weeklyAdmin(deps));
  // Evidence core (Phase 1): dataset metadata (M1.4) and the central source registry (M1.5, M1.6).
  app.use('/datasets', requireArea('datasets'));
  app.use('/datasets/*', requireArea('datasets'));
  app.route('/datasets/quality', qualityAdmin(deps));   // M1.14 data quality report (datasets area; issues limited to the person's datasets)
  app.route('/datasets/snapshots', snapshotsAdmin(deps));   // M8.5 versioned dataset snapshots (datasets area; taking one = datasets:edit)
  app.route('/datasets/search-synonyms', searchSynonymsAdmin(deps));   // M5.7 synonyms of the public search (datasets area; only approved ones apply)
  app.route('/datasets', datasetsAdmin(deps));
  app.use('/sources', requireArea('sources'));
  app.use('/sources/*', requireArea('sources'));
  app.route('/sources/suggestions', suggestionsAdmin(deps));   // M4.10 suggested sources (same guard; decisions: admins, checked inside)
  app.route('/sources', sourcesAdmin(deps));   // /engagements (advisory) and /firewall (registry & research)
  app.use('/coverage', requireArea('coverage'));
  app.use('/coverage/*', requireArea('coverage'));
  app.route('/coverage', coverageAdmin(deps));   // M4.11 coverage matrix and population dashboard (administrators)
  // M1.12 unified review tasks (read view): every staff member, each seeing only the tasks of their own areas
  app.use('/observatories', requireArea('observatories'));
  app.use('/observatories/*', requireArea('observatories'));
  app.route('/observatories', observatoryAdmin(deps));   // M3.0 observatory workspaces (Enforcement & Litigation, …)
  app.use('/intel-observatories', requireArea('observatories'));
  app.use('/intel-observatories/*', requireArea('observatories'));
  app.route('/intel-observatories', intelObservatoriesAdmin(deps));   // aipolicy 2.0 Pillar 2: the six intelligence observatories (views; risk-evidence decisions)
  app.route('/governance', governanceAdmin(deps));
  app.use('/held', requireArea('observatories'));
  app.use('/held/*', requireArea('observatories'));
  app.use('/accountability-index', requireArea('experiments'));   // Phase 6 (7 Dec 2026): Research → Index
  app.use('/accountability-index/*', requireArea('experiments'));
  app.route('/accountability-index', accountabilityIndexAdmin(deps));
  app.use('/numbers', requireArea('observatories'));   // Phase 8 (Monday prompt, 7 Dec 2026)
  app.use('/numbers/*', requireArea('observatories'));
  app.use('/risk-profiles', requireArea('observatories'));
  app.use('/risk-profiles/*', requireArea('observatories'));
  app.route('/', numbersAdmin(deps));
  app.use('/office-lookup', requireArea('hub'));   // Phase 9 (7 Dec 2026): Global Algorithm Register → Office lookup
  app.use('/office-lookup/*', requireArea('hub'));
  app.route('/office-lookup', officeLookupAdmin(deps));
  app.use('/where-to-turn', requireArea('observatories'));
  app.use('/where-to-turn/*', requireArea('observatories'));
  app.route('/where-to-turn', whereToTurnAdmin(deps));
  app.use('/commitments-tracker', requireArea('observatories'));
  app.use('/commitments-tracker/*', requireArea('observatories'));
  app.use('/debates', requireArea('observatories'));
  app.use('/debates/*', requireArea('observatories'));
  app.route('/debates', debatesAdmin(deps));   // Phase 10 B-E: bills, compare proposals, debate pages, key texts — the owner's review (decision P), balance checks, bill re-check
  app.use('/public-procurement', requireArea('observatories'));
  app.use('/public-procurement/*', requireArea('observatories'));
  app.route('/public-procurement', publicProcurementAdmin(deps));   // Public AI Procurement Database (database 10): review of decision P, leads (admin only), search coverage, Excel
  app.route('/commitments-tracker', commitmentsTrackerAdmin(deps));   // Commitments Tracker: the owner's review (decision P, "not kept" acceptance), due soon, Excel   // Where to turn (database 9): the owner's review of decision P — Accept, Reject, Fix; held routes; Excel
  app.route('/held', heldAdmin(deps));   // records held by the independent source check of 24 Nov 2026 (approve and publish, edit then publish, keep held, reject)   // M3.25 Governance Implementation (guards: permission table — approval for researchers, the rest observatories)
  app.use('/system-health', requireArea('health'));
  app.use('/system-health/*', requireArea('health'));
  app.route('/system-health', healthAdmin(deps));   // M6.8 system health (administrators)
  // M6.3 dataset workspaces (datasets area; each dataset also needs its own area inside), M6.4 source health (sources
  // area), M6.5 universal admin search (every signed-in role; each scope filtered by capability inside).
  app.route('/workspaces', databaseApprovalsAdmin(deps));   // Approvals, Rejected & withdrawn, "Run an update now" per database (25 Nov 2026)
  app.route('/workspaces', databaseWorkspaceAdmin(deps));   // the per-database workspace tabs (summary, monthly updates, texts, downloads), 25 Nov 2026
  app.route('/workspaces', workspacesAdmin(deps));
  app.route('/source-health', sourceHealthAdmin(deps));
  app.route('/search', adminSearchApi(deps));
  app.route('/grouping', groupingCountsAdmin(deps));   // Phase 1 (7 Dec 2026): menu counts per dataset of the 8 + 4 grouping (every signed-in role; counts only)
  // M7.5 corrections and organisation responses: every role with Home; requests, entries and responses limited inside to
  // the datasets of the person's areas (view to read, edit to decide)
  app.use('/corrections', requireArea('dashboard'));
  app.use('/corrections/*', requireArea('dashboard'));
  app.route('/corrections', correctionsAdmin(deps));
  app.use('/review', requireArea('dashboard'));
  app.use('/review/*', requireArea('dashboard'));
  app.route('/review', reviewAdmin(deps, (path, init) => app.request(path, init)));   // M6.2 decisions go to each dataset's own route
  // aipolicy 2.0 WP4.4 Update Approval Centre: lists and batch decisions go through each queue's own route with the person's session
  app.route('/update-approvals', updateApprovalsAdmin(deps, (path, init) => app.request(path, init)));
  // aipolicy 2.0 WP4.4 AI Agent Management centre (automation area; switching on and model changes: Super Administrator, checked inside)
  app.route('/agents', agentsAdmin(deps));
  // M1.7/M1.8 canonical entities and documents/claims: the same evidence-core area as the source registry (advisors excluded)
  app.use('/entities', requireArea('sources'));
  app.use('/entities/*', requireArea('sources'));
  app.route('/entities', entitiesAdmin(deps));
  // M4.9 duplicate review across datasets and entities (pairs limited to the person's datasets inside)
  app.use('/duplicates', requireArea('sources'));
  app.use('/duplicates/*', requireArea('sources'));
  app.route('/duplicates', dedupAdmin(deps));
  // M5.1 typed relationships across every dataset (filtered to the person's areas inside) and M2.8 canonical Register systems
  app.use('/relationships', requireArea('sources'));
  app.use('/relationships/*', requireArea('sources'));
  app.route('/relationships', relationshipsAdmin(deps));
  // aipolicy 2.0 Knowledge Engine (Phase 2): common record layer figures, graph, cross-database duplicate review
  app.use('/knowledge', requireArea('sources'));
  app.use('/knowledge/*', requireArea('sources'));
  app.route('/knowledge', knowledgeAdmin(deps));
  // aipolicy 2.0 Analysis engine (Phase 3, WP3.3): outputs, input hashes, coverage, switches, methodology approvals
  app.use('/analysis', requireArea('sources'));
  app.use('/analysis/*', requireArea('sources'));
  app.route('/analysis', analysisAdmin(deps));
  // AI Law Provision Matrix (1 Dec 2026): codebook, coded laws, cell review, re-check flags (docs/LAW-PROVISION-MATRIX.md)
  app.use('/law-provisions', requireArea('hub'));
  app.use('/law-provisions/*', requireArea('hub'));
  app.route('/law-provisions/versions', lawProvisionVersionsAdmin(deps));   // S2: text versions, text watch, review of answer versions (stub until package P4)
  app.route('/law-provisions', lawProvisionAdmin(deps));
  // Duties on the state (S3; migration 369): duties, delivery review, search places, government responses (stub until package P9)
  app.use('/state-duties', requireArea('hub'));
  app.use('/state-duties/*', requireArea('hub'));
  app.route('/state-duties', stateDutiesAdmin(deps));
  app.use('/register-systems', requireArea('hub'));
  app.use('/register-systems/*', requireArea('hub'));
  app.route('/register-systems', registerSystemsAdmin(deps));
  // M4.8 change detection: the same evidence-core area; suggestions limited to the person's datasets (checked inside)
  app.use('/changes', requireArea('sources'));
  app.use('/changes/*', requireArea('sources'));
  app.route('/changes', changesAdmin(deps));
  app.use('/evidence', requireArea('sources'));
  app.use('/evidence/*', requireArea('sources'));
  app.route('/evidence', evidenceAdmin(deps));

  // ---------------------------------------------------------------- reports (Registry): see registry.ts
  app.route('/', registryAdmin(deps));

  // ---------------------------------------------------------------- enquiries
  app.use('/enquiries/*', requireArea('enquiries'));
  app.use('/enquiries', requireArea('enquiries'));
  app.get('/enquiries', async (c) => {
    const state = c.req.query('state') === 'done' ? 'done' : c.req.query('state') === 'all' ? 'all' : 'open';
    const where = [state === 'open' ? 'handled_at IS NULL' : state === 'done' ? 'handled_at IS NOT NULL' : 'true', enquiryScope(c.get('staff').role)];
    const { rows } = await db.query(`SELECT id, name, email, organisation, country, interest, message, note, handled_at, handled_by, created_at FROM contact_enquiries WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT 200`);
    return c.json({ items: rows.map((r: any) => ({ ...r, created_at: iso(r.created_at), handled_at: iso(r.handled_at) })) });
  });
  app.post('/enquiries/:id', async (c) => {
    const body = z.object({ done: z.boolean().optional(), note: z.string().trim().max(2000).optional() }).strict().safeParse(await readJson(c));
    const id = Number(c.req.param('id'));
    if (!body.success || !Number.isInteger(id)) return c.json({ error: 'invalid' }, 400);
    const s = c.get('staff');
    const mine = await db.query(`SELECT 1 FROM contact_enquiries WHERE id = $1 AND ${enquiryScope(s.role)}`, [id]);
    if (!mine.rows.length) return c.json({ error: 'not_found' }, 404);
    if (body.data.done !== undefined) await db.query('UPDATE contact_enquiries SET handled_at = CASE WHEN $2 THEN now() ELSE NULL END, handled_by = CASE WHEN $2 THEN $3 ELSE NULL END WHERE id = $1', [id, body.data.done, s.name]);
    if (body.data.note !== undefined) await db.query('UPDATE contact_enquiries SET note = $2 WHERE id = $1', [id, body.data.note || null]);
    await audit(deps, s, body.data.done === true ? 'marked enquiry done' : body.data.done === false ? 'reopened enquiry' : 'edited enquiry note', `enquiry #${id}`);
    return c.json({ ok: true });
  });

  // ---------------------------------------------------------------- newsletter
  // Subscribers' e-mail addresses: their own area since M6.6 (the read-only reviewer reads Weekly editions, not addresses).
  app.use('/subscribers/*', requireArea('subscribers'));
  app.use('/subscribers', requireArea('subscribers'));
  app.use('/subscribers.csv', requireArea('subscribers'));
  /** The Subscribers page: totals, growth week by week, and the state of this week's issue. */
  app.get('/subscribers/overview', async (c) => {
    const one = async (sql: string) => (await db.query<any>(sql)).rows[0];
    const totals = await one(`SELECT count(*) FILTER (WHERE status = 'confirmed')::int AS confirmed, count(*) FILTER (WHERE status = 'pending')::int AS pending,
        count(*) FILTER (WHERE status = 'confirmed' AND confirmed_at > now() - interval '7 days')::int AS new7,
        (SELECT count(*)::int FROM suppressions) AS unsubscribed, (SELECT count(*)::int FROM suppressions WHERE created_at > now() - interval '7 days') AS unsubscribed7 FROM subscriptions`);
    const weeks = (await db.query<any>(`SELECT to_char(w, 'YYYY-MM-DD') AS week, (SELECT count(*)::int FROM subscriptions s WHERE s.confirmed_at >= w AND s.confirmed_at < w + interval '7 days') AS joined,
        (SELECT count(*)::int FROM suppressions x WHERE x.created_at >= w AND x.created_at < w + interval '7 days') AS left
      FROM generate_series(date_trunc('week', now()) - interval '11 weeks', date_trunc('week', now()), interval '1 week') w ORDER BY w`)).rows;
    const sources = (await db.query<any>(`SELECT coalesce(split_part(source, ':', 2), source, 'unknown') AS k, count(*)::int AS n FROM subscriptions WHERE status = 'confirmed' GROUP BY 1 ORDER BY 2 DESC LIMIT 8`)).rows;
    const latest = (await db.query<any>(`SELECT e.id, (SELECT content->>'headline' FROM newsletter_versions v WHERE v.edition_id = e.id AND v.version = e.current_version) AS title, e.status, e.period_start::text AS week_start, e.period_end::text AS week_end,
        e.scheduled_for AS send_after, e.distributed_at AS sent_at, e.recipients, e.created_at FROM newsletter_editions e ORDER BY e.period_end DESC, e.created_at DESC LIMIT 1`)).rows[0] ?? null;
    return c.json({ totals, weeks, sources, latest: latest && { ...latest, send_after: iso(latest.send_after), sent_at: iso(latest.sent_at), created_at: iso(latest.created_at) } });
  });

  app.get('/subscribers', async (c) => {
    const q = c.req.query();
    const where: string[] = [], params: unknown[] = [];
    if (q.status === 'confirmed' || q.status === 'pending') { params.push(q.status); where.push(`status = $${params.length}`); }
    if (q.q) { params.push(like(q.q.trim().toLowerCase().slice(0, 100))); where.push(`email ILIKE $${params.length}`); }
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM subscriptions ${w}`, params)).rows[0]!.n;
    const p = page(q.page);
    const { rows } = await db.query(`SELECT id, email, status, source, created_at, confirmed_at, segments, topics, frequency, last_sent_at FROM subscriptions ${w} ORDER BY created_at DESC LIMIT ${PAGE} OFFSET ${(p - 1) * PAGE}`, params);
    return c.json({ items: rows.map((r: any) => ({ ...r, created_at: iso(r.created_at), confirmed_at: iso(r.confirmed_at) })), total, page: p, pageSize: PAGE });
  });
  app.get('/subscribers.csv', async (c) => {
    const { rows } = await db.query<{ email: string; confirmed_at: unknown; source: string | null }>(`SELECT email, confirmed_at, source FROM subscriptions WHERE status = 'confirmed' ORDER BY confirmed_at`);
    await audit(deps, c.get('staff'), 'downloaded the confirmed subscriber list', null, { rows: rows.length });
    const cell = (v: string) => (/[",\n\r]|^[=+\-@]/.test(v) ? `"${(/^[=+\-@]/.test(v) ? "'" : '') + v.replace(/"/g, '""')}"` : v);
    const csv = ['email,confirmed_at,source', ...rows.map((r) => [cell(r.email), iso(r.confirmed_at) ?? '', cell(r.source ?? '')].join(','))].join('\r\n') + '\r\n';
    return c.body(csv, 200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="aipolicy-subscribers-${new Date().toISOString().slice(0, 10)}.csv"` });
  });
  app.delete('/subscribers/:id', async (c) => {
    const id = Number(c.req.param('id'));
    if (!Number.isInteger(id)) return c.json({ error: 'invalid' }, 400);
    const { rows } = await db.query<{ email_hash: string }>('DELETE FROM subscriptions WHERE id = $1 RETURNING email_hash', [id]);
    if (!rows[0]) return c.json({ error: 'not_found' }, 404);
    // Keep only a hash so the address is never re-added by mistake.
    await db.query('INSERT INTO suppressions (email_hash) VALUES ($1) ON CONFLICT DO NOTHING', [rows[0].email_hash]);
    await audit(deps, c.get('staff'), 'removed a subscriber', `subscriber #${id}`);
    return c.body(null, 204);
  });

  // ---------------------------------------------------------------- research data
  app.use('/research/*', requireArea('research'));
  app.get('/research/exports', async (c) => {
    const { rows } = await db.query('SELECT id, scope, k, row_count, purpose, exported_by, exported_at FROM research_exports ORDER BY exported_at DESC LIMIT 100');
    const eligible = (await db.query<{ internal: number; external: number }>(`SELECT
        count(*) FILTER (WHERE consent_research AND status <> 'rejected')::int AS internal,
        count(*) FILTER (WHERE consent_research AND consent_share AND status NOT IN ('rejected','merged'))::int AS external FROM reports`)).rows[0];
    return c.json({ items: rows.map((r: any) => ({ ...r, exported_at: iso(r.exported_at) })), eligible });
  });
  app.post('/research/export', async (c) => {
    const body = z.object({ scope: z.enum(['internal', 'external']), k: z.number().int().min(3).max(50), purpose: z.string().trim().min(10).max(300) }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', fields: body.error.issues.map((i) => i.path.join('.')) }, 400);
    const s = c.get('staff');
    const csv = await exportCsv(db, body.data.scope, body.data.k, body.data.purpose, s.name);
    await audit(deps, s, `exported research data (${body.data.scope}, k=${body.data.k})`, null, { purpose: body.data.purpose });
    return c.body(csv, 200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="aipolicy-registry-${body.data.scope}-${new Date().toISOString().slice(0, 10)}.csv"` });
  });

  // ---------------------------------------------------------------- team (M1.3: super admins, sessions, sign-out everywhere)
  app.get('/assignees', requireArea('reports'), async (c) => {
    const { rows } = await db.query(`SELECT id, name FROM staff_users WHERE active AND role IN ('super_admin','admin','analyst') ORDER BY name`);
    return c.json({ items: rows });
  });
  app.use('/team/*', requireArea('team'));
  app.use('/team', requireArea('team'));
  app.get('/team', async (c) => {
    const { rows } = await db.query(`SELECT u.id, u.email, u.name, u.role, u.active, u.totp_enabled, u.must_change_password, u.created_at, u.last_login_at,
        (u.locked_until IS NOT NULL AND u.locked_until > now()) AS locked,
        (SELECT count(*)::int FROM staff_sessions s WHERE s.user_id = u.id AND s.expires_at > now() AND (s.stage = 'totp' OR s.last_seen_at > now() - interval '120 minutes')) AS sessions
      FROM staff_users u ORDER BY u.active DESC, u.name`);
    return c.json({ items: rows.map((r: any) => ({ ...r, created_at: iso(r.created_at), last_login_at: iso(r.last_login_at) })) });
  });
  // M6.6: the matrix itself, read-only (rights are code: admin/permissions.ts).
  app.get('/roles', (c) => c.json({ ...matrix(), canAssign: can(c.get('staff').accountRole, 'team:assign_roles') }));
  const roleEnum = z.enum(ROLES as [Role, ...Role[]]);
  /** Assigning a role needs team:assign_roles (Super Administrators); an Administrator may only add a Read-only reviewer. */
  const mayAssign = (c: Context<AdminEnv>, role: Role, isNew: boolean) => can(c.get('staff').accountRole, 'team:assign_roles') || (isNew && role === UNPRIVILEGED_ROLE);
  app.post('/team', async (c) => {
    const body = z.object({ email: z.email().max(254), name: z.string().trim().min(2).max(120), role: roleEnum }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', fields: body.error.issues.map((i) => i.path.join('.')) }, 400);
    if (!mayAssign(c, body.data.role, true)) return c.json({ error: 'super_admin_only', message: 'Only a Super Administrator assigns roles. Add the person as a Read-only reviewer; a Super Administrator then gives them their role.' }, 403);
    const password = tempPassword();
    const { rows } = await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash) VALUES ($1,$2,$3,$4) ON CONFLICT (email) DO NOTHING RETURNING id`,
      [body.data.email.toLowerCase(), body.data.name, body.data.role, await hashSecret(password)]);
    if (!rows[0]) return c.json({ error: 'exists' }, 409);
    await audit(deps, c.get('staff'), `added team member (${body.data.role})`, body.data.email.toLowerCase());
    return c.json({ id: rows[0].id, temporaryPassword: password }, 201);
  });
  /** Never leave the panel without an active admin (an admin or a super admin). */
  const otherActiveAdmins = async (id: string) => (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM staff_users WHERE role IN ('admin','super_admin') AND active AND id <> $1`, [id])).rows[0]!.n;
  /** Never leave the panel without an active Super Administrator (only they assign roles). */
  const otherActiveSuperAdmins = async (id: string) => (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM staff_users WHERE role = 'super_admin' AND active AND id <> $1`, [id])).rows[0]!.n;
  // Team member ids are UUIDs; anything else is simply not found (instead of a database error).
  app.use('/team/:id/*', async (c, next) => (/^[0-9a-f-]{36}$/.test(c.req.param('id') ?? '') ? next() : c.json({ error: 'not_found' }, 404)));
  app.use('/team/:id', async (c, next) => (/^[0-9a-f-]{36}$/.test(c.req.param('id') ?? '') ? next() : c.json({ error: 'not_found' }, 404)));
  /** The person a team action is about. Only a super admin may act on a super admin's account. */
  const member = async (c: Context<AdminEnv>) => {
    const u = (await db.query<{ id: string; email: string; name: string; role: Role; active: boolean }>('SELECT id, email, name, role, active FROM staff_users WHERE id = $1', [c.req.param('id')])).rows[0];
    if (!u) return { error: c.json({ error: 'not_found' }, 404) } as const;
    if (u.role === 'super_admin' && !c.get('staff').superAdmin) return { error: c.json({ error: 'super_admin_only' }, 403) } as const;
    return { u } as const;
  };
  app.post('/team/:id', async (c) => {
    const body = z.object({ role: roleEnum.optional(), active: z.boolean().optional(), name: z.string().trim().min(2).max(120).optional() }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const m = await member(c);
    if (m.error) return m.error;
    const { u } = m;
    const s = c.get('staff');
    const roleChanges = !!body.data.role && body.data.role !== u.role;
    // M6.6: role changes only by a Super Administrator (team:assign_roles), always in the activity log (below).
    if (roleChanges && !mayAssign(c, body.data.role!, false)) return c.json({ error: 'super_admin_only', message: 'Only a Super Administrator changes roles.' }, 403);
    if (u.id === s.id && (body.data.active === false || roleChanges)) return c.json({ error: 'not_on_yourself' }, 400);
    if (isAdminRole(u.role) && (body.data.active === false || (body.data.role && !isAdminRole(body.data.role))) && (await otherActiveAdmins(u.id)) === 0) return c.json({ error: 'last_admin' }, 400);
    if (u.role === 'super_admin' && u.active && (body.data.active === false || (roleChanges && body.data.role !== 'super_admin')) && (await otherActiveSuperAdmins(u.id)) === 0) return c.json({ error: 'last_super_admin' }, 400);
    await db.query('UPDATE staff_users SET role = COALESCE($2, role), active = COALESCE($3, active), name = COALESCE($4, name) WHERE id = $1', [u.id, body.data.role ?? null, body.data.active ?? null, body.data.name ?? null]);
    // Deactivation or a new role: every session of that person ends now (they sign in again under the new rights).
    const ended = body.data.active === false || roleChanges ? await revokeSessions(db, u.id) : 0;
    await audit(deps, s, body.data.active === false ? 'deactivated team member' : body.data.active === true ? 'reactivated team member' : roleChanges ? `changed the role of a team member to ${body.data.role}` : 'changed team member', u.email,
      { ...body.data, ...(roleChanges ? { previousRole: u.role } : {}), sessionsEnded: ended });
    return c.json({ ok: true, sessionsEnded: ended });
  });
  app.post('/team/:id/reset-password', async (c) => {
    const m = await member(c);
    if (m.error) return m.error;
    const password = tempPassword();
    await db.query(`UPDATE staff_users SET password_hash = $2, must_change_password = true, failed_logins = 0, locked_until = NULL WHERE id = $1`, [m.u.id, await hashSecret(password)]);
    const ended = await revokeSessions(db, m.u.id);
    await audit(deps, c.get('staff'), 'reset a password', m.u.email, { sessionsEnded: ended });
    return c.json({ temporaryPassword: password });
  });
  app.post('/team/:id/reset-two-step', async (c) => {
    const m = await member(c);
    if (m.error) return m.error;
    await db.query('UPDATE staff_users SET totp_enabled = false, totp_secret_enc = NULL, totp_key = NULL, totp_last_step = NULL, failed_codes = 0 WHERE id = $1', [m.u.id]);
    await db.query('DELETE FROM staff_recovery_codes WHERE user_id = $1', [m.u.id]);
    // Two-step sign-in is mandatory: they are signed out and enrol a new authenticator at their next sign-in.
    const ended = await revokeSessions(db, m.u.id);
    await audit(deps, c.get('staff'), 'reset two-step sign-in', m.u.email, { sessionsEnded: ended });
    return c.json({ ok: true, sessionsEnded: ended });
  });
  // Another person's sessions: see them, end them all (effective on their next request).
  app.get('/team/:id/sessions', async (c) => {
    const m = await member(c);
    if (m.error) return m.error;
    return c.json({ items: (await listSessions(db, m.u.id, sessionHashOf(c))).map(({ current: _c, ...x }) => x) });
  });
  app.post('/team/:id/sessions/revoke', async (c) => {
    const m = await member(c);
    if (m.error) return m.error;
    if (m.u.id === c.get('staff').id) return c.json({ error: 'not_on_yourself' }, 400);   // own sessions: My account
    const ended = await revokeSessions(db, m.u.id);
    await audit(deps, c.get('staff'), 'signed a team member out everywhere', m.u.email, { sessionsEnded: ended });
    return c.json({ ok: true, ended });
  });

  // ---------------------------------------------------------------- activity log (M1.13: tamper-evident) and security
  app.get('/activity', requireArea('activity'), async (c) => {
    const q = c.req.query();
    const params: unknown[] = [];
    let w = '';
    if (q.q) { params.push(like(q.q.trim().slice(0, 100))); w = `WHERE actor_name ILIKE $1 OR action ILIKE $1 OR target ILIKE $1`; }
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM admin_audit ${w}`, params)).rows[0]!.n;
    const p = page(q.page);
    const { rows } = await db.query(`SELECT id, seq, actor_name, action, target, at FROM admin_audit ${w} ORDER BY at DESC, id DESC LIMIT 50 OFFSET ${(p - 1) * 50}`, params);
    return c.json({ items: rows.map((r: any) => ({ ...r, seq: r.seq == null ? null : Number(r.seq), at: iso(r.at) })), total, page: p, pageSize: 50 });
  });
  app.route('/', securityAdmin(deps));   // /activity/chain (activity area) and /security/* (super admins)
  app.use('/config', requireArea('config'));
  app.use('/config/*', requireArea('config'));
  app.route('/config', configAdmin(deps));   // M6.7 configuration centre: typed settings, write-only secrets
  app.use('/api-access', requireArea('config'));
  app.use('/api-access/*', requireArea('config'));
  app.route('/api-access', apiAccessAdmin(deps));   // M8.4 public API: keys (issue, limits, revoke) and usage analytics (config area)

  app.notFound((c) => c.json({ error: 'not_found' }, 404));
  return app;
}
