#!/usr/bin/env node
// Module-boundary lint (docs/architecture/target-architecture.md §3, "Module rules"). Dependency-free: it reads the
// relative import paths of every .ts file under src/ and checks four rules.
//
//   R1  A dataset module never imports another dataset module. Legacy dataset folders (intel, algorithms, incidents,
//       registry, news, weekly, experiments) already share some primitives with each other; those edges are frozen in
//       scripts/boundaries-baseline.json. A NEW edge fails. Removing an edge is always welcome (the baseline entry then
//       reports as stale, so the baseline shrinks with the code).
//       New dataset modules live in src/modules/datasets/<name>/ and may not import any other dataset module at all.
//   R2  Sealed modules (Bias Registry reports, Advisory) are imported only by their own route/admin files, the admin
//       route composition and the worker: src/registry/*, src/admin/registry.ts, src/admin/advisory.ts.
//   R3  src/core/* imports nothing from src/modules/*, dataset folders, routes or admin.
//   R4  src/modules/* (shared evidence-core modules) import no dataset folder, routes or admin code. They may read the
//       legacy tables in SQL; they do not call into the legacy modules.
//
// Usage: node scripts/check-boundaries.mjs [--json]     exit code 1 on a violation.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const apiDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(apiDir, 'src');
export const LEGACY_DATASETS = ['intel', 'algorithms', 'incidents', 'registry', 'news', 'weekly', 'experiments'];
const SEALED = ['registry/', 'admin/registry.ts', 'admin/advisory.ts'];
const SEALED_IMPORTERS = { 'registry/': ['registry/', 'admin/registry.ts', 'routes/registry.ts', 'routes/reports-v2.ts', 'routes/reports.ts', 'worker.ts'],
  'admin/registry.ts': ['admin/routes.ts'], 'admin/advisory.ts': ['admin/routes.ts'] };

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else if (/\.(ts|mts)$/.test(e.name)) out.push(p);
  }
  return out;
}

/** The dataset a file belongs to: a legacy folder name, or `modules/datasets/<name>`; null for shared code. */
export function datasetOf(rel) {
  const m = /^modules\/datasets\/([^/]+)\//.exec(rel);
  if (m) return `modules/datasets/${m[1]}`;
  const top = rel.split('/')[0];
  return LEGACY_DATASETS.includes(top) && rel.includes('/') ? top : null;
}

export function importsOf(file) {
  const text = fs.readFileSync(file, 'utf8');
  const out = [];
  for (const m of text.matchAll(/(?:^|\n)\s*(?:import|export)\s[^'"]*?from\s+['"](\.[^'"]+)['"]|import\(\s*['"](\.[^'"]+)['"]\s*\)/g)) {
    const spec = m[1] ?? m[2];
    const target = path.relative(src, path.resolve(path.dirname(file), spec)).replace(/\\/g, '/').replace(/\.js$/, '.ts');
    if (!target.startsWith('..')) out.push(target);
  }
  return out;
}

export function check() {
  const baseline = new Set(JSON.parse(fs.readFileSync(path.join(apiDir, 'scripts/boundaries-baseline.json'), 'utf8')).edges);
  const violations = [];
  const seen = new Set();
  for (const file of walk(src)) {
    const rel = path.relative(src, file).replace(/\\/g, '/');
    for (const target of importsOf(file)) {
      const from = datasetOf(rel), to = datasetOf(target);
      // R1
      if (from && to && from !== to) {
        const edge = `${rel} -> ${target}`;
        if (from.startsWith('modules/') || to.startsWith('modules/')) violations.push({ rule: 'R1', edge, why: 'a dataset module imports another dataset module' });
        else if (baseline.has(edge)) seen.add(edge);
        else violations.push({ rule: 'R1', edge, why: 'new import between dataset modules (not in scripts/boundaries-baseline.json)' });
      }
      // R2
      for (const sealed of SEALED) {
        const hit = sealed.endsWith('/') ? target.startsWith(sealed) : target === sealed;
        if (hit && !SEALED_IMPORTERS[sealed].some((ok) => (ok.endsWith('/') ? rel.startsWith(ok) : rel === ok))) {
          violations.push({ rule: 'R2', edge: `${rel} -> ${target}`, why: 'sealed module imported from outside its own area' });
        }
      }
      // R3
      if (rel.startsWith('core/') && (target.startsWith('modules/') || datasetOf(target) || /^(routes|admin)\//.test(target))) {
        violations.push({ rule: 'R3', edge: `${rel} -> ${target}`, why: 'core imports a module, dataset, route or admin file' });
      }
      // R4
      if (rel.startsWith('modules/') && !rel.startsWith('modules/datasets/') && (LEGACY_DATASETS.includes(target.split('/')[0]) && target.includes('/') || /^(routes|admin)\//.test(target))) {
        violations.push({ rule: 'R4', edge: `${rel} -> ${target}`, why: 'a shared core module imports legacy dataset, route or admin code' });
      }
    }
  }
  const stale = [...baseline].filter((e) => !seen.has(e));
  return { violations, stale };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = check();
  if (process.argv.includes('--json')) console.log(JSON.stringify(r, null, 2));
  else {
    for (const v of r.violations) console.error(`${v.rule}  ${v.edge}\n     ${v.why}`);
    for (const s of r.stale) console.warn(`stale baseline entry (edge no longer exists, remove it): ${s}`);
    console.log(r.violations.length ? `${r.violations.length} boundary violation(s).` : 'Module boundaries: OK.');
  }
  process.exit(r.violations.length ? 1 : 0);
}
