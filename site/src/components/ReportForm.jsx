// Report AI bias — the Registry's report form (codebook v3), used on the website and in the app.
// Every question, option, consent and validation rule comes from content/survey/report-instrument.json,
// the same codebook the API validates against and the research export documents. Answers are stored as
// stable codes, never as display labels, so wording can change without breaking longitudinal data.
import { Component, Fragment } from 'preact';
import inst from '../content/survey/report-instrument.json';
import msgs from '../content/system-messages.json';
import { apiEnabled, apiPost } from '../lib/api.js';
import '../styles/survey.css';
import RegistryPulse from './RegistryPulse.jsx';
import { Brand, brandify } from './Brand.jsx';

const UI = inst.ui;
const STEPS = inst.steps;
const TOTAL = STEPS.length;
const REVIEW_STEP = TOTAL;
const CONSENT_STEP = TOTAL - 1;
const DRAFT_KEY = 'aipolicy_report_draft_v3';
const byId = Object.fromEntries(inst.items.map((it) => [it.id, it]));
const REQUIRED_CONSENTS = inst.consents.filter((c) => c.required).map((c) => c.id);
// Same loose check as the server: e-mail addresses, phone numbers, IBAN-like account numbers.
const mayContainIdentifiers = (t) => /[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(t) || /(?:\+|\b)\d[\d\s().-]{7,}\d\b/.test(t) || /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}\b/.test(t);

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

export default class ReportForm extends Component {
  constructor(props) {
    super(props);
    const order = {};
    for (const it of inst.items) if (it.randomize) order[it.id] = presentationOrder(it);
    this.state = {
      step: 1, maxStep: 1, answers: initialAnswers(), consents: {}, wantHelp: false,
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
        this.setState({
          step: d.step || 1, maxStep: d.maxStep || d.step || 1, answers: { ...initialAnswers(), ...d.answers },
          consents: d.consents || {}, wantHelp: !!d.wantHelp,
          meta: { ...this.state.meta, ...d.meta, order: { ...this.state.meta.order, ...(d.meta?.order || {}) } },
        });
      }
    } catch (err) { /* storage unavailable: start fresh */ }
  }

  componentDidUpdate(_, prev) {
    if (prev.step !== this.state.step && this.headingRef) this.headingRef.focus();
    if (this.state.submitted) return;
    const { step, maxStep, answers, consents, wantHelp, meta } = this.state;
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ v: inst.version, step, maxStep, answers, consents, wantHelp, meta })); } catch (err) {}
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
      const errors = { ...st.errors }; delete errors[`consent-${id}`];
      return { consents, errors };
    });
  }

  enforceMinorRules() {
    if (!this.isMinor) return;
    this.setState((st) => {
      const consents = { ...st.consents };
      for (const c of inst.consents) if (c.minorBlocked) consents[c.id] = false;
      return { consents };
    });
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
    if (step === CONSENT_STEP) for (const id of REQUIRED_CONSENTS) if (!s.consents[id]) errors[`consent-${id}`] = UI.errors.consentRequired;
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
      wantHelp: s.wantHelp,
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
      // This build has no API connected: nothing can be sent, so no success and no made-up reference ID. The draft is kept.
      this.setState({ submitError: msgs.errors.notConnected });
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
      </Fragment>
    );
    const error = err && <p id={errId} class="rs-error" role="alert">{err}</p>;

    if (item.type === 'text' || item.type === 'longtext') {
      const Tag = item.type === 'text' ? 'input' : 'textarea';
      const pii = item.sensitive && String(v ?? '').length > 6 && mayContainIdentifiers(String(v));
      const ids = [describedBy, item.prompts && `${qid}-prompts`, pii && `${qid}-pii`].filter(Boolean).join(' ') || undefined;
      return (
        <div class="rs-q">
          <label for={qid} class="rs-label">{title}</label>
          {item.prompts && <ul id={`${qid}-prompts`} class="rs-prompts">{item.prompts.map((t) => <li>{t}</li>)}</ul>}
          <Tag id={qid} class="rs-field" type={item.type === 'text' ? (item.id === 'link' ? 'url' : 'text') : undefined}
            inputMode={item.id === 'link' ? 'url' : undefined}
            rows={item.rows} maxLength={item.maxLength} placeholder={item.placeholder} value={v}
            aria-invalid={err ? 'true' : undefined} aria-required={item.required ? 'true' : undefined} aria-describedby={ids}
            onInput={(e) => this.setAnswer(item.id, e.target.value)} />
          {item.note && <p id={hintId} class="rs-note">{item.note}</p>}
          {pii && <p id={`${qid}-pii`} class="rs-warn" role="status"><span aria-hidden="true" class="rs-warn-i">!</span><span>{UI.piiWarning}</span></p>}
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
                  {o.label}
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
    const text = inst.stepIntros?.[String(step)];
    return text ? <p class="rs-intro">{text}</p> : null;
  }

  renderRoleNote() {
    return (
      <div id="q-role-warn" class="rs-warn">
        <span aria-hidden="true" class="rs-warn-i">!</span>
        <span>If you are reporting your own employer: filing here does <strong>not</strong> give you whistleblower protection under EU Directive 2019/1937 or national law, and <Brand /> is not a designated reporting channel. Consider seeking legal advice before you send this report. <Brand /> cannot give legal advice.</span>
      </div>
    );
  }

  renderConsentStep() {
    const s = this.state, minor = this.isMinor;
    return (
      <div class="rs-stack">
        {this.renderStepIntro(CONSENT_STEP)}
        {inst.items.filter((it) => it.step === CONSENT_STEP).map((it) => (
          <Fragment>
            {it.id === 'role' && this.renderRoleNote()}
            {this.renderQuestion(it)}
          </Fragment>
        ))}
        {minor && <p class="rs-warn" role="status"><span aria-hidden="true" class="rs-warn-i">!</span><span>{UI.minorNotice}</span></p>}
        <fieldset class="rs-q rs-fieldset">
          <legend class="rs-label">{brandify(UI.helpLabel)}</legend>
          <div class="rs-radios">
            <label class={`rs-opt${!s.wantHelp ? ' is-on' : ''}`}><input type="radio" name="help" checked={!s.wantHelp} onChange={() => this.setState({ wantHelp: false })} /><span>{UI.helpNo}</span></label>
            <label class={`rs-opt${s.wantHelp ? ' is-on' : ''}`}><input type="radio" name="help" checked={s.wantHelp} onChange={() => this.setState({ wantHelp: true })} /><span>{UI.helpYes}</span></label>
          </div>
          <p class="rs-note">{UI.helpNote}</p>
        </fieldset>
        <fieldset class="rs-q rs-fieldset">
          <legend class="rs-label">Consent</legend>
          <div class="rs-stack rs-stack--tight">
            {inst.consents.map((c) => {
              const err = s.errors[`consent-${c.id}`];
              return (
                <div>
                  <label class={`rs-check${c.required ? ' rs-check--strong' : ''}`}>
                    <input id={`q-consent-${c.id}`} type="checkbox" checked={!!s.consents[c.id]} disabled={minor && c.minorBlocked}
                      aria-invalid={err ? 'true' : undefined} aria-describedby={err ? `q-consent-${c.id}-err` : undefined}
                      onChange={(e) => this.setConsent(c.id, e.target.checked)} />
                    <span>{brandify(c.label)}{c.required ? ` ${UI.requiredMark}` : ''}</span>
                  </label>
                  {err && <p id={`q-consent-${c.id}-err`} class="rs-error" role="alert">{err}</p>}
                </div>
              );
            })}
          </div>
        </fieldset>
        <p class="rs-small">{UI.refNote}</p>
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
        <p class="rs-intro">{UI.reviewIntro}</p>
        {STEPS.slice(0, CONSENT_STEP).map((title, i) => (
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
            {i + 1 === CONSENT_STEP && (
              <ul class="rs-review-list">
                <li>{s.wantHelp ? '✓' : '✕'} {UI.helpYes}</li>
                {inst.consents.map((c) => <li>{s.consents[c.id] ? '✓' : '✕'} {brandify(c.label)}</li>)}
              </ul>
            )}
          </section>
        ))}
      </div>
    );
  }

  saveRefFile() {
    const text = `aipolicy Bias Registry — your report\n\nReference ID: ${this.state.refId}\n\nOpen your report, read messages from us or delete it at:\nhttps://aipolicy.ai/report-bias/status/\n\nKeep this file private: anyone with this ID can open your report.\n`;
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const a = document.createElement('a'); a.href = url; a.download = 'aipolicy-report-reference.txt'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  render() {
    const s = this.state, step = s.step;
    const pct = Math.round((step / TOTAL) * 100);
    const errorKeys = Object.keys(s.errors).filter((k) => s.errors[k]);
    const errorLabel = (k) => k.startsWith('consent-') ? 'Consent' : byId[k]?.label ?? k;
    return (
      <div class="rs">
        <section class="rs-back"><a href="/registry/">← About the <Brand /> Bias Registry</a></section>
        <section class="rs-wrap">
          <div class="rs-card">
            <div class="rs-top">
              <div class="rs-eyebrow"><Brand /> Bias Registry</div>
              <div class="rs-badges">
                <span><svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="4" y="9" width="12" height="8.5" rx="1"></rect><path d="M7 9V6.5a3 3 0 0 1 6 0V9"></path></svg>Anonymous by default</span>
                <span><svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="10" cy="10" r="7.5"></circle><path d="M2.5 10h15M10 2.5c2 2.2 2 12.8 0 15M10 2.5c-2 2.2-2 12.8 0 15"></path></svg>EU-hosted · GDPR &amp; FADP</span>
              </div>
            </div>
            <h1 class="rs-h1">Report an AI bias or unfair treatment</h1>
            <p class="rs-lede">Something automated decided about you, and it felt wrong? Tell us. You can stay completely anonymous. Most people finish in about 3 minutes — fields marked * are the only ones you must answer.</p>
            {/* A status note above the form (ui.inBuild): empty since the launch wording pass — the form is shown only while the intake operates (content/features.json). */}
            {UI.inBuild && <p class="rs-inbuild" role="note" style="margin:-4px 0 22px; padding:10px 14px; border-left:3px solid #B98A3E; background:#F6F3EC; font-size:0.875rem; line-height:1.5; color:#3A3F4B;"><strong style="color:#8A5A12;">{UI.inBuild.split(':')[0]}:</strong>{brandify(UI.inBuild.slice(UI.inBuild.indexOf(':') + 1))}</p>}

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
                  {errorKeys.length > 1 && (
                    <div class="rs-summary" role="alert">
                      <p>{UI.stepError}</p>
                      <ul>{errorKeys.map((k) => <li><a href={`#q-${k}`}>{errorLabel(k)}</a></li>)}</ul>
                    </div>
                  )}
                  {step < CONSENT_STEP && (
                    <div class="rs-stack">
                      {this.renderStepIntro(step)}
                      {inst.items.filter((it) => it.step === step).map((it) => this.renderQuestion(it))}
                    </div>
                  )}
                  {step === CONSENT_STEP && this.renderConsentStep()}
                  {step === REVIEW_STEP && this.renderReview()}
                </Fragment>
              )}

              {s.submitted && (
                <div class="rs-done" role="status">
                  <div class="rs-done-tick" aria-hidden="true">✓</div>
                  <h2 class="rs-done-h">{UI.doneTitle}</h2>
                  <p>{UI.doneBody}</p>
                  <div class="rs-ref">{s.refId}</div>
                  <div class="rs-done-actions">
                    <button type="button" class="rs-link" onClick={() => this.copyRef()}>{s.copied ? UI.copied : UI.copy}</button>
                    <button type="button" class="rs-link" onClick={() => this.saveRefFile()}>{UI.download}</button>
                  </div>
                  <ul class="rs-done-next">{UI.doneNext.map((t) => <li>{t}</li>)}</ul>
                  <a class="rs-btn rs-btn--ink rs-btn--link" href="/report-bias/status/">{UI.statusLink} →</a>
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
          {!s.submitted && step === 1 && <RegistryPulse variant={this.props.channel === 'app' ? 'app' : undefined} />}
          <p class="rs-foot">Already sent a report? Open it with your reference ID on the <a href="/report-bias/status/">Check your report</a> page, or see the <a href="/data-request/">Data request (DSAR)</a> page.</p>
        </section>
      </div>
    );
  }
}
