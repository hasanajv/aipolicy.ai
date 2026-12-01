// Row detail drawer of a database explorer (Dec 2026): opens beside the list without leaving it. Shows the record's
// status in words, key facts, its sources with the quoted passages, its evidence class (Knowledge Engine), and the link to
// the full record page. Esc or the close button closes it and focus returns to the row's button.
import { useEffect, useRef } from 'preact/hooks';
import { W, fmtDate, useJson } from './lib.js';
import { safeUrl } from '../observatory/lib.js';

const D = W.drawer;
export default function Drawer({ id, api, dataset, href, facts, chips, onClose }) {
  const rec = useJson(id ? `${api}/records/${encodeURIComponent(id)}` : null);
  const meta = useJson(id ? `/v1/records/${dataset}/${encodeURIComponent(id)}/meta` : null);
  const panel = useRef(null), closeBtn = useRef(null);
  useEffect(() => {
    if (!id) return;
    const prev = document.activeElement;
    closeBtn.current?.focus();
    const key = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
      if (e.key === 'Tab' && panel.current) {
        const f = [...panel.current.querySelectorAll('a[href],button:not([disabled]),[tabindex="0"]')];
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener('keydown', key);
    document.documentElement.classList.add('dv-locked');
    return () => { document.removeEventListener('keydown', key); document.documentElement.classList.remove('dv-locked'); prev?.focus?.(); };
  }, [id]);
  if (!id) return null;
  const r = rec.data;
  const ev = meta.data?.record;
  return (
    <div class="dv-drawer" data-drawer>
      <div class="dv-drawer__scrim" onClick={onClose} aria-hidden="true" />
      <aside class="dv-drawer__panel" role="dialog" aria-modal="true" aria-labelledby="dv-drawer-t" ref={panel}>
        <div class="dv-drawer__bar">
          <span class="dv-drawer__id">{id}</span>
          <button type="button" class="dv-x" ref={closeBtn} onClick={onClose} aria-label={D.close}>×</button>
        </div>
        {!r ? <p aria-busy="true" class="dv-sub">{rec.error ? W.summary.offline : W.explorer.loading}</p> : (
          <div class="dv-drawer__body">
            <div class="dv-chips">{(chips?.(r) ?? []).map((c) => <span class={`dv-chip dv-chip--${c.tone ?? 'plain'}`}>{c.label}</span>)}</div>
            <h2 class="dv-drawer__t" id="dv-drawer-t">{r.title}</h2>
            {r.summary && <p class="dv-drawer__sum">{r.summary}</p>}
            {(chips?.(r) ?? []).filter((c) => c.note).map((c) => <p class="dv-note" role="note">{c.note}</p>)}
            <h3 class="dv-h4">{D.keyFacts}</h3>
            <dl class="dv-facts">{(facts?.(r) ?? []).filter(([, v]) => v != null && v !== '' && !(Array.isArray(v) && !v.length)).map(([k, v]) => <div><dt>{k}</dt><dd>{Array.isArray(v) ? v.join('; ') : v}</dd></div>)}
              {ev?.evidence_class && <div><dt>{D.evidence}</dt><dd>{W.evidenceClasses[ev.evidence_class] ?? ev.evidence_class}</dd></div>}
            </dl>
            {!!r.sources?.length && <>
              <h3 class="dv-h4">{D.sources} <span class="dv-muted">{r.sources.length}</span></h3>
              <ol class="dv-srcs">{r.sources.map((s) => (
                <li>
                  <div class="dv-srcs__t">{safeUrl(s.url) ? <a href={safeUrl(s.url)} rel="noopener noreferrer" target="_blank">{s.title ?? s.url}</a> : s.title}</div>
                  <div class="dv-srcs__m">{[s.publisher, s.date && fmtDate(s.date), s.type_label].filter(Boolean).join(' · ')}{s.official && <span class="dv-chip dv-chip--ok">{D.official}</span>}</div>
                  {s.quote ? <blockquote class="dv-quote"><span class="visually-hidden">{D.quote}: </span>{s.quote}</blockquote> : null}
                </li>))}</ol>
            </>}
            <p class="dv-drawer__go"><a class="hd-btn" href={href(id)}>{D.open} →</a></p>
          </div>
        )}
      </aside>
    </div>
  );
}
