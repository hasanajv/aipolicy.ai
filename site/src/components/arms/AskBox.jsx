// The Ask aipolicy box (Phase 5; owner's placement of 30 Nov 2026; docs/RESEARCH-ASSISTANT.md §8). On the Research page
// (arm="research", also the app's Research tab, which renders the same page) it IS the chat; on the Databases,
// Observatories and Analysis pages the same box opens the chat on its own page with the question (/ask/?ask=…); since 1 Dec 2026 the chat lives at /ask/.
// Ask aipolicy is for paying subscribers only and in build (CLAUDE.md rule 4). Access is checked on the SERVER for every
// question (POST /v1/research-assistant/answer: 401 signed out, 403 subscription_required); what this box shows from
// GET /access is cosmetic. Everyone else sees the box, the example questions and "Subscribe to ask" (to /pricing/,
// Phase 6) — the question typed is then not sent anywhere. While AI is off the answer is the evidence-only mode: the
// published records found for the question, with their links, dates ("undated") and evidence classes.
// Wording: content/arms/five-arms.json `ask` (DRAFT, docs/WORDING-PACK-ASK.md).
// Layout (owner request, 1 Dec 2026): a mini chat window. A non-subscriber can type and press Send; the question is
// shown as their message and the reply bubble explains that answers are for subscribers, with Subscribe, Sign in and
// the free guided page. The question is never sent to the server in that case.
import { useEffect, useRef, useState } from 'preact/hooks';
import F from '../../content/arms/five-arms.json';
import { brandify } from '../Brand.jsx';
import { API_BASE, apiEnabled } from '../../lib/api.js';
import { isSignedIn, onAccountChange, readerToken } from '../../lib/account.js';
import { pricingListed } from '../../lib/features.js';

const A = F.ask;
// Usability review 1 Dec 2026, fix 8: while no plans are on sale (lib/features.js pricingListed: subscriptions off, or
// a pre-launch build with five-arms.json pricing.listed false) nobody can subscribe, so the box says that no plan is
// on sale and offers the free guided page instead of "Subscribe to ask",
// the sign-in line and a link to the unlisted /pricing/ page.
const PLANS = pricingListed(F.pricing?.listed);
const W = A.answer;
const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? `{${k}}`));
const usd = (n) => `US$${Number(n ?? 0).toFixed(2)}`;
const BASE = '/v1/research-assistant';

async function call(path, { method = 'GET', body } = {}) {
  if (!apiEnabled) return { ok: false, status: 0, data: null };
  const token = readerToken();
  try {
    const res = await fetch(`${API_BASE}${BASE}${path}`, {
      method, credentials: 'omit', referrerPolicy: 'no-referrer',
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    let data = null; try { data = await res.json(); } catch {}
    return { ok: res.ok, status: res.status, data };
  } catch { return { ok: false, status: 0, data: null }; }
}

function Record({ r }) {
  return (
    <li class="ask__rec" data-key={r.key}>
      <a href={r.url}>{r.title}</a>
      <span class="ask__meta">{[r.country, r.dated ? r.date : W.undated, `${W.evidenceClass}: ${r.evidence_class_label ?? W.notClassified}`].filter(Boolean).join(' · ')}</span>
      <code class="ask__key">[{r.id}] {r.key}</code>
    </li>
  );
}

function Answer({ a }) {
  const u = a.understood ?? {};
  const read = [
    u.jurisdictions?.length && `${W.jurisdictions}: ${u.jurisdictions.map((j) => j.name).join(', ')}`,
    u.regions?.length && `${W.regions}: ${u.regions.map((r) => r.term).join(', ')}`,
    (u.years?.from != null || u.years?.to != null) && `${W.years}: ${u.years.from ?? '…'}–${u.years.to ?? '…'}`,
    u.binding != null && `${W.binding}: ${u.binding ? W.bindingTrue : W.bindingFalse}`,
    u.words?.length && `${W.words}: ${u.words.join(' ')}`,
  ].filter(Boolean);
  const byId = new Map((a.evidence ?? []).map((r) => [r.id, r]));
  const ai = a.mode === 'ai';
  const list = ai ? a.sources : a.evidence;
  return (
    <div class="ask__answer" aria-live="polite" data-ask-mode={a.mode}>
      <h3 class="ask__answer-title">{ai ? W.aiTitle : W.evidenceOnlyTitle}</h3>
      <p class="ask__note">{ai ? W.aiNote : W.evidenceOnlyNote}</p>
      {!!read.length && <p class="ask__read"><strong>{W.readAs}:</strong> {read.join(' · ')}</p>}
      {a.understood?.words_relaxed && <p class="ask__note">{W.wordsRelaxed}</p>}
      {ai && !!a.statements?.length && <ul class="ask__statements">{a.statements.map((s) => <li data-kind={s.kind}><strong>{W.kinds[s.kind]}:</strong> {s.text}{' '}
        {s.cites.map((c) => <a class="ask__cite" href={byId.get(c)?.url}>[{c}]</a>)}</li>)}</ul>}
      {ai && !!a.limits?.length && <><h4 class="ask__ex-title">{W.limits}</h4><ul class="ask__statements">{a.limits.map((l) => <li>{l}</li>)}</ul></>}
      {a.empty === 'no_match' && <p class="ask__text">{W.noMatch}</p>}
      {a.empty === 'no_records_published' && <p class="ask__text">{W.noRecordsPublished}</p>}
      {!!list?.length && <>{ai && <h4 class="ask__ex-title">{W.sources}</h4>}<ol class="ask__recs">{list.map((r) => <Record r={r} />)}</ol></>}
      {!!a.counts?.matching && <p class="ask__note">{fill(W.shown, { shown: a.counts.shown, n: a.counts.matching })}{' '}
        {a.counts.undated_included ? fill(W.undatedIncluded, { n: a.counts.undated_included }) : ''}{' '}
        {a.counts.binding_not_recorded ? fill(W.bindingUnknown, { n: a.counts.binding_not_recorded }) : ''}</p>}
      <p class="ask__note">{W.absence}</p>
    </div>
  );
}

export default function AskBox({ arm = 'research', id = 'ask' }) {
  const C = A.chat;
  const [q, setQ] = useState('');
  const [access, setAccess] = useState(null);           // GET /access (cosmetic)
  const [busy, setBusy] = useState(false);
  const [msgs, setMsgs] = useState([]);                 // { role: 'user' | 'bot', kind?, text?, data? }
  const [history, setHistory] = useState([]);
  const examples = A.examples[arm] ?? A.examples.research;
  const inputId = `${id}-q`;
  const isChat = arm === 'research';
  const entitled = !!access?.entitled;
  const logRef = useRef(null);

  const loadAccess = async () => {
    if (!apiEnabled || !isSignedIn()) return { signed_in: false, entitled: false };
    const r = await call('/access');
    return r.ok && r.data ? r.data : { signed_in: isSignedIn(), entitled: false };
  };
  const push = (...m) => setMsgs((list) => [...list, ...m]);
  useEffect(() => { const el = logRef.current; if (el) el.scrollTop = el.scrollHeight; }, [msgs, busy]);

  async function ask(question) {
    setBusy(true);
    const r = await call('/answer', { method: 'POST', body: { question, ...(history.length ? { history } : {}) } });
    setBusy(false);
    if (r.status === 200 || (r.status === 429 && r.data?.error === 'allowance_exhausted')) {
      push({ role: 'bot', kind: 'answer', data: r.data, text: r.data?.error ? A.errors.allowance_exhausted : '' });
      setHistory((h) => [...h, question].slice(-9));
      loadAccess().then(setAccess);
      return;
    }
    const code = r.data?.error;
    if (r.status === 401 || r.status === 403) { push({ role: 'bot', kind: 'gate', text: question }); loadAccess().then(setAccess); return; }
    push({ role: 'bot', kind: 'error', text: A.errors[code] ?? A.errors.unavailable });
  }

  function send(text) {
    const question = (text ?? q).trim();
    if (question.length < 8 || busy) return;
    setQ('');
    push({ role: 'user', text: question });
    if (!entitled) { push({ role: 'bot', kind: 'gate', text: question }); return; }      // nothing leaves the browser
    if (!isChat) { push({ role: 'bot', kind: 'note', text: C.redirect }); location.href = `/ask/?ask=${encodeURIComponent(question)}`; return; }
    ask(question);
  }

  useEffect(() => {
    let live = true;
    const refresh = () => loadAccess().then((a) => live && setAccess(a));
    refresh();
    const off = onAccountChange(refresh);
    if (isChat) { const pre = new URLSearchParams(location.search).get('ask'); if (pre) setQ(pre.slice(0, 500)); }
    return () => { live = false; off(); };
  }, []);
  // A subscriber who arrived with a question from another page: ask it once access is known.
  useEffect(() => {
    if (!isChat || !entitled || msgs.length || busy) return;
    const pre = new URLSearchParams(location.search).get('ask');
    if (pre && pre.trim().length >= 8) send(pre.slice(0, 500));
  }, [entitled]);

  const signInFor = (question) => `/auth/?next=${encodeURIComponent(`/ask/?ask=${encodeURIComponent(question)}`)}`;
  const onKey = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } };

  return (
    <section class="ask" id={id} aria-labelledby={`${id}-h`} data-ask-box={arm} data-ask-access={access ? (entitled ? 'entitled' : access.signed_in ? 'signed-in' : 'signed-out') : 'loading'}>
      <header class="ask__head">
        <span class="ask__avatar" aria-hidden="true">a</span>
        <div class="ask__who">
          <h2 class="ask__title" id={`${id}-h`}>{brandify(A.kicker)} <span class="arm-badge">{A.badge}</span></h2>
          <p class="ask__status">{C.status}</p>
        </div>
        {!entitled && <span class="ask__lock"><svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5Zm-3 8V7a3 3 0 0 1 6 0v3H9Z"/></svg>{C.lock}</span>}
      </header>

      <div class="ask__log" ref={logRef} role="log" aria-live="polite" aria-label={A.kicker}>
        <div class="ask__msg ask__msg--bot"><p class="ask__bubble">{brandify(A.text)}</p></div>
        {!msgs.length && <div class="ask__suggest">
          <p class="ask__ex-title" id={`${id}-ex`}>{C.tryAsking}</p>
          <ul class="ask__examples" aria-labelledby={`${id}-ex`}>
            {examples.map((x) => <li><button type="button" class="ask__example" onClick={() => send(x)}>{x}</button></li>)}
          </ul>
        </div>}
        {msgs.map((m) => m.role === 'user'
          ? <div class="ask__msg ask__msg--user"><p class="ask__bubble">{m.text}</p></div>
          : <div class={`ask__msg ask__msg--bot ask__msg--${m.kind}`}>
              {m.kind === 'gate' && <div class="ask__bubble ask__gate">
                <p class="ask__gate-title">{brandify(PLANS ? C.gateTitle : C.gateTitleInBuild)}</p>
                <p>{brandify(PLANS ? C.gateText : C.gateTextInBuild)}</p>
                {PLANS ? <>
                  <div class="ask__actions">
                    <a class="ask__submit" href={A.subscribeHref}>{A.submit}</a>
                    {!access?.signed_in && <a class="ask__ghost" href={signInFor(m.text)}>{A.signIn}</a>}
                  </div>
                  <p class="ask__note">{C.gateFree} <a class="ask__link" href={A.href}>{A.guidedLink}</a></p>
                </> : <>
                  <p class="ask__note">{C.gateFreeInBuild}</p>
                  <div class="ask__actions"><a class="ask__submit" href={A.href}>{A.guidedLink}</a></div>
                </>}
              </div>}
              {m.kind === 'answer' && <div class="ask__bubble ask__bubble--wide">{m.text && <p class="ask__error" role="alert">{m.text}</p>}<Answer a={m.data} /></div>}
              {(m.kind === 'error' || m.kind === 'note') && <p class="ask__bubble">{m.text}</p>}
            </div>)}
        {busy && <div class="ask__msg ask__msg--bot"><p class="ask__bubble ask__typing">{A.asking}</p></div>}
      </div>

      <form class="ask__composer" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <label class="ask__label" for={inputId}>{A.label}</label>
        <textarea class="ask__input" id={inputId} rows={1} maxLength={500} value={q} onInput={(e) => setQ(e.currentTarget.value)} onKeyDown={onKey} placeholder={C.placeholder} autocomplete="off" />
        <button type="submit" class="ask__send" disabled={busy || q.trim().length < 8} aria-label={C.send}>
          <span>{C.send}</span><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3.4 20.4 21.9 12 3.4 3.6 3.4 10.1 16.6 12 3.4 13.9Z"/></svg>
        </button>
      </form>
      <div class="ask__foot">
        {entitled && access.allowance && <span>{fill(A.allowance, { used: usd(access.allowance.used_usd), total: usd(access.allowance.per_user_usd) })}</span>}
        {entitled && isChat && msgs.length > 0 && <button type="button" class="ask__link ask__linkbtn" onClick={() => { setHistory([]); setMsgs([]); setQ(''); }}>{A.newConversation}</button>}
        {!entitled && !msgs.some((m) => m.kind === 'gate') && <span>{brandify(PLANS ? A.note : A.noteInBuild)} <a class="ask__link" href={A.href}>{A.guidedLink}</a></span>}
      </div>
    </section>
  );
}
