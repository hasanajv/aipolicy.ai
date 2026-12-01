// Interactive island recreated from design reference pages/Home.dc.html.
// The class mirrors the reference's Component (state + renderVals); markup is unchanged.
import { Component, Fragment } from 'preact';
import home from '../content/home.json';
import { Brand, brandify } from './Brand.jsx';
import ArchDiagram from './home/ArchDiagram.jsx';
import { Status } from './home/Status.jsx';
import ARCH from '../content/architecture.json';
const P = home.page; // page wording, shared with the app home (AppHome.jsx)

// Copy and data live in src/content/home.json.
// The hero's right column: the mini architecture diagram (home/ArchDiagram.jsx) and, under it, the two buttons of
// HeroCtas.astro (passed in as the "engine" slot). The phone mock-up moved to /get-app/ (owner, 1 Dec 2026).
const SECTORS = home.sectors, KINETIC_WORDS = home.kineticWords, SECTOR_CASE_COUNTS = home.sectorCaseCounts;
// The status of each arm (live / in build), one source for the hero and the architecture: content/architecture.json.
const ARM_STATUS = Object.fromEntries(ARCH.arms.map((a) => [a.href, a.status]));

export default class HomePage extends Component {
  state = { servicesMenuOpen: false, activeSectorIdx: null, hoveredSectorIdx: null, kineticIdx: 0, subscribed: false };

  componentDidMount() {
    this._onKeyDown = (e) => {
      if (e.key === 'Escape') { this.setState({ activeSectorIdx: null, servicesMenuOpen: false }); }
    };
    document.addEventListener('keydown', this._onKeyDown);

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Every section is complete at rest (owner request 1 Dec 2026): nothing is hidden until it is scrolled to.
    // Auto-rotation (headline word, illustrative engine panel) is motion: it stays off when the visitor asks for reduced motion.
    if (reduceMotion) return;
    this._kineticInterval = setInterval(() => {
      this.setState(function(s){ return { kineticIdx: (s.kineticIdx + 1) % KINETIC_WORDS.length }; });
    }, 4200);
  }

  componentWillUnmount() {
    if (this._kineticInterval) clearInterval(this._kineticInterval);
    if (this._onKeyDown) document.removeEventListener('keydown', this._onKeyDown);
  }

  renderVals() {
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
      sectors,
      activeSector,
      closeSectorDetail: () => this.setState({ activeSectorIdx: null }),
      stopPropagation: (e) => e.stopPropagation(),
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
    <svg aria-hidden="true" focusable="false" width="420" height="420" viewBox="0 0 420 420" style="position:absolute; top:-160px; left:-160px; opacity:0.5; pointer-events:none;">{" "}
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
        <div style="font-family:'Sora'; font-size:12px; font-weight:700; letter-spacing:0.13em; text-transform:uppercase; color:#B23B2E; margin-bottom:14px; position:relative; z-index:1;">{P.hero.eyebrow}</div>{" "}
        {/* Hero (owner request 1 Dec 2026): the aipolicy name first, then the four arms appear one after another underneath.
            The arms are in the server HTML and end fully visible (CSS animation on load, never on scroll); with
            prefers-reduced-motion they are simply there. Order and wording: content/home.json page.hero.arms (DRAFT). */}
        <h1 class="hero-brand"><Brand /></h1>{" "}
        <p class="hero-tag"><span key={v.kineticWord} class="hero-tag__word">{v.kineticWord}</span>{" "}{P.hero.titleRest}</p>{" "}
        <p style="font-size:15.5px; line-height:1.62; color:#4A4F5C; max-width:540px; margin:0 0 26px; position:relative; z-index:1; text-wrap:pretty;">{brandify(P.hero.intro)}</p>{" "}
        <nav class="hero-arms" aria-label={P.hero.armsLabel}>{" "}
          <ol>{" "}
            {P.hero.arms.map((a, i) => (
              <li key={a.href} style={`--i:${i}; --c:${a.color};`}>{" "}
                <a href={a.href} class="hero-arm">{" "}
                  <span class="hero-arm__num" aria-hidden="true">{a.num}</span>{" "}
                  <span class="hero-arm__body"><span class="hero-arm__name">{a.name}{" "}<Status s={ARM_STATUS[a.href]} /></span><span class="hero-arm__text">{brandify(a.text)}</span></span>{" "}
                  <span class="hero-arm__go" aria-hidden="true">→</span>{" "}
                </a>{" "}
              </li>
            ))}{" "}
          </ol>{" "}
        </nav>{" "}
        <div style="display:flex; align-items:center; gap:14px; flex-wrap:wrap; position:relative; z-index:1;">{" "}
          <a href={P.hero.primary.href} style="display:inline-flex; align-items:center; gap:9px; text-decoration:none; background:#B23B2E; color:#F6F3EC; font-size:15px; font-weight:700; padding:15px 26px; border-radius:2px; white-space:nowrap; box-shadow:0 10px 30px rgba(178,59,46,0.28); transition:transform 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;" class="hv-home-1">{P.hero.primary.label}{" "}<span aria-hidden="true" class="cta-arrow" style="display:inline-block; transition:transform 0.2s ease;">→</span></a>{" "}
          <a href={P.hero.secondary.href} style="display:inline-flex; align-items:center; gap:9px; text-decoration:none; background:#161A22; color:#F6F3EC; font-size:15px; font-weight:700; padding:15px 26px; border-radius:2px; white-space:nowrap; box-shadow:0 10px 30px rgba(22,26,34,0.22); transition:transform 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;" class="hv-home-2">{P.hero.secondary.label}{" "}<span aria-hidden="true" style="display:inline-block; transition:transform 0.2s ease;">→</span></a>{" "}
        </div>{" "}
      </div>{" "}

      <div class="hero-engine"><ArchDiagram variant="mini" />{this.props.engine}</div>{" "}

    </div>{" "}

    <div style="margin-top:26px; display:flex; justify-content:center; position:relative;">{" "}
      <svg aria-hidden="true" focusable="false" width="20" height="28" viewBox="0 0 20 28" style="animation:bounceDown 1.8s ease-in-out infinite;">{" "}
        <rect x="1" y="1" width="18" height="26" rx="9" fill="none" stroke="#8890A0" stroke-width="1.4"></rect>{" "}
        <circle cx="10" cy="9" r="2.2" fill="#B23B2E"></circle>{" "}
      </svg>{" "}
    </div>{" "}
  </section>{" "}
  {/* The Ask aipolicy chat is not on the home page (owner decision 1 Dec 2026): it opens as its own page, /ask/. */}

  {/* How aipolicy is built (owner requests of 1 Dec 2026): the expanded architecture diagram, directly under the hero,
      where "The Problem" used to be. It replaces the earlier text-card "How aipolicy is built" section; the mini diagram
      in the hero links down to it, and it links to the written explanation on About (/about/#how-aipolicy-is-built). */}
  <ArchDiagram variant="full" id="architecture" />{" "}

  {" "}
  <section style="background:#F6F3EC; padding:64px 0; border-top:1px solid #DCD6C8;">{" "}
    <div style="max-width:1440px; margin:0 auto; padding:0 32px;">{" "}
      <div style="text-align:center; max-width:720px; margin:0 auto 48px;" data-reveal="">{" "}
        <div style="display:flex; align-items:center; justify-content:center; gap:8px; font-size:13px; font-weight:700; letter-spacing:0.14em; text-transform:uppercase; color:#B23B2E; margin-bottom:18px;"><span style="width:6px; height:6px; border-radius:50%; background:#B23B2E; animation:flagPulse 1.8s ease-in-out infinite; display:inline-block;"></span>{P.sectors.eyebrow}</div>{" "}
        <h2 style="font-family:'Sora', sans-serif; font-weight:700; letter-spacing:-0.01em; font-size:clamp(21px,2.6vw,29px); line-height:1.15; margin:0 0 12px;">{P.sectors.title}</h2>{" "}
        <p style="font-size:15px; line-height:1.6; color:#4A4F5C; margin:0;">{P.sectors.intro}</p>{" "}
      </div>{" "}

      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(min(260px, 100%), 1fr)); gap:14px; max-width:1180px; margin:0 auto;">{" "}
        {(v.sectors ?? []).map((s, $index) => (<Fragment key={$index}>{" "}
          <button type="button" onClick={s?.openDetail} class="sector-row hv-home-4" style="display:flex; flex-direction:column; align-items:flex-start; gap:8px; padding:10px 16px; border:1px solid #DCD6C8; background:#F6F3EC; text-align:left; cursor:pointer; width:100%; font-family:'Sora'; box-sizing:border-box; transition:border-color 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease;">{" "}
            <span style="display:flex; align-items:center; justify-content:space-between; width:100%;">{" "}
              <span class="sector-num" style="font-family:'SF Mono','Roboto Mono',monospace; font-size:11px; color:#4A4F5C; transition:color 0.15s ease;">{s?.numLabel}</span>{" "}
              <span class="sector-arrow" style="font-size:15px; color:#B23B2E; transition:color 0.15s ease;">→</span>{" "}
            </span>{" "}
            <span class="sector-icon" aria-hidden="true" style={`flex-shrink:0; width:32px; height:32px; border-radius:50%; background:${s?.iconBg ?? ""}; box-shadow:${s?.iconGlow ?? ""}; display:flex; align-items:center; justify-content:center; color:#F6F3EC; transition:color 0.15s ease;`}>{" "}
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
            <span style="display:block;">{" "}
              <span class="sector-name" style="display:block; font-size:15.5px; font-weight:700; color:#161A22; transition:color 0.15s ease; margin-bottom:4px;">{s?.name}</span>{" "}
              <span class="sector-desc" style="display:block; font-size:12px; line-height:1.4; color:#4A4F5C; transition:color 0.15s ease;">{s?.desc}</span>{" "}
            </span>{" "}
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

  {" "}
  
</div>
</Fragment>
    );
  }
}
