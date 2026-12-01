// "Peel a layer": a row of buttons that isolates one layer of a drawing or a method, and the notes of each layer.
//   <PeelLayers id="built-peel" label="Peel a layer:" groupLabel="Peel a layer" whole={{ label: 'Whole building' }}
//     layers={[{ key: '1', label: '01 Sources' }, …]} />
//   <PeelPanels id="built-read" for="built-peel" layers={[{ key: '0', kicker, title, text, items }, { key: '1', … }]} />
// Buttons are aria-pressed; pressing the pressed one, or Esc, returns to the whole (key '0'). The panel of the chosen
// layer is shown in a live region. Without JavaScript the buttons are hidden and every panel is shown, one under the
// other. A drawing follows by listening for `ds:peel` (detail.key) on the document, or by `data-peel="#id"`
// (the Blueprint). Behaviour: components/ds/enhance.js.
import StatusChip from './StatusChip.jsx';
import '../../styles/ds.css';

export function PeelLayers({ id, label, groupLabel, layers, whole, panels, class: cls = '' }) {
  return (
    <div class={`ds-peel${cls ? ` ${cls}` : ''}`} id={id} role="group" aria-label={groupLabel ?? label} data-ds-peel data-ds-panels={panels ? `#${panels}` : undefined} data-no-justify>
      {label && <span>{label}</span>}
      {layers.map((l) => <button class="ds-tb" type="button" data-k={l.key} aria-pressed="false">{l.label}</button>)}
      {whole && <button class="ds-tb" type="button" data-k="0" aria-pressed="false">{whole.label}</button>}
    </div>
  );
}

/** The notes of each layer. `layers[i]`: { key, kicker, title, text, items: [{ label, live, off, href }] }; key '0' is the whole. */
export function PeelPanels({ id, layers, as: H = 'h3', class: cls = '' }) {
  return (
    <div class={`ds-layers${cls ? ` ${cls}` : ''}`} id={id} data-ds-layers aria-live="polite" data-no-justify>
      {layers.map((l) => (
        <div class="ds-layer" data-k={l.key} hidden={l.key !== '0'}>
          <div class="ds-read">
          <div class="ds-read__head">{l.kicker && <p class="ds-key">{l.kicker}</p>}<H>{l.title}</H></div>
          <div class="ds-read__body">
            {l.text && <p>{l.text}</p>}
            {l.items?.length > 0 && (
              <ul>{l.items.map((it) => (
                <li>{it.live && <StatusChip />}{it.off && <span class="ds-pill ds-pill--off">{it.offLabel ?? it.label}</span>}{!it.off && (it.href ? <a href={it.href}>{it.label}</a> : <span data-bp-item={it.count}>{it.label}</span>)}</li>
              ))}</ul>
            )}
          </div>
          </div>
        </div>
      ))}
    </div>
  );
}
export default PeelLayers;
