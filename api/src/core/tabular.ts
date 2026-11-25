// CSV parsing shared by the Register adapters and the generic dataset connector (moved here from
// algorithms/adapters/common.ts in M4.3 without changes; common.ts re-exports it).

/**
 * Parse CSV text into rows of cells. Line endings are unified to "\n" first, also inside quoted fields, as Python's
 * text mode does for the collectors.
 */
export function parseCsv(text: string, delimiter = ',', universalNewlines = true): string[][] {
  // Without universal newlines a line break inside a quoted field is kept as the file has it (\r\n stays \r\n).
  const s = universalNewlines ? text.replace(/\r\n?/g, '\n') : text.replace(/("(?:[^"]|"")*")|\r\n?/g, (_m, q) => q ?? '\n');
  const rows: string[][] = [];
  let row: string[] = [], cell = '', i = 0, quoted = false, started = false;
  while (i < s.length) {
    const ch = s[i]!;
    if (quoted) {
      if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i += 2; continue; } quoted = false; i++; continue; }
      cell += ch; i++; continue;
    }
    if (ch === '"' && cell === '') { quoted = true; started = true; i++; continue; }
    if (ch === delimiter) { row.push(cell); cell = ''; started = true; i++; continue; }
    if (ch === '\n') { if (started || cell !== '' || row.length) { row.push(cell); rows.push(row); } row = []; cell = ''; started = false; i++; continue; }
    cell += ch; started = true; i++;
  }
  if (started || cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
/** Rows as objects keyed by the header line (like csv.DictReader: a short row leaves the missing cells undefined). */
export function csvRecords(text: string, delimiter = ',', universalNewlines = true): Record<string, string>[] {
  const [head, ...rest] = parseCsv(text, delimiter, universalNewlines);
  if (!head) return [];
  return rest.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]] as [string, string]).filter(([, v]) => v !== undefined)));
}
