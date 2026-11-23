// Demo: Research → Research outputs (M7.3; the API is admin/research-outputs.ts). Sample outputs (demo-weekly.js) and sample
// links to the sample Evaluation records (demo-observatory.js). Everything stays in this browser.
import { outputs } from './demo-weekly.js';
import { EV_RECORDS } from './demo-observatory.js';

const RELATIONS = { discusses: 'Discusses the evaluation', cites: 'Cites the evaluation report', evaluates: 'Evaluates the same system', replicates: 'Replicates or re-tests it', uses_data: 'Uses its data' };
const links = [];
let next = 1;
const cmp = (u) => { try { const x = new URL(u); return `${x.host.toLowerCase().replace(/^www\./, '')}${x.pathname.replace(/\/+$/, '')}${x.search}`; } catch { return null; } };
const view = (l) => { const r = EV_RECORDS.find((x) => x.id === l.record_id); return { ...l, record_title: r?.title ?? l.record_id, record_country: r?.country ?? null, record_date: r?.date_key ?? null, record_state: r?.state ?? null }; };

export function researchOutputsDemo({ method, seg, q, body, me, can, ok, bad, log }) {
  if (seg[0] !== 'research-outputs') return null;
  if (!can('experiments')) return bad(403, 'not_allowed');
  const admin = me.role === 'admin';
  const now = () => new Date().toISOString();
  if (seg[1] === 'evaluation-records') {
    const s = (q.q ?? '').trim().toLowerCase();
    return ok({ items: EV_RECORDS.filter((r) => !['rejected', 'archived'].includes(r.state) && (!s || r.id.toLowerCase().includes(s) || r.title.toLowerCase().includes(s) || (r.country ?? '').toLowerCase() === s))
      .map((r) => ({ id: r.id, title: r.title, country: r.country, date_key: r.date_key ?? null, state: r.state })) });
  }
  if (!seg[1]) {
    if (method === 'GET') return ok({ items: outputs.map((o) => ({ ...o, links_proposed: links.filter((l) => l.output_id === o.id && l.state === 'proposed').length, links_confirmed: links.filter((l) => l.output_id === o.id && l.state === 'confirmed').length })), relations: RELATIONS });
    if (body?.classification && ['public', 'public_with_approval'].includes(body.classification) && !admin) return bad(403, 'forbidden', { message: 'Only admins classify a record as public.' });
    const r = { id: crypto.randomUUID(), slug: null, published_at: null, live: false, created_by: me.name, created_at: now(), updated_at: now(), classification: 'internal', scan: /@|confidential|internal only/i.test(`${body.summary ?? ''} ${body.title}`) ? ['email address or marker'] : [], ...body };
    outputs.unshift(r); log('added a research output (demo)', r.title); return ok({ id: r.id }, 201);
  }
  const o = outputs.find((x) => x.id === seg[1]);
  if (!o) return bad(404, 'not_found');
  if (!seg[2]) {
    if (body?.classification && ['public', 'public_with_approval'].includes(body.classification) && !admin) return bad(403, 'forbidden', { message: 'Only admins classify a record as public.' });
    Object.assign(o, body, body.classification ? { classified_by: me.name, classified_at: now() } : {});
    o.live = !!o.published_at && o.classification === 'public' && ['published', 'completed'].includes(o.status);
    return ok({ ok: true });
  }
  if (seg[2] === 'publish' || seg[2] === 'unpublish') {
    if (!admin) return bad(403, 'forbidden', { message: 'Only admins publish to the Research library.' });
    if (seg[2] === 'unpublish') { o.published_at = null; o.live = false; log('removed a research output from the library (demo)'); return ok({ ok: true }); }
    if (o.classification !== 'public') return bad(409, 'not_public', { message: 'Only an output classified Public can be shown on the website.' });
    if (!['published', 'completed'].includes(o.status)) return bad(409, 'not_ready', { message: 'Set the status to Published or Completed first.' });
    if (o.scan?.length) return bad(409, 'scan', { message: 'The text contains personal or internal details. Fix the text first.' });
    o.slug ??= o.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
    o.published_at ??= now(); o.reviewed_by = me.name; o.reviewed_at = now(); o.live = true;
    log('published a research output to the library (demo)'); return ok({ ok: true, slug: o.slug, path: `/research/output/?slug=${o.slug}` });
  }
  if (seg[2] !== 'links') return bad(404, 'not_found');
  const mine = () => links.filter((l) => l.output_id === o.id).sort((a, b) => (a.state === 'proposed' ? -1 : 0) - (b.state === 'proposed' ? -1 : 0) || b.id - a.id).map(view);
  if (!seg[3] && method === 'GET') return ok({ output: { id: o.id, title: o.title, url: o.url ?? null, doi: o.doi ?? null }, items: mine(), relations: RELATIONS });
  if (!seg[3] && method === 'POST') {
    const r = EV_RECORDS.find((x) => x.id === body.record_id);
    if (!r) return bad(400, 'not_an_evaluation', { message: 'Only records of the Evaluation observatory can be linked.' });
    if (links.some((l) => l.output_id === o.id && l.record_id === r.id)) return bad(409, 'already_linked', { message: 'This output already has a link to that record.' });
    links.push({ id: next++, output_id: o.id, record_id: r.id, relation: body.relation ?? 'discusses', state: 'proposed', origin: 'person', rule: null, note: body.note ?? null, proposed_by: me.name, proposed_at: now(), decided_by: null, decided_at: null, decision_note: null });
    log('proposed a link from a research output to an evaluation record (demo)', `${o.title} → ${r.id}`); return ok({ state: 'proposed' }, 201);
  }
  if (seg[3] === 'suggest') {
    const target = cmp(o.url), doi = o.doi?.toLowerCase();
    let n = 0;
    for (const r of EV_RECORDS) {
      if (['rejected', 'archived'].includes(r.state) || links.some((l) => l.output_id === o.id && l.record_id === r.id)) continue;
      const s = (r.sources ?? []).find((x) => (target && cmp(x.url) === target) || (doi && x.url.toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, '') === doi));
      if (s) { links.push({ id: next++, output_id: o.id, record_id: r.id, relation: 'discusses', state: 'proposed', origin: 'rule', rule: `same address: ${s.url}`, note: null, proposed_by: 'rule', proposed_at: now(), decided_by: null, decided_at: null, decision_note: null }); n++; }
    }
    return ok({ ok: true, proposed: n, ...(target || doi ? {} : { message: 'The output has no address or DOI to look for.' }) });
  }
  const l = links.find((x) => x.output_id === o.id && x.id === Number(seg[3]));
  if (!l) return bad(404, 'not_found');
  if (seg[4] === 'confirm' || seg[4] === 'reject') {
    if (l.state !== 'proposed') return bad(409, 'not_proposed', { message: 'Only a proposed link can be confirmed or rejected.' });
    if (seg[4] === 'reject' && !body?.note) return bad(400, 'reason_required', { message: 'Say why the link is rejected.' });
    Object.assign(l, { state: seg[4] === 'confirm' ? 'confirmed' : 'rejected', decided_by: me.name, decided_at: now(), decision_note: body?.note ?? null, relation: body?.relation ?? l.relation });
    log(`${l.state} a link from a research output to an evaluation record (demo)`, `${o.title} → ${l.record_id}`); return ok({ ok: true, state: l.state });
  }
  if (seg[4] === 'reopen') { if (l.state === 'proposed') return bad(409, 'not_decided'); Object.assign(l, { state: 'proposed', decided_by: null, decided_at: null, decision_note: null }); return ok({ ok: true, state: 'proposed' }); }
  return bad(404, 'not_found');
}
