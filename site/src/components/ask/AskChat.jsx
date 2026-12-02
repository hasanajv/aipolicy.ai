// Ask aipolicy as a full chat (owner decision of 2 Dec 2026, docs/architecture/DECISIONS.md; docs/RESEARCH-ASSISTANT.md
// §8a). Layout of the common LLM chat apps: conversations on the left (a drawer on phones), the chat in the middle,
// the composer pinned at the bottom.
//
// Access is decided on the SERVER for every question (POST /v1/research-assistant/answer): paying subscribers, and ONE
// free question per free account (signed in by e-mail). What this page reads from GET /access is cosmetic: it decides
// which card to show before a question is sent, never whether one is answered.
//   signed out          the question stays in the browser; the "Sign in to ask your free question" card (e-mail link
//                       that returns to /ask/?ask=<question>)
//   free, unused        the question is sent; the server answers it in full or refuses (cap, AI off)
//   free, used          the question stays in the browser; the paywall card (plan and price from GET /v1/commerce/products)
//   AI switched off     non-subscribers: "Answers start when the service opens" (the free question stays unused);
//                       subscribers: the evidence-only answer of today (the matching published records)
// Nothing is ever invented here: answers are shown exactly as the API returns them, and no mock data ships.
//
// History: no conversation is stored on the server (privacy, docs/ACCOUNT-PRIVACY-NOTE.md). Conversations are kept in
// this browser's localStorage under a pseudonym of the account (GET /access history_key), so another account signed in
// on the same browser does not see them. Signed out: nothing is kept.
// Wording: content/ask-chat.json (DRAFT) and content/arms/five-arms.json `ask` (answers, errors).
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import T from '../../content/ask-chat.json';
import F from '../../content/arms/five-arms.json';
import { brandify } from '../Brand.jsx';
import { API_BASE, apiEnabled } from '../../lib/api.js';
import { isSignedIn, onAccountChange, readerToken, requestLink } from '../../lib/account.js';
import { pricingListed, plansOnSale } from '../../lib/features.js';

const A = F.ask;
const W = A.answer;
const PLANS = pricingListed(F.pricing?.listed);
// Plans on sale while the Pricing page is hidden (owner, 2 Dec 2026): the paywall and cap cards lead to the contact page.
const ON_SALE = plansOnSale(F.pricing?.listed);
const BUY = PLANS ? { href: T.paywall.subscribeHref, label: T.paywall.subscribe } : { href: T.paywall.contactHref, label: T.paywall.contact };
const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? `{${k}}`));
const BASE = '/v1/research-assistant';
const MIN = 8, MAX = 500, KEEP = 25;
const usd = (n) => `US$${Number(n ?? 0).toFixed(2)}`;
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

async function call(path, { method = 'GET', body, base = BASE } = {}) {
  if (!apiEnabled) return { ok: false, status: 0, data: null };
  const token = readerToken();
  try {
    const res = await fetch(`${API_BASE}${base}${path}`, {
      method, credentials: 'omit', referrerPolicy: 'no-referrer',
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    let data = null; try { data = await res.json(); } catch {}
    return { ok: res.ok, status: res.status, data };
  } catch { return { ok: false, status: 0, data: null }; }
}

// ---------------------------------------------------------------- history on this device (per account pseudonym)
const storeKey = (k) => `aipolicy_ask_chats:${k}`;
function loadChats(k) {
  if (!k) return [];
  try { const v = JSON.parse(localStorage.getItem(storeKey(k)) || '[]'); return Array.isArray(v) ? v.filter((c) => c && c.id && Array.isArray(c.msgs)) : []; } catch { return []; }
}
function saveChats(k, chats) {
  if (!k) return;
  // Only questions and answers are kept (never a sign-in, paywall or error card).
  const clean = chats.map((c) => ({ ...c, msgs: c.msgs.filter((m) => m.role === 'user' || m.kind === 'answer') })).filter((c) => c.msgs.length).slice(0, KEEP);
  try { localStorage.setItem(storeKey(k), JSON.stringify(clean)); }
  catch { try { localStorage.setItem(storeKey(k), JSON.stringify(clean.slice(0, 5))); } catch {} }
}

const money = (n) => { try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n); } catch { return `US$${n}`; } };
/** The plan that includes Ask aipolicy, from the published pricing data (cheapest monthly first). */
async function askPlan() {
  const r = await call('/products', { base: '/v1/commerce' });
  const list = (r.data?.products ?? []).filter((p) => p.purchase === 'checkout' && p.price && Number.isFinite(Number(p.price.amount_usd))
    && (p.entitlements ?? []).some((e) => e.key === 'ask_aipolicy'));
  list.sort((a, b) => (a.price.interval === 'month' ? 0 : 1) - (b.price.interval === 'month' ? 0 : 1) || Number(a.price.amount_usd) - Number(b.price.amount_usd));
  return list[0] ?? null;
}

// ---------------------------------------------------------------- icons
const Icon = {
  plus: <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M10 4v12M4 10h12" /></svg>,
  send: <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3.4 20.4 21.9 12 3.4 3.6v6.5L16.6 12 3.4 13.9Z" /></svg>,
  menu: <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 5h14M3 10h14M3 15h14" /></svg>,
  close: <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m5 5 10 10M15 5 5 15" /></svg>,
  copy: <svg width="15" height="15" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="7" y="7" width="10" height="10" rx="2" /><path d="M13 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" /></svg>,
  book: <svg width="15" height="15" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M3 4.5C5.5 3.5 8 3.8 10 5.2c2-1.4 4.5-1.7 7-.7v11c-2.5-1-5-.7-7 .7-2-1.4-4.5-1.7-7-.7Z" /><path d="M10 5.2v11" /></svg>,
  trash: <svg width="14" height="14" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 6h12M8 6V4h4v2M6 6l1 10h6l1-10" /></svg>,
};
// Owner, 2 Dec 2026: the avatar is the "ai" of the aipolicy logo (the "a" with its red line, the red diamond and the stem of the "i"),
// on the page's own background, not a dark tile.
const Avatar = () => <span class="ac-avatar" aria-hidden="true"><span class="ac-mark__a">a</span><span class="ac-mark__i"><span class="ac-mark__dot"></span><span class="ac-mark__bar"></span></span></span>;

// ---------------------------------------------------------------- one answer
function sourcesOf(a) { return (a.mode === 'ai' ? a.sources : a.evidence) ?? []; }
function answerText(a) {
  const src = sourcesOf(a);
  const num = new Map(src.map((r, i) => [r.id, i + 1]));
  const lines = a.mode === 'ai'
    ? (a.statements ?? []).map((s) => `${W.kinds[s.kind] ?? ''}: ${s.text} ${s.cites.map((c) => `[${num.get(c) ?? c}]`).join('')}`)
    : [W.evidenceOnlyTitle];
  return [...lines, '', `${T.sources}:`, ...src.map((r, i) => `[${i + 1}] ${r.title} — ${r.url}`)].join('\n');
}

function Answer({ a }) {
  const src = sourcesOf(a);
  const num = new Map(src.map((r, i) => [r.id, i + 1]));
  const ai = a.mode === 'ai';
  const [open, setOpen] = useState(!ai);
  const [copied, setCopied] = useState(false);
  const listId = useMemo(() => `ac-src-${uid()}`, []);
  const copy = async () => {
    try { await navigator.clipboard.writeText(answerText(a)); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch {}
  };
  const chip = (c) => {
    const n = num.get(c), r = src[n - 1];
    return r ? <a class="ac-cite" href={r.url} title={r.title} aria-label={fill(T.sourceChip, { n, title: r.title })}>{n}</a> : null;
  };
  return (
    <div class="ac-answer" data-ask-mode={a.mode}>
      {ai && !!a.statements?.length && <div class="ac-prose">{a.statements.map((s) => <p data-kind={s.kind}><span class="ac-kind">{W.kinds[s.kind]}</span> {s.text}{' '}{s.cites.map(chip)}</p>)}</div>}
      {!ai && <p class="ac-prose-lead"><strong>{W.evidenceOnlyTitle}.</strong> {W.evidenceOnlyNote}</p>}
      {ai && <p class="ac-note">{W.aiNote}</p>}
      {ai && !!a.limits?.length && <><p class="ac-h">{W.limits}</p><ul class="ac-limits">{a.limits.map((l) => <li>{l}</li>)}</ul></>}
      {a.empty === 'no_match' && <p>{W.noMatch}</p>}
      {a.empty === 'no_records_published' && <p>{W.noRecordsPublished}</p>}
      {!!src.length && <div class="ac-actions">
        <button type="button" class="ac-act" onClick={copy}>{Icon.copy}<span>{copied ? T.copied : T.copy}</span></button>
        <button type="button" class="ac-act" aria-expanded={open ? 'true' : 'false'} aria-controls={listId} onClick={() => setOpen(!open)}>{Icon.book}<span>{open ? T.hideSources : fill(T.showSources, { n: src.length })}</span></button>
        <span class="ac-sr" aria-live="polite">{copied ? T.copied : ''}</span>
      </div>}
      {!!src.length && <ol class="ac-sources" id={listId} hidden={!open}>{src.map((r, i) => (
        <li data-key={r.key}>
          <span class="ac-sources__n" aria-hidden="true">{i + 1}</span>
          <span><a href={r.url}>{r.title}</a>
            <span class="ac-meta">{[r.country, r.dated ? r.date : W.undated, `${W.evidenceClass}: ${r.evidence_class_label ?? W.notClassified}`].filter(Boolean).join(' · ')}</span></span>
        </li>))}</ol>}
      {!!a.counts?.matching && !ai && <p class="ac-note">{fill(W.shown, { shown: a.counts.shown, n: a.counts.matching })}</p>}
      <p class="ac-note">{W.absence}</p>
    </div>
  );
}

// ---------------------------------------------------------------- the cards that stand in for an answer
function SignInCard({ question }) {
  const [email, setEmail] = useState('');
  const [state, setState] = useState('idle');   // idle | sending | sent | failed
  const next = `/ask/?ask=${encodeURIComponent(question || '')}`;
  const submit = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setState('sending');
    const r = await requestLink(email.trim(), next);
    setState(r.ok ? 'sent' : 'failed');
  };
  return (
    <div class="ac-card" data-card="signin">
      <p class="ac-card__title">{T.signIn.title}</p>
      <p>{brandify(T.signIn.text)}</p>
      {state === 'sent' ? <p class="ac-card__ok" role="status">{T.signIn.sent}</p> : (
        <form class="ac-card__form" onSubmit={submit}>
          <label class="ac-sr" for="ac-email">{T.signIn.email}</label>
          <input id="ac-email" type="email" autocomplete="email" required placeholder={T.signIn.email} value={email} onInput={(e) => setEmail(e.currentTarget.value)} />
          <button type="submit" class="ac-btn" disabled={state === 'sending'}>{state === 'sending' ? T.signIn.sending : T.signIn.submit}</button>
        </form>
      )}
      {state === 'failed' && <p class="ac-card__err" role="alert">{T.signIn.failed}</p>}
      <p class="ac-note">{T.signIn.notSent}</p>
    </div>
  );
}
function PaywallCard({ plan, sent }) {
  if (!ON_SALE) return (
    <div class="ac-card" data-card="paywall">
      <p class="ac-card__title">{brandify(T.paywall.noPlanTitle)}</p>
      <p>{T.paywall.noPlanText}</p>
      <div class="ac-card__row"><a class="ac-btn" href={A.href}>{A.guidedLink}</a></div>
    </div>
  );
  const price = plan ? fill(T.paywall.plan, { name: plan.name, price: money(Number(plan.price.amount_usd)), interval: T.interval[plan.price.interval] ?? '' }) : null;
  return (
    <div class="ac-card" data-card="paywall">
      <p class="ac-card__title">{brandify(T.paywall.title)}</p>
      <p>{T.paywall.text}</p>
      {(price || PLANS) && <div class="ac-card__plan">{price ? <strong>{price}</strong> : <span>{T.paywall.planFallback}</span>}</div>}
      <div class="ac-card__row">
        <a class="ac-btn" href={BUY.href}>{BUY.label}</a>
        <a class="ac-btn ac-btn--line" href={A.href}>{A.guidedLink}</a>
      </div>
      <p class="ac-note">{T.paywall.guided}{sent ? '' : ` ${T.paywall.notSent}`}</p>
    </div>
  );
}
function CapCard() {
  return (
    <div class="ac-card" data-card="cap">
      <p class="ac-card__title">{T.cap.title}</p>
      <p>{T.cap.text}</p>
      <div class="ac-card__row">{ON_SALE && <a class="ac-btn" href={BUY.href}>{BUY.label}</a>}<a class={`ac-btn${ON_SALE ? ' ac-btn--line' : ''}`} href={A.href}>{A.guidedLink}</a></div>
    </div>
  );
}
function AiOffCard() {
  return (
    <div class="ac-card" data-card="ai-off">
      <p class="ac-card__title">{T.aiOff.title}</p>
      <p>{T.aiOff.text}</p>
      <div class="ac-card__row"><a class="ac-btn ac-btn--line" href={A.href}>{A.guidedLink}</a></div>
    </div>
  );
}

// ---------------------------------------------------------------- the chat
export default function AskChat() {
  const [access, setAccess] = useState(null);
  const [chats, setChats] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [plan, setPlan] = useState(null);
  const [hint, setHint] = useState('');
  const inputRef = useRef(null), logRef = useRef(null), menuBtn = useRef(null), sideRef = useRef(null);
  const key = access?.signed_in ? access.history_key : null;
  const active = chats.find((c) => c.id === activeId) ?? null;
  const msgs = active?.msgs ?? [];
  const entitled = !!access?.entitled;
  const aiOn = access?.ai_mode === 'available';

  const loadAccess = async () => {
    if (!apiEnabled || !isSignedIn()) return { signed_in: false, entitled: false, ai_mode: apiEnabled ? (await call('/access')).data?.ai_mode ?? null : null };
    const r = await call('/access');
    return r.ok && r.data ? r.data : { signed_in: true, entitled: false };
  };

  useEffect(() => {
    let live = true;
    const refresh = () => loadAccess().then((a) => { if (!live) return; setAccess(a); setChats(loadChats(a.signed_in ? a.history_key : null)); });
    refresh();
    const off = onAccountChange(refresh);
    const pre = new URLSearchParams(location.search).get('ask');
    if (pre) setDraft(pre.slice(0, MAX));
    return () => { live = false; off(); };
  }, []);
  useEffect(() => { if (key) saveChats(key, chats); }, [chats, key]);
  useEffect(() => { const el = logRef.current; if (el) el.scrollTop = el.scrollHeight; }, [msgs.length, busy, activeId]);
  // auto-growing composer
  useEffect(() => { const el = inputRef.current; if (!el) return; el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 220)}px`; }, [draft]);
  // drawer (phones): focus moves into it, Escape closes it and focus returns to the menu button
  useEffect(() => {
    if (!drawer) return;
    sideRef.current?.querySelector('button, a')?.focus();
    const esc = (e) => { if (e.key === 'Escape') { setDrawer(false); menuBtn.current?.focus(); } };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [drawer]);

  const update = (id, f) => setChats((list) => {
    const i = list.findIndex((c) => c.id === id);
    if (i < 0) return list;
    const c = f(list[i]);
    return [c, ...list.slice(0, i), ...list.slice(i + 1)];
  });
  const push = (id, ...m) => update(id, (c) => ({ ...c, updated: Date.now(), msgs: [...c.msgs, ...m] }));

  function newChat() {
    setActiveId(null); setDraft(''); setHint(''); setDrawer(false);
    setTimeout(() => inputRef.current?.focus(), 0);
  }
  function openChat(id) { setActiveId(id); setDrawer(false); setHint(''); setTimeout(() => inputRef.current?.focus(), 0); }
  function removeChat(id) { setChats((l) => l.filter((c) => c.id !== id)); if (id === activeId) setActiveId(null); }

  async function send(text) {
    const question = (text ?? draft).trim().slice(0, MAX);
    if (busy) return;
    if (question.length < MIN) { setHint(T.tooShort); return; }
    setHint(''); setDraft('');
    let id = activeId;
    if (!id) {
      id = uid();
      setChats((l) => [{ id, title: question.slice(0, 80), updated: Date.now(), msgs: [] }, ...l]);
      setActiveId(id);
    }
    push(id, { role: 'user', text: question });
    // Cards decided before anything leaves the browser (cosmetic; the server decides again).
    if (!access?.signed_in) return push(id, { role: 'bot', kind: access?.ai_mode && !aiOn ? 'ai-off' : 'signin', text: question });
    if (!entitled && access.free?.used) { if (ON_SALE && !plan) askPlan().then(setPlan); return push(id, { role: 'bot', kind: 'paywall' }); }
    if (!entitled && !aiOn) return push(id, { role: 'bot', kind: 'ai-off' });
    const history = (chats.find((c) => c.id === id)?.msgs ?? []).filter((m) => m.role === 'user').map((m) => m.text).slice(-9);
    setBusy(true);
    const r = await call('/answer', { method: 'POST', body: { question, ...(history.length ? { history } : {}) } });
    setBusy(false);
    const err = r.data?.error;
    if (r.status === 200 || (r.status === 429 && err === 'allowance_exhausted')) {
      push(id, { role: 'bot', kind: 'answer', data: r.data, note: err ? A.errors.allowance_exhausted : '' });
    } else if (r.status === 401) push(id, { role: 'bot', kind: 'signin', text: question });
    else if (r.status === 403 && err === 'subscription_required') { if (ON_SALE && !plan) askPlan().then(setPlan); push(id, { role: 'bot', kind: 'paywall', sent: true }); }
    else if (r.status === 429 && err === 'free_daily_cap') push(id, { role: 'bot', kind: 'cap' });
    else if (r.status === 503 && err === 'answers_not_started') push(id, { role: 'bot', kind: 'ai-off' });
    else push(id, { role: 'bot', kind: 'error', text: A.errors[err] ?? A.errors.unavailable });
    loadAccess().then(setAccess);
    setTimeout(() => inputRef.current?.focus(), 0);
  }
  const onKey = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } };

  const freeHint = access && !entitled && (!access.signed_in || (access.free && !access.free.used)) && (aiOn || !access.signed_in);
  const offBanner = access && !entitled && access.ai_mode && !aiOn;
  const today = new Date().toDateString();
  const groups = [[T.today, chats.filter((c) => new Date(c.updated).toDateString() === today)], [T.earlier, chats.filter((c) => new Date(c.updated).toDateString() !== today)]].filter(([, l]) => l.length);

  return (
    <div class={`ac${drawer ? ' ac--drawer' : ''}`} data-no-justify data-ask-access={access ? (entitled ? 'entitled' : access.signed_in ? (access.free?.used ? 'free-used' : 'free') : 'signed-out') : 'loading'}>
      <aside class="ac-side" id="ac-side" ref={sideRef}>
        <div class="ac-side__top">
          <p class="ac-side__brand">{brandify(T.title)}</p>
          <button type="button" class="ac-side__close" aria-label={T.closeMenu} onClick={() => { setDrawer(false); menuBtn.current?.focus(); }}>{Icon.close}</button>
        </div>
        <button type="button" class="ac-new" onClick={newChat}>{Icon.plus}<span>{T.newChat}</span></button>
        <nav class="ac-hist" aria-label={T.history}>
          {!groups.length && <p class="ac-hist__empty">{access?.signed_in ? T.historyEmpty : T.historySignedOut}</p>}
          {groups.map(([label, list]) => <>
            <p class="ac-hist__h">{label}</p>
            <ul>{list.map((c) => (
              <li class={c.id === activeId ? 'is-on' : ''}>
                <button type="button" class="ac-hist__item" aria-current={c.id === activeId ? 'true' : undefined} onClick={() => openChat(c.id)}>{c.title || T.untitled}</button>
                <button type="button" class="ac-hist__del" aria-label={`${T.deleteChat}: ${c.title || T.untitled}`} onClick={() => removeChat(c.id)}>{Icon.trash}</button>
              </li>))}</ul>
          </>)}
        </nav>
        <p class="ac-side__note">{T.historyNote}</p>
      </aside>
      {drawer && <button type="button" class="ac-scrim" aria-label={T.closeMenu} tabindex={-1} onClick={() => setDrawer(false)} />}

      <section class="ac-main" aria-labelledby="ac-title">
        <header class="ac-bar">
          <button type="button" class="ac-bar__menu" ref={menuBtn} aria-label={T.openMenu} aria-controls="ac-side" aria-expanded={drawer ? 'true' : 'false'} onClick={() => setDrawer(true)}>{Icon.menu}</button>
          <h1 class="ac-bar__title" id="ac-title">{active ? active.title : brandify(T.title)}</h1>
          <button type="button" class="ac-bar__new" aria-label={T.newChat} onClick={newChat}>{Icon.plus}</button>
        </header>

        <div class="ac-log" ref={logRef} role="log" aria-live="polite" aria-relevant="additions" aria-label={T.title} tabindex={0}>
          {!msgs.length && <div class="ac-empty">
            {/* no logo mark above the welcome (owner, 2 Dec 2026) */}
            <p class="ac-empty__title">{brandify(T.title)}</p>
            <p class="ac-empty__sub">{T.intro}</p>
            {offBanner && <p class="ac-banner" role="status"><strong>{T.aiOff.title}.</strong> {T.aiOff.text}</p>}
            {freeHint && !offBanner && <p class="ac-free">{T.freeHint}</p>}
            {entitled && access.allowance && <p class="ac-free">{fill(A.allowance, { used: usd(access.allowance.used_usd), total: usd(access.allowance.per_user_usd) })}</p>}
            <p class="ac-empty__h" id="ac-try">{T.tryAsking}</p>
            <ul class="ac-starters" aria-labelledby="ac-try">
              {/* three suggestions (owner, 2 Dec 2026) */}
              {(A.examples.research ?? []).slice(0, 3).map((x) => <li><button type="button" class="ac-starter" onClick={() => send(x)}>{x}</button></li>)}
            </ul>
          </div>}
          {msgs.map((m) => m.role === 'user'
            ? <div class="ac-msg ac-msg--user"><p class="ac-sr">{T.you}:</p><div class="ac-bubble">{m.text}</div></div>
            : <div class={`ac-msg ac-msg--bot ac-msg--${m.kind}`}>
                <Avatar />
                <div class="ac-msg__body">
                  <p class="ac-sr">{T.assistant}:</p>
                  {m.kind === 'answer' && <>{m.note && <p class="ac-card__err" role="alert">{m.note}</p>}<Answer a={m.data} /></>}
                  {m.kind === 'signin' && <SignInCard question={m.text} />}
                  {m.kind === 'paywall' && <PaywallCard plan={plan} sent={m.sent} />}
                  {m.kind === 'cap' && <CapCard />}
                  {m.kind === 'ai-off' && <AiOffCard />}
                  {m.kind === 'error' && <p class="ac-card__err">{m.text}</p>}
                </div>
              </div>)}
          {busy && <div class="ac-msg ac-msg--bot" aria-busy="true"><Avatar /><div class="ac-msg__body"><p class="ac-typing"><span class="ac-dots" aria-hidden="true"><i /><i /><i /></span>{T.thinking}</p></div></div>}
        </div>

        <form class="ac-composer" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <div class="ac-composer__box">
            <label class="ac-sr" for="ac-q">{T.label}</label>
            <textarea id="ac-q" ref={inputRef} rows={1} maxLength={MAX} value={draft} placeholder={T.placeholder} autocomplete="off"
              aria-describedby="ac-keys" onInput={(e) => setDraft(e.currentTarget.value)} onKeyDown={onKey} />
            <button type="submit" class="ac-send" disabled={busy || draft.trim().length < MIN} aria-label={T.send}>{Icon.send}</button>
          </div>
          {hint && <p class="ac-hint" role="alert">{hint}</p>}
          <p class="ac-composer__foot"><span id="ac-keys">{T.keys}</span><span>{T.disclaimer}</span></p>
        </form>
      </section>
    </div>
  );
}
