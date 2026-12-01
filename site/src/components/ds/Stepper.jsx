// "Follow one record": a stepper that walks through numbered steps and drives a drawing.
//   <Stepper id="built-steps" title="Follow one record" label="Follow one record through the building"
//     steps={[{ title: 'Collected', text: '…' }, …]} labels={{ prev: 'Previous step', next: 'Next step', range: 'Step' }} />
// All steps are in the HTML: without JavaScript they read as a numbered list. With it, one step is shown, moved by a
// native range input and previous / next buttons; the caption is announced only when the reader steps.
// A drawing follows by listening for `ds:step` (detail.index, detail.user) or by `data-stepper="#id"` (the Blueprint);
// code can move the caption with element.dsStep(index, { silent: true }). Behaviour: components/ds/enhance.js.
// `children`: an artefact panel per step is not part of this component; listen for ds:step and show your own.
import '../../styles/ds.css';

export function Stepper({ id, title, label, steps, labels = {}, start = 0, as: H = 'h3', class: cls = '' }) {
  const n = steps.length, pad = (i) => String(i).padStart(2, '0');
  return (
    <aside class={`ds-follow${cls ? ` ${cls}` : ''}`} id={id} aria-label={label ?? title} data-ds-stepper data-ds-start={start} data-no-justify>
      {title && <p class="ds-key ds-key--ink">{title}</p>}
      <p class="ds-follow__n" data-ds-count aria-hidden="true">{pad(start + 1)} / {pad(n)}</p>
      <ol class="ds-follow__steps" data-ds-steps aria-live="off">
        {steps.map((s, i) => (
          <li hidden={i !== start}>
            <H class="ds-follow__title" data-ds-step-title>{s.title}</H>
            <p class="ds-follow__text">{s.text}</p>
          </li>
        ))}
      </ol>
      <div class="ds-scrub">
        <button type="button" data-ds-go="-1" aria-label={labels.prev ?? 'Previous step'}>‹</button>
        <input type="range" min="1" max={n} step="1" value={start + 1} aria-label={labels.range ?? title} data-bare />
        <button type="button" data-ds-go="1" aria-label={labels.next ?? 'Next step'}>›</button>
      </div>
    </aside>
  );
}
export default Stepper;
