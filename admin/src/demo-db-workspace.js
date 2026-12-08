// Demo backend for the per-database workspaces (admin/database-workspace.ts) and Research → Drafts
// (admin/research-drafts.ts). SAMPLE DATA ONLY: every figure, text and draft below is invented for the demo build and
// marked "(demo)" or "Sample"; nothing is fetched, saved or sent, and reloading resets everything.
import { monthlyRunsFor, MONTHLY_GATED } from './demo-monthly-update.js';
import { newName } from './grouping.js';

const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString();
// [id, name, area, kind, published, held, candidates, in review, review tasks, open corrections]
const DBS = [
  ['bias-registry', 'aipolicy Bias Registry', 'reports', 'registry', 4, 1, 3, 5, 8, 0],
  ['incident-map', 'AI Incident Map', 'incidents', 'native', 36, 0, 3, 1, 4, 1],
  ['law-and-standards', 'Global AI Law & Standards Database', 'hub', 'native', 110, 0, 6, 4, 14, 2],
  ['algorithm-register', 'Global Algorithm Register', 'hub', 'native', 900, 0, 0, 0, 0, 0],
  ['enforcement', 'AI Enforcement & Litigation Tracker', 'observatories', 'observatory', 4, 3, 12, 6, 21, 1],
  ['impact-assessments', 'AI Impact Assessment Registry', 'observatories', 'observatory', 9, 4, 5, 4, 18, 0],
  ['evaluations', 'AI System Evaluation & Audit Database', 'observatories', 'observatory', 3, 1, 2, 1, 6, 0],
  ['standards-implementation', 'Standards Implementation Tracker', 'observatories', 'observatory', 2, 1, 1, 0, 3, 0],
  ['accountability', 'AI Accountability & Remedy Database', 'observatories', 'observatory', 5, 1, 2, 1, 8, 0],
  ['where-to-turn', 'Where to turn', 'observatories', 'observatory', 2, 1, 1, 0, 3, 0],
  ['public-procurement', 'Public AI Procurement Database', 'observatories', 'observatory', 2, 1, 1, 0, 3, 0],   // sample contracts (demo-public-procurement.js)
  ['commitments-tracker', 'Commitments Tracker', 'observatories', 'observatory', 3, 2, 1, 0, 4, 0],   // sample promises (demo-commitments.js)   // sample routes (demo-where-to-turn.js)
  ['governance-implementation', 'AI Governance Implementation Database', 'observatories', 'governance', 6, 2, 4, 0, 4, 0],
  // aipolicy 2.0 Pillar 2: the observatories' two record datasets (the 4 observatories are views; sample counts)
  ['ai-models', 'AI Models', 'observatories', 'observatory', 0, 0, 3, 0, 3, 0],
  ['research-publications', 'Research Publications', 'observatories', 'observatory', 0, 0, 5, 0, 5, 0],
  ['observatory-developments', 'Field Developments', 'observatories', 'observatory', 0, 0, 4, 0, 4, 0],
  ['safety-commitments', 'Safety Commitments', 'observatories', 'observatory', 0, 0, 3, 0, 3, 0],
  ['safety-frameworks', 'Safety Frameworks', 'observatories', 'observatory', 0, 0, 2, 0, 2, 0],
  ['strategic-measures', 'Strategic Measures', 'observatories', 'observatory', 0, 0, 2, 0, 2, 0],
  ['ai-risk-register', 'AI Risk Register', 'observatories', 'observatory', 0, 0, 4, 0, 4, 0],
  ['ai-security-incidents', 'AI Security Incidents & Attacks', 'observatories', 'observatory', 0, 0, 3, 0, 3, 0],
  ['ai-risk-assessments', 'AI Risk Assessments by Governments', 'observatories', 'observatory', 0, 0, 2, 0, 2, 0],
  ['socioeconomic-evidence', 'AI Socioeconomic Evidence', 'observatories', 'observatory', 0, 0, 3, 0, 3, 0],
  ['socioeconomic-indicators', 'AI Socioeconomic Indicators', 'observatories', 'observatory', 0, 0, 3, 0, 3, 0],
  ['public-opinion-ai', 'Public Opinion on AI', 'observatories', 'observatory', 0, 0, 3, 0, 3, 0],
  ['frontier-ai-observatory', 'Frontier AI & Model Intelligence Observatory', 'observatories', 'lens', 0, 0, 3, 0, 0, 0],
  ['ai-safety-observatory', 'AI Safety & Alignment Observatory', 'observatories', 'lens', 6, 0, 2, 0, 0, 0],
  ['ai-risk-observatory', 'AI Risk Intelligence Observatory', 'observatories', 'lens', 12, 0, 1, 0, 0, 0],
  ['ai-geopolitics-observatory', 'AI Geopolitics & Strategic Intelligence Observatory', 'observatories', 'lens', 9, 0, 1, 0, 0, 0],
  ['ai-socioeconomic-observatory', 'AI Socioeconomic Impact Observatory', 'observatories', 'lens', 30, 0, 1, 0, 0, 0],
  ['ai-research-observatory', 'AI Research Intelligence Observatory', 'observatories', 'lens', 0, 0, 5, 0, 0, 0],
].map(([id, name, area, kind, published, held, candidates, in_review, tasks, corrections]) => ({ id, name: `${newName(id, name)} (demo)`, area, kind, published, held, candidates, in_review, tasks, corrections }));
const LABEL = { description: 'Description', coverage: 'Coverage note', update_policy: 'How it is updated', limitations: 'Limitations (one per line)', citation: 'How to cite' };
const texts = Object.fromEntries(DBS.map((d) => [d.id, {
  description: `Sample description of the ${d.name} (demo text, not the real one).`,
  coverage: 'Sample coverage note (demo).', update_policy: 'Sample update policy: updated once a month after a check against its sources (demo).',
  limitations: ['It is not a complete list (sample limitation, demo).'], citation: `AIPolicy ({year}). ${d.name}, {edition}. (sample citation, demo)`,
}]));
const history = Object.fromEntries(DBS.map((d) => [d.id, []]));
let changeId = 1;
const diff = (cur, patch) => Object.keys(patch).filter((k) => JSON.stringify(cur[k] ?? null) !== JSON.stringify(patch[k] ?? null)).map((k) => ({ field: k, label: LABEL[k], before: cur[k] ?? null, after: patch[k] ?? null }));
const explain = (d) => (MONTHLY_GATED.includes(d.id) ? 'New items a monthly update finds in this database are published only once that update is approved for this database; the independent judges decide them (owner decision 17), so nothing waits for you (Monthly updates tab).'
  : d.id === 'algorithm-register' ? 'The update compares the official registers; you apply the refresh yourself (Settings → AI & automation → Database updates).'
    : d.id === 'incident-map' ? 'The update reads the official feeds; candidate cases become public only when a person publishes each one.' : 'The Bias Registry collects nothing: cases come from people who report them.');
const FIELDS = ['title', 'country', 'summary', 'sector', 'legal_framework', 'decided_on'];

// ---------------------------------------------------------------- the sample draft (clearly marked as sample)
const drafts = [{
  id: '5a1e0000-0000-4000-8000-000000000001', kind: 'report', title: 'SAMPLE DRAFT (demo): How public bodies publish their AI registers',
  authors: 'Sample Author (demo)', institution: 'aipolicy Research (sample)', abstract: 'Sample abstract (demo). This draft is invented for the demo build: it shows how a report is written, versioned, previewed and approved in the admin. It is not a real report and is never published.',
  key_findings: '- Sample finding one (demo).\n- Sample finding two (demo).', body: 'Sample introduction (demo). Everything in this draft is invented.\n\n## Method\nSample method text (demo): which registers were read, and how.\n\n## Findings\n- Sample finding (demo).\n- Another sample finding (demo).\n\n## Limitations\nSample limitations (demo).',
  topics: ['registers', 'transparency'], countries: ['NL', 'GB'], peer_review: 'not_peer_reviewed', doi: null, publisher: null, url: null, specimen: true, status: 'draft', version: 2, output_id: null,
  approved_by: null, approved_at: null, approved_version: null, approval_note: null, created_by: 'Valon Hasanaj', created_at: ago(72), updated_by: 'Demo researcher', updated_at: ago(5),
}];
const versions = { [drafts[0].id]: [{ version: 2, note: 'Added the limitations section (demo)', saved_by: 'Demo researcher', saved_at: ago(5), snapshot: { ...drafts[0] } }, { version: 1, note: 'Created', saved_by: 'Valon Hasanaj', saved_at: ago(72), snapshot: { ...drafts[0], body: drafts[0].body.split('\n\n## Limitations')[0] } }] };
const files = { [drafts[0].id]: [{ id: 1, role: 'manuscript', filename: 'sample-draft-demo.pdf', mime: 'application/pdf', bytes: 182_000, sha256: '0'.repeat(64), uploaded_by: 'Demo researcher', uploaded_at: ago(30), removed_by: null, removed_at: null }] };
let fileId = 2;
const KINDS = { paper: 'Paper', working_paper: 'Working paper', report: 'Report', brief: 'Brief', dataset_note: 'Dataset note' };
const PEER = { peer_reviewed: 'Peer-reviewed', submitted: 'Submitted for peer review', preprint: 'Preprint, not peer-reviewed', working_paper: 'Working paper, not peer-reviewed', not_peer_reviewed: 'Not peer-reviewed' };
const LIB = { paper: ['publication', 'Publication'], working_paper: ['working_paper', 'Working paper'], report: ['report', 'Report'], brief: ['report', 'Report'], dataset_note: ['dataset', 'Dataset'] };
const checks = (r) => [
  { ok: !!r.title?.trim(), text: 'It has a title.' }, { ok: !!r.authors?.trim(), text: 'The authors are named as they will be credited.' },
  { ok: (r.abstract ?? '').trim().length >= 50, text: 'It has an abstract (at least 50 characters): the library shows it.' },
  { ok: !r.specimen, text: 'It is not marked “Specimen”: sample or illustrative content is never published to the library.' },
  { ok: r.peer_review !== 'peer_reviewed' || (!!r.doi && !!r.publisher), text: 'Its review status is supported: “peer-reviewed” only with the DOI and the publisher of the peer-reviewed version.' },
  { ok: true, text: 'The confidentiality scan finds no personal or internal details.' },
];
const sections = (body, specimen) => { const out = []; let cur = { heading: null, lines: [] }; let n = 0;
  for (const l of (body ?? '').split('\n')) { const m = /^##\s+(.+)$/.exec(l); if (m) { if (cur.heading || cur.lines.join('').trim()) out.push(cur); cur = { heading: m[1], lines: [] }; } else cur.lines.push(l); }
  if (cur.heading || cur.lines.join('').trim()) out.push(cur);
  return out.map((s) => { const k = s.heading ? ++n : 0; return { n: k, heading: s.heading, text: s.lines.join('\n').trim(), label: s.heading && specimen ? `Specimen — section ${k}` : null }; }); };

export function dbWorkspaceDemo({ method, seg, q, body, me, can, ok, bad, log }) {
  const owner = me.accountRole === 'super_admin';
  // ------------------------------------------------ /workspaces/:id/<part>
  if (seg[0] === 'workspaces' && seg[1] && seg[2]) {
    if (!can('datasets')) return bad(403, 'not_allowed');
    const d = DBS.find((x) => x.id === seg[1]);
    if (!d || !can(d.area)) return bad(404, 'not_found');
    const ds = { id: d.id, name: d.name, kind: d.kind, status: 'in_development', public: true, update_frequency: d.id === 'bias-registry' ? 'continuous' : 'monthly',
      methodology_url: '/methodology/ (sample)', page_url: '/ (sample)', updated_at: ago(48), updated_by: 'migration (demo)' };
    if (seg[2] === 'summary') {
      const runs = monthlyRunsFor(d.id), last = runs.find((r) => r.finished);
      return ok({ dataset: ds, counts: { total: d.published + d.held + d.candidates + d.in_review, published: d.published, held: d.held, candidates: d.candidates, in_review: d.in_review, corrections_open: d.corrections,
        review_tasks: d.tasks, review_high: Math.min(2, d.tasks), extra: [], note: d.kind === 'registry' ? 'Bias Registry cases are confidential: only counts are shown here (sample figures, demo).' : 'Sample figures (demo).' },
        last_change_at: ago(5), monthly: { gated: MONTHLY_GATED.includes(d.id), gate_on: true, open_run: null, last_run: last ? { id: last.id, status: last.status, finished_at: last.finished_at, waiting: last.approval?.waiting ?? null, decision: last.approval?.decision ?? null, link: last.link } : null,
          due_after: last ? new Date(new Date(last.finished_at).getTime() + 30 * 864e5).toISOString() : null, schedule: { enabled: false, next_scheduled: null }, explain: explain(d) },
        links: { methodology: null, public_page: null, review: `#/review?dataset=${d.id}` }, can: { edit_texts: owner, approve_monthly: owner }, generated_at: new Date().toISOString() });
    }
    if (seg[2] === 'monthly') return ok({ dataset: d.id, gated: MONTHLY_GATED.includes(d.id), gate_on: true, explain: explain(d), runs: monthlyRunsFor(d.id), can_approve: owner,
      rules: ['Approve publishes this database’s new items of that update that pass the publication checklist, recorded as your approval; the rest stay in review with the reason.', 'Decline publishes nothing; you can approve later. An approval is final.', 'Sample runs (demo).'] });
    if (seg[2] === 'downloads') return ok({ exports: [{ label: 'Published records (CSV, reader account) — sample address', href: `/v1/${d.id}/export.csv`, kind: 'public' }], snapshots: [],
      snapshot_screen: '#/datasets', downloads_30d: [{ format: 'csv', n: 12, readers: 9 }, { format: 'xlsx', n: 7, readers: 6 }], research_export: d.id === 'bias-registry' ? '#/research' : null, note: 'Sample counts (demo). Public downloads need a free reader account; counts only, never who.' });
    if (seg[2] === 'texts') {
      const cur = texts[d.id];
      if (!seg[3] && method === 'GET') return ok({ dataset: ds, texts: cur, labels: LABEL, history: history[d.id], can_edit: owner,
        rules: ['Sample texts (demo): the real panel edits the texts that GET /v1/datasets publishes.', 'Every change asks for a changelog note; a substantive change to a public claim also needs a dated entry in the website’s Changelog.'] });
      if (seg[3] === 'preview' && method === 'POST') { const p = body?.patch ?? {}; return ok({ changes: diff(cur, p), public: { name: d.name, ...cur, ...p, update: { frequency: 'monthly', policy: p.update_policy ?? cur.update_policy } }, listed_publicly: ds.public }); }
      if (!seg[3] && method === 'PUT') {
        if (!owner) return bad(403, 'owner_only', { message: 'Only the owner (Super Administrator) edits the public texts of a database.' });
        if ((body?.changelog_note ?? '').trim().length < 10) return bad(400, 'changelog_note_required', { message: 'Write a changelog note (at least 10 characters).' });
        const changes = diff(cur, body.patch ?? {});
        for (const c of changes) { cur[c.field] = c.after; history[d.id].unshift({ id: changeId++, field: c.field, label: c.label, before: c.before, after: c.after, changelog_note: body.changelog_note, changelog_written: false, changed_by: me.name, changed_at: new Date().toISOString() }); }
        log('edited the public texts of a database (demo)', d.id); return ok({ ok: true, changes });
      }
      if (seg[3] === 'changes' && seg[5] === 'changelog' && method === 'POST') { const h = history[d.id].find((x) => String(x.id) === seg[4]); if (!h) return bad(404, 'not_found'); h.changelog_written = !!body?.written; return ok({ ok: true }); }
    }
    return bad(404, 'not_found');
  }
  if (seg[0] === 'datasets' && seg[1] === 'fields') {
    if (!can('datasets')) return bad(403, 'not_allowed');
    const list = DBS.filter((d) => d.kind !== 'registry' && (!q.dataset || d.id === q.dataset));
    return ok({ tables: list.map((d) => ({ dataset: d.id, table: 'records', label: 'Records (sample)', threshold_percent: 50, published: d.published, judged: d.published > 0, candidates: null,
      fields: FIELDS.map((f, i) => { const filled = Math.round(d.published * [1, 1, 0.9, 0.3, 0.2, 0.8][i]); const rate = d.published ? filled / d.published : null; const shown = !d.published || rate >= 0.5;
        return { name: f, label: f.replace(/_/g, ' '), class: 'optional', filled, base: d.published, rate, shown, reason: shown ? 'Filled in enough published records (sample).' : 'Filled in fewer than 50 % of the published records: kept internally (sample).' }; }),
      hidden: [] })) });
  }
  // ------------------------------------------------ /research-outputs/drafts
  if (seg[0] === 'research-outputs' && seg[1] === 'drafts') {
    if (!can('experiments')) return bad(403, 'not_allowed');
    const now = () => new Date().toISOString();
    const shape = (r) => ({ ...r, kind_label: KINDS[r.kind] });
    if (!seg[2]) {
      if (method === 'GET') return ok({ items: drafts.map((r) => ({ ...shape(r), body: undefined, files: (files[r.id] ?? []).filter((f) => !f.removed_at).length })), kinds: KINDS, peer_review: PEER, can_publish: owner });
      if (!body?.title || body.title.trim().length < 3) return bad(400, 'invalid', { fields: ['title'] });
      const r = { id: crypto.randomUUID(), kind: body.kind ?? 'report', title: body.title, authors: body.authors ?? null, institution: null, abstract: null, key_findings: null, body: '', topics: [], countries: [],
        peer_review: body.kind === 'working_paper' ? 'working_paper' : 'not_peer_reviewed', doi: null, publisher: null, url: null, specimen: false, status: 'draft', version: 1, output_id: null,
        approved_by: null, approved_at: null, approved_version: null, approval_note: null, created_by: me.name, created_at: now(), updated_by: me.name, updated_at: now() };
      drafts.unshift(r); versions[r.id] = [{ version: 1, note: 'Created', saved_by: me.name, saved_at: now(), snapshot: { ...r } }]; files[r.id] = [];
      log('created a research draft (demo)', r.title); return ok({ id: r.id, version: 1 }, 201);
    }
    const r = drafts.find((x) => x.id === seg[2]);
    if (!r) return bad(404, 'not_found');
    if (!seg[3] && method === 'GET') return ok({ draft: shape(r), versions: versions[r.id].map(({ snapshot, ...v }) => ({ ...v, title: snapshot.title, body_chars: (snapshot.body ?? '').length })),
      files: files[r.id], checks: checks(r), output: r.output_id ? { id: r.output_id, slug: 'sample-draft-demo', published_at: r.approved_at, status: 'published', classification: 'public', path: '/research/output/?slug=sample-draft-demo' } : null,
      kinds: KINDS, peer_review: PEER, can_publish: owner, limits: { file_bytes: 10 * 1024 * 1024, types: ['pdf', 'docx'] } });
    if (!seg[3] && method === 'PUT') {
      if (body?.base_version !== r.version) return bad(409, 'version_conflict', { message: `Someone saved version ${r.version} meanwhile. Reload, then make your change again.` });
      if (body.peer_review === 'peer_reviewed' && (!body.doi || !body.publisher)) return bad(400, 'peer_review_reference_required', { message: 'A draft can be marked peer-reviewed only with the DOI and the journal or publisher of the peer-reviewed version.' });
      const { base_version: _b, note, ...patch } = body;
      Object.assign(r, patch, { version: r.version + 1, updated_by: me.name, updated_at: now() });
      versions[r.id].unshift({ version: r.version, note: note ?? null, saved_by: me.name, saved_at: now(), snapshot: { ...r } });
      log('saved a research draft (demo)', r.title); return ok({ ok: true, version: r.version });
    }
    if (seg[3] === 'versions') {
      const v = versions[r.id].find((x) => String(x.version) === seg[4]);
      if (!v) return bad(404, 'not_found');
      if (seg[5] === 'restore') { Object.assign(r, v.snapshot, { version: r.version + 1, updated_by: me.name, updated_at: now(), status: r.status, output_id: r.output_id }); versions[r.id].unshift({ version: r.version, note: `Restored from version ${v.version}`, saved_by: me.name, saved_at: now(), snapshot: { ...r } }); return ok({ ok: true, version: r.version }); }
      return ok({ version: v.version, snapshot: v.snapshot, note: v.note, saved_by: v.saved_by, saved_at: v.saved_at });
    }
    if (seg[3] === 'preview') {
      const [kind, kind_label] = LIB[r.kind] ?? ['report', 'Report'];
      return ok({ version: r.version, preview: { eyebrow: 'aipolicy Research', kind, kind_label, title: r.title, authors: r.authors, institution: r.institution, publisher: r.publisher, doi: r.doi, url: r.url, peer_review: r.peer_review,
        peer_review_label: PEER[r.peer_review], specimen: r.specimen, abstract: r.abstract, key_findings: r.key_findings, topics: r.topics, countries: r.countries, published_on: null, sections: sections(r.body, r.specimen) },
        note: 'Preview only (demo). The public library shows the title, the labels, the abstract and the key findings; the full text stays in the admin.' });
    }
    if (seg[3] === 'files') {
      if (!seg[4] && method === 'POST') { const name = (q.name ?? 'draft').replace(/[^\w .()-]+/g, '_'); if (!/\.(pdf|docx)$/i.test(name)) return bad(415, 'unsupported_type', { message: 'Upload a PDF or a Word document (.docx).' });
        const f = { id: fileId++, role: q.role === 'attachment' ? 'attachment' : 'manuscript', filename: name, mime: /\.pdf$/i.test(name) ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', bytes: 120_000, sha256: '0'.repeat(64), uploaded_by: me.name, uploaded_at: now(), removed_by: null, removed_at: null };
        files[r.id].unshift(f); log('uploaded a file to a research draft (demo; nothing is stored)', name); return ok({ id: f.id, filename: f.filename, bytes: f.bytes, role: f.role }, 201); }
      const f = files[r.id].find((x) => String(x.id) === seg[4]);
      if (!f || f.removed_at) return bad(404, 'not_found');
      if (method === 'DELETE') { f.removed_at = now(); f.removed_by = me.name; return ok({ ok: true }); }
      return bad(404, 'not_found', { message: 'Demo: sample files cannot be downloaded.' });
    }
    if (seg[3] === 'publish') {
      if (!owner) return bad(403, 'owner_only', { message: 'Only the owner (Super Administrator) approves a draft for the Research library.' });
      if (body?.confirm !== true) return bad(400, 'invalid', { message: 'Confirm the approval of the version you read.' });
      if (body.version !== r.version) return bad(409, 'version_conflict', { message: `The draft is now at version ${r.version}.` });
      const open = checks(r).filter((x) => !x.ok).map((x) => x.text);
      if (open.length) return bad(409, 'checks_open', { message: 'Not every publication check is met.', open });
      Object.assign(r, { status: 'published', output_id: 'demo-output', approved_by: me.name, approved_at: now(), approved_version: r.version, approval_note: body.note ?? null });
      log('approved a research draft for the Research library (demo: nothing is public)', r.title); return ok({ ok: true, output_id: 'demo-output', slug: 'sample-draft-demo', path: '/research/output/?slug=sample-draft-demo', version: r.version });
    }
    if (seg[3] === 'withdraw') { if (!owner) return bad(403, 'owner_only'); if ((body?.reason ?? '').trim().length < 3) return bad(400, 'reason_required'); r.status = 'withdrawn'; return ok({ ok: true }); }
    return bad(404, 'not_found');
  }
  return null;
}
