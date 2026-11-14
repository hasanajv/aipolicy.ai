// Interactive island recreated from design reference pages/ReportBias.dc.html.
// The class mirrors the reference's Component (state + renderVals); markup is unchanged.
import { Component, Fragment } from 'preact';
import rb from '../content/report-bias.json';
import msgs from '../content/system-messages.json';
import { apiEnabled, apiPost } from '../lib/api.js';
// Submits to the aipolicy API (../api) when PUBLIC_API_BASE is set: the API stores the report encrypted
// and returns the reference ID (claim code). Without it the form is front-end only, as in the reference.

const COUNTRIES = rb.countries, DECISION_OUTCOMES = rb.decisionOutcomes, TIMING_OPTIONS = rb.timingOptions,
  ROLE_OPTIONS = rb.roleOptions, AGE_OPTIONS = rb.ageOptions, GENDER_OPTIONS = rb.genderOptions,
  REACH_OPTIONS = rb.reachOptions, HUMAN_REVIEW_OPTIONS = rb.humanReviewOptions, AI_INVOLVEMENT = rb.aiInvolvement,
  BIAS_BASIS = rb.biasBasis, EVIDENCE = rb.evidence, DESIRED_OUTCOMES = rb.desiredOutcomes,
  SEVERITY_LEVELS = rb.severityLevels, CONFIDENCE_LEVELS = rb.confidenceLevels, STEP_TITLES = rb.stepTitles;
const TOTAL_STEPS = STEP_TITLES.length;

export default class ReportBiasForm extends Component {
  state = {
    step: 1,
    submitted: false,
    f: {
      sector: '', decisionOutcome: '', country: '', timing: TIMING_OPTIONS[0],
      role: ROLE_OPTIONS[0], age: AGE_OPTIONS[0], gender: GENDER_OPTIONS[0],
      org: '', system: '', link: '', peopleAffected: REACH_OPTIONS[0], humanReview: HUMAN_REVIEW_OPTIONS[0],
      story: '', additionalNotes: '', anonymous: true, wantHelp: false,
      consentResearch: false, consentPublish: false, consentContact: false,
    },
    aiChoice: null,
    confidenceChoice: null,
    biasSet: {},
    evidenceSet: {},
    desiredOutcomeSet: {},
    severityChoice: null,
    refId: '',
  };

  componentDidMount() {
    try {
      const raw = localStorage.getItem('aipolicy_report_draft');
      if (raw) {
        const d = JSON.parse(raw);
        if (d && d.f) this.setState({
          f: Object.assign({}, this.state.f, d.f), step: d.step || 1, hasDraft: true,
          // Choice answers live outside f; restore them too (previously lost on reload).
          aiChoice: d.aiChoice ?? null, confidenceChoice: d.confidenceChoice ?? null, severityChoice: d.severityChoice ?? null,
          biasSet: d.biasSet || {}, evidenceSet: d.evidenceSet || {}, desiredOutcomeSet: d.desiredOutcomeSet || {},
        });
      }
    } catch (err) {}
  }

  componentDidUpdate(_, prev) {
    // Move focus to the step indicator when the step changes, so keyboard and screen-reader users start at the top.
    if (prev && prev.step !== this.state.step && !this.state.submitted) document.getElementById('rb-step')?.focus();
    if (this.state.submitted) return;
    const { f, step, aiChoice, confidenceChoice, severityChoice, biasSet, evidenceSet, desiredOutcomeSet } = this.state;
    try {
      localStorage.setItem('aipolicy_report_draft', JSON.stringify({ f, step, aiChoice, confidenceChoice, severityChoice, biasSet, evidenceSet, desiredOutcomeSet }));
    } catch (err) {}
  }

  renderVals() {
    const step = this.state.step;
    const s = this.state;

    const aiInvolvementOptions = AI_INVOLVEMENT.map((label, i) => ({
      label, checked: s.aiChoice === i, bg: s.aiChoice === i ? '#EDE8DB' : '#FFFFFF', borderColor: s.aiChoice === i ? '#161A22' : '#DCD6C8',
      onSelect: () => this.setState({ aiChoice: i }),
    }));
    const biasBasisOptions = BIAS_BASIS.map(label => {
      const active = !!s.biasSet[label];
      return {
        label, bg: active ? '#161A22' : '#FFFFFF', color: active ? '#F6F3EC' : '#161A22', borderColor: active ? '#161A22' : '#DCD6C8',
        toggle: () => this.setState(st => ({ biasSet: { ...st.biasSet, [label]: !st.biasSet[label] } })),
      };
    });
    const evidenceOptions = EVIDENCE.map(label => {
      const active = !!s.evidenceSet[label];
      return {
        label, bg: active ? '#161A22' : '#FFFFFF', color: active ? '#F6F3EC' : '#161A22', borderColor: active ? '#161A22' : '#DCD6C8',
        toggle: () => this.setState(st => ({ evidenceSet: { ...st.evidenceSet, [label]: !st.evidenceSet[label] } })),
      };
    });
    const desiredOutcomeOptions = DESIRED_OUTCOMES.map(label => {
      const active = !!s.desiredOutcomeSet[label];
      return {
        label, bg: active ? '#161A22' : '#FFFFFF', color: active ? '#F6F3EC' : '#161A22', borderColor: active ? '#161A22' : '#DCD6C8',
        toggle: () => this.setState(st => ({ desiredOutcomeSet: { ...st.desiredOutcomeSet, [label]: !st.desiredOutcomeSet[label] } })),
      };
    });
    const confidenceOptions = CONFIDENCE_LEVELS.map((label, i) => ({
      label, bg: s.confidenceChoice === i ? '#161A22' : '#FFFFFF', color: s.confidenceChoice === i ? '#F6F3EC' : '#161A22', borderColor: s.confidenceChoice === i ? '#161A22' : '#DCD6C8',
      onSelect: () => this.setState({ confidenceChoice: i }),
    }));
    const severityOptions = SEVERITY_LEVELS.map((lvl, i) => ({
      ...lvl, bg: s.severityChoice === i ? '#161A22' : '#FFFFFF', color: s.severityChoice === i ? '#F6F3EC' : '#161A22', borderColor: s.severityChoice === i ? '#161A22' : '#DCD6C8',
      onSelect: () => this.setState({ severityChoice: i }),
    }));

    const stepValid = {
      1: !!(s.f.sector && s.f.decisionOutcome && s.f.country),
      2: s.aiChoice !== null,
      3: true,
      4: true,
      5: Object.values(s.biasSet).some(Boolean) && s.severityChoice !== null,
      6: true,
      7: !!(s.f.story && s.f.story.trim()),
      8: true,
    }[step];

    const mk = (key) => (e) => this.setState(st => ({ f: { ...st.f, [key]: e.target.value } }));

    return {
      f: s.f,
      stepNum: step, totalSteps: TOTAL_STEPS, stepTitle: STEP_TITLES[step - 1],
      progressPct: Math.round((step / TOTAL_STEPS) * 100),
      isStep1: step === 1, isStep2: step === 2, isStep3: step === 3, isStep4: step === 4,
      isStep5: step === 5, isStep6: step === 6, isStep7: step === 7, isStep8: step === 8,
      isSubmitted: s.submitted,
      showNav: !s.submitted,
      notLastStep: step < TOTAL_STEPS,
      stepValid,
      nextOpacity: stepValid ? 1 : 0.4,
      stepValidDisabled: !stepValid,
      validationMsg: stepValid ? '' : ({
        1: 'Please select a sector, outcome and country to continue.',
        2: 'Please tell us how you know AI was involved to continue.',
        5: 'Please select at least one basis and rate the severity to continue.',
        7: 'Please describe what happened to continue.',
      }[step] || ''),
      backOpacity: step === 1 ? 0.4 : 1,
      referenceId: s.refId,
      countries: COUNTRIES, decisionOutcomes: DECISION_OUTCOMES, timingOptions: TIMING_OPTIONS,
      roleOptions: ROLE_OPTIONS, ageOptions: AGE_OPTIONS, genderOptions: GENDER_OPTIONS,
      reachOptions: REACH_OPTIONS, humanReviewOptions: HUMAN_REVIEW_OPTIONS,
      aiInvolvementOptions, biasBasisOptions, evidenceOptions, desiredOutcomeOptions, confidenceOptions, severityOptions,
      helpNoChecked: !s.f.wantHelp,
      setSector: mk('sector'), setDecisionOutcome: mk('decisionOutcome'), setCountry: mk('country'), setTiming: mk('timing'),
      setRole: mk('role'), setAge: mk('age'), setGender: mk('gender'),
      setOrg: mk('org'), setSystem: mk('system'), setLink: mk('link'),
      setPeopleAffected: mk('peopleAffected'), setHumanReview: mk('humanReview'),
      setStory: mk('story'), setAdditionalNotes: mk('additionalNotes'),
      clearDraft: () => { try { localStorage.removeItem('aipolicy_report_draft'); } catch (err) {} window.location.reload(); },
      toggleAnon: () => this.setState(st => ({ f: { ...st.f, anonymous: !st.f.anonymous } })),
      setHelpNo: () => this.setState(st => ({ f: { ...st.f, wantHelp: false } })),
      setHelpYes: () => this.setState(st => ({ f: { ...st.f, wantHelp: true } })),
      toggleConsentResearch: () => this.setState(st => ({ f: { ...st.f, consentResearch: !st.f.consentResearch } })),
      toggleConsentPublish: () => this.setState(st => ({ f: { ...st.f, consentPublish: !st.f.consentPublish } })),
      toggleConsentContact: () => this.setState(st => ({ f: { ...st.f, consentContact: !st.f.consentContact } })),
      goNext: () => {
        if (!stepValid) return;
        this.setState(st => ({ step: Math.min(TOTAL_STEPS, st.step + 1) }));
        window.scrollTo(0, 0);
      },
      goBack: () => { this.setState(st => ({ step: Math.max(1, st.step - 1) })); window.scrollTo(0, 0); },
      submitReport: () => this.submit(),
      submitting: !!s.submitting,
      submitError: s.submitError || '',
      noopSubmit: (e) => e.preventDefault(),
    };
  }

  // Builds the API payload from the form state (labels, not indexes, so stored data is self-describing).
  payload() {
    const s = this.state, f = s.f;
    const picked = (set) => Object.keys(set).filter((k) => set[k]);
    return {
      sector: f.sector, decisionOutcome: f.decisionOutcome, country: f.country, timing: f.timing,
      aiInvolvement: AI_INVOLVEMENT[s.aiChoice], confidence: s.confidenceChoice === null ? undefined : CONFIDENCE_LEVELS[s.confidenceChoice],
      role: f.role, age: f.age, gender: f.gender, org: f.org || undefined, system: f.system || undefined, link: f.link || undefined,
      peopleAffected: f.peopleAffected, humanReview: f.humanReview,
      biasBasis: picked(s.biasSet), severity: s.severityChoice + 1, evidence: picked(s.evidenceSet), desiredOutcomes: picked(s.desiredOutcomeSet),
      story: f.story, additionalNotes: f.additionalNotes || undefined,
      wantHelp: f.wantHelp, consentResearch: f.consentResearch, consentPublish: f.consentPublish, consentContact: f.consentContact,
    };
  }

  async submit() {
    if (this.state.submitting) return;
    const clearDraft = () => { try { localStorage.removeItem('aipolicy_report_draft'); } catch (err) {} };
    if (!apiEnabled) {
      // Front-end only (no backend connected): mirrors the design reference.
      // TODO(backend): see internal/Backend Readiness Spec.
      const ref = 'aipolicy-' + Math.random().toString(36).slice(2, 6).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
      clearDraft();
      this.setState({ submitted: true, refId: ref });
      return;
    }
    this.setState({ submitting: true, submitError: '' });
    if (!this._idem) this._idem = crypto.randomUUID();
    const res = await apiPost('/v1/reports', this.payload(), { headers: { 'Idempotency-Key': this._idem } });
    if (res.ok && res.data && res.data.referenceId) {
      clearDraft();
      this.setState({ submitting: false, submitted: true, refId: res.data.referenceId });
      window.scrollTo(0, 0);
    } else {
      const e = msgs.errors;
      this.setState({ submitting: false, submitError: res.status === 429 ? e.rateLimited : res.status === 0 ? e.offline : e.generic });
    }
  }

  render() {
    const v = this.renderVals();

    return (
<Fragment>
<div>{" "}
  

  

  <section style="max-width:880px; margin:0 auto; padding:64px 32px 24px;">{" "}
    <a href="/registry/" style="text-decoration:none; font-size:13.5px; font-weight:700; color:#B23B2E;">← About the aipolicy Registry</a>{" "}
  </section>{" "}

  <section style="max-width:880px; margin:0 auto; padding:8px 32px 120px;">{" "}
    <div style="border:1px solid #DCD6C8; background:#EFEAE0; padding:clamp(24px,6vw,48px);">{" "}
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:20px; flex-wrap:wrap; margin-bottom:8px;">{" "}
        <div style="font-size:13px; font-weight:700; letter-spacing:0.1em; text-transform:uppercase; color:#B23B2E;">aipolicy Registry</div>{" "}
        <div style="display:flex; gap:16px; flex-wrap:wrap; font-size:12.5px; color:#4A4F5C;">{" "}
          <span style="display:flex; align-items:center; gap:6px;"><svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="#4A4F5C" stroke-width="1.7" aria-hidden="true"><rect x="4" y="9" width="12" height="8.5" rx="1"></rect><path d="M7 9V6.5a3 3 0 0 1 6 0V9"></path></svg>Anonymous by default</span><span style="display:flex; align-items:center; gap:6px;"><svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="#4A4F5C" stroke-width="1.7" aria-hidden="true"><circle cx="10" cy="10" r="7.5"></circle><path d="M2.5 10h15M10 2.5c2.2 2.2 2.2 12.8 0 15M10 2.5c-2.2 2.2-2.2 12.8 0 15"></path></svg>EU-hosted · GDPR &amp; FADP</span>{" "}
        </div>{" "}
      </div>{" "}
      <h1 style="font-family:'Sora', sans-serif; font-weight:700; letter-spacing:-0.01em; font-size:32px; margin:0 0 12px;">Report an AI bias or unfair treatment</h1>{" "}
      <p style="font-size:15px; color:#4A4F5C; line-height:1.6; margin:0 0 32px;">Something automated decided about you, and it felt wrong? Tell us. You can stay completely anonymous. Most people finish in about 3 minutes — fields marked * are the only ones you must answer.</p>{" "}

      <div style="margin-bottom:8px; display:flex; justify-content:space-between; align-items:baseline;">{" "}
        <span id="rb-step" tabIndex={-1} aria-live="polite" style="font-size:12.5px; font-weight:700; letter-spacing:0.06em; text-transform:uppercase; color:#4A4F5C;">Step{" "}{v.stepNum}{" "}of{" "}{v.totalSteps}</span>{" "}
        <span style="font-size:12.5px; color:#4A4F5C;">{v.stepTitle}</span>{" "}
      </div>{" "}
      <div style="height:4px; background:#EDE8DB; margin-bottom:36px;">{" "}
        <div style={`height:100%; background:#B23B2E; width:${v.progressPct ?? ""}%; transition:width 0.25s ease;`}></div>{" "}
      </div>{" "}

      <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; border:1px solid #DCD6C8; background:#EFEAE0; padding:9px 13px; margin-bottom:22px;">{" "}
        <span style="font-size:12px; line-height:1.45; color:#4A4F5C;">Your answers are saved in this browser only, so you can close the tab and come back. Nothing is sent until you submit.</span>{" "}
        <button type="button" onClick={v.clearDraft} style="font-family:'Sora'; font-size:12px; font-weight:700; color:#B23B2E; background:none; border:1px solid #DCD6C8; padding:6px 12px; cursor:pointer; white-space:nowrap;">Clear saved draft</button>{" "}
      </div>{" "}

      <form onSubmit={v.noopSubmit}>{" "}
        {(v.isStep1) && (<Fragment>{" "}
          <div style="display:flex; flex-direction:column; gap:20px;">{" "}
            <div>{" "}
              <label for="r-1" style="font-size:14px; font-weight:700; display:block; margin-bottom:8px;">Which sector did this happen in? *</label>{" "}
              <select id="r-1" value={v.f?.sector} onChange={v.setSector} style="width:100%; box-sizing:border-box; font-family:'Sora'; font-size:15px; padding:13px; border:1px solid #DCD6C8; background:#EFEAE0;">{" "}
                <option value="">— Select —</option>{" "}
                <option>Hiring &amp; HR / Recruitment</option>{" "}
                <option>Workplace performance / scoring</option>{" "}
                <option>Credit &amp; lending</option>{" "}
                <option>Insurance (health, auto, life)</option>{" "}
                <option>Healthcare — diagnosis / triage</option>{" "}
                <option>Justice / sentencing / pre-trial</option>{" "}
                <option>Policing / predictive policing</option>{" "}
                <option>Immigration / visa / border</option>{" "}
                <option>Education — admissions / grading</option>{" "}
                <option>Welfare / tax / public services</option>{" "}
                <option>Housing / rental / tenant screening</option>{" "}
                <option>Facial recognition / biometrics</option>{" "}
                <option>Advertising / content moderation</option>{" "}
                <option>Generative AI — chatbot / image / voice</option>{" "}
                <option>Other</option>{" "}
              </select>{" "}
            </div>{" "}
            <div>{" "}
              <label for="r-2" style="font-size:14px; font-weight:700; display:block; margin-bottom:8px;">What happened as a result? *</label>{" "}
              <select id="r-2" value={v.f?.decisionOutcome} onChange={v.setDecisionOutcome} style="width:100%; box-sizing:border-box; font-family:'Sora'; font-size:15px; padding:13px; border:1px solid #DCD6C8; background:#EFEAE0;">{" "}
                <option value="">— Select —</option>{" "}
                {(v.decisionOutcomes ?? []).map((d, $index) => (<Fragment key={$index}>{" "}
                  <option>{d}</option>{" "}
                </Fragment>))}{" "}
              </select>{" "}
            </div>{" "}
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(min(200px, 100%), 1fr)); gap:16px;">{" "}
              <div>{" "}
                <label for="r-3" style="font-size:14px; font-weight:700; display:block; margin-bottom:8px;">Country where it happened *</label>{" "}
                <select id="r-3" value={v.f?.country} onChange={v.setCountry} style="width:100%; box-sizing:border-box; font-family:'Sora'; font-size:15px; padding:13px; border:1px solid #DCD6C8; background:#EFEAE0;">{" "}
                  <option value="">— Select —</option>{" "}
                  {(v.countries ?? []).map((co, $index) => (<Fragment key={$index}>{" "}
                    <option>{co}</option>{" "}
                  </Fragment>))}{" "}
                  <option>Other / not listed</option>{" "}
                  <option>Prefer not to say</option>{" "}
                </select>{" "}
              </div>{" "}
              <div>{" "}
                <label for="r-4" style="font-size:14px; font-weight:700; display:block; margin-bottom:8px;">When did this happen?</label>{" "}
                <select id="r-4" value={v.f?.timing} onChange={v.setTiming} style="width:100%; box-sizing:border-box; font-family:'Sora'; font-size:15px; padding:13px; border:1px solid #DCD6C8; background:#EFEAE0;">{" "}
                  {(v.timingOptions ?? []).map((t, $index) => (<Fragment key={$index}>{" "}
                    <option>{t}</option>{" "}
                  </Fragment>))}{" "}
                </select>{" "}
              </div>{" "}
            </div>{" "}
            <p style="font-size:12px; color:#4A4F5C; margin:0;">Country is used only in aggregate, to map where AI harms concentrate. "Prefer not to say" is a valid answer.</p>{" "}
          </div>{" "}
        </Fragment>)}{" "}

        {(v.isStep2) && (<Fragment>{" "}
          <div style="display:flex; flex-direction:column; gap:20px;">{" "}
            <div>{" "}
              <div id="r-5" style="font-size:14px; font-weight:700; display:block; margin-bottom:8px;">How do you know AI or automation was involved? *</div>{" "}
              <div role="group" aria-labelledby="r-5" style="display:flex; flex-direction:column; gap:8px;">{" "}
                {(v.aiInvolvementOptions ?? []).map((opt, $index) => (<Fragment key={$index}>{" "}
                  <label style={`display:flex; align-items:flex-start; gap:10px; font-size:14.5px; color:#3A3F4B; border:1px solid ${opt?.borderColor ?? ""}; padding:12px 14px; cursor:pointer; background:${opt?.bg ?? ""};`}>{" "}
                    <input type="radio" name="ai_involvement" checked={opt?.checked} onChange={opt?.onSelect} style="margin-top:2px;" />{" "}{opt?.label}{" "}</label>{" "}
                </Fragment>))}{" "}
              </div>{" "}
            </div>{" "}
            <div>{" "}
              <div id="r-6" style="font-size:14px; font-weight:700; display:block; margin-bottom:8px;">How confident are you that AI or automation was involved?{" "}<span style="font-weight:400; color:#4A4F5C;">(optional)</span></div>{" "}
              <div role="group" aria-labelledby="r-6" style="display:flex; gap:8px; flex-wrap:wrap;">{" "}
                {(v.confidenceOptions ?? []).map((c, $index) => (<Fragment key={$index}>{" "}
                  <button type="button" aria-pressed={c?.bg === '#161A22'} onClick={c?.onSelect} style={`flex:1 1 84px; font-family:'Sora'; font-size:12.5px; font-weight:700; padding:12px 6px; text-align:center; border:1px solid ${c?.borderColor ?? ""}; background:${c?.bg ?? ""}; color:${c?.color ?? ""}; cursor:pointer;`}>{c?.label}</button>{" "}
                </Fragment>))}{" "}
              </div>{" "}
            </div>{" "}
          </div>{" "}
        </Fragment>)}{" "}

        {(v.isStep3) && (<Fragment>{" "}
          <div style="display:flex; flex-direction:column; gap:20px;">{" "}
            <p style="font-size:14.5px; color:#4A4F5C; margin:0;">All optional. These three questions are the only way we can see which groups are affected most by AI bias — they never appear in your public report.</p>{" "}
            <div>{" "}
              <label for="r-7" style="font-size:14px; font-weight:700; display:block; margin-bottom:8px;">Your role in this report</label>{" "}
              <div id="r-7-note" style="display:flex; align-items:flex-start; gap:9px; border-left:3px solid #B23B2E; background:#EFEAE0; padding:10px 13px; margin-bottom:10px;">{" "}
                <span aria-hidden="true" style="color:#B23B2E; font-weight:700; font-size:13px; line-height:1.45;">!</span>{" "}
                <span style="font-size:12.5px; line-height:1.5; color:#3A3F4B;">If you are reporting your own employer: filing here does{" "}<strong>not</strong>{" "}give you whistleblower protection under EU Directive 2019/1937 or national law, and aipolicy is not a designated reporting channel. Consider seeking legal advice first — we can point you to a partner.</span>{" "}
              </div>{" "}
              <select id="r-7" aria-describedby="r-7-note" value={v.f?.role} onChange={v.setRole} style="width:100%; box-sizing:border-box; font-family:'Sora'; font-size:15px; padding:13px; border:1px solid #DCD6C8; background:#EFEAE0;">{" "}
                {(v.roleOptions ?? []).map((r, $index) => (<Fragment key={$index}>{" "}
                  <option>{r}</option>{" "}
                </Fragment>))}{" "}
              </select>{" "}
            </div>{" "}
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(min(160px, 100%), 1fr)); gap:16px;">{" "}
              <div>{" "}
                <label for="r-8" style="font-size:14px; font-weight:700; display:block; margin-bottom:8px;">Your age</label>{" "}
                <select id="r-8" value={v.f?.age} onChange={v.setAge} style="width:100%; box-sizing:border-box; font-family:'Sora'; font-size:15px; padding:13px; border:1px solid #DCD6C8; background:#EFEAE0;">{" "}
                  {(v.ageOptions ?? []).map((a, $index) => (<Fragment key={$index}>{" "}
                    <option>{a}</option>{" "}
                  </Fragment>))}{" "}
                </select>{" "}
              </div>{" "}
              <div>{" "}
                <label for="r-9" style="font-size:14px; font-weight:700; display:block; margin-bottom:8px;">Your gender</label>{" "}
                <select id="r-9" value={v.f?.gender} onChange={v.setGender} style="width:100%; box-sizing:border-box; font-family:'Sora'; font-size:15px; padding:13px; border:1px solid #DCD6C8; background:#EFEAE0;">{" "}
                  {(v.genderOptions ?? []).map((g, $index) => (<Fragment key={$index}>{" "}
                    <option>{g}</option>{" "}
                  </Fragment>))}{" "}
                </select>{" "}
              </div>{" "}
            </div>{" "}
          </div>{" "}
        </Fragment>)}{" "}

        {(v.isStep4) && (<Fragment>{" "}
          <div style="display:flex; flex-direction:column; gap:20px;">{" "}
            <p style="font-size:14.5px; color:#4A4F5C; margin:0;">Optional — skip anything you don't know.</p>{" "}
            <div>{" "}
              <label for="r-10" style="font-size:14px; font-weight:700; display:block; margin-bottom:8px;">Company or organisation</label>{" "}
              <input id="r-10" type="text" value={v.f?.org} onInput={v.setOrg} style="width:100%; box-sizing:border-box; font-family:'Sora'; font-size:15px; padding:13px; border:1px solid #DCD6C8;" />{" "}
            </div>{" "}
            <div>{" "}
              <label for="r-11" style="font-size:14px; font-weight:700; display:block; margin-bottom:8px;">App or system name</label>{" "}
              <input id="r-11" type="text" value={v.f?.system} onInput={v.setSystem} style="width:100%; box-sizing:border-box; font-family:'Sora'; font-size:15px; padding:13px; border:1px solid #DCD6C8;" />{" "}
            </div>{" "}
            <div>{" "}
              <label for="r-12" style="font-size:14px; font-weight:700; display:block; margin-bottom:8px;">Link to the platform, app or page</label>{" "}
              <input id="r-12" type="text" value={v.f?.link} onInput={v.setLink} style="width:100%; box-sizing:border-box; font-family:'Sora'; font-size:15px; padding:13px; border:1px solid #DCD6C8;" />{" "}
            </div>{" "}
          </div>{" "}
        </Fragment>)}{" "}

        {(v.isStep5) && (<Fragment>{" "}
          <div style="display:flex; flex-direction:column; gap:20px;">{" "}
            <div>{" "}
              <div id="r-13" style="font-size:14px; font-weight:700; display:block; margin-bottom:8px;">What do you think this was about? *{" "}<span style="font-weight:400; color:#4A4F5C;">(select all that apply)</span></div>{" "}
              <div role="group" aria-labelledby="r-13" style="display:flex; flex-wrap:wrap; gap:10px;">{" "}
                {(v.biasBasisOptions ?? []).map((b, $index) => (<Fragment key={$index}>{" "}
                  <button type="button" aria-pressed={b?.bg === '#161A22'} onClick={b?.toggle} style={`font-family:'Sora'; font-size:13.5px; padding:9px 16px; border-radius:20px; border:1px solid ${b?.borderColor ?? ""}; background:${b?.bg ?? ""}; color:${b?.color ?? ""}; cursor:pointer;`}>{b?.label}</button>{" "}
                </Fragment>))}{" "}
              </div>{" "}
            </div>{" "}
            <div>{" "}
              <div id="r-14" style="font-size:14px; font-weight:700; display:block; margin-bottom:10px;">How severe was the impact on you? *{" "}<span style="font-weight:400; color:#4A4F5C;">(1 = minor, 5 = life-altering)</span></div>{" "}
              <div role="group" aria-labelledby="r-14" style="display:flex; gap:8px; flex-wrap:wrap;">{" "}
                {(v.severityOptions ?? []).map((sv, $index) => (<Fragment key={$index}>{" "}
                  <button type="button" aria-pressed={sv?.bg === '#161A22'} onClick={sv?.onSelect} style={`flex:1 1 84px; font-family:'Sora'; padding:14px 4px; text-align:center; border:1px solid ${sv?.borderColor ?? ""}; background:${sv?.bg ?? ""}; color:${sv?.color ?? ""}; cursor:pointer; display:flex; flex-direction:column; gap:4px;`}>{" "}
                    <span style="font-weight:800; font-size:16px;">{sv?.n}</span>{" "}
                    <span style="font-size:10px; line-height:1.2;">{sv?.label}</span>{" "}
                  </button>{" "}
                </Fragment>))}{" "}
              </div>{" "}
            </div>{" "}
            <div>{" "}
              <label for="r-15" style="font-size:14px; font-weight:700; display:block; margin-bottom:8px;">Roughly how many others do you think were affected?</label>{" "}
              <select id="r-15" value={v.f?.peopleAffected} onChange={v.setPeopleAffected} style="width:100%; box-sizing:border-box; font-family:'Sora'; font-size:15px; padding:13px; border:1px solid #DCD6C8; background:#EFEAE0;">{" "}
                {(v.reachOptions ?? []).map((rc, $index) => (<Fragment key={$index}>{" "}
                  <option>{rc}</option>{" "}
                </Fragment>))}{" "}
              </select>{" "}
            </div>{" "}
          </div>{" "}
        </Fragment>)}{" "}

        {(v.isStep6) && (<Fragment>{" "}
          <div style="display:flex; flex-direction:column; gap:20px;">{" "}
            <div>{" "}
              <label for="r-16" style="font-size:14px; font-weight:700; display:block; margin-bottom:8px;">Was human review available?</label>{" "}
              <select id="r-16" value={v.f?.humanReview} onChange={v.setHumanReview} style="width:100%; box-sizing:border-box; font-family:'Sora'; font-size:15px; padding:13px; border:1px solid #DCD6C8; background:#EFEAE0;">{" "}
                {(v.humanReviewOptions ?? []).map((hr, $index) => (<Fragment key={$index}>{" "}
                  <option>{hr}</option>{" "}
                </Fragment>))}{" "}
              </select>{" "}
            </div>{" "}
            <div>{" "}
              <div id="r-17" style="font-size:14px; font-weight:700; display:block; margin-bottom:8px;">Evidence you have</div>{" "}
              <div role="group" aria-labelledby="r-17" style="display:flex; flex-wrap:wrap; gap:10px;">{" "}
                {(v.evidenceOptions ?? []).map((ev, $index) => (<Fragment key={$index}>{" "}
                  <button type="button" aria-pressed={ev?.bg === '#161A22'} onClick={ev?.toggle} style={`font-family:'Sora'; font-size:13.5px; padding:9px 16px; border-radius:20px; border:1px solid ${ev?.borderColor ?? ""}; background:${ev?.bg ?? ""}; color:${ev?.color ?? ""}; cursor:pointer;`}>{ev?.label}</button>{" "}
                </Fragment>))}{" "}
              </div>{" "}
            </div>{" "}
            <div>{" "}
              <div id="r-18" style="font-size:14px; font-weight:700; display:block; margin-bottom:8px;">What outcome would you want, if any?{" "}<span style="font-weight:400; color:#4A4F5C;">(select all that apply)</span></div>{" "}
              <div role="group" aria-labelledby="r-18" style="display:flex; flex-wrap:wrap; gap:10px;">{" "}
                {(v.desiredOutcomeOptions ?? []).map((o, $index) => (<Fragment key={$index}>{" "}
                  <button type="button" aria-pressed={o?.bg === '#161A22'} onClick={o?.toggle} style={`font-family:'Sora'; font-size:13.5px; padding:9px 16px; border-radius:20px; border:1px solid ${o?.borderColor ?? ""}; background:${o?.bg ?? ""}; color:${o?.color ?? ""}; cursor:pointer;`}>{o?.label}</button>{" "}
                </Fragment>))}{" "}
              </div>{" "}
            </div>{" "}
          </div>{" "}
        </Fragment>)}{" "}

        {(v.isStep7) && (<Fragment>{" "}
          <div style="display:flex; flex-direction:column; gap:20px;">{" "}
            <p style="font-size:14.5px; color:#4A4F5C; margin:0;">The most valuable part. No technical knowledge needed — just tell the story.</p>{" "}
            <div>{" "}
              <label for="r-19" style="font-size:14px; font-weight:700; display:block; margin-bottom:8px;">What happened? *</label>{" "}
              <textarea id="r-19" value={v.f?.story} onInput={v.setStory} placeholder="Start anywhere — what you applied for or used, what the system decided, and why it felt unfair. A few sentences is enough." rows="7" style="width:100%; box-sizing:border-box; font-family:'Sora'; font-size:15px; padding:14px; border:1px solid #DCD6C8; resize:vertical;"></textarea>{" "}
            </div>{" "}
            <div>{" "}
              <label for="r-20" style="font-size:14px; font-weight:700; display:block; margin-bottom:8px;">Anything else we should know? (optional)</label>{" "}
              <textarea id="r-20" value={v.f?.additionalNotes} onInput={v.setAdditionalNotes} rows="4" style="width:100%; box-sizing:border-box; font-family:'Sora'; font-size:15px; padding:14px; border:1px solid #DCD6C8; resize:vertical;"></textarea>{" "}
            </div>{" "}
          </div>{" "}
        </Fragment>)}{" "}

        {(v.isStep8) && (<Fragment>{" "}
          <div style="display:flex; flex-direction:column; gap:22px;">{" "}
            <div style="border:1px solid #DCD6C8; background:#EDE8DB; padding:18px 20px;">{" "}
              <label style="display:flex; align-items:flex-start; gap:10px; font-size:14.5px; font-weight:600; margin:0;">{" "}
                <input type="checkbox" checked={v.f?.anonymous} onChange={v.toggleAnon} style="margin-top:2px;" />{" "}
                Submit anonymously (recommended) — no name, no email. Uncheck only if you'd like us to follow up with you.{" "}
              </label>{" "}
            </div>{" "}
            <div>{" "}
              <div id="r-21" style="font-size:14px; font-weight:700; display:block; margin-bottom:8px;">Would you like help from aipolicy?</div>{" "}
              <div role="group" aria-labelledby="r-21" style="display:flex; flex-direction:column; gap:8px;">{" "}
                <label style="display:flex; align-items:center; gap:10px; font-size:14.5px; border:1px solid #DCD6C8; padding:12px 14px;"><input type="radio" name="help" checked={v.helpNoChecked} onChange={v.setHelpNo} />{" "}No — I just want to file the report</label>{" "}
                <label style="display:flex; align-items:center; gap:10px; font-size:14.5px; border:1px solid #DCD6C8; padding:12px 14px;"><input type="radio" name="help" checked={v.f?.wantHelp} onChange={v.setHelpYes} />{" "}Yes — contact me about assistance options</label>{" "}
              </div>{" "}
            </div>{" "}
            <div style="display:flex; flex-direction:column; gap:10px;">{" "}
              <label style="display:flex; align-items:flex-start; gap:10px; font-size:13.5px; color:#3A3F4B;"><input type="checkbox" checked={v.f?.consentResearch} onChange={v.toggleConsentResearch} style="margin-top:2px;" />{" "}aipolicy may store this report securely for research into AI bias and discrimination.</label>{" "}
              <label style="display:flex; align-items:flex-start; gap:10px; font-size:13.5px; color:#3A3F4B;"><input type="checkbox" checked={v.f?.consentPublish} onChange={v.toggleConsentPublish} style="margin-top:2px;" />{" "}aipolicy may publish an anonymised, aggregated summary in research, statistics or media. No identifying details, ever.</label>{" "}
              <label style="display:flex; align-items:flex-start; gap:10px; font-size:13.5px; color:#3A3F4B;"><input type="checkbox" checked={v.f?.consentContact} onChange={v.toggleConsentContact} style="margin-top:2px;" />{" "}aipolicy may contact me if a journalist, regulator or researcher is investigating a similar case (requires contact details).</label>{" "}
            </div>{" "}
            <p style="font-size:13px; color:#4A4F5C; margin:0;">On submit you'll receive a Reference ID. Save it — you can use it to ask us to delete your report at any time.</p>{" "}
          </div>{" "}
        </Fragment>)}{" "}

        {(v.isSubmitted) && (<Fragment>{" "}
          <div style="text-align:center; padding:48px 12px;">{" "}
            <div style="font-size:40px; margin-bottom:16px;">✓</div>{" "}
            <h3 style="font-family:'Sora', sans-serif; font-weight:700; letter-spacing:-0.01em; font-size:24px; margin:0 0 12px;">Report received. Thank you.</h3>{" "}
            <p style="font-size:15px; color:#4A4F5C; line-height:1.6; max-width:440px; margin:0 auto 20px;">Your reference ID is below — save it to request deletion at any time. No identifying details are attached unless you chose to share them.</p>{" "}
            <div style="display:inline-block; font-family:monospace; font-size:16px; font-weight:700; background:#EDE8DB; border:1px solid #DCD6C8; padding:12px 24px; letter-spacing:0.04em;">{v.referenceId}</div>{" "}
          </div>{" "}
        </Fragment>)}{" "}

        {(v.showNav) && (<Fragment>{" "}
          {(v.validationMsg) && (<Fragment>{" "}
            <p style="font-size:14px; color:#B23B2E; margin:16px 0 0; text-align:right;">{v.validationMsg}</p>{" "}
          </Fragment>)}{" "}
          {v.submitError && <p role="alert" style="font-size:14.5px; color:#B23B2E; margin:16px 0 0;">{v.submitError}</p>}
          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:16px; padding-top:28px; border-top:1px solid #DCD6C8;">{" "}
            <button type="button" onClick={v.goBack} disabled={v.isStep1} style={`font-family:'Sora'; font-size:14.5px; font-weight:700; padding:14px 22px; background:transparent; border:1px solid #DCD6C8; color:#161A22; cursor:pointer; opacity:${v.backOpacity ?? ""};`}>← Back</button>{" "}
            {(v.isStep8) && (<Fragment>{" "}
              <button type="button" onClick={v.submitReport} disabled={v.submitting} aria-busy={v.submitting} style="font-family:'Sora'; font-size:14.5px; font-weight:700; padding:14px 28px; background:#B23B2E; color:#F6F3EC; border:none; cursor:pointer;">{v.submitting ? msgs.submitting : 'Submit report'}</button>{" "}
            </Fragment>)}{" "}
            {(v.notLastStep) && (<Fragment>{" "}
              <button type="button" onClick={v.goNext} disabled={v.stepValidDisabled} style={`font-family:'Sora'; font-size:14.5px; font-weight:700; padding:14px 28px; background:#161A22; color:#F6F3EC; border:none; cursor:pointer; opacity:${v.nextOpacity ?? ""};`}>Next →</button>{" "}
            </Fragment>)}{" "}
          </div>{" "}
        </Fragment>)}{" "}
      </form>{" "}
    </div>{" "}
    <p style="text-align:center; font-size:14px; color:#4A4F5C; margin-top:20px;">Already submitted? Use your reference code to request deletion — see the{" "}<a href="/data-request/">Data request (DSAR)</a>{" "}page.</p>{" "}
  </section>{" "}

  
</div>
</Fragment>
    );
  }
}
