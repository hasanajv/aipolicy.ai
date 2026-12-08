// RFC 4180 CSV for research releases: UTF-8, comma, CRLF line ends, double quotes doubled, a field quoted when it holds a
// comma, a quote, a line break or leading/trailing space. Empty cell = no value (null). Values are never altered (no
// spreadsheet-formula escaping: a research file must keep the source's exact text; README says to import as text).
export type Cell = string | number | boolean | null | undefined;

export function csvCell(v: Cell): string {
  if (v === null || v === undefined) return '';
  const s = typeof v === 'string' ? v : String(v);
  return /[",\r\n]|^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: string[], rows: Cell[][]): string {
  return [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
