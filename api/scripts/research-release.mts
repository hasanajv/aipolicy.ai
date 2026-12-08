// npx tsx scripts/research-release.mts --input <records.json> --dataset <id> --name "<dataset name>" --out <dir>
//                                       [--version YYYY.MM] [--data-as-of YYYY-MM-DD] [--page-url <url>] [--codebook-url <url>]
//                                       [--explorer-key <dataset>]   (input is the preview export's explorer.json: obs.<key>.details)
//
// Builds a versioned research release package of ONE dataset (tidy CSV tables, country-year panel, Frictionless
// datapackage.json, manifest with SHA-256 checksums, CITATION.cff/.bib, README) from the dataset's PUBLIC record objects:
// the body of `<dataset api>/export.json` ({ items } or { records }), a plain array, or the preview export. Writes files
// to --out/<dataset>-<version>/ only. Reads no database, publishes nothing (docs/DATA-SCIENCE-REVIEW.md, item A3; a public
// download page is decision B1 and stays off).
import fs from 'node:fs';
import path from 'node:path';
import { buildRelease } from '../src/modules/research-data/release.js';

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const need = (k: string) => { const v = arg(k); if (!v) { console.error(`missing ${k}`); process.exit(2); } return v; };
const input = need('--input'), dataset = need('--dataset'), name = need('--name'), outDir = need('--out');

const raw = JSON.parse(fs.readFileSync(input, 'utf8'));
const ek = arg('--explorer-key');
const records: Record<string, unknown>[] = ek ? Object.values(raw?.obs?.[ek]?.details ?? {}) as Record<string, unknown>[]
  : Array.isArray(raw) ? raw : raw.items ?? raw.records ?? [];
if (!records.length) { console.error('no records found in the input'); process.exit(1); }

const dates = records.map((r) => String(r.updated_at ?? r.published_at ?? '').slice(0, 10)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
const dataAsOf = arg('--data-as-of') ?? raw.data_as_of ?? dates[dates.length - 1] ?? new Date().toISOString().slice(0, 10);
const version = arg('--version') ?? `${dataAsOf.slice(0, 4)}.${dataAsOf.slice(5, 7)}`;
const { files, manifest } = buildRelease({
  dataset, name, version, dataAsOf, records,
  pageUrl: arg('--page-url') ?? null, codebookUrl: arg('--codebook-url') ?? null,
  licence: raw.licence?.id ? { id: raw.licence.id, url: raw.licence.url, scope: raw.licence.scope ?? null } : undefined,
  citationText: typeof raw.citation?.text === 'string' ? raw.citation.text : null,
});
const dir = path.resolve(outDir, `${dataset}-${version}`);
fs.mkdirSync(dir, { recursive: true });
for (const f of files) fs.writeFileSync(path.join(dir, f.name), f.content);
console.log(`${dir}: ${manifest.records} records · ${files.length} files`);
for (const f of manifest.files) console.log(`  ${f.name.padEnd(22)} ${String(f.rows ?? '').padStart(6)} rows  ${f.sha256.slice(0, 12)}`);
