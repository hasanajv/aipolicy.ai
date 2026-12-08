// "Embed" under a public chart (Monday prompt of 7 Dec 2026, Phase 9 B; docs/CHART-EMBEDS.md). Shown only while the
// feature chartEmbeds is on. A small panel: "Fixed at this edition" (default, for series whose past months are never
// recounted) or "Always latest"; the iframe code; PNG and SVG downloads; the credit line. The embed page itself is
// aipolicy.ai/embed/<chart-id>/ (rendered by the API: no script, no cookie).
import { useState } from 'preact/hooks';
import { API_BASE } from '../../lib/api.js';
import E from '../../content/embeds.json';

const SITE = 'https://aipolicy.ai';
const fill = (t, o) => String(t).replace(/\{(\w+)\}/g, (_, k) => String(o[k] ?? ''));
const monthName = (p) => { const [y, m] = String(p).split('-').map(Number); return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }); };

/** embed: { id, title, dataset, dataDate (YYYY-MM), fixedAvailable } */
export default function EmbedButton({ embed }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState(embed.fixedAvailable ? 'fixed' : 'latest');
  const [copied, setCopied] = useState(false);
  const back = typeof location !== 'undefined' ? location.pathname : '/';
  const q = new URLSearchParams();
  if (mode === 'fixed') q.set('edition', embed.dataDate);
  q.set('back', back);
  const src = `${SITE}/embed/${embed.id}/?${q}`;
  const code = `<iframe src="${src}" title="${embed.title.replace(/"/g, '&quot;')} (aipolicy)" width="100%" height="420" style="border:0;max-width:100%" loading="lazy"></iframe>`;
  const credit = fill(E.creditTemplate, { dataset: embed.dataset, date: monthName(embed.dataDate), licence: E.licence ? `, ${E.licence}` : '' });
  const pid = `emb-${embed.id.replace(/[^a-z0-9]/gi, '-')}`;
  const svgUrl = `${API_BASE}/v1/embeds/${embed.id}.svg${mode === 'fixed' ? `?edition=${embed.dataDate}` : ''}`;
  const name = `aipolicy-${embed.id.replace(/\./g, '-')}${mode === 'fixed' ? `-${embed.dataDate}` : ''}`;
  const save = (blob, ext) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${name}.${ext}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  const svg = async () => { const r = await fetch(svgUrl, { credentials: 'omit' }); if (r.ok) save(await r.blob(), 'svg'); };
  const png = async () => {
    const r = await fetch(svgUrl, { credentials: 'omit' });
    if (!r.ok) return;
    const url = URL.createObjectURL(new Blob([await r.text()], { type: 'image/svg+xml' }));
    const img = new Image();
    img.onload = () => { const c = document.createElement('canvas'); c.width = img.width * 2; c.height = img.height * 2; const x = c.getContext('2d'); x.scale(2, 2); x.drawImage(img, 0, 0); URL.revokeObjectURL(url); c.toBlob((b) => b && save(b, 'png'), 'image/png'); };
    img.src = url;
  };
  const copy = async () => { try { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* select the code by hand */ } };
  return (
    <div class="dv-embed" data-no-print>
      <button type="button" class="dv-embed__btn" aria-expanded={open} aria-controls={pid} onClick={() => setOpen(!open)}>{E.button}</button>
      {open && (
        <div id={pid} class="dv-embed__panel" role="group" aria-label={E.panelTitle}>
          <fieldset>
            <legend class="visually-hidden">{E.panelTitle}</legend>
            <label><input type="radio" name={`${pid}-m`} checked={mode === 'fixed'} disabled={!embed.fixedAvailable} onChange={() => setMode('fixed')} /> {E.fixed}</label>
            <label><input type="radio" name={`${pid}-m`} checked={mode === 'latest'} onChange={() => setMode('latest')} /> {E.latest}</label>
          </fieldset>
          <p class="dv-sub">{mode === 'fixed' ? fill(E.fixedNote, { edition: monthName(embed.dataDate) }) : E.latestNote}{!embed.fixedAvailable ? ` ${E.fixedNotAvailable}` : ''}</p>
          <label class="dv-embed__code">{E.code}<textarea readonly rows={3} value={code} onFocus={(e) => e.currentTarget.select()} /></label>
          <div class="dv-embed__actions">
            <button type="button" onClick={copy}>{copied ? E.copied : E.copy}</button>
            <button type="button" onClick={png}>{E.png}</button>
            <button type="button" onClick={svg}>{E.svg}</button>
            <a href="/use-our-charts/">{E.help}</a>
          </div>
          <p class="dv-sub"><strong>{E.credit}:</strong> {credit}</p>
        </div>
      )}
    </div>
  );
}
