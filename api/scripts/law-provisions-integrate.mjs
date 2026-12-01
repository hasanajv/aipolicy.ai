#!/usr/bin/env node
// Builds an INTEGRATED release of the AI Law Provision Matrix: a base release with its patches and the lead's decisions
// applied (data-release manifest api/data/releases/2026-12-01.json, step "provisions-import"). Inputs are never edited.
//
//   node scripts/law-provisions-integrate.mjs                      the three integrated releases of 1 Dec 2026 (below)
//   node scripts/law-provisions-integrate.mjs --base <file> --out <file> [--patch <file>]... [--decisions <file>]
//
//   release-1-v3.json  = release-1.json + release-1-v3-patch.json
//   release-2-v31.json = release-2.json + release-1-2-v31-patch.json + lead-decisions-2026-12-01.json
//   release-3-v31.json = release-3.json + lead-decisions-2026-12-01.json
//
// A patch is either release-shaped (`laws` with the changed cells) or a list of `changes` ({ cell, after }); only the cells
// of laws in the base are applied. A decision sets fields, removes structured keys or appends a sentence to the note.
// Every changed cell keeps the codebook version it was coded under (cells[].codebook_version when it differs from the
// base's) and joins `changed_since_independent_check`: first-release approval needs a re-check verdict for it.
// On a database that already holds the base release the import changes nothing (cells are never overwritten): the
// changes are then applied by a person with "Correct" in the admin (docs/LAW-PROVISION-MATRIX.md §4a).
// Deterministic: the same inputs give the same bytes (the data-release manifest records the sha256).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../data/law-provisions');
const read = (f) => JSON.parse(fs.readFileSync(path.isAbsolute(f) ? f : path.join(dir, f), 'utf8'));
const DEFAULT_JOBS = [
  { base: 'release-1.json', patches: ['release-1-v3-patch.json'], decisions: null, out: 'release-1-v3.json', suffix: 'v3' },
  // codebook "3.1" is stored as version 4 (codebook.ts): the cells changed under its rules, and all of release 3, carry it
  { base: 'release-2.json', patches: ['release-1-2-v31-patch.json'], decisions: 'lead-decisions-2026-12-01.json', out: 'release-2-v31.json', suffix: 'v31', stampChanged: 4 },
  { base: 'release-3.json', patches: [], decisions: 'lead-decisions-2026-12-01.json', out: 'release-3-v31.json', suffix: 'v31', stampAll: 4 },
];

export function integrate(base, patches, decisions, suffix, o = {}) {
  const out = structuredClone(base);
  if (o.stampAll) { out.codebook_version = o.stampAll; for (const L of out.laws) for (const c of L.cells) delete c.codebook_version; }
  const bases = (p) => (Array.isArray(p.base) ? p.base : [p.base]);
  const changed = new Set(base.changed_since_independent_check ?? []);
  const from = [{ release: base.release, codebook_version: base.codebook_version }];
  let replaced = 0;
  const byDecision = new Set(), touched = new Set();
  const cellOf = (key) => { const [law, prov] = key.split('/'); const L = out.laws.find((x) => x.law.key === law); if (!L) return null; const i = L.cells.findIndex((c) => c.provision === prov); return i < 0 ? null : { L, i }; };
  for (const p of patches) {
    if (!bases(p).includes(base.release)) throw new Error(`${p.release} is not a patch of ${base.release}`);
    from.push({ release: p.release, codebook_version: p.codebook_version });
    const cells = p.laws?.length ? p.laws.flatMap((PL) => PL.cells.map((c) => [`${PL.law.key}/${c.provision}`, c])) : (p.changes ?? []).map((c) => [c.cell, c.after]);
    for (const [key, cell] of cells) {
      const at = cellOf(key);
      if (!at) continue;   // a cell of another base release
      at.L.cells[at.i] = { ...cell, ...(p.codebook_version !== base.codebook_version ? { codebook_version: p.codebook_version } : {}) };
      changed.add(key); touched.add(key); replaced++;
    }
  }
  if (decisions) {
    from.push({ decisions: decisions.decided_on });
    for (const d of decisions.decisions) {
      const at = cellOf(d.cell);
      if (!at) continue;
      const c = { ...at.L.cells[at.i] };
      Object.assign(c, d.set ?? {});
      if (d.unset_structured) { c.structured = { ...(c.structured ?? {}) }; for (const k of d.unset_structured) delete c.structured[k]; }
      if (d.append_note && !(c.note ?? '').includes(d.append_note)) c.note = `${(c.note ?? '').trim()} ${d.append_note}`.trim();
      c.second_pass = 'changed';
      at.L.cells[at.i] = c;
      changed.add(d.cell); byDecision.add(d.cell); touched.add(d.cell); replaced++;
    }
    for (const u of decisions.laws ?? []) {   // law metadata (e.g. an amendment status resolved from official data)
      const L = out.laws.find((x) => x.law.key === u.law);
      if (L && u.append_source_note && !(L.law.source_note ?? '').includes(u.append_source_note)) L.law.source_note = `${(L.law.source_note ?? '').trim()} ${u.append_source_note}`.trim();
    }
  }
  if (o.stampChanged) for (const key of touched) { const at = cellOf(key); if (at) at.L.cells[at.i] = { ...at.L.cells[at.i], codebook_version: o.stampChanged }; }
  out.release = `${base.release}-${suffix}`;
  out.integrated_from = from;
  out.changed_since_independent_check = [...changed];
  // changed by a lead decision AFTER every check (blind re-checks included): never approved on the AI-checked basis
  if (byDecision.size) out.changed_after_last_check = [...byDecision];
  return { out, replaced };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const all = (n) => args.flatMap((a, i) => (a === `--${n}` ? [args[i + 1]] : []));
  const jobs = all('base').length ? [{ base: all('base')[0], patches: all('patch'), decisions: all('decisions')[0] ?? null, out: all('out')[0], suffix: all('suffix')[0] ?? 'integrated' }] : DEFAULT_JOBS;
  for (const j of jobs) {
    const { out, replaced } = integrate(read(j.base), j.patches.map(read), j.decisions ? read(j.decisions) : null, j.suffix, { stampAll: j.stampAll, stampChanged: j.stampChanged });
    const file = path.isAbsolute(j.out) ? j.out : path.join(dir, j.out);
    fs.writeFileSync(file, JSON.stringify(out, null, 1) + '\n');
    console.log(`${path.basename(file)}: ${out.laws.length} laws, ${out.laws.reduce((n, L) => n + L.cells.length, 0)} cells, ${replaced} changed`);
  }
}
