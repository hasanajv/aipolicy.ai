// Corrections of a source's landing page recorded in the 2026-11 snapshot (source audit of 24 Nov 2026,
// reports/SOURCE-AUDIT-REGISTER-SOURCES-2026-11-24.md section 8.3). The snapshot files are checksummed and reproduce the
// research build, so they are not edited: the import applies these over the snapshot's values, and migration 206 applies
// them to a database imported before. Each address was opened on 24 Nov 2026.
//
// - Vermont: the snapshot gives the legislature's home page. The Agency of Digital Services' page on artificial
//   intelligence lists the "Inventory of Automated Decision Systems" (2025, 2024 and the original report) under its key
//   documents: that is the register's own page. The data file (the ADS 2026 annual report) is unchanged.
// - California: the snapshot gives CDT's home page. CDT publishes the inventory only as a report to the Legislature
//   (the data file, unchanged); there is no web page of the inventory itself. The landing page is CDT's page
//   "Reports to the State Legislature", which links the report, and the note says so.
export interface SourceCorrection { url: string; was: string; note: string }

export const SOURCE_CORRECTIONS: Record<string, SourceCorrection> = {
  'us-vt-ai-inventory': {
    url: 'https://digitalservices.vermont.gov/ai', was: 'https://legislature.vermont.gov/',
    note: 'Landing page corrected on 24 Nov 2026: the Agency of Digital Services page that lists the Inventory of Automated Decision Systems (earlier recorded: the legislature\'s home page).',
  },
  'us-ca-high-risk-ads': {
    url: 'https://www.cdt.ca.gov/resources/reports-to-the-state-legislature/', was: 'https://cdt.ca.gov/',
    note: 'Landing page corrected on 24 Nov 2026: CDT publishes the inventory only as a report to the Legislature (the data file); there is no separate web page for it. Landing page: CDT\'s page of reports to the Legislature, which links the report (earlier recorded: CDT\'s home page).',
  },
};

/** A snapshot source row with the correction applied (url replaced, note appended once). */
export function correctedSource<T extends { id: string; url?: unknown; notes?: unknown }>(s: T): T {
  const c = SOURCE_CORRECTIONS[s.id];
  if (!c) return s;
  const notes = typeof s.notes === 'string' && s.notes.trim() ? s.notes : null;
  return { ...s, url: c.url, notes: notes?.includes(c.note) ? notes : [notes, c.note].filter(Boolean).join(' ') };
}
