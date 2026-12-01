// A drawing sheet: the framed surface a record, a chart or a drawing sits on. `grid` puts it on grid paper;
// `pad` adds the standard padding; `as` sets the element (article, section, figure …).
//   <Sheet as="article" pad>…</Sheet>
import '../../styles/ds.css';

export function Sheet({ children, grid = false, pad = false, as: Tag = 'div', class: cls = '', ...rest }) {
  return <Tag class={`ds-sheet${grid ? ' ds-gridpaper' : ''}${pad ? ' ds-sheet--pad' : ''}${cls ? ` ${cls}` : ''}`} {...rest}>{children}</Tag>;
}

/** The exact words of a source. `cite` is the line under them (law, article, "exact words of the official text"). */
export function Quote({ children, cite, mark = true, lang }) {
  return <blockquote class="ds-quote" lang={lang}>“{mark ? <mark>{children}</mark> : children}”{cite && <footer>{cite}</footer>}</blockquote>;
}
/** The small red mono label above a heading. */
export function KeyLabel({ children, ink = false, as: Tag = 'p' }) {
  return <Tag class={`ds-key${ink ? ' ds-key--ink' : ''}`}>{children}</Tag>;
}
/** A small tag; `evidence` for an evidence class. */
export function Tag({ children, evidence = false }) {
  return <span class={`ds-tag${evidence ? ' ds-tag--ev' : ''}`}>{children}</span>;
}
export default Sheet;
