// The frame in which leader lines are drawn between callouts and their points.
//   <LeaderLines>
//     <Callout n={1} lead="quote" title="Exact quote">…</Callout>
//     <Sheet>… <mark data-anchor="quote">…</mark> …</Sheet>
//   </LeaderLines>
// The lines are an overlay drawn in the browser (components/ds/enhance.js): they depend on where the layout puts the
// note and the point, so they cannot be drawn at build time. Without JavaScript, in print and wherever the container's
// CSS sets `--ds-leaders: off` (do this under about 1100 px), the numbers on note and point carry the link.
// A note that is hovered or focused lights its line and its point (.is-hot).
import '../../styles/ds.css';

export function LeaderLines({ children, class: cls = '', as: Tag = 'div', ...rest }) {
  return <Tag class={`ds-leaders${cls ? ` ${cls}` : ''}`} data-ds-leaders {...rest}>{children}</Tag>;
}
export default LeaderLines;
