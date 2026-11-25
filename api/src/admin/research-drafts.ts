// Research → Drafts (owner, 25 Nov 2026: "the Research in the admin panel should give me the option to produce or upload
// a paper or report draft"; migration 261; docs/ADMIN-CONTROL-CENTRE.md §12). Mounted at /admin/api/research-outputs/drafts,
// so it sits under the Research Lab's row of ROUTE_CAPABILITIES (experiments:view to read, experiments:edit to write:
// Super Administrators, Administrators, Research Analysts, Researchers; never Advisors — the firewall).
//
//   GET    /                          the drafts (no text), newest first
//   POST   /                          a new draft (version 1)
//   GET    /:id                       the draft, its versions (without text), its files (metadata) and the publication checks
//   PUT    /:id                       save: a new version { base_version, ...fields, note } (409 when someone saved meanwhile)
//   GET    /:id/versions/:v           one saved version (its text as saved)
//   POST   /:id/versions/:v/restore   a new version with the text of an older one
//   GET    /:id/preview?version=      the entry as the public Research library would show it (labels as on the website)
//   POST   /:id/files?name=&role=     upload a PDF or DOCX (raw body, ≤ 10 MB; type checked from the bytes; refused when it
//                                     carries active content: PDF JavaScript, launch actions, embedded files; DOCX macros)
//   GET    /:id/files/:fid            download (attachment, nosniff, sandboxed; logged) — never shown inline, never public
//   DELETE /:id/files/:fid            remove a file (kept, marked removed, for the record)
//   POST   /:id/publish               { version, confirm: true, note, peer_review_confirmed? } THE OWNER ONLY (Super
//                                     Administrator): the draft becomes a research output through the library's own
//                                     publication path (research-outputs.ts publishOutput: classification, status, the
//                                     confidentiality scan, slug), recorded as the owner's approval of that exact version
//   POST   /:id/withdraw              { reason } the owner takes the library entry off again (unpublishOutput)
//
// No AI: AI is switched off and this screen has no AI step. A draft is private: no public route reads research_drafts.
import crypto from 'node:crypto';
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { outputScan, publishOutput, unpublishOutput } from './research-outputs.js';

export const DRAFT_FILE_MAX = 10 * 1024 * 1024;
export const DRAFT_TYPES: Record<string, string> = { 'application/pdf': 'pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx' };
export const DRAFT_KINDS = { paper: 'Paper', working_paper: 'Working paper', report: 'Report', brief: 'Brief', dataset_note: 'Dataset note' } as const;
/** The library's kind for each draft kind (research_outputs.kind; the website's labels in content/research/library-ui.json). */
const LIBRARY_KIND: Record<keyof typeof DRAFT_KINDS, string> = { paper: 'publication', working_paper: 'working_paper', report: 'report', brief: 'report', dataset_note: 'dataset' };
/** The website's labels (site/src/content/research/library-ui.json), so the preview reads as the library page does. */
const KIND_LABEL: Record<string, string> = { publication: 'Publication', working_paper: 'Working paper', report: 'Report', dataset: 'Dataset' };
export const PEER_LABEL: Record<string, string> = { peer_reviewed: 'Peer-reviewed', submitted: 'Submitted for peer review', preprint: 'Preprint, not peer-reviewed',
  working_paper: 'Working paper, not peer-reviewed', not_peer_reviewed: 'Not peer-reviewed' };

const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SNAP = ['kind', 'title', 'authors', 'institution', 'abstract', 'key_findings', 'body', 'topics', 'countries', 'peer_review', 'doi', 'publisher', 'url', 'specimen'] as const;

/** The sections of a Markdown body: text before the first "## " heading is the introduction. */
export function sectionsOf(body: string) {
  const out: { n: number; heading: string | null; text: string }[] = [];
  let cur: { heading: string | null; lines: string[] } = { heading: null, lines: [] };
  for (const line of body.replace(/\r\n?/g, '\n').split('\n')) {
    const m = /^##\s+(.+?)\s*#*\s*$/.exec(line);
    if (m) { if (cur.heading || cur.lines.join('').trim()) out.push({ n: 0, heading: cur.heading, text: cur.lines.join('\n').trim() }); cur = { heading: m[1]!, lines: [] }; }
    else cur.lines.push(line);
  }
  if (cur.heading || cur.lines.join('').trim()) out.push({ n: 0, heading: cur.heading, text: cur.lines.join('\n').trim() });
  let n = 0;
  return out.map((s) => ({ ...s, n: s.heading ? ++n : 0 }));
}

/** What the uploaded bytes are (never what the browser said): a PDF, a DOCX, or why it is refused. */
export function checkFile(mime: string, data: Uint8Array): { ok: true } | { ok: false; error: string; message: string } {
  const head = Buffer.from(data.subarray(0, 8)).toString('latin1');
  const text = Buffer.from(data).toString('latin1');
  if (mime === 'application/pdf') {
    if (!head.startsWith('%PDF-')) return { ok: false, error: 'type_mismatch', message: 'The file is not a PDF (it does not start with %PDF-).' };
    if (/\/(JavaScript|JS|Launch|EmbeddedFile|RichMedia)\b/.test(text)) return { ok: false, error: 'active_content', message: 'The PDF contains active content (JavaScript, a launch action or an embedded file). Save it again as a plain PDF (for example "Print to PDF") and upload that.' };
    return { ok: true };
  }
  if (mime === DOCX) {
    if (!(data[0] === 0x50 && data[1] === 0x4b && data[2] === 0x03 && data[3] === 0x04)) return { ok: false, error: 'type_mismatch', message: 'The file is not a Word document (.docx).' };
    if (!text.includes('[Content_Types].xml') || !text.includes('word/document.xml')) return { ok: false, error: 'type_mismatch', message: 'The file is not a Word document (.docx).' };
    if (/vbaProject\.bin|vbaData\.xml|macroEnabled/i.test(text)) return { ok: false, error: 'active_content', message: 'The document contains macros. Save it as a plain Word document (.docx) and upload that.' };
    if (/word\/embeddings\/|oleObject\d*\.bin/i.test(text)) return { ok: false, error: 'active_content', message: 'The document contains embedded objects. Remove them (or save the document as PDF) and upload again.' };
    return { ok: true };
  }
  return { ok: false, error: 'unsupported_type', message: 'Upload a PDF or a Word document (.docx).' };
}
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export function researchDraftsAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const staff = (c: any) => c.get('staff') as { id: string; name: string; accountRole: string };
  const owner = (c: any) => staff(c).accountRole === 'super_admin';

  const fields = z.object({
    kind: z.enum(Object.keys(DRAFT_KINDS) as [keyof typeof DRAFT_KINDS]), title: z.string().trim().min(3).max(300),
    authors: z.string().trim().max(400).nullable().optional(), institution: z.string().trim().max(200).nullable().optional(),
    abstract: z.string().max(6000).nullable().optional(), key_findings: z.string().max(3000).nullable().optional(), body: z.string().max(400_000).optional(),
    topics: z.array(z.string().trim().toLowerCase().min(2).max(60)).max(12).optional(), countries: z.array(z.string().regex(/^[A-Z]{2}$/)).max(40).optional(),
    peer_review: z.enum(['peer_reviewed', 'submitted', 'preprint', 'working_paper', 'not_peer_reviewed']).optional(),
    doi: z.string().trim().regex(/^10\.\d{4,9}\/\S+$/).max(200).nullable().optional(), publisher: z.string().trim().max(200).nullable().optional(),
    url: z.url({ protocol: /^https?$/ }).max(500).nullable().optional(), specimen: z.boolean().optional(), note: z.string().trim().max(500).optional(),
  }).strict();

  const load = async (id: string) => (UUID.test(id) ? (await db.query<any>(`SELECT * FROM research_drafts WHERE id = $1`, [id])).rows[0] ?? null : null);
  const shape = (r: any) => ({ ...r, created_at: iso(r.created_at), updated_at: iso(r.updated_at), approved_at: iso(r.approved_at), kind_label: DRAFT_KINDS[r.kind as keyof typeof DRAFT_KINDS] });
  const snapshotOf = (r: any) => Object.fromEntries(SNAP.map((k) => [k, r[k] ?? null]));
  const saveVersion = (id: string, version: number, r: any, by: string, note: string | null) =>
    db.query(`INSERT INTO research_draft_versions (draft_id, version, snapshot, note, saved_by) VALUES ($1,$2,$3::jsonb,$4,$5)`, [id, version, JSON.stringify(snapshotOf(r)), note, by]);
  /** Labelling rules before anything is saved: peer-reviewed only with its reference (CLAUDE.md rule 3). */
  const labelProblem = (r: any) => (r.peer_review === 'peer_reviewed' && (!r.doi || !r.publisher) ? 'A draft can be marked peer-reviewed only with the DOI and the journal or publisher of the peer-reviewed version.' : null);

  /** What must be true before the owner can approve publication; each item in plain words. */
  const checks = (r: any) => {
    const out: { ok: boolean; text: string }[] = [
      { ok: !!r.title?.trim(), text: 'It has a title.' },
      { ok: !!r.authors?.trim(), text: 'The authors are named as they will be credited.' },
      { ok: !!r.abstract?.trim() && r.abstract.trim().length >= 50, text: 'It has an abstract (at least 50 characters): the library shows it.' },
      { ok: !r.specimen, text: 'It is not marked “Specimen”: sample or illustrative content is never published to the library.' },
      { ok: !labelProblem(r), text: 'Its review status is supported: “peer-reviewed” only with the DOI and the publisher of the peer-reviewed version.' },
    ];
    const found = outputScan(r);
    out.push({ ok: !found.length, text: found.length ? `The text contains personal or internal details (${found.join(', ')}).` : 'The confidentiality scan finds no personal or internal details.' });
    return out;
  };

  app.get('/', async (c) => {
    const rows = (await db.query<any>(`SELECT d.id, d.kind, d.title, d.authors, d.status, d.version, d.specimen, d.peer_review, d.output_id, d.created_by, d.created_at, d.updated_by, d.updated_at, d.approved_by, d.approved_at,
        (SELECT count(*)::int FROM research_draft_files f WHERE f.draft_id = d.id AND f.removed_at IS NULL) AS files, length(d.body)::int AS body_chars,
        o.slug AS output_slug, (o.published_at IS NOT NULL) AS in_library
      FROM research_drafts d LEFT JOIN research_outputs o ON o.id = d.output_id ORDER BY d.updated_at DESC LIMIT 200`)).rows;
    return c.json({ items: rows.map(shape), kinds: DRAFT_KINDS, peer_review: PEER_LABEL, can_publish: owner(c) });
  });

  app.post('/', async (c) => {
    const b = fields.safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', fields: b.error.issues.map((i) => i.path.join('.')) }, 400);
    const d = b.data;
    const label = labelProblem(d);
    if (label) return c.json({ error: 'peer_review_reference_required', message: label }, 400);
    const by = staff(c).name;
    const r = (await db.query<any>(`INSERT INTO research_drafts (kind, title, authors, institution, abstract, key_findings, body, topics, countries, peer_review, doi, publisher, url, specimen, created_by, updated_by)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8::text[],$9::text[],$10,$11,$12,$13,$14,$15,$15) RETURNING *`,
      [d.kind, d.title, d.authors ?? null, d.institution ?? null, d.abstract ?? null, d.key_findings ?? null, d.body ?? '', d.topics ?? [], d.countries ?? [],
        d.peer_review ?? (d.kind === 'working_paper' ? 'working_paper' : 'not_peer_reviewed'), d.doi ?? null, d.publisher ?? null, d.url ?? null, d.specimen ?? false, by])).rows[0];
    await saveVersion(r.id, 1, r, by, d.note ?? 'Created');
    await audit(deps, c.get('staff'), 'created a research draft', d.title.slice(0, 120), { kind: d.kind, specimen: !!d.specimen });
    return c.json({ id: r.id, version: 1 }, 201);
  });

  app.get('/:id', async (c) => {
    const r = await load(c.req.param('id'));
    if (!r) return c.json({ error: 'not_found' }, 404);
    const versions = (await db.query<any>(`SELECT version, note, saved_by, saved_at, length(snapshot->>'body')::int AS body_chars, snapshot->>'title' AS title FROM research_draft_versions WHERE draft_id = $1 ORDER BY version DESC`, [r.id])).rows
      .map((v) => ({ ...v, saved_at: iso(v.saved_at) }));
    const files = (await db.query<any>(`SELECT id::int AS id, role, filename, mime, bytes, sha256, uploaded_by, uploaded_at, removed_by, removed_at FROM research_draft_files WHERE draft_id = $1 ORDER BY id DESC`, [r.id])).rows
      .map((f) => ({ ...f, uploaded_at: iso(f.uploaded_at), removed_at: iso(f.removed_at) }));
    const output = r.output_id ? (await db.query<any>(`SELECT id, slug, published_at, status, classification FROM research_outputs WHERE id = $1`, [r.output_id])).rows[0] ?? null : null;
    return c.json({ draft: shape(r), versions, files, checks: checks(r), output: output ? { ...output, published_at: iso(output.published_at), path: output.slug ? `/research/output/?slug=${output.slug}` : null } : null,
      kinds: DRAFT_KINDS, peer_review: PEER_LABEL, can_publish: owner(c), limits: { file_bytes: DRAFT_FILE_MAX, types: Object.values(DRAFT_TYPES) } });
  });

  app.put('/:id', async (c) => {
    const r = await load(c.req.param('id'));
    if (!r) return c.json({ error: 'not_found' }, 404);
    const raw = (await readJson(c)) as Record<string, unknown> | null;
    const base = Number(raw?.base_version);
    const { base_version: _ignored, ...rest } = raw ?? {};
    const b = fields.partial().safeParse(rest);
    if (!b.success || !Number.isInteger(base)) return c.json({ error: 'invalid', fields: b.success ? ['base_version'] : b.error.issues.map((i) => i.path.join('.')) }, 400);
    if (base !== r.version) return c.json({ error: 'version_conflict', message: `Someone saved version ${r.version} after the version ${base} you opened. Reload, then make your change again.`, version: r.version }, 409);
    const { note, ...patch } = b.data;
    const next = { ...r, ...patch };
    const label = labelProblem(next);
    if (label) return c.json({ error: 'peer_review_reference_required', message: label }, 400);
    const cols = Object.keys(patch);
    const cast: Record<string, string> = { topics: '::text[]', countries: '::text[]' };
    const by = staff(c).name, version = r.version + 1;
    const u = (await db.query<any>(`UPDATE research_drafts SET ${cols.map((k, i) => `${k} = $${i + 3}${cast[k] ?? ''}`).join(', ')}${cols.length ? ', ' : ''}version = $2, updated_by = $${cols.length + 3}, updated_at = now()
      WHERE id = $1 AND version = ${r.version} RETURNING *`, [r.id, version, ...cols.map((k) => (patch as any)[k]), by])).rows[0];
    if (!u) return c.json({ error: 'version_conflict', message: 'Someone saved this draft at the same moment. Reload, then make your change again.' }, 409);
    await saveVersion(r.id, version, u, by, note ?? null);
    await audit(deps, c.get('staff'), 'saved a research draft', r.title.slice(0, 120), { version, fields: cols });
    return c.json({ ok: true, version });
  });

  const versionOf = async (id: string, v: string) => (/^\d{1,6}$/.test(v) ? (await db.query<any>(`SELECT * FROM research_draft_versions WHERE draft_id = $1 AND version = $2`, [id, Number(v)])).rows[0] ?? null : null);
  app.get('/:id/versions/:v', async (c) => {
    const r = await load(c.req.param('id'));
    const v = r && await versionOf(r.id, c.req.param('v'));
    if (!v) return c.json({ error: 'not_found' }, 404);
    return c.json({ version: v.version, snapshot: v.snapshot, note: v.note, saved_by: v.saved_by, saved_at: iso(v.saved_at) });
  });
  app.post('/:id/versions/:v/restore', async (c) => {
    const r = await load(c.req.param('id'));
    const v = r && await versionOf(r.id, c.req.param('v'));
    if (!v) return c.json({ error: 'not_found' }, 404);
    const s = v.snapshot, by = staff(c).name, version = r.version + 1;
    const u = (await db.query<any>(`UPDATE research_drafts SET kind = $2, title = $3, authors = $4, institution = $5, abstract = $6, key_findings = $7, body = $8, topics = $9::text[], countries = $10::text[],
        peer_review = $11, doi = $12, publisher = $13, url = $14, specimen = $15, version = $16, updated_by = $17, updated_at = now() WHERE id = $1 RETURNING *`,
      [r.id, s.kind, s.title, s.authors, s.institution, s.abstract, s.key_findings, s.body ?? '', s.topics ?? [], s.countries ?? [], s.peer_review, s.doi, s.publisher, s.url, !!s.specimen, version, by])).rows[0];
    await saveVersion(r.id, version, u, by, `Restored from version ${v.version}`);
    await audit(deps, c.get('staff'), 'restored an earlier version of a research draft', r.title.slice(0, 120), { from: v.version, version });
    return c.json({ ok: true, version });
  });

  /** The entry as the public library shows it: the website's labels, the sections, and "Specimen — section N" when marked. */
  app.get('/:id/preview', async (c) => {
    const r = await load(c.req.param('id'));
    if (!r) return c.json({ error: 'not_found' }, 404);
    const want = c.req.query('version');
    const v = want ? await versionOf(r.id, want) : null;
    if (want && !v) return c.json({ error: 'not_found' }, 404);
    const s = v ? v.snapshot : snapshotOf(r);
    const kind = LIBRARY_KIND[s.kind as keyof typeof DRAFT_KINDS] ?? 'report';
    const sections = sectionsOf(s.body ?? '').map((x) => ({ ...x, label: x.heading && s.specimen ? `Specimen — section ${x.n}` : null }));
    return c.json({ version: v ? v.version : r.version, preview: {
      eyebrow: 'aipolicy Research', kind, kind_label: KIND_LABEL[kind] ?? kind, title: s.title, authors: s.authors, institution: s.institution, publisher: s.publisher, doi: s.doi, url: s.url,
      peer_review: s.peer_review, peer_review_label: PEER_LABEL[s.peer_review] ?? s.peer_review, specimen: !!s.specimen, abstract: s.abstract, key_findings: s.key_findings,
      topics: s.topics ?? [], countries: s.countries ?? [], published_on: r.approved_at ? iso(r.approved_at)!.slice(0, 10) : null, sections },
      note: 'Preview only. The public library shows the title, the labels, the abstract and the key findings; the full text stays in the admin unless you add a link to where it is published.' });
  });

  // ---------------------------------------------------------------- files
  app.post('/:id/files', async (c) => {
    const r = await load(c.req.param('id'));
    if (!r) return c.json({ error: 'not_found' }, 404);
    const mime = (c.req.header('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
    if (!DRAFT_TYPES[mime]) return c.json({ error: 'unsupported_type', message: 'Upload a PDF or a Word document (.docx).', allowed: Object.keys(DRAFT_TYPES) }, 415);
    const data = new Uint8Array(await c.req.arrayBuffer());
    if (!data.length) return c.json({ error: 'empty', message: 'The file is empty.' }, 400);
    if (data.length > DRAFT_FILE_MAX) return c.json({ error: 'payload_too_large', message: 'The file is larger than 10 MB.' }, 413);
    const check = checkFile(mime, data);
    if (!check.ok) return c.json({ error: check.error, message: check.message }, check.error === 'unsupported_type' ? 415 : 422);
    const role = c.req.query('role') === 'attachment' ? 'attachment' : 'manuscript';
    const raw = (c.req.query('name') ?? '').normalize('NFKC').replace(/[^\p{L}\p{N} ._()-]+/gu, '_').trim().slice(0, 120);
    const filename = (raw || 'draft').replace(/\.[a-z0-9]{1,5}$/i, '') + '.' + DRAFT_TYPES[mime];
    const sha = crypto.createHash('sha256').update(data).digest('hex'), by = staff(c).name;
    const row = (await db.query<{ id: string }>(`INSERT INTO research_draft_files (draft_id, role, filename, mime, bytes, sha256, data, uploaded_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [r.id, role, filename, mime, data.length, sha, data, by])).rows[0]!;
    await db.query(`UPDATE research_drafts SET updated_by = $2, updated_at = now() WHERE id = $1`, [r.id, by]);
    await audit(deps, c.get('staff'), 'uploaded a file to a research draft', `${r.title.slice(0, 80)} · ${filename}`, { bytes: data.length, mime, role });
    return c.json({ id: Number(row.id), filename, bytes: data.length, sha256: sha, role }, 201);
  });
  const fileOf = async (draftId: string, fid: string) => (/^\d{1,12}$/.test(fid) ? (await db.query<any>(`SELECT * FROM research_draft_files WHERE id = $1 AND draft_id = $2`, [Number(fid), draftId])).rows[0] ?? null : null);
  app.get('/:id/files/:fid', async (c) => {
    const r = await load(c.req.param('id'));
    const f = r && await fileOf(r.id, c.req.param('fid'));
    if (!f || f.removed_at) return c.json({ error: 'not_found' }, 404);
    await audit(deps, c.get('staff'), 'downloaded a file of a research draft', `${r.title.slice(0, 80)} · ${f.filename}`);
    return c.body(new Uint8Array(f.data), 200, { 'Content-Type': f.mime, 'Content-Disposition': `attachment; filename="${String(f.filename).replace(/["\\\r\n]/g, '')}"`,
      'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': 'sandbox; default-src \'none\'', 'Cache-Control': 'private, no-store' });
  });
  app.delete('/:id/files/:fid', async (c) => {
    const r = await load(c.req.param('id'));
    const f = r && await fileOf(r.id, c.req.param('fid'));
    if (!f || f.removed_at) return c.json({ error: 'not_found' }, 404);
    await db.query(`UPDATE research_draft_files SET removed_by = $2, removed_at = now() WHERE id = $1`, [f.id, staff(c).name]);
    await audit(deps, c.get('staff'), 'removed a file from a research draft', `${r.title.slice(0, 80)} · ${f.filename}`);
    return c.json({ ok: true });
  });

  // ---------------------------------------------------------------- publication: the owner's explicit approval
  const publishSchema = z.object({ version: z.number().int().min(1), confirm: z.literal(true), note: z.string().trim().max(1000).optional(), peer_review_confirmed: z.boolean().optional() }).strict();
  app.post('/:id/publish', async (c) => {
    if (!owner(c)) return c.json({ error: 'owner_only', message: 'Only the owner (Super Administrator) approves a draft for the Research library.' }, 403);
    const r = await load(c.req.param('id'));
    if (!r) return c.json({ error: 'not_found' }, 404);
    const b = publishSchema.safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', message: 'Confirm the approval of the version you read.', fields: b.error.issues.map((i) => i.path.join('.')) }, 400);
    if (b.data.version !== r.version) return c.json({ error: 'version_conflict', message: `The draft is now at version ${r.version}. Read that version, then approve it.`, version: r.version }, 409);
    const open = checks(r).filter((x) => !x.ok).map((x) => x.text);
    if (open.length) return c.json({ error: 'checks_open', message: 'Not every publication check is met.', open }, 409);
    if (r.peer_review === 'peer_reviewed' && !b.data.peer_review_confirmed) return c.json({ error: 'peer_review_unconfirmed', message: 'Confirm that the version in the library is the peer-reviewed one (journal and DOI given).' }, 409);
    const s = staff(c);
    const kind = LIBRARY_KIND[r.kind as keyof typeof DRAFT_KINDS];
    const vals = [kind, r.title, r.authors, r.institution, r.abstract, r.key_findings, r.url, r.peer_review, r.doi, r.publisher, r.topics ?? [], r.countries ?? [], s.name];
    // The existing record of the research library: created once, kept up to date on a later approval.
    let outputId: string = r.output_id;
    if (outputId && (await db.query(`SELECT 1 FROM research_outputs WHERE id = $1`, [outputId])).rows.length) {
      await db.query(`UPDATE research_outputs SET kind = $2, title = $3, authors = $4, institution = $5, abstract = $6, key_findings = $7, url = $8, peer_review = $9, doi = $10, publisher = $11,
          topics = $12::text[], countries = $13::text[], status = 'published', classification = 'public', classified_by = $14, classified_at = now(), ai_summary = false, updated_at = now() WHERE id = $1`, [outputId, ...vals]);
    } else {
      outputId = (await db.query<{ id: string }>(`INSERT INTO research_outputs (kind, title, authors, institution, abstract, key_findings, url, peer_review, doi, publisher, topics, countries, created_by,
          status, classification, classified_by, classified_at, published_on, ai_summary)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::text[],$12::text[],$13,'published','public',$13,now(),current_date,false) RETURNING id`, vals)).rows[0]!.id;
    }
    const pub = await publishOutput(db, outputId, s.name);
    if ('error' in pub) return c.json({ error: pub.error, ...(pub.message ? { message: pub.message } : {}) }, pub.status);
    const note = b.data.note ?? null;
    await db.query(`UPDATE research_drafts SET status = 'published', output_id = $2, approved_by = $3, approved_by_staff = $4, approved_at = now(), approved_version = $5, approval_note = $6, updated_at = now() WHERE id = $1`,
      [r.id, outputId, s.name, s.id, r.version, note]);
    await audit(deps, c.get('staff'), 'approved a research draft for the Research library', r.title.slice(0, 120), { version: r.version, output: outputId, slug: pub.slug, peer_review: r.peer_review });
    return c.json({ ok: true, output_id: outputId, slug: pub.slug, path: pub.path, version: r.version });
  });
  app.post('/:id/withdraw', async (c) => {
    if (!owner(c)) return c.json({ error: 'owner_only', message: 'Only the owner (Super Administrator) takes a draft’s entry off the Research library.' }, 403);
    const r = await load(c.req.param('id'));
    if (!r) return c.json({ error: 'not_found' }, 404);
    const b = z.object({ reason: z.string().trim().min(3).max(1000) }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'reason_required', message: 'Say why the entry is taken off.' }, 400);
    if (r.status !== 'published' || !r.output_id) return c.json({ error: 'not_published', message: 'This draft is not in the Research library.' }, 409);
    await unpublishOutput(db, r.output_id);
    await db.query(`UPDATE research_drafts SET status = 'withdrawn', updated_by = $2, updated_at = now() WHERE id = $1`, [r.id, staff(c).name]);
    await audit(deps, c.get('staff'), 'took a research draft’s entry off the Research library', r.title.slice(0, 120), { reason: b.data.reason, output: r.output_id });
    return c.json({ ok: true });
  });
  return app;
}
