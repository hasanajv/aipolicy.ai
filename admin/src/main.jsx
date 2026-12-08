import './justify.js';
import { render, Component } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import '@fontsource/sora/400.css';
import '@fontsource/sora/500.css';
import '@fontsource/sora/600.css';
import '@fontsource/sora/700.css';
import '@fontsource/sora/800.css';
import './styles.css';
import { DEMO } from 'backend';
import { api, setAuthHandlers, Icon, Toasts, Button, Field, ERRORS, errText, initials, ROLE, PageHeader } from './ui.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Reports from './pages/Reports.jsx';
import ReportDetail from './pages/ReportDetail.jsx';
import ReportsOverview from './pages/ReportsOverview.jsx';
import RegistryPublic from './pages/RegistryPublic.jsx';
import Inbox from './pages/Inbox.jsx';
import Enquiries from './pages/Enquiries.jsx';
import WeeklyArea from './pages/weekly/index.jsx';
import Experiments from './pages/Experiments.jsx';
import ExperimentDetail from './pages/ExperimentDetail.jsx';
import Engagements, { EngagementDetail } from './pages/Engagements.jsx';
import Firewall from './pages/Firewall.jsx';
import Research from './pages/Research.jsx';
import ResearchOutputs from './pages/lab/ResearchOutputs.jsx';
import AccountabilityIndex from './pages/lab/AccountabilityIndex.jsx';
import ResearchDrafts from './pages/lab/ResearchDrafts.jsx';
import DatabaseWorkspace from './pages/core/DatabaseWorkspace.jsx';
import Platform from './pages/core/Platform.jsx';
import AppReleases from './pages/core/AppReleases.jsx';
import { OLD_TABS } from './databases.js';
import Team from './pages/Team.jsx';
import Config from './pages/Config.jsx';
import Activity from './pages/Activity.jsx';
import Account from './pages/Account.jsx';
import { EnrolSteps, RecoveryCodes } from './pages/TwoStep.jsx';
import NewsArea from './pages/news/index.jsx';
import Automation from './pages/Automation.jsx';
import Audience from './pages/Audience.jsx';
import Databases from './pages/Databases.jsx';
import IncidentArea from './pages/incidents/index.jsx';
import IntelOverview from './pages/intel/Overview.jsx';
import Crawler, { JobDetail } from './pages/intel/Crawler.jsx';
import Sources, { SourceDetail } from './pages/intel/Sources.jsx';
import Documents, { DocumentDetail } from './pages/intel/Documents.jsx';
import Verify, { ProposalDetail } from './pages/intel/Verify.jsx';
import Verification, { VerificationDetail } from './pages/intel/Verification.jsx';
import Records, { RecordDetail } from './pages/intel/Records.jsx';
import IntelCountries, { Directory } from './pages/intel/Countries.jsx';
import { AiConfig, Analytics, IntelBriefings, IntelBriefing, IntelAudit } from './pages/intel/Ops.jsx';
import External from './pages/intel/External.jsx';
import Monthly from './pages/intel/Monthly.jsx';
import Register from './pages/intel/Register.jsx';
import Archive from './pages/intel/Archive.jsx';
import LawReview, { LawReviewDetail } from './pages/intel/LawReview.jsx';
import AllSources, { SourceDetail as RegistrySourceDetail } from './pages/core/Sources.jsx';
import Datasets from './pages/core/Datasets.jsx';
import ApiAccess from './pages/core/ApiAccess.jsx';
import { AiTasks, LegalStatus, SearchSynonyms } from './pages/core/Backlog23Nov.jsx';
import ResearchAssistant from './pages/core/ResearchAssistant.jsx';
import MonthlyUpdate from './pages/core/MonthlyUpdate.jsx';
import CostControl from './pages/core/CostControl.jsx';
import CommerceArea from './pages/commerce/index.jsx';   // aipolicy 2.0 Phase 6 commerce (docs/COMMERCE.md)
import AskUsage from './pages/ask/AskUsage.jsx';
import AutomationCycle from './pages/automation/Cycle.jsx';   // aipolicy 2.0 WP4.2 Monthly cycle (docs/AUTOMATION.md)
import AutomationSchedules from './pages/automation/Schedules.jsx';   // aipolicy 2.0 WP4.1 Schedules & modes
import Jobs, { JobDetail as AutomationJob, RunDetail as AutomationRun } from './pages/core/Jobs.jsx';
import Entities, { EntityDetail, EntityReview } from './pages/core/Entities.jsx';
import Evidence, { DocumentDetail as EvidenceDocument } from './pages/core/Evidence.jsx';
import Review from './pages/core/Review.jsx';
import Corrections from './pages/core/Corrections.jsx';
import Health from './pages/core/Health.jsx';
import Changes from './pages/core/Changes.jsx';
import Quality from './pages/core/Quality.jsx';
import KnowledgeEngine from './pages/core/KnowledgeEngine.jsx';
import Agents from './pages/agents/Agents.jsx';   // aipolicy 2.0 WP4.4 Agent Management centre
import UpdateApprovals from './pages/approvals/UpdateApprovals.jsx';   // aipolicy 2.0 WP4.4 Update Approval Centre
import AnalysisEngine from './pages/core/AnalysisEngine.jsx';
import ProvisionMatrix from './pages/core/ProvisionMatrix.jsx';
import ProvisionHistory from './pages/core/ProvisionHistory.jsx';   // S2 (stub until package P4)
import StateDuties from './pages/core/StateDuties.jsx';   // S3 duties on the state (package P9)
import Coverage from './pages/core/Coverage.jsx';
import Duplicates from './pages/core/Duplicates.jsx';
import Relationships, { RegisterSystems } from './pages/core/Relationships.jsx';
import Suggestions, { SuggestionDetail } from './pages/core/Suggestions.jsx';
import Workspaces from './pages/core/Workspaces.jsx';
import SourceHealth from './pages/core/SourceHealth.jsx';
import SearchPage from './pages/core/Search.jsx';
import ObservatoryArea from './pages/observatory/index.jsx';
import IntelObservatory from './pages/observatory/Intel.jsx';
import GovernanceArea from './pages/observatory/Governance.jsx';
import WhereToTurnReview from './pages/observatory/WhereToTurnReview.jsx';
import ProcurementReview from './pages/observatory/ProcurementReview.jsx';   // Public AI Procurement Database: review, leads, search rules, coverage (Phase 2 C, 7 Dec 2026)
import DebatesReview from './pages/observatory/DebatesReview.jsx';   // Phase 10 B-E: bills, compare proposals, key texts, debate pages (owner review)
import CommitmentsReview from './pages/observatory/CommitmentsReview.jsx';   // Commitments Tracker: the owner's review queue (Phase 2 B, 7 Dec 2026)   // Where to turn: the owner's review queue (Phase 2 A, 7 Dec 2026)
import { SECTIONS, NAV, SectionBar, sectionOf, sectionHref, sectionVisible, visibleParts } from './sections.jsx';
import { DATABASES_8, OBSERVATORIES_4, idsOf } from './grouping.js';
import Readers from './pages/Readers.jsx';
import { RegisterCodingReview } from './pages/intel/RegisterAdmin.jsx';
import OfficeLookup from './pages/intel/OfficeLookup.jsx';
import { InNumbersAdmin, RiskProfilesAdmin } from './pages/intel/InNumbers.jsx';   // Phase 8: In numbers and risk profiles   // Monday prompt 7 Dec 2026, Phase 9 (office lookup + chart embeds)

// Hash routes work behind any static host and survive reloads: #/reports, #/reports/<id>, …
function useRoute() {
  const read = () => (location.hash.replace(/^#/, '') || '/').split('?')[0];
  const [r, set] = useState(read());
  useEffect(() => { const on = () => { set(read()); window.scrollTo(0, 0); }; addEventListener('hashchange', on); return () => removeEventListener('hashchange', on); }, []);
  return r;
}

// The menu: grouped like the public site (sections.jsx NAV). Each person sees the sections their role covers.
const HOME = { key: 'home', href: '#/', icon: 'home', label: 'Today', about: 'Today: what needs you, what changed and what is scheduled next.' };

/** The search box at the top of every page: one search over every database you may open (#/search). */
function GlobalSearch() {
  const [q, setQ] = useState('');
  const go = (e) => { e.preventDefault(); const v = q.trim(); location.hash = v ? `#/search?q=${encodeURIComponent(v)}` : '#/search'; setQ(''); };
  return <form class="gsearch" role="search" onSubmit={go}>
    <label class="sr" for="gsearch-q">Search the whole admin</label>
    <Icon name="search" size={16} />
    <input id="gsearch-q" class="input" type="search" placeholder="Search records, cases, sources, people…" value={q} onInput={(e) => setQ(e.currentTarget.value)} autocomplete="off" />
    <button type="submit" class="btn btn--secondary btn--sm">Search</button>
  </form>;
}

/** Record counts of one of the 8 databases or 4 observatories (Phase 1, 7 Dec 2026): reviewed / published awaiting
 *  review / held for review, added up over the datasets it was made from. Read from GET /grouping/counts
 *  ({ items: { <dataset id>: { reviewed, awaiting_review, held } } }); where the API has no figure, nothing is shown. */
const ENTRIES = Object.fromEntries([...DATABASES_8, ...OBSERVATORIES_4].map((e) => [e.key, e]));
function entryCounts(key, byId) {
  const e = ENTRIES[key];
  if (!e || !byId) return null;
  const rows = idsOf(e).map((id) => byId[id]).filter(Boolean);
  if (!rows.length) return null;
  const sum = (k) => rows.reduce((a, r) => a + (Number(r[k]) || 0), 0);
  return { reviewed: sum('reviewed'), awaiting: sum('awaiting_review'), held: sum('held') };
}
function NavCounts({ c }) {
  if (!c) return null;
  // owner decision 17 (8 Dec 2026): "not yet reviewed by a person" is information; held records go to the independent judges
  const full = `${c.reviewed} reviewed by a person, ${c.awaiting} published and not yet reviewed by a person, ${c.held} held (the independent judges decide them)`;
  return <span class="nav__counts" title={full} aria-label={full}>{c.reviewed} reviewed · {c.awaiting} not yet reviewed · {c.held} held</span>;
}

/** If one page fails, show a calm message for that page; the menu and the rest of the panel keep working. */
class PageGuard extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  componentDidUpdate(prev) { if (prev.route !== this.props.route && this.state.error) this.setState({ error: null }); }
  componentDidCatch(error) { console.error('[admin] page error:', error); }
  render() {
    if (!this.state.error) return this.props.children;
    return <div class="card card__pad" role="alert"><h1 style="font-size:20px; margin-bottom:6px">This page could not be shown</h1>
      <p class="muted" style="margin:0 0 14px">Something unexpected happened. Nothing was lost. Try again, or choose another page from the menu.</p>
      <button type="button" class="btn btn--secondary" onClick={() => this.setState({ error: null })}>Try again</button></div>;
  }
}

function Shell({ me, onSignOut, children, route }) {
  const [open, setOpen] = useState(false);
  const [counts, setCounts] = useState({});
  const [recCounts, setRecCounts] = useState(null);
  useEffect(() => { setOpen(false); }, [route]);
  useEffect(() => {
    let alive = true;
    api('GET', '/grouping/counts').then((r) => { if (alive && r.ok && r.data?.items) setRecCounts(r.data.items); });
    return () => { alive = false; };
  }, [route]);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const r = await api('GET', '/dashboard');
      if (alive && r.ok) setCounts({ new: r.data.reports?.new, unread: r.data.unreadMessages, enquiries: r.data.openEnquiries,
        toApprove: r.data.experiments?.to_approve, reports: (r.data.reports?.new ?? 0) + (r.data.unreadMessages ?? 0) || undefined, toReview: r.data.hub?.to_review, holds: r.data.advisory?.holds,
        stories: r.data.queues?.stories, policy: r.data.queues?.policy, briefings: r.data.queues?.briefings, failingJobs: r.data.queues?.failing_jobs });
    };
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, 60_000);
    return () => { alive = false; clearInterval(t); };
  }, [route]);
  // On every page change: name the browser tab after the page, and move keyboard and
  // screen-reader focus to the new page (not on first load, so the sign-in focus is not stolen).
  const first = useRef(true);
  useEffect(() => {
    const t = setTimeout(() => {
      const h = document.querySelector('#main h1')?.textContent?.trim();
      const sec = SECTIONS[sectionOf(route)]?.label;
      document.title = `${route === '/' ? 'Today' : h || sec || 'aipolicy'} · aipolicy admin`;
      if (!first.current) document.getElementById('main')?.focus({ preventScroll: true });
      first.current = false;
    }, 350);
    return () => clearTimeout(t);
  }, [route]);
  return (
    <>
      <header>
        {DEMO && <div class="demo-bar"><strong>Demo</strong> — sample data only. Nothing you do here is saved or sent anywhere; reload to reset.</div>}
        <div class="topbar">
          <button type="button" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}><Icon name="menu" size={22} /></button>
          <strong>aipolicy admin</strong>
        </div>
        <a class="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to the page</a>
      </header>
      <div class="shell">
        <aside class={`side${open ? ' is-open' : ''}`} aria-label="Main menu" onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <a class="brand" href="#/"><span class="brand__mark">a</span><span class="brand__name">aipolicy<small>Admin</small></span></a>
          <nav class="nav">
            {(() => { let lastGroup; const cur = sectionOf(route); return NAV.map((g) => {
              const items = g.items.filter((k) => k === 'home' || sectionVisible(k, me)).map((k) => (k === 'home' ? HOME : { key: k, ...SECTIONS[k] }));
              if (!items.length) return null;
              // The four database groups share one "Databases" heading, each with its own sub-heading (Phase 1).
              const head = g.group && g.group !== lastGroup;
              lastGroup = g.group;
              return <>
                {head && <div class="nav__group" role="presentation">{g.group}</div>}
                {g.sub && <div class="nav__sub" role="presentation">{g.sub}</div>}
                {items.map((i) => {
                  const parts = i.key === 'home' ? [] : visibleParts(i.key, me);
                  const inside = parts.includes(cur);
                  return <>
                    <a href={i.key === 'home' ? '#/' : sectionHref(i.key, me)} title={i.about}
                      aria-current={(i.key === 'home' ? route === '/' : cur === i.key) ? 'page' : inside ? 'true' : undefined}>
                      <Icon name={i.icon} size={19} /><span class="nav__label">{i.label}<NavCounts c={entryCounts(i.key, recCounts)} /></span>
                      {i.count && counts[i.count] > 0 && <span class="count" aria-label={`${counts[i.count]} waiting`}>{counts[i.count]}</span>}</a>
                    {parts.map((k) => <a class="nav__part" href={sectionHref(k, me)} title={SECTIONS[k].about} aria-current={cur === k ? 'page' : undefined}>{SECTIONS[k].label}</a>)}
                  </>;
                })}
              </>;
            }); })()}
          </nav>
          <div class="side__foot">
            <span class="avatar" aria-hidden="true">{initials(me.name)}</span>
            <a class="side__who" href="#/account" style="padding:0; display:block; text-decoration:none"><strong>{me.name}</strong><span>{ROLE[me.accountRole ?? me.role]?.short ?? ROLE[me.accountRole ?? me.role]?.label} · My account</span></a>
            <button type="button" onClick={onSignOut} aria-label="Sign out" title="Sign out"><Icon name="out" size={19} /></button>
          </div>
        </aside>
        <main class="main" id="main" tabindex="-1"><GlobalSearch />{children}</main>
      </div>
    </>
  );
}

function SignIn({ onDone }) {
  const [step, setStep] = useState('password');   // password | code | recovery
  const [email, setEmail] = useState(DEMO ? 'director@example.org' : '');
  const [password, setPassword] = useState(DEMO ? 'demo password' : '');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setError(''); setBusy(true);
    const r = step === 'password' ? await api('POST', '/auth/login', { email, password })
      : step === 'code' ? await api('POST', '/auth/login/code', { code }) : await api('POST', '/auth/login/recovery', { code });
    setBusy(false);
    if (!r.ok) { setError(errText(r)); if (r.data?.error === 'signed_out' || r.data?.error === 'locked') { setStep('password'); setCode(''); } return; }
    if (r.data.next === 'code') { setStep('code'); setCode(DEMO ? '123456' : ''); return; }
    onDone(r.data.me);
  };
  const toStep = (s) => { setStep(s); setCode(''); setError(''); };
  return (
    <main class="auth">
      <div class="card auth__card">
        <div class="auth__brand"><span class="brand__mark">a</span><strong>aipolicy admin</strong></div>
        {step === 'password' ? <>
          <h1>Sign in</h1>
          <p class="lead">For the aipolicy team only.</p>
        </> : step === 'code' ? <>
          <h1>Enter your code</h1>
          <p class="lead">Open your authenticator app and type the 6-digit code for <strong>aipolicy admin</strong>.</p>
        </> : <>
          <h1>Use a recovery code</h1>
          <p class="lead">Type one of the recovery codes you saved when you set up two-step sign-in. Each code works once.</p>
        </>}
        <form onSubmit={submit} noValidate>
          {step === 'password' ? <>
            <Field label="E-mail"><input class="input" type="email" autocomplete="username" required value={email} onInput={(e) => setEmail(e.currentTarget.value)} autoFocus /></Field>
            <Field label="Password"><input class="input" type="password" autocomplete="current-password" required value={password} onInput={(e) => setPassword(e.currentTarget.value)} /></Field>
          </> : step === 'code' ? (
            <Field label="6-digit code"><input class="input code" inputMode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxLength={6} value={code} onInput={(e) => setCode(e.currentTarget.value.replace(/\D/g, ''))} autoFocus /></Field>
          ) : (
            <Field label="Recovery code" hint="For example abcde-fgh23"><input class="input" style="font-family:var(--mono); letter-spacing:.08em" autocomplete="off" autocapitalize="off" spellcheck={false} maxLength={20} value={code} onInput={(e) => setCode(e.currentTarget.value)} autoFocus /></Field>
          )}
          {error && <div class="notice notice--red" role="alert"><Icon name="alert" size={18} />{error}</div>}
          <Button variant="primary" type="submit" block loading={busy}>{step === 'password' ? 'Sign in' : 'Continue'}</Button>
          {step === 'code' && <button type="button" class="linkbtn" onClick={() => toStep('recovery')}>Lost your phone? Use a recovery code</button>}
          {step === 'recovery' && <button type="button" class="linkbtn" onClick={() => toStep('code')}>Use the code from the app instead</button>}
          {step !== 'password' && <button type="button" class="linkbtn" onClick={() => toStep('password')}>Use a different account</button>}
        </form>
        <p class="auth__foot"><Icon name="lock" size={13} /> Sign-ins are recorded. Two-step sign-in is required for every account. Lost access? Ask an admin to reset it.</p>
        {DEMO && <p class="auth__foot">Demo: the fields are filled in for you — press <strong>Sign in</strong>, then <strong>Continue</strong>.</p>}
      </div>
    </main>
  );
}

/** First sign-in without an authenticator: two-step sign-in is mandatory, so nothing else opens until it is set up. */
function EnrolTwoStep({ me, onDone, onSignOut }) {
  const [codes, setCodes] = useState(null);
  return (
    <main class="auth">
      <div class="card auth__card">
        <div class="auth__brand"><span class="brand__mark">a</span><strong>aipolicy admin</strong></div>
        {!codes ? <>
          <h1>Set up two-step sign-in</h1>
          <p class="lead">Welcome, {me.name}. Every aipolicy staff account signs in with a password <em>and</em> a 6-digit code from an authenticator app. This takes about two minutes and is needed once.</p>
          <EnrolSteps onDone={setCodes} />
        </> : <>
          <h1>Save your recovery codes</h1>
          <p class="lead">Two-step sign-in is on. Other devices signed in with your password alone have been signed out.</p>
          <RecoveryCodes codes={codes} onDone={onDone} doneLabel="Continue to the panel" />
        </>}
        <p class="auth__foot"><button type="button" class="linkbtn" onClick={onSignOut}>Sign out</button></p>
      </div>
    </main>
  );
}

function ChangePassword({ me, onDone }) {
  const [cur, setCur] = useState(''), [next, setNext] = useState(''), [again, setAgain] = useState('');
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setError('');
    if (next.length < 12) return setError(ERRORS.weak_password);
    if (next !== again) return setError('The two new passwords don’t match.');
    setBusy(true);
    const r = await api('POST', '/auth/password', { current: cur, next });
    setBusy(false);
    if (!r.ok) return setError(errText(r));
    onDone();
  };
  return (
    <main class="auth">
      <div class="card auth__card">
        <div class="auth__brand"><span class="brand__mark">a</span><strong>aipolicy admin</strong></div>
        <h1>Choose your password</h1>
        <p class="lead">Welcome, {me.name}. Replace the temporary password you were given with one only you know.</p>
        <form onSubmit={submit}>
          <Field label="Temporary password"><input class="input" type="password" autocomplete="current-password" value={cur} onInput={(e) => setCur(e.currentTarget.value)} autoFocus /></Field>
          <Field label="New password" hint="At least 12 characters. A short sentence is easy to remember and hard to guess."><input class="input" type="password" autocomplete="new-password" value={next} onInput={(e) => setNext(e.currentTarget.value)} /></Field>
          <Field label="New password again"><input class="input" type="password" autocomplete="new-password" value={again} onInput={(e) => setAgain(e.currentTarget.value)} /></Field>
          {error && <div class="notice notice--red" role="alert"><Icon name="alert" size={18} />{error}</div>}
          <Button variant="primary" type="submit" block loading={busy}>Save and continue</Button>
        </form>
      </div>
    </main>
  );
}

function NotAllowed() {
  return <div class="card card__pad"><h1 style="font-size:20px; margin-bottom:6px">Not part of your role</h1><p class="muted" style="margin:0">Ask an admin if you need access to this area. <a href="#/">Back to Home</a></p></div>;
}

function App() {
  const route = useRoute();
  const [me, setMe] = useState(undefined); // undefined = checking, null = signed out
  const [mustChange, setMustChange] = useState(false);
  const [mustEnrol, setMustEnrol] = useState(false);

  useEffect(() => {
    setAuthHandlers(() => setMe(null), () => setMustChange(true), () => setMustEnrol(true));
    api('GET', '/auth/me').then((r) => { setMe(r.ok ? r.data : null); if (r.ok && r.data.mustChangePassword) setMustChange(true); if (r.ok && r.data.mustEnrol) setMustEnrol(true); });
  }, []);

  if (me === undefined) return <main class="auth"><h1 class="sr">aipolicy admin</h1><div class="skeleton" style="width:200px" role="status" aria-label="Loading" /></main>;
  const signOut = async () => { await api('POST', '/auth/logout'); setMe(null); setMustChange(false); setMustEnrol(false); location.hash = '#/'; };
  if (!me) return <SignIn onDone={(m) => { setMe(m); setMustChange(!!m.mustChangePassword); setMustEnrol(!!m.mustEnrol); }} />;
  if (mustChange) return <ChangePassword me={me} onDone={() => { setMustChange(false); setMe({ ...me, mustChangePassword: false }); }} />;
  if (mustEnrol) return <EnrolTwoStep me={me} onSignOut={signOut} onDone={() => { setMustEnrol(false); setMe({ ...me, twoStep: true, mustEnrol: false }); }} />;

  const can = (a) => me.areas.includes(a);
  const [, top, id] = route.split('/');
  let page;
  if (route === '/') page = <Dashboard me={me} />;
  else if (top === 'reports') page = !can('reports') ? <NotAllowed /> : id ? <ReportDetail key={id} id={id} me={me} /> : <Reports />;
  else if (top === 'inbox') page = can('reports') ? <Inbox /> : <NotAllowed />;
  else if (top === 'reports-overview') page = can('reports') ? <ReportsOverview /> : <NotAllowed />;
  else if (top === 'registry-public') page = can('reports') ? <RegistryPublic /> : <NotAllowed />;
  else if (top === 'enquiries') page = can('enquiries') ? <Enquiries me={me} /> : <NotAllowed />;
  else if (top === 'newsletter') page = can('newsletter') ? <WeeklyArea sub={id} me={me} /> : <NotAllowed />;
  else if (top === 'aipolicy-news') page = can('news') ? <NewsArea sub={id} item={route.split('/')[3]} me={me} /> : <NotAllowed />;
  else if (top === 'newsroom' || top === 'desk') { location.replace('#/aipolicy-news'); page = null; }   // older links
  else if (top === 'briefings') { location.replace(id ? `#/newsletter/${id}` : '#/newsletter'); page = null; }   // older links
  else if (top === 'audience') page = can('audience') ? <Audience /> : <NotAllowed />;
  else if (top === 'readers') page = can('audience') ? <Readers /> : <NotAllowed />;   // reader accounts (counts only), finishing package item 6
  else if (top === 'automation') page = !can('automation') ? <NotAllowed /> : id === 'cycle' ? <AutomationCycle key={route} id={route.split('/')[3] ?? null} /> : id === 'schedules' ? <AutomationSchedules /> : <Automation />;   // #/automation/cycle[/<id>], #/automation/schedules (Phase 4)
  else if (top === 'jobs') { const [, , , a, b] = route.split('/'); page = !can('jobs') ? <NotAllowed /> : id === 'run' && a && b ? <AutomationRun key={b} table={a} id={decodeURIComponent(b)} /> : id && a ? <AutomationJob key={`${id}/${a}`} kind={id} name={decodeURIComponent(a)} /> : <Jobs />; }
  else if (top === 'databases') page = can('automation') ? <Databases /> : <NotAllowed />;
  else if (top === 'cost-control') page = can('finance') ? <CostControl /> : <NotAllowed />;
  else if (top === 'commerce') page = can('commerce') ? <CommerceArea key={route} sub={id} item={route.split('/')[3]} me={me} /> : <NotAllowed />;   // Phase 6: #/commerce[/<part>[/<id>]] (Finance and Super Administrators)
  else if (top === 'ask-usage') page = can('finance') ? <AskUsage /> : <NotAllowed />;   // aipolicy 2.0 Phase 5: Ask aipolicy usage (finance area, read-only)   // aipolicy 2.0 Cost Control Centre (Super, Platform and Finance Administrators)
  else if (top === 'monthly-update') page = can('automation') ? <MonthlyUpdate key={id ?? 'latest'} id={id ?? null} /> : <NotAllowed />;   // the owner's "Run monthly update"
  else if (top === 'incident-map') page = can('incidents') ? <IncidentArea sub={id} item={route.split('/')[3]} me={me} /> : <NotAllowed />;
  else if (top === 'hub') page = !can('hub') ? <NotAllowed /> : <HubPage sub={id} item={route.split('/')[3]} me={me} />;
  else if (top === 'experiments') page = !can('experiments') ? <NotAllowed /> : id ? <ExperimentDetail key={id} id={id} me={me} /> : <Experiments me={me} />;
  else if (top === 'engagements') page = !can('advisory') ? <NotAllowed /> : id ? <EngagementDetail id={id} me={me} /> : <Engagements me={me} />;
  else if (top === 'firewall') page = can('firewall') ? <Firewall /> : <NotAllowed />;
  else if (top === 'sources') page = !can('sources') ? <NotAllowed /> : id ? <RegistrySourceDetail key={id} id={decodeURIComponent(id)} /> : <AllSources />;
  else if (top === 'datasets') page = can('datasets') ? <Datasets /> : <NotAllowed />;
  else if (top === 'entities') page = !can('sources') ? <NotAllowed /> : id ? <EntityDetail key={id} id={decodeURIComponent(id)} /> : <Entities />;
  else if (top === 'entity-review') page = can('sources') ? <EntityReview /> : <NotAllowed />;
  else if (top === 'relationships') page = can('sources') ? <Relationships key={id ?? 'list'} id={id ? decodeURIComponent(id) : null} /> : <NotAllowed />;   // M5.1
  else if (top === 'in-numbers') page = can('observatories') ? <InNumbersAdmin /> : <NotAllowed />;   // Phase 8 A
  else if (top === 'risk-profiles') page = can('observatories') ? <RiskProfilesAdmin /> : <NotAllowed />;   // Phase 8 A2
  else if (top === 'office-lookup') page = can('hub') ? <OfficeLookup /> : <NotAllowed />;   // Phase 9
  else if (top === 'register-systems') page = can('hub') ? <RegisterSystems key={id ?? 'list'} id={id ? decodeURIComponent(id) : null} /> : <NotAllowed />;   // M2.8
  else if (top === 'duplicates') page = can('sources') ? <Duplicates key={id ?? 'list'} id={id ? decodeURIComponent(id) : null} /> : <NotAllowed />;
  else if (top === 'evidence') page = !can('sources') ? <NotAllowed /> : id ? <EvidenceDocument key={id} id={decodeURIComponent(id)} /> : <Evidence />;
  else if (top === 'review') page = <Review me={me} />;
  else if (top === 'corrections') page = <Corrections key={id ?? 'list'} id={id ?? null} />;   // M7.5 (each list limited to the person's datasets by the API)
  else if (top === 'changes') page = can('sources') ? <Changes key={id ?? 'list'} id={id ? decodeURIComponent(id) : null} /> : <NotAllowed />;
  else if (top === 'where-to-turn') page = can('observatories') ? <WhereToTurnReview /> : <NotAllowed />;
  else if (top === 'public-procurement') page = can('observatories') ? <ProcurementReview /> : <NotAllowed />;
  else if (top === 'debates') page = can('observatories') ? <DebatesReview /> : <NotAllowed />;
  else if (top === 'commitments-tracker') page = can('observatories') ? <CommitmentsReview /> : <NotAllowed />;
  else if (top === 'observatory') { const [, , slug, sub, item] = route.split('/'); page = can('observatories') ? <ObservatoryArea key={`${slug}/${sub}/${item}`} slug={slug} sub={sub} item={item} me={me} /> : <NotAllowed />; }
  else if (top === 'governance') { const [, , sub, item] = route.split('/'); page = can('observatories') || (me.capabilities ?? []).includes('observatories:approve_indicators') ? <GovernanceArea key={`${sub}/${item}`} sub={sub} item={item} me={me} /> : <NotAllowed />; }
  else if (top === 'data-quality') page = can('datasets') ? <Quality /> : <NotAllowed />;
  else if (top === 'intel-observatory') page = can('observatories') ? <IntelObservatory key={id} slug={id} /> : <NotAllowed />;   // aipolicy 2.0: one intelligence observatory's records (#/intel-observatory/<key>)
  else if (top === 'agents') page = can('automation') ? <Agents key={id ?? 'list'} task={id ? decodeURIComponent(id) : null} /> : <NotAllowed />;   // aipolicy 2.0 WP4.4 AI agents (#/agents, #/agents/<task>)
  else if (top === 'update-approvals') page = can('dashboard') ? <UpdateApprovals /> : <NotAllowed />;   // aipolicy 2.0 WP4.4 Update Approval Centre
  else if (top === 'knowledge-engine') { const pair = id === 'cross' ? route.split('/')[3] ?? null : null; page = can('sources') ? <KnowledgeEngine key={pair ?? 'overview'} id={pair} /> : <NotAllowed />; }   // aipolicy 2.0 Knowledge Engine (#/knowledge-engine, #/knowledge-engine/cross/<pair>)
  else if (top === 'provision-matrix') page = can('hub') ? <ProvisionMatrix key={id ?? 'overview'} id={id ? decodeURIComponent(id) : null} /> : <NotAllowed />;   // AI Law Provision Matrix (#/provision-matrix, #/provision-matrix/<law>)
  else if (top === 'provision-history') page = can('hub') ? <ProvisionHistory /> : <NotAllowed />;   // S2 text versions and answer history (#/provision-history; package P4)
  else if (top === 'state-duties') page = can('hub') ? <StateDuties key={id ?? 'overview'} law={id ? decodeURIComponent(id) : null} /> : <NotAllowed />;   // S3 duties on the state (#/state-duties, #/state-duties/<law>; package P9)
  else if (top === 'analysis-engine') page = can('sources') ? <AnalysisEngine key={id ?? 'overview'} id={id ?? null} /> : <NotAllowed />;   // aipolicy 2.0 Analysis engine (#/analysis-engine, #/analysis-engine/<output>)
  else if (top === 'source-suggestions') page = !can('sources') ? <NotAllowed /> : id ? <SuggestionDetail key={id} id={decodeURIComponent(id)} /> : <Suggestions />;
  else if (top === 'coverage') page = can('coverage') ? <Coverage /> : <NotAllowed />;
  else if (top === 'workspaces' && id) { location.replace(`#/db/${id}`); page = null; }   // older links: the M6.3 overview is now each database's workspace
  else if (top === 'workspaces') page = can('datasets') ? <Workspaces key="list" id={null} /> : <NotAllowed />;   // M6.3 the list of databases
  else if (top === 'db' && OLD_TABS[route.split('/')[3]]) { location.replace(`#/db/${id}/${OLD_TABS[route.split('/')[3]]}`); page = null; }   // older tab addresses (25 Nov 2026)
  else if (top === 'db') { const tab = route.split('/')[3] ?? 'overview'; page = <DatabaseWorkspace key={`${id}/${tab}`} id={id} tab={tab} me={me} />; }   // one database: Overview · Approvals · Updates · …
  else if (top === 'platform') page = <Platform me={me} />;   // every public feature and its admin page (25 Nov 2026)
  else if (top === 'app') page = can('config') ? <AppReleases me={me} /> : <NotAllowed />;   // the downloadable aipolicy app (25 Nov 2026)   // the workspace of one database (25 Nov 2026)
  else if (top === 'source-health') page = can('sources') ? <SourceHealth /> : <NotAllowed />;   // M6.4
  else if (top === 'search') page = <SearchPage />;   // M6.5 (every role; parts filtered by the API)
  else if (top === 'research') page = can('research') ? <Research /> : <NotAllowed />;
  else if (top === 'accountability-index') page = can('experiments') ? <AccountabilityIndex me={me} /> : <NotAllowed />;   // the AI Accountability Index (Monday prompt Phase 6)
  else if (top === 'research-outputs') page = can('experiments') ? <ResearchOutputs me={me} /> : <NotAllowed />;   // M7.3 (moved from the Weekly area)
  else if (top === 'research-drafts') page = can('experiments') ? <ResearchDrafts key={`${id}/${route.split('/')[3]}`} id={id} sub={route.split('/')[3]} me={me} /> : <NotAllowed />;   // papers and reports written or uploaded here (25 Nov 2026)
  else if (top === 'team') page = can('team') ? <Team me={me} /> : <NotAllowed />;
  else if (top === 'config') page = can('config') ? <Config me={me} /> : <NotAllowed />;
  else if (top === 'api-access') page = can('config') ? <ApiAccess me={me} /> : <NotAllowed />;   // M8.4
  else if (top === 'ai-tasks') page = can('automation') ? <AiTasks /> : <NotAllowed />;   // M4.7
  else if (top === 'research-assistant') page = can('automation') ? <ResearchAssistant /> : <NotAllowed />;   // Research → Research Assistant (Ask aipolicy, in build)
  else if (top === 'search-synonyms') page = can('datasets') ? <SearchSynonyms /> : <NotAllowed />;   // M5.7
  else if (top === 'system-health') page = can('health') ? <Health /> : <NotAllowed />;
  else if (top === 'activity') page = can('activity') ? <Activity me={me} /> : <NotAllowed />;
  else if (top === 'account') page = <Account me={me} onChange={setMe} />;
  else page = <div class="card card__pad"><h1 style="font-size:20px">Page not found</h1><p><a href="#/">Back to Home</a></p></div>;

  const sec = sectionOf(route);
  return <Shell me={me} onSignOut={signOut} route={route}>{sec && <SectionBar section={sec} route={route} me={me} />}<PageGuard route={route}>{page}</PageGuard></Shell>;
}

/** Intelligence Hub routes: #/hub/<part>[/<id>] */
function HubPage({ sub, item, me }) {
  const k = item ? decodeURIComponent(item) : null;
  switch (sub) {
    case 'verify': return k ? <ProposalDetail key={k} id={k} /> : <Verify />;
    case 'verification': return k ? <VerificationDetail key={k} id={k} /> : <Verification />;
    case 'law-review': return k ? <LawReviewDetail key={k} id={k} /> : <LawReview />;
    case 'legal-status': return <LegalStatus />;   // M2.5
    case 'records': return k ? <RecordDetail key={k} id={k} /> : <Records />;
    case 'documents': return k ? <DocumentDetail key={k} id={k} /> : <Documents />;
    case 'crawler': return <Crawler me={me} />;
    case 'jobs': return k ? <JobDetail key={k} id={k} /> : <Crawler me={me} />;
    case 'sources': return k ? <SourceDetail key={k} id={k} /> : <Sources />;
    case 'countries': return <IntelCountries />;
    case 'directory': return <Directory />;
    case 'external': return <External />;
    case 'monthly': return <Monthly me={me} />;
    case 'register': return <Register />;
    case 'register-codes': return <div class="stack"><PageHeader title="Codes to check" sub="Policy area, function and role in decisions of Register entries, as assigned by our keyword rules. They are not public until a person checks them: read the source text, confirm the code or choose the right one, with a note. The entry itself is never edited." /><RegisterCodingReview /></div>;   // M2.10, also on the Register page
    case 'archive': return <Archive />;
    case 'briefings': return k ? <IntelBriefing key={k} id={k} /> : <IntelBriefings />;
    case 'ai': return <AiConfig me={me} />;
    case 'analytics': return <Analytics />;
    case 'audit': return <IntelAudit />;
    default: return <IntelOverview />;
  }
}

render(<><App /><Toasts /></>, document.getElementById('app'));
