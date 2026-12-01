// Tap-to-define (usability review fix 21; docs/WORDING-PACK-GLOSSARY.md decision 3). A glossary word with a dotted
// underline: it opens a small popover with the plain meaning and "Open in the glossary"; Esc closes and focus returns
// (components/ds/enhance.js). Without JavaScript it is a plain link to /glossary/#<id>.
//   <Term id="evidence-class">evidence class</Term>
//   <Defined text={T.lede} terms={['record', 'source']} used={used} />    marks the first use of each term in a text
// An unknown id renders the plain text. Wording: content/glossary.json (DRAFT).
import { GLOSSARY, TERMS, termHref, markTerms } from './glossary.js';
import '../../styles/ds.css';

export function Term({ id, children }) {
  const t = TERMS.get(id);
  if (!t) return <>{children}</>;
  return (
    <a class="ds-term" href={termHref(id)} data-term={t.term} data-def={t.plain} data-more={GLOSSARY.ui.popoverOpen} data-close={GLOSSARY.ui.popoverClose} aria-expanded="false">{children ?? t.term}</a>
  );
}

/** A text with the first use of each listed glossary term marked. `used`: a Set shared by the texts of one page. */
export function Defined({ text, terms, used }) {
  return <>{markTerms(text, terms, used).map((p) => (typeof p === 'string' ? p : <Term id={p.id}>{p.text}</Term>))}</>;
}
export default Term;
