// "Explore all records →" on a database page (owner, 2 Dec 2026): a clear entry strip near the top of the page that opens
// the full explorer over the whole window. The open state is in the address (?fx=1 plus the explorer's own x-keys), so a
// link from a card ("Explore all records →" on /databases/) or a shared link opens it directly; Back closes it.
import { useEffect, useState } from 'preact/hooks';
import FullExplorer, { writeX } from './FullExplorer.jsx';
import { ADAPTERS, apiEnabled } from './adapters.js';
import X from '../../content/explorer.json';
import '../../styles/explorer.css';

const strip = (s) => String(s ?? '').replace(/^DRAFT — /, '');
const isOpen = () => typeof location !== 'undefined' && new URLSearchParams(location.search).get('fx') === '1';

export default function ExploreEntry({ dataset, name, compact = false }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setOpen(isOpen());
    const pop = () => setOpen(isOpen());
    addEventListener('popstate', pop);
    return () => removeEventListener('popstate', pop);
  }, []);
  if (!apiEnabled || !ADAPTERS[dataset]) return null;
  const go = (v) => {
    if (v) { const u = new URL(location.href); u.searchParams.set('fx', '1'); history.pushState(history.state, '', u.toString()); }
    else { writeX(null, { extra: { fx: null } }); }
    setOpen(v);
  };
  return (
    <>
      <div class={`fx-entry${compact ? " fx-entry--compact" : ""}`} data-no-print data-no-justify>
        <p class="fx-entry__t">{strip(X.text.lede)}</p>
        <button type="button" class="fx-entry__btn" onClick={() => go(true)} aria-haspopup="dialog">{X.ui.open} <span aria-hidden="true">→</span></button>
      </div>
      {open && <FullExplorer load={ADAPTERS[dataset]} loadKey={dataset} full heading={name} onFull={go} />}
    </>
  );
}
