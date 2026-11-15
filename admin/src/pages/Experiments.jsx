import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, Icon, ExpPill, ago, toast, errText } from '../ui.jsx';

// Starting points. Everything stays editable until the study is sent for review.
export const TEMPLATES = {
  blank: { label: 'Blank study', hint: 'One version, no questions yet.', fill: {} },
  vignette: {
    label: 'Scenario experiment (two versions)',
    hint: 'Respondents are randomly shown one of two short scenarios that differ in one detail, then rate it. The classic way to measure bias in judgements.',
    fill: {
      summary: 'A short survey about how people judge automated decisions. It takes about 4 minutes and is anonymous.',
      minutes: 4,
      consent_text: 'This study is run by the aipolicy institute. Taking part is voluntary and anonymous: we do not collect your name, e-mail or IP address. You can stop at any time. Answers are used only for research on fair AI and are published only as aggregate statistics. You must be 18 or older to take part.',
      thanks_text: 'Thank you. Your answers have been recorded.',
      design: {
        conditions: [
          { id: 'a', name: 'Version A', intro: 'Describe the scenario here. Keep everything identical between versions except the one detail you are testing.' },
          { id: 'b', name: 'Version B', intro: 'The same scenario, with the one detail changed.' },
        ],
        questions: [
          { id: 'fair', type: 'scale', prompt: 'How fair was this decision?', help: '', required: true, scale: { min: 1, max: 7, minLabel: 'Very unfair', maxLabel: 'Very fair' }, conditions: [], randomize: false },
          { id: 'trust', type: 'scale', prompt: 'How much would you trust this decision?', help: '', required: true, scale: { min: 1, max: 7, minLabel: 'Not at all', maxLabel: 'Completely' }, conditions: [], randomize: false },
          { id: 'appeal', type: 'single', prompt: 'If this happened to you, would you challenge the decision?', help: '', required: true, options: [{ code: 'yes', label: 'Yes' }, { code: 'maybe', label: 'Maybe' }, { code: 'no', label: 'No' }], conditions: [], randomize: false },
        ],
      },
    },
  },
  perception: {
    label: 'Perception survey',
    hint: 'One version. Asks about people’s own experiences with automated decisions.',
    fill: {
      summary: 'A short survey about your experiences with automated decisions. It takes about 3 minutes and is anonymous.',
      minutes: 3,
      consent_text: 'This study is run by the aipolicy institute. Taking part is voluntary and anonymous. You can stop at any time. You must be 18 or older to take part.',
      thanks_text: 'Thank you. Your answers have been recorded.',
      design: {
        conditions: [{ id: 'a', name: 'Everyone', intro: '' }],
        questions: [
          { id: 'seen', type: 'single', prompt: 'In the last 12 months, do you think an automated system made a decision about you?', help: '', required: true, options: [{ code: 'yes', label: 'Yes' }, { code: 'unsure', label: 'Not sure' }, { code: 'no', label: 'No' }], conditions: [], randomize: false },
          { id: 'areas', type: 'multi', prompt: 'In which areas?', help: 'Choose all that apply.', required: false, options: [{ code: 'jobs', label: 'Job applications' }, { code: 'credit', label: 'Credit or insurance' }, { code: 'health', label: 'Healthcare' }, { code: 'public', label: 'Public services' }, { code: 'online', label: 'Online platforms' }], conditions: [], randomize: true },
          { id: 'concern', type: 'scale', prompt: 'How concerned are you about unfair automated decisions?', help: '', required: true, scale: { min: 1, max: 5, minLabel: 'Not concerned', maxLabel: 'Very concerned' }, conditions: [], randomize: false },
        ],
      },
    },
  },
};

const GROUPS = [['live', 'Live now'], ['review', 'Waiting for review'], ['approved', 'Approved, not launched'], ['paused', 'Paused'], ['draft', 'Drafts'], ['closed', 'Closed']];

export default function Experiments() {
  const { data, loading } = useLoad('/experiments');
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [tpl, setTpl] = useState('vignette');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const create = async () => {
    setErr('');
    if (title.trim().length < 3) return setErr('Give the study a title (you can change it later).');
    setBusy(true);
    const r = await api('POST', '/experiments', { title: title.trim() });
    if (!r.ok) { setBusy(false); return setErr(errText(r)); }
    const fill = TEMPLATES[tpl].fill;
    if (Object.keys(fill).length) await api('PUT', `/experiments/${r.data.id}`, fill);
    setBusy(false);
    toast('Draft created');
    location.hash = `#/experiments/${r.data.id}`;
  };

  return (
    <div>
      <PageHeader title="Experiments" sub="Studies that members of the public take part in from the website and the app — surveys and short scenario experiments. Each one is pre-registered and checked by a second person before it goes live."
        actions={<Button variant="primary" onClick={() => { setCreating(true); setErr(''); setTitle(''); }}><Icon name="plus" size={16} />New experiment</Button>} />

      <ol class="card card__pad row" style="list-style:none; margin:0 0 20px; gap:10px 26px; font-size:13px" aria-label="How a study goes live">
        {['Write it (draft)', 'Send for review', 'A second person approves — the protocol is locked', 'Launch', 'Read results and export'].map((t, i) => <li class="row" style="gap:8px"><span class="avatar" style="width:24px; height:24px; font-size:12px; background:var(--ink)">{i + 1}</span>{t}</li>)}
      </ol>

      {loading && !data ? <div class="card"><Loading /></div> : !data?.items.length ? (
        <div class="card"><Empty icon="flask" title="No experiments yet" text="Create your first study. A template gets you most of the way."><Button variant="primary" onClick={() => setCreating(true)}>New experiment</Button></Empty></div>
      ) : GROUPS.map(([st, label]) => {
        const items = data.items.filter((e) => e.status === st);
        if (!items.length) return null;
        return (
          <section style="margin-bottom:22px" aria-label={label}>
            <h2 style="font-size:13px; letter-spacing:.1em; text-transform:uppercase; color:var(--muted); margin:0 0 10px">{label}</h2>
            <div class="grid grid--2">
              {items.map((e) => {
                const pct = Math.min(100, Math.round((e.responses / Math.max(1, e.target_n)) * 100));
                return (
                  <a class="card card__pad stack" style="text-decoration:none; color:var(--ink); gap:10px" href={`#/experiments/${e.id}`}>
                    <div class="row" style="justify-content:space-between; flex-wrap:nowrap; align-items:flex-start"><strong style="font-size:16px">{e.title}</strong><ExpPill s={e.status} /></div>
                    <div class="muted" style="font-size:13px">{e.versions} version{e.versions === 1 ? '' : 's'} · {e.questions} question{e.questions === 1 ? '' : 's'} · about {e.minutes} min · updated {ago(e.updated_at)}</div>
                    {['live', 'paused', 'closed'].includes(e.status) && <div>
                      <div class="row" style="justify-content:space-between; font-size:13px; margin-bottom:4px"><span><strong>{e.responses}</strong> responses</span><span class="muted">target {e.target_n}</span></div>
                      <div style="height:8px; background:var(--paper-2); border-radius:6px; overflow:hidden" role="img" aria-label={`${pct}% of target`}><div style={`height:100%; width:${pct}%; background:var(--red-dark)`} /></div>
                    </div>}
                  </a>
                );
              })}
            </div>
          </section>
        );
      })}

      <Dialog open={creating} onClose={() => setCreating(false)} title="New experiment" wide
        footer={<><Button variant="ghost" onClick={() => setCreating(false)}>Cancel</Button><Button variant="primary" loading={busy} onClick={create}>Create draft</Button></>}>
        <Field label="Working title" hint="Shown to respondents. You can change it until the study is sent for review."><input class="input" value={title} onInput={(e) => setTitle(e.currentTarget.value)} placeholder="e.g. Who decided? Human vs automated loan decisions" /></Field>
        <fieldset style="border:0; padding:0; margin:0" class="stack">
          <legend style="font-size:13px; font-weight:600; margin-bottom:8px">Start from</legend>
          {Object.entries(TEMPLATES).map(([k, t]) => <label class="radio-card"><input type="radio" name="tpl" checked={tpl === k} onChange={() => setTpl(k)} /><div><strong>{t.label}</strong><span>{t.hint}</span></div></label>)}
        </fieldset>
        {err && <div class="notice notice--red"><Icon name="alert" size={18} />{err}</div>}
      </Dialog>
    </div>
  );
}
