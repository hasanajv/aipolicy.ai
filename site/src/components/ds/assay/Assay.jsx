// The Assay: the route of one record through the checks (owner decision 1 Dec 2026: concept A for the method pages).
// Server-rendered SVG, one drawing per width (styles/ds-method.css ".ds-as__v"); complete at rest. With JavaScript
// the red ring moves to the step chosen in the stepper named by `stepper` (components/ds/assay/client.js, loaded by
// AssayRuntime.astro).
//   <Assay id="assay" stepper="assay-steps" />
import { drawAssay } from './draw.js';
import { blueprintData } from '../blueprint/data.js';
import V from '../../../content/how-we-verify.json';
import '../../../styles/ds.css';
import '../../../styles/ds-method.css';

const D = blueprintData();
export function Assay({ id = 'assay', stepper, class: cls = '' }) {
  return (
    <div class={`ds-fig ds-as${cls ? ` ${cls}` : ''}`} id={id} data-ds-assay data-stepper={stepper ? `#${stepper}` : undefined} data-step="1">
      {['big', 'small', 'phone'].map((k) => <div class={`ds-as__v ds-as__v--${k}`} dangerouslySetInnerHTML={{ __html: drawAssay(k, D, V.drawing, { id: `${id}${k}` }) }} />)}
    </div>
  );
}
export default Assay;
