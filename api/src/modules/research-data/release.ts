// Research release package (docs/DATA-SCIENCE-REVIEW.md, findings 1, 5 and 7; roadmap item C2).
//
// From the PUBLIC record objects of one dataset (the objects of `<dataset api>/export.json`, or the record details the
// preview export holds), builds a self-describing, versioned package in the form social-science archives use:
//
//   records.csv        one row per record (wide): scalar fields; nested objects flattened as `a.b`; lists joined by "; ";
//                      derived `country_iso3` and `<date>_precision` columns
//   lists.csv          the same lists in long (tidy) form: record_id, field, position, value
//   <child>.csv        one table per list of objects (sources, events, changes …): record_id, position, its fields
//   country_year.csv   panel counts: dataset, country, country_iso3, year, records (primary country only)
//   datapackage.json   Frictionless Data Package: resources, column types, licence, version
//   manifest.json      version, data date, record count, every file's rows, bytes and SHA-256
//   CITATION.cff, CITATION.bib, README.md
//
// Pure function: no database, no network, no clock unless `generatedAt` is left out. Nothing here is served publicly; a
// public download page would be a feature behind a switch, off until the owner approves (review decision B1). The README
// text is DRAFT wording for the owner.
import crypto from 'node:crypto';
import { toCsv, type Cell } from './csv.js';
import { iso3Of } from './jurisdictions.js';

export interface ReleaseInput {
  dataset: string;
  name: string;
  version: string;
  /** The date of the data (YYYY-MM-DD). */
  dataAsOf: string;
  records: Record<string, unknown>[];
  generatedAt?: string;
  licence?: { id: string; url: string; scope?: string | null };
  pageUrl?: string | null;
  codebookUrl?: string | null;
  /** The dataset's own citation text, when the platform gives one (ds_datasets.citation filled). */
  citationText?: string | null;
  /** Fields left out of every table (repeated definitions live in the codebook; search helpers are not data). */
  omit?: string[];
}
export interface ReleaseFile { name: string; content: string; rows: number | null }
export interface ReleaseManifest {
  dataset: string; name: string; version: string; data_as_of: string; generated_at: string; records: number;
  licence: string; generator: string; files: { name: string; rows: number | null; bytes: number; sha256: string }[];
}

const DEFAULT_OMIT = ['definitions', 'card', 'search_text'];
const PARTIAL_DATE = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/;
const DATE_NAME = /(^date$|^date_key$|_on$|_date$|^date_|_as_of$)/;
const isScalar = (v: unknown) => v === null || ['string', 'number', 'boolean'].includes(typeof v);
const isPlainObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const byteOrder = (a: string, b: string) => Buffer.compare(Buffer.from(a), Buffer.from(b));
const sha256 = (s: string) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');

/** Flatten one object: scalars kept, nested objects as `a.b`, scalar lists joined; lists of objects returned apart. */
function flatten(o: Record<string, unknown>, omit: Set<string>, top: ReadonlySet<string> | null, prefix = '', out: Record<string, Cell> = {}, lists: Record<string, unknown[]> = {}, children: Record<string, Record<string, unknown>[]> = {}) {
  for (const [k, v] of Object.entries(o)) {
    if (omit.has(k)) continue;
    const name = prefix ? `${prefix}.${k}` : k;
    if (isScalar(v)) out[name] = v as Cell;
    else if (Array.isArray(v)) {
      if (top && !prefix && top.has(k)) children[k] = v.filter(isPlainObject);
      else if (v.every(isScalar)) { out[name] = v.length ? v.map((x) => (x == null ? '' : String(x))).join('; ') : null; lists[name] = v; }
      else out[name] = JSON.stringify(v);
    } else if (isPlainObject(v)) flatten(v, omit, top, name, out, lists, children);
  }
  return { out, lists, children };
}

type ColType = 'integer' | 'number' | 'boolean' | 'string';
function typeOf(values: Cell[]): ColType {
  const seen = values.filter((v) => v !== null && v !== undefined && v !== '');
  if (!seen.length) return 'string';
  if (seen.every((v) => typeof v === 'boolean')) return 'boolean';
  if (seen.every((v) => typeof v === 'number' && Number.isInteger(v))) return 'integer';
  if (seen.every((v) => typeof v === 'number')) return 'number';
  return 'string';
}

interface Table { name: string; header: string[]; rows: Cell[][]; description: string; partialDates: string[] }
function table(name: string, description: string, objs: Record<string, Cell>[], lead: string[]): Table {
  const header = [...lead];
  for (const o of objs) for (const k of Object.keys(o)) if (!header.includes(k)) header.push(k);
  const rows = objs.map((o) => header.map((h) => o[h] ?? null));
  const partialDates = header.filter((h, i) => DATE_NAME.test(h.split('.').pop()!) && rows.some((r) => typeof r[i] === 'string' && r[i] !== '') && rows.every((r) => r[i] == null || r[i] === '' || PARTIAL_DATE.test(String(r[i]))));
  return { name, header, rows, description, partialDates };
}

export const precisionOfDate = (d: unknown): 'year' | 'month' | 'day' | null =>
  typeof d === 'string' && PARTIAL_DATE.test(d) ? (d.length === 4 ? 'year' : d.length === 7 ? 'month' : 'day') : null;

export function buildRelease(input: ReleaseInput): { files: ReleaseFile[]; manifest: ReleaseManifest } {
  const omit = new Set(input.omit ?? DEFAULT_OMIT);
  const generatedAt = input.generatedAt ?? new Date().toISOString();
  const recs = [...input.records].filter((r) => typeof r.id === 'string' && r.id).sort((a, b) => byteOrder(String(a.id), String(b.id)));
  const ids = new Set<string>();
  for (const r of recs) { if (ids.has(String(r.id))) throw new Error(`duplicate record id ${String(r.id)}`); ids.add(String(r.id)); }

  // a top-level list is a child table when ANY record holds an object in it (decided once, so an empty list in one record
  // and a list of objects in another never split the same field between records.csv and a child table)
  const childFields = new Set<string>();
  for (const r of recs) for (const [k, v] of Object.entries(r)) if (!omit.has(k) && Array.isArray(v) && v.some(isPlainObject)) childFields.add(k);
  const wide: Record<string, Cell>[] = [];
  const longRows: Cell[][] = [];
  const childObjs: Record<string, Record<string, Cell>[]> = {};
  const panel = new Map<string, number>();
  for (const r of recs) {
    const id = String(r.id);
    const { out, lists, children } = flatten(r, omit, childFields);
    out.country_iso3 = iso3Of(out.country);
    wide.push(out);
    for (const [field, vals] of Object.entries(lists)) vals.forEach((v, i) => longRows.push([id, field, i + 1, v == null ? null : String(v)]));
    for (const [k, list] of Object.entries(children)) {
      childObjs[k] ??= [];
      list.forEach((c, i) => childObjs[k]!.push({ record_id: id, position: i + 1, ...flatten(c, omit, null).out }));
    }
    const year = typeof r.year === 'number' ? r.year : Number(String(r.date ?? r.date_key ?? '').slice(0, 4)) || null;
    const key = `${typeof r.country === 'string' ? r.country : ''}\u0000${year ?? ''}`;
    panel.set(key, (panel.get(key) ?? 0) + 1);
  }

  const tables: Table[] = [];
  const recTable = table('records', 'One row per published record.', wide, ['id']);
  // precision columns right after each partial-date column
  for (const d of [...recTable.partialDates].reverse()) {
    const i = recTable.header.indexOf(d);
    recTable.header.splice(i + 1, 0, `${d}_precision`);
    for (const row of recTable.rows) row.splice(i + 1, 0, precisionOfDate(row[i]));
  }
  tables.push(recTable);
  tables.push({ name: 'lists', header: ['record_id', 'field', 'position', 'value'], rows: longRows, description: 'Every list value of records.csv in long (tidy) form.', partialDates: [] });
  for (const k of Object.keys(childObjs).sort()) tables.push(table(k, `The ${k} of each record (one row per item, in the record's order).`, childObjs[k]!, ['record_id', 'position']));
  const panelRows = [...panel.entries()].map(([k, n]) => { const [c, y] = k.split('\u0000'); return [input.dataset, c || null, iso3Of(c), y ? Number(y) : null, n] as Cell[]; })
    .sort((a, b) => byteOrder(`${a[1] ?? '~'}|${a[3] ?? '~'}`, `${b[1] ?? '~'}|${b[3] ?? '~'}`));
  tables.push({ name: 'country_year', header: ['dataset', 'country', 'country_iso3', 'year', 'records'], rows: panelRows, description: 'Published records per primary country and year. A country-year that is absent means no record is held, not that nothing happened.', partialDates: [] });

  const licence = input.licence ?? { id: 'CC-BY-4.0', url: 'https://creativecommons.org/licenses/by/4.0/', scope: null };
  const year = input.dataAsOf.slice(0, 4);
  const citation = input.citationText ?? `aipolicy (${year}). ${input.name}, version ${input.version}, data as of ${input.dataAsOf}.${input.pageUrl ? ` ${input.pageUrl}` : ''}`;

  const files: ReleaseFile[] = tables.map((t) => ({ name: `${t.name}.csv`, content: toCsv(t.header, t.rows), rows: t.rows.length }));
  const datapackage = {
    profile: 'tabular-data-package', name: `aipolicy-${input.dataset}`, title: input.name, version: input.version, created: generatedAt,
    licenses: [{ name: licence.id, path: licence.url, title: licence.scope ?? undefined }],
    ...(input.pageUrl ? { homepage: input.pageUrl } : {}),
    ...(input.codebookUrl ? { 'x-codebook': input.codebookUrl } : {}),
    resources: tables.map((t) => ({
      name: t.name, path: `${t.name}.csv`, profile: 'tabular-data-resource', format: 'csv', mediatype: 'text/csv', encoding: 'utf-8', description: t.description,
      dialect: { delimiter: ',', lineTerminator: '\r\n', quoteChar: '"', doubleQuote: true, header: true },
      schema: {
        fields: t.header.map((h, i) => ({
          name: h, type: typeOf(t.rows.map((r) => r[i])),
          ...(t.partialDates.includes(h) ? { description: 'ISO 8601 date at the precision the source gives: YYYY, YYYY-MM or YYYY-MM-DD (see the _precision column).' } : {}),
        })),
        missingValues: [''],
        ...(t.name === 'records' ? { primaryKey: ['id'] } : t.name === 'lists' || t.name === 'country_year' ? {} : { foreignKeys: [{ fields: ['record_id'], reference: { resource: 'records', fields: ['id'] } }] }),
      },
    })),
  };
  files.push({ name: 'datapackage.json', content: JSON.stringify(datapackage, null, 2) + '\n', rows: null });
  const cff = [
    'cff-version: 1.2.0',
    'message: "If you use this dataset, please cite it as below."',
    'type: dataset',
    `title: ${JSON.stringify(input.name)}`,
    `version: ${JSON.stringify(input.version)}`,
    `date-released: ${JSON.stringify(generatedAt.slice(0, 10))}`,
    'authors:',
    '  - name: "aipolicy"',
    `license: ${licence.id}`,
    ...(input.pageUrl ? [`url: ${JSON.stringify(input.pageUrl)}`] : []),
    `abstract: ${JSON.stringify(`${input.name}: ${recs.length} published records, data as of ${input.dataAsOf}.`)}`,
    '# doi: added when the release is deposited (DOI decision pending with the owner)',
    '',
  ].join('\n');
  files.push({ name: 'CITATION.cff', content: cff, rows: null });
  const bibKey = `aipolicy_${input.dataset.replace(/[^a-z0-9]/gi, '_')}_${input.version.replace(/[^0-9a-z]/gi, '_')}`;
  files.push({ name: 'CITATION.bib', content: `@misc{${bibKey},\n  author = {{aipolicy}},\n  title = {${input.name}},\n  year = {${year}},\n  version = {${input.version}},\n  note = {Data as of ${input.dataAsOf}. Licence ${licence.id}}${input.pageUrl ? `,\n  url = {${input.pageUrl}}` : ''}\n}\n`, rows: null });
  files.push({ name: 'README.md', content: readme(input, recs.length, tables, citation, licence, generatedAt), rows: null });

  const manifest: ReleaseManifest = {
    dataset: input.dataset, name: input.name, version: input.version, data_as_of: input.dataAsOf, generated_at: generatedAt, records: recs.length,
    licence: licence.id, generator: 'api/src/modules/research-data/release.ts',
    files: files.map((f) => ({ name: f.name, rows: f.rows, bytes: Buffer.byteLength(f.content, 'utf8'), sha256: sha256(f.content) })),
  };
  files.push({ name: 'manifest.json', content: JSON.stringify(manifest, null, 2) + '\n', rows: null });
  return { files, manifest };
}

function readme(i: ReleaseInput, n: number, tables: Table[], citation: string, licence: { id: string; url: string; scope?: string | null }, generatedAt: string) {
  return `<!-- DRAFT wording: awaits the owner's approval before any public release (docs/DATA-SCIENCE-REVIEW.md). -->
# ${i.name}: release ${i.version}

Data as of ${i.dataAsOf} · ${n} published records · generated ${generatedAt.slice(0, 10)}

## Files
${tables.map((t) => `- \`${t.name}.csv\` (${t.rows.length} rows): ${t.description}`).join('\n')}
- \`datapackage.json\`: column names and types (Frictionless Data Package; opens with frictionless, R \`datapackage\`, pandas).
- \`manifest.json\`: version, record count and the SHA-256 checksum of every file.
- \`CITATION.cff\`, \`CITATION.bib\`: how to cite.

## Conventions
- Join tables on \`id\` (records) = \`record_id\` (other tables). Record ids are stable and never reused.
- Countries: ISO 3166-1 alpha-2; \`EU\` = European Union, \`INT\` = international. \`country_iso3\` gives ISO alpha-3 for joins with World Bank, OECD or V-Dem data; the full crosswalk is \`docs/research-data/jurisdictions.csv\`.
- Dates: ISO 8601 at the precision the source gives (YYYY, YYYY-MM or YYYY-MM-DD); the \`_precision\` column says which.
- An empty cell means no value is held. In this release the reason (not stated by the source, not found, not applicable) is not yet distinguished.
- Lists are joined with "; " in records.csv and given one value per row in lists.csv.
- Open the CSV files as UTF-8 text; values are the sources' exact text and are not escaped for spreadsheets.
- \`country_year.csv\` counts records by their primary country only; a missing country-year means no record is held, not that nothing happened.
${i.codebookUrl ? `\nCodebook: ${i.codebookUrl}\n` : ''}
## Licence
${licence.id} (${licence.url})${licence.scope ? `: ${licence.scope}` : ''}. Quotations and linked documents keep their own terms.

## How to cite
${citation}
`;
}
