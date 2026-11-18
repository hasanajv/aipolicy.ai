// Demo backend for Sources & datasets → Entities, Duplicate review and Evidence (canonical entities, documents and claims).
// SAMPLE DATA ONLY: every entity, document, quotation and claim below is invented for the demo build ("Sample … (demo)"
// in its name or "example.org" in its address), every count is a sample figure, and nothing is fetched, saved or sent.
// Real data come from GET /admin/api/entities and /admin/api/evidence.

const TYPES = { CTRY: 'Country', JUR: 'Jurisdiction (sub-national, supranational or international)', AUTH: 'Public authority', DEPT: 'Department or unit of an authority',
  INST: 'Institution (public-authority status not coded)', ORG: 'Organisation (legal form not established)', CO: 'Company', SYS: 'AI system', MOD: 'AI model', LAW: 'Law or regulation', STD: 'Standard', CASE: 'Legal case', PUB: 'Research publication' };
const STATUSES = { candidate: 'Candidate (not yet confirmed by a person)', active: 'Active', historical: 'Historical', merged: 'Merged into another entity', rejected: 'Rejected (not an entity)' };
const CONFIDENCE = { high: 'From a reference list or a dataset record', medium: 'From a structured field of an official register', low: 'From a free-text field' };
const ALIAS_KINDS = { name: 'Preferred name', alias: 'Other name', spelling: 'Other spelling found in a source', translation: 'Translation', historical: 'Former name', abbreviation: 'Abbreviation', legal_form_variant: 'Legal-form variant' };
const MATCH = { dataset_ref: 'Is the dataset record itself', same_name: 'Same folded name in the same scope', created: 'New candidate created from this name', ambiguous: 'Several entities carry this name (not resolved)', not_a_name: 'Not an organisation name', person: 'Assigned by a person' };
const ROLES = { public_body: 'Public body (Register entry)', developer: 'Developer', deployer: 'Deployer', issuing_institution: 'Issuing institution', subnational_unit: 'Sub-national unit' };
const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString();
const now = () => new Date().toISOString();
let seq = 1000;

const ent = (id, type, name, o = {}) => ({ id, type, name, name_original: null, language: 'en', country: null, jurisdiction: null, parent_id: null, attributes: {}, status: 'candidate', confidence: 'medium',
  merged_into: null, dataset_ref: null, origin: 'algo_systems', pub_state: 'internal', managed_by_person: false, notes: null, created_by: 'entities-sync', created_at: ago(30), updated_at: ago(30), synced_at: ago(2), ...o });
const entities = [
  ent('E-CTRY-0A1B2C3D4E', 'CTRY', 'Netherlands', { country: 'NL', jurisdiction: 'NL', status: 'active', confidence: 'high', origin: 'countries', attributes: { kind: 'country', region: 'Europe', subregion: 'Western Europe' } }),
  ent('E-AUTH-1111111111', 'AUTH', 'Sample municipality (demo)', { country: 'NL', language: 'nl', attributes: { register_body_type: 'municipality' } }),
  ent('E-AUTH-2222222222', 'AUTH', 'Sample data protection authority (demo)', { country: 'NL', confidence: 'high', origin: 'intel_institutions', dataset_ref: 'institutions:00000000-0000-4000-8000-000000000001', attributes: { native_type: 'data_protection_authority' } }),
  ent('E-AUTH-3333333333', 'AUTH', 'Sample federal department (demo)', { country: 'US' }),
  ent('E-DEPT-4444444444', 'DEPT', 'Sample office of science (demo)', { country: 'US', parent_id: 'E-AUTH-3333333333' }),
  ent('E-ORG-5555555555', 'ORG', 'Sample software vendor (demo)', { confidence: 'low' }),
  ent('E-ORG-6666666666', 'ORG', 'Sample software vendor B.V. (demo)', { confidence: 'low' }),
  ent('E-CO-7777777777', 'CO', 'Sample platform company (demo)', { confidence: 'low', origin: 'im_cases', attributes: { stated_deployer_type: 'company' } }),
  ent('E-LAW-8888888888', 'LAW', 'Sample algorithm transparency act (demo)', { country: 'NL', confidence: 'high', origin: 'intel_records', dataset_ref: 'legal:00000000-0000-4000-8000-000000000002', attributes: { subtype: 'law', legal_status: 'adopted' } }),
];
const aliases = {};
const alias = (e, a, kind = 'name', language = 'en', source = 'algo_systems.public_body') => (aliases[e] ??= []).push({ id: ++seq, alias: a, language, kind, source, created_by: 'entities-sync', created_at: ago(30) });
for (const e of entities) alias(e.id, e.name, 'name', e.language, e.origin === 'countries' ? 'countries.name' : `${e.origin}.name`);
alias('E-CTRY-0A1B2C3D4E', 'Pays-Bas', 'translation', 'fr', 'Intl.DisplayNames(fr)'); alias('E-CTRY-0A1B2C3D4E', 'Niederlande', 'translation', 'de', 'Intl.DisplayNames(de)');
alias('E-DEPT-4444444444', 'Sample federal department (demo) — Sample office of science (demo)', 'alias');
alias('E-AUTH-2222222222', 'SDPA', 'abbreviation');
const identifiers = { 'E-CTRY-0A1B2C3D4E': [['aipolicy:country', 'NL', 'countries.code'], ['iso3166-1-alpha2', 'NL', 'countries.code'], ['iso3166-1-alpha3', 'NLD', 'i18n-iso-countries (ISO 3166-1 table)'], ['iso3166-1-numeric', '528', 'i18n-iso-countries (ISO 3166-1 table)']]
  .map(([scheme, value, source]) => ({ scheme, value, source, verified: false, created_by: 'entities-sync', created_at: ago(30) })),
  'E-AUTH-2222222222': [{ scheme: 'aipolicy:institution', value: '00000000-0000-4000-8000-000000000001', source: 'intel_institutions.id', verified: false, created_by: 'entities-sync', created_at: ago(30) }] };
const mention = (e, subject_type, subject_id, field, raw, role, match = 'same_name', confidence = 'medium', title = 'Sample record (demo)') =>
  ({ id: ++seq, entity_id: e, subject_type, subject_id, field, ordinal: 0, raw_value: raw, name: raw, role, country_scope: null, match, confidence, signals: {}, gone_at: null, subject_title: title });
const mentions = [
  mention('E-AUTH-1111111111', 'algo_systems', 'AR-DEMO-1', 'public_body', 'Sample municipality (demo)', 'public_body', 'created'),
  mention('E-AUTH-1111111111', 'algo_systems', 'AR-DEMO-2', 'public_body', 'sample municipality (demo)', 'public_body'),
  mention('E-AUTH-1111111111', 'im_cases', 'IM-DEMO-1', 'deployer', 'Sample municipality (demo)', 'deployer', 'same_name', 'low', 'Sample case (demo)'),
  mention('E-AUTH-2222222222', 'algo_systems', 'AR-DEMO-3', 'public_body', 'Sample Data Protection Authority (demo)', 'public_body'),
  mention('E-DEPT-4444444444', 'algo_systems', 'AR-DEMO-4', 'public_body', 'Sample federal department (demo) — Sample office of science (demo)', 'public_body', 'created'),
  mention('E-ORG-5555555555', 'algo_systems', 'AR-DEMO-1', 'developer', 'Sample software vendor (demo)', 'developer', 'created', 'low'),
  mention('E-ORG-6666666666', 'algo_systems', 'AR-DEMO-2', 'developer', 'Sample software vendor B.V. (demo) – https://vendor.example.org', 'developer', 'created', 'low'),
  mention('E-CO-7777777777', 'im_cases', 'IM-DEMO-1', 'developer', 'Sample platform company (demo)', 'developer', 'created', 'low', 'Sample case (demo)'),
];
const review = [
  { id: 1, left_id: 'E-ORG-5555555555', right_id: 'E-ORG-6666666666', score: 0.9, signals: { method: 'loose_name', same_country: true }, state: 'open', decided_by: null, decided_at: null, decision_note: null, created_at: ago(2) },
  { id: 2, left_id: 'E-AUTH-1111111111', right_id: 'E-AUTH-2222222222', score: 0.76, signals: { method: 'name_trgm', same_country: true }, state: 'distinct', decided_by: 'Valon Hasanaj', decided_at: ago(20), decision_note: 'Sample decision: two different bodies.', created_at: ago(24) },
];
const merges = [];
const changes = Object.fromEntries(entities.map((e) => [e.id, [{ id: ++seq, at: e.created_at, actor: 'entities-sync', action: 'created', changes: {}, note: `first named in ${e.origin} (sample)` }]]));

const find = (id) => entities.find((e) => e.id === id);
const live = () => entities.filter((e) => e.status !== 'merged');
const side = (e) => ({ id: e.id, type: e.type, name: e.name, country: e.country, status: e.status, origin: e.origin, dataset_ref: e.dataset_ref, parent_name: find(e.parent_id)?.name ?? null,
  mentions: mentions.filter((m) => m.entity_id === e.id).length, aliases: (aliases[e.id] ?? []).map((a) => a.alias) });
const note = (id, actor, action, ch = {}, n = null) => (changes[id] ??= []).unshift({ id: ++seq, at: now(), actor, action, changes: ch, note: n });

function merge(fromId, intoId, reason, me, candidate) {
  const from = find(fromId), into = find(intoId);
  if (!from || !into) return { error: [404, 'not_found'] };
  if (from.status === 'merged' || into.status === 'merged') return { error: [409, 'merged'] };
  const moved = { aliases: (aliases[fromId] ?? []).map((a) => ({ id: a.id, kind: a.kind })), mentions: mentions.filter((m) => m.entity_id === fromId).map((m) => m.id), identifiers: (identifiers[fromId] ?? []).length, from_status: from.status };
  aliases[intoId] = [...(aliases[intoId] ?? []), ...(aliases[fromId] ?? []).map((a) => ({ ...a, kind: a.kind === 'name' ? 'alias' : a.kind }))]; aliases[fromId] = [];
  identifiers[intoId] = [...(identifiers[intoId] ?? []), ...(identifiers[fromId] ?? [])]; identifiers[fromId] = [];
  for (const m of mentions) if (m.entity_id === fromId) m.entity_id = intoId;
  Object.assign(from, { status: 'merged', merged_into: intoId });
  const g = { id: ++seq, from_id: fromId, into_id: intoId, reason, actor: me.name, at: now(), undone_at: null, undone_by: null, undo_reason: null, moved, candidate };
  merges.unshift(g);
  for (const r of review) if ([r.left_id, r.right_id].sort().join() === [fromId, intoId].sort().join()) Object.assign(r, { state: 'merged', decided_by: me.name, decided_at: now(), decision_note: reason });
  note(fromId, me.name, 'merged_into', { merged_into: [null, intoId] }, reason); note(intoId, me.name, 'merged', { absorbed: fromId }, reason);
  return { merge_id: g.id, moved: { aliases: moved.aliases.length, mentions: moved.mentions.length, identifiers: moved.identifiers, children: 0 } };
}

export function entitiesDemo({ method, seg, q, body, me, can, ok, bad, log }) {
  if (seg[0] === 'evidence') return evidenceDemo({ method, seg, q, can, ok, bad, log });
  if (seg[0] !== 'entities') return null;
  if (!can('sources')) return bad(403, 'not_allowed');
  const id = seg[1] ? decodeURIComponent(seg[1]) : null;
  if (!id && method === 'GET') {
    let list = q.status ? entities.filter((e) => e.status === q.status) : live();
    const qq = (q.q ?? '').trim().toLowerCase();
    if (qq) list = list.filter((e) => e.id.toLowerCase() === qq || (aliases[e.id] ?? []).some((a) => a.alias.toLowerCase().includes(qq)) || (identifiers[e.id] ?? []).some((i) => i.value.toLowerCase() === qq));
    if (q.type) list = list.filter((e) => e.type === q.type);
    if (q.country) list = list.filter((e) => e.country === q.country);
    if (q.review === '1') list = list.filter((e) => review.some((r) => r.state === 'open' && (r.left_id === e.id || r.right_id === e.id)));
    const by_type = live().reduce((o, e) => ({ ...o, [e.type]: (o[e.type] ?? 0) + 1 }), {});
    return ok({ items: list.map((e) => ({ ...e, parent_name: find(e.parent_id)?.name ?? null, mentions: mentions.filter((m) => m.entity_id === e.id).length, aliases: (aliases[e.id] ?? []).length,
      open_review: review.filter((r) => r.state === 'open' && (r.left_id === e.id || r.right_id === e.id)).length })), total: list.length, page: 1, pageSize: 50,
      summary: { total: live().length, candidates: live().filter((e) => e.status === 'candidate').length, merged: entities.length - live().length, open_review: review.filter((r) => r.state === 'open').length, ambiguous: 1, last_sync: ago(2), by_type } });
  }
  if (id === 'meta') return ok({ types: TYPES, statuses: STATUSES, confidence: CONFIDENCE, alias_kinds: ALIAS_KINDS, match: MATCH, roles: ROLES });
  if (id === 'sync' && method === 'POST') { log('synchronised the canonical entities'); return ok({ stats: { entities_created: {}, entities_updated: 0, mentions_created: 0, mentions_updated: 0, mentions_unchanged: mentions.length, mentions_gone: 0, candidates_created: 0 } }); }
  if (id === 'review' && !seg[2]) {
    const st = q.state || 'open';
    const list = review.filter((r) => r.state === st && (!q.method || r.signals.method === q.method)).map((r) => ({ ...r, left: side(find(r.left_id)), right: side(find(r.right_id)) }))
      .filter((r) => !q.type || r.left.type === q.type || r.right.type === q.type);
    return ok({ items: list, total: list.length, page: 1, pageSize: 50, counts: review.reduce((o, r) => ({ ...o, [r.state]: (o[r.state] ?? 0) + 1 }), {}) });
  }
  if (id === 'review' && method === 'POST') {
    const r = review.find((x) => x.id === Number(seg[2]));
    if (!r) return bad(404, 'not_found');
    if (!body?.reason || body.reason.trim().length < 3) return bad(400, 'invalid');
    if (body.decision === 'merge') {
      if (body.confirm !== true) return bad(400, 'confirm', { message: 'A merge needs confirmation.' });
      const res = merge(body.keep === r.left_id ? r.right_id : r.left_id, body.keep, body.reason, me, r.id);
      if (res.error) return bad(...res.error);
      log('merged two entities (duplicate review)', String(r.id)); return ok(res);
    }
    Object.assign(r, body.decision === 'reopen' ? { state: 'open', decided_by: null, decided_at: null, decision_note: body.reason } : { state: body.decision === 'distinct' ? 'distinct' : 'deferred', decided_by: me.name, decided_at: now(), decision_note: body.reason });
    log(`decided a duplicate-review item: ${body.decision}`, String(r.id)); return ok({ ok: true });
  }
  if (id === 'merges' && seg[3] === 'undo' && method === 'POST') {
    const g = merges.find((x) => x.id === Number(seg[2]));
    if (!g) return bad(404, 'not_found');
    if (g.undone_at) return bad(409, 'undone', { message: 'This merge has already been undone.' });
    const from = find(g.from_id);
    aliases[g.from_id] = (aliases[g.into_id] ?? []).filter((a) => g.moved.aliases.some((m) => m.id === a.id)).map((a) => ({ ...a, kind: g.moved.aliases.find((m) => m.id === a.id).kind }));
    aliases[g.into_id] = (aliases[g.into_id] ?? []).filter((a) => !g.moved.aliases.some((m) => m.id === a.id));
    for (const m of mentions) if (g.moved.mentions.includes(m.id)) m.entity_id = g.from_id;
    Object.assign(from, { status: g.moved.from_status, merged_into: null });
    Object.assign(g, { undone_at: now(), undone_by: me.name, undo_reason: body?.reason ?? '' });
    for (const r of review) if (r.id === g.candidate) Object.assign(r, { state: 'open', decided_by: null, decided_at: null });
    note(g.from_id, me.name, 'unmerged', { merged_into: [g.into_id, null] }, body?.reason); note(g.into_id, me.name, 'unmerged', { released: g.from_id }, body?.reason);
    log('undid an entity merge', String(g.id)); return ok({ ok: true });
  }
  const e = find(id);
  if (!e) return bad(404, 'not_found');
  if (!seg[2] && method === 'GET') {
    const my = mentions.filter((m) => m.entity_id === id);
    const byRole = Object.values(my.reduce((o, m) => { const k = `${m.subject_type}|${m.role}`; o[k] ??= { subject_type: m.subject_type, role: m.role, n: 0 }; o[k].n++; return o; }, {}));
    return ok({ entity: { ...e, parent_name: find(e.parent_id)?.name ?? null, merged_into_name: find(e.merged_into)?.name ?? null }, aliases: aliases[id] ?? [], identifiers: identifiers[id] ?? [],
      mentions: { total: my.length, by_role: byRole, items: my, page: 1, pageSize: 100 },
      records: e.type === 'CTRY' ? [{ dataset: 'Algorithm Register', n: 1234 }, { dataset: 'Incident Map', n: 12 }, { dataset: 'Law & Standards records', n: 9 }, { dataset: 'Law & Standards institutions', n: 4 }, { dataset: 'Source registry', n: 6 }] : [],
      children: entities.filter((c) => c.parent_id === id && c.status !== 'merged').map((c) => ({ id: c.id, type: c.type, name: c.name, status: c.status })),
      merges: merges.filter((g) => g.from_id === id || g.into_id === id).map((g) => ({ ...g, from_name: find(g.from_id).name, into_name: find(g.into_id).name, mentions_moved: g.moved.mentions.length, aliases_moved: g.moved.aliases.length })),
      review: review.filter((r) => r.left_id === id || r.right_id === id).map((r) => { const o = find(r.left_id === id ? r.right_id : r.left_id); return { id: r.id, score: r.score, signals: r.signals, state: r.state, other_id: o.id, other_name: o.name, other_type: o.type, other_country: o.country, other_status: o.status }; }),
      changes: changes[id] ?? [] });
  }
  if (e.status === 'merged' && method !== 'GET') return bad(409, 'merged', { message: 'This entity was merged into another; edit that one (or undo the merge).' });
  if (!seg[2] && method === 'PUT') {
    const diff = {};
    for (const k of ['name', 'name_original', 'language', 'type', 'country', 'status', 'parent_id', 'notes']) if (body?.[k] !== undefined && (body[k] ?? null) !== (e[k] ?? null)) diff[k] = [e[k] ?? null, body[k] ?? null];
    for (const [k, [, v]] of Object.entries(diff)) e[k] = v;
    if (diff.name) { aliases[id] = (aliases[id] ?? []).map((a) => (a.kind === 'name' ? { ...a, kind: 'alias', source: 'admin (earlier preferred name)' } : a)); alias(id, e.name, 'name', e.language, 'admin'); }
    if (Object.keys(diff).length) { e.managed_by_person = true; note(id, me.name, 'edited', diff, body?.reason ?? null); log('edited an entity', id); }
    return ok({ ok: true, changes: diff });
  }
  if (seg[2] === 'aliases' && method === 'POST') {
    if (!body?.alias?.trim()) return bad(400, 'invalid');
    if ((aliases[id] ?? []).some((a) => a.alias.toLowerCase() === body.alias.trim().toLowerCase() && a.kind === body.kind)) return bad(409, 'exists', { message: 'This name is already recorded with that kind.' });
    alias(id, body.alias.trim(), body.kind, body.language ?? null, 'admin'); note(id, me.name, 'alias_added', { alias: body.alias, kind: body.kind }); log('added a name to an entity', id);
    return ok({ id: seq }, 201);
  }
  if (seg[2] === 'aliases' && method === 'DELETE') {
    const a = (aliases[id] ?? []).find((x) => x.id === Number(seg[3]));
    if (!a) return bad(404, 'not_found');
    if (a.kind === 'name') return bad(400, 'preferred_name', { message: 'The preferred name cannot be removed; rename the entity instead.' });
    aliases[id] = aliases[id].filter((x) => x !== a); note(id, me.name, 'alias_removed', { alias: a.alias, kind: a.kind }); log('removed a name from an entity', id);
    return ok({ ok: true });
  }
  if (seg[2] === 'identifiers' && method === 'POST') {
    if (Object.values(identifiers).flat().some((i) => i.scheme === body?.scheme && i.value === body?.value)) return bad(409, 'exists', { message: 'This identifier is already recorded.' });
    (identifiers[id] ??= []).push({ scheme: body.scheme, value: body.value, source: 'admin', verified: true, created_by: me.name, created_at: now() }); note(id, me.name, 'identifier_added', { scheme: body.scheme, value: body.value }); log('added an identifier to an entity', id);
    return ok({ ok: true }, 201);
  }
  if (seg[2] === 'identifiers' && method === 'DELETE') {
    identifiers[id] = (identifiers[id] ?? []).filter((i) => !(i.source === 'admin' && i.scheme === q.scheme && i.value === q.value)); note(id, me.name, 'identifier_removed', { scheme: q.scheme, value: q.value }); log('removed an identifier from an entity', id);
    return ok({ ok: true });
  }
  if (seg[2] === 'merge' && method === 'POST') {
    if (body?.confirm !== true) return bad(400, 'invalid');
    const res = merge(id, body.into, body.reason, me);
    if (res.error) return bad(...res.error);
    log('merged two entities', id); return ok(res);
  }
  if (seg[2] === 'split' && method === 'POST') {
    if (body?.confirm !== true || !body?.name) return bad(400, 'invalid');
    const nid = `E-${e.type}-${(++seq).toString(16).toUpperCase().padStart(10, '0')}`;
    entities.push(ent(nid, e.type, body.name, { country: e.country, status: 'active', origin: 'admin', managed_by_person: true, created_by: me.name, created_at: now() }));
    aliases[nid] = (aliases[id] ?? []).filter((a) => (body.alias_ids ?? []).includes(a.id)); aliases[id] = (aliases[id] ?? []).filter((a) => !(body.alias_ids ?? []).includes(a.id)); alias(nid, body.name, 'name', e.language, 'admin (split)');
    for (const m of mentions) if ((body.mention_ids ?? []).includes(m.id)) Object.assign(m, { entity_id: nid, match: 'person' });
    review.push({ id: ++seq, left_id: id < nid ? id : nid, right_id: id < nid ? nid : id, score: 0, signals: { method: 'split' }, state: 'distinct', decided_by: me.name, decided_at: now(), decision_note: body.reason, created_at: now() });
    note(nid, me.name, 'split_from', { from: id }, body.reason); note(id, me.name, 'split', { into: nid }, body.reason); log('split an entity', id);
    return ok({ id: nid }, 201);
  }
  return bad(404, 'not_found');
}

// ---------------------------------------------------------------- evidence (documents, passages, claims)

const METHODS = { source_field: 'Copied from a field of the source', keyword_rule: 'Derived by a fixed rule (keyword rule or program comparison)', ai: 'AI-assisted extraction or assessment', human: 'Entered or assessed by a person', imported_snapshot: 'Imported from a research snapshot (the producing method is not recorded on the row)' };
const COLLECTION = { register_dataset: 'Register dataset file or page', snapshot_citation: 'Cited by a research snapshot', verification_check: 'Retrieved by the verification engine', crawler: 'Retrieved by the crawler', manual: 'Added by hand' };
const RETRIEVAL_STATE = { retrieved: 'Retrieved at least once', retrieval_failed: 'Retrieval attempted, never succeeded', cited_not_retrieved: 'Cited, never retrieved by the platform' };
const DIMENSIONS = {
  source_accessibility: { retrieved: 'Retrieved', blocked: 'Blocked (robots.txt, 401/403, challenge, paywall)', broken: 'Broken (404/410)', error: 'Error', not_attempted: 'Not attempted', not_collected_paid: 'Not collected: paid access' },
  source_authority: { tier1_official_primary: 'Tier 1 · official primary', tier2_igo: 'Tier 2 · intergovernmental or standards body', tier3_reputable_secondary: 'Tier 3 · reputable secondary', tier4_other: 'Tier 4 · other' },
  retrieval: { retrieved_and_read: 'Retrieved and read', retrieved_not_readable: 'Retrieved, no readable text', retrieved_not_assessed: 'Retrieved, not assessed', not_retrieved: 'Not retrieved' },
  claim_support: { supported: 'Supported', partly_supported: 'Partly supported', not_stated: 'Not stated in the source', contradicted: 'Contradicted', not_assessed: 'Not assessed' },
  classification_confidence: { stated_by_source: 'Stated by the source', extracted: 'Extracted', keyword_rule: 'Keyword rule', ai_suggested: 'AI-suggested', human_confirmed: 'Confirmed by a person', not_coded: 'Not coded' },
  human_review: { individually_reviewed: 'Reviewed individually by a person', bulk_published_no_individual_review: 'Bulk-published, not individually reviewed', not_reviewed: 'Not reviewed', rejected: 'Rejected' },
};
const DOC_TEXT = 'Sample stored text (demo). Article 4. The authority shall publish a register of the algorithmic systems used by public bodies. Further sample text.';
const doc = (id, url, title, o = {}) => ({ id, url, url_key: url, title, publisher: 'Sample publisher (demo)', language: 'en', licence: null, source_id: null, collection_method: 'verification_check', storage_class: 'public_source',
  retrieval_state: 'retrieved', first_seen_at: ago(48), created_at: ago(48), updated_at: ago(2), synced_at: ago(2), ...o });
const docs = [
  doc('00000000-0000-4000-8000-0000000000d1', 'https://gov.example.org/sample-act', 'Sample algorithm transparency act (demo)'),
  doc('00000000-0000-4000-8000-0000000000d2', 'https://register.example.org/export.csv', 'Sample national register (demo)', { collection_method: 'register_dataset', licence: 'Sample CC0', source_id: 'demo-sample-national-register' }),
  doc('00000000-0000-4000-8000-0000000000d3', 'https://court.example.org/sample-ruling', 'Sample court ruling (demo)', { collection_method: 'snapshot_citation' }),
  doc('00000000-0000-4000-8000-0000000000d4', 'https://blocked.example.org/page', 'Sample page that refused automated access (demo)', { retrieval_state: 'retrieval_failed', collection_method: 'verification_check' }),
];
const versions = { '00000000-0000-4000-8000-0000000000d1': [{ id: 1, retrieved_at: ago(30), retrieved_by: 'verify-engine 1.1 (http)', http_status: 200, access: 'ok', content_retrieved: true, mime: 'text/html', bytes: 48211, checksum_sha256: 'a3f1c0de5a3f1c0de5a3f1c0de5a3f1c0de5a3f1c0de5a3f1c0de5a3f1c0de5a3', text_path: 'evidence/sample.txt', text_chars: DOC_TEXT.length }],
  '00000000-0000-4000-8000-0000000000d2': [{ id: 2, retrieved_at: ago(40), retrieved_by: 'Register snapshot (demo-sample-national-register)', http_status: null, content_retrieved: true, source_updated: '2026-05-14' }],
  '00000000-0000-4000-8000-0000000000d3': [{ id: 3, retrieved_at: ago(60), retrieved_by: 'Incident Map research snapshot (as recorded)', http_status: 200 }],
  '00000000-0000-4000-8000-0000000000d4': [{ id: 4, retrieved_at: ago(30), retrieved_by: 'verify-engine 1.0 (http)', http_status: null, access: 'blocked_robots', content_retrieved: false }] };
const start = DOC_TEXT.indexOf('The authority shall'), QLEN = DOC_TEXT.indexOf('bodies.') + 'bodies.'.length - start;
const passages = { '00000000-0000-4000-8000-0000000000d1': [{ id: 11, version_id: 1, page: null, section: null, char_start: start, char_end: start + QLEN, text: DOC_TEXT.slice(start, start + QLEN), language: 'en', located_by: 'program:exact' }],
  '00000000-0000-4000-8000-0000000000d3': [{ id: 12, version_id: 3, page: null, section: null, char_start: null, char_end: null, text: 'Sample quotation recorded by the research snapshot (demo).', language: 'en', located_by: 'no_text' }] };
const claim = (id, o) => ({ id, subject_type: 'intel_records', subject_id: 'sample-record (demo)', field: 'record', claim_text: null, value: null, quote: null, page: null, section: null, location: null, method: 'imported_snapshot', method_note: null,
  source_accessibility: null, source_authority: null, retrieval: null, claim_support: 'not_assessed', claim_support_method: null, quote_found: null, quote_found_basis: null, value_in_text: null, classification_confidence: null,
  human_review: 'bulk_published_no_individual_review', passage_id: null, legacy_missing_at: null, ...o });
const claims = { '00000000-0000-4000-8000-0000000000d1': [
  claim(21, { method_note: 'Snapshot 2026-11 publication (sample)', source_authority: 'tier1_official_primary' }),
  claim(22, { field: 'title', claim_text: 'Sample algorithm transparency act (demo)', quote: DOC_TEXT.slice(start, start + QLEN), method: 'ai', method_note: 'verify-engine 1.1 with a sample model', source_accessibility: 'retrieved', source_authority: 'tier1_official_primary', retrieval: 'retrieved_and_read',
    claim_support: 'supported', claim_support_method: 'ai_assisted', quote_found: true, quote_found_basis: 'program:evidence_text (case and whitespace normalised)', value_in_text: true, human_review: 'not_reviewed', passage_id: 11 }),
  claim(23, { field: 'status', claim_text: 'In force', method: 'ai', source_accessibility: 'retrieved', source_authority: 'tier1_official_primary', retrieval: 'retrieved_and_read', claim_support: 'not_stated', claim_support_method: 'ai_assisted', human_review: 'not_reviewed' })],
  '00000000-0000-4000-8000-0000000000d2': [claim(24, { subject_type: 'algo_systems', subject_id: 'AR-DEMO-1', claim_text: 'Entry AR-DEMO-1 of Sample national register (demo)', location: 'record=AR-DEMO-1', method: 'source_field', source_accessibility: 'retrieved', source_authority: 'tier1_official_primary', retrieval: 'retrieved_and_read', classification_confidence: 'stated_by_source', human_review: 'not_reviewed' }),
    claim(25, { subject_type: 'algo_systems', subject_id: 'AR-DEMO-1', field: 'technology', claim_text: 'technology: machine_learning', method: 'keyword_rule', source_accessibility: 'retrieved', source_authority: 'tier1_official_primary', retrieval: 'retrieved_and_read', classification_confidence: 'keyword_rule', human_review: 'not_reviewed' })],
  '00000000-0000-4000-8000-0000000000d3': [claim(26, { subject_type: 'im_cases', subject_id: 'IM-DEMO-1', claim_text: 'Sample: the ruling and the order (demo).', quote: 'Sample quotation recorded by the research snapshot (demo).', source_accessibility: 'not_attempted', retrieval: 'retrieved_not_assessed', passage_id: 12 })],
  '00000000-0000-4000-8000-0000000000d4': [claim(27, { method: 'keyword_rule', source_accessibility: 'blocked', source_authority: 'tier3_reputable_secondary', retrieval: 'not_retrieved', human_review: 'not_reviewed' })] };

function evidenceDemo({ method, seg, q, can, ok, bad, log }) {
  if (!can('sources')) return bad(403, 'not_allowed');
  const all = Object.values(claims).flat();
  const count = (list, k) => Object.entries(list.reduce((o, x) => ({ ...o, [x[k] ?? 'null']: (o[x[k] ?? 'null'] ?? 0) + 1 }), {})).map(([k, n]) => ({ k: k === 'null' ? null : k, n }));
  if (!seg[1] && method === 'GET') return ok({ documents: docs.length, versions: Object.values(versions).flat().length, passages: Object.values(passages).flat().length, claims: all.length, superseded: 0, source_row_missing: 0,
    with_quote: all.filter((c) => c.quote).length, last_sync: ago(2), by_origin: [{ k: 'intel_source_checks', n: 3 }, { k: 'algo_systems', n: 2 }, { k: 'im_sources', n: 1 }, { k: 'intel_evidence', n: 1 }],
    by_method: count(all, 'method'), by_support: count(all, 'claim_support'), by_human_review: count(all, 'human_review'), by_accessibility: count(all, 'source_accessibility'),
    quote_found: count(all.filter((c) => c.quote).map((c) => ({ q: c.quote_found == null ? 'not checked' : String(c.quote_found) })), 'q'),
    documents_by_collection: count(docs, 'collection_method'), documents_by_retrieval: count(docs, 'retrieval_state'), passages_located: [],
    vocab: { methods: METHODS, collection: COLLECTION, retrieval_state: RETRIEVAL_STATE, dimensions: DIMENSIONS } });
  if (seg[1] === 'storage' && method === 'GET') return ok({ root_configured: true, retention: 'No time limit (owner decision, 18 November 2026): stored source documents are never deleted automatically.',
    raw: { files: 2, bytes: '183422', first: ago(72), last: ago(3) }, raw_by_type: [{ k: 'text/csv', n: 1, bytes: '135211' }, { k: 'text/html', n: 1, bytes: '48211' }],
    versions: { raw_stored: 2, metadata_only: 1, connector: 3, all_versions: Object.values(versions).flat().length + 3, texts: 2 },
    by_source: [{ k: 'demo-sample-register', name: 'Sample national algorithm register (demo)', documents: 1, versions: 2, bytes: '135211', metadata_only: 0 }, { k: 'demo-sample-dpa-news', name: 'Sample data-protection authority news (demo)', documents: 2, versions: 2, bytes: '48211', metadata_only: 1 }],
    by_language: [{ k: 'en', n: 2 }, { k: 'de', n: 1 }], disk: [{ dir: 'raw', files: 2, bytes: 183422, complete: true }, { dir: 'text', files: 2, bytes: 20311, complete: true }, { dir: 'evidence', files: 1, bytes: 9120, complete: true }] });
  if (seg[1] === 'submit' && method === 'POST') { log('submitted a document by hand'); return ok({ document_id: docs[0].id, version_id: 1, version_no: 1, changed: true, storage: 'metadata_only', storage_basis: 'no registered source: licence unknown', language: 'en', sha256: 'sample', http_status: 200 }); }
  if (seg[1] === 'sync' && method === 'POST') { log('synchronised documents, passages and claims'); return ok({ stats: { claims_created: {}, claims_superseded: 0 } }); }
  if (seg[1] === 'documents' && !seg[2]) {
    const qq = (q.q ?? '').toLowerCase();
    const list = docs.filter((d) => (!qq || `${d.url} ${d.title} ${d.publisher}`.toLowerCase().includes(qq)) && (!q.collection || d.collection_method === q.collection) && (!q.state || d.retrieval_state === q.state));
    return ok({ items: list.map((d) => ({ ...d, versions: (versions[d.id] ?? []).length, last_retrieved_at: versions[d.id]?.[0]?.retrieved_at ?? null, claims: (claims[d.id] ?? []).length, passages: (passages[d.id] ?? []).length })), total: list.length, page: 1, pageSize: 50 });
  }
  if (seg[1] === 'documents') {
    const d = docs.find((x) => x.id === seg[2]);
    if (!d) return bad(404, 'not_found');
    return ok({ document: { ...d, source_name: d.source_id ? 'Sample national algorithm register (demo)' : null }, versions: versions[d.id] ?? [], passages: passages[d.id] ?? [], claims: claims[d.id] ?? [] });
  }
  if (seg[1] === 'passages') {
    const p = Object.values(passages).flat().find((x) => x.id === Number(seg[2]));
    if (!p) return bad(404, 'not_found');
    return ok(p.char_start == null ? { text: p.text, before: null, after: null } : { text: p.text, before: DOC_TEXT.slice(0, p.char_start), after: DOC_TEXT.slice(p.char_end) });
  }
  if (seg[1] === 'claims') return ok({ items: all, total: all.length, page: 1, pageSize: 50 });
  return bad(404, 'not_found');
}
