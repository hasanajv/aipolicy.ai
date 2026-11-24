// /intelligence-hub/profiles/sectors/ (DRAFT, unlisted): sectors by name, published records per database that records a
// sector, the records counted under no sector, and the open table of correspondences (GET /v1/intelligence/sectors).
import { useMemo } from 'preact/hooks';
import { X, C, ROOT, fill, num, useIntel, Status, Standing, Provenance, How, None } from './lib.jsx';

const T = X.sectors;

/** One cell: published records, with the Register's split by how the sector was assigned. */
export function SectorCell({ c }) {
  if (c == null) return <span class="cy-none">{T.notCounted}</span>;
  if (!c.published) return <None />;
  // Since 24 Nov 2026 a Register sector from a keyword rule alone is not counted (keyword_rule is 0); a person's confirmation is.
  return <span data-published={c.published}>{num(c.published)}{c.by_basis && <span class="pf-sub">{fill(T.stated, { n: num(c.by_basis.stated_by_source) })}; {c.by_basis.keyword_rule ? fill(T.rule, { n: num(c.by_basis.keyword_rule) }) : fill(T.person, { n: num(c.by_basis.confirmed_by_person ?? 0) })}</span>}</span>;
}

export function Crosswalk({ rows, names }) {
  return (
    <div class="hd-scroll"><table class="cy-table pf-table" data-pf-crosswalk>
      <thead><tr><th scope="col">{T.colSector}</th>{[...names.keys()].map((id) => <th scope="col">{names.get(id)}</th>)}</tr></thead>
      <tbody>{rows.map((s) => <tr data-sector={s.code}>
        <th scope="row">{s.label}{s.note && <span class="pf-sub">{s.note}</span>}</th>
        {[...names.keys()].map((id) => { const x = s.codes.find((c) => c.dataset === id); return <td data-th={names.get(id)}>{x ? x.codes.map((c) => c.label).join('; ') : '—'}</td>; })}
      </tr>)}</tbody>
    </table></div>
  );
}

export default function Sectors() {
  const s = useIntel('/sectors');
  const d = s.data;
  const names = useMemo(() => new Map((d?.datasets ?? []).map((x) => [x.id, x.short_name ?? x.name])), [d]);
  return (
    <div class="ci cv" data-sectors>
      <Standing extra={X.apiNotes.sectors} />
      <Status s={s} />
      {d && <>
        <section class="hd-panel" aria-labelledby="pf-sec-h">
          <h2 class="hd-h" id="pf-sec-h">{T.title}</h2>
          <p class="hd-note">{X.apiNotes.register_basis} {T.noSectorField}</p>
          <div class="hd-scroll"><table class="cy-table pf-table" data-pf-sectors>
            <thead><tr><th scope="col">{T.colSector}</th>{[...names.keys()].map((id) => <th scope="col" class="n">{names.get(id)}</th>)}</tr></thead>
            <tbody>
              {d.items.map((x) => <tr data-sector={x.code}>
                <th scope="row"><a href={`${ROOT}/sector/?code=${x.code}`}>{x.label}</a></th>
                {[...names.keys()].map((id) => <td class="n" data-th={names.get(id)}><SectorCell c={x.datasets[id]} /></td>)}
              </tr>)}
              <tr data-sector="none"><th scope="row">{T.withoutTitle}<span class="pf-sub">{T.withoutNote}</span></th>
                {[...names.keys()].map((id) => <td class="n" data-th={names.get(id)}>{num(d.without_sector[id])}</td>)}</tr>
            </tbody>
          </table></div>
        </section>
        <section class="hd-panel" aria-labelledby="pf-cw-h">
          <h2 class="hd-h" id="pf-cw-h">{T.crosswalkTitle}</h2>
          <p class="hd-note">{T.crosswalkIntro}</p>
          <Crosswalk rows={d.crosswalk} names={names} />
        </section>
        <Provenance items={d.datasets.map((x) => x.provenance)} names={names} />
      </>}
      <How />
    </div>
  );
}
