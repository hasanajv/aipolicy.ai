// Shared building blocks: data loading, toasts, dialogs, icons, labels.
import { useEffect, useRef, useState, useCallback } from 'preact/hooks';
import { request } from 'backend';

// ---------------------------------------------------------------- data
let onSignedOut = () => {};
let onMustChange = () => {};
let onMustEnrol = () => {};
export const setAuthHandlers = (out, change, enrol = () => {}) => { onSignedOut = out; onMustChange = change; onMustEnrol = enrol; };

/** Calls the API. 401 → back to sign-in; a temporary password → change-password screen. */
export async function api(method, path, body, opts) {
  const r = await request(method, path, body, opts);
  if (r.status === 401 && !path.startsWith('/auth/login')) onSignedOut();
  if (r.status === 403 && r.data?.error === 'password_change_required') onMustChange();
  if (r.status === 403 && r.data?.error === 'two_step_required') onMustEnrol();
  return r;
}

export function useLoad(path) {
  const [state, set] = useState({ data: null, error: null, loading: true });
  const load = useCallback(async () => {
    if (!path) return;
    set((s) => ({ ...s, loading: true }));
    const r = await api('GET', path);
    set({ data: r.ok ? r.data : null, error: r.ok ? null : (r.data?.error || 'error'), loading: false });
  }, [path]);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}

export function saveBlob({ blob, name }) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// ---------------------------------------------------------------- toasts
let pushToast = () => {};
/** A short message after an action. `action` ({ label, run }) adds one button, for example Undo. A message stays at least
 *  4 seconds, longer when it is long or when something went wrong (admin UX review, 2 Dec 2026: errors vanished before
 *  they could be read), and can be closed. */
export const toast = (text, tone = 'ok', action = null) => pushToast({ text, tone, action, id: Math.random() });
export function Toasts() {
  const [items, setItems] = useState([]);
  const close = (id) => setItems((x) => x.filter((i) => i.id !== id));
  pushToast = (t) => {
    setItems((x) => [...x, t].slice(-3));
    const ms = Math.min(12000, Math.max(4000, String(t.text ?? '').length * 60) + (t.tone === 'bad' ? 3000 : 0) + (t.action ? 3000 : 0));
    setTimeout(() => close(t.id), ms);
  };
  return <div class="toasts" role="status" aria-live="polite">{items.map((t) => <div class={`toast ${t.tone === 'bad' ? 'toast--bad' : ''}`} key={t.id}><Icon name={t.tone === 'bad' ? 'alert' : 'check'} size={18} /><span class="toast__t">{t.text}</span>
    {t.action && <button type="button" class="toast__act" onClick={() => { close(t.id); t.action.run(); }}>{t.action.label}</button>}
    <button type="button" class="toast__x" aria-label="Close the message" onClick={() => close(t.id)}><Icon name="x" size={16} /></button></div>)}</div>;
}

/** Plain-language messages for API error codes. */
export const ERRORS = {
  busy: 'The scheduled news run is working right now. Try again in a few minutes.',
  wrong_credentials: 'That e-mail and password do not match.', locked: 'Too many wrong attempts. The account is locked for 15 minutes.',
  rate_limited: 'Too many attempts from this connection. Wait a few minutes and try again.', wrong_code: 'That code is not right. Codes change every 30 seconds — try the current one.',
  weak_password: 'Choose a password of at least 12 characters.', wrong_password: 'Your current password is not right.', same_password: 'The new password must be different.',
  reason_required: 'Please write a short reason. It is kept in the report’s history.', exists: 'That already exists.', last_admin: 'The panel always needs at least one active admin.',
  not_on_yourself: 'You can’t change your own role or access here. Ask another admin.', invalid: 'Please check the highlighted fields.', not_allowed: 'Your role doesn’t include this area.',
  redacted: 'This report’s text has been deleted under the retention schedule, so messages can’t be sent.', no_feed: 'Add a feed address first.', invalid_assignee: 'That person can’t take reports.',
  draft_locked: 'This can only be changed while it is a draft.', incomplete: 'Some parts are still missing — see the list.',
  second_person_required: 'Someone other than the person who sent it for review has to approve it.', wrong_status: 'That step isn’t possible at this stage. Reload the page.',
  protocol_changed: 'The protocol no longer matches its approved fingerprint. Duplicate the study and approve it again.',
  summary_required: 'Write a plain-language summary before publishing.', no_respondents: 'There are no respondents outside the pilot, so there are no results to publish.', unpublish_first: 'Unpublish it first.',
  independence_review: 'This engagement is waiting for an independence review. A director will decide.', no_veto_required: 'Confirm the contract gives the client no veto over findings first.',
  conflict_check_required: 'Run the conflict check for the current client name first.', approval_required: 'An admin must approve the proposal (with a reason) to start the engagement.',
  screening_note_required: 'Say in a sentence why the request fits our services (the screening note).', skip_not_allowed: 'Stages move one at a time.', not_allowed_back: 'An approved engagement cannot be moved back before the engagement stage.',
  wrong_stage: 'The engagement is not at that stage any more. Reload the page.', finished: 'This engagement is closed or declined.', same_stage: 'It is already at that stage.',
  ethics_approval_required: 'No approved ethics record for the current protocol version. Record the ethics decision first (the ethics gate is on).',
  owner_approval_only: 'The owner (Super Administrator) records the ethics decision for each study.',
  translation_review_required: 'Translation review is required before a launch: mark every offered language as reviewed, or switch it off.',
  payload_too_large: 'Too large (documents: 10 MB at most).',
  second_review_required: 'The second review after the pilot must be recorded before the full launch.', unsupported_type: 'This file type is not accepted. Use PDF, Word, OpenDocument, PNG, JPEG or plain text.',
  two_step_required: 'Two-step sign-in is required for every account. Set it up to continue.', already_on: 'Two-step sign-in is already on.', setup_first: 'Start the set-up first.',
  super_admin_only: 'Only a Super Administrator can do this.', last_super_admin: 'The panel always needs at least one active Super Administrator.',
  secrets_key_missing: 'Secrets cannot be stored: CONFIG_SECRETS_KEY is not set on the server.', unknown_setting: 'No such setting.', unknown_secret: 'No such secret.',
  error: 'Something went wrong. Please try again.', server_error: 'Something went wrong on the server. Please try again.',
};
export const errText = (r) => ERRORS[r?.data?.error] || ERRORS.error;

// ---------------------------------------------------------------- labels
export const STATUS = {
  received: { label: 'New', tone: 'new', help: 'Just arrived. Nobody has looked at it yet.' },
  screening: { label: 'Screening', tone: 'work', help: 'Checking it is in scope and not spam or a duplicate.' },
  triage: { label: 'Triage', tone: 'work', help: 'Deciding priority and what follow-up is needed.' },
  in_review: { label: 'In review', tone: 'work', help: 'An analyst is working through the details.' },
  verifying: { label: 'Verifying', tone: 'info', help: 'Independent verification before publication.' },
  published: { label: 'Published', tone: 'ok', help: 'In the public, anonymised dataset.' },
  held: { label: 'On hold', tone: 'off', help: 'Paused — usually waiting for the reporter.' },
  merged: { label: 'Duplicate', tone: 'off', help: 'Merged with another report about the same incident.' },
  rejected: { label: 'Declined', tone: 'off', help: 'Not taken forward. The reason is recorded.' },
};
export const EXP_STATUS = {
  draft: { label: 'Draft', tone: 'off', help: 'Being written. Only drafts can be edited.' },
  review: { label: 'In review', tone: 'work', help: 'Waiting for a second person to check and approve the protocol.' },
  approved: { label: 'Approved', tone: 'info', help: 'Protocol locked and fingerprinted. Ready to launch.' },
  live: { label: 'Live', tone: 'ok', help: 'Open to respondents on the website and in the app.' },
  paused: { label: 'Paused', tone: 'work', help: 'Temporarily closed to new respondents.' },
  closed: { label: 'Closed', tone: 'off', help: 'Finished. Results stay available.' },
};
export const ExpPill = ({ s }) => <span class={`pill pill--${EXP_STATUS[s]?.tone ?? 'off'}`} title={EXP_STATUS[s]?.help}>{EXP_STATUS[s]?.label ?? s}</span>;
// Advisory lifecycle (M7.4): ENQUIRY → SCREENING → CONFLICT CHECK → SCOPING → PROPOSAL → APPROVAL → ENGAGEMENT → DELIVERY → REPORT → CLOSE.
export const ENG_STAGE = { enquiry: 'Enquiry', screening: 'Screening', conflict_check: 'Conflict check', scoping: 'Scoping', proposal: 'Proposal', approval: 'Approval', engagement: 'Engagement', delivery: 'Delivery', report: 'Report', closed: 'Closed', declined: 'Declined' };
export const ENG_LIFECYCLE = ['enquiry', 'screening', 'conflict_check', 'scoping', 'proposal', 'approval', 'engagement', 'delivery', 'report', 'closed'];
export const PATH = ['received', 'screening', 'triage', 'in_review', 'verifying', 'published'];
// The seven roles (M6.6). The rights behind each are the API's permission table (Settings → Team & roles shows it).
export const ROLE = {
  super_admin: { label: 'Super Administrator', short: 'Super admin', help: 'Everything an Administrator can do, plus the system owner’s tools: assigning roles, write-only secrets, restricted settings, other Super Administrators’ accounts, every staff session, anchoring the activity log.' },
  admin: { label: 'Administrator', help: 'Every area, the team (without assigning roles), the activity log, automation and the configuration centre (without secrets and restricted settings).' },
  analyst: { label: 'Research Analyst', help: 'Bias Registry cases and the Incident Map, Research Lab, research outputs and research data, the independence register, sources and datasets, general enquiries.' },
  editor: { label: 'Editor', help: 'Law & Standards (Intelligence Hub), aipolicy News, aipolicy Monthly (editions; research outputs are in Research) and its subscribers, Audience, sources and datasets, general enquiries.' },
  researcher: { label: 'Researcher', help: 'Research Lab studies and their data, research outputs, and the independence register. No Bias Registry cases, no Advisory.' },
  advisor: { label: 'Advisor', help: 'Advisory engagements and client enquiries. Never sees Registry reports or unpublished research (the firewall).' },
  finance_admin: { label: 'Finance Administrator', help: 'The Cost Control Centre: AI cost ledgers, budgets and thresholds, the Ask aipolicy allowance, model prices and assignments, fixed platform costs and the global AI switches. System health, read-only.' },
  reviewer: { label: 'Read-only reviewer', help: 'Reads published and queued work in Law & Standards, the Incident Map, News, aipolicy Monthly, observatories, sources, datasets and jobs. Cannot change anything.' },
};
export const StatusPill = ({ s }) => <span class={`pill pill--${STATUS[s]?.tone ?? 'off'}`} title={STATUS[s]?.help}>{STATUS[s]?.label ?? s}</span>;
export const Severity = ({ n }) => <span class="sev" role="img" aria-label={`Severity ${n} of 5`}>{[1, 2, 3, 4, 5].map((i) => <i class={i <= n ? 'on' : ''} />)}</span>;

const dtf = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const dttf = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const fmtDate = (d) => (d ? dtf.format(new Date(d)) : '—');
export const fmtDateTime = (d) => (d ? dttf.format(new Date(d)) : '—');
export function ago(d) {
  if (!d) return 'never';
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`;
  return fmtDate(d);
}
export const initials = (n = '') => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';

// ---------------------------------------------------------------- components
/** The title block of an overview screen (design pass, part 4, 1 Dec 2026; the public site's ds TitleBlock, in the
 *  panel's own styles): what the screen is (`tag`) and its facts as { k, v } cells. Presentation only. */
export function SheetBlock({ tag, cells = [] }) {
  const list = cells.filter(Boolean);
  if (!list.length) return null;
  return (
    <dl class="dx-tb">
      <div class="dx-tb__head"><span><span class="dx-tb__ai">ai</span>policy</span>{tag && <small>{tag}</small>}</div>
      {list.map((c) => <div><dt>{c.k}</dt><dd>{c.v}</dd></div>)}
    </dl>
  );
}
/** A group of counts as one figure frame (design pass, part 4): a mono label, an optional note, the counts inside. */
export function FigFrame({ label, note, children }) {
  return <section class="dx-fig" aria-label={label}><p class="dx-fig__k"><span>{label}</span>{note && <small>{note}</small>}</p>{children}</section>;
}
export function PageHeader({ title, sub, actions, back, eyebrow, block }) {
  if (typeof back === 'string') back = { href: back, label: 'Back' };   // a plain address still gives a working link
  return (
    <div>
      {back && <a class="crumb" href={back.href}><Icon name="back" size={16} />{back.label}</a>}
      <div class={`ph${block ? ' ph--block' : ''}`}>
        <div>{eyebrow && <p class="dx-key">{eyebrow}</p>}<h1>{title}</h1>{sub && <p>{sub}</p>}{block}</div>
        {actions && <div class="ph__actions">{actions}</div>}
      </div>
    </div>
  );
}

export function Button({ variant = 'secondary', size, block, loading, children, ...rest }) {
  return <button type="button" class={`btn btn--${variant}${size === 'sm' ? ' btn--sm' : ''}${block ? ' btn--block' : ''}`} disabled={loading || rest.disabled} {...rest}>{loading ? 'Working…' : children}</button>;
}

export function Dialog({ open, title, onClose, children, footer, wide }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} class="dlg" style={wide ? 'width:min(640px, calc(100vw - 32px))' : undefined} onClose={onClose} onCancel={(e) => { e.preventDefault(); onClose(); }} aria-labelledby="dlg-title">
      {open && <>
        <div class="dlg__head"><h2 id="dlg-title">{title}</h2><button type="button" class="x" aria-label="Close" onClick={onClose}><Icon name="x" size={18} /></button></div>
        <div class="dlg__body">{children}</div>
        {footer && <div class="dlg__foot">{footer}</div>}
      </>}
    </dialog>
  );
}

export const Field = ({ label, hint, children, error }) => (
  <label class="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}{error && <small class="err">{error}</small>}</label>
);

export function Empty({ icon = 'inbox', title, text, children }) {
  // A page that could not load says what to do next (finishing package item 6): try again, then System health.
  if (!text && !children && /^Could not load/.test(title ?? '')) {
    text = 'The server did not answer as expected. Nothing was changed. Try again; if it keeps failing, an administrator can look at Settings → System health.';
    children = <button type="button" class="btn btn--secondary" onClick={() => location.reload()}>Try again</button>;
    icon = 'alert';
  }
  return <div class="empty" role={icon === 'alert' ? 'alert' : undefined}><Icon name={icon} size={40} /><strong>{title}</strong>{text && <div>{text}</div>}{children && <div style="margin-top:14px">{children}</div>}</div>;
}

export function Loading({ rows = 5 }) {
  return <div class="card__pad stack" aria-busy="true" aria-label="Loading">{Array.from({ length: rows }, (_, i) => <div class="skeleton" style={`width:${90 - (i % 3) * 18}%`} />)}</div>;
}

export function Pager({ page, total, pageSize, onPage }) {
  if (!total || total <= pageSize) return total ? <div class="pager"><span>{total} {total === 1 ? 'item' : 'items'}</span></div> : null;
  const last = Math.ceil(total / pageSize);
  return (
    <div class="pager">
      <span>{(page - 1) * pageSize + 1}–{Math.min(total, page * pageSize)} of {total}</span>
      <div class="row">
        <Button size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
        <Button size="sm" disabled={page >= last} onClick={() => onPage(page + 1)}>Next</Button>
      </div>
    </div>
  );
}

export function Search({ value, onInput, placeholder, label }) {
  return <label class="search"><span class="sr">{label || placeholder}</span><Icon name="search" size={16} /><input class="input" type="search" value={value} placeholder={placeholder} onInput={(e) => onInput(e.currentTarget.value)} /></label>;
}

export function Tabs({ tabs, value, onChange, label }) {
  const key = (e) => {
    const i = tabs.findIndex((t) => t.id === value);
    const to = e.key === 'ArrowRight' ? (i + 1) % tabs.length : e.key === 'ArrowLeft' ? (i - 1 + tabs.length) % tabs.length : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    onChange(tabs[to].id);
    const list = e.currentTarget;
    setTimeout(() => list.querySelectorAll('[role="tab"]')[to]?.focus(), 0);
  };
  return <div class="tabs" role="tablist" aria-label={label} onKeyDown={key}>{tabs.map((t) => <button type="button" role="tab" aria-selected={value === t.id} tabIndex={value === t.id ? 0 : -1} onClick={() => onChange(t.id)}>{t.label}{t.count != null && <span class="count">{t.count}</span>}</button>)}</div>;
}

/** "How this works": a short plain-language box at the top of a working screen: what it is for and what each button
 *  does. Open the first time; the reader's choice to fold it is remembered in this browser (admin UX review, 2 Dec 2026). */
export function HowTo({ id, title = 'How this works', children }) {
  const k = `aip-howto-${id}`;
  let folded = false;
  try { folded = localStorage.getItem(k) === '0'; } catch { /* storage may be blocked */ }
  return <details class="howto" open={!folded} onToggle={(e) => { try { localStorage.setItem(k, e.currentTarget.open ? '1' : '0'); } catch { /* ignore */ } }}>
    <summary><Icon name="info" size={16} />{title}</summary>{children}</details>;
}

/** Debounced value for search boxes. */
export function useDebounced(value, ms = 300) {
  const [v, set] = useState(value);
  useEffect(() => { const t = setTimeout(() => set(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

const ICONS = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  flag: 'M5 21V4m0 0h11l-2 4 2 4H5',
  inbox: 'M3 13h5l1.5 3h5L16 13h5M5 5h14l2 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-6z',
  mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
  chat: 'M4 5h16v11H9l-5 4z',
  news: 'M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M8 9h5M8 13h5',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  users: 'M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6M22 19v-1a4 4 0 0 0-3-3.87M16 4.13a3 3 0 0 1 0 5.75',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  user: 'M20 21v-1a5 5 0 0 0-5-5H9a5 5 0 0 0-5 5v1M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
  out: 'M9 21H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h4M16 17l5-5-5-5M21 12H9',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  x: 'M18 6 6 18M6 6l12 12',
  check: 'M20 6 9 17l-5-5',
  alert: 'M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
  eyeoff: 'M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A9.8 9.8 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6',
  download: 'M12 3v12M7 10l5 5 5-5M4 21h16',
  plus: 'M12 5v14M5 12h14',
  refresh: 'M21 12a9 9 0 1 1-2.6-6.4M21 3v6h-6',
  back: 'M15 18l-6-6 6-6',
  go: 'M9 6l6 6-6 6',
  menu: 'M4 6h16M4 12h16M4 18h16',
  shield: 'M12 3l8 3v6c0 4.6-3.2 7.9-8 9-4.8-1.1-8-4.4-8-9V6z',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01',
  send: 'M22 2 11 13M22 2l-7 20-4-9-9-4z',
  ext: 'M14 4h6v6M10 14 20 4M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5',
  key: 'M15 7a4 4 0 1 1-3.9 4.9L3 20v-3h3v-3h3l1.1-1.1A4 4 0 0 1 15 7z',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  note: 'M4 4h16v12l-4 4H4zM16 20v-4h4',
  flask: 'M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3M7 15h10',
  globe: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20',
  book: 'M4 4.5A1.5 1.5 0 0 1 5.5 3H20v15H5.5A1.5 1.5 0 0 0 4 19.5zM4 19.5A1.5 1.5 0 0 0 5.5 21H20v-3',
  briefcase: 'M3 7h18v13H3zM8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18',
  wall: 'M3 5h18v14H3zM3 9.7h18M3 14.3h18M8 5v4.7M15 5v4.7M11.5 9.7v4.6M8 14.3V19M15 14.3V19',
  up: 'M18 15l-6-6-6 6', down: 'M6 9l6 6 6-6', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  edit: 'M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4',
  map: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  calendar: 'M4 6h16v15H4zM4 10h16M8 3v4M16 3v4',
  pulse: 'M3 12h4l3-8 4 16 3-8h4',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 7v5l3 2',
};
export function Icon({ name, size = 20 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={ICONS[name] || ICONS.info} /></svg>;
}

export async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast('Select the text and copy it manually', 'bad'); }
}

/** The query part of the address (#/page?key=value), for filters and tabs that links can open directly. */
export const hashQuery = () => new URLSearchParams(location.hash.split('?')[1] ?? '');

// ---------------------------------------------------------------- shared pieces of the owner's screens (25 Nov 2026)
/** A coloured label: tone ok | work | new | bad | off. */
export const Pill = ({ tone = 'off', children, title }) => <span class={`pill pill--${tone}`} title={title}>{children}</span>;

/** "in 1 day 4 hours" / "2 hours ago": the time to (or since) a moment, in plain words. */
export function until(at, now = Date.now()) {
  if (!at) return '—';
  const ms = new Date(at).getTime() - now, past = ms < 0, m = Math.round(Math.abs(ms) / 60000);
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
  const txt = d ? `${d} day${d === 1 ? '' : 's'}${h ? ` ${h} hour${h === 1 ? '' : 's'}` : ''}` : h ? `${h} hour${h === 1 ? '' : 's'}${mm ? ` ${mm} min` : ''}` : `${mm} min`;
  return past ? `${txt} ago` : `in ${txt}`;
}
/** A live countdown to `at` (updates every 30 seconds). */
export function Countdown({ at }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);
  return <time dateTime={at} title={at ? fmtDateTime(at) : ''}>{until(at, now)}</time>;
}

/**
 * A confirmation before an action that changes something (publishing, rejecting, sending, starting an update): what
 * will happen, an optional reason field, Cancel and the action. Esc and Cancel close it; nothing happens until confirmed.
 */
export function Confirm({ open, title, children, confirmLabel = 'Confirm', danger, busy, onConfirm, onClose, reason, reasonLabel = 'Reason (kept with the record)', reasonMin = 0 }) {
  const [text, setText] = useState('');
  useEffect(() => { if (open) setText(''); }, [open]);
  const short = reason && text.trim().length < reasonMin;
  return <Dialog open={open} title={title} onClose={onClose}
    footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant={danger ? 'danger' : 'primary'} loading={busy} disabled={short} onClick={() => onConfirm(text.trim())}>{confirmLabel}</Button></>}>
    <div class="stack" style="gap:10px">{children}
      {reason && <Field label={reasonLabel} hint={reasonMin ? `At least ${reasonMin} characters.` : undefined}><textarea class="input" rows={3} value={text} onInput={(e) => setText(e.currentTarget.value)} /></Field>}</div>
  </Dialog>;
}

/** A filter row of chips (one choice), with counts. */
export function Chips({ items, value, onChange, label }) {
  return <div class="chips" role="group" aria-label={label}>{items.map((x) => <button type="button" class="chip" aria-pressed={value === x.id} onClick={() => onChange(x.id)}>{x.label}{x.count != null && <span class="chip__n">{x.count}</span>}</button>)}</div>;
}
