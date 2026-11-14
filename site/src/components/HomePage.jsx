// Interactive island recreated from design reference pages/Home.dc.html.
// The class mirrors the reference's Component (state + renderVals); markup is unchanged.
import { Component, Fragment } from 'preact';
import home from '../content/home.json';
const P = home.page; // page wording, shared with the app home (AppHome.jsx)

// Copy and data live in src/content/home.json.
// The engine panel in the hero is HeroPhone.astro (passed in as the "engine" slot).
const CASES = home.cases, ARMS = home.arms, SECTORS = home.sectors, KINETIC_WORDS = home.kineticWords,
  WORK_CYCLE = home.workCycle, SECTOR_CASE_COUNTS = home.sectorCaseCounts;

// Geometry for the case diagram (visual only).
function equalArcAngles(n, rx, ry) {
  const steps = 3600;
  const cum = [0];
  let prevX = rx, prevY = 0;
  for (let s = 1; s <= steps; s++) {
    const t = (s / steps) * 2 * Math.PI;
    const x = rx * Math.cos(t), y = ry * Math.sin(t);
    const dx = x - prevX, dy = y - prevY;
    cum.push(cum[s - 1] + Math.sqrt(dx * dx + dy * dy));
    prevX = x; prevY = y;
  }
  const total = cum[steps];
  const angles = [];
  for (let i = 0; i < n; i++) {
    const target = (i / n) * total;
    let lo = 0, hi = steps;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] < target) lo = mid + 1; else hi = mid;
    }
    angles.push((lo / steps) * 2 * Math.PI - Math.PI / 2);
  }
  return angles;
}



const CASE_ANGLES = equalArcAngles(CASES.length, 38, 34);

// Fade/slide-in for [data-reveal] blocks (reference helper "setup").
function setupReveal(root, reduceMotion) {
  if (reduceMotion || !('IntersectionObserver' in window)) return;
  const els = root.querySelectorAll('[data-reveal]');
  els.forEach((el) => {
    el.style.transition = 'opacity 0.6s ease, transform 0.6s ease';
    el.style.opacity = '0';
    el.style.transform = 'translateY(18px)';
  });
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.style.opacity = '1';
        entry.target.style.transform = 'translateY(0)';
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });
  els.forEach((el) => io.observe(el));
}

// Stat counters count up when scrolled into view ([data-count-to], reference helper "setupCounters").
function setupCounters(root, reduceMotion) {
  if (reduceMotion || !('IntersectionObserver' in window)) return;
  const els = root.querySelectorAll('[data-count-to]');
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const el = entry.target;
      const target = parseInt(el.getAttribute('data-count-to'), 10) || 0;
      const suffix = el.getAttribute('data-count-suffix') || '';
      const start = performance.now();
      const duration = 1100;
      const tick = (now) => {
        const p = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        el.textContent = Math.round(eased * target) + suffix;
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      io.unobserve(el);
    });
  }, { threshold: 0.4 });
  els.forEach((el) => io.observe(el));
}

export default class HomePage extends Component {
  state = { activeCase: 0, servicesMenuOpen: false, activeSectorIdx: null, hoveredSectorIdx: null, kineticIdx: 0, subscribed: false };

  componentDidMount() {
    this._onKeyDown = (e) => {
      if (e.key === 'Escape') { this.setState({ activeSectorIdx: null, servicesMenuOpen: false }); }
    };
    document.addEventListener('keydown', this._onKeyDown);

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setupReveal(document, reduceMotion);
    setupCounters(document, reduceMotion);

    // Auto-rotation (headline word, case carousel, illustrative engine panel) is motion:
    // it stays off when the visitor asks for reduced motion.
    if (reduceMotion) return;
    this._setupCasePause();
    this._kineticInterval = setInterval(() => {
      this.setState(function(s){ return { kineticIdx: (s.kineticIdx + 1) % KINETIC_WORDS.length }; });
    }, 4200);
  }

  // Case carousel: pauses while hovered, focused or off-screen (WCAG 2.2.2).
  _setupCasePause() {
    const el = document.querySelector('.case-diagram');
    if (!el) { this._startCaseInterval(); return; }
    let hovered = false, focused = false, visible = false;
    const sync = () => {
      this._casePaused = !(visible && !hovered && !focused);
      this._casePaused ? clearInterval(this._caseInterval) : this._startCaseInterval();
    };
    el.addEventListener('mouseenter', () => { hovered = true; sync(); });
    el.addEventListener('mouseleave', () => { hovered = false; sync(); });
    el.addEventListener('focusin', () => { focused = true; sync(); });
    el.addEventListener('focusout', (e) => { if (!el.contains(e.relatedTarget)) { focused = false; sync(); } });
    this._caseIO = new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }, { threshold: 0.3 });
    this._caseIO.observe(el);
  }

  _startCaseInterval() {
    if (this._caseInterval) clearInterval(this._caseInterval);
    if (this._casePaused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this._caseInterval = setInterval(() => {
      this.setState(function(s){ var cur = s.activeCase === null ? 0 : s.activeCase; return { activeCase: (cur + 1) % CASES.length }; });
    }, 4200);
  }

  componentWillUnmount() {
    if (this._caseInterval) clearInterval(this._caseInterval);
    this._caseIO?.disconnect();
    if (this._kineticInterval) clearInterval(this._kineticInterval);
    if (this._onKeyDown) document.removeEventListener('keydown', this._onKeyDown);
  }

  renderVals() {
    const activeIdx = this.state.activeCase === null ? 0 : this.state.activeCase;
    const cases = CASES.map((c, i) => ({
      ...c,
      year: c.place.split('·')[1] ? c.place.split('·')[1].trim() : '',
      shortTitle: c.title.length > 40 ? c.title.slice(0, 40) + '…' : c.title,
      cardBg: i === activeIdx ? '#B23B2E' : '#F6F3EC',
      cardBorder: i === activeIdx ? '#B23B2E' : '#DCD6C8',
      yearColor: i === activeIdx ? '#F6F3EC' : '#161A22',
      titleColor: i === activeIdx ? '#161A22' : '#4A4F5C',
      lineColor: i === activeIdx ? '#B23B2E' : '#DCD6C8',
      cardShadow: i === activeIdx ? '0 4px 12px rgba(178,59,46,0.35)' : 'none',
      pingAnim: i === activeIdx ? 'pingRing 1.8s ease-out infinite' : 'none',
      nx: (50 + 38 * Math.cos(CASE_ANGLES[i])).toFixed(1),
      ny: (50 + 34 * Math.sin(CASE_ANGLES[i])).toFixed(1),
      lny: (50 + 28 * Math.sin(CASE_ANGLES[i])).toFixed(1),
      lnx: (50 + 31 * Math.cos(CASE_ANGLES[i])).toFixed(1),
      labelDy: (Math.sin(CASE_ANGLES[i]) * 38).toFixed(0),
      labelAlign: Math.cos(CASE_ANGLES[i]) > 0.25 ? 'left' : (Math.cos(CASE_ANGLES[i]) < -0.25 ? 'right' : 'center'),
      labelTx: Math.cos(CASE_ANGLES[i]) > 0.25
        ? `calc(${(Math.cos(CASE_ANGLES[i]) * 30).toFixed(0)}px)`
        : (Math.cos(CASE_ANGLES[i]) < -0.25 ? `calc(-120px + ${(Math.cos(CASE_ANGLES[i]) * 30).toFixed(0)}px)` : `calc(-50% + ${(Math.cos(CASE_ANGLES[i]) * 30).toFixed(0)}px)`),
      select: () => { this.setState({ activeCase: i }); this._startCaseInterval(); },
      selectKey: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.setState({ activeCase: i }); this._startCaseInterval(); } },
      // Starts with the visible year so the spoken name matches what sighted users see (WCAG 2.5.3).
      ariaLabel: (c.place.split('·')[1] ? c.place.split('·')[1].trim() + ' — ' : '') + 'Case ' + (i + 1) + ' of ' + CASES.length + ': ' + c.title,
      isActive: i === activeIdx,
    }));
    const activeCase = CASES[activeIdx];

    const sectors = SECTORS.map((sec, i) => {
      const caseCount = SECTOR_CASE_COUNTS[i] || 0;
      return {
        ...sec,
        numLabel: String(i + 1).padStart(2, '0'),
        openDetail: () => this.setState({ activeSectorIdx: i }),
        isHiring: i === 0, isCredit: i === 1, isHealthcare: i === 2, isJustice: i === 3,
        isEducation: i === 4, isPublic: i === 5, isHousing: i === 6, isSurveillance: i === 7,
        isGenerative: i === 8, isMobility: i === 9, isEnergy: i === 10, isDefence: i === 11,
        caseCount,
        hasCase: caseCount > 0,
        casePlural: caseCount === 1 ? '' : 's',
        iconBg: caseCount > 0 ? '#B23B2E' : '#8E2E24',
        iconGlow: caseCount > 0 ? `0 0 ${10 + caseCount * 4}px rgba(178,59,46,${(0.2 + caseCount * 0.08).toFixed(2)})` : 'none',
      };
    });
    const activeSector = this.state.activeSectorIdx !== null ? SECTORS[this.state.activeSectorIdx] : null;

    return {
      cases,
      activeCase,
      arms: ARMS,
      sectors,
      activeSector,
      closeSectorDetail: () => this.setState({ activeSectorIdx: null }),
      stopPropagation: (e) => e.stopPropagation(),
      workCycle: WORK_CYCLE.map(function(wc, i){ return Object.assign({}, wc, { pulseDelay: (i * 1.1).toFixed(1) }); }),
      kineticWord: KINETIC_WORDS[this.state.kineticIdx],
      servicesMenuOpen: this.state.servicesMenuOpen,
      openServicesMenu: () => this.setState({ servicesMenuOpen: true }),
      closeServicesMenu: () => this.setState({ servicesMenuOpen: false }),
      subscribed: this.state.subscribed,
      notSubscribed: !this.state.subscribed,
      subscribeSubmit: (e) => { e.preventDefault(); this.setState({ subscribed: true }); },
    };
  }

  render() {
    const v = this.renderVals();

    return (
<Fragment>
<div style="max-width:100%;">{" "}

  

  {" "}
  

  {" "}
  <section class="hero-section" style="position:relative; overflow:hidden; padding:140px 32px 40px;">{" "}
    <svg width="420" height="420" viewBox="0 0 420 420" style="position:absolute; top:-160px; left:-160px; opacity:0.5; pointer-events:none;">{" "}
      <circle cx="210" cy="210" r="180" fill="none" stroke="#DCD6C8" stroke-width="1"></circle>{" "}
      <g style="animation:radarSpin 22s linear infinite; transform-origin:210px 210px;">{" "}
        <circle cx="210" cy="30" r="4" fill="#B23B2E"></circle>{" "}
      </g>{" "}
    </svg>{" "}
    <div style="position:absolute; top:18%; left:6%; width:5px; height:5px; border-radius:50%; background:#B23B2E; opacity:0.4; animation:floatDot 9s ease-in-out infinite;"></div>{" "}
    <div style="position:absolute; top:65%; left:3%; width:4px; height:4px; border-radius:50%; background:#8890A0; opacity:0.35; animation:floatDot 11s ease-in-out infinite; animation-delay:2s;"></div>{" "}
    <div style="position:absolute; top:38%; left:12%; width:3px; height:3px; border-radius:50%; background:#B23B2E; opacity:0.3; animation:floatDot 7.5s ease-in-out infinite; animation-delay:1s;"></div>{" "}
    <div style="position:absolute; top:12%; right:4%; width:4px; height:4px; border-radius:50%; background:#8890A0; opacity:0.3; animation:floatDot 10s ease-in-out infinite; animation-delay:3s;"></div>{" "}
    <div class="hero-grid" style="max-width:1440px; margin:0 auto; display:grid; grid-template-columns:repeat(auto-fit, minmax(min(360px, 100%), 1fr)); gap:56px; align-items:center; position:relative; z-index:1;">{" "}

      <div style="animation:fadeUp 0.7s ease both; position:relative; padding-left:20px; border-left:2px solid #B23B2E;">{" "}
        <div style="font-family:'Sora'; font-size:12px; font-weight:700; letter-spacing:0.13em; text-transform:uppercase; color:#B23B2E; margin-bottom:20px; position:relative; z-index:1;">{P.hero.eyebrow}</div>{" "}
        <h1 style="font-family:'Sora', sans-serif; font-weight:800; letter-spacing:-0.025em; font-size:clamp(38px,4.9vw,62px); line-height:1.03; margin:0 0 22px; text-shadow:0 1px 0 rgba(255,255,255,0.4); position:relative; z-index:1; min-height:2.06em;"><span key={v.kineticWord} style="color:#B23B2E; display:block; animation:wordSwap 3.2s cubic-bezier(0.22,1,0.36,1) both;">{v.kineticWord}</span>{P.hero.titleRest}</h1>{" "}
        <p style="font-size:15.5px; line-height:1.62; color:#4A4F5C; max-width:510px; margin:0 0 34px; position:relative; z-index:1; text-wrap:pretty;">{P.hero.intro}</p>{" "}
        <div style="display:flex; align-items:center; gap:16px; flex-wrap:wrap; position:relative; z-index:1;">{" "}
          <a href="/report-bias/" style="display:inline-flex; align-items:center; gap:9px; text-decoration:none; background:#B23B2E; color:#F6F3EC; font-size:15px; font-weight:700; padding:15px 26px; border-radius:2px; white-space:nowrap; box-shadow:0 10px 30px rgba(178,59,46,0.28); transition:transform 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;" class="hv-home-1">{P.hero.primary.label}{" "}<span aria-hidden="true" class="cta-arrow" style="display:inline-block; transition:transform 0.2s ease;">→</span></a>{" "}
          <a href="/intelligence-hub/" style="display:inline-flex; align-items:center; gap:9px; text-decoration:none; background:#161A22; color:#F6F3EC; font-size:15px; font-weight:700; padding:15px 26px; border-radius:2px; white-space:nowrap; box-shadow:0 10px 30px rgba(22,26,34,0.22); transition:transform 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;" class="hv-home-2">{P.hero.secondary.label}{" "}<span aria-hidden="true" style="display:inline-block; transition:transform 0.2s ease;">→</span></a>{" "}
        </div>{" "}

        <div style="margin-top:56px; display:flex; align-items:center; gap:36px; flex-wrap:wrap; position:relative; z-index:1;">{" "}
          <div>{" "}
            <div data-count-to="100" data-count-suffix="+" style="font-family:'SF Mono', 'Roboto Mono', monospace; font-size:26px; font-weight:700; color:#161A22;">100+</div>{" "}
            <div style="font-size:11.5px; color:#4A4F5C; margin-top:3px; letter-spacing:0.03em;">{P.hero.stats[0].label}</div>{" "}
          </div>{" "}
          <div>{" "}
            <div data-count-to="4" style="font-family:'SF Mono', 'Roboto Mono', monospace; font-size:26px; font-weight:700; color:#161A22;">4</div>{" "}
            <div style="font-size:11.5px; color:#4A4F5C; margin-top:3px; letter-spacing:0.03em;">{P.hero.stats[1].label}</div>{" "}
          </div>{" "}
          <div>{" "}
            <div style="font-family:'SF Mono', 'Roboto Mono', monospace; font-size:26px; font-weight:700; color:#161A22;">CH</div>{" "}
            <div style="font-size:11.5px; color:#4A4F5C; margin-top:3px; letter-spacing:0.03em;">{P.hero.stats[2].label}</div>{" "}
          </div>{" "}
        </div>{" "}
        <p style="font-family:'SF Mono','Roboto Mono',monospace; font-size:10.5px; line-height:1.5; color:#4A4F5C; margin:14px 0 0; max-width:460px; position:relative; z-index:1;">{P.hero.scopeNote}{" "}<a href="/methodology/">{P.hero.scopeLink.label}</a>.</p>{" "}
      </div>{" "}

      <div class="hero-engine">{this.props.engine}</div>{" "}

    </div>{" "}

    <div style="margin-top:26px; display:flex; justify-content:center; position:relative;">{" "}
      <svg width="20" height="28" viewBox="0 0 20 28" style="animation:bounceDown 1.8s ease-in-out infinite;">{" "}
        <rect x="1" y="1" width="18" height="26" rx="9" fill="none" stroke="#8890A0" stroke-width="1.4"></rect>{" "}
        <circle cx="10" cy="9" r="2.2" fill="#B23B2E"></circle>{" "}
      </svg>{" "}
    </div>{" "}
  </section>{" "}

  {" "}
  <section style="max-width:1440px; margin:0 auto; padding:52px 32px 72px;">{" "}
    <div style="text-align:center; max-width:720px; margin:0 auto 52px;" data-reveal="">{" "}
      <div style="display:flex; align-items:center; justify-content:center; gap:8px; font-size:13px; font-weight:700; letter-spacing:0.14em; text-transform:uppercase; color:#B23B2E; margin-bottom:18px;"><span style="width:6px; height:6px; border-radius:50%; background:#B23B2E; animation:flagPulse 1.8s ease-in-out infinite; display:inline-block;"></span>{P.arms.eyebrow}</div>{" "}
      <h2 style="font-family:'Sora', sans-serif; font-weight:700; letter-spacing:-0.01em; font-size:clamp(21px,2.6vw,29px); line-height:1.15; margin:0 0 16px;">{P.arms.title}</h2>{" "}
      <p style="font-size:17px; line-height:1.6; color:#161A22; font-weight:500; margin:0 0 14px;">{P.arms.flow}</p>{" "}
      <p style="font-size:15px; line-height:1.6; color:#4A4F5C; margin:0;">{P.arms.p1}{" "}<a href="/methodology/" style="font-weight:700;">{P.arms.p1Link.label}</a></p>{" "}
      <p style="font-size:15px; line-height:1.6; color:#4A4F5C; margin:14px 0 0;">{P.arms.p2}{" "}<a href="/alignment/" style="font-weight:700;">{P.arms.p2Link.label}</a></p>{" "}
    </div>{" "}

    <div style="position:relative; display:grid; grid-template-columns:repeat(auto-fit, minmax(min(160px, 100%), 1fr)); gap:0; align-items:start;">{" "}
      <div style="position:absolute; top:26px; left:12.5%; width:25%; height:2px; background:repeating-linear-gradient(90deg, #DCD6C8 0 8px, transparent 8px 14px); z-index:0;"></div>{" "}
      <div style="position:absolute; top:26px; left:62.5%; width:25%; height:2px; background:repeating-linear-gradient(90deg, #DCD6C8 0 8px, transparent 8px 14px); z-index:0;"></div>{" "}
      <div aria-hidden="true" style="position:absolute; top:8px; left:50%; transform:translateX(-50%); width:0; height:38px; border-left:1px dashed #B23B2E; opacity:0.55; z-index:0;"></div>{" "}
      <div style="position:absolute; top:22px; left:0; width:9px; height:9px; border-radius:50%; background:#8E2E24; box-shadow:0 0 10px 2px rgba(142,46,36,0.5); z-index:0; animation:travelDotA 4.5s linear infinite; animation-fill-mode:backwards;"></div>{" "}
      <div style="position:absolute; top:22px; left:0; width:9px; height:9px; border-radius:50%; background:#2F5D62; box-shadow:0 0 10px 2px rgba(47,93,98,0.5); z-index:0; animation:travelDotB 4.5s linear infinite; animation-delay:1.2s; animation-fill-mode:backwards;"></div>{" "}
      {(v.workCycle ?? []).map((wc, $index) => (<Fragment key={$index}>{" "}
        <a href={wc?.href} style="text-decoration:none; color:#161A22; display:flex; flex-direction:column; align-items:center; text-align:center; gap:12px; position:relative; z-index:1; padding:0 12px;">{" "}
          <div style={`width:52px; height:52px; border-radius:50%; background:#EFEAE0; border:2px solid ${wc?.color ?? ""}; display:flex; align-items:center; justify-content:center; font-family:'Sora'; font-weight:800; font-size:18px; color:${wc?.color ?? ""}; transition:all 0.2s ease; animation:circlePulse 4.5s ease-in-out infinite; animation-delay:${wc?.pulseDelay ?? ""}s;`} class="hv-home-3">{wc?.num}</div>{" "}
          <div style="font-family:'SF Mono','Roboto Mono',monospace; font-size:11px; font-weight:700; letter-spacing:0.1em; color:#4A4F5C;">{wc?.group}</div>{" "}
          <h3 style="font-family:'Sora', sans-serif; font-weight:700; letter-spacing:-0.01em; font-size:16px; margin:0;">{wc?.name}</h3>{" "}
          <p style="font-size:13px; line-height:1.45; color:#4A4F5C; margin:0; max-width:180px;">{wc?.desc}</p>{" "}
        </a>{" "}
      </Fragment>))}{" "}
    </div>{" "}
    <div style="text-align:center; margin-top:32px;">{" "}
      <a href="/services/" style="font-size:14px; font-weight:700; color:#B23B2E;">{P.arms.more.label}</a>{" "}
    </div>{" "}
  </section>{" "}

  {" "}
  <section style="background:#EFEAE0; padding:76px 0 16px; border-top:1px solid #DCD6C8;">{" "}
    <div style="max-width:1440px; margin:0 auto; padding:0 32px;">{" "}
      <div style="text-align:center; max-width:820px; margin:0 auto 52px;" data-reveal="">{" "}
        <div style="display:flex; align-items:center; justify-content:center; gap:8px; font-size:13px; font-weight:700; letter-spacing:0.14em; text-transform:uppercase; color:#B23B2E; margin-bottom:18px;"><span style="width:6px; height:6px; border-radius:50%; background:#B23B2E; animation:flagPulse 1.8s ease-in-out infinite; display:inline-block;"></span>{P.problem.eyebrow}</div>{" "}
        <h2 style="font-family:'Sora', sans-serif; font-weight:700; letter-spacing:-0.01em; font-size:clamp(21px,2.6vw,29px); line-height:1.15; margin:0 0 12px;">{P.problem.title}</h2>{" "}
        <p style="font-size:14.5px; color:#4A4F5C; margin:0 0 8px;">{P.problem.intro}</p>{" "}
        <p style="font-family:'SF Mono','Roboto Mono',monospace; font-size:11px; line-height:1.55; color:#4A4F5C; margin:0;">{P.problem.note}{" "}<a href="mailto:info@aipolicy.ai">info@aipolicy.ai</a>.</p>{" "}
      </div>{" "}

      <div class="case-diagram" style="position:relative; width:100%; max-width:960px; aspect-ratio:1.6; margin:-20px auto -30px; padding:clamp(12px,3vw,24px) clamp(20px,9vw,90px); box-sizing:border-box; overflow:visible;">{" "}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" style="position:absolute; inset:0; width:100%; height:100%; pointer-events:none; z-index:0;">{" "}
          <ellipse cx="50" cy="50" rx="38" ry="34" fill="none" stroke="#DCD6C8" stroke-width="0.25" stroke-dasharray="0.6 1.8" style="animation:radarSpin 60s linear infinite; transform-origin:50px 50px;"></ellipse>{" "}
          <ellipse cx="50" cy="50" rx="26" ry="23" fill="none" stroke="#DCD6C8" stroke-width="0.22" stroke-dasharray="0.5 1.5" style="animation:radarSpin 44s linear infinite reverse; transform-origin:50px 50px;"></ellipse>{" "}
          {(v.cases ?? []).map((c, $index) => (<Fragment key={$index}>{" "}
            <line x1={c?.lnx} y1={c?.lny} x2="50" y2="50" stroke={c?.lineColor} stroke-width="0.35"></line>{" "}
            <circle cx={c?.lnx} cy={c?.lny} r="0.55" fill={c?.lineColor}></circle>{" "}
          </Fragment>))}{" "}
        </svg>{" "}
        {(v.cases ?? []).map((c, $index) => (<Fragment key={$index}>{" "}
          <div style={`position:absolute; left:${c?.nx ?? ""}%; top:${c?.ny ?? ""}%; width:0; height:0; z-index:1;`}>{" "}
            <div onClick={c?.select} onMouseEnter={c?.select} onKeyDown={c?.selectKey} role="button" tabindex="0" aria-label={c?.ariaLabel} aria-pressed={c?.isActive} class="case-node-circle" style={`position:absolute; left:0; top:0; transform:translate(-50%,-50%); width:56px; height:56px; border-radius:50%; background:${c?.cardBg ?? ""}; border:2px solid ${c?.cardBorder ?? ""}; display:flex; align-items:center; justify-content:center; text-align:center; font-family:'Sora'; font-size:10px; font-weight:800; line-height:1.15; color:${c?.yearColor ?? ""}; cursor:pointer; transition:all 0.15s ease; box-shadow:${c?.cardShadow ?? ""}; padding:2px; box-sizing:border-box; word-break:keep-all; position:relative;`}>{c?.year}<span style={`position:absolute; inset:-2px; border-radius:50%; border:1px solid ${c?.lineColor ?? ""}; opacity:0.5; animation:${c?.pingAnim ?? ""};`}></span></div>{" "}
          </div>{" "}
        </Fragment>))}{" "}
        <div key={`${v.activeCase?.year ?? ""}-${v.activeCase?.title ?? ""}`} class="case-center-card" style="position:absolute; left:50%; top:50%; transform:translate(-50%,-50%); width:210px; background:linear-gradient(165deg, #F6F3EC, #EFEAE0); border-radius:3px; padding:13px 16px 11px; text-align:left; z-index:1; box-shadow:0 20px 40px rgba(22,26,34,0.2), 0 4px 10px rgba(22,26,34,0.1); border-left:3px solid #B23B2E; animation:caseFadeIn 0.35s ease both;">{" "}
          <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:5px;">{" "}
            <span style="font-size:10px; font-weight:700; letter-spacing:0.08em; text-transform:uppercase; color:#B23B2E;">{P.problem.caseFile}</span>{" "}
            <span style="font-family:'SF Mono','Roboto Mono',monospace; font-size:10px; color:#4A4F5C;">{v.activeCase?.year}</span>{" "}
          </div>{" "}
          <div style="font-size:10px; font-weight:700; letter-spacing:0.05em; text-transform:uppercase; color:#4A4F5C; margin-bottom:4px;">{v.activeCase?.place}</div>{" "}
          <h3 style="font-family:'Sora', sans-serif; font-weight:700; letter-spacing:-0.01em; font-size:12.5px; line-height:1.25; margin:0 0 5px;">{v.activeCase?.title}</h3>{" "}
          <p style="font-size:11.5px; line-height:1.45; color:#3A3F4B; margin:0 0 6px;">{v.activeCase?.teaser}</p>{" "}
          <p style="font-size:10.5px; color:#4A4F5C; margin:0; border-top:1px solid #DCD6C8; padding-top:6px;">Source:{" "}{v.activeCase?.source}</p>{" "}
        </div>{" "}
      </div>{" "}
    </div>{" "}
  </section>{" "}

  {" "}
  <section style="background:#F6F3EC; padding:64px 0; border-top:1px solid #DCD6C8;">{" "}
    <div style="max-width:1440px; margin:0 auto; padding:0 32px;">{" "}
      <div style="text-align:center; max-width:720px; margin:0 auto 48px;" data-reveal="">{" "}
        <div style="display:flex; align-items:center; justify-content:center; gap:8px; font-size:13px; font-weight:700; letter-spacing:0.14em; text-transform:uppercase; color:#B23B2E; margin-bottom:18px;"><span style="width:6px; height:6px; border-radius:50%; background:#B23B2E; animation:flagPulse 1.8s ease-in-out infinite; display:inline-block;"></span>{P.sectors.eyebrow}</div>{" "}
        <h2 style="font-family:'Sora', sans-serif; font-weight:700; letter-spacing:-0.01em; font-size:clamp(21px,2.6vw,29px); line-height:1.15; margin:0;">{P.sectors.title}</h2>{" "}
      </div>{" "}

      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(min(260px, 100%), 1fr)); gap:14px; max-width:1180px; margin:0 auto;">{" "}
        {(v.sectors ?? []).map((s, $index) => (<Fragment key={$index}>{" "}
          <button type="button" onClick={s?.openDetail} class="sector-row hv-home-4" style="display:flex; flex-direction:column; align-items:flex-start; gap:8px; padding:10px 16px; border:1px solid #DCD6C8; background:#F6F3EC; text-align:left; cursor:pointer; width:100%; font-family:'Sora'; box-sizing:border-box; transition:border-color 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease;">{" "}
            <div style="display:flex; align-items:center; justify-content:space-between; width:100%;">{" "}
              <span class="sector-num" style="font-family:'SF Mono','Roboto Mono',monospace; font-size:11px; color:#4A4F5C; transition:color 0.15s ease;">{s?.numLabel}</span>{" "}
              <span class="sector-arrow" style="font-size:15px; color:#B23B2E; transition:color 0.15s ease;">→</span>{" "}
            </div>{" "}
            <span class="sector-icon" style={`flex-shrink:0; width:32px; height:32px; border-radius:50%; background:${s?.iconBg ?? ""}; box-shadow:${s?.iconGlow ?? ""}; display:flex; align-items:center; justify-content:center; color:#F6F3EC; transition:color 0.15s ease;`}>{" "}
              {(s?.isHiring) && (<Fragment><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="3" y="7" width="14" height="9" rx="1"></rect><path d="M7 7V5.5C7 4.7 7.7 4 8.5 4h3C12.3 4 13 4.7 13 5.5V7"></path><line x1="3" y1="11" x2="17" y2="11"></line></svg></Fragment>)}{" "}
              {(s?.isCredit) && (<Fragment><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="10" cy="10" r="7"></circle><path d="M7.5 12.5l5-5M8 8h.01M12 12h.01"></path></svg></Fragment>)}{" "}
              {(s?.isHealthcare) && (<Fragment><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M10 4v12M4 10h12"></path></svg></Fragment>)}{" "}
              {(s?.isJustice) && (<Fragment><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><line x1="10" y1="3" x2="10" y2="16"></line><line x1="4" y1="6" x2="16" y2="6"></line><path d="M4 6l-2.5 5a2.5 2.5 0 0 0 5 0L4 6zM16 6l-2.5 5a2.5 2.5 0 0 0 5 0L16 6z"></path><line x1="7" y1="17" x2="13" y2="17"></line></svg></Fragment>)}{" "}
              {(s?.isEducation) && (<Fragment><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2 7l8-3.5L18 7l-8 3.5L2 7z"></path><path d="M5.5 8.7V13c0 1 2 2 4.5 2s4.5-1 4.5-2V8.7"></path></svg></Fragment>)}{" "}
              {(s?.isPublic) && (<Fragment><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M4 16V8l6-4 6 4v8"></path><line x1="2" y1="16" x2="18" y2="16"></line><line x1="8" y1="16" x2="8" y2="11"></line><line x1="12" y1="16" x2="12" y2="11"></line></svg></Fragment>)}{" "}
              {(s?.isHousing) && (<Fragment><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M3 9.5L10 4l7 5.5"></path><path d="M5 8.5V16h10V8.5"></path></svg></Fragment>)}{" "}
              {(s?.isSurveillance) && (<Fragment><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5z"></path><circle cx="10" cy="10" r="2.3"></circle></svg></Fragment>)}{" "}
              {(s?.isGenerative) && (<Fragment><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M10 2v5M10 13v5M2 10h5M13 10h5M4.5 4.5l3.5 3.5M12 12l3.5 3.5M15.5 4.5L12 8M8 12l-3.5 3.5"></path></svg></Fragment>)}{" "}
              {(s?.isMobility) && (<Fragment><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M3 12l1.5-5A2 2 0 0 1 6.4 5.5h7.2a2 2 0 0 1 1.9 1.5L17 12"></path><rect x="2.5" y="12" width="15" height="3.5" rx="1"></rect><circle cx="6" cy="15.5" r="1.3"></circle><circle cx="14" cy="15.5" r="1.3"></circle></svg></Fragment>)}{" "}
              {(s?.isEnergy) && (<Fragment><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M11 2L4 12h5l-1 6 7-10h-5l1-6z"></path></svg></Fragment>)}{" "}
              {(s?.isDefence) && (<Fragment><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M10 2l7 3v5c0 4.5-3 7-7 8-4-1-7-3.5-7-8V5l7-3z"></path></svg></Fragment>)}{" "}
            </span>{" "}
            <div>{" "}
              <span class="sector-name" style="display:block; font-size:15.5px; font-weight:700; color:#161A22; transition:color 0.15s ease; margin-bottom:4px;">{s?.name}</span>{" "}
              <span class="sector-desc" style="display:block; font-size:12px; line-height:1.4; color:#4A4F5C; transition:color 0.15s ease;">{s?.desc}</span>{" "}
            </div>{" "}
          </button>{" "}
        </Fragment>))}{" "}
      </div>{" "}
    </div>{" "}

    {(v.activeSector) && (<Fragment>{" "}
      <div onClick={v.closeSectorDetail} style="position:fixed; inset:0; background:rgba(22,26,34,0.55); z-index:100; display:flex; align-items:center; justify-content:center; padding:24px;">{" "}
        <div onClick={v.stopPropagation} role="dialog" aria-modal="true" aria-label="Sector risk brief" style="background:linear-gradient(165deg, #F9F7F1, #F1ECE2); max-width:560px; width:100%; padding:36px; position:relative; border-radius:6px; box-shadow:0 40px 90px rgba(0,0,0,0.4), 0 10px 24px rgba(0,0,0,0.15), inset 0 1px 0 rgba(255,255,255,0.6);">{" "}
          <button type="button" onClick={v.closeSectorDetail} aria-label="Close" style="position:absolute; top:16px; right:18px; background:none; border:none; font-size:18px; color:#4A4F5C; cursor:pointer;">✕</button>{" "}
          <div style="font-size:11.5px; font-weight:700; letter-spacing:0.08em; text-transform:uppercase; color:#B23B2E; margin-bottom:10px;">{P.sectors.brief}</div>{" "}
          <h3 style="font-family:'Sora', sans-serif; font-weight:700; letter-spacing:-0.01em; font-size:22px; margin:0 0 14px;">{v.activeSector?.name}</h3>{" "}
          <p style="font-size:15.5px; line-height:1.62; color:#3A3F4B; margin:0 0 8px; text-wrap:pretty;">{v.activeSector?.desc}</p>{" "}
          <p style="font-size:15.5px; line-height:1.62; color:#3A3F4B; margin:0 0 20px; text-wrap:pretty;">{v.activeSector?.detail}</p>{" "}
          <a href="/report-bias/" style="text-decoration:none; background:#B23B2E; color:#F6F3EC; font-size:13.5px; font-weight:700; padding:12px 20px; border-radius:2px; display:inline-block;">{P.sectors.report.label}</a>{" "}
        </div>{" "}
      </div>{" "}
    </Fragment>)}{" "}
  </section>{" "}

  {" "}
  <section style="background:#161A22; color:#F6F3EC; padding:76px 0 80px; position:relative; overflow:hidden;">{" "}
    <div style="position:absolute; inset:0; background:radial-gradient(circle at 78% 18%, rgba(178,59,46,0.18), transparent 58%); pointer-events:none;"></div>{" "}
    <div style="position:absolute; top:0; left:0; right:0; height:1px; background:linear-gradient(90deg, transparent, rgba(178,59,46,0.6), transparent);"></div>{" "}
    <div style="max-width:1180px; margin:0 auto; padding:0 32px; position:relative; z-index:1;">{" "}
      <div style="max-width:640px; margin:0 0 44px;" data-reveal="">{" "}
        <div style="display:flex; align-items:center; gap:8px; font-size:13px; font-weight:700; letter-spacing:0.14em; text-transform:uppercase; color:#E8785A; margin-bottom:18px;"><span style="width:6px; height:6px; border-radius:50%; background:#B23B2E; animation:flagPulse 1.8s ease-in-out infinite; display:inline-block;"></span>{P.start.eyebrow}</div>{" "}
        <h2 style="font-family:'Sora', sans-serif; font-weight:700; letter-spacing:-0.015em; font-size:clamp(21px,2.6vw,29px); line-height:1.15; margin:0 0 12px;">{P.start.title}</h2>{" "}
        <p style="font-size:15px; line-height:1.6; color:#C9CDD6; margin:0; text-wrap:pretty;">{P.start.intro}</p>{" "}
      </div>{" "}

      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(min(260px, 100%), 1fr)); gap:18px;">{" "}

        <a href="/report-bias/" style="text-decoration:none; color:#F6F3EC; display:flex; flex-direction:column; background:linear-gradient(165deg, #1B2029, #12151C); border:1px solid #2A2F3A; border-top:2px solid #B23B2E; padding:26px 24px 24px; transition:transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;" class="hv-home-5">{" "}
          <span style="font-family:'SF Mono','Roboto Mono',monospace; font-size:10px; letter-spacing:0.12em; color:#8890A0; margin-bottom:16px;">{P.start.paths[0].tag}</span>{" "}
          <span style="font-family:'Sora'; font-weight:700; font-size:19px; letter-spacing:-0.01em; line-height:1.25; margin-bottom:10px;">{P.start.paths[0].title}</span>{" "}
          <span style="font-size:13.5px; line-height:1.55; color:#C9CDD6; margin-bottom:20px;">{P.start.paths[0].desc}</span>{" "}
          <span style="margin-top:auto; font-size:13.5px; font-weight:700; color:#E8785A; display:inline-flex; align-items:center; gap:7px;">{P.start.paths[0].cta}{" "}<span aria-hidden="true" class="cta-arrow" style="display:inline-block; transition:transform 0.2s ease;">→</span></span>{" "}
        </a>{" "}

        <a href="/advisory/" style="text-decoration:none; color:#F6F3EC; display:flex; flex-direction:column; background:linear-gradient(165deg, #1B2029, #12151C); border:1px solid #2A2F3A; border-top:2px solid #4A4F5C; padding:26px 24px 24px; transition:transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;" class="hv-home-6">{" "}
          <span style="font-family:'SF Mono','Roboto Mono',monospace; font-size:10px; letter-spacing:0.12em; color:#8890A0; margin-bottom:16px;">{P.start.paths[1].tag}</span>{" "}
          <span style="font-family:'Sora'; font-weight:700; font-size:19px; letter-spacing:-0.01em; line-height:1.25; margin-bottom:10px;">{P.start.paths[1].title}</span>{" "}
          <span style="font-size:13.5px; line-height:1.55; color:#C9CDD6; margin-bottom:20px;">{P.start.paths[1].desc}</span>{" "}
          <span style="margin-top:auto; font-size:13.5px; font-weight:700; color:#E8785A; display:inline-flex; align-items:center; gap:7px;">{P.start.paths[1].cta}{" "}<span aria-hidden="true" class="cta-arrow" style="display:inline-block; transition:transform 0.2s ease;">→</span></span>{" "}
        </a>{" "}

        <a href="/intelligence-hub/" style="text-decoration:none; color:#F6F3EC; display:flex; flex-direction:column; background:linear-gradient(165deg, #1B2029, #12151C); border:1px solid #2A2F3A; border-top:2px solid #4A4F5C; padding:26px 24px 24px; transition:transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;" class="hv-home-7">{" "}
          <span style="font-family:'SF Mono','Roboto Mono',monospace; font-size:10px; letter-spacing:0.12em; color:#8890A0; margin-bottom:16px;">{P.start.paths[2].tag}</span>{" "}
          <span style="font-family:'Sora'; font-weight:700; font-size:19px; letter-spacing:-0.01em; line-height:1.25; margin-bottom:10px;">{P.start.paths[2].title}</span>{" "}
          <span style="font-size:13.5px; line-height:1.55; color:#C9CDD6; margin-bottom:20px;">{P.start.paths[2].desc}</span>{" "}
          <span style="margin-top:auto; font-size:13.5px; font-weight:700; color:#E8785A; display:inline-flex; align-items:center; gap:7px;">{P.start.paths[2].cta}{" "}<span aria-hidden="true" class="cta-arrow" style="display:inline-block; transition:transform 0.2s ease;">→</span></span>{" "}
        </a>{" "}

      </div>{" "}

      <div style="margin-top:26px; display:flex; align-items:center; gap:10px; flex-wrap:wrap; font-size:13px; color:#A8AEBA;">{" "}
        <span>{P.start.notSure}</span>{" "}
        <a href="/contact/" style="color:#E8785A; font-weight:700; text-decoration:none;">{P.start.contact.label}</a>{" "}
      </div>{" "}
    </div>{" "}
  </section>{" "}

  {" "}
  
</div>
</Fragment>
    );
  }
}
