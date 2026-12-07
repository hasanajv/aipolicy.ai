// Admin API of the records HELD by the independent source check (migration 257, pub_holds; reports/
// PUBLICATION-2026-11-24.md, "How to clear held records"), mounted at /admin/api/held behind the area "observatories".
//
//   GET  /held                 every open hold, grouped by database: the checker's reason, the addresses it checked, its
//                              proposed corrections and its evidence (?dataset=, ?state=held|published|rejected|all)
//   GET  /held/:id             one hold with the record as it stands and the edit form (proposed corrections pre-filled)
//   POST /held/:id/publish     { fixes?, summary?, note }  "Approve and publish" (fixes as proposed) or "Edit, then publish"
//                              (fixes as edited): the corrections are written as the person's own edit, then the record goes
//                              through the dataset's NORMAL publication path — observatory/store.ts submitRecord +
//                              publishRecord, Governance decideObservation (a proposal) or recordObservation (a withdrawn
//                              one). It is recorded as THIS person's approval: a real individual review.
//   POST /held/:id/reject      { reason, keep }  keep = true: "Keep held" (the note is added, the record stays held);
//                              keep = false: reject (observatory moveRecord rejected; Governance decideObservation reject).
// Every decision writes the activity log; the hold keeps who decided, when and the note.
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { observatory } from '../modules/observatory/registry.js';
import { loadRecord, moveRecord, publishRecord, submitRecord, updateRecord, ObservatoryError, relaxedChecklist, type Actor } from '../modules/observatory/store.js';
import { DECISION_RELAXED_ITEMS, DECISION_RELAXED_REQUIRED, TEMPLATE_MARK, templateSummary } from '../modules/observatory/template-summary.js';
import { correctObservation, decideObservation, recordObservation, GovError, OBSERVATION_EDITABLE } from '../modules/datasets/governance-implementation/store.js';
import { decideHold, getHold, listHolds, type Hold } from '../modules/publishing/holds.js';
import { databaseOf, memberOf } from '../modules/datasets/grouping.js';
import { patchFor } from '../jobs/initial-collections-2026-11.js';
import type { FullRecord } from '../modules/observatory/types.js';

// Phase 1 (7 Dec 2026): labelled by the 8-database grouping (modules/datasets/grouping.ts); a part of a merged database
// reads "<database>: <part>". Ids unchanged.
const DATASET_LABEL: Record<string, string> = Object.fromEntries(['impact-assessments', 'enforcement', 'accountability', 'evaluations', 'standards-implementation', 'governance-implementation']
  .map((id) => { const d = databaseOf(id)!; const m = memberOf(id)!; return [id, d.members.length === 1 ? d.name : `${d.name}: ${m.label}`]; }));

export function heldAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const person = (c: any) => { const s = c.get('staff'); return { name: s.name as string, staffId: s.id as string, role: (s.accountRole ?? s.role) as string }; };
  const fail = (c: any, e: unknown) => {
    if (e instanceof ObservatoryError) return c.json({ error: e.code, ...e.extra }, e.status as 400);
    if (e instanceof GovError) return c.json({ error: e.code, ...(e.detail ? { detail: e.detail } : {}) }, e.status);
    const pg = e as { code?: string; message?: string };
    if (pg.code === '23514' || (e instanceof Error && !pg.code)) return c.json({ error: 'invalid', message: pg.message?.slice(0, 300) }, 400);
    throw e;
  };
  const linkOf = (h: Hold) => (h.subject_type === 'obs_records' ? `#/observatory/${observatory(h.dataset)?.slug ?? h.dataset}/record/${h.subject_id}` : `#/observatory/governance?observation=${h.subject_id}`);

  /** The edit form: each proposed correction (pre-filled) and, for a record, the summary (the template text when empty). */
  async function formOf(h: Hold) {
    if (h.subject_type === 'obs_records') {
      const d = observatory(h.dataset);
      const r = d ? await loadRecord(db, d, h.subject_id) : null;
      if (!d || !r) return { record: null, form: [] };
      const cur = (k: string) => { const m = /^sources\[(\d+)\]\.([a-z_]+)$/.exec(k); return m ? (r.sources[Number(m[1])] as unknown as Record<string, unknown> | undefined)?.[m[2]!] ?? null : r[k] ?? null; };
      const form = Object.entries(h.fixes).map(([k, v]) => ({ name: k, label: d.fields.find((f) => f.name === k)?.label ?? k, current: cur(k), proposed: v }));
      // the template over the record as it would read with the proposed corrections
      let fixed: FullRecord = r;
      try { const p = patchFor(d, r, { id: r.id, verdict: 'publish_with_fixes', fixes: h.fixes }); fixed = { ...r, ...p.fields, sources: p.sources ?? r.sources } as FullRecord; } catch { /* shown as is */ }
      form.unshift({ name: 'summary', label: 'Summary', current: r.summary || null, proposed: r.summary || templateSummary(d, fixed) });
      const check = relaxedChecklist(d, r, DECISION_RELAXED_REQUIRED[h.dataset], DECISION_RELAXED_ITEMS[h.dataset]);
      return { record: { id: r.id, state: r.state, title: r.title, country: r.country, sources: r.sources.map((s) => ({ url: s.url, title: s.title, source_type: s.source_type, role: s.role })) },
        form, checklist_open: check.blocking.map((x) => x.text) };
    }
    const o = (await db.query<any>(`SELECT * FROM gov_observations WHERE id = $1`, [Number(h.subject_id)])).rows[0];
    if (!o) return { record: null, form: [] };
    const names = new Set([...Object.keys(h.fixes).filter((k) => (OBSERVATION_EDITABLE as readonly string[]).includes(k)), 'source_url', 'source_title', 'source_publisher', 'as_of']);
    return { record: { id: o.id, state: o.review_state, value: o.value_code ?? o.value_number ?? o.value_text ?? o.value_date, source_url: o.source_url, evidence_refs: o.evidence_refs },
      form: [...names].map((k) => ({ name: k, label: k.replace(/_/g, ' '), current: o[k] ?? null, proposed: k in h.fixes && typeof h.fixes[k] === 'string' && !/^remove /.test(String(h.fixes[k])) ? h.fixes[k] : o[k] ?? null })) };
  }

  app.get('/', async (c) => {
    const items = await listHolds(db, { dataset: c.req.query('dataset') || undefined, state: c.req.query('state') || undefined });
    const groups = [...new Set(items.map((h) => h.dataset))].map((dataset) => ({ dataset, label: DATASET_LABEL[dataset] ?? dataset, n: items.filter((h) => h.dataset === dataset).length,
      items: items.filter((h) => h.dataset === dataset).map((h) => ({ ...h, link: linkOf(h) })) }));
    return c.json({ total: items.length, groups });
  });
  app.get('/:id{[0-9]+}', async (c) => {
    const h = await getHold(db, Number(c.req.param('id')));
    if (!h) return c.json({ error: 'not_found' }, 404);
    return c.json({ ...h, link: linkOf(h), dataset_label: DATASET_LABEL[h.dataset] ?? h.dataset, ...(await formOf(h)) });
  });

  app.post('/:id{[0-9]+}/publish', async (c) => {
    const h = await getHold(db, Number(c.req.param('id')));
    if (!h) return c.json({ error: 'not_found' }, 404);
    if (h.state !== 'held') return c.json({ error: 'decided', state: h.state }, 409);
    const b = (await c.req.json().catch(() => null)) ?? {};
    const p = person(c);
    const note = `Approved by ${p.name} after their own review of a record held by the ${h.check_name}${typeof b.note === 'string' && b.note.trim() ? `: ${b.note.trim().slice(0, 600)}` : '.'}`;
    const fixes = b.fixes && typeof b.fixes === 'object' ? b.fixes as Record<string, unknown> : {};
    try {
      if (h.subject_type === 'obs_records') {
        const d = observatory(h.dataset);
        if (!d) return c.json({ error: 'not_found' }, 404);
        const actor: Actor = { name: p.name, kind: 'person', staffId: p.staffId };
        let r = (await loadRecord(db, d, h.subject_id)) as FullRecord | null;
        if (!r) return c.json({ error: 'not_found' }, 404);
        const patch = patchFor(d, r, { id: r.id, verdict: 'publish_with_fixes', fixes });
        if (Object.keys(patch.fields).length || patch.sources) await updateRecord(db, d, r.id, { fields: patch.fields, sources: patch.sources }, actor, { note: `Corrected before publication (held record): ${patch.applied.join(', ')}` });
        r = (await loadRecord(db, d, h.subject_id))!;
        // the person's own summary, else (when the record has none) the fixed template over the corrected record
        const template = templateSummary(d, r);
        const summary = typeof b.summary === 'string' && b.summary.trim() ? b.summary.trim() : r.summary?.trim() ? null : template;
        if (summary && summary !== r.summary) {
          const fromTemplate = summary === template;
          await updateRecord(db, d, r.id, { fields: { summary, ...(fromTemplate ? { method_note: [r.method_note, `${TEMPLATE_MARK} (api/src/modules/observatory/template-summary.ts).`].filter(Boolean).join('\n') } : {}) } }, actor,
            { note: fromTemplate ? `${TEMPLATE_MARK}.` : 'Summary written before publication (held record).' });
          r = (await loadRecord(db, d, h.subject_id))!;
        }
        if (r.state === 'candidate') await submitRecord(db, d, r.id, actor, note);
        await publishRecord(db, d, r.id, actor, { acknowledge: true, note, relaxRequired: DECISION_RELAXED_REQUIRED[h.dataset], relaxItems: DECISION_RELAXED_ITEMS[h.dataset] });
      } else {
        const id = Number(h.subject_id);
        const o = (await db.query<any>(`SELECT * FROM gov_observations WHERE id = $1`, [id])).rows[0];
        if (!o) return c.json({ error: 'not_found' }, 404);
        const patch = Object.fromEntries(Object.entries(fixes).filter(([k]) => (OBSERVATION_EDITABLE as readonly string[]).includes(k)));
        const actor = { name: p.name, staffId: p.staffId, role: p.role };
        const merged = { ...o, ...patch };
        // The check found that our own record pages are not a source a reader can open: cite the source actually read.
        if (!merged.source_url || /^https?:\/\/(www\.)?aipolicy\.ai\//.test(String(merged.source_url))) return c.json({ error: 'source_required', message: 'Cite the source you read (not a page of aipolicy.ai).' }, 400);
        if (o.review_state === 'proposed') {
          if (Object.keys(patch).length) await correctObservation(db, id, patch, p.name, 'edited before publication (held observation)');
          await decideObservation(db, id, { decision: 'confirm', note }, actor);
        } else if (o.review_state === 'withdrawn') {
          // A proposal the platform had already withdrawn: the person records the observation themselves, with its source
          // and a quotation from it (the platform's records it rested on no longer give the value).
          if (!merged.evidence_quote) return c.json({ error: 'evidence_required', message: 'Quote the passage of the source that shows the value.' }, 400);
          await recordObservation(db, { indicator_id: o.indicator_id, jurisdiction: o.jurisdiction, period: o.period, as_of: merged.as_of, value_status: o.value_status, value_code: o.value_code,
            value_number: o.value_number, value_currency: o.value_currency, value_date: o.value_date, value_text: o.value_text, source_url: merged.source_url, source_title: merged.source_title,
            source_publisher: merged.source_publisher, evidence_quote: merged.evidence_quote,
            coding_note: [o.coding_note, note].filter(Boolean).join(' '), replace: true }, actor);
        } else return c.json({ error: 'wrong_state', state: o.review_state }, 409);
      }
      await decideHold(db, h.id, 'published', { name: p.name, staffId: p.staffId }, note);
      await audit(deps, c.get('staff'), `approved and published a held record (${DATASET_LABEL[h.dataset] ?? h.dataset})`, h.subject_id, { hold: h.id, fixes: Object.keys(fixes) });
      return c.json({ ok: true, hold: await getHold(db, h.id) });
    } catch (e) { return fail(c, e); }
  });

  app.post('/:id{[0-9]+}/reject', async (c) => {
    const h = await getHold(db, Number(c.req.param('id')));
    if (!h) return c.json({ error: 'not_found' }, 404);
    if (h.state !== 'held') return c.json({ error: 'decided', state: h.state }, 409);
    const b = (await c.req.json().catch(() => null)) ?? {};
    const reason = typeof b.reason === 'string' ? b.reason.trim().slice(0, 1000) : '';
    if (reason.length < 3) return c.json({ error: 'reason_required' }, 400);
    const p = person(c);
    try {
      if (b.keep === true) {
        await decideHold(db, h.id, 'held', { name: p.name, staffId: p.staffId }, `Kept held: ${reason}`);
        await audit(deps, c.get('staff'), `kept a record held (${DATASET_LABEL[h.dataset] ?? h.dataset})`, h.subject_id, { hold: h.id });
        return c.json({ ok: true, hold: await getHold(db, h.id) });
      }
      if (h.subject_type === 'obs_records') {
        const d = observatory(h.dataset);
        const r = d ? await loadRecord(db, d, h.subject_id) : null;
        if (d && r && ['candidate', 'in_review'].includes(r.state)) await moveRecord(db, d, r.id, 'rejected', { name: p.name, kind: 'person', staffId: p.staffId }, reason);
      } else {
        const o = (await db.query<any>(`SELECT review_state FROM gov_observations WHERE id = $1`, [Number(h.subject_id)])).rows[0];
        if (o?.review_state === 'proposed') await decideObservation(db, Number(h.subject_id), { decision: 'reject', note: reason }, p);
      }
      await decideHold(db, h.id, 'rejected', { name: p.name, staffId: p.staffId }, reason);
      await audit(deps, c.get('staff'), `rejected a held record (${DATASET_LABEL[h.dataset] ?? h.dataset})`, h.subject_id, { hold: h.id });
      return c.json({ ok: true, hold: await getHold(db, h.id) });
    } catch (e) { return fail(c, e); }
  });
  return app;
}
