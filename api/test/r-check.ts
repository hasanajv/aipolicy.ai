// A careful check of the generated load.R scripts without R (R is not installed on the test machines; when `Rscript`
// is on the PATH, test/r-downloads.test.ts runs the script as well). Three layers:
//   1. tokens: R's lexical rules for what the generator writes — comments, double-quoted strings with only the escapes
//      R accepts (\" \\ \n \t \r \uXXXX \UXXXXXXXX; never a raw control character), names, numbers, the operators used;
//   2. syntax: every top-level line is a complete statement of the subset `target <- expr` / `call(...)`, with balanced
//      brackets and commas in the right places (a recursive-descent parser of that subset);
//   3. meaning: only base-R functions, colClasses names = the CSV header, one known class per column, factor levels and
//      labels of equal length, and every value that occurs in the CSV among the levels (no silent NA).

export type Tok = { t: 'name' | 'str' | 'num' | 'op' | 'nl'; v: string; line: number };
const OPS = ['<-', '[[', ']]', '(', ')', ',', '=', '$', '-', '['];
const ESC = /^\\(["\\ntr]|u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8})/;

export function tokens(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0, line = 1;
  while (i < src.length) {
    const ch = src[i]!;
    if (ch === '\n') { out.push({ t: 'nl', v: '\n', line }); line++; i++; continue; }
    if (ch === ' ' || ch === '\t' || ch === '\r') { i++; continue; }
    if (ch === '#') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (ch === '"') {
      let j = i + 1, v = '';
      for (;;) {
        if (j >= src.length) throw new Error(`line ${line}: unterminated string`);
        const c = src[j]!;
        if (c === '"') break;
        if (c === '\n' || c.charCodeAt(0) < 0x20) throw new Error(`line ${line}: raw control character in a string`);
        if (c === '\\') {
          const m = ESC.exec(src.slice(j));
          if (!m) throw new Error(`line ${line}: escape R does not accept: ${src.slice(j, j + 4)}`);
          const e = m[1]!;
          v += e === 'n' ? '\n' : e === 't' ? '\t' : e === 'r' ? '\r' : e === '"' ? '"' : e === '\\' ? '\\' : String.fromCodePoint(parseInt(e.slice(1), 16));
          j += m[0].length;
          continue;
        }
        v += c; j++;
      }
      out.push({ t: 'str', v, line }); i = j + 1; continue;
    }
    const num = /^\d+(\.\d+)?([eE][-+]?\d+)?/.exec(src.slice(i));
    if (num) { out.push({ t: 'num', v: num[0], line }); i += num[0].length; continue; }
    const name = /^[A-Za-z.][A-Za-z0-9._]*/.exec(src.slice(i));
    if (name) { out.push({ t: 'name', v: name[0], line }); i += name[0].length; continue; }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (!op) throw new Error(`line ${line}: unexpected character ${JSON.stringify(ch)}`);
    out.push({ t: 'op', v: op, line }); i += op.length;
  }
  return out;
}

export type Node =
  | { k: 'name'; v: string } | { k: 'str'; v: string } | { k: 'num'; v: number }
  | { k: 'call'; fn: Node; args: { name: string | null; value: Node }[] }
  | { k: 'index'; obj: Node; i: Node } | { k: 'dollar'; obj: Node; name: string }
  | { k: 'assign'; target: Node; value: Node };

/** Parses the script into top-level statements (throws with the line on any syntax error). */
export function parse(src: string): Node[] {
  const ts = tokens(src);
  let p = 0, depth = 0;
  const peek = () => { while (depth > 0 && ts[p]?.t === 'nl') p++; return ts[p]; };
  const next = () => { const t = peek(); p++; return t; };
  const want = (v: string) => { const t = next(); if (!t || t.v !== v) throw new Error(`line ${t?.line ?? 'end'}: expected ${v}, got ${t?.v ?? 'end of file'}`); };
  const primary = (): Node => {
    const t = next();
    if (!t) throw new Error('unexpected end of file');
    if (t.t === 'name') return { k: 'name', v: t.v };
    if (t.t === 'str') return { k: 'str', v: t.v };
    if (t.t === 'num') return { k: 'num', v: Number(t.v) };
    if (t.v === '-') { const n = next(); if (n?.t !== 'num') throw new Error(`line ${t.line}: - must precede a number`); return { k: 'num', v: -Number(n.v) }; }
    throw new Error(`line ${t.line}: unexpected ${JSON.stringify(t.v)}`);
  };
  const expr = (): Node => {
    let n = primary();
    for (;;) {
      const t = ts[p];
      if (t?.v === '(') {
        p++; depth++;
        const args: { name: string | null; value: Node }[] = [];
        if (peek()?.v !== ')') for (;;) {
          const a = peek(), b = ts[p + 1];
          let name: string | null = null;
          if ((a?.t === 'name' || a?.t === 'str') && b?.v === '=') { name = a.v; p += 2; }
          args.push({ name, value: expr() });
          if (peek()?.v === ',') { p++; continue; }
          break;
        }
        want(')'); depth--;
        n = { k: 'call', fn: n, args };
      } else if (t?.v === '[[') { p++; depth++; const i = expr(); want(']]'); depth--; n = { k: 'index', obj: n, i }; }
      else if (t?.v === '$') { p++; const nm = next(); if (nm?.t !== 'name') throw new Error(`line ${t.line}: $ needs a name`); n = { k: 'dollar', obj: n, name: nm.v }; }
      else return n;
    }
  };
  const out: Node[] = [];
  while (p < ts.length) {
    if (ts[p]!.t === 'nl') { p++; continue; }
    const lhs = expr();
    let st: Node = lhs;
    if (ts[p]?.v === '<-') { p++; st = { k: 'assign', target: lhs, value: expr() }; }
    const end = ts[p];
    if (end && end.t !== 'nl') throw new Error(`line ${end.line}: statement continues with ${JSON.stringify(end.v)}`);
    out.push(st);
  }
  if (depth !== 0) throw new Error('unbalanced brackets');
  return out;
}

const BASE_R = new Set(['list', 'read.csv', 'c', 'factor', 'as.Date', 'as.POSIXct', 'attr', 'rm']);
const CLASSES = new Set(['numeric', 'integer', 'logical', 'character']);

/** RFC 4180 CSV (as the generator writes it): rows of cells. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
    if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\r' && text[i + 1] === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i++; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const strs = (n: Node | undefined): string[] => (n?.k === 'call' && n.fn.k === 'name' && n.fn.v === 'c' ? n.args.map((a) => (a.value.k === 'str' ? a.value.v : a.value.k === 'num' ? String(a.value.v) : '?')) : []);
const named = (n: Node | undefined): [string, string][] => (n?.k === 'call' && n.fn.k === 'name' && n.fn.v === 'c' ? n.args.map((a) => [a.name ?? '', a.value.k === 'str' ? a.value.v : String((a.value as { v: unknown }).v)]) : []);
const colOf = (n: Node): string | null => (n.k === 'index' && n.obj.k === 'name' && n.obj.v === 'd' && n.i.k === 'str' ? n.i.v : null);

/**
 * Checks a load.R against the package's CSV files (name → text). Returns what it found per file, for assertions.
 * Throws on any problem.
 */
export function checkLoadR(script: string, csv: Record<string, string>) {
  const stmts = parse(script);
  const walk = (n: Node, f: (x: Node) => void) => { f(n); if (n.k === 'call') { walk(n.fn, f); n.args.forEach((a) => walk(a.value, f)); } else if (n.k === 'index') { walk(n.obj, f); walk(n.i, f); } else if (n.k === 'dollar') walk(n.obj, f); else if (n.k === 'assign') { walk(n.target, f); walk(n.value, f); } };
  for (const s of stmts) walk(s, (x) => { if (x.k === 'call' && (x.fn.k !== 'name' || !BASE_R.has(x.fn.v))) throw new Error(`not a base-R function: ${JSON.stringify(x.fn)}`); });
  const report: Record<string, { columns: string[]; classes: Record<string, string>; factors: Record<string, string[]>; labels: Record<string, string>; dates: string[]; datetimes: string[] }> = {};
  let cur: (typeof report)[string] | null = null, data: string[][] = [];
  for (const s of stmts) {
    if (s.k !== 'assign' && !(s.k === 'call' && s.fn.k === 'name' && s.fn.v === 'rm')) throw new Error(`unexpected statement ${JSON.stringify(s).slice(0, 80)}`);
    if (s.k !== 'assign') continue;
    const v = s.value;
    if (s.target.k === 'name' && s.target.v === 'd' && v.k === 'call' && v.fn.k === 'name' && v.fn.v === 'read.csv') {
      const file = v.args[0]?.value.k === 'str' ? v.args[0].value.v : '';
      if (!(file in csv)) throw new Error(`read.csv of a file that is not in the package: ${file}`);
      const opt = Object.fromEntries(v.args.filter((a) => a.name).map((a) => [a.name!, a.value]));
      for (const [k, want] of [['stringsAsFactors', 'FALSE'], ['check.names', 'FALSE']] as const) if ((opt[k] as { v?: string })?.v !== want) throw new Error(`${file}: ${k} must be ${want}`);
      if ((opt.fileEncoding as { v?: string })?.v !== 'UTF-8' || (opt['na.strings'] as { v?: string })?.v !== '') throw new Error(`${file}: encoding / na.strings`);
      const classes = Object.fromEntries(named(opt.colClasses));
      data = parseCsv(csv[file]!);
      const header = data[0] ?? [];
      if (JSON.stringify(Object.keys(classes)) !== JSON.stringify(header)) throw new Error(`${file}: colClasses ${Object.keys(classes).join(',')} ≠ header ${header.join(',')}`);
      for (const [c, k] of Object.entries(classes)) if (!CLASSES.has(k)) throw new Error(`${file}: unknown class ${k} for ${c}`);
      for (const r of data.slice(1)) if (r.length !== header.length) throw new Error(`${file}: a row has ${r.length} cells, the header ${header.length}`);
      cur = report[file] = { columns: header, classes, factors: {}, labels: {}, dates: [], datetimes: [] };
      // numeric columns hold numbers only, logical ones TRUE/FALSE
      header.forEach((h, i) => {
        for (const r of data.slice(1)) {
          const x = r[i]!;
          if (x === '') continue;
          if ((classes[h] === 'numeric' || classes[h] === 'integer') && !/^-?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?$/.test(x)) throw new Error(`${file}: ${h} is ${classes[h]} but holds ${x}`);
          if (classes[h] === 'logical' && !['TRUE', 'FALSE'].includes(x)) throw new Error(`${file}: ${h} is logical but holds ${x}`);
        }
      });
      continue;
    }
    if (!cur) { if (s.target.k === 'name' && s.target.v === 'aipolicy') continue; throw new Error('a statement before read.csv'); }
    const col = s.target.k === 'index' ? colOf(s.target) : s.target.k === 'call' && s.target.fn.k === 'name' && s.target.fn.v === 'attr' ? colOf(s.target.args[0]!.value) : null;
    if (s.target.k === 'index' && s.target.obj.k === 'name' && s.target.obj.v === 'aipolicy') { cur = null; continue; }
    if (!col || !cur.columns.includes(col)) throw new Error(`a statement on an unknown column ${col}`);
    const idx = cur.columns.indexOf(col);
    const values = [...new Set(data.slice(1).map((r) => r[idx]!).filter((x) => x !== ''))];
    if (v.k === 'call' && v.fn.k === 'name' && v.fn.v === 'factor') {
      const o = Object.fromEntries(v.args.filter((a) => a.name).map((a) => [a.name!, a.value]));
      const levels = strs(o.levels), labels = strs(o.labels);
      if (!levels.length || levels.length !== labels.length) throw new Error(`${col}: levels and labels differ in length`);
      if (new Set(levels).size !== levels.length) throw new Error(`${col}: duplicated levels`);
      const missing = values.filter((x) => !levels.includes(x));
      if (missing.length) throw new Error(`${col}: values not among the levels (would become NA): ${missing.slice(0, 3).join(', ')}`);
      cur.factors[col] = labels;
    } else if (v.k === 'call' && v.fn.k === 'name' && v.fn.v === 'as.Date') {
      if (values.some((x) => !/^\d{4}-\d{2}-\d{2}$/.test(x))) throw new Error(`${col}: as.Date on a value that is not YYYY-MM-DD`);
      cur.dates.push(col);
    } else if (v.k === 'call' && v.fn.k === 'name' && v.fn.v === 'as.POSIXct') {
      if (values.some((x) => !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(x))) throw new Error(`${col}: as.POSIXct on a value that is not ISO 8601`);
      cur.datetimes.push(col);
    } else if (s.target.k === 'call') {
      const which = s.target.args[1]?.value;
      if (which?.k !== 'str' || !['label', 'labels'].includes(which.v)) throw new Error(`${col}: unexpected attribute`);
      if (which.v === 'label') { if (v.k !== 'str') throw new Error(`${col}: label must be a string`); cur.labels[col] = v.v; }
      else if (!named(v).length) throw new Error(`${col}: labels must be a named vector`);
    } else throw new Error(`${col}: unexpected assignment`);
  }
  for (const [file, r] of Object.entries(report)) for (const c of r.columns) if (!(c in r.labels)) throw new Error(`${file}: ${c} has no variable label`);
  return report;
}
