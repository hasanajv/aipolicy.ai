// Research → Experiments Lab: every study at a glance (fieldwork progress, completion, data quality), and new
// studies from ready-made templates or from scratch in any format.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, Icon, ExpPill, ago, fmtDate, toast, errText } from '../ui.jsx';

/** Lifecycle stages shown on a card (M7.1) where they add to the status: the waiting steps before launch, and after closing. */
const LIFE = { ethics_approval: 'Ethics approval', translation_review: 'Translation review', second_review: 'Second review', full_launch: 'Ready for full launch', analysis: 'Analysis', publication: 'Publication', archive: 'Archived' };
import { FORMATS, FormatBadge, pct } from './lab/common.jsx';

const GROUPS = [['live', 'Live now'], ['paused', 'Paused'], ['review', 'Waiting for review'], ['approved', 'Approved, not launched'], ['draft', 'Drafts'], ['closed', 'Closed']];

function NewStudy({ open, onClose }) {
  const { data } = useLoad(open ? '/experiments/templates' : null);
  const [title, setTitle] = useState('');
  const [pick, setPick] = useState('tpl:fair-or-not');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const create = async () => {
    setErr('');
    if (title.trim().length < 3) return setErr('Give the study a title (you can change it later).');
    setBusy(true);
    const [kind, key] = pick.split(':');
    const r = await api('POST', '/experiments', kind === 'tpl' ? { title: title.trim(), template: key } : { title: title.trim(), format: key });
    setBusy(false);
    if (!r.ok) return setErr(errText(r));
    toast('Draft created'); location.hash = `#/experiments/${r.data.id}`;
  };
  return (
    <Dialog open={open} onClose={onClose} title="New study" wide
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={create}>Create draft</Button></>}>
      <Field label="Working title" hint="Shown to respondents. You can change it until the study is sent for review."><input class="input" value={title} onInput={(e) => setTitle(e.currentTarget.value)} placeholder="e.g. Fair or not? Automated decisions in hiring" /></Field>
      <fieldset class="fieldset">
        <legend>Start from a ready-made study</legend>
        <div class="tpl-grid">
          {(data?.items ?? []).map((t) => (
            <label class={`tpl${pick === `tpl:${t.key}` ? ' is-on' : ''}`}>
              <input type="radio" name="pick" class="sr" checked={pick === `tpl:${t.key}`} onChange={() => setPick(`tpl:${t.key}`)} />
              <FormatBadge f={t.format} />
              <strong>{t.name}</strong>
              <span>{t.blurb}</span>
              <small class="muted">About {t.minutes} min · {t.versions > 1 ? `${t.versions} versions · ` : ''}target {t.target_n} · pre-registration filled in</small>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset class="fieldset">
        <legend>Or start empty</legend>
        <div class="chips">{Object.entries(FORMATS).map(([k, f]) => <button type="button" class="chip" aria-pressed={pick === `blank:${k}`} title={f.hint} onClick={() => setPick(`blank:${k}`)}>{f.label}</button>)}</div>
      </fieldset>
      {err && <div class="notice notice--red"><Icon name="alert" size={18} />{err}</div>}
    </Dialog>
  );
}

export default function Experiments({ me } = {}) {
  const { data, loading } = useLoad('/experiments');
  const [creating, setCreating] = useState(false);
  const items = data?.items ?? [];
  const live = items.filter((e) => e.status === 'live');
  const kpi = [
    ['Live studies', live.length],
    ['Responses in the last 7 days', items.reduce((a, e) => a + (e.last7 ?? 0), 0)],
    ['Waiting for review', items.filter((e) => e.status === 'review').length],
    ['Results published', items.filter((e) => e.results_public).length],
  ];
  return (
    <div>
      <PageHeader title="Experiments Lab" sub="Studies the public takes part in on the website and in the app: surveys, A/B experiments, choice games, card games and quick polls. Each is pre-registered, approved by a second person, then fielded, analysed and — if you choose — published."
        actions={<Button variant="primary" onClick={() => setCreating(true)}><Icon name="plus" size={16} />New study</Button>} />

      {me?.superAdmin && items.some((e) => e.awaiting_owner_ethics) && <div class="notice notice--warn" role="status" style="margin-bottom:18px" data-awaiting-ethics-notice><Icon name="alert" size={18} />
        <span><strong>Awaiting your ethics approval: {items.filter((e) => e.awaiting_owner_ethics).length === 1 ? '1 study' : `${items.filter((e) => e.awaiting_owner_ethics).length} studies`}.</strong> Each study needs your decision for its current protocol before it can be launched. Open the study, then Launch plan → Lifecycle and approvals.</span></div>}
      <div class="grid grid--4" style="margin-bottom:18px">{kpi.map(([l, n]) => <div class="card card__pad stat"><span>{l}</span><strong>{n}</strong></div>)}</div>

      <ol class="card card__pad lab-steps" aria-label="How a study goes live">
        {['Design it (or start from a template)', 'Try it with a private preview link', 'A second person approves — the plan is locked', 'Soft launch (pilot by link), then full launch', 'Watch progress and data quality', 'Analyse, export, publish results'].map((t, i) => <li><span>{i + 1}</span>{t}</li>)}
      </ol>

      {loading && !data ? <div class="card"><Loading /></div> : !items.length ? (
        <div class="card"><Empty icon="flask" title="No studies yet" text="No study has been created yet. Start from a ready-made study: it comes with the questions and consent text filled in. Nothing is shown to the public until you launch it."><Button variant="primary" onClick={() => setCreating(true)}>New study</Button></Empty></div>
      ) : GROUPS.map(([st, label]) => {
        const group = items.filter((e) => e.status === st);
        if (!group.length) return null;
        return (
          <section style="margin-bottom:22px" aria-label={label}>
            <h2 class="lab-group">{label}</h2>
            <div class="grid grid--2">
              {group.map((e) => {
                const done = pct(e.responses, e.target_n), completion = e.starts ? pct(e.responses, e.starts) : null;
                return (
                  <a class="card card__pad stack lab-card" href={`#/experiments/${e.id}`}>
                    <div class="row" style="justify-content:space-between; flex-wrap:nowrap; align-items:flex-start; gap:10px"><strong style="font-size:16px">{e.title}</strong><span class="row" style="gap:6px; flex-wrap:nowrap">{e.status === 'live' && e.phase === 'soft' && <span class="tag">Pilot</span>}{e.awaiting_owner_ethics ? <span class="tag tag--warn" data-awaiting-ethics title="The ethics decision for this study's current protocol is the owner's (Super Administrator)">{me?.superAdmin ? 'Awaiting your ethics approval' : 'Awaiting the owner’s ethics approval'}</span>
                      : e.lifecycle && LIFE[e.lifecycle] && <span class="tag" title="Lifecycle stage">{LIFE[e.lifecycle]}</span>}<ExpPill s={e.status} /></span></div>
                    <div class="row" style="gap:8px"><FormatBadge f={e.format} />{e.results_public && <span class="tag">Results published</span>}<span class="muted" style="font-size:12.5px">{e.versions > 1 ? `${e.versions} versions · ` : ''}{e.questions} question{e.questions === 1 ? '' : 's'} · ~{e.minutes} min · updated {ago(e.updated_at)}</span></div>
                    {e.status !== 'closed' && (e.planned_soft_on || e.planned_full_on || e.announce_upcoming || ['approved'].includes(e.status)) && <div class="muted" style="font-size:12.5px">
                      {e.status === 'approved' && <strong style="color:var(--ink)">Ready — not launched. </strong>}
                      {[e.planned_soft_on && `soft launch planned ${fmtDate(e.planned_soft_on)}`, e.planned_full_on && `full launch planned ${fmtDate(e.planned_full_on)}`, e.planned_close_on && `close planned ${fmtDate(e.planned_close_on)}`].filter(Boolean).join(' · ') || 'No planned dates yet'}
                      {e.announce_upcoming && !(e.status === 'live' && e.phase !== 'soft') && <> · <span class="tag">Announced as upcoming</span></>}
                    </div>}
                    {['live', 'paused', 'closed'].includes(e.status) && <div class="stack" style="gap:6px">
                      <div class="row" style="justify-content:space-between; font-size:13px"><span><strong>{e.responses}</strong> of {e.at_least ? 'at least ' : ''}{e.target_n.toLocaleString('en')} responses{e.pilot > 0 && <span class="muted"> · {e.pilot} pilot</span>}</span><span class="muted">{done}%</span></div>
                      <div class="meter" role="img" aria-label={`${done}% of target`}><i style={`width:${Math.min(100, done)}%`} /></div>
                      <div class="row muted" style="gap:14px; font-size:12.5px">
                        {completion != null && <span>{completion}% of starters finish</span>}
                        <span class={e.flagged && pct(e.flagged, e.responses) > 10 ? 'is-warn' : ''}>{e.flagged} flagged ({pct(e.flagged, e.responses)}%)</span>
                        {e.status === 'live' && <span>{e.last7} this week</span>}
                      </div>
                    </div>}
                  </a>
                );
              })}
            </div>
          </section>
        );
      })}
      <NewStudy open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}
