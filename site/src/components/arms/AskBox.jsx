// The Ask aipolicy box (Phase 5; owner's placement of 30 Nov 2026; docs/RESEARCH-ASSISTANT.md §8). On the Research page
// (arm="research", also the app's Research tab, which renders the same page) it IS the chat; on the Databases,
// Observatories and Analysis pages the same box opens the chat on the Research page with the question (/research/?ask=…#ask).
// Ask aipolicy is for paying subscribers only and in build (CLAUDE.md rule 4). Access is checked on the SERVER for every
// question (POST /v1/research-assistant/answer: 401 signed out, 403 subscription_required); what this box shows from
// GET /access is cosmetic. Everyone else sees the box, the example questions and "Subscribe to ask" (to /pricing/,
// Phase 6) — the question typed is then not sent anywhere. While AI is off the answer is the evidence-only mode: the
// published records found for the question, with their links, dates ("undated") and evidence classes.
// Wording: content/arms/five-arms.json `ask` (DRAFT, docs/WORDING-PACK-ASK.md).
import { useEffect, useState } from 'preact/hooks';
import F from '../../content/arms/five-arms.json';
import { brandify } from '../Brand.jsx';
import { API_BASE, apiEnabled } from '../../lib/api.js';
import { isSignedIn, onAccountChange, readerToken } from '../../lib/account.js';

const A = F.ask;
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
  const [q, setQ] = useState('');
  const [access, setAccess] = useState(null);           // GET /access (cosmetic)
  const [busy, setBusy] = useState(false), [answer, setAnswer] = useState(null), [err, setErr] = useState('');
  const [history, setHistory] = useState([]);
  const examples = A.examples[arm] ?? A.examples.research;
  const inputId = `${id}-q`;
  const isChat = arm === 'research';
  const entitled = !!access?.entitled;

  const loadAccess = async () => {
    if (!apiEnabled || !isSignedIn()) return { signed_in: false, entitled: false };
    const r = await call('/access');
    return r.ok && r.data ? r.data : { signed_in: isSignedIn(), entitled: false };
  };

  async function ask(text) {
    const question = (text ?? q).trim();
    if (question.length < 8) return;
    setQ(question); setBusy(true); setErr('');
    const r = await call('/answer', { method: 'POST', body: { question, ...(history.length ? { history } : {}) } });
    setBusy(false);
    if (r.status === 200 || (r.status === 429 && r.data?.error === 'allowance_exhausted')) {
      if (r.data?.error) setErr(A.errors.allowance_exhausted);
      setAnswer(r.data);
      setHistory((h) => [...h, question].slice(-9));
      loadAccess().then(setAccess);
      return;
    }
    const code = r.data?.error;
    setErr(A.errors[code] ?? A.errors[r.status === 401 ? 'unauthorized' : r.status === 403 ? 'subscription_required' : 'unavailable']);
  }

  useEffect(() => {
    let live = true;
    const refresh = () => loadAccess().then((a) => live && setAccess(a));
    refresh();
    const off = onAccountChange(refresh);
    // A question passed from the box of another arm (/research/?ask=…#ask).
    if (isChat) {
      const pre = new URLSearchParams(location.search).get('ask');
      if (pre) setQ(pre.slice(0, 500));
    }
    return () => { live = false; off(); };
  }, []);
  // A subscriber who arrived with a question from another arm: ask it once access is known.
  useEffect(() => {
    if (!isChat || !entitled || answer || busy) return;
    const pre = new URLSearchParams(location.search).get('ask');
    if (pre && pre.trim().length >= 8) ask(pre.slice(0, 500));
  }, [entitled]);

  function submit(e) {
    e.preventDefault();
    if (!entitled) { location.href = A.subscribeHref; return; }
    if (!isChat) { location.href = `/research/?ask=${encodeURIComponent(q.trim())}#ask`; return; }
    ask();
  }

  return (
    <section class="ask" id={id} aria-labelledby={`${id}-h`} data-ask-box={arm} data-ask-access={access ? (entitled ? 'entitled' : access.signed_in ? 'signed-in' : 'signed-out') : 'loading'}>
      <div>
        <p class="ask__kicker">{brandify(A.kicker)} <span class="arm-badge">{A.badge}</span></p>
        <h2 class="ask__title" id={`${id}-h`}>{brandify(A.title)}</h2>
        <p class="ask__text">{brandify(A.text)}</p>
        {entitled && access.allowance && <p class="ask__note">{fill(A.allowance, { used: usd(access.allowance.used_usd), total: usd(access.allowance.per_user_usd) })}</p>}
      </div>
      <form class="ask__form" action={entitled ? undefined : A.subscribeHref} method="get" onSubmit={submit}>
        <label class="ask__label" for={inputId}>{A.label}</label>
        <div class="ask__row">
          <input class="ask__input" id={inputId} type="text" maxLength={500} value={q} onInput={(e) => setQ(e.currentTarget.value)} placeholder={A.placeholder} autocomplete="off" />
          <button type="submit" class="ask__submit" disabled={busy}>{busy ? A.asking : entitled ? (isChat ? A.ask : A.openInResearch) : A.submit}</button>
        </div>
        <p class="ask__ex-title" id={`${id}-ex`}>{A.examplesTitle}</p>
        <ul class="ask__examples" aria-labelledby={`${id}-ex`}>
          {examples.map((x) => <li><button type="button" class="ask__example" onClick={() => { setQ(x); document.getElementById(inputId)?.focus(); }}>{x}</button></li>)}
        </ul>
        {!entitled && <p class="ask__note">{brandify(A.note)} <a class="ask__link" href={A.href}>{A.guidedLink}</a>{!access?.signed_in && <> · <a class="ask__link" href={A.signInHref}>{A.signIn}</a></>}</p>}
        {entitled && isChat && history.length > 0 && <p class="ask__note"><button type="button" class="ask__example" onClick={() => { setHistory([]); setAnswer(null); setErr(''); setQ(''); }}>{A.newConversation}</button></p>}
      </form>
      {(err || answer) && <div class="ask__result">
        {err && <p class="ask__error" role="alert">{err}</p>}
        {answer && <Answer a={answer} />}
      </div>}
    </section>
  );
}
