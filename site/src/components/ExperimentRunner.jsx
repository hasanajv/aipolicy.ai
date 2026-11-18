// Experiments Lab, respondent side: the list of open studies and published results, and taking part in any format
// (survey, A/B experiment, choice game, "Fair or not?" card game, quick poll). Website /experiments/, the app's
// Experiments screen, and /experiments/preview/ (private preview links: nothing is stored).
//
// Anonymous: no cookies, no identifiers. The API assigns the version and draws the choice tasks and cards; a
// recruitment link (?src=newsletter) travels inside the signed start token. Deep link: /experiments/?s=<slug>.
import { Component } from 'preact';
import EN from '../content/experiment-runner.json';
import I18N from '../content/experiment-runner-i18n.json';
import { API_BASE, apiEnabled, apiPost } from '../lib/api.js';
import { publicOrigin } from '../lib/app-mode.js';
import Pictogram from './ExperimentIcons.jsx';
import '../styles/experiment-runner.css';

// The runner's own words (Next, Back, "Choice 3 of 6" …) in the language the respondent chose; English where a string is missing.
// One runner per page, so the current set is module state, switched by useLanguage().
let T = EN, LOCALE = 'en-GB';
const LOCALES = { en: 'en-GB', de: 'de-CH', fr: 'fr-CH', it: 'it-CH', sv: 'sv-SE', et: 'et-EE' };
const merge = (a, b) => (b && typeof b === 'object' && !Array.isArray(b) ? Object.fromEntries(Object.keys(a).map((k) => [k, k in b ? merge(a[k], b[k]) : a[k]])) : b ?? a);
// Languages without built-in strings: the study brings its own interface translation (`ui`, kept in the admin), merged
// over English per key. Right-to-left languages are laid out with dir="rtl".
let EXTRA = {};
const RTL = ['ar', 'he', 'fa', 'ur'];
const dirOf = (lang) => (RTL.includes(lang) ? 'rtl' : undefined);
const useLanguage = (lang, base) => { if (base) EXTRA = base.ui || {}; const own = I18N[lang] ?? EXTRA[lang]; T = own ? merge(EN, own) : EN; LOCALE = LOCALES[lang] ?? (EXTRA[lang] ? lang : 'en-GB'); };
/** The study as shown in one language: the same screens, codes and token; only the words differ. */
const inLanguage = (base, lang) => (base && lang && lang !== base.language && base.i18n?.[lang] ? { ...base, ...base.i18n[lang] } : base);
/**
 * The page's own header (eyebrow, title, intro: elements marked data-xr-head="eyebrow|title|body") follows the study's
 * language while a study is open (QA F11). The words come from experiment-runner-i18n.json (keys pageEyebrow,
 * pageTitle, pageBody); where a language has none, the English header stays as written. Nothing is invented here.
 */
const HEAD_KEYS = { eyebrow: 'pageEyebrow', title: 'pageTitle', body: 'pageBody' };
function headerIn(lang) {
  if (typeof document === 'undefined') return;
  for (const el of document.querySelectorAll('[data-xr-head]')) {
    if (el.dataset.xrEn === undefined) el.dataset.xrEn = el.textContent;
    const t = lang && lang !== 'en' ? (I18N[lang] ?? EXTRA[lang])?.[HEAD_KEYS[el.dataset.xrHead]] : null;
    const text = typeof t === 'string' && t ? t : el.dataset.xrEn;
    if (el.textContent !== text) el.textContent = text;
    if (t) el.setAttribute('lang', lang); else el.removeAttribute('lang');
    if (t && dirOf(lang)) el.setAttribute('dir', 'rtl'); else el.removeAttribute('dir');
  }
}
const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const query = () => (typeof location === 'undefined' ? new URLSearchParams() : new URLSearchParams(location.search));
const fmtDay = (d) => { try { return new Date(`${d}T12:00:00`).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' }); } catch { return d; } };
const STORE = 'aipolicy_study_progress';       // this tab only (sessionStorage): lets someone reload without losing their place
const RESUME_MS = 150 * 60_000;                // a little under the server's limit for one sitting

/** Plain text as written, with light typography only: a short first line becomes the heading, short lines ending in
 *  ":" or "?" become sub-headings. No word is added, removed or moved. */
function Rich({ text, heading = true, class: cls }) {
  const blocks = String(text || '').split(/\n{2,}/).map((b) => b.split('\n'));
  return (
    <div class={cls}>
      {blocks.map((lines, bi) => (
        <p>{lines.map((line, li) => {
          const head = heading && bi === 0 && li === 0 && lines.length + blocks.length > 2 && line.length < 70 && !/[.:]$/.test(line);
          const sub = !head && lines.length > 1 && li === 0 && line.length < 70 && /[:?]$/.test(line);
          return <>{li > 0 && <br />}{head ? <strong class="xr-rich__h">{line}</strong> : sub ? <strong>{line}</strong> : line}</>;
        })}</p>
      ))}
    </div>
  );
}
/** "Scenario. Scenario. Question?" → the sentences before the final question, and the question. Same words, same order. */
const splitCase = (prompt) => { const m = /^([\s\S]*[.!])\s+([^.!?]+\?)\s*$/.exec(prompt); return m ? { scenario: m[1], ask: m[2] } : null; };

const LANG_NAMES = { en: 'English', de: 'Deutsch', fr: 'Français', it: 'Italiano', sv: 'Svenska', et: 'Eesti' };
/** Any other language's name in that language, from the browser (no list to maintain here); the code if it cannot say. */
const nativeName = (c) => { try { return new Intl.DisplayNames([c], { type: 'language' }).of(c) || c; } catch { return c; } };
const empty = (v) => v === undefined || v === '' || v === null || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length);

export default class ExperimentRunner extends Component {
  state = { list: [], results: [], upcoming: [], paused: [], resumed: false, base: null, lang: null, langSwitches: 0, consentChecked: false, inboxOpen: {}, draft: {}, study: null, step: 'list', i: 0, sub: 0, answers: {}, touched: {}, error: '', done: null, started: 0, copied: false, loading: true };

  async componentDidMount() {
    document.addEventListener('keydown', this.onKey);
    const q = query();
    this.src = (q.get('src') || '').replace(/[^a-z0-9-]/g, '').slice(0, 24) || (this.props.channel === 'app' ? 'app' : undefined);
    // A link may carry ?lang=de: it preselects that language on the first screen (still changeable there) and is used for messages shown before the study loads.
    this.wantLang = (q.get('lang') || '').replace(/[^a-z]/g, '').slice(0, 2);
    if (I18N[this.wantLang]) { useLanguage(this.wantLang); this.forceUpdate(); }
    if (this.props.previewKey !== undefined) { const key = q.get('k') || ''; if (key) this.start(null, key, q.get('version')); else this.setState({ loading: false }); return; }
    if (!apiEnabled) return this.setState({ loading: false });
    const slug = (q.get('s') || '').replace(/[^a-z0-9-]/g, '').slice(0, 120);
    try {
      const res = await fetch(`${API_BASE}/v1/experiments`, { credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (res.ok) { const d = await res.json(); this.setState({ list: d.items || [], results: d.results || [], upcoming: d.upcoming || [], paused: d.paused || [] }); }
    } catch { /* offline: show nothing */ }
    // A link to one study opens it straight away. Soft-launched (pilot) studies are not listed, so the link is tried even
    // when the study is not in the list; the server answers 404 for anything that is not open.
    if (slug) return this.restore(slug) || this.start(slug);
    this.setState({ loading: false });
  }

  // ---------------------------------------------------------------- reload-safe progress (this tab only) and drop-off counts
  /** After a reload: pick up where the person was, with the same start token, instead of starting a second time. */
  restore(slug) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORE) || 'null');
      if (!saved || saved.base?.slug !== slug || Date.now() - saved.started > RESUME_MS || !['language', 'consent', 'questions'].includes(saved.step)) return false;
      this.times = saved.times; this.taskMs = saved.taskMs; this.reached = new Set(saved.reached || []); this.caseShown = saved.caseShown || {};
      // Still on the first screen: a ?lang= in the link preselects again (it is changeable there anyway).
      const lang = saved.step === 'language' && (saved.base.languages || []).some((l) => l.code === this.wantLang) ? this.wantLang : saved.lang;
      useLanguage(lang, saved.base);
      this.setState({ loading: false, base: saved.base, lang, langSwitches: saved.langSwitches || 0, consentChecked: !!saved.consentChecked, inboxOpen: saved.inboxOpen || {}, draft: saved.draft || {}, study: inLanguage(saved.base, lang), step: saved.step, i: saved.i, sub: saved.sub, answers: saved.answers, touched: saved.touched, started: saved.started, error: '', done: null, resumed: saved.step === 'questions' });
      return true;
    } catch { return false; }
  }
  persist() {
    if (this.previewKey !== undefined && this.previewKey !== null) return;
    try {
      const { study, base, lang, langSwitches, step, i, sub, answers, touched, started, consentChecked, inboxOpen, draft } = this.state;
      if (study && (step === 'language' || step === 'consent' || step === 'questions' || step === 'sending')) sessionStorage.setItem(STORE, JSON.stringify({ base, lang, langSwitches, consentChecked, inboxOpen, draft, caseShown: this.caseShown, step: step === 'sending' ? 'questions' : step, i, sub, answers, touched, started, times: this.times, taskMs: this.taskMs, reached: [...(this.reached || [])] }));
      else if (step === 'done' || step === 'declined' || step === 'ineligible') sessionStorage.removeItem(STORE);
    } catch { /* storage unavailable: the study still works, a reload starts again */ }
  }
  /** Tells the server, once, that this screen was reached: an anonymous count for the drop-off table. Never in a preview. */
  reach(screen) {
    const s = this.state.study;
    if (!s || this.previewKey || !screen) return;
    this.reached ??= new Set();
    if (this.reached.has(screen)) return;
    this.reached.add(screen);
    apiPost(`/v1/experiments/${encodeURIComponent(s.slug)}/progress`, { token: s.token, screen });
  }
  componentDidUpdate() {
    const { study, step, i, sub } = this.state;
    headerIn(study && step !== 'list' ? this.state.lang : null);
    if (study && step === 'questions') {
      const p = this.pages()[i];
      if (p && !p.intro) {
        if (p.type === 'inbox') { const pos = this.inboxPos(p); if (this.state.inboxOpen[p.id] && pos <= p.inbox.items.length) this.reach(`${p.id}#${pos}`); }   // a case counts as shown when it is opened: the server's clock starts there
        else this.reach(p.type === 'conjoint' ? `${p.id}#${Math.min(sub, p.tasks.length - 1) + 1}` : p.id);
      }
    }
    this.persist();
  }
  setSlug(slug) {
    try { const u = new URL(location.href); if (slug) u.searchParams.set('s', slug); else u.searchParams.delete('s'); history.replaceState(null, '', u); } catch { /* not in a browser */ }
  }
  /** Shows the same study in another language. Possible on the first screen and until the first answer is given; every change after the first confirmation is counted. */
  pickLanguage(lang) {
    useLanguage(lang);
    this.setState({ lang, study: inLanguage(this.state.base, lang), langSwitches: this.state.langSwitches + (this.langConfirmed && lang !== this.state.lang ? 1 : 0) });
  }
  /** Which language to preselect on the first screen: ?lang=, else the browser's language — only if the study is offered in it. */
  preselect(base) {
    const offered = (base.languages || []).map((l) => l.code);
    const wanted = [this.wantLang, ...((typeof navigator !== 'undefined' && navigator.languages) || []).map((l) => String(l).slice(0, 2).toLowerCase())];
    return wanted.find((l) => offered.includes(l)) ?? null;
  }
  toList() { useLanguage(I18N[this.wantLang] ? this.wantLang : null); this.setSlug(null); try { sessionStorage.removeItem(STORE); } catch { /* nothing stored */ } this.setState({ step: 'list', study: null, error: '', done: null, resumed: false }); }
  async decline() {
    const s = this.state.study;
    if (!this.previewKey) apiPost(`/v1/experiments/${encodeURIComponent(s.slug)}/decline`, { token: s.token });
    this.setState({ step: 'declined', answers: {}, touched: {} });
    this.focusTop();
  }

  async start(slug, previewKey, version) {
    const r = previewKey
      ? await apiPost(`/v1/experiments/preview/${encodeURIComponent(previewKey)}/start${version ? `?version=${encodeURIComponent(version)}` : ''}`, {})
      : await apiPost(`/v1/experiments/${encodeURIComponent(slug)}/start`, this.src ? { source: this.src } : {});
    if (!r.ok) return this.setState({ loading: false, step: 'done', done: null, error: r.data?.error === 'paused' ? T.paused : r.data?.error === 'not_open_yet' ? (r.data.opens_on ? fill(T.notOpenYetDate, { date: fmtDay(r.data.opens_on) }) : T.notOpenYet) : r.status === 410 ? T.full : r.status === 404 ? T.closed : T.error });
    this.previewKey = previewKey;
    this.times = undefined; this.taskMs = undefined; this.reached = new Set(); this.langConfirmed = false; this.caseShown = {};
    if (!previewKey) this.setSlug(slug);
    const many = (r.data.languages || []).length > 1, pre = many ? this.preselect(r.data) : r.data.language;
    useLanguage(pre, r.data);
    this.setState({ loading: false, base: r.data, lang: pre, langSwitches: 0, study: inLanguage(r.data, pre), step: many ? 'language' : 'consent', i: 0, sub: 0, answers: {}, touched: {}, consentChecked: false, inboxOpen: {}, draft: {}, error: '', done: null, resumed: false, started: Date.now() });
    this.focusTop();
  }
  /** Moves focus to the new screen's heading and brings the top of the study into view (a short screen after a long
   *  one would otherwise leave the person looking at the page footer). */
  focusTop() {
    requestAnimationFrame(() => setTimeout(() => {
      document.querySelector('.xr [data-focus]')?.focus({ preventScroll: true });
      const box = document.querySelector('.xr');
      if (!box) return;
      const top = box.getBoundingClientRect().top;
      if (top < 70 || top > window.innerHeight * 0.45) window.scrollTo({ top: Math.max(0, top + window.scrollY - 92), behavior: 'auto' });
    }, 30));
  }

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
    if (q.type === 'inbox') return Array.isArray(v) && v.length === q.inbox.items.length;
    if (q.type === 'conjoint' || q.type === 'cards') return Array.isArray(v) && v.length === q.tasks.length && v.every((x) => x);
    if (q.type === 'slider') return !q.required || this.state.touched[q.id];
    return q.required === false || !empty(v);
  }

  // ---------------------------------------------------------------- inbox task
  /** The case being worked on (1-based): the first one without a submitted assessment. */
  inboxPos(q) { return (this.state.answers[q.id] || []).length + 1; }
  /** Submits the assessment of one case. It is final: the case cannot be opened again. */
  submitCase(q) {
    const x = q.inbox, pos = this.inboxPos(q), d = this.state.draft[q.id] || {};
    const missing = !d.decision || d.certainty === undefined || (x.support?.helpful && !d.helpful);
    if (missing) return this.setState({ error: T.required });
    if ((d.reason || '').trim().length < x.reason.minLength) return this.setState({ error: x.reason.tooShort || T.required, reasonError: true });
    const shown = this.caseShown?.[`${q.id}#${pos}`] ?? Date.now();
    const item = { decision: d.decision, certainty: d.certainty, reason: d.reason.trim(), ...(x.support?.helpful ? { helpful: d.helpful } : {}), ms: Math.max(0, Date.now() - shown) };
    // The server stops its own clock for this case now (never in a preview).
    const stopped = this.previewKey ? Promise.resolve() : apiPost(`/v1/experiments/${encodeURIComponent(this.state.study.slug)}/progress`, { token: this.state.study.token, screen: `${q.id}#${pos}`, done: true });
    const all = [...(this.state.answers[q.id] || []), item];
    this.setState({ answers: { ...this.state.answers, [q.id]: all }, draft: { ...this.state.draft, [q.id]: {} }, error: '', reasonError: false }, () => {
      // After the last case the next step may already be the final submission: wait until the server has stopped its clock.
      if (all.length === x.items.length) stopped.then(() => this.next()); else this.focusTop();
    });
  }
  renderInbox(q) {
    const x = q.inbox, n = x.items.length, done = (this.state.answers[q.id] || []).length, pos = Math.min(done + 1, n), open = !!this.state.inboxOpen[q.id];
    const d = this.state.draft[q.id] || {}, setD = (patch) => this.setState({ draft: { ...this.state.draft, [q.id]: { ...d, ...patch } }, error: '', reasonError: false });
    const L = x.labels || {}, caseOf = (i) => fill(L.caseOf || 'Case {i} of {n}', { i, n });
    const list = (
      <ol class="xr-mail__list" aria-label={q.prompt}>
        {x.items.map((m, k) => (
          <li class={`xr-mail__row${k < done ? ' is-done' : ''}${open && k === pos - 1 ? ' is-open' : ''}`} aria-current={open && k === pos - 1 ? 'true' : undefined}>
            <span class="xr-mail__state" aria-hidden="true">{k < done ? '✓' : ''}</span>
            <span class="xr-mail__from">{m.from.name}</span><span class="xr-mail__time">{m.sent}</span>
            <span class="xr-mail__subject">{m.subject}</span>
          </li>
        ))}
      </ol>
    );
    if (!open) return (
      <div class="xr-q xr-mailbox">
        <h2 class="xr-prompt" data-focus tabIndex={-1}>{q.prompt} <span class="xr-mail__count">{n}</span></h2>
        {list}
        {x.finalNote && <p class="xr-mail__note">{x.finalNote}</p>}
        <div class="xr-row xr-row--end"><button type="button" class="xr-btn" onClick={() => { this.setState({ inboxOpen: { ...this.state.inboxOpen, [q.id]: true } }); this.focusTop(); }}>{caseOf(1)} →</button></div>
      </div>
    );
    const m = x.items[pos - 1], key = `${q.id}#${pos}`;
    // The browser's own clock for this case starts when it is first shown and survives a reload.
    this.caseShown ??= {}; if (!this.caseShown[key]) this.caseShown[key] = Date.now();
    const sup = x.support && m.support, pct = (v) => { try { return new Intl.NumberFormat(LOCALE, { style: 'percent' }).format(v / 100); } catch { return `${v}%`; } };
    const cs = { ...x.certainty, minLabel: x.certainty.minLabel, maxLabel: x.certainty.maxLabel };
    return (
      <div class="xr-q xr-mailbox xr-mailbox--open">
        <div class="xr-mail__bar"><strong>{caseOf(pos)}</strong><span class="xr-dots" aria-hidden="true">{x.items.map((_, k) => <i class={k < done ? 'is-done' : k === pos - 1 ? 'is-now' : ''} />)}</span></div>
        <div class="xr-mail__layout">
          <aside class="xr-mail__side">{list}</aside>
          <div class="xr-mail__main" key={key}>
            <article class="xr-mail__msg" aria-label={m.subject}>
              <header>
                <h2 class="xr-mail__h" data-focus tabIndex={-1}><span class="visually-hidden">{L.subject || 'Subject'}: </span>{m.subject}</h2>
                <p class="xr-mail__meta"><span class="xr-muted">{L.from || 'From'}: </span><strong>{m.from.name}</strong>{m.from.email && <span class="xr-muted"> &lt;{m.from.email}&gt;</span>}<span class="xr-mail__time">{m.sent}</span></p>
              </header>
              <div class="xr-mail__body">{m.body.split('\n').map((para) => <p>{para}</p>)}</div>
            </article>
            {sup && <section class="xr-ai" aria-label={x.support.title}>
              <p class="xr-ai__line"><span class="xr-ai__title">{x.support.title}:</span> <strong class="xr-ai__badge">{m.support.recommendation}</strong> <span class="xr-ai__sep" aria-hidden="true">|</span> <span class="xr-ai__conf">{x.support.confidence}: {pct(m.support.confidence)}{x.support.note ? '.' : ''}</span></p>
              {x.support.note && <p class="xr-ai__note">{x.support.note}</p>}
              {m.support.bullets && <ul class="xr-ai__bullets">{m.support.bullets.map((b) => <li>{b}</li>)}</ul>}
            </section>}
            <fieldset class="xr-q xr-mail__q"><legend class="xr-prompt">{x.decision.prompt}</legend>
              <div class="xr-decide">{[['approve', x.decision.approve], ['deny', x.decision.deny]].map(([code, label]) => <label class={`xr-decide__opt${d.decision === code ? ' is-on' : ''}`}><input type="radio" name={`${key}-decision`} value={code} checked={d.decision === code} onChange={() => setD({ decision: code })} /><span>{label}</span></label>)}</div>
            </fieldset>
            <fieldset class="xr-q xr-mail__q"><legend class="xr-prompt">{x.certainty.prompt}</legend>
              {this.renderScale({ scale: cs }, d.certainty, (v) => setD({ certainty: v }), `${key}-certainty`, false, true)}
            </fieldset>
            <div class="xr-q xr-mail__q"><label class="xr-prompt" for={`${key}-reason`}>{x.reason.prompt}</label>
              <textarea id={`${key}-reason`} class={`xr-input${this.state.reasonError ? ' is-bad' : ''}`} rows={3} maxLength={2000} value={d.reason || ''} aria-invalid={this.state.reasonError ? 'true' : undefined} aria-describedby={this.state.reasonError ? `${key}-err` : undefined} onInput={(e) => setD({ reason: e.currentTarget.value })} />
            </div>
            {x.support?.helpful && <fieldset class="xr-q xr-mail__q"><legend class="xr-prompt">{x.support.helpful.prompt}</legend>
              {x.support.helpful.options.map((o) => <label class="xr-opt"><input type="radio" name={`${key}-helpful`} value={o.code} checked={d.helpful === o.code} onChange={() => setD({ helpful: o.code })} /><span>{o.label}</span></label>)}
            </fieldset>}
            {this.state.error && <p class="xr-error" role="alert" id={`${key}-err`}>{this.state.error}</p>}
            <div class="xr-row xr-row--end"><button type="button" class="xr-btn" onClick={() => this.submitCase(q)}>{L.submit || T.next}{pos < n ? ' →' : ''}</button></div>
          </div>
        </div>
      </div>
    );
  }

  next() {
    const pages = this.pages(), p = pages[this.state.i];
    // A screening gate: the study ends here for this answer (counted by reason; nothing else is kept). Previews go past the gates.
    if (p.gate && this.state.study.gates && !this.previewKey && p.gate.codes.includes(this.state.answers[p.id])) {
      apiPost(`/v1/experiments/${encodeURIComponent(this.state.study.slug)}/screenout`, { token: this.state.study.token, question: p.id });
      this.setState({ step: 'ineligible', answers: {}, touched: {}, draft: {} }); this.focusTop(); return;
    }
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
      if (q.type === 'conjoint' && this.taskMs?.[q.id]) answers[`${q.id}__ms`] = q.tasks.map((_, i) => Math.round(this.taskMs[q.id][i] ?? 0));
    }
    const url = this.previewKey ? `/v1/experiments/preview/${encodeURIComponent(this.previewKey)}/responses` : `/v1/experiments/${encodeURIComponent(s.slug)}/responses`;
    const r = await apiPost(url, { token: s.token, answers, meta: { channel: this.props.channel === 'app' ? 'app' : 'web', durationSec: Math.round((Date.now() - this.state.started) / 1000), language: this.state.lang || s.language, ...(this.state.langSwitches ? { languageSwitches: this.state.langSwitches } : {}) } });
    if (r.ok) { this.setState({ step: 'done', done: r.data, error: '' }); this.focusTop(); return; }
    this.setState({ step: 'questions', error: r.data?.error === 'paused' ? T.paused : r.status === 410 ? T.closed : T.error });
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
    const optional = q.required === false && this.state.study.markOptional !== false && <span class="xr-muted"> ({T.optional})</span>;
    const cs = q.caseCard ? splitCase(q.prompt) : null;
    // A "case card" shows the scenario sentences in a card and the final question below it — the same words in the same order.
    const legend = cs
      ? <legend data-focus tabIndex={-1} class="xr-prompt xr-prompt--case"><span class="xr-case">{q.icon && <Pictogram name={q.icon} size={52} />}<span>{cs.scenario}</span></span><span class="xr-ask">{cs.ask}{optional}</span></legend>
      : <legend data-focus tabIndex={-1} class="xr-prompt">{q.icon && <span class="xr-prompt__pic"><Pictogram name={q.icon} /></span>}{q.prompt}{optional}</legend>;
    const cards = q.display === 'cards', track = q.display === 'track' && q.type === 'single';
    if (q.type === 'info') return q.help
      ? <div class="xr-intro" data-focus tabIndex={-1}><strong class="xr-prompt" style="display:block">{q.prompt}</strong><p>{q.help}</p></div>
      : <div class="xr-intro xr-intro--text" data-focus tabIndex={-1}>{q.prompt}</div>;
    if (q.type === 'inbox') return this.renderInbox(q);
    if (q.type === 'conjoint') return this.renderConjoint(q);
    if (q.type === 'cards') return this.renderCards(q);
    if (q.type === 'story') return this.renderStory(q);
    if (q.type === 'maxdiff') return this.renderMaxdiff(q);
    return (
      <fieldset class="xr-q">
        {legend}
        {q.help && <p class="xr-muted">{q.help}</p>}
        {q.type === 'single' && track && this.renderTrack(q, v)}
        {(q.type === 'single' || q.type === 'multi') && cards && this.renderOptionCards(q, v)}
        {q.type === 'single' && !track && !cards && q.options.map((o) => opt('radio', o.code, v === o.code, () => this.set(q.id, o.code), o.label))}
        {q.type === 'multi' && !cards && q.options.map((o) => opt('checkbox', o.code, (v || []).includes(o.code), (e) => this.set(q.id, e.currentTarget.checked ? [...(v || []), o.code] : (v || []).filter((x) => x !== o.code)), o.label))}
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
            {(q.scale.minLabel || q.scale.maxLabel) && <p class="xr-legend" aria-hidden="true"><span><b>{q.scale.min}</b> {q.scale.minLabel}</span><span class="xr-legend__line" /><span>{q.scale.maxLabel} <b>{q.scale.max}</b></span></p>}
            {q.statements.map((st) => (
              <fieldset class="xr-matrix__row">
                <legend class="visually-hidden">{st.label}</legend>
                <div class="xr-matrix__grid"><span class="xr-matrix__label" aria-hidden="true">{st.label}</span>{this.renderScale(q, v?.[st.code], (n) => this.set(q.id, { ...(v || {}), [st.code]: n }), `${q.id}-${st.code}`, true)}</div>
              </fieldset>
            ))}
          </div>
        )}
        {q.type === 'text' && <input class="xr-input" maxLength={300} value={v || ''} onInput={(e) => this.set(q.id, e.currentTarget.value)} aria-label={q.prompt} />}
        {q.type === 'longtext' && <textarea class="xr-input" rows={5} maxLength={3000} value={v || ''} onInput={(e) => this.set(q.id, e.currentTarget.value)} aria-label={q.prompt} />}
      </fieldset>
    );
  }

  /** Ordered answers as positions on one track, every position labelled. Options marked "separate" (prefer not to answer) sit apart. */
  renderTrack(q, v) {
    const on = q.options.filter((o) => !o.separate), apart = q.options.filter((o) => o.separate);
    return (
      <>
        <div class="xr-track" style={`--n:${on.length}`}>
          {on.map((o) => <label class={`xr-track__pos${v === o.code ? ' is-on' : ''}`}><input type="radio" name={q.id} value={o.code} checked={v === o.code} onChange={() => this.set(q.id, o.code)} /><span class="xr-track__dot" aria-hidden="true" /><span class="xr-track__label">{o.label}</span></label>)}
        </div>
        {apart.map((o) => <label class="xr-opt xr-opt--apart"><input type="radio" name={q.id} value={o.code} checked={v === o.code} onChange={() => this.set(q.id, o.code)} /><span>{o.label}</span></label>)}
      </>
    );
  }

  /** Answer options as cards with a pictogram. One choice (radio) or several (checkbox): the mark in the corner shows which. */
  renderOptionCards(q, v) {
    const multi = q.type === 'multi', picked = (c) => (multi ? (v || []).includes(c) : v === c);
    const toggle = (c, on) => this.set(q.id, multi ? (on ? [...(v || []), c] : (v || []).filter((x) => x !== c)) : c);
    return (
      <div class={`xr-ocards${multi ? ' xr-ocards--multi' : ''}`} style={`--n:${Math.min(q.options.length, 4)}`}>
        {q.options.map((o) => (
          <label class={`xr-ocard${picked(o.code) ? ' is-on' : ''}`}>
            <input type={multi ? 'checkbox' : 'radio'} name={q.id} value={o.code} checked={picked(o.code)} onChange={(e) => toggle(o.code, e.currentTarget.checked)} />
            <span class="xr-ocard__mark" aria-hidden="true" />
            {o.icon && <Pictogram name={o.icon} />}
            <span class="xr-ocard__label">{o.label}</span>
          </label>
        ))}
      </div>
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

  renderScale(q, v, onPick, name, noEnds, oneLine) {
    const n = q.scale.max - q.scale.min + 1, short = n <= 7 || !!oneLine;
    return (
      <div class="xr-scale">
        <div class={`xr-scale__row${short ? ' is-one-line' : ''}${n > 7 ? ' is-many' : ''}`} style={short ? `grid-template-columns:repeat(${n}, 1fr)` : undefined}>
          {Array.from({ length: n }, (_, k) => q.scale.min + k).map((x) => (
            <label class={`xr-num${v === x ? ' is-on' : ''}`}><input type="radio" name={name} value={x} checked={v === x} onChange={() => onPick(x)} aria-label={x === q.scale.min && q.scale.minLabel ? `${x} — ${q.scale.minLabel}` : x === q.scale.max && q.scale.maxLabel ? `${x} — ${q.scale.maxLabel}` : String(x)} /><span>{x}</span></label>
          ))}
        </div>
        {!noEnds && <div class="xr-row xr-small xr-ends"><span class="xr-muted">{q.scale.minLabel}</span><span class="xr-muted">{q.scale.maxLabel}</span></div>}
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
    const name = { a: q.profileLabels?.a ?? T.profileA, b: q.profileLabels?.b ?? T.profileB };
    // Time for each task: from the moment it is shown to the first choice (stored with the task; no time limit).
    if (this.taskKey !== `${q.id}.${t}`) { this.taskKey = `${q.id}.${t}`; this.taskShown = performance.now(); }
    const pick = (side) => {
      if (v[t] === undefined) { this.taskMs ??= {}; (this.taskMs[q.id] ??= [])[t] = performance.now() - (this.taskShown ?? performance.now()); }
      const next = v.slice(); next[t] = side;
      this.set(q.id, next);
      if (t < q.tasks.length - 1) setTimeout(() => { this.setState({ sub: t + 1 }); this.focusTop(); }, 260);
    };
    const choose = (side) => <button type="button" class={`xr-btn xr-choose${v[t] === side ? ' is-on' : ''}`} aria-pressed={v[t] === side} onClick={() => pick(side)}>{fill(T.choose, { x: name[side] })}</button>;
    const profile = (side) => (
      <div class={`xr-profile${v[t] === side ? ' is-on' : ''}`} role="group" aria-label={name[side]}>
        <div class="xr-profile__h">{name[side]}</div>
        <dl>{task[side].map((x) => <div><dt>{x.attribute}</dt><dd>{x.level}</dd></div>)}</dl>
        {choose(side)}
      </div>
    );
    return (
      <div class="xr-q xr-cj">
        <div class="xr-dots" aria-hidden="true">{q.tasks.map((_, k) => <i class={v[k] ? 'is-done' : k === t ? 'is-now' : ''} />)}</div>
        <p class="xr-eyebrow" style="margin:0">{fill(T.choiceOf, { i: t + 1, n: q.tasks.length })}</p>
        <h2 class="xr-prompt" data-focus tabIndex={-1}>{q.prompt}</h2>
        {q.help && <p class="xr-muted">{q.help}</p>}
        {/* Wide screens: one table, the two tools side by side, feature by feature. */}
        <table class="xr-cjt" key={`t${t}`}>
          <thead><tr><th scope="col"><span class="visually-hidden">{T.tools.feature}</span></th><th scope="col" class={v[t] === 'a' ? 'is-on' : ''}>{name.a}</th><th scope="col" class={v[t] === 'b' ? 'is-on' : ''}>{name.b}</th></tr></thead>
          <tbody>{task.a.map((x, k) => <tr><th scope="row">{x.attribute}</th><td class={v[t] === 'a' ? 'is-on' : ''}>{x.level}</td><td class={v[t] === 'b' ? 'is-on' : ''}>{task.b[k].level}</td></tr>)}</tbody>
          <tfoot><tr><td /><td class={v[t] === 'a' ? 'is-on' : ''}>{choose('a')}</td><td class={v[t] === 'b' ? 'is-on' : ''}>{choose('b')}</td></tr></tfoot>
        </table>
        {/* Phones: the two tools one above the other, each complete, each with its own button. */}
        <div class="xr-pair" key={`p${t}`}>{profile('a')}{profile('b')}</div>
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
    const { list, results, upcoming, paused, study, step, i, error, loading } = this.state;
    const dur = (x) => x.duration_text || x.durationText || fill(T.minutes, { n: x.minutes });
    const preview = this.props.previewKey !== undefined;
    if (preview && !study && step !== 'done') return loading ? null : <section class="xr"><div class="xr-card"><p>{T.previewMissing}</p></div></section>;
    if (!preview && (!apiEnabled || loading)) return null;
    if (!preview && step === 'list' && !list.length && !results.length && !upcoming.length && !paused.length) return <section class="xr"><p class="xr-none">{T.noneOpen}</p></section>;
    const banner = preview && <p class="xr-preview" role="note"><strong>{T.previewBanner}</strong>{study?.versions?.length > 1 && <> · {T.previewVersion} {study.versions.map((v) => <a href={`?k=${encodeURIComponent(query().get('k'))}&version=${v.id}`}>{v.name}</a>).reduce((a, b) => [a, ' · ', b])}</>}</p>;

    if (step === 'list') return (
      <div>
        {!list.length && <section class="xr"><p class="xr-none">{T.noneOpen}</p></section>}
        {list.length > 0 && <section class="xr" aria-labelledby="xr-open">
          <p class="xr-eyebrow" id="xr-open">{T.liveEyebrow}</p>
          <div class="xr-list">{list.map((x) => (
            <article class="xr-card">
              <div class="xr-row"><span class={`xr-format xr-format--${x.format}`}>{T.formats[x.format] ?? T.formats.survey}</span><span class="xr-muted xr-small">{dur(x)}</span></div>
              <h2 class="xr-title">{x.title}</h2>
              <p class="xr-muted">{x.summary}</p>
              {x.eligibility && <p class="xr-elig">{x.eligibility}</p>}
              {x.languages?.length > 1 && <p class="xr-muted xr-small">{fill(T.availableIn, { langs: x.languages.map((c) => LANG_NAMES[c] ?? nativeName(c)).join(', ') })}</p>}
              <div class="xr-row">
                <span class="xr-muted xr-small">{x.responses >= 20 ? fill(T.taken, { n: x.responses.toLocaleString('en') }) : T.beFirst}</span>
                <button type="button" class="xr-btn" onClick={() => this.start(x.slug)}>{T.takePart} →</button>
              </div>
            </article>
          ))}</div>
        </section>}
        {paused.length > 0 && <section class="xr" aria-label={T.pausedShort}>
          <div class="xr-list">{paused.map((x) => (
            <article class="xr-card xr-card--quiet">
              <div class="xr-row"><span class="xr-format">{T.pausedShort}</span><span class="xr-muted xr-small">{dur(x)}</span></div>
              <h2 class="xr-title">{x.title}</h2>
              <p class="xr-muted">{T.promo.pausedNote}</p>
            </article>
          ))}</div>
        </section>}
        {upcoming.length > 0 && <section class="xr" aria-labelledby="xr-up">
          <p class="xr-eyebrow" id="xr-up">{T.upcomingEyebrow}</p>
          <div class="xr-list">{upcoming.map((x) => (
            <article class="xr-card xr-card--quiet">
              <div class="xr-row"><span class="xr-format">{x.opens_on ? fill(T.opens, { date: fmtDay(x.opens_on) }) : T.openingTba}</span><span class="xr-muted xr-small">{dur(x)}</span></div>
              <h2 class="xr-title">{x.title}</h2>
              <p class="xr-muted">{x.summary}</p>
              {x.eligibility && <p class="xr-elig">{x.eligibility}</p>}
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
        <section class="xr" aria-live="polite" lang={this.state.lang || undefined} dir={dirOf(this.state.lang)}><div class="xr-card">
          {banner}
          {error ? <><h2 class="xr-title" data-focus tabIndex={-1}>{T.sorry}</h2><p>{error}</p></>
            : /\n/.test(d?.thanks || study?.thanks || '') ? <div data-focus tabIndex={-1} style="outline:none"><Rich class="xr-rich xr-rich--debrief" text={d?.thanks || study?.thanks} /></div>
            : <><h2 class="xr-title" data-focus tabIndex={-1}>{T.thanks}</h2><p>{d?.thanks || study?.thanks}</p></>}
          {d?.preview && <p class="xr-muted xr-small">{T.previewDone}{d.flags?.length ? ` ${fill(T.previewFlags, { flags: d.flags.join(', ') })}` : ''}</p>}
          {this.renderOthers(d?.others)}
          {study && !preview && !error && <div class="xr-row">
            <button type="button" class="xr-btn xr-btn--ghost" onClick={() => this.share()}>{this.state.copied ? T.copied : T.share}</button>
            {study.preregistered && <a class="xr-link" href={`/experiments/protocol/?s=${study.slug}`}>{T.protocolLink}</a>}
          </div>}
          {!preview && <button type="button" class="xr-btn xr-btn--ghost" onClick={() => this.toList()}>{T.again}</button>}
        </div></section>
      );
    }
    const langs = this.state.base?.languages || [], lang = this.state.lang;
    // The very first screen, before the consent text: the language of the questionnaire. One study, one link — only the words change.
    if (step === 'language') return (
      <section class="xr" lang={lang || undefined} dir={dirOf(lang)}><div class="xr-card">
        {banner}
        <h2 class="xr-title xr-langs__h" data-focus tabIndex={-1} lang="mul">{langs.map((l) => (I18N[l.code]?.languageLabel ?? EXTRA[l.code]?.languageLabel ?? EN.languageLabel)).filter((x, k, a) => a.indexOf(x) === k).join(' · ')}</h2>
        <div class="xr-langs" role="radiogroup" aria-label={langs.map((l) => l.name).join(', ')}>
          {langs.map((l) => <label class={`xr-lang${lang === l.code ? ' is-on' : ''}`}><input type="radio" name="xr-language" value={l.code} checked={lang === l.code} onChange={() => this.pickLanguage(l.code)} /><span lang={l.code} dir={dirOf(l.code)}>{l.name}</span></label>)}
        </div>
        {lang && <p class="xr-muted xr-small">{T.languageHint}</p>}
        <div class="xr-row xr-row--end"><button type="button" class="xr-btn" disabled={!lang} onClick={() => { this.langConfirmed = true; this.setState({ step: 'consent' }); this.focusTop(); }}>{lang ? `${T.continue} →` : '→'}</button></div>
      </div></section>
    );
    const changeLang = langs.length > 1 && <p class="xr-langline"><span class="xr-muted">{T.languageLabel}: </span><strong lang={lang} dir={dirOf(lang)}>{langs.find((l) => l.code === lang)?.name}</strong> · <button type="button" class="xr-link" onClick={() => { this.setState({ step: 'language', resumed: false }); this.focusTop(); }}>{T.changeLanguage}</button></p>;
    if (step === 'ineligible') return (
      <section class="xr" aria-live="polite" lang={lang || undefined} dir={dirOf(lang)}><div class="xr-card">
        <h2 class="xr-title" data-focus tabIndex={-1}>{T.thanks}</h2>
        <p>{study.ineligible || T.closed}</p>
        <button type="button" class="xr-btn xr-btn--ghost" onClick={() => this.toList()}>{T.leaveStudy}</button>
      </div></section>
    );
    if (step === 'declined') return (
      <section class="xr" aria-live="polite" lang={lang || undefined} dir={dirOf(lang)}><div class="xr-card">
        {banner}
        <h2 class="xr-title" data-focus tabIndex={-1}>{T.declinedTitle}</h2>
        <p>{study.consentChoice?.declineMessage}</p>
        {preview ? <p class="xr-muted xr-small">{T.previewDeclined}</p> : <button type="button" class="xr-btn xr-btn--ghost" onClick={() => this.toList()}>{T.leaveStudy}</button>}
      </div></section>
    );
    if (step === 'consent') {
      const cc = study.consentChoice;
      const agree = () => { this.reach('agreed'); this.setState({ step: 'questions', i: 0, sub: 0 }); this.focusTop(); };
      return (
        <section class="xr" lang={lang || undefined} dir={dirOf(lang)}><div class="xr-card">
          {banner}
          <div class="xr-row"><span class={`xr-format xr-format--${study.format}`}>{T.formats[study.format] ?? T.formats.survey}</span>{changeLang}</div>
          <h2 class="xr-title" data-focus tabIndex={-1}>{study.title}</h2>
          <p>{study.summary}</p>
          <dl class="xr-facts">
            {study.eligibility && <div><dt>{T.whoCanTakePart}</dt><dd>{study.eligibility}</dd></div>}
            <div><dt>{T.duration}</dt><dd>{dur(study)}</dd></div>
          </dl>
          {study.preregistered && <p class="xr-prereg">✓ {T.preregistered} <a href={`/experiments/protocol/?s=${study.slug}`}>{T.protocolShort}</a></p>}
          <Rich class="xr-consent xr-rich" text={study.consent} />
          {cc?.checkLabel && <label class={`xr-opt xr-consentcheck${this.state.consentChecked ? ' is-on' : ''}`}><input type="checkbox" checked={this.state.consentChecked} onChange={(e) => this.setState({ consentChecked: e.currentTarget.checked })} /><span>{cc.checkLabel}</span></label>}
          {cc
            ? <div class={`xr-choice${cc.declineLabel ? '' : ' xr-choice--one'}`} role="group" aria-label={study.title}>
                <button type="button" class="xr-btn" disabled={!!cc.checkLabel && !this.state.consentChecked} onClick={agree}>{cc.agreeLabel}</button>
                {cc.declineLabel && <button type="button" class="xr-btn xr-btn--ghost" onClick={() => this.decline()}>{cc.declineLabel}</button>}
              </div>
            : <div class="xr-row">{!preview && <button type="button" class="xr-btn xr-btn--ghost" onClick={() => this.toList()}>{T.back}</button>}
                <button type="button" class="xr-btn" onClick={agree}>{T.agree}</button></div>}
        </div></section>
      );
    }
    const pages = this.pages(), p = pages[i];
    const qs = pages.filter((x) => !x.intro && x.type !== 'info' && x.type !== 'story'), qi = qs.indexOf(p) + 1;
    const game = p.type === 'conjoint' || p.type === 'cards' || p.type === 'maxdiff' || p.type === 'inbox';
    // Assessments in an inbox task are final: no way back into it, from inside or from the screens after it.
    const noBack = p.type === 'inbox' || pages[i - 1]?.type === 'inbox';
    const last = i === pages.length - 1;
    // Progress by part of the study, when the study names its parts.
    const parts = [...new Set(study.questions.map((q) => q.section).filter(Boolean))], part = parts.indexOf(p.section);
    return (
      <section class={`xr${game ? ' xr--wide' : ''}`} lang={lang || undefined} dir={dirOf(lang)}><div class="xr-card" data-screen={p.intro ? 'intro' : p.id}>
        {banner}
        {/* The language can still be changed until the first answer is given — not after (answers in one language only). */}
        {Object.keys(this.state.answers).length === 0 && changeLang}
        {this.state.resumed && <p class="xr-resumed" role="status">{T.resumed}</p>}
        {parts.length > 1 && part >= 0
          ? <div class="xr-parts" role="group" aria-label={T.progressLabel}>
              <ol aria-hidden="true">{parts.map((_, k) => <li class={k < part ? 'is-done' : k === part ? 'is-now' : ''} />)}</ol>
              <p><strong>{fill(T.partOf, { i: part + 1, n: parts.length })}</strong> · {p.section}</p>
            </div>
          : <div class="xr-bar" role="progressbar" aria-label={T.progressLabel} aria-valuemin={0} aria-valuemax={pages.length} aria-valuenow={i + 1}><span style={`width:${((i + 1) / pages.length) * 100}%`} /></div>}
        {p.intro ? <div class="xr-intro" data-focus tabIndex={-1}>{study.intro}</div> : <>
          {qi > 0 && !game && !(parts.length > 1) && <p class="xr-muted xr-small">{fill(T.progress, { i: qi, n: qs.length })}</p>}
          {this.renderQuestion(p)}
        </>}
        {error && p.type !== 'inbox' && <p class="xr-error" role="alert">{error}</p>}
        {p.type !== 'inbox' && <div class={`xr-row${noBack ? ' xr-row--end' : ''}`}>
          {!noBack && <button type="button" class="xr-btn xr-btn--ghost" onClick={() => { if (i) { const prev = pages[i - 1]; this.setState({ i: i - 1, sub: prev?.type === 'conjoint' ? prev.tasks.length - 1 : 0, error: '', resumed: false }); } else this.setState({ step: 'consent' }); this.focusTop(); }}>{T.back}</button>}
          {(!game || this.complete(p)) && <button type="button" class="xr-btn" disabled={step === 'sending'} onClick={() => this.next()}>{step === 'sending' ? T.sending : last ? T.submit : `${T.next} →`}</button>}
        </div>}
      </div></section>
    );
  }
}
