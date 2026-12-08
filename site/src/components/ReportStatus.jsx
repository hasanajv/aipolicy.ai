// Check your report: the reporter opens their report with the reference ID (claim code), sees its stage,
// reads and writes messages, and can go to deletion. The code is held in memory only, never stored.
import { Component } from 'preact';
import t from '../content/report-status.json';
import msgs from '../content/system-messages.json';
import { apiEnabled, apiPost } from '../lib/api.js';
import '../styles/survey.css';
import { Brand, brandify } from './Brand.jsx';

const STAGE = { received: 1, in_review: 2, published: 3, held: 2, merged: 3, declined: 3 };
const day = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const when = (d) => new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default class ReportStatus extends Component {
  state = { code: '', busy: false, error: '', report: null, reply: '', sending: false, sent: false };

  async open(e) {
    e?.preventDefault();
    const code = this.state.code.trim();
    if (!code) return;
    if (!apiEnabled) return this.setState({ error: t.notConnected });
    this.setState({ busy: true, error: '' });
    const r = await apiPost('/v1/reports/lookup', { claimCode: code });
    if (r.ok) this.setState({ busy: false, report: r.data }, () => document.getElementById('st-h')?.focus());
    else this.setState({ busy: false, error: r.status === 404 ? t.notFound : r.status === 429 ? msgs.errors.rateLimited : r.status === 0 ? msgs.errors.offline : msgs.errors.generic });
  }

  async send(e) {
    e.preventDefault();
    const body = this.state.reply.trim();
    if (!body || this.state.sending) return;
    this.setState({ sending: true, sent: false, error: '' });
    const r = await apiPost('/v1/reports/messages', { claimCode: this.state.code.trim(), body });
    if (!r.ok) return this.setState({ sending: false, error: r.status === 429 ? msgs.errors.rateLimited : msgs.errors.generic });
    this.setState({ reply: '' });
    const again = await apiPost('/v1/reports/lookup', { claimCode: this.state.code.trim() });
    this.setState({ sending: false, sent: true, report: again.ok ? again.data : this.state.report });
  }

  close() { this.setState({ code: '', report: null, reply: '', sent: false, error: '' }); }

  render() {
    const s = this.state, r = s.report;
    const st = r && (t.status[r.status] ?? t.status.in_review);
    const stage = r ? (r.status === 'published' || r.status === 'merged' || r.status === 'declined' ? 4 : STAGE[r.status] ?? 2) : 0;
    return (
      <div class="rs">
        <section class="rs-back"><a href="/registry/">← About the <Brand /> Bias Registry</a></section>
        <section class="rs-wrap">
          <div class="rs-card">
            <div class="rs-eyebrow" style="margin-bottom:8px">{brandify(t.eyebrow)}</div>
            <h1 class="rs-h1">{t.title}</h1>
            {!r && (
              <form class="rs-stack" onSubmit={(e) => this.open(e)} noValidate>
                <p class="rs-lede" style="margin:0">{t.intro}</p>
                <div class="rs-q">
                  <label for="st-code" class="rs-label">{t.label}</label>
                  <input id="st-code" type="text" class="rs-field" style="font-family:'SF Mono','Roboto Mono',monospace; letter-spacing:.03em" autocomplete="off" spellcheck={false}
                    placeholder={t.placeholder} value={s.code} aria-invalid={s.error ? 'true' : undefined} aria-describedby={`st-note${s.error ? ' st-err' : ''}`}
                    onInput={(e) => this.setState({ code: e.target.value, error: '' })} />
                  <p id="st-note" class="rs-note">{t.privacy}</p>
                  {s.error && <p id="st-err" class="rs-error" role="alert">{s.error}</p>}
                </div>
                <div><button type="submit" class="rs-btn rs-btn--ink" disabled={s.busy} aria-busy={s.busy ? 'true' : undefined}>{s.busy ? t.opening : t.open}</button></div>
              </form>
            )}
            {r && (
              <div>
                <h2 id="st-h" tabIndex={-1} class="visually-hidden">{r.reference}: {st.label}</h2>
                <div class="st-status">
                  <span class="st-pill">{st.label}</span>
                  <span style="font-size:0.8125rem; color:var(--muted)">{r.reference} · {t.submitted} {day(r.submittedOn)}</span>
                </div>
                <ol class="st-steps" aria-label="Progress">
                  {t.stages.map((label, i) => <li class={i < stage ? 'is-done' : ''} aria-current={i + 1 === stage ? 'step' : undefined}>{label}</li>)}
                </ol>
                <p style="font-size:0.9375rem; line-height:1.6; margin:0 0 30px">{st.text}</p>

                <h2 class="rs-label" style="font-size:1.0625rem; margin:0 0 14px">{t.messagesTitle}</h2>
                {r.messages.length === 0 && <p class="st-empty">{t.noMessages}</p>}
                <div class="st-thread">
                  {r.messages.map((m) => <div class={`st-msg${m.from === 'you' ? ' st-msg--you' : ''}`}>{m.body}<small>{m.from === 'you' ? t.fromYou : t.fromUs} · {when(m.sentAt)}</small></div>)}
                </div>
                <form class="rs-q" onSubmit={(e) => this.send(e)} noValidate>
                  <label for="st-reply" class="rs-label">{t.replyLabel}</label>
                  <textarea id="st-reply" class="rs-field" rows={4} maxLength={5000} value={s.reply} aria-describedby="st-reply-note"
                    onInput={(e) => this.setState({ reply: e.target.value, sent: false })}></textarea>
                  <p id="st-reply-note" class="rs-note">{t.replyHint}</p>
                  {s.error && <p class="rs-error" role="alert">{s.error}</p>}
                  {s.sent && <p class="rs-note" role="status">{t.sent}</p>}
                  <div><button type="submit" class="rs-btn rs-btn--ink" disabled={s.sending || !s.reply.trim()}>{s.sending ? t.sending : t.send}</button></div>
                </form>
                <div class="st-danger">
                  <h2 class="rs-label" style="font-size:0.9375rem; margin:0 0 6px">{t.deleteTitle}</h2>
                  <p class="rs-note" style="margin:0 0 14px">{t.deleteText}</p>
                  <div style="display:flex; gap:12px; flex-wrap:wrap">
                    <a class="rs-btn rs-btn--link" href="/registry/delete/">{t.deleteLink}</a>
                    <button type="button" class="rs-btn rs-btn--ghost" onClick={() => this.close()}>{t.close}</button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    );
  }
}
