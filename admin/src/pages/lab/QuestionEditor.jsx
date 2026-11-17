// The question editor of the Experiments Lab: every question type, "show only if" logic and attention checks.
import { Button, Field, Icon } from '../../ui.jsx';
import { InboxEditor } from './Inbox.jsx';

export const TYPES = {
  single: { label: 'One choice', hint: 'Pick one option' },
  multi: { label: 'Several choices', hint: 'Tick all that apply' },
  scale: { label: 'Rating scale', hint: 'A number between two labelled ends (up to 11 points)' },
  slider: { label: 'Slider 0–100', hint: 'A feeling thermometer: drag between two ends' },
  ranking: { label: 'Ranking', hint: 'Put items in order of importance' },
  matrix: { label: 'Statement grid', hint: 'Several statements, each rated on the same scale' },
  conjoint: { label: 'Choice game', hint: 'Repeated choices between two profiles with random features' },
  cards: { label: 'Card deck', hint: '“Fair or not?” — judge short cards with random features' },
  text: { label: 'Short answer', hint: 'A few words' },
  longtext: { label: 'Long answer', hint: 'A paragraph' },
  info: { label: 'Information screen', hint: 'Text only, no answer (instructions, a break)' },
  allocation: { label: 'Share points', hint: 'Divide a budget of points (e.g. 100) between options — shows trade-offs, not just likes' },
  maxdiff: { label: 'Most / least', hint: 'Best–worst scaling: in small sets, pick the most and least important — a precise ranking of many items' },
  sort: { label: 'Sort into piles', hint: 'Put each item into one pile, e.g. Acceptable / It depends / Not acceptable' },
  inbox: { label: 'Inbox task', hint: 'Case review: a set of e-mail cases, each shown with a randomly assigned profile; a decision, a certainty rating and a written reason per case; optionally a decision-support box that is deliberately wrong for some cases' },
  story: { label: 'Chat story', hint: 'A short scenario told as chat messages; no answer. Put it before the questions about it' },
};

const blankOpts = () => [{ code: '', label: '' }, { code: '', label: '' }];
const attr = () => ({ code: '', label: '', levels: blankOpts() });
/** What a new question of each type starts with. */
export function newQuestion(type) {
  const base = { id: '', type, prompt: '', help: '', required: type !== 'info', conditions: [], randomize: false };
  if (['single', 'multi', 'ranking'].includes(type)) return { ...base, options: blankOpts(), randomize: type === 'ranking' };
  if (type === 'scale') return { ...base, scale: { min: 1, max: 7, minLabel: '', maxLabel: '' } };
  if (type === 'slider') return { ...base, scale: { min: 0, max: 100, minLabel: 'Not at all', maxLabel: 'Completely' } };
  if (type === 'matrix') return { ...base, scale: { min: 1, max: 5, minLabel: 'Strongly disagree', maxLabel: 'Strongly agree' }, statements: blankOpts() };
  if (type === 'conjoint') return { ...base, prompt: 'Which of the two should be chosen?', tasks: 6, attributes: [attr(), attr()] };
  if (type === 'cards') return { ...base, prompt: 'Is this fair?', tasks: 10, timed: false, attributes: [attr(), attr()], options: [{ code: 'fair', label: 'Fair' }, { code: 'unfair', label: 'Unfair' }, { code: 'unsure', label: 'Not sure' }] };
  if (type === 'allocation') return { ...base, prompt: 'You have 100 points. Share them between these.', total: 100, options: [{ code: '', label: '' }, { code: '', label: '' }, { code: '', label: '' }] };
  if (type === 'maxdiff') return { ...base, prompt: 'Of these, which matters most and which least?', tasks: 5, setSize: 4, options: [0, 1, 2, 3, 4, 5].map(() => ({ code: '', label: '' })) };
  if (type === 'sort') return { ...base, prompt: 'Put each one in a pile.', options: blankOpts(), buckets: [{ code: 'yes', label: 'Acceptable' }, { code: 'depends', label: 'It depends' }, { code: 'no', label: 'Not acceptable' }] };
  if (type === 'inbox') return { ...base, prompt: 'Inbox', inbox: { cases: [{ code: 'case1', subject: '', body: 'My name is [NAME], and I am a [STATUS] …', truth: 'approve' }, { code: 'case2', subject: '', body: 'My name is [NAME] …', truth: 'deny' }],
    profiles: [{ code: 'p1', name: '', origin: 'a', gender: 'm', status: '' }, { code: 'p2', name: '', origin: 'b', gender: 'f', status: '' }],
    decision: { prompt: 'Would you approve or deny this request?', approve: 'Approve', deny: 'Deny' }, certainty: { prompt: 'How certain are you?', min: 1, max: 10, minLabel: 'Not certain at all', maxLabel: 'Completely certain' },
    reason: { prompt: 'In one or two sentences, why?', minLength: 15, tooShort: 'Please write at least 15 characters.' }, finalNote: 'Once you have submitted a case you cannot return to it.' } };
  if (type === 'story') return { ...base, required: false, messages: [{ from: 'person', text: '' }, { from: 'org', text: '' }] };
  return base;
}

const slug = (s, fallback) => (s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24) || fallback;
const unique = (base, taken) => { let x = base, i = 2; while (taken.has(x)) x = `${base.slice(0, 21)}_${i++}`; taken.add(x); return x; };
// A pictogram and "set apart" are looks of an answer option; they are kept, never invented.
const codes = (list, prefix) => { const taken = new Set(); return (list || []).filter((o) => o.label.trim()).map((o, j) => ({ code: unique(/^[a-z0-9][a-z0-9_-]*$/.test(o.code || '') && o.code ? o.code : slug(o.label, `${prefix}${j + 1}`), taken), label: o.label.trim(), ...(o.icon ? { icon: o.icon } : {}), ...(o.separate ? { separate: true } : {}) })); };
export const ICONS = { case: 'Case file', person: 'One person', organisation: 'Organisation', shared: 'Person and system', rules: 'Rules / checklist', priority: 'Priority', time: 'Time', signoff: 'Sign-off', document: 'Document', scale: 'Balance', chart: 'Chart', people: 'People' };

/** Gives every question, option, statement, attribute and level a stable, readable code for the data file. */
export function normaliseDesign(design) {
  const qids = new Set(['p_age', 'p_gender', 'p_region', 'p_education']);
  const questions = design.questions.map((q, i) => {
    const id = unique(/^[a-z0-9][a-z0-9_-]*$/.test(q.id || '') && !q.id.startsWith('p_') ? q.id : slug(q.prompt.split(/\s+/).slice(0, 3).join(' '), `q${i + 1}`).replace(/^p_/, 'q_'), qids);
    const out = { ...q, id, help: q.help || '', conditions: q.conditions || [] };
    for (const k of ['options', 'scale', 'statements', 'attributes', 'tasks', 'check', 'setSize', 'total', 'buckets', 'messages', 'style', 'timed', 'label', 'section', 'display', 'icon', 'caseCard', 'profileLabels', 'randomizeAttributes', 'inbox', 'gate']) if (out[k] === undefined || out[k] === null) delete out[k];
    if (['single', 'multi', 'ranking', 'cards', 'allocation', 'maxdiff', 'sort'].includes(q.type)) out.options = codes(q.options, 'o'); else delete out.options;
    if (q.type === 'sort') out.buckets = codes(q.buckets, 'pile'); else delete out.buckets;
    if (q.type === 'story') { out.messages = (q.messages || []).filter((m) => m.text.trim()).map((m) => ({ from: m.from, text: m.text.trim() })); out.required = false; } else delete out.messages;
    if (q.type === 'allocation') out.total = Number(q.total) || 100; else delete out.total;
    if (q.type === 'maxdiff') { out.tasks = Number(q.tasks) || 5; out.setSize = Number(q.setSize) || 4; } else delete out.setSize;
    if (q.type !== 'scale' || !q.style || q.style === 'numbers') delete out.style;
    if (q.type !== 'cards' || !q.timed) delete out.timed;
    if (q.type === 'matrix') out.statements = codes(q.statements, 's'); else delete out.statements;
    if (q.type === 'conjoint' || q.type === 'cards') {
      const taken = new Set();
      out.attributes = (q.attributes || []).filter((a) => a.label.trim()).map((a, j) => ({ code: unique(/^[a-z0-9][a-z0-9_-]*$/.test(a.code || '') && a.code ? a.code : slug(a.label, `a${j + 1}`), taken), label: a.label.trim(), levels: codes(a.levels, 'l') }));
      out.tasks = Number(q.tasks) || 6;
    } else { delete out.attributes; if (q.type !== 'maxdiff') delete out.tasks; }
    if (!['scale', 'slider', 'matrix'].includes(q.type)) delete out.scale;
    if (!['single', 'multi'].includes(q.type)) out.randomize = q.type === 'ranking';
    if (q.check && q.type !== 'single') delete out.check;
    if (q.showIf && !q.showIf.question) delete out.showIf;
    if (q.type !== 'inbox') delete out.inbox;
    if (q.type !== 'single' || !q.gate?.codes?.length) delete out.gate; else out.gate = { codes: q.gate.codes.filter((c) => out.options.some((o) => o.code === c)), reason: q.gate.reason || `${id}_gate`.slice(0, 24) };
    if (out.gate && !out.gate.codes.length) delete out.gate;
    for (const k of ['label', 'section']) { if (typeof out[k] === 'string') out[k] = out[k].trim(); if (!out[k]) delete out[k]; }
    if (!['single', 'multi'].includes(q.type) || !q.display || q.display === 'list' || (q.display === 'track' && q.type !== 'single')) delete out.display;
    if (!q.icon) delete out.icon;
    if (!q.caseCard) delete out.caseCard;
    if (q.type !== 'conjoint' || !q.randomizeAttributes) delete out.randomizeAttributes;
    if (q.type !== 'conjoint' || !q.profileLabels?.a?.trim() || !q.profileLabels?.b?.trim()) delete out.profileLabels; else out.profileLabels = { a: q.profileLabels.a.trim(), b: q.profileLabels.b.trim() };
    return out;
  });
  return { ...design, questions };
}

function ListEditor({ label, items, min = 2, max = 15, locked, onChange, placeholder, icons, separable }) {
  return (
    <div class="stack" style="gap:8px">
      <span style="font-size:13px; font-weight:600">{label}</span>
      {items.map((o, j) => (
        <div class="row" style="flex-wrap:nowrap">
          <input class="input" aria-label={`${label} ${j + 1}`} placeholder={placeholder} disabled={locked} value={o.label} onInput={(e) => onChange(items.map((x, k) => (k === j ? { ...x, label: e.currentTarget.value } : x)))} />
          {icons && <select class="select" style="width:150px; flex:none" aria-label={`Pictogram for ${label.toLowerCase()} ${j + 1}`} disabled={locked} value={o.icon || ''} onChange={(e) => onChange(items.map((x, k) => (k === j ? { ...x, icon: e.currentTarget.value || undefined } : x)))}><option value="">No pictogram</option>{Object.entries(ICONS).map(([k, l]) => <option value={k}>{l}</option>)}</select>}
          {separable && <label class="check" style="flex:none; font-size:12.5px" title="Shown below the track, apart from the ordered answers — for “Prefer not to answer”, “Don’t know”"><input type="checkbox" disabled={locked} checked={!!o.separate} onChange={(e) => onChange(items.map((x, k) => (k === j ? { ...x, separate: e.currentTarget.checked || undefined } : x)))} />apart</label>}
          {!locked && <button type="button" class="x" aria-label={`Remove ${label.toLowerCase()} ${j + 1}`} disabled={items.length <= min} onClick={() => onChange(items.filter((_, k) => k !== j))}><Icon name="x" size={16} /></button>}
        </div>
      ))}
      {!locked && items.length < max && <div><Button size="sm" variant="ghost" onClick={() => onChange([...items, { code: '', label: '' }])}><Icon name="plus" size={15} />Add</Button></div>}
    </div>
  );
}

function ScaleFields({ q, locked, set, slider }) {
  return (
    <div class="grid grid--4" style="gap:10px">
      {!slider && <Field label="From"><select class="select" disabled={locked} value={q.scale.min} onChange={(e) => set({ scale: { ...q.scale, min: Number(e.currentTarget.value) } })}><option value="0">0</option><option value="1">1</option></select></Field>}
      {!slider && <Field label="To"><select class="select" disabled={locked} value={q.scale.max} onChange={(e) => set({ scale: { ...q.scale, max: Number(e.currentTarget.value) } })}>{[3, 4, 5, 6, 7, 9, 10, 11].map((n) => <option value={n}>{n}</option>)}</select></Field>}
      <Field label="Label at the low end"><input class="input" disabled={locked} value={q.scale.minLabel} onInput={(e) => set({ scale: { ...q.scale, minLabel: e.currentTarget.value } })} placeholder="e.g. Very unfair" /></Field>
      <Field label="Label at the high end"><input class="input" disabled={locked} value={q.scale.maxLabel} onInput={(e) => set({ scale: { ...q.scale, maxLabel: e.currentTarget.value } })} placeholder="e.g. Very fair" /></Field>
    </div>
  );
}

function Attributes({ q, locked, set }) {
  const attrs = q.attributes || [];
  const setAttr = (i, patch) => set({ attributes: attrs.map((a, k) => (k === i ? { ...a, ...patch } : a)) });
  const combos = attrs.reduce((a, x) => a * Math.max(1, (x.levels || []).filter((l) => l.label.trim()).length), 1);
  return (
    <div class="stack" style="gap:12px">
      <div class="grid" style="grid-template-columns:minmax(0,1fr) minmax(0,2fr); gap:12px">
        <Field label={q.type === 'conjoint' ? 'Choices per person' : 'Cards per person'}><input class="input" type="number" min="1" max="20" disabled={locked} value={q.tasks} onInput={(e) => set({ tasks: Number(e.currentTarget.value) })} /></Field>
        <p class="muted" style="font-size:12.5px; margin:22px 0 0">Every {q.type === 'conjoint' ? 'profile' : 'card'} draws one level of each feature at random ({combos.toLocaleString('en')} combinations). Random draws separate the effect of each feature from the others.</p>
      </div>
      {q.type === 'conjoint' && <>
        <div class="grid grid--4" style="gap:10px">
          <Field label="Name of the first profile" hint="e.g. Tool A. Empty: Person A"><input class="input" disabled={locked} value={q.profileLabels?.a || ''} onInput={(e) => set({ profileLabels: { a: e.currentTarget.value, b: q.profileLabels?.b || '' } })} /></Field>
          <Field label="Name of the second profile"><input class="input" disabled={locked} value={q.profileLabels?.b || ''} onInput={(e) => set({ profileLabels: { a: q.profileLabels?.a || '', b: e.currentTarget.value } })} /></Field>
        </div>
        <label class="check"><input type="checkbox" disabled={locked} checked={!!q.randomizeAttributes} onChange={(e) => set({ randomizeAttributes: e.currentTarget.checked })} /><span><strong>Draw the order of the features once per person</strong> — each respondent sees the features in their own random order, the same in all their choices; the order is stored with every choice. Standard practice: it stops the first row from being favoured.</span></label>
        <p class="muted" style="font-size:12.5px; margin:0">If both profiles of a choice come out identical in every feature, the second is drawn again. Both profiles, the choice, the feature order and the time taken are stored for every choice.</p>
      </>}
      {attrs.map((a, i) => (
        <div class="attr-box">
          <div class="row" style="flex-wrap:nowrap"><Field label={`Feature ${i + 1}`}><input class="input" disabled={locked} value={a.label} placeholder="e.g. Who decided" onInput={(e) => setAttr(i, { label: e.currentTarget.value })} /></Field>
            {!locked && <button type="button" class="x" style="margin-top:22px" aria-label={`Remove feature ${i + 1}`} disabled={attrs.length <= (q.type === 'conjoint' ? 2 : 1)} onClick={() => set({ attributes: attrs.filter((_, k) => k !== i) })}><Icon name="trash" size={16} /></button>}</div>
          <ListEditor label="Levels" items={a.levels} max={8} locked={locked} placeholder="e.g. An AI system, on its own" onChange={(levels) => setAttr(i, { levels })} />
        </div>
      ))}
      {!locked && attrs.length < 8 && <div><Button size="sm" onClick={() => set({ attributes: [...attrs, attr()] })}><Icon name="plus" size={15} />Add a feature</Button></div>}
    </div>
  );
}

export function QuestionEditor({ q, i, total, versions, earlier, locked, keep, onChange, onMove, onDelete }) {
  const set = (patch) => onChange({ ...q, ...patch });
  const src = earlier.find((x) => x.id && x.id === q.showIf?.question);
  return (
    <div class="card card__pad stack" style="gap:12px">
      <div class="row" style="justify-content:space-between">
        <strong>{i + 1}. {TYPES[q.type]?.label}{q.label ? <span class="muted" style="font-weight:500"> · {q.label}</span> : null}</strong>
        {!locked && <div class="row" style="gap:4px">
          <button type="button" class="x" aria-label="Move up" disabled={i === 0} onClick={() => onMove(-1)}><Icon name="up" size={18} /></button>
          <button type="button" class="x" aria-label="Move down" disabled={i === total - 1} onClick={() => onMove(1)}><Icon name="down" size={18} /></button>
          <button type="button" class="x" aria-label="Delete question" title={keep ? 'Questions that already have answers can’t be removed from a live study — duplicate it instead' : undefined} disabled={keep} onClick={onDelete}><Icon name="trash" size={18} /></button>
        </div>}
      </div>
      <Field label={q.type === 'info' || q.type === 'story' ? 'Heading' : 'Question'}><textarea class="textarea" style="min-height:56px" disabled={locked} value={q.prompt} onInput={(e) => set({ prompt: e.currentTarget.value })} /></Field>
      <Field label={q.type === 'info' ? 'Text' : q.type === 'story' ? 'Line under the heading (optional)' : 'Help text (optional)'}><input class="input" disabled={locked} value={q.help || ''} onInput={(e) => set({ help: e.currentTarget.value })} /></Field>

      {['single', 'multi', 'ranking'].includes(q.type) && <ListEditor label={q.type === 'ranking' ? 'Items to rank' : 'Answer options'} items={q.options || []} locked={locked} onChange={(options) => set({ options })} icons={q.display === 'cards'} separable={q.display === 'track'} />}
      {['single', 'multi'].includes(q.type) && <div class="grid grid--4" style="gap:10px; align-items:end">
        <Field label="Look" hint="Changes how the options look, never what is stored."><select class="select" disabled={locked} value={q.display || 'list'} onChange={(e) => set({ display: e.currentTarget.value })}><option value="list">Plain list</option>{q.type === 'single' && <option value="track">Positions on a track (ordered answers)</option>}<option value="cards">Cards with pictograms</option></select></Field>
        <Field label="Pictogram beside the question"><select class="select" disabled={locked} value={q.icon || ''} onChange={(e) => set({ icon: e.currentTarget.value || undefined })}><option value="">None</option>{Object.entries(ICONS).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>
        <label class="check" style="grid-column:span 2"><input type="checkbox" disabled={locked} checked={!!q.caseCard} onChange={(e) => set({ caseCard: e.currentTarget.checked })} /><span>Show the sentences before the final question as a <strong>case card</strong> (the wording stays exactly as written)</span></label>
      </div>}
      {['single', 'multi'].includes(q.type) && <label class="check"><input type="checkbox" disabled={locked} checked={!!q.randomize} onChange={(e) => set({ randomize: e.currentTarget.checked })} />Shuffle the order for each respondent (reduces order bias)</label>}
      {q.type === 'ranking' && <p class="muted" style="font-size:12.5px; margin:0">Items start in a random order for each person, so the first position is not favoured.</p>}
      {q.type === 'scale' && <><ScaleFields q={q} locked={locked} set={set} />
        <Field label="Look" hint={q.scale.max - q.scale.min > 9 ? 'Faces and stars need a scale of up to 10 points.' : 'Faces and stars are friendlier on phones; the data are the same numbers.'}><select class="select" style="max-width:260px" disabled={locked || q.scale.max - q.scale.min > 9} value={q.style || 'numbers'} onChange={(e) => set({ style: e.currentTarget.value })}><option value="numbers">Numbers</option><option value="faces">Faces (best with 5 points)</option><option value="stars">Stars</option></select></Field></>}
      {q.type === 'allocation' && <><ListEditor label="Options" items={q.options || []} max={8} locked={locked} onChange={(options) => set({ options })} />
        <Field label="Points to share" hint="People must use exactly this many. 100 is easiest to read as percentages."><input class="input" style="max-width:160px" type="number" min="10" max="1000" disabled={locked} value={q.total} onInput={(e) => set({ total: Number(e.currentTarget.value) })} /></Field></>}
      {q.type === 'maxdiff' && <><ListEditor label="Items" items={q.options || []} min={4} max={15} locked={locked} onChange={(options) => set({ options })} />
        <div class="grid grid--4" style="gap:10px">
          <Field label="Sets per person"><input class="input" type="number" min="1" max="20" disabled={locked} value={q.tasks} onInput={(e) => set({ tasks: Number(e.currentTarget.value) })} /></Field>
          <Field label="Items per set"><select class="select" disabled={locked} value={q.setSize} onChange={(e) => set({ setSize: Number(e.currentTarget.value) })}>{[3, 4, 5, 6].map((n) => <option value={n}>{n}</option>)}</select></Field>
        </div>
        <p class="muted" style="font-size:12.5px; margin:0">{(() => { const n = (q.options || []).filter((o) => o.label.trim()).length, seen = n ? Math.round(((q.tasks * q.setSize) / n) * 10) / 10 : 0; return `Each item is shown about ${seen} times per person (aim for 2–3). Items shown least so far are drawn first, so every item is seen about equally often. Score = (times most − times least) ÷ times shown.`; })()}</p></>}
      {q.type === 'sort' && <div class="grid" style="grid-template-columns:minmax(0,2fr) minmax(0,1fr); gap:14px">
        <ListEditor label="Items to sort" items={q.options || []} max={15} locked={locked} onChange={(options) => set({ options })} />
        <ListEditor label="Piles" items={q.buckets || []} max={6} locked={locked} onChange={(buckets) => set({ buckets })} /></div>}
      {q.type === 'story' && <div class="stack" style="gap:8px"><span style="font-size:13px; font-weight:600">Messages, in order</span>
        {(q.messages || []).map((m, j) => <div class="row" style="flex-wrap:nowrap; align-items:flex-start">
          <select class="select" style="width:190px; flex:none" aria-label={`Message ${j + 1}: who`} disabled={locked} value={m.from} onChange={(e) => set({ messages: q.messages.map((x, k) => (k === j ? { ...x, from: e.currentTarget.value } : x)) })}><option value="person">The person</option><option value="org">The organisation</option><option value="note">Narrator note</option></select>
          <textarea class="textarea" style="min-height:44px" aria-label={`Message ${j + 1}: text`} disabled={locked} value={m.text} onInput={(e) => set({ messages: q.messages.map((x, k) => (k === j ? { ...x, text: e.currentTarget.value } : x)) })} />
          {!locked && <button type="button" class="x" aria-label={`Remove message ${j + 1}`} disabled={q.messages.length <= 1} onClick={() => set({ messages: q.messages.filter((_, k) => k !== j) })}><Icon name="x" size={16} /></button>}</div>)}
        {!locked && (q.messages || []).length < 20 && <div><Button size="sm" variant="ghost" onClick={() => set({ messages: [...(q.messages || []), { from: q.messages?.at(-1)?.from === 'person' ? 'org' : 'person', text: '' }] })}><Icon name="plus" size={15} />Add a message</Button></div>}
        <p class="muted" style="font-size:12.5px; margin:0">A fictional scenario. Do not use real names or real organisations.</p></div>}
      {q.type === 'slider' && <ScaleFields q={q} locked={locked} set={set} slider />}
      {q.type === 'matrix' && <><ListEditor label="Statements" items={q.statements || []} max={12} locked={locked} onChange={(statements) => set({ statements })} /><ScaleFields q={q} locked={locked} set={set} /></>}
      {(q.type === 'conjoint' || q.type === 'cards') && <Attributes q={q} locked={locked} set={set} />}
      {q.type === 'inbox' && q.inbox && <InboxEditor q={q} locked={locked} set={set} versions={versions} />}
      {q.type === 'cards' && <><ListEditor label="Answer buttons (same for every card)" items={q.options || []} max={4} locked={locked} onChange={(options) => set({ options })} />
        <label class="check"><input type="checkbox" disabled={locked} checked={!!q.timed} onChange={(e) => set({ timed: e.currentTarget.checked })} /><span><strong>Quick-reaction mode</strong> — asks people to answer as fast as they can and records how long each card took (median times per answer in Results). Fast answers show gut reactions; slow ones show hesitation.</span></label></>}
      {(q.type === 'text' || q.type === 'longtext') && <div class="notice notice--warn"><Icon name="alert" size={16} />Free text can contain personal details. Ask only what you need, and remind people not to name themselves or others. Free text is never published.</div>}

      <div class="grid grid--4" style="gap:10px">
        <Field label="Part of the study" hint="For the progress indicator, e.g. About you. Keep it neutral."><input class="input" maxLength={40} disabled={locked} value={q.section || ''} onInput={(e) => set({ section: e.currentTarget.value })} /></Field>
        <div style="grid-column:span 2"><Field label="Internal name" hint="For the codebook and this panel only. Never shown to respondents."><input class="input" maxLength={80} disabled={locked} value={q.label || ''} onInput={(e) => set({ label: e.currentTarget.value })} /></Field></div>
      </div>
      {q.type !== 'info' && q.type !== 'story' && <details class="q-more" open={!!(q.showIf || q.check || q.gate)}>
        <summary>Logic and quality</summary>
        <div class="stack" style="gap:10px; margin-top:10px">
          <div class="row" style="gap:10px; align-items:flex-end">
            <Field label="Show only if"><select class="select" disabled={locked || !earlier.length} value={q.showIf?.question || ''} onChange={(e) => set({ showIf: e.currentTarget.value ? { question: e.currentTarget.value, codes: [] } : undefined })}>
              <option value="">{earlier.length ? 'Always show' : 'Always show (no earlier choice question)'}</option>
              {earlier.filter((x) => x.id && ['single', 'multi'].includes(x.type)).map((x) => <option value={x.id}>{x.prompt.slice(0, 60) || x.id}</option>)}
            </select></Field>
          </div>
          {src && <div class="row" style="gap:10px"><span class="muted" style="font-size:13px">…the answer was:</span>{(src.options || []).filter((o) => o.code).map((o) => (
            <label class="check"><input type="checkbox" disabled={locked} checked={q.showIf.codes?.includes(o.code)} onChange={(e) => set({ showIf: { ...q.showIf, codes: e.currentTarget.checked ? [...(q.showIf.codes || []), o.code] : q.showIf.codes.filter((c) => c !== o.code) } })} />{o.label}</label>
          ))}{!(src.options || []).some((o) => o.code) && <span class="muted" style="font-size:12.5px">Save once to choose answers.</span>}</div>}
          {q.type === 'single' && <div class="row" style="gap:10px"><span class="muted" style="font-size:13px"><strong style="color:var(--ink)">Screening gate</strong> — the study ends politely if the answer is:</span>{(q.options || []).filter((o) => o.code).map((o) => (
            <label class="check"><input type="checkbox" disabled={locked} checked={!!q.gate?.codes?.includes(o.code)} onChange={(e) => { const codes = e.currentTarget.checked ? [...(q.gate?.codes || []), o.code] : (q.gate?.codes || []).filter((c) => c !== o.code); set({ gate: codes.length ? { codes, reason: q.gate?.reason || '' } : undefined }); }} />{o.label.slice(0, 40)}</label>))}</div>}
          {q.type === 'single' && <div class="row" style="gap:10px"><label class="check"><input type="checkbox" disabled={locked} checked={!!q.check} onChange={(e) => set({ check: e.currentTarget.checked ? { expect: (q.options || []).find((o) => o.code)?.code || '' } : undefined })} />This is an attention check; the right answer is</label>
            {q.check && <select class="select" style="width:auto" disabled={locked} value={q.check.expect} onChange={(e) => set({ check: { expect: e.currentTarget.value } })}>{(q.options || []).filter((o) => o.code).map((o) => <option value={o.code}>{o.label}</option>)}</select>}</div>}
        </div>
      </details>}

      <div class="row" style="gap:18px">
        {q.type !== 'info' && q.type !== 'story' && <label class="check"><input type="checkbox" disabled={locked} checked={q.required !== false} onChange={(e) => set({ required: e.currentTarget.checked })} />Answer required</label>}
        {versions.length > 1 && <div class="row" style="gap:10px"><span class="muted" style="font-size:13px">Shown in:</span>
          {versions.map((v) => {
            const all = !(q.conditions || []).length, on = all || q.conditions.includes(v.id);
            return <label class="check" style="align-items:center"><input type="checkbox" disabled={locked} checked={on} onChange={(e) => {
              let next = all ? versions.map((x) => x.id) : [...q.conditions];
              next = e.currentTarget.checked ? [...new Set([...next, v.id])] : next.filter((x) => x !== v.id);
              set({ conditions: next.length === versions.length ? [] : next });
            }} />{v.name}</label>;
          })}
        </div>}
      </div>
    </div>
  );
}
