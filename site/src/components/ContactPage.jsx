// Interactive island recreated from design reference pages/Contact.dc.html.
// The class mirrors the reference's Component (state + renderVals); markup is unchanged.
import { on } from '../lib/features.js';
import { Component, Fragment } from 'preact';
import msgs from '../content/system-messages.json';
import { API_BASE, apiEnabled, apiPost } from '../lib/api.js';
import { Brand } from './Brand.jsx';
// Sends to the aipolicy API (../api) when PUBLIC_API_BASE is set; otherwise front-end only, as in the reference.

export default class ContactPage extends Component {
  state = { contactSent: false };
  // A link from a database page says what the message is about (?topic=incident-map&case=IM-…): the message field then
  // starts with one line naming the database and the case, so the visitor does not have to look the number up.
  // The line is only ever written into an empty field (or over the shorter line this code wrote itself).
  componentDidMount() {
    let q; try { q = new URLSearchParams(location.search); } catch { return; }
    // From the Advisory page (?topic=advisory): preselect "Advisory" (admin Enquiries files it under Advisory).
    // From the AI Accountability Index (?topic=index-challenge&j=XX): "Challenge a score" (logged in admin Research → Index; Phase 6).
    if (q.get('topic') === 'index-challenge' && on('accountabilityIndex')) { const sel = document.getElementById('c-5'); if (sel && !sel.value) sel.value = 'Challenge a score (AI Accountability Index)'; const j = String(q.get('j') ?? '').toUpperCase(); const c = document.getElementById('c-4'); if (c && !c.value && /^([A-Z]{2}|EU|US-[A-Z]{2})$/.test(j)) c.value = j; return; }
    if (q.get('topic') === 'advisory') { const sel = document.getElementById('c-5'); if (sel && !sel.value) sel.value = 'Advisory (analysis, reports, briefings)'; return; }
    if (q.get('topic') !== 'incident-map') return;
    const P = msgs.contactPrefill, id = String(q.get('case') ?? '').toUpperCase();
    const put = (line, over) => { const f = document.getElementById('c-6'); if (f && (!f.value || f.value === over)) { f.value = line; } return line; };
    if (!/^IM-[0-9A-F]{6,8}$/.test(id)) { put(`${P.incidentMap}\n\n`); return; }
    const first = put(`${P.incidentCase.replace('{id}', id)}\n\n`);
    if (!apiEnabled) return;
    fetch(`${API_BASE}/v1/incidents/cases/${encodeURIComponent(id)}`, { credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { const t = (d?.case ?? d?.item ?? d)?.title; if (t) put(`${P.incidentCaseTitle.replace('{id}', id).replace('{title}', String(t).replace(/\s+/g, ' ').slice(0, 200))}\n\n`, first); })
      .catch(() => { /* the line without the title stays */ });
  }
  renderVals() {
    // (newsletter sign-up lives in the shared Footer)
    return { contactSent: this.state.contactSent, contactNotSent: !this.state.contactSent, submitContact: (e) => this.submit(e), sending: !!this.state.sending, sendError: this.state.sendError || '' };
  }

  async submit(e) {
    e.preventDefault();
    if (!apiEnabled) { this.setState({ contactSent: true }); return; } // front-end only, as in the reference
    if (this.state.sending) return;
    const fd = new FormData(e.currentTarget);
    const body = Object.fromEntries(['name', 'email', 'organisation', 'country', 'interest', 'message']
      .map((k) => [k, String(fd.get(k) || '').trim()]).filter(([, val]) => val));
    this.setState({ sending: true, sendError: '' });
    const res = await apiPost('/v1/contact', body);
    if (res.ok) this.setState({ sending: false, contactSent: true });
    else this.setState({ sending: false, sendError: res.status === 429 ? msgs.errors.rateLimited : res.status === 0 ? msgs.errors.offline : msgs.errors.generic });
  }

  render() {
    const v = this.renderVals();

    return (
<Fragment>
<div>{" "}
  

  

  <section style="max-width:var(--page-max); box-sizing:border-box; margin:0 auto; padding:56px 32px 40px; display:grid; grid-template-columns:repeat(auto-fit, minmax(min(300px, 100%), 1fr)); gap:64px;">{" "}
    <div>{" "}
      <div style="font-size:0.8125rem; font-weight:700; letter-spacing:0.14em; text-transform:uppercase; color:#B23B2E; margin-bottom:22px;">Contact</div>{" "}
      <h1 style="font-family:'Sora', sans-serif; font-weight:700; letter-spacing:-0.01em; font-size:clamp(30px,4vw,42px); line-height:1.1; margin:0 0 24px;">Let's talk.</h1>{" "}
      <p style="font-size:0.96875rem; line-height:1.6; color:#4A4F5C; margin:0 0 40px; text-wrap:pretty;">Advisory enquiries, research collaborations, regulatory intelligence, registry support — or guidance after an AI decision affected you. Confidential by default. We read every message and reply as soon as we can — reports of harm come first.</p>{" "}

      <div style="display:flex; flex-direction:column; gap:24px; margin-bottom:36px;">{" "}
        <div>{" "}
          <div style="font-size:0.78125rem; font-weight:700; text-transform:uppercase; letter-spacing:0.08em; color:#4A4F5C; margin-bottom:6px;">Email</div>{" "}
          <a href="mailto:info@aipolicy.ai" style="font-size:1rem; font-weight:600;">info@aipolicy.ai</a>{" "}
        </div>{" "}
        <div>{" "}
          <div style="font-size:0.78125rem; font-weight:700; text-transform:uppercase; letter-spacing:0.08em; color:#4A4F5C; margin-bottom:6px;">Swiss office</div>{" "}
          <div style="font-size:1rem;">Bern, Switzerland</div>{" "}
        </div>{" "}
      </div>{" "}

      {on('biasReporting') && <div style="border:1px solid #DCD6C8; background:#EFEAE0; padding:24px;">{" "}
        <div style="font-size:0.875rem; font-weight:700; margin-bottom:8px;">Anonymous reporting</div>{" "}
        <a href="/report-bias/" style="display:inline-block; font-size:0.9375rem; font-weight:700; margin-bottom:8px;">Report AI bias →</a>{" "}
        <p style="font-size:0.90625rem; color:#4A4F5C; margin:0;">Anonymous by default — for affected individuals, employees and whistleblowers.</p>{" "}
      </div>}{" "}
    </div>{" "}

    {(v.contactSent) && (<Fragment>{" "}
      <div role="status" style="border:1px solid #B23B2E; border-left:4px solid #B23B2E; padding:32px 36px; background:#EFEAE0;">{" "}
        <div style="font-size:0.75rem; font-weight:700; letter-spacing:0.1em; text-transform:uppercase; color:#B23B2E; margin-bottom:10px;">Message received</div>{" "}
        <h2 style="font-family:'Sora', sans-serif; font-weight:700; letter-spacing:-0.01em; font-size:1.375rem; margin:0 0 10px;">Thank you — your message is with us.</h2>{" "}
        <p style="font-size:0.96875rem; line-height:1.6; color:#4A4F5C; margin:0 0 14px;">We read every message and reply as soon as we can — reports of harm come first. Enquiries are routed to the relevant arm of <Brand />. If your matter is urgent, or you would rather not use a web form, write to us directly.</p>{" "}
        <a href="mailto:info@aipolicy.ai" style="font-size:0.90625rem; font-weight:700;">info@aipolicy.ai</a>{" "}
      </div>{" "}
    </Fragment>)}{" "}
    {(v.contactNotSent) && (<Fragment>{" "}
    <form class="contact-form" style="border:1px solid #DCD6C8; padding:40px; display:flex; flex-direction:column; gap:18px; background:#EFEAE0;" onSubmit={v.submitContact}>{" "}
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(min(180px, 100%), 1fr)); gap:18px;">{" "}
        <div>{" "}
          <label for="c-1" style="font-size:0.8125rem; font-weight:600; display:block; margin-bottom:6px;">Full name{" "}<span aria-hidden="true" style="color:#B23B2E;">*</span></label>{" "}
          <input id="c-1" type="text" name="name" autocomplete="name" required={true} aria-required="true" style="width:100%; box-sizing:border-box; font-family:'Sora'; font-size:0.9375rem; padding:13px; border:1px solid #DCD6C8;" />{" "}
        </div>{" "}
        <div>{" "}
          <label for="c-2" style="font-size:0.8125rem; font-weight:600; display:block; margin-bottom:6px;">Email address{" "}<span aria-hidden="true" style="color:#B23B2E;">*</span></label>{" "}
          <input id="c-2" type="email" name="email" autocomplete="email" required={true} aria-required="true" style="width:100%; box-sizing:border-box; font-family:'Sora'; font-size:0.9375rem; padding:13px; border:1px solid #DCD6C8;" />{" "}
        </div>{" "}
      </div>{" "}
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(min(180px, 100%), 1fr)); gap:18px;">{" "}
        <div>{" "}
          <label for="c-3" style="font-size:0.8125rem; font-weight:600; display:block; margin-bottom:6px;">Organisation{" "}<span style="font-weight:400; color:#4A4F5C;">(optional)</span></label>{" "}
          <input id="c-3" type="text" name="organisation" autocomplete="organization" style="width:100%; box-sizing:border-box; font-family:'Sora'; font-size:0.9375rem; padding:13px; border:1px solid #DCD6C8;" />{" "}
        </div>{" "}
        <div>{" "}
          <label for="c-4" style="font-size:0.8125rem; font-weight:600; display:block; margin-bottom:6px;">Country</label>{" "}
          <input id="c-4" type="text" name="country" autocomplete="country-name" style="width:100%; box-sizing:border-box; font-family:'Sora'; font-size:0.9375rem; padding:13px; border:1px solid #DCD6C8;" />{" "}
        </div>{" "}
      </div>{" "}
      <div>{" "}
        <label for="c-5" style="font-size:0.8125rem; font-weight:600; display:block; margin-bottom:6px;">I'm interested in</label>{" "}
        <select id="c-5" name="interest" style="width:100%; box-sizing:border-box; font-family:'Sora'; font-size:0.9375rem; padding:13px; border:1px solid #DCD6C8; background:#EFEAE0;">{" "}
          <option value="">Select a service…</option>{" "}
          <option>Advisory (analysis, reports, briefings)</option>{" "}
          <option>Research collaboration</option>{" "}
          <option>Intelligence Hub access</option>{" "}
          <option>Registry / data licensing</option>{" "}
          <option>Media or speaking</option>{" "}
          {on('accountabilityIndex') && <option>Challenge a score (AI Accountability Index)</option>}{" "}
          <option>Something else</option>{" "}
        </select>{" "}
      </div>{" "}
      <div>{" "}
        <label for="c-6" style="font-size:0.8125rem; font-weight:600; display:block; margin-bottom:6px;">Message</label>{" "}
        <textarea id="c-6" rows="5" name="message" style="width:100%; box-sizing:border-box; font-family:'Sora'; font-size:0.9375rem; padding:13px; border:1px solid #DCD6C8; resize:vertical;"></textarea>{" "}
      </div>{" "}
      {v.sendError && <p role="alert" style="font-size:0.90625rem; color:#B23B2E; margin:0;">{v.sendError}</p>}
        <button type="submit" disabled={v.sending} aria-busy={v.sending} style="font-family:'Sora'; font-size:0.9375rem; font-weight:700; padding:16px; background:#161A22; color:#F6F3EC; border:none; cursor:pointer; margin-top:8px;">{v.sending ? msgs.submitting : 'Send message'}</button>{" "}
      <p style="font-size:0.8125rem; color:#4A4F5C; line-height:1.5; margin:0;">By submitting, you agree to our processing of this enquiry under GDPR &amp; nDSG. Messages go to{" "}<a href="mailto:info@aipolicy.ai" style="font-size:0.78125rem;">info@aipolicy.ai</a>{" "}— you can write there directly instead.</p>{" "}
    </form>{" "}
    </Fragment>)}{" "}
  </section>{" "}

  
</div>
</Fragment>
    );
  }
}
