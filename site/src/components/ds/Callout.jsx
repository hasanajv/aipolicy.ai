// A note that belongs to a point in a drawing or on a sheet.
//   <Callout n={1} title="Source" lead="source">…</Callout>
// `n` is the number shown on the note; put the same number on the point with <NumberMarker n={1} anchor="source" />
// (or data-anchor="source" on any element). Inside <LeaderLines> a line is drawn from the note to the point on wide
// screens; on phones, in print and without JavaScript the shared number carries the link. `as` sets the heading level.
import '../../styles/ds.css';

export function Callout({ n, title, lead, as: H = 'h3', tone = 'red', children, class: cls = '', ...rest }) {
  return (
    <div class={`ds-callout${cls ? ` ${cls}` : ''}`} data-lead={lead} tabIndex={lead ? 0 : undefined} {...rest}>
      {(n != null || title) && (
        <div class="ds-callout__h">
          {n != null && <span class={`ds-num${tone === 'ink' ? ' ds-num--ink' : ''}`} aria-hidden={title ? undefined : 'true'}>{n}</span>}
          {title && <H>{title}</H>}
        </div>
      )}
      {children}
    </div>
  );
}

/** The numbered point a callout refers to. `anchor` is the callout's `lead`. `line`: outlined instead of filled. */
export function NumberMarker({ n, anchor, tone, line = false, label }) {
  return <span class={`ds-num${tone === 'ink' ? ' ds-num--ink' : ''}${line ? ' ds-num--line' : ''}`} data-anchor={anchor} aria-label={label}>{n}</span>;
}

/** A ticked list item inside a callout ("checks passed"). */
export function Tick({ children }) {
  return <li><span class="ds-tick" aria-hidden="true"></span><span>{children}</span></li>;
}
export default Callout;
