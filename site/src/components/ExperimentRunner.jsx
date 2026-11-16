// Experiments Lab, respondent side: the list of open studies and published results, and taking part in any format
// (survey, A/B experiment, choice game, "Fair or not?" card game, quick poll). Website /experiments/, the app's
// Experiments screen, and /experiments/preview/ (private preview links: nothing is stored).
//
// Anonymous: no cookies, no identifiers. The API assigns the version and draws the choice tasks and cards; a
// recruitment link (?src=newsletter) travels inside the signed start token. Deep link: /experiments/?s=<slug>.
import { Component, Fragment } from 'preact';
import T from '../content/experiment-runner.json';
import { API_BASE, apiEnabled, apiPost } from '../lib/api.js';
import { publicOrigin } from '../lib/app-mode.js';
import '../styles/experiment-runner.css';

const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const query = () => (typeof location === 'undefined' ? new URLSearchParams() : new URLSearchParams(location.search));
const empty = (v) => v === undefined || v === '' || v === null || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length);

export default class ExperimentRunner extends Component {
  state = { list: [], results: [], study: null, step: 'list', i: 0, sub: 0, answers: {}, touched: {}, error: '', done: null, started: 0, copied: false, loading: true };

  async componentDidMount() {
    document.addEventListener('keydown', this.onKey);
    const q = query();
    this.src = (q.get('src') || '').replace(/[^a-z0-9-]/g, '').slice(0, 24) || (this.props.channel === 'app' ? 'app' : undefined);
    if (this.props.previewKey !== undefined) { const key = q.get('k') || ''; if (key) this.start(null, key, q.get('version')); else this.setState({ loading: false }); return; }
    if (!apiEnabled) return this.setState({ loading: false });
    const slug = (q.get('s') || '').replace(/[^a-z0-9-]/g, '').slice(0, 120);
    try {
      const res = await fetch(`${API_BASE}/v1/experiments`, { credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (res.ok) { const d = await res.json(); this.setState({ list: d.items || [], results: d.results || [] }); }
    } catch { /* offline: show nothing */ }
    // A link to one study opens it straight away. Soft-launched (pilot) studies are not listed, so the link is tried even
    // when the study is not in the list; the server answers 404 for anything that is not open.
    if (slug) return this.start(slug);
    this.setState({ loading: false });
  }

  async start(slug, previewKey, version) {
    const r = previewKey
      ? await apiPost(`/v1/experiments/preview/${encodeURIComponent(previewKey)}/start${version ? `?version=${encodeURIComponent(version)}` : ''}`, {})
      : await apiPost(`/v1/experiments/${encodeURIComponent(slug)}/start`, this.src ? { source: this.src } : {});
    if (!r.ok) return this.setState({ loading: false, step: 'done', done: null, error: r.status === 410 ? T.full : r.status === 404 ? T.closed : T.error });
    this.previewKey = previewKey;
    this.setState({ loading: false, study: r.data, step: 'consent', i: 0, sub: 0, answers: {}, touched: {}, error: '', done: null, started: Date.now() });
    this.focusTop();
  }
  focusTop() { requestAnimationFrame(() => setTimeout(() => document.querySelector('.xr [data-focus]')?.focus({ preventScroll: false }), 30)); }

  // Card game shortcuts: keys 1, 2, 3 … answer the current card wherever focus is (except in a text field).
  onKey = (e) => {
    if (this.state.step !== 'questions' || e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) return;
    const p = this.pages()[this.state.i];
    if (!p || p.type !== 'cards') return;
    const k = Number(e.key);
    if (k >= 1 && k <= p.options.length) { e.preventDefault(); this.pickCard(p, p.options[k - 1].code); }
  };
  componentWillUnmount() { document.removeEventListener('keydown', this.onKey); }

  pickCard(q, code) {
    const v = this.state.answers[q.id] || [], t = Math.min(this.state.sub, q.tasks.length - 1);
    if (q.timed && v[t] === undefined) { this.times ??= {}; (this.times[q.id] ??= [])[t] = performance.now() - (this.cardShown ?? performance.now()); }
    const next = v.slice(); next[t] = code;
    this.set(q.id, next);
    if (t < q.tasks.length - 1) setTimeout(() => { this.setState({ sub: t + 1 }); this.focusTop(); }, 160);
  }

  /** Screens in order: the version's introduction, then each question that its show-if allows. */
  pages() {
    const s = this.state.study, a = this.state.answers;
    // In order, like the server: an answer to a question that is now hidden (the person went back and changed an
    // earlier answer) no longer counts, so questions depending on it are hidden too.
    const shown = new Set();
    const visible = (q) => {
      if (!q.showIf) return true;
      if (!shown.has(q.showIf.question)) return false;
      const v = a[q.showIf.question];
      if (empty(v)) return false;
      if (q.showIf.codes) return [v].flat().some((x) => q.showIf.codes.includes(String(x)));
      return (q.showIf.min === undefined || v >= q.showIf.min) && (q.showIf.max === undefined || v <= q.showIf.max);
    };
    const out = [];
    for (const q of s.questions) if (visible(q)) { shown.add(q.id); out.push(q); }
    return [...(s.intro ? [{ intro: true }] : []), ...out];
  }
  set(id, v) { this.setState({ answers: { ...this.state.answers, [id]: v }, touched: { ...this.state.touched, [id]: true }, error: '' }); }

  complete(q) {
    const v = this.state.answers[q.id];
    if (q.type === 'info' || q.type === 'story') return true;
    if (q.type === 'allocation') return !q.required && empty(v) ? true : Object.values(v || {}).reduce((a, x) => a + (Number(x) || 0), 0) === q.total;
    if (q.type === 'maxdiff') return Array.isArray(v) && v.length === q.sets.length && v.every((x) => x && x.best && x.worst && x.best !== x.worst);
    if (q.type === 'sort') return !q.required || (v && q.options.every((o) => v[o.code]));
    if (q.type === 'ranking') return true;                                // the shown order is a valid answer
    if (q.type === 'matrix') return !q.required || (v && q.statements.every((s) => v[s.code] !== undefined));
    if (q.type === 'conjoint' || q.type === 'cards') return Array.isArray(v) && v.length === q.tasks.length && v.every((x) => x);
    if (q.type === 'slider') return !q.required || this.state.touched[q.id];
    return q.required === false || !empty(v);
  }

  next() {
    const pages = this.pages(), p = pages[this.state.i];
    if (!p.intro && !this.complete(p)) return this.setState({ error: p.type === 'slider' ? T.moveSlider : p.type === 'allocation' ? fill(T.allocation.left, { n: p.total - Object.values(this.state.answers[p.id] || {}).reduce((a, x) => a + (Number(x) || 0), 0) }) : T.required });
    if (this.state.i < pages.length - 1) { this.setState({ i: this.state.i + 1, sub: 0, error: '' }); this.focusTop(); return; }
    this.submit();
  }

  async submit() {
    const s = this.state.study;
    this.setState({ step: 'sending' });
    const visible = new Set(this.pages().filter((p) => !p.intro).map((q) => q.id));
    const answers = {};
    for (const q of s.questions) {
      if (!visible.has(q.id) || q.type === 'info' || q.type === 'story') continue;
      let v = this.state.answers[q.id];
      if (q.type === 'ranking' && v === undefined) v = q.options.map((o) => o.code);
      if (q.type === 'slider' && !this.state.touched[q.id]) continue;
      if (!empty(v)) answers[q.id] = v;
      if (q.type === 'cards' && q.timed && this.times?.[q.id]) answers[`${q.id}__ms`] = q.tasks.map((_, i) => Math.round(this.times[q.id][i] ?? 0));
    }
    const url = this.previewKey ? `/v1/experiments/preview/${encodeURIComponent(this.previewKey)}/responses` : `/v1/experiments/${encodeURIComponent(s.slug)}/responses`;
    const r = await apiPost(url, { token: s.token, answers, meta: { channel: this.props.channel === 'app' ? 'app' : 'web', durationSec: Math.round((Date.now() - this.state.started) / 1000) } });
    if (r.ok) { this.setState({ step: 'done', done: r.data, error: '' }); this.focusTop(); return; }
    this.setState({ step: 'questions', error: r.status === 410 ? T.closed : T.error });
  }

  async share() {
    const url = `${publicOrigin()}/experiments/?s=${this.state.study.slug}`;
    try { if (navigator.share) await navigator.share({ title: this.state.study.title, url }); else { await navigator.clipboard.writeText(url); this.setState({ copied: true }); } } catch { /* cancelled */ }
  }

  // ---------------------------------------------------------------- question types
  renderQuestion(q) {
    const v = this.state.answers[q.id];
    const opt = (type, value, checked, onChange, label) => (
      <label class="xr-opt"><input type={type} name={q.id} value={value} checked={checked} onChange={onChange} /><span>{label}</span></label>
    );
    const legend = <legend data-focus tabIndex={-1} class="xr-prompt">{q.prompt}{q.required === false && <span class="xr-muted"> ({T.optional})</span>}</legend>;
    if (q.type === 'info') return <div class="xr-intro" data-focus tabIndex={-1}><strong class="xr-prompt" style="display:block">{q.prompt}</strong>{q.help && <p>{q.help}</p>}</div>;
    if (q.type === 'conjoint') return this.renderConjoint(q);
    if (q.type === 'cards') return this.renderCards(q);
    if (q.type === 'story') return this.renderStory(q);
    if (q.type === 'maxdiff') return this.renderMaxdiff(q);
    return (
      <fieldset class="xr-q">
        {legend}
        {q.help && <p class="xr-muted">{q.help}</p>}
        {q.type === 'single' && q.options.map((o) => opt('radio', o.code, v === o.code, () => this.set(q.id, o.code), o.label))}
        {q.type === 'multi' && q.options.map((o) => opt('checkbox', o.code, (v || []).includes(o.code), (e) => this.set(q.id, e.currentTarget.checked ? [...(v || []), o.code] : (v || []).filter((x) => x !== o.code)), o.label))}
        {q.type === 'scale' && (q.style === 'faces' || q.style === 'stars' ? this.renderIcons(q, v) : this.renderScale(q, v, (n) => this.set(q.id, n), q.id))}
        {q.type === 'allocation' && this.renderAllocation(q, v || {})}
        {q.type === 'sort' && this.renderSort(q, v || {})}
        {q.type === 'slider' && (
          <div class="xr-slider">
            <output class="xr-slider__val" for={`sl-${q.id}`}>{this.state.touched[q.id] ? v : '–'}</output>
            <input id={`sl-${q.id}`} type="range" min={q.scale.min} max={q.scale.max} step={1} value={v ?? Math.round((q.scale.min + q.scale.max) / 2)}
              aria-label={q.prompt} aria-valuetext={this.state.touched[q.id] ? String(v) : T.notMoved}
              onInput={(e) => this.set(q.id, Number(e.currentTarget.value))} onChange={(e) => this.set(q.id, Number(e.currentTarget.value))} />
            <div class="xr-row xr-small"><span class="xr-muted">{q.scale.minLabel}</span><span class="xr-muted">{q.scale.maxLabel}</span></div>
          </div>
        )}
        {q.type === 'ranking' && this.renderRanking(q, v || q.options.map((o) => o.code))}
        {q.type === 'matrix' && (
          <div class="xr-matrix">
            {q.statements.map((st) => (
              <fieldset class="xr-matrix__row">
                <legend class="xr-matrix__label">{st.label}</legend>
                {this.renderScale(q, v?.[st.code], (n) => this.set(q.id, { ...(v || {}), [st.code]: n }), `${q.id}-${st.code}`)}
              </fieldset>
            ))}
          </div>
        )}
        {q.type === 'text' && <input class="xr-input" maxLength={300} value={v || ''} onInput={(e) => this.set(q.id, e.currentTarget.value)} aria-label={q.prompt} />}
        {q.type === 'longtext' && <textarea class="xr-input" rows={5} maxLength={3000} value={v || ''} onInput={(e) => this.set(q.id, e.currentTarget.value)} aria-label={q.prompt} />}
      </fieldset>
    );
  }

  renderStory(q) {
    return (
      <div class="xr-q">
        <h2 class="xr-prompt" data-focus tabIndex={-1}>{q.prompt}</h2>
        {q.help && <p class="xr-muted">{q.help}</p>}
        <ol class="xr-chat" aria-label={q.prompt}>
          {q.messages.map((m, i) => <li class={`xr-bubble xr-bubble--${m.from}`} style={`animation-delay:${i * 0.45}s`}><span class="visually-hidden">{T.story[m.from] ?? ''}: </span>{m.text}</li>)}
        </ol>
      </div>
    );
  }

  /** Faces or stars: the same numbers as a rating scale, shown as pictures. */
  renderIcons(q, v) {
    const n = q.scale.max - q.scale.min + 1, FACES = ['😠', '🙁', '😐', '🙂', '😀'];
    const face = (i) => FACES[Math.round((i / Math.max(1, n - 1)) * (FACES.length - 1))];
    return (
      <div class="xr-scale">
        <div class={`xr-icons xr-icons--${q.style}`} role="radiogroup" aria-label={q.prompt}>
          {Array.from({ length: n }, (_, i) => q.scale.min + i).map((x, i) => {
            const on = q.style === 'stars' ? v !== undefined && x <= v : v === x;
            const label = q.style === 'faces' && n === 5 ? T.faces[i] : `${x}`;
            return <label class={`xr-icon-opt${on ? ' is-on' : ''}${v === x ? ' is-picked' : ''}`}><input type="radio" class="visually-hidden" name={q.id} checked={v === x} onChange={() => this.set(q.id, x)} /><span aria-hidden="true">{q.style === 'stars' ? '★' : face(i)}</span><span class="visually-hidden">{label}</span></label>;
          })}
        </div>
        <div class="xr-row xr-small"><span class="xr-muted">{q.scale.minLabel}</span><span class="xr-muted">{q.scale.maxLabel}</span></div>
      </div>
    );
  }

  renderAllocation(q, v) {
    const used = Object.values(v).reduce((a, x) => a + (Number(x) || 0), 0), left = q.total - used;
    const step = q.total >= 100 ? 5 : 1;
    const put = (code, x) => this.set(q.id, { ...v, [code]: Math.max(0, Math.min(q.total, Math.round(Number(x) || 0))) });
    return (
      <div class="xr-alloc">
        <div class={`xr-alloc__left${left === 0 ? ' is-done' : left < 0 ? ' is-over' : ''}`} role="status">{left === 0 ? fill(T.allocation.done, { n: q.total }) : left > 0 ? fill(T.allocation.left, { n: left }) : fill(T.allocation.over, { n: -left })}</div>
        <div class="xr-alloc__bar" aria-hidden="true">{q.options.map((o, i) => <i class={`c${i % 6}`} style={`width:${((v[o.code] || 0) / q.total) * 100}%`} />)}</div>
        {q.options.map((o, i) => (
          <div class="xr-alloc__row">
            <span class={`xr-alloc__sw c${i % 6}`} aria-hidden="true" />
            <label class="xr-alloc__label" for={`al-${q.id}-${o.code}`}>{o.label}</label>
            <button type="button" class="xr-icon" aria-label={`− ${o.label}`} disabled={!(v[o.code] > 0)} onClick={() => put(o.code, (v[o.code] || 0) - step)}>−</button>
            <input id={`al-${q.id}-${o.code}`} class="xr-alloc__n" type="number" inputMode="numeric" min={0} max={q.total} value={v[o.code] ?? 0} onInput={(e) => put(o.code, e.currentTarget.value)} />
            <button type="button" class="xr-icon" aria-label={`+ ${o.label}`} disabled={left <= 0} onClick={() => put(o.code, (v[o.code] || 0) + Math.min(step, left))}>+</button>
          </div>
        ))}
        <p class="xr-muted xr-small">{T.allocation.hint} {used > 0 && <button type="button" class="xr-link" onClick={() => this.set(q.id, {})}>{T.allocation.reset}</button>}</p>
      </div>
    );
  }

  renderMaxdiff(q) {
    const v = this.state.answers[q.id] || [], t = Math.min(this.state.sub, q.sets.length - 1), set = q.sets[t], cur = v[t] || {};
    const pick = (role, code) => {
      const next = v.slice(); const c = { ...cur, [role]: code };
      if (c.best === c.worst) delete c[role === 'best' ? 'worst' : 'best'];
      next[t] = c; this.set(q.id, next);
      if (c.best && c.worst && t < q.sets.length - 1) setTimeout(() => { this.setState({ sub: t + 1 }); this.focusTop(); }, 220);
    };
    return (
      <div class="xr-q">
        <p class="xr-eyebrow" style="margin:0">{fill(T.maxdiff.setOf, { i: t + 1, n: q.sets.length })}</p>
        <h2 class="xr-prompt" data-focus tabIndex={-1}>{q.prompt}</h2>
        {q.help && <p class="xr-muted">{q.help}</p>}
        <table class="xr-md"><thead><tr><th scope="col">{T.maxdiff.most}</th><th scope="col"><span class="visually-hidden">Item</span></th><th scope="col">{T.maxdiff.least}</th></tr></thead>
          <tbody>{set.map((o) => (
            <tr class={cur.best === o.code ? 'is-best' : cur.worst === o.code ? 'is-worst' : ''}>
              <td><label class="xr-md__pick xr-md__pick--best"><input type="radio" name={`md-${q.id}-${t}-best`} checked={cur.best === o.code} onChange={() => pick('best', o.code)} /><span class="visually-hidden">{T.maxdiff.most}: {o.label}</span></label></td>
              <th scope="row">{o.label}</th>
              <td><label class="xr-md__pick xr-md__pick--worst"><input type="radio" name={`md-${q.id}-${t}-worst`} checked={cur.worst === o.code} onChange={() => pick('worst', o.code)} /><span class="visually-hidden">{T.maxdiff.least}: {o.label}</span></label></td>
            </tr>
          ))}</tbody></table>
        {t > 0 && <button type="button" class="xr-link" onClick={() => this.setState({ sub: t - 1 })}>← {fill(T.maxdiff.setOf, { i: t, n: q.sets.length })}</button>}
      </div>
    );
  }

  renderSort(q, v) {
    const placed = q.options.filter((o) => v[o.code]).length;
    return (
      <div class="xr-sort">
        <p class="xr-muted xr-small">{T.sort.hint} <strong>{fill(T.sort.placed, { n: placed, m: q.options.length })}</strong></p>
        {q.options.map((o) => (
          <fieldset class={`xr-sort__item${v[o.code] ? ' is-placed' : ''}`}>
            <legend class="xr-sort__label">{o.label}</legend>
            <div class="xr-sort__piles" style={`--n:${Math.min(q.buckets.length, 3)}`}>{q.buckets.map((b, i) => (
              <label class={`xr-pile xr-pile--${i}${v[o.code] === b.code ? ' is-on' : ''}`}><input type="radio" class="visually-hidden" name={`so-${q.id}-${o.code}`} checked={v[o.code] === b.code} onChange={() => this.set(q.id, { ...v, [o.code]: b.code })} /><span>{b.label}</span></label>
            ))}</div>
          </fieldset>
        ))}
      </div>
    );
  }

  renderScale(q, v, onPick, name) {
    const n = q.scale.max - q.scale.min + 1, short = n <= 7;
    return (
      <div class="xr-scale">
        <div class={`xr-scale__row${short ? ' is-one-line' : ''}`} style={short ? `grid-template-columns:repeat(${n}, 1fr)` : undefined}>
          {Array.from({ length: n }, (_, k) => q.scale.min + k).map((x) => (
            <label class={`xr-num${v === x ? ' is-on' : ''}`}><input type="radio" name={name} value={x} checked={v === x} onChange={() => onPick(x)} /><span>{x}</span></label>
          ))}
        </div>
        <div class="xr-row xr-small"><span class="xr-muted">{q.scale.minLabel}</span><span class="xr-muted">{q.scale.maxLabel}</span></div>
      </div>
    );
  }

  renderRanking(q, order) {
    const label = (c) => q.options.find((o) => o.code === c)?.label;
    const move = (i, d) => { const o = order.slice(); [o[i], o[i + d]] = [o[i + d], o[i]]; this.set(q.id, o); };
    return (
      <ol class="xr-rank" aria-label={T.rankHint}>
        {order.map((c, i) => (
          <li class="xr-rank__item">
            <span class="xr-rank__n" aria-hidden="true">{i + 1}</span><span class="xr-rank__label">{label(c)}</span>
            <span class="xr-rank__btns">
              <button type="button" class="xr-icon" disabled={i === 0} onClick={() => move(i, -1)} aria-label={fill(T.moveUp, { item: label(c) })}>↑</button>
              <button type="button" class="xr-icon" disabled={i === order.length - 1} onClick={() => move(i, 1)} aria-label={fill(T.moveDown, { item: label(c) })}>↓</button>
            </span>
          </li>
        ))}
      </ol>
    );
  }

  renderConjoint(q) {
    const v = this.state.answers[q.id] || [], t = Math.min(this.state.sub, q.tasks.length - 1), task = q.tasks[t];
    const pick = (side) => {
      const next = v.slice(); next[t] = side;
      this.set(q.id, next);
      if (t < q.tasks.length - 1) setTimeout(() => { this.setState({ sub: t + 1 }); this.focusTop(); }, 180);
    };
    const profile = (side) => (
      <div class={`xr-profile${v[t] === side ? ' is-on' : ''}`}>
        <div class="xr-profile__h">{side === 'a' ? T.profileA : T.profileB}</div>
        <dl>{task[side].map((x) => <div><dt>{x.attribute}</dt><dd>{x.level}</dd></div>)}</dl>
        <button type="button" class="xr-btn" aria-pressed={v[t] === side} onClick={() => pick(side)}>{fill(T.choose, { x: side === 'a' ? T.profileA : T.profileB })}</button>
      </div>
    );
    return (
      <div class="xr-q">
        <p class="xr-eyebrow" style="margin:0">{fill(T.choiceOf, { i: t + 1, n: q.tasks.length })}</p>
        <h2 class="xr-prompt" data-focus tabIndex={-1}>{q.prompt}</h2>
        {q.help && <p class="xr-muted">{q.help}</p>}
        <div class="xr-pair">{profile('a')}{profile('b')}</div>
        {t > 0 && <button type="button" class="xr-link" onClick={() => this.setState({ sub: t - 1 })}>{T.previousChoice}</button>}
      </div>
    );
  }

  renderCards(q) {
    const v = this.state.answers[q.id] || [], t = Math.min(this.state.sub, q.tasks.length - 1), card = q.tasks[t];
    if (this.cardKey !== `${q.id}.${t}`) { this.cardKey = `${q.id}.${t}`; this.cardShown = performance.now(); }
    const pick = (code) => this.pickCard(q, code);
    return (
      <div class="xr-q">
        <div class="xr-dots" aria-hidden="true">{q.tasks.map((_, k) => <i class={k < t || v[k] ? 'is-done' : k === t ? 'is-now' : ''} />)}</div>
        <p class="xr-eyebrow" style="margin:0">{fill(T.cardOf, { i: t + 1, n: q.tasks.length })}{q.timed && <span class="xr-timed"> · ⏱ {T.timed}</span>}</p>
        <div class="xr-deck">
          <article key={t} class="xr-card-game" data-focus tabIndex={-1} aria-label={fill(T.cardOf, { i: t + 1, n: q.tasks.length })}>
            {card.map((x) => <p><span>{x.attribute}</span>{x.level}</p>)}
          </article>
        </div>
        <h2 class="xr-prompt" style="text-align:center">{q.prompt}</h2>
        <div class="xr-judge" role="group" aria-label={q.prompt}>
          {q.options.map((o, k) => <button type="button" class={`xr-judge__b xr-judge__b--${k}`} aria-pressed={v[t] === o.code} onClick={() => pick(o.code)}><kbd aria-hidden="true">{k + 1}</kbd>{o.label}</button>)}
        </div>
        {t > 0 && <button type="button" class="xr-link" onClick={() => this.setState({ sub: t - 1 })}>{T.previousCard}</button>}
      </div>
    );
  }

  // ---------------------------------------------------------------- screens
  renderOthers(others) {
    if (!others?.length) return null;
    return (
      <div class="xr-others">
        <h3 class="xr-eyebrow" style="margin:0">{T.othersTitle}</h3>
        {others.map((o) => (
          <figure class="xr-others__q">
            <figcaption>{o.prompt}<span class="xr-muted"> · {fill(T.othersN, { n: o.n })}</span></figcaption>
            {o.type === 'single'
              ? <ul>{o.options.map((x) => <li><span>{x.label}</span><i style={`--w:${x.pct}%`} aria-hidden="true" /><b>{x.pct}%</b></li>)}</ul>
              : <p class="xr-muted">{fill(T.othersMean, { mean: o.mean, min: o.scale.min, max: o.scale.max })}</p>}
          </figure>
        ))}
      </div>
    );
  }

  render() {
    const { list, results, study, step, i, error, loading } = this.state;
    const preview = this.props.previewKey !== undefined;
    if (preview && !study && step !== 'done') return loading ? null : <section class="xr"><div class="xr-card"><p>{T.previewMissing}</p></div></section>;
    if (!preview && (!apiEnabled || loading || (!list.length && !results.length && step === 'list'))) return null;
    const banner = preview && <p class="xr-preview" role="note"><strong>{T.previewBanner}</strong>{study?.versions?.length > 1 && <> · {T.previewVersion} {study.versions.map((v) => <a href={`?k=${encodeURIComponent(query().get('k'))}&version=${v.id}`}>{v.name}</a>).reduce((a, b) => [a, ' · ', b])}</>}</p>;

    if (step === 'list') return (
      <div>
        {list.length > 0 && <section class="xr" aria-labelledby="xr-open">
          <p class="xr-eyebrow" id="xr-open">{T.liveEyebrow}</p>
          <div class="xr-list">{list.map((x) => (
            <article class="xr-card">
              <div class="xr-row"><span class={`xr-format xr-format--${x.format}`}>{T.formats[x.format] ?? T.formats.survey}</span><span class="xr-muted xr-small">{fill(T.minutes, { n: x.minutes })}</span></div>
              <h2 class="xr-title">{x.title}</h2>
              <p class="xr-muted">{x.summary}</p>
              <div class="xr-row">
                <span class="xr-muted xr-small">{x.responses >= 20 ? fill(T.taken, { n: x.responses.toLocaleString('en') }) : T.beFirst}</span>
                <button type="button" class="xr-btn" onClick={() => this.start(x.slug)}>{T.takePart} →</button>
              </div>
            </article>
          ))}</div>
        </section>}
        {results.length > 0 && <section class="xr" aria-labelledby="xr-res">
          <p class="xr-eyebrow" id="xr-res">{T.resultsEyebrow}</p>
          <div class="xr-list">{results.map((x) => (
            <a class="xr-card xr-card--link" href={`/experiments/results/?s=${x.slug}`}>
              <span class={`xr-format xr-format--${x.format}`}>{T.formats[x.format] ?? T.formats.survey}</span>
              <h2 class="xr-title">{x.title}</h2>
              <p class="xr-muted">{x.summary}</p>
              <span class="xr-small" style="font-weight:700">{fill(T.seeResults, { n: x.responses.toLocaleString('en') })} →</span>
            </a>
          ))}</div>
        </section>}
      </div>
    );

    if (step === 'done') {
      const d = this.state.done;
      return (
        <section class="xr" aria-live="polite"><div class="xr-card">
          {banner}
          <h2 class="xr-title" data-focus tabIndex={-1}>{error ? T.sorry : T.thanks}</h2>
          <p>{error || d?.thanks || study?.thanks}</p>
          {d?.preview && <p class="xr-muted xr-small">{T.previewDone}{d.flags?.length ? ` ${fill(T.previewFlags, { flags: d.flags.join(', ') })}` : ''}</p>}
          {this.renderOthers(d?.others)}
          {study && !preview && !error && <div class="xr-row">
            <button type="button" class="xr-btn xr-btn--ghost" onClick={() => this.share()}>{this.state.copied ? T.copied : T.share}</button>
            {study.preregistered && <a class="xr-link" href={`/experiments/protocol/?s=${study.slug}`}>{T.protocolLink}</a>}
          </div>}
          {!preview && <button type="button" class="xr-btn xr-btn--ghost" onClick={() => this.setState({ step: 'list', study: null, error: '', done: null })}>{T.again}</button>}
        </div></section>
      );
    }
    if (step === 'consent') return (
      <section class="xr"><div class="xr-card">
        {banner}
        <div class="xr-row"><span class={`xr-format xr-format--${study.format}`}>{T.formats[study.format] ?? T.formats.survey}</span><span class="xr-muted xr-small">{fill(T.minutes, { n: study.minutes })}</span></div>
        <h2 class="xr-title" data-focus tabIndex={-1}>{study.title}</h2>
        <p>{study.summary}</p>
        {study.preregistered && <p class="xr-prereg">✓ {T.preregistered} <a href={`/experiments/protocol/?s=${study.slug}`}>{T.protocolShort}</a></p>}
        <div class="xr-consent">{study.consent}</div>
        <div class="xr-row">{!preview && <button type="button" class="xr-btn xr-btn--ghost" onClick={() => this.setState({ step: 'list', study: null })}>{T.back}</button>}
          <button type="button" class="xr-btn" onClick={() => { this.setState({ step: 'questions', i: 0, sub: 0 }); this.focusTop(); }}>{T.agree}</button></div>
      </div></section>
    );
    const pages = this.pages(), p = pages[i];
    const qs = pages.filter((x) => !x.intro && x.type !== 'info' && x.type !== 'story'), qi = qs.indexOf(p) + 1;
    const game = p.type === 'conjoint' || p.type === 'cards' || p.type === 'maxdiff';
    const last = i === pages.length - 1;
    return (
      <section class="xr"><div class="xr-card">
        {banner}
        <div class="xr-bar" role="progressbar" aria-label={T.progressLabel} aria-valuemin={0} aria-valuemax={pages.length} aria-valuenow={i + 1}><span style={`width:${((i + 1) / pages.length) * 100}%`} /></div>
        {p.intro ? <div class="xr-intro" data-focus tabIndex={-1}>{study.intro}</div> : <>
          {qi > 0 && !game && <p class="xr-muted xr-small">{fill(T.progress, { i: qi, n: qs.length })}</p>}
          {this.renderQuestion(p)}
        </>}
        {error && <p class="xr-error" role="alert">{error}</p>}
        <div class="xr-row">
          <button type="button" class="xr-btn xr-btn--ghost" onClick={() => (i ? this.setState({ i: i - 1, sub: 0, error: '' }) : this.setState({ step: 'consent' }))}>{T.back}</button>
          {(!game || this.complete(p)) && <button type="button" class="xr-btn" disabled={step === 'sending'} onClick={() => this.next()}>{step === 'sending' ? T.sending : last ? T.submit : `${T.next} →`}</button>}
        </div>
      </div></section>
    );
  }
}
