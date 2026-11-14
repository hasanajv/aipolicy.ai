// Report AI Bias — survey v2 (research instrument). DRAFT: rendered at /report-bias/v2/ for owner approval.
// Every question, option, consent and validation rule comes from content/survey/report-instrument.v2.json,
// the same codebook the API validates against and the research export documents. Answers are stored as
// stable codes, never as display labels, so wording can change without breaking longitudinal data.
import { Component, Fragment } from 'preact';
import inst from '../content/survey/report-instrument.v2.json';
import rb from '../content/report-bias.json';
import msgs from '../content/system-messages.json';
import { apiEnabled, apiPost } from '../lib/api.js';
import '../styles/survey.css';

const UI = inst.ui;
const STEPS = inst.steps;
const TOTAL = STEPS.length;
const REVIEW_STEP = TOTAL;
const CONSENT_STEP = TOTAL - 1;
const STORY_STEP = 7;
const DRAFT_KEY = 'aipolicy_report_draft_v2';
const byId = Object.fromEntries(inst.items.map((it) => [it.id, it]));
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function shuffle(codes) {
  const a = codes.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Order options are presented in. Randomised items keep "anchor" options (e.g. Unsure) last; the order is recorded. */
function presentationOrder(item) {
  const codes = item.options.map((o) => o.code);
  if (!item.randomize) return codes;
  const anchors = item.anchorLast ?? [];
  return [...shuffle(codes.filter((c) => !anchors.includes(c))), ...codes.filter((c) => anchors.includes(c))];
}

function initialAnswers() {
  const a = {};
  for (const it of inst.items) {
    if (it.type === 'multi') a[it.id] = [];
    else a[it.id] = it.default ?? '';
  }
  return a;
}

export default class ResearchSurvey extends Component {
  constructor(props) {
    super(props);
    const order = {};
    for (const it of inst.items) if (it.randomize) order[it.id] = presentationOrder(it);
    this.state = {
      step: 1, maxStep: 1, answers: initialAnswers(), consents: {}, anonymous: true, wantHelp: false, email: '',
      errors: {}, submitting: false, submitted: false, submitError: '', refId: '', copied: false,
      meta: { startedAt: Date.now(), revisits: 0, order },
    };
    this.headingRef = null;
  }

  componentDidMount() {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (d && d.v === inst.version && d.answers) {
        // E-mail is deliberately never written to the draft (shared devices).
        this.setState({
          step: d.step || 1, maxStep: d.maxStep || d.step || 1, answers: { ...initialAnswers(), ...d.answers },
          consents: d.consents || {}, anonymous: d.anonymous !== false, wantHelp: !!d.wantHelp,
          meta: { ...this.state.meta, ...d.meta, order: { ...this.state.meta.order, ...(d.meta?.order || {}) } },
        });
      }
    } catch (err) { /* storage unavailable: start fresh */ }
  }

  componentDidUpdate(_, prev) {
    if (prev.step !== this.state.step && this.headingRef) this.headingRef.focus();
    if (this.state.submitted) return;
    const { step, maxStep, answers, consents, anonymous, wantHelp, meta } = this.state;
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ v: inst.version, step, maxStep, answers, consents, anonymous, wantHelp, meta })); } catch (err) {}
  }

  // ---------- state helpers ----------
  get isMinor() { return this.state.answers.age === 'u18'; }

  setAnswer(id, value) {
    this.setState((st) => {
      const errors = { ...st.errors }; delete errors[id];
      return { answers: { ...st.answers, [id]: value }, errors };
    }, () => { if (id === 'age') this.enforceMinorRules(); });
  }

  toggleMulti(item, code) {
    const cur = this.state.answers[item.id];
    const exclusive = item.exclusive ?? [];
    let next;
    if (cur.includes(code)) next = cur.filter((c) => c !== code);
    else if (exclusive.includes(code)) next = [code];
    else next = [...cur.filter((c) => !exclusive.includes(c)), code];
    this.setAnswer(item.id, next);
  }

  setConsent(id, on) {
    this.setState((st) => {
      const consents = { ...st.consents, [id]: on };
      // Sharing coded data with researchers presupposes consent to research storage.
      if (id === 'research' && !on) consents.share = false;
      for (const c of inst.consents) if (on && c.id === id && c.requires) for (const r of c.requires) consents[r] = true;
      const errors = { ...st.errors }; delete errors.contact;
      return { consents, errors };
    });
  }

  enforceMinorRules() {
    if (!this.isMinor) return;
    this.setState((st) => {
      const consents = { ...st.consents };
      for (const c of inst.consents) if (c.minorBlocked) consents[c.id] = false;
      return { consents, wantHelp: false, anonymous: true, email: '' };
    });
  }

  needsContact() {
    const s = this.state;
    return !s.anonymous || s.wantHelp || inst.consents.some((c) => c.needsContact && s.consents[c.id]);
  }

  // ---------- validation ----------
  validate(step) {
    const s = this.state, errors = {};
    for (const it of inst.items) {
      if (it.step !== step) continue;
      const v = s.answers[it.id];
      if (it.required) {
        const empty = Array.isArray(v) ? v.length === 0 : !String(v ?? '').trim();
        if (empty) errors[it.id] = UI.errors.required;
      }
      if (it.minLength && String(v ?? '').trim() && String(v).trim().length < it.minLength) errors[it.id] = UI.errors.storyShort;
    }
    if (step === CONSENT_STEP && !this.isMinor && this.needsContact()) {
      if (!s.email.trim()) errors.contact = UI.errors.contactNeeded;
      else if (!EMAIL_RE.test(s.email.trim())) errors.contact = UI.errors.email;
    }
    return errors;
  }

  go(to) {
    const s = this.state;
    if (to > s.step) {
      for (let st = s.step; st < to; st++) {
        const errors = this.validate(st);
        if (Object.keys(errors).length) {
          this.setState({ errors, step: st }, () => {
            const first = document.querySelector('[aria-invalid="true"]');
            first?.focus();
          });
          return;
        }
      }
    }
    const revisit = to < s.step ? 1 : 0;
    this.setState((st) => ({ step: to, maxStep: Math.max(st.maxStep, to), errors: {}, meta: { ...st.meta, revisits: st.meta.revisits + revisit } }));
    window.scrollTo(0, 0);
  }

  // ---------- submission ----------
  payload() {
    const s = this.state;
    const answers = {}, text = {};
    for (const it of inst.items) {
      const v = s.answers[it.id];
      if (it.type === 'text' || it.type === 'longtext') { if (String(v ?? '').trim()) text[it.id] = String(v).trim(); }
      else if (Array.isArray(v) ? v.length : v) answers[it.id] = v;
    }
    const consents = {};
    for (const c of inst.consents) consents[c.id] = !!s.consents[c.id];
    const secs = Math.round((Date.now() - s.meta.startedAt) / 1000);
    return {
      instrument: inst.instrument, instrumentVersion: inst.version,
      answers, text, consents,
      anonymous: s.anonymous, wantHelp: s.wantHelp,
      contactEmail: !this.isMinor && this.needsContact() && s.email.trim() ? s.email.trim() : undefined,
      meta: {
        channel: this.props.channel || 'web',
        // Coarse completion time (30 s buckets, capped at 2 h): a data-quality signal, not tracking.
        durationBucketSec: Math.min(7200, Math.round(secs / 30) * 30),
        revisits: Math.min(s.meta.revisits, 50),
        presentationOrder: s.meta.order,
        locale: (typeof navigator !== 'undefined' && navigator.language || '').slice(0, 2) || undefined,
      },
    };
  }

  clearDraft() {
    try { localStorage.removeItem(DRAFT_KEY); } catch (err) {}
  }

  async submit() {
    if (this.state.submitting) return;
    for (let st = 1; st < REVIEW_STEP; st++) {
      const errors = this.validate(st);
      if (Object.keys(errors).length) { this.setState({ errors, step: st }); return; }
    }
    const body = this.payload();
    if (this.props.onPayload) this.props.onPayload(body);
    if (!apiEnabled) {
      // Front-end only (no backend connected). TODO(backend): see internal/Backend Readiness Spec.
      const ref = 'aipolicy-' + Math.random().toString(36).slice(2, 6).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
      this.clearDraft();
      this.setState({ submitted: true, refId: ref });
      window.scrollTo(0, 0);
      return;
    }
    this.setState({ submitting: true, submitError: '' });
    if (!this._idem) this._idem = crypto.randomUUID();
    const res = await apiPost('/v2/reports', body, { headers: { 'Idempotency-Key': this._idem } });
    if (res.ok && res.data && res.data.referenceId) {
      this.clearDraft();
      this.setState({ submitting: false, submitted: true, refId: res.data.referenceId });
      if (this.props.onSubmitted) this.props.onSubmitted(res.data.referenceId);
      window.scrollTo(0, 0);
    } else {
      const e = msgs.errors;
      this.setState({ submitting: false, submitError: res.status === 429 ? e.rateLimited : res.status === 0 ? e.offline : e.generic });
    }
  }

  async copyRef() {
    try { await navigator.clipboard.writeText(this.state.refId); this.setState({ copied: true }); setTimeout(() => this.setState({ copied: false }), 2000); } catch (err) {}
  }

  // ---------- rendering ----------
  labelFor(item, code) { return item.options.find((o) => o.code === code)?.label ?? code; }

  renderQuestion(item) {
    const s = this.state, v = s.answers[item.id], err = s.errors[item.id];
    const qid = `q-${item.id}`, errId = `${qid}-err`, hintId = `${qid}-note`;
    const describedBy = [item.note && hintId, err && errId].filter(Boolean).join(' ') || undefined;
    const title = (
      <Fragment>
        {item.label}{item.required ? ` ${UI.requiredMark}` : ''}
        {item.hint && <span class="rs-hint"> {item.hint}</span>}
        {!item.required && item.optional && !item.hint && <span class="rs-hint"> {UI.optional}</span>}
        {item.draft && <span class="rs-draft" title="New wording — awaiting approval">new</span>}
      </Fragment>
    );
    const error = err && <p id={errId} class="rs-error" role="alert">{err}</p>;

    if (item.type === 'text' || item.type === 'longtext') {
      const Tag = item.type === 'text' ? 'input' : 'textarea';
      return (
        <div class="rs-q">
          <label for={qid} class="rs-label">{title}</label>
          <Tag id={qid} class="rs-field" type={item.type === 'text' ? (item.id === 'link' ? 'url' : 'text') : undefined}
            inputMode={item.id === 'link' ? 'url' : undefined}
            rows={item.rows} maxLength={item.maxLength} placeholder={item.placeholder} value={v}
            aria-invalid={err ? 'true' : undefined} aria-required={item.required ? 'true' : undefined} aria-describedby={describedBy}
            onInput={(e) => this.setAnswer(item.id, e.target.value)} />
          {item.type === 'longtext' && item.maxLength && <div class="rs-count" aria-hidden="true">{String(v ?? '').length.toLocaleString('en')} / {item.maxLength.toLocaleString('en')}</div>}
          {error}
        </div>
      );
    }

    if (item.widget === 'select') {
      return (
        <div class="rs-q">
          <label for={qid} class="rs-label">{title}</label>
          <select id={qid} class="rs-field" value={v} onChange={(e) => this.setAnswer(item.id, e.target.value)}
            aria-invalid={err ? 'true' : undefined} aria-required={item.required ? 'true' : undefined} aria-describedby={describedBy}>
            {item.default === undefined && <option value="">{UI.selectPrompt}</option>}
            {item.options.map((o) => <option value={o.code}>{o.label}</option>)}
          </select>
          {item.note && <p id={hintId} class="rs-note">{item.note}</p>}
          {error}
        </div>
      );
    }

    const order = s.meta.order[item.id] ?? item.options.map((o) => o.code);
    const opts = order.map((c) => item.options.find((o) => o.code === c)).filter(Boolean);

    if (item.type === 'multi') {
      return (
        <fieldset class="rs-q rs-fieldset" aria-describedby={describedBy} aria-invalid={err ? 'true' : undefined} tabIndex={err ? -1 : undefined}>
          <legend class="rs-label">{title}</legend>
          <div class="rs-chips">
            {opts.map((o) => {
              const on = v.includes(o.code);
              return (
                <label class={`rs-chip${on ? ' is-on' : ''}`}>
                  <input type="checkbox" class="visually-hidden" checked={on} onChange={() => this.toggleMulti(item, o.code)} />
                  {o.label}{o.draft && !item.draft && <span class="rs-draft">new</span>}
                </label>
              );
            })}
          </div>
          {error}
        </fieldset>
      );
    }

    // single-choice radios: list (radio), compact chips, or numbered scale
    const cls = item.widget === 'radio' ? 'rs-radios' : item.widget === 'scale' ? 'rs-scale' : 'rs-pills';
    return (
      <fieldset class="rs-q rs-fieldset" aria-describedby={describedBy} aria-invalid={err ? 'true' : undefined} tabIndex={err ? -1 : undefined}>
        <legend class="rs-label">{title}</legend>
        <div class={cls}>
          {opts.map((o) => {
            const on = v === o.code;
            return (
              <label class={`rs-opt${on ? ' is-on' : ''}`}>
                <input type="radio" name={qid} class={item.widget === 'radio' ? '' : 'visually-hidden'} checked={on}
                  onChange={() => this.setAnswer(item.id, o.code)}
                  onClick={() => { if (on && !item.required) this.setAnswer(item.id, ''); }} />
                {item.widget === 'scale'
                  ? <Fragment><span class="rs-scale-n">{o.code}</span><span class="rs-scale-l">{o.label}</span></Fragment>
                  : <span>{o.label}</span>}
              </label>
            );
          })}
        </div>
        {item.note && <p id={hintId} class="rs-note">{item.note}</p>}
        {error}
      </fieldset>
    );
  }

  renderStepIntro(step) {
    // Verbatim intros from the live form.
    if (step === 3) return <p class="rs-intro">All optional. These three questions are the only way we can see which groups are affected most by AI bias — they never appear in your public report.</p>;
    if (step === 4) return <p class="rs-intro">Optional — skip anything you don't know.</p>;
    if (step === 7) return <p class="rs-intro">The most valuable part. No technical knowledge needed — just tell the story.</p>;
    return null;
  }

  renderRoleNote() {
    return (
      <div id="q-role-warn" class="rs-warn">
        <span aria-hidden="true" class="rs-warn-i">!</span>
        <span>If you are reporting your own employer: filing here does <strong>not</strong> give you whistleblower protection under EU Directive 2019/1937 or national law, and aipolicy is not a designated reporting channel. Consider seeking legal advice first — we can point you to a partner.</span>
      </div>
    );
  }

  renderConsentStep() {
    const s = this.state, minor = this.isMinor, needs = this.needsContact();
    return (
      <div class="rs-stack">
        {minor && <p class="rs-warn" role="status"><span aria-hidden="true" class="rs-warn-i">!</span><span>{UI.minorNotice} <span class="rs-draft">new</span></span></p>}
        <div class="rs-panel">
          <label class="rs-check rs-check--strong">
            <input type="checkbox" checked={s.anonymous} disabled={minor} onChange={() => this.setState({ anonymous: !s.anonymous, errors: {} })} />
            <span>Submit anonymously (recommended) — no name, no email. Uncheck only if you'd like us to follow up with you.</span>
          </label>
        </div>
        <fieldset class="rs-q rs-fieldset">
          <legend class="rs-label">Would you like help from aipolicy?</legend>
          <div class="rs-radios">
            <label class={`rs-opt${!s.wantHelp ? ' is-on' : ''}`}><input type="radio" name="help" checked={!s.wantHelp} onChange={() => this.setState({ wantHelp: false })} /><span>No — I just want to file the report</span></label>
            <label class={`rs-opt${s.wantHelp ? ' is-on' : ''}`}><input type="radio" name="help" checked={s.wantHelp} disabled={minor} onChange={() => this.setState({ wantHelp: true })} /><span>Yes — contact me about assistance options</span></label>
          </div>
        </fieldset>
        <fieldset class="rs-q rs-fieldset">
          <legend class="visually-hidden">Consent</legend>
          <div class="rs-stack rs-stack--tight">
            {inst.consents.map((c) => (
              <label class="rs-check">
                <input type="checkbox" checked={!!s.consents[c.id]} disabled={minor && c.minorBlocked} onChange={(e) => this.setConsent(c.id, e.target.checked)} />
                <span>{c.label}{c.draft && <span class="rs-draft">new</span>}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {needs && !minor && (
          <div class="rs-q">
            <label for="q-contact" class="rs-label">{UI.contactLabel} {UI.requiredMark} <span class="rs-draft">new</span></label>
            <input id="q-contact" class="rs-field" type="email" autocomplete="email" inputMode="email" maxLength={254} value={s.email}
              aria-invalid={s.errors.contact ? 'true' : undefined} aria-describedby={`q-contact-note${s.errors.contact ? ' q-contact-err' : ''}`}
              onInput={(e) => this.setState({ email: e.target.value, errors: { ...s.errors, contact: undefined } })} />
            <p id="q-contact-note" class="rs-note">{UI.contactHint}</p>
            {s.errors.contact && <p id="q-contact-err" class="rs-error" role="alert">{s.errors.contact}</p>}
          </div>
        )}
        <p class="rs-small">On submit you'll receive a Reference ID. Save it — you can use it to ask us to delete your report at any time.</p>
      </div>
    );
  }

  renderReview() {
    const s = this.state;
    const show = (it) => {
      const v = s.answers[it.id];
      if (it.type === 'multi') return v.length ? v.map((c) => this.labelFor(it, c)).join(' · ') : UI.notAnswered;
      if (it.type === 'text' || it.type === 'longtext') return String(v ?? '').trim() || UI.notAnswered;
      return v ? this.labelFor(it, v) : UI.notAnswered;
    };
    return (
      <div class="rs-stack">
        <p class="rs-intro">{UI.reviewIntro} <span class="rs-draft">new</span></p>
        {STEPS.slice(0, CONSENT_STEP - 1).map((title, i) => (
          <section class="rs-review" aria-labelledby={`rv-${i}`}>
            <div class="rs-review-h">
              <h3 id={`rv-${i}`}>{title}</h3>
              <button type="button" class="rs-link" onClick={() => this.go(i + 1)}>{UI.edit}<span class="visually-hidden"> {title}</span></button>
            </div>
            <dl>
              {inst.items.filter((it) => it.step === i + 1).map((it) => (
                <div class="rs-review-row"><dt>{it.label}</dt><dd class={it.type === 'longtext' ? 'rs-pre' : ''}>{show(it)}</dd></div>
              ))}
            </dl>
          </section>
        ))}
        <section class="rs-review" aria-labelledby="rv-consent">
          <div class="rs-review-h">
            <h3 id="rv-consent">{STEPS[CONSENT_STEP - 1]}</h3>
            <button type="button" class="rs-link" onClick={() => this.go(CONSENT_STEP)}>{UI.edit}<span class="visually-hidden"> {STEPS[CONSENT_STEP - 1]}</span></button>
          </div>
          <ul class="rs-review-list">
            <li>{s.anonymous ? '✓' : '✕'} Submit anonymously</li>
            {inst.consents.map((c) => <li>{s.consents[c.id] ? '✓' : '✕'} {c.label}</li>)}
          </ul>
        </section>
      </div>
    );
  }

  render() {
    const s = this.state, step = s.step;
    const pct = Math.round((step / TOTAL) * 100);
    return (
      <div class="rs">
        <section class="rs-back"><a href="/registry/">← About the aipolicy Registry</a></section>
        <section class="rs-wrap">
          {this.props.draftBanner !== false && <p class="rs-banner" role="note">{UI.draftBanner}</p>}
          <div class="rs-card">
            <div class="rs-top">
              <div class="rs-eyebrow">aipolicy Registry</div>
              <div class="rs-badges">
                <span><svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="4" y="9" width="12" height="8.5" rx="1"></rect><path d="M7 9V6.5a3 3 0 0 1 6 0V9"></path></svg>Anonymous by default</span>
                <span><svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="10" cy="10" r="7.5"></circle><path d="M2.5 10h15M10 2.5c2.2 2.2 2.2 12.8 0 15M10 2.5c-2.2 2.2-2.2 12.8 0 15"></path></svg>EU-hosted · GDPR &amp; FADP</span>
              </div>
            </div>
            <h1 class="rs-h1">Report an AI bias or unfair treatment</h1>
            <p class="rs-lede">Something automated decided about you, and it felt wrong? Tell us. You can stay completely anonymous. Most people finish in about 3 minutes — fields marked * are the only ones you must answer.</p>

            {!s.submitted && (
              <Fragment>
                <div class="rs-progress-h">
                  <span>Step {step} of {TOTAL}</span>
                  <span>{STEPS[step - 1]}</span>
                </div>
                <div class="rs-progress" role="progressbar" aria-label="Form progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
                  <div style={`width:${pct}%`}></div>
                </div>
                <div class="rs-savebar">
                  <span>Your answers are saved in this browser only, so you can close the tab and come back. Nothing is sent until you submit.</span>
                  <button type="button" onClick={() => { this.clearDraft(); window.location.reload(); }}>Clear saved draft</button>
                </div>
              </Fragment>
            )}

            <form onSubmit={(e) => { e.preventDefault(); step === REVIEW_STEP ? this.submit() : this.go(step + 1); }} noValidate>
              {!s.submitted && (
                <Fragment>
                  <h2 class="visually-hidden" tabIndex={-1} ref={(el) => (this.headingRef = el)}>Step {step} of {TOTAL}: {STEPS[step - 1]}</h2>
                  {Object.keys(s.errors).filter((k) => s.errors[k]).length > 1 && (
                    <div class="rs-summary" role="alert">
                      <p>{UI.stepError}</p>
                      <ul>{Object.keys(s.errors).filter((k) => s.errors[k]).map((k) => <li><a href={`#q-${k}`}>{byId[k]?.label ?? UI.contactLabel}</a></li>)}</ul>
                    </div>
                  )}
                  {step < CONSENT_STEP && (
                    <div class="rs-stack">
                      {this.renderStepIntro(step)}
                      {inst.items.filter((it) => it.step === step).map((it) => (
                        <Fragment>
                          {it.id === 'role' && this.renderRoleNote()}
                          {this.renderQuestion(it)}
                        </Fragment>
                      ))}
                    </div>
                  )}
                  {step === CONSENT_STEP && this.renderConsentStep()}
                  {step === REVIEW_STEP && this.renderReview()}
                </Fragment>
              )}

              {s.submitted && (
                <div class="rs-done" role="status">
                  <div class="rs-done-tick" aria-hidden="true">✓</div>
                  <h2 class="rs-done-h">Report received. Thank you.</h2>
                  <p>Your reference ID is below — save it to request deletion at any time. No identifying details are attached unless you chose to share them.</p>
                  <div class="rs-ref">{s.refId}</div>
                  <div><button type="button" class="rs-link" onClick={() => this.copyRef()}>{s.copied ? UI.copied : UI.copy}</button></div>
                </div>
              )}

              {!s.submitted && (
                <Fragment>
                  {s.submitError && <p role="alert" class="rs-error rs-error--big">{s.submitError}</p>}
                  <div class="rs-nav">
                    <button type="button" class="rs-btn rs-btn--ghost" onClick={() => this.go(step - 1)} disabled={step === 1}>{UI.back}</button>
                    {step === REVIEW_STEP
                      ? <button type="submit" class="rs-btn rs-btn--red" disabled={s.submitting} aria-busy={s.submitting ? 'true' : undefined}>{s.submitting ? msgs.submitting : UI.submit}</button>
                      : <button type="submit" class="rs-btn rs-btn--ink">{step === CONSENT_STEP ? UI.review : UI.next}</button>}
                  </div>
                </Fragment>
              )}
            </form>
          </div>
          <p class="rs-foot">Already submitted? Use your reference code to request deletion — see the <a href="/data-request/">Data request (DSAR)</a> page.</p>
        </section>
      </div>
    );
  }
}

export { inst as instrument, rb as legacyLists };
