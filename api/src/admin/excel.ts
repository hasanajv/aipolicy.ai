// Excel workbooks for the admin panel: one sheet per table, a bold frozen header, filters on every column,
// and a cover sheet saying what the file contains and what it leaves out.
import ExcelJS from 'exceljs';

export interface Sheet { name: string; columns: { header: string; key: string; width?: number }[]; rows: Record<string, unknown>[] }

/** Text that starts like a formula is stored as text, so a cell can never run as a formula in Excel. */
const safe = (v: unknown) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v);

export async function workbook(title: string, about: string[], sheets: Sheet[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'aipolicy admin';
  wb.created = new Date();
  const cover = wb.addWorksheet('About');
  cover.getColumn(1).width = 110;
  cover.addRow([title]).font = { bold: true, size: 14 };
  cover.addRow([`Exported ${new Date().toISOString().replace('T', ' ').slice(0, 16)} UTC`]);
  cover.addRow([]);
  for (const line of about) cover.addRow([line]).alignment = { wrapText: true };
  cover.addRow([]);
  cover.addRow(['Sheets: ' + sheets.map((s) => `${s.name} (${s.rows.length} rows)`).join(' · ')]);
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name.slice(0, 31), { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.columns = s.columns.map((c) => ({ header: c.header, key: c.key, width: c.width ?? Math.min(40, Math.max(10, c.header.length + 2)) }));
    for (const r of s.rows) ws.addRow(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, safe(Array.isArray(v) ? v.join('; ') : v)])));
    const head = ws.getRow(1);
    head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF161A22' } };
    if (s.rows.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: s.columns.length } };
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const counts = (rows: Record<string, any>[], key: string, label: string) => {
  const m = new Map<string, number>();
  for (const r of rows) for (const v of [].concat(r[key] ?? '(not given)')) m.set(String(v || '(not given)'), (m.get(String(v || '(not given)')) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([value, n]) => ({ breakdown: label, value, reports: n, share: rows.length ? Math.round((n / rows.length) * 1000) / 10 : 0 }));
};
