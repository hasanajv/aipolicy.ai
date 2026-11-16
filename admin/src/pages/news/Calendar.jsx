// AIPolicy News → Calendar: published and scheduled articles by day and publication slot (UTC). Drag a scheduled or
// waiting article onto a slot to (re)schedule it, or use the "Move" menu on its card.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Button, Icon, toast } from '../../ui.jsx';
import { Pill, STATUS, msg, href } from './common.jsx';

const DAY = 864e5;
const ymd = (d) => d.toISOString().slice(0, 10);
const hm = (iso) => iso?.slice(11, 16);

export default function Calendar() {
  const [start, setStart] = useState(() => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); return new Date(d.getTime() - DAY); });
  const days = Array.from({ length: 7 }, (_, i) => new Date(start.getTime() + i * DAY));
  const { data, loading, reload } = useLoad(`/news/calendar?from=${ymd(days[0])}&to=${ymd(days[6])}`);
  const [drag, setDrag] = useState(null);
  const move = async (id, day, slot) => {
    const at = new Date(`${ymd(day)}T${slot}:00Z`);
    if (at.getTime() < Date.now()) return toast('Choose a slot in the future', 'bad');
    const r = await api('POST', `/news/articles/${id}/schedule`, { at: at.toISOString() });
    if (!r.ok) return toast(msg(r), 'bad');
    toast(`Scheduled for ${ymd(day)} ${slot} UTC`); reload();
  };
  if (loading && !data) return <div class="card"><Loading rows={6} /></div>;
  const items = data?.items ?? [];
  const placed = items.filter((x) => x.at);
  const waiting = items.filter((x) => !x.at && ['awaiting_verification', 'approved'].includes(x.status));
  const slots = data?.slots ?? [];
  const inSlot = (day, slot, i) => placed.filter((x) => x.at.slice(0, 10) === ymd(day) && (i === slots.length - 1 ? hm(x.at) >= slot : hm(x.at) >= slot && hm(x.at) < slots[i + 1]) || (i === 0 && x.at.slice(0, 10) === ymd(day) && hm(x.at) < slot));
  const Card = ({ x }) => <div class={`nw-cal__item nw-cal__item--${x.status}${x.breaking ? ' is-breaking' : ''}`} draggable={x.status !== 'published'} onDragStart={() => setDrag(x.id)} onDragEnd={() => setDrag(null)}>
    <a href={href(`articles/${x.id}`)}>{x.headline ?? 'Untitled'}</a>
    <span class="row" style="gap:4px">{x.breaking && <span class="pill pill--new">Breaking</span>}<Pill map={STATUS} v={x.status} />{x.at && <span class="muted" style="font-size:11px">{hm(x.at)}</span>}</span>
    {x.status !== 'published' && <select class="select nw-cal__move" aria-label={`Move “${x.headline}” to a slot`} value="" onChange={(e) => { const [d, s] = e.currentTarget.value.split('|'); if (d) move(x.id, new Date(`${d}T00:00:00Z`), s); }}>
      <option value="">Move to…</option>{days.filter((d) => d.getTime() + DAY > Date.now()).flatMap((d) => slots.map((s) => <option value={`${ymd(d)}|${s}`}>{ymd(d)} {s}</option>))}</select>}
  </div>;
  return (
    <div class="stack">
      <PageHeader title="Publication calendar" sub={`Publication slots (UTC): ${slots.join(', ')}. Daily target: ${data?.target ?? '—'} articles. Drag a card onto a slot, or use “Move to…”, to schedule it; scheduling approves the article.`}
        actions={<><Button onClick={() => setStart(new Date(start.getTime() - 7 * DAY))}><Icon name="back" size={15} />Earlier</Button><Button onClick={() => setStart(new Date(start.getTime() + 7 * DAY))}>Later</Button></>} />
      {waiting.length > 0 && <section class="card card__pad"><h2 class="nr-h">Waiting for review or a slot ({waiting.length})</h2><div class="nw-cal__waiting">{waiting.map((x) => <Card x={x} />)}</div></section>}
      <div class="table-wrap card" tabIndex={0} role="region" aria-label="Calendar">
        <table class="t nw-cal"><thead><tr><th>Slot</th>{days.map((d) => <th class={ymd(d) === ymd(new Date()) ? 'is-today' : ''}>{d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })}<div class="muted" style="font-weight:500; text-transform:none; letter-spacing:0">{((k) => `${k} article${k === 1 ? '' : 's'}`)(placed.filter((x) => x.at.slice(0, 10) === ymd(d)).length)}</div></th>)}</tr></thead>
          <tbody>{slots.map((s, i) => <tr><th>{s}</th>{days.map((d) => <td class={drag ? 'nw-cal__drop' : ''} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (drag) move(drag, d, s); setDrag(null); }}>
            {inSlot(d, s, i).map((x) => <Card x={x} />)}</td>)}</tr>)}</tbody></table>
      </div>
    </div>
  );
}
