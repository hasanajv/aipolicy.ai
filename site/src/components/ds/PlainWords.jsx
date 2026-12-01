// The "In plain words" box (usability review fix 21; content/plain-words.json, DRAFT): what this page is, what you can
// do here and what it does not tell you, in three short parts, with the page's glossary words tap-to-define.
//   <PlainWords page="databases" />          the key of the page in plain-words.json
// Put it directly under the page title and lede. A box with `showOnlyWhen` in the content is never shown by this
// component (CLAUDE.md rule 1): pass `force` only from the page that knows its condition holds.
// On phones the box opens with its first sentence and a "More" button (docs/WORDING-PACK-GLOSSARY.md decision 4);
// without JavaScript, on wider screens and in print the whole box is shown.
// Needs <DsRuntime /> on the page for the popovers; without JavaScript the marked words are links to the glossary.
import P from '../../content/plain-words.json';
import { GLOSSARY, GLOSSARY_HREF } from './glossary.js';
import { Defined } from './Term.jsx';
import '../../styles/ds.css';

export function PlainWords({ page, force = false, as: H = 'h2', class: cls = '' }) {
  const b = P.pages[page];
  if (!b || (b.showOnlyWhen && !force)) return null;
  const used = new Set(), id = `plain-${page}`;
  // the first sentence of "what this is" stays; the rest folds away on phones
  const cut = String(b.what ?? '').search(/(?<=[.!?])\s+(?=[A-Z])/), first = cut > 0 ? b.what.slice(0, cut) : b.what, rest = cut > 0 ? b.what.slice(cut) : '';
  return (
    <aside class={`ds-plain${cls ? ` ${cls}` : ''}`} aria-labelledby={id} data-ds-plain data-no-justify>
      <H class="ds-plain__h" id={id}>{P.ui.title}</H>
      <dl>
        {b.what && <div><dt>{P.ui.what}</dt><dd><Defined text={first} terms={b.terms} used={used} />{rest && <span class="ds-plain__rest"><Defined text={rest} terms={b.terms} used={used} /></span>}</dd></div>}
        {['do', 'notTell'].map((k) => b[k] && <div class="ds-plain__rest"><dt>{P.ui[k]}</dt><dd><Defined text={b[k]} terms={b.terms} used={used} /></dd></div>)}
      </dl>
      <button class="ds-plain__more" type="button" data-ds-more aria-expanded="false" data-more={P.ui.more} data-less={P.ui.less}>{P.ui.more}</button>
      <p class="ds-plain__foot ds-plain__rest">{GLOSSARY.ui.tapHint} <a href={GLOSSARY_HREF}>{P.ui.glossary} →</a></p>
    </aside>
  );
}
export default PlainWords;
