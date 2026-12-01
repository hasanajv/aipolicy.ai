// Admin: Duties on the state (S3; docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md §3.8). Mounted at
// /admin/api/state-duties behind the Law & Standards area ('hub'; admin/routes.ts, admin/permissions.ts: GET = hub:view,
// everything else = hub:edit). Package P9.
//
//   GET  /                               laws in scope, duties and delivery counts, the queues, the public switch
//   GET  /laws/:id                       one law: its duties (all states) with units and delivery records
//   PUT  /duties/:id                     edit a duty (a published duty: a version with a required kind and reason)
//   POST /duties/decide                  { ids, decision: 'approve' | 'reject' | 'unpublish', reason? } or { version_ids, decision: 'publish' | 'reject', reason?, correction? }
//   GET  /delivery/queue                 grouped by run — three lanes: leads, as-of renewals, blocked (unreachable places)
//   GET  /delivery/:id/diff              the published delivery record against the candidate
//   PUT  /delivery/:id                   set a status with its evidence (official source, its words, the date)
//   POST /delivery/decide                { ids, decision: approve | reject | unpublish } or { version_ids, decision: publish | reject } or { search_ids, decision: dismiss_lead }
//   GET  /search-places  POST /search-places  PUT /search-places/:id     per unit: add, change, retire (never delete)
//   GET  /responses                      government responses: the corrections queue filtered to sd_ subjects
//   POST /import                         administrators (isAdminRole): load the coded release as candidates
//   PUT  /public-api                     { on } — Super Administrator only (staff.superAdmin)
// An organisation's response is a lead: a status changes only when a reviewer has read an official source and set it
// here (PUT /delivery/:id). The AI-check account never acts through these routes (people only).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, isAdminRole, type AdminEnv } from './auth.js';
import { DELIVERY_STATUSES, DUTY_TYPES, DUTY_CHANGE_KINDS, EVIDENCE_KINDS, INCLUSION_RULE, STATE_DUTIES_CODEBOOK_VERSION, DEADLINE_KINDS } from '../modules/datasets/state-duties/codebook.js';
import { QUEUE_SQL, SdError, adminOverview, decideDuties, lawDuties, publishDutyVersion, updateDuty, type SdActor } from '../modules/datasets/state-duties/store.js';
import { decideDelivery, deliveryHistory, publishDeliveryVersion, rejectDeliveryVersions, setDelivery, type DeliveryInput } from '../modules/datasets/state-duties/delivery.js';
import { readSearchPlaces } from '../jobs/state-duties-seed.js';

export const STATE_DUTIES_ADMIN_ROUTES: readonly (readonly ['get' | 'post' | 'put', string])[] = [
  ['get', '/'], ['get', '/laws/:id'], ['put', '/duties/:id'], ['post', '/duties/decide'], ['get', '/delivery/queue'], ['get', '/delivery/:id/diff'], ['put', '/delivery/:id'], ['post', '/delivery/decide'],
  ['get', '/search-places'], ['post', '/search-places'], ['put', '/search-places/:id'], ['get', '/responses'], ['post', '/import'], ['put', '/public-api'],
];
const RELEASE_DIR = fileURLToPath(new URL('../../data/state-duties/release-1/', import.meta.url));

export function stateDutiesAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const actorOf = (c: any): SdActor => { const s = c.get('staff'); return { kind: 'person', name: s.name, staffId: s.id }; };
  const fail = (c: any, e: unknown) => {
    if (e instanceof SdError) return c.json({ error: e.code, message: e.message }, e.status as 400);
    return c.json({ error: 'refused', message: String((e as Error)?.message ?? e).slice(0, 400) }, 400);
  };
  const ids = (v: unknown) => (Array.isArray(v) ? v.map(String).filter((x) => x.length > 0 && x.length <= 80).slice(0, 500) : []);

  app.get('/', async (c) => {
    const s = c.get('staff');
    const on = (await db.query<{ public_api: boolean; updated_by: string; updated_at: string }>(`SELECT public_api, updated_by, updated_at FROM sd_settings WHERE id`)).rows[0];
    const campaigns = (await db.query(`SELECT c.id, c.kind, c.checker, c.checked_at, c.source_file, m.verdicts, m.decided, m.confirmed, m.precision FROM aip_verify_campaigns c LEFT JOIN aip_quality_metrics m ON m.campaign_id = c.id
      WHERE c.target_id = 'state-duties' ORDER BY c.id`)).rows;
    const personList = (await db.query(`SELECT x.id::text AS id, x.duty_id, x.unit_code, x.status, x.state FROM sd_delivery x WHERE x.review_note LIKE '%needs_person_review%' OR x.review_note LIKE '%absence rule does not allow%' ORDER BY x.duty_id, x.unit_code`)).rows;
    return c.json({ ...(await adminOverview(db)), public_api: on?.public_api === true, switched_by: on?.updated_by ?? null, switched_at: on?.updated_at ?? null, campaigns, person_review_list: personList,
      codebook: { version: STATE_DUTIES_CODEBOOK_VERSION, inclusion_rule: INCLUSION_RULE, duty_types: DUTY_TYPES, deadline_kinds: DEADLINE_KINDS, statuses: DELIVERY_STATUSES, evidence_kinds: EVIDENCE_KINDS, change_kinds: DUTY_CHANGE_KINDS },
      can: { review: true, import: isAdminRole(s.role), switch: s.superAdmin === true } });
  });

  app.get('/laws/:id', async (c) => {
    const law = (await db.query(`SELECT s.*, l.short_name, l.jurisdiction, l.text_version FROM sd_law_scope s JOIN lpm_laws l ON l.id = s.law_id WHERE s.law_id = $1`, [c.req.param('id')])).rows[0];
    if (!law) return c.json({ error: 'not_found' }, 404);
    return c.json({ law, duties: await lawDuties(db, c.req.param('id')) });
  });

  app.put('/duties/:id', async (c) => {
    const b = (await readJson(c)) as any;
    if (!b || typeof b.patch !== 'object') return c.json({ error: 'invalid', message: '{ patch, kind?, reason? }' }, 400);
    try {
      const r = await updateDuty(db, c.req.param('id'), b.patch, actorOf(c), { kind: b.kind, reason: b.reason });
      await audit(deps, c.get('staff'), r.version_id ? `proposed a ${b.kind} version of a duty on the state` : 'edited a candidate duty on the state', c.req.param('id'), { version_id: r.version_id, fields: Object.keys(b.patch).slice(0, 40), reason: b.reason ?? null });
      return c.json(r);
    } catch (e) { return fail(c, e); }
  });

  app.post('/duties/decide', async (c) => {
    const b = (await readJson(c)) as any;
    const a = actorOf(c);
    let r: { done?: string[]; published?: string[]; refused: { id: string; reason: string }[] };
    if (Array.isArray(b?.version_ids)) {
      if (b.decision === 'publish') r = await publishDutyVersion(db, ids(b.version_ids), a, { correction: b.correction?.summary ? { summary: String(b.correction.summary) } : undefined });
      else if (b.decision === 'reject') {
        if (!String(b.reason ?? '').trim()) return c.json({ error: 'reason_required' }, 400);
        const done: string[] = [], refused: { id: string; reason: string }[] = [];
        for (const v of ids(b.version_ids)) {
          const x = await db.query(`UPDATE sd_duty_versions SET state = 'rejected', review_note = $2 WHERE id = $1::bigint AND state = 'candidate' RETURNING id`, [v, `${String(b.reason).trim()} (${a.name})`]).catch((e) => e as Error);
          if (x instanceof Error) refused.push({ id: v, reason: x.message }); else if (x.rows.length) done.push(v); else refused.push({ id: v, reason: 'not a candidate version' });
        }
        r = { done, refused };
      } else return c.json({ error: 'invalid', message: 'decision is publish or reject for versions' }, 400);
    } else {
      if (!['approve', 'reject', 'unpublish'].includes(b?.decision)) return c.json({ error: 'invalid', message: 'decision is approve, reject or unpublish' }, 400);
      r = await decideDuties(db, ids(b.ids), b.decision, a, b.reason);
    }
    const n = (r.done ?? r.published ?? []).length;
    await audit(deps, c.get('staff'), `Duties on the state: ${b.decision} (${n} ${Array.isArray(b?.version_ids) ? 'version' : 'dut'}${Array.isArray(b?.version_ids) ? (n === 1 ? '' : 's') : n === 1 ? 'y' : 'ies'})`, 'state-duties', { ids: (b.ids ?? b.version_ids ?? []).slice?.(0, 200), reason: b.reason ?? null });
    return c.json(r);
  });

  // ------------------------------------------------------------------ delivery: the review queue (design §3.8)
  app.get('/delivery/queue', async (c) => {
    const ctx = `SELECT x.id::text AS delivery_id, x.duty_id, x.unit_code, x.period, x.status, x.as_of::text AS as_of, x.due_on, u.unit_name, d.what, d.articles, d.law_id, l.short_name AS law_name
      FROM sd_delivery x JOIN sd_units u ON u.duty_id = x.duty_id AND u.unit_code = x.unit_code JOIN sd_duties d ON d.id = x.duty_id JOIN lpm_laws l ON l.id = d.law_id`;
    const leads = (await db.query(`SELECT q.id::text AS search_id, q.run_id, q.searched_on::text AS searched_on, q.hit_passage AS passage, q.terms, p.id AS place_id, p.name AS place_name, p.url AS place_url, k.*
      FROM (${QUEUE_SQL.leads}) q JOIN sd_search_places p ON p.id = q.place_id JOIN (${ctx}) k ON k.delivery_id = q.delivery_id::text ORDER BY q.run_id DESC, k.law_id, k.duty_id, k.unit_code`)).rows;
    const renewals = (await db.query(`SELECT q.id::text AS version_id, q.run_id, q.change_kind, q.as_of::text AS new_as_of, k.*
      FROM (${QUEUE_SQL.renewals}) q JOIN (${ctx}) k ON k.delivery_id = q.delivery_id::text ORDER BY q.run_id DESC, k.law_id, k.duty_id, k.unit_code`)).rows;
    const blocked = (await db.query(`SELECT q.id::text AS search_id, q.run_id, q.searched_on::text AS searched_on, q.http_status, p.id AS place_id, p.name AS place_name, p.url AS place_url, k.*
      FROM (${QUEUE_SQL.blocked}) q JOIN sd_search_places p ON p.id = q.place_id JOIN (${ctx}) k ON k.delivery_id = q.delivery_id::text ORDER BY q.run_id DESC, k.law_id, k.duty_id, k.unit_code`)).rows;
    // other candidates a person decides: new records and status changes (not renewals)
    const changes = (await db.query(`SELECT v.id::text AS version_id, v.run_id, v.change_kind, v.status AS new_status, v.as_of::text AS new_as_of, v.origin, k.*
      FROM sd_delivery_versions v JOIN (${ctx}) k ON k.delivery_id = v.delivery_id::text WHERE v.state = 'candidate' AND v.change_kind <> 'as_of_renewal' ORDER BY v.id`)).rows;
    const runs = [...new Set([...leads, ...renewals, ...blocked, ...changes].map((r: any) => r.run_id ?? null))];
    return c.json({ runs, leads, renewals, blocked, changes,
      note: 'Leads: open the page and read the official source before setting any status. Renewals only move the "as of" date: approve them together after reading a sample. Blocked: a required place could not be read; the old "as of" date stays.' });
  });

  app.get('/delivery/:id/diff', async (c) => {
    const id = c.req.param('id');
    const x = (await db.query<any>(`SELECT * FROM sd_delivery WHERE id::text = $1`, [id])).rows[0];
    if (!x) return c.json({ error: 'not_found' }, 404);
    const versions = await deliveryHistory(db, id);
    const published = versions.find((v: any) => v.state === 'published' && !v.superseded_at) ?? null;
    const candidates = versions.filter((v: any) => v.state === 'candidate');
    const places = async (day: string | null) => (day ? (await db.query(`SELECT DISTINCT ON (s.place_id) s.place_id, p.name, p.url, p.required, s.searched_on::text AS searched_on, s.result, s.http_status, s.hit_passage
      FROM sd_searches s JOIN sd_search_places p ON p.id = s.place_id WHERE s.delivery_id::text = $1 AND s.searched_on = $2::date ORDER BY s.place_id, s.id DESC`, [id, day])).rows : []);
    const FIELDS = ['status', 'due_on', 'delivered_on', 'delivered_on_not_established', 'delivered_on_note', 'evidence_url', 'evidence_title', 'evidence_quote', 'evidence_kind', 'part_note', 'as_of'];
    const cand = candidates[candidates.length - 1] ?? null;
    const changed = cand ? FIELDS.filter((k) => JSON.stringify((published as any)?.[k] ?? (x as any)[k] ?? null) !== JSON.stringify((cand as any)[k] ?? null)) : [];
    return c.json({ record: x, published, candidates, changed, places_then: await places((published as any)?.as_of ?? (x.as_of ? String(x.as_of).slice(0, 10) : null)), places_now: await places((cand as any)?.as_of ?? null) });
  });

  app.put('/delivery/:id', async (c) => {
    const b = (await readJson(c)) as any;
    const x = (await db.query<any>(`SELECT duty_id, unit_code, period FROM sd_delivery WHERE id::text = $1`, [c.req.param('id')])).rows[0];
    if (!x) return c.json({ error: 'not_found' }, 404);
    if (!DELIVERY_STATUSES.some((s) => s.key === b?.status)) return c.json({ error: 'invalid', message: 'status is one of the codebook statuses' }, 400);
    const input: DeliveryInput = { duty_id: x.duty_id, unit_code: x.unit_code, period: x.period, status: b.status, delivered_on: b.delivered_on ?? null, delivered_on_basis: b.delivered_on_basis ?? null,
      delivered_on_note: b.delivered_on_note ?? null, part_note: b.part_note ?? null, as_of: b.as_of ?? null, evidence: b.evidence ?? null, origin: b.origin === 'government_response' ? 'government_response' : 'person', note: b.note ?? null };
    try {
      const r = await setDelivery(db, input, actorOf(c), { kind: b.kind, reason: b.reason });
      await audit(deps, c.get('staff'), r.version_id ? 'proposed a new version of a delivery record' : 'edited a candidate delivery record', `sd_delivery:${r.delivery_id}`, { status: b.status, version_id: r.version_id, kind: b.kind ?? null });
      return c.json(r);
    } catch (e) { return fail(c, e); }
  });

  app.post('/delivery/decide', async (c) => {
    const b = (await readJson(c)) as any;
    const a = actorOf(c);
    let r: { done?: string[]; published?: string[]; refused: { id: string; reason: string }[] };
    if (b?.decision === 'dismiss_lead') {
      if (!String(b.reason ?? '').trim()) return c.json({ error: 'reason_required', message: 'Say why the passage is not a notice of the act.' }, 400);
      const done: string[] = [];
      for (const s of ids(b.search_ids)) { await audit(deps, c.get('staff'), 'sd_lead_dismissed', `sd_searches:${s}`, { reason: String(b.reason).trim() }); done.push(s); }
      return c.json({ done, refused: [] });
    }
    if (Array.isArray(b?.version_ids)) {
      if (b.decision === 'publish') r = await publishDeliveryVersion(db, ids(b.version_ids), a, { correction: b.correction?.summary ? { summary: String(b.correction.summary) } : undefined });
      else if (b.decision === 'reject') r = await rejectDeliveryVersions(db, ids(b.version_ids), a, String(b.reason ?? ''));
      else return c.json({ error: 'invalid', message: 'decision is publish or reject for versions' }, 400);
    } else {
      if (!['approve', 'reject', 'unpublish'].includes(b?.decision)) return c.json({ error: 'invalid', message: 'decision is approve, reject or unpublish' }, 400);
      r = await decideDelivery(db, ids(b.ids), b.decision, a, b.reason);
    }
    await audit(deps, c.get('staff'), `Duties on the state, delivery: ${b.decision} (${(r.done ?? r.published ?? []).length})`, 'state-duties', { ids: (b.ids ?? b.version_ids ?? []).slice?.(0, 200), reason: b.reason ?? null });
    return c.json(r);
  });

  // ------------------------------------------------------------------ search places
  app.get('/search-places', async (c) => {
    const rows = (await db.query(`SELECT p.*, (SELECT row_to_json(z) FROM (SELECT s.searched_on::text AS searched_on, s.result, s.http_status FROM sd_searches s WHERE s.place_id = p.id ORDER BY s.searched_on DESC, s.id DESC LIMIT 1) z) AS last_search,
        (SELECT count(*)::int FROM sd_searches s WHERE s.place_id = p.id) AS searches, src.name AS source_name
      FROM sd_search_places p LEFT JOIN src_sources src ON src.id = p.src_source_id ORDER BY p.jurisdiction, p.unit_code, p.required DESC, p.id`)).rows;
    return c.json({ places: rows });
  });
  app.post('/search-places', async (c) => {
    const b = (await readJson(c)) as any;
    const { places, problems } = readSearchPlaces([b]);
    if (problems.length) return c.json({ error: 'invalid', message: problems.join('; ') }, 400);
    const p = places[0]!;
    try {
      if ((await db.query(`SELECT 1 FROM sd_search_places WHERE id = $1`, [p.id])).rows.length) return c.json({ error: 'exists', message: 'A place with this id exists; change it instead.' }, 409);
      await db.query(`SELECT sd_search_places_seed($1::jsonb, $2)`, [JSON.stringify([p]), `admin: ${c.get('staff').name}`]);
      await audit(deps, c.get('staff'), 'added a search place (duties on the state)', p.id, { url: p.url, required: p.required !== false });
      return c.json({ id: p.id }, 201);
    } catch (e) { return fail(c, e); }
  });
  app.put('/search-places/:id', async (c) => {
    const b = (await readJson(c)) as any;
    const id = c.req.param('id');
    const cur = (await db.query<any>(`SELECT * FROM sd_search_places WHERE id = $1`, [id])).rows[0];
    if (!cur) return c.json({ error: 'not_found' }, 404);
    try {
      if (b?.active === false) {
        if (!String(b.reason ?? '').trim()) return c.json({ error: 'reason_required', message: 'Say why the place is retired.' }, 400);
        await db.query(`UPDATE sd_search_places SET active = false, retired_at = now(), note = concat_ws(' ', note, $2::text), updated_at = now() WHERE id = $1`, [id, `Retired: ${String(b.reason).trim()}`]);
      } else {
        const next = { ...cur, ...Object.fromEntries(['body', 'name', 'url', 'kind', 'language', 'search_terms', 'required', 'duty_ids', 'src_source_id', 'note'].filter((k) => b?.[k] !== undefined).map((k) => [k, b[k]])) };
        const { problems } = readSearchPlaces([next]);
        if (problems.length) return c.json({ error: 'invalid', message: problems.join('; ') }, 400);
        await db.query(`SELECT sd_search_places_seed($1::jsonb, $2)`, [JSON.stringify([next]), `admin: ${c.get('staff').name}`]);
        if (b?.active === true && !cur.active) await db.query(`UPDATE sd_search_places SET active = true, retired_at = NULL, updated_at = now() WHERE id = $1`, [id]);
      }
      await audit(deps, c.get('staff'), b?.active === false ? 'retired a search place (duties on the state)' : 'changed a search place (duties on the state)', id, { fields: Object.keys(b ?? {}).slice(0, 20) });
      return c.json({ id });
    } catch (e) { return fail(c, e); }
  });

  // ------------------------------------------------------------------ government responses (the corrections queue, sd_ subjects)
  app.get('/responses', async (c) => {
    const rows = (await db.query(`SELECT r.id, r.kind, r.subject_type, r.subject_id, r.subject_title, r.organisation, r.source_url, r.status, r.created_at, r.consent_publish,
        CASE WHEN r.subject_type = 'sd_delivery' THEN (SELECT x.status FROM sd_delivery x WHERE x.id::text = r.subject_id) END AS current_status
      FROM corr_requests r WHERE r.dataset = 'state-duties' ORDER BY (r.status IN ('received','in_review','needs_information')) DESC, r.created_at DESC LIMIT 300`)).rows;
    return c.json({ responses: rows, rule: 'A response is a lead. Read the official source it names; set a status only with that source, its words and its date (Delivery → set status). Decide the request itself in Review → Corrections.' });
  });

  app.post('/import', async (c) => {
    const s = c.get('staff');
    if (!isAdminRole(s.role)) return c.json({ error: 'forbidden', message: 'Administrators only' }, 403);
    try {
      const { stateDutiesImport } = await import('../jobs/state-duties-release.js');
      const r = await stateDutiesImport(db, { duties: path.join(RELEASE_DIR, 'duties.json'), delivery: path.join(RELEASE_DIR, 'delivery.json'), places: path.join(RELEASE_DIR, 'search-places.json') }, `admin: ${s.name}`);
      await audit(deps, s, 'loaded the coded release of the duties on the state (candidates)', r.release, { duties_added: r.duties.duties_added, delivery_added: r.delivery.added });
      return c.json(r);
    } catch (e) { return fail(c, e); }
  });

  app.put('/public-api', async (c) => {
    const s = c.get('staff');
    if (!s.superAdmin) return c.json({ error: 'super_admin_only', message: 'Only a Super Administrator (the owner) switches the public API of the duties on the state.' }, 403);
    const b = (await readJson(c)) as any;
    if (typeof b?.on !== 'boolean') return c.json({ error: 'invalid', message: '{ on: true | false }' }, 400);
    if (b.on && !(await db.query(`SELECT 1 FROM sd_duties WHERE state = 'published' LIMIT 1`)).rows.length) return c.json({ error: 'nothing_published', message: 'No duty is published yet: the pages would be empty.' }, 409);
    await db.query(`UPDATE sd_settings SET public_api = $1, updated_by = $2, updated_at = now() WHERE id`, [b.on, s.name]);
    await audit(deps, s, `switched the public API of the duties on the state ${b.on ? 'on' : 'off'}`, 'state-duties', { on: b.on });
    return c.json({ public_api: b.on, note: 'The site shows the pages once its switch file is rebuilt (data release step state-duties-first-release, or npm run state-duties:site-switch).' });
  });
  return app;
}
