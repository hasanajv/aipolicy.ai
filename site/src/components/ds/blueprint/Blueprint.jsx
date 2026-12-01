// The Blueprint: aipolicy drawn as a building (owner decision 1 Dec 2026: concept C on the home page, with concept A's
// "follow one record" stepper in its expanded form). The drawing is written as SVG on the server (draw.js), so it is in
// the page without JavaScript, complete at rest. The browser adds motion and the links to the stepper and the peel
// buttons (client.js, loaded by BlueprintRuntime.astro).
//   <Blueprint variant="compact" id="bp-hero" />                                     home hero; not shown on phones
//   <Blueprint variant="expanded" id="bp-built" stepper="built-steps" peel="built-peel" />
// Each width gets its own drawing of the same building (styles/ds.css ".ds-bp__v"): the drawings that a width does
// not show are display:none, so they are out of the accessibility tree.
import { drawBlueprint } from './draw.js';
import { blueprintData } from './data.js';
import '../../../styles/ds.css';

const D = blueprintData();
const rev = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase();

export function Blueprint({ variant = 'expanded', id = 'bp', stepper, peel, class: cls = '' }) {
  const kinds = variant === 'compact' ? ['small'] : ['big', 'small', 'phone'];
  return (
    <div class={`ds-fig ds-bp ds-bp--${variant}${cls ? ` ${cls}` : ''}`} id={id} data-ds-blueprint={variant} data-stepper={stepper ? `#${stepper}` : undefined} data-peel={peel ? `#${peel}` : undefined}
      data-news-daily={D.ui.newsDaily}>
      {kinds.map((k) => <div class={`ds-bp__v ds-bp__v--${k}`} dangerouslySetInnerHTML={{ __html: drawBlueprint(k, D, { id: `${id}${k}`, rev: rev() }) }} />)}
    </div>
  );
}
export default Blueprint;
