// Take part in a live experiment. Shown on the website's /experiments/ page and the app's Experiments screen.
import '../styles/experiment-runner.css';
// Renders nothing unless the site is connected to the API (PUBLIC_API_BASE) and at least one study is live,
// so the pages look exactly as before until a study is launched from the admin panel.
// Anonymous: no cookies, no identifiers; the API assigns the version and accepts one submission per start.
import { Component } from 'preact';
import T from '../content/experiment-runner.json';
import { API_BASE, apiEnabled, apiPost } from '../lib/api.js';

const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');

export default class ExperimentRunner extends Component {
  state = { list: [], study: null, step: 'list', i: 0, answers: {}, error: '', thanks: '', started: 0 };

  async componentDidMount() {
    if (!apiEnabled) return;
    try {
      const res = await fetch(`${API_BASE}/v1/experiments`, { credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (res.ok) this.setState({ list: (await res.json()).items || [] });
    } catch { /* offline: show nothing */ }
  }

  async start(slug) {
    const r = await apiPost(`/v1/experiments/${encodeURIComponent(slug)}/start`, {});
    if (!r.ok) return this.setState({ step: 'done', error: r.status === 404 ? T.closed : T.error });
    this.setState({ study: r.data, step: 'consent', i: 0, answers: {}, error: '', started: Date.now() });
    this.focusTop();
  }
  focusTop() { requestAnimationFrame(() => this.base?.querySelector('[data-focus]')?.focus()); }
  pages() { const s = this.state.study; return [...(s.intro ? [{ intro: true }] : []), ...s.questions]; }
  set(id, v) { this.setState({ answers: { ...this.state.answers, [id]: v }, error: '' }); }
  answered(q) { const v = this.state.answers[q.id]; return !(v === undefined || v === '' || (Array.isArray(v) && !v.length)); }

  next() {
    const p = this.pages()[this.state.i];
    if (!p.intro && p.required !== false && !this.answered(p)) return this.setState({ error: T.required });
    if (this.state.i < this.pages().length - 1) { this.setState({ i: this.state.i + 1, error: '' }); this.focusTop(); return; }
    this.submit();
  }

  async submit() {
    const s = this.state.study;
    this.setState({ step: 'sending' });
    const answers = Object.fromEntries(Object.entries(this.state.answers).filter(([, v]) => !(v === '' || (Array.isArray(v) && !v.length))));
    const r = await apiPost(`/v1/experiments/${encodeURIComponent(s.slug)}/responses`, {
      token: s.token, answers, meta: { channel: this.props.channel === 'app' ? 'app' : 'web', durationSec: Math.round((Date.now() - this.state.started) / 1000) },
    });
    if (r.ok) { this.setState({ step: 'done', thanks: r.data?.thanks || s.thanks || '', error: '' }); this.focusTop(); return; }
    this.setState({ step: 'questions', error: r.status === 410 ? T.closed : T.error });
  }

  renderQuestion(q) {
    const v = this.state.answers[q.id];
    const opt = (type, value, checked, onChange, label) => (
      <label class="xr-opt"><input type={type} name={q.id} value={value} checked={checked} onChange={onChange} /><span>{label}</span></label>
    );
    return (
      <fieldset class="xr-q">
        <legend data-focus tabIndex={-1} class="xr-prompt">{q.prompt}{q.required === false && <span class="xr-muted"> ({T.optional})</span>}</legend>
        {q.help && <p class="xr-muted">{q.help}</p>}
        {q.type === 'single' && q.options.map((o) => opt('radio', o.code, v === o.code, () => this.set(q.id, o.code), o.label))}
        {q.type === 'multi' && q.options.map((o) => opt('checkbox', o.code, (v || []).includes(o.code), (e) => this.set(q.id, e.currentTarget.checked ? [...(v || []), o.code] : (v || []).filter((x) => x !== o.code)), o.label))}
        {q.type === 'scale' && <div class="xr-scale">
          <span class="xr-muted">{q.scale.minLabel}</span>
          <div class={`xr-scale__row${q.scale.max - q.scale.min < 7 ? ' is-one-line' : ''}`} style={q.scale.max - q.scale.min < 7 ? `grid-template-columns:repeat(${q.scale.max - q.scale.min + 1}, 1fr)` : undefined}>{Array.from({ length: q.scale.max - q.scale.min + 1 }, (_, k) => q.scale.min + k).map((n) => (
            <label class={`xr-num${v === n ? ' is-on' : ''}`}><input type="radio" name={q.id} value={n} checked={v === n} onChange={() => this.set(q.id, n)} /><span>{n}</span></label>
          ))}</div>
          <span class="xr-muted">{q.scale.maxLabel}</span>
        </div>}
        {q.type === 'text' && <input class="xr-input" maxLength={300} value={v || ''} onInput={(e) => this.set(q.id, e.currentTarget.value)} aria-label={q.prompt} />}
        {q.type === 'longtext' && <textarea class="xr-input" rows={5} maxLength={3000} value={v || ''} onInput={(e) => this.set(q.id, e.currentTarget.value)} aria-label={q.prompt} />}
      </fieldset>
    );
  }

  render() {
    const { list, study, step, i, error } = this.state;
    if (!apiEnabled || (!list.length && step === 'list')) return null;
    if (step === 'list') return (
      <section class="xr" aria-label={T.liveEyebrow}>
        <p class="xr-eyebrow">{T.liveEyebrow}</p>
        <div class="xr-list">{list.map((x) => (
          <article class="xr-card">
            <h2 class="xr-title">{x.title}</h2>
            <p class="xr-muted">{x.summary}</p>
            <div class="xr-row"><span class="xr-muted">{fill(T.minutes, { n: x.minutes })}</span><button type="button" class="xr-btn" onClick={() => this.start(x.slug)}>{T.takePart} →</button></div>
          </article>
        ))}</div>
      </section>
    );
    if (step === 'done') return (
      <section class="xr" aria-live="polite"><div class="xr-card"><h2 class="xr-title" data-focus tabIndex={-1}>{error ? '' : T.thanks}</h2><p>{error || this.state.thanks}</p>
        <button type="button" class="xr-btn xr-btn--ghost" onClick={() => this.setState({ step: 'list', study: null, error: '' })}>{T.again}</button></div></section>
    );
    if (step === 'consent') return (
      <section class="xr"><div class="xr-card">
        <p class="xr-eyebrow">{fill(T.minutes, { n: study.minutes })}</p>
        <h2 class="xr-title" data-focus tabIndex={-1}>{study.title}</h2>
        <p>{study.summary}</p>
        <div class="xr-consent">{study.consent}</div>
        <div class="xr-row"><button type="button" class="xr-btn xr-btn--ghost" onClick={() => this.setState({ step: 'list', study: null })}>{T.back}</button>
          <button type="button" class="xr-btn" onClick={() => { this.setState({ step: 'questions', i: 0 }); this.focusTop(); }}>{T.agree}</button></div>
      </div></section>
    );
    const pages = this.pages(), p = pages[i], qn = study.questions.length, qi = study.questions.indexOf(p) + 1;
    return (
      <section class="xr"><div class="xr-card">
        <div class="xr-bar" role="progressbar" aria-valuemin={0} aria-valuemax={pages.length} aria-valuenow={i + 1}><span style={`width:${((i + 1) / pages.length) * 100}%`} /></div>
        {p.intro ? <div class="xr-intro" data-focus tabIndex={-1}>{study.intro}</div> : <>
          <p class="xr-muted xr-small">{fill(T.progress, { i: qi, n: qn })}</p>
          {this.renderQuestion(p)}
        </>}
        {error && <p class="xr-error" role="alert">{error}</p>}
        <div class="xr-row">
          <button type="button" class="xr-btn xr-btn--ghost" onClick={() => (i ? this.setState({ i: i - 1, error: '' }) : this.setState({ step: 'consent' }))}>{T.back}</button>
          <button type="button" class="xr-btn" disabled={step === 'sending'} onClick={() => this.next()}>{step === 'sending' ? T.sending : i === pages.length - 1 ? T.submit : `${T.next} →`}</button>
        </div>
      </div></section>
    );
  }
}
