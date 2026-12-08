// Interactive island recreated from design reference pages/ArmPage.dc.html.
// The class mirrors the reference's Component (state + renderVals); markup is unchanged.
import { Component, Fragment } from 'preact';
import { brandify } from './Brand.jsx';


export default class ArmPage extends Component {
  state = { activeCapIdx: null, activeStepIdx: null, hoveredWsIdx: null };

  renderVals() {
    const ctaHrefResolved = this.props.ctaHref || '/contact/';
    const ctaLabelResolved = this.props.ctaLabel || 'Get in touch';
    const p = this.props;
    const capList = p.capabilities || [];
    const capabilities = capList.map((cap, i) => ({
      ...cap,
      openDetail: () => this.setState({ activeCapIdx: i }),
    }));
    const activeCap = this.state.activeCapIdx !== null ? capList[this.state.activeCapIdx] : null;
    const stepList = p.steps || [];
    const steps = stepList.map((st, i) => ({
      ...st,
      openDetail: () => this.setState({ activeStepIdx: i }),
    }));
    const activeStep = this.state.activeStepIdx !== null ? stepList[this.state.activeStepIdx] : null;
    // Everything visible is Live (owner, 1 Dec 2026): a workstream is shown only when it is Live (or carries no tag).
    const workstreams = (p.workstreams || []).filter((ws) => !ws.tag || ws.tag === 'Live').map((ws, i) => ({
      ...ws,
      // Each workstream states its tag explicitly in content (the reference defaulted the first to "Live").
      tag: ws.tag,
      tagColor: ws.tag === 'Live' ? '#B23B2E' : '#4A4F5C',
      hovered: this.state.hoveredWsIdx === i,
      onEnter: () => this.setState({ hoveredWsIdx: i }),
      onLeave: () => this.setState({ hoveredWsIdx: null }),
    }));
    return {
      ctaHrefResolved, ctaLabelResolved,
      num: p.num, kicker: p.kicker, badge: p.badge, armName: p.armName, armNameRest: (p.armName || '').replace(/^aipolicy/i, ''), intro: p.intro,
      capabilities, whoTagline: p.whoTagline, whoFor: p.whoFor || [], noWho: !!p.noWho,
      steps,
      workstreams, otherArms: (p.otherArms || []).map(function(oa){ return Object.assign({}, oa, { nameRest: (oa.name || '').replace(/^aipolicy/i, '') }); }),
      stats: (p.stats || []).map((st, i, arr) => ({ ...st, borderRight: i === arr.length - 1 ? 'none' : '1px solid #DCD6C8' })),
      isAdvisoryVisual: p.visual === 'advisory',
      isResearchVisual: p.visual === 'research',
      isHubVisual: p.visual === 'hub',
      isRegistryVisual: p.visual === 'registry',
      accentColor: p.accentColor || '#B23B2E',
      activeCap, closeCapDetail: () => this.setState({ activeCapIdx: null }),
      activeStep, closeStepDetail: () => this.setState({ activeStepIdx: null }),
      stopPropagation: (e) => e.stopPropagation(),
    };
  }

  // Accessibility additions: Escape closes the open detail dialog; focus moves into it and back.
  componentDidMount() {
    this._onKey = (e) => {
      if (e.key === 'Escape' && (this.state.activeCapIdx !== null || this.state.activeStepIdx !== null)) {
        this.setState({ activeCapIdx: null, activeStepIdx: null });
      }
    };
    document.addEventListener('keydown', this._onKey);
  }
  componentWillUnmount() { document.removeEventListener('keydown', this._onKey); }
  componentDidUpdate(prevProps, prevState) {
    const wasOpen = prevState.activeCapIdx !== null || prevState.activeStepIdx !== null;
    const isOpen = this.state.activeCapIdx !== null || this.state.activeStepIdx !== null;
    if (isOpen && !wasOpen) {
      this._returnFocus = document.activeElement;
      document.querySelector('[data-dialog] button')?.focus();
    } else if (!isOpen && wasOpen && this._returnFocus) {
      this._returnFocus.focus();
    }
  }

  render() {
    const v = this.renderVals();
    // `bodyOnly` (opt-in, Research & Analysis, 1 Dec 2026): only the programme's body (capabilities, who it is for,
    // steps, workstreams) — the page has its own arm header and the arms are in the menu. Other pages are unchanged.
    // `compact` (opt-in, used by the Research arm): a shorter hero so the block that follows is on the first screen.
    // Layout only — see .arm-c-* in styles/arm-visuals.css. Other arm pages do not pass it and are unchanged.
    // `compact="slim"` (the Bias Registry arm): slimmer still — a small plate and the figures as one line — so the
    // panel that follows (the AI Incident Map) is on the first screen. `ctaRed`: the hero button in the brand red.
    const p0 = this.props;
    const slim = p0.compact === 'slim';
    const cls = (base) => (p0.compact ? `${base}${slim ? ` ${base}--slim` : ''}` : undefined);

    return (
<Fragment>
{!p0.bodyOnly && (<Fragment>
<section class={cls('arm-c-back')} style="max-width:var(--page-max); box-sizing:border-box; margin:0 auto; padding:56px 32px 0;">{" "}
  <a href="/services/" style="text-decoration:none; font-size:0.84375rem; font-weight:700; color:#B23B2E;">← All services</a>
</section>

<section class={cls('arm-c-hero')} style="max-width:var(--page-max); box-sizing:border-box; margin:0 auto; padding:28px 32px 48px; display:grid; grid-template-columns:repeat(auto-fit, minmax(min(280px, 100%), 1fr)); gap:40px; align-items:center;">{" "}
  <div>{" "}
    <div style="display:flex; align-items:center; gap:20px; margin-bottom:20px;">{" "}
      <div style="width:56px; height:56px; border-radius:50%; background:#161A22; color:#F6F3EC; display:flex; align-items:center; justify-content:center; font-family:'Sora', sans-serif; font-weight:800; font-size:1.1875rem; flex-shrink:0;">{v.num}</div>{" "}
      <div style="font-size:0.78125rem; font-weight:700; letter-spacing:0.1em; text-transform:uppercase; color:#4A4F5C;">{v.kicker}{v.badge && <span class="arm-badge" style="margin-left:10px; vertical-align:1px;">{v.badge}</span>}</div>{" "}
    </div>{" "}
    <h1 style="font-family:'Sora', sans-serif; font-weight:700; letter-spacing:-0.01em; font-size:clamp(27px,3.7vw,42px); line-height:1.05; margin:0 0 20px;"><span style="color:#B23B2E;">ai</span>policy{v.armNameRest}</h1>{" "}
    <p style="font-size:0.9375rem; line-height:1.6; color:#4A4F5C; max-width:600px; margin:0 0 32px; text-wrap:pretty;">{v.intro}</p>{" "}
    <div style="display:flex; gap:16px; flex-wrap:wrap;">{" "}
      <a href={v.ctaHrefResolved} class={p0.ctaRed ? 'arm-cta arm-cta--red' : undefined} style="text-decoration:none; background:#161A22; color:#F6F3EC; font-size:0.9375rem; font-weight:700; padding:16px 26px; border-radius:2px; white-space:nowrap; display:inline-block;">{v.ctaLabelResolved}</a>{" "}
    </div>{" "}
  </div>{" "}
  <div class="arm-plate" aria-hidden="true" style={`--accent:${v.accentColor ?? "#B23B2E"};`}>{" "}
    {(v.isAdvisoryVisual) && (<Fragment>{" "}
      <svg viewBox="0 0 200 200" width="100%" height="100%">{" "}
        <defs>{" "}
          <radialGradient id="sweepGrad" cx="0%" cy="0%" r="100%">{" "}
            <stop offset="0%" stop-color="#B23B2E" stop-opacity="0.35"></stop>{" "}
            <stop offset="100%" stop-color="#B23B2E" stop-opacity="0"></stop>{" "}
          </radialGradient>{" "}
        </defs>{" "}
        <path d="M100 30 L160 55 L160 105 C160 145 130 170 100 178 C70 170 40 145 40 105 L40 55 Z" fill="#EFEAE0" stroke="#DCD6C8" stroke-width="1.5"></path>{" "}
        <g style="transform-origin:100px 100px; animation:rotateSlow 6s linear infinite;">{" "}
          <path d="M100 100 L100 40 A60 60 0 0 1 145 100 Z" fill="url(#sweepGrad)"></path>{" "}
        </g>{" "}
        <path d="M100 30 L160 55 L160 105 C160 145 130 170 100 178 C70 170 40 145 40 105 L40 55 Z" fill="none" stroke="#DCD6C8" stroke-width="1.5"></path>{" "}
        <path d="M75 100 L92 118 L128 82" fill="none" stroke="#B23B2E" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" style="animation:pulseNode 3s ease-in-out infinite;"></path>{" "}
      </svg>{" "}
    </Fragment>)}{" "}
    {(v.isResearchVisual) && (<Fragment>{" "}
      <svg viewBox="0 0 200 200" width="100%" height="100%">{" "}
        <line x1="35" y1="170" x2="175" y2="170" stroke="#DCD6C8" stroke-width="1.5"></line>{" "}
        <rect x="50" y="90" width="24" height="80" rx="2" fill="#DCD6C8" style="transform-origin:62px 170px; animation:barGrow 2.4s ease-in-out infinite; animation-delay:0s;"></rect>{" "}
        <rect x="88" y="50" width="24" height="120" rx="2" fill="#B23B2E" style="transform-origin:100px 170px; animation:barGrow 2.4s ease-in-out infinite; animation-delay:0.25s;"></rect>{" "}
        <rect x="126" y="110" width="24" height="60" rx="2" fill="#DCD6C8" style="transform-origin:138px 170px; animation:barGrow 2.4s ease-in-out infinite; animation-delay:0.5s;"></rect>{" "}
        <circle cx="100" cy="42" r="5" fill="#161A22" style="animation:pulseNode 2.4s ease-in-out infinite; animation-delay:0.25s;"></circle>{" "}
      </svg>{" "}
    </Fragment>)}{" "}
    {(v.isHubVisual) && (<Fragment>{" "}
      <svg viewBox="0 0 200 200" width="100%" height="100%">{" "}
        <circle cx="100" cy="100" r="80" fill="#EFEAE0" stroke="#DCD6C8" stroke-width="1.5"></circle>{" "}
        <ellipse cx="100" cy="100" rx="80" ry="30" fill="none" stroke="#DCD6C8" stroke-width="1" style="animation:rotateSlow 12s linear infinite; transform-origin:100px 100px;"></ellipse>{" "}
        <ellipse cx="100" cy="100" rx="80" ry="30" fill="none" stroke="#DCD6C8" stroke-width="1" transform="rotate(60 100 100)" style="animation:rotateSlow 16s linear infinite reverse; transform-origin:100px 100px;"></ellipse>{" "}
        <ellipse cx="100" cy="100" rx="80" ry="30" fill="none" stroke="#DCD6C8" stroke-width="1" transform="rotate(120 100 100)" style="animation:rotateSlow 20s linear infinite; transform-origin:100px 100px;"></ellipse>{" "}
        <line x1="20" y1="100" x2="180" y2="100" stroke="#DCD6C8" stroke-width="1"></line>{" "}
        <circle cx="60" cy="60" r="4" fill="#B23B2E" style="animation:pulseNode 3s ease-in-out infinite;"></circle>{" "}
        <circle cx="140" cy="130" r="3.5" fill="#161A22" opacity="0.6" style="animation:pulseNode 3.6s ease-in-out infinite; animation-delay:0.7s;"></circle>{" "}
        <circle cx="130" cy="65" r="3" fill="#B23B2E" opacity="0.8" style="animation:pulseNode 2.6s ease-in-out infinite; animation-delay:1.2s;"></circle>{" "}
      </svg>{" "}
    </Fragment>)}{" "}
    {(v.isRegistryVisual) && (<Fragment>{" "}
      <svg viewBox="0 0 200 200" width="100%" height="100%">{" "}
        <path d="M40 130 L100 175 L160 130 L160 60 L40 60 Z" fill="#EFEAE0" stroke="#C4BCAA" stroke-width="1.5"></path>{" "}
        <path d="M40 130 L100 105 L160 130" fill="none" stroke="#C4BCAA" stroke-width="1.5"></path>{" "}
        <circle cx="70" cy="20" r="4" fill="#B23B2E" style="animation:dropIn 2.8s ease-in infinite;"></circle>{" "}
        <circle cx="100" cy="10" r="4" fill="#161A22" opacity="0.7" style="animation:dropIn 2.8s ease-in infinite; animation-delay:0.7s;"></circle>{" "}
        <circle cx="130" cy="22" r="4" fill="#B23B2E" opacity="0.85" style="animation:dropIn 2.8s ease-in infinite; animation-delay:1.4s;"></circle>{" "}
      </svg>{" "}
    </Fragment>)}{" "}
    <div style="position:absolute; inset:0; display:flex; align-items:flex-end; justify-content:center; padding-bottom:8px; flex-direction:column; gap:2px; pointer-events:none;">{" "}
    </div>{" "}
  </div>
</section>

<section class={cls('arm-c-stats')} style="border-top:1px solid #DCD6C8; border-bottom:1px solid #DCD6C8; background:#EFEAE0;">{" "}
  <div style="max-width:var(--page-max); box-sizing:border-box; margin:0 auto; padding:0 32px; display:grid; grid-template-columns:repeat(auto-fit, minmax(min(140px, 100%), 1fr));">{" "}
    {(v.stats ?? []).map((st, $index) => (<Fragment key={$index}>{" "}
      <div style={`padding:26px 24px; border-right:${st?.borderRight ?? ""};`}>{" "}
        <div style="font-family:'SF Mono', 'Roboto Mono', monospace; font-size:1.5rem; font-weight:700; color:#161A22;">{st?.value}</div>{" "}
        <div style="font-size:0.78125rem; color:#4A4F5C; margin-top:2px;">{st?.label}</div>{" "}
      </div>{" "}
    </Fragment>))}{" "}
  </div>
</section>
</Fragment>)}
{this.props.children}

<section id="capabilities" style="max-width:var(--page-max); box-sizing:border-box; margin:0 auto; padding:64px 32px;">{" "}
  <div style="font-size:0.8125rem; font-weight:700; letter-spacing:0.14em; text-transform:uppercase; color:#B23B2E; margin-bottom:14px;">Capabilities</div>{" "}
  <h2 style="font-family:'Sora', sans-serif; font-weight:700; letter-spacing:-0.01em; font-size:clamp(20px,2.4vw,25px); line-height:1.15; margin:0 0 10px;">What{" "}<span style="color:#B23B2E;">ai</span>policy{v.armNameRest}{" "}delivers.</h2>{" "}
  <p style="font-size:0.96875rem; color:#4A4F5C; margin:0 0 32px;">A focused portfolio, defensible to regulators, courts and peer review.</p>{" "}
  <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(min(360px, 100%), 1fr)); gap:16px;">{" "}
    {(v.capabilities ?? []).map((cap, $index) => (<Fragment key={$index}>{" "}
      <button type="button" onClick={cap?.openDetail} style={`display:block; text-align:left; background:#EFEAE0; border:1px solid #DCD6C8; border-top:3px solid ${v.accentColor ?? ""}; padding:26px 24px 22px; cursor:pointer; font-family:'Sora'; position:relative; overflow:hidden; transition:transform 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;`} class="hv-armpag-1">{" "}
        <span aria-hidden="true" class="hv-wm" data-n={cap?.n}></span>{" "}
        <span style="display:block; position:relative;">{" "}
          <span style="display:block; font-size:0.9375rem; line-height:1.5; color:#3A3F4B; margin:0 0 16px; padding-right:20px;">{cap?.text}</span>{" "}
          <span style={`font-size:0.75rem; font-weight:700; color:${v.accentColor ?? ""};`}>Details →</span>{" "}
        </span>{" "}
      </button>{" "}
    </Fragment>))}{" "}
  </div>
</section>

{(v.activeCap) && (<Fragment>{" "}
  <div onClick={v.closeCapDetail} style="position:fixed; inset:0; background:rgba(22,26,34,0.55); z-index:100; display:flex; align-items:center; justify-content:center; padding:24px;">{" "}
    <div data-dialog role="dialog" aria-modal="true" onClick={v.stopPropagation} style="background:#F6F3EC; max-width:580px; width:100%; padding:36px; position:relative; border-radius:6px; box-shadow:0 30px 70px rgba(0,0,0,0.35);">{" "}
      <button type="button" onClick={v.closeCapDetail} aria-label="Close" style="position:absolute; top:16px; right:18px; background:none; border:none; font-size:1.125rem; color:#4A4F5C; cursor:pointer;">✕</button>{" "}
      <div style="font-size:0.71875rem; font-weight:700; letter-spacing:0.08em; text-transform:uppercase; color:#B23B2E; margin-bottom:10px;">Capability{" "}{v.activeCap?.n}</div>{" "}
      <h3 style="font-family:'Sora', sans-serif; font-weight:700; letter-spacing:-0.01em; font-size:1.25rem; margin:0 0 14px; line-height:1.3;">{v.activeCap?.text}</h3>{" "}
      <p style="font-size:0.96875rem; line-height:1.6; color:#3A3F4B; margin:0; text-wrap:pretty;">{brandify(v.activeCap?.detail)}</p>{" "}
    </div>{" "}
  </div>
</Fragment>)}

{/* "Who it's for" and "How it works": left out where the page asks (noWho; Research, owner 2 Dec 2026) */}
{!v.noWho && (<section style="background:#EFEAE0; padding:64px 0; border-top:1px solid #DCD6C8; border-bottom:1px solid #DCD6C8;">{" "}
  <div style="max-width:var(--page-max); box-sizing:border-box; margin:0 auto; padding:0 32px; display:grid; grid-template-columns:repeat(auto-fit, minmax(min(300px, 100%), 1fr)); gap:56px;">{" "}
    <div>{" "}
      <div style="font-size:0.8125rem; font-weight:700; letter-spacing:0.14em; text-transform:uppercase; color:#B23B2E; margin-bottom:16px;">Who it's for</div>{" "}
      <p style="font-size:0.9375rem; color:#4A4F5C; font-style:italic; margin:0 0 20px;">{v.whoTagline}</p>{" "}
      <div style="display:flex; flex-direction:column; gap:1px; background:#DCD6C8; border:1px solid #DCD6C8;">{" "}
        {(v.whoFor ?? []).map((w, $index) => (<Fragment key={$index}>{" "}
          <div style="background:#F6F3EC; padding:14px 16px; font-size:0.875rem; font-weight:600; display:flex; align-items:center; gap:10px;"><span style="width:6px; height:6px; border-radius:50%; background:#B23B2E; flex-shrink:0;"></span>{w}</div>{" "}
        </Fragment>))}{" "}
      </div>{" "}
    </div>{" "}
    <div>{" "}
      <div style="font-size:0.8125rem; font-weight:700; letter-spacing:0.14em; text-transform:uppercase; color:#B23B2E; margin-bottom:16px;">How it works</div>{" "}
      <div style="position:relative; display:flex; flex-direction:column; gap:0;">{" "}
        <div style="position:absolute; left:13px; top:8px; bottom:8px; width:1px; background:#DCD6C8;"></div>{" "}
        {(v.steps ?? []).map((st, $index) => (<Fragment key={$index}>{" "}
          <button type="button" onClick={st?.openDetail} style="display:flex; gap:16px; align-items:flex-start; padding:10px 0; position:relative; background:none; border:none; text-align:left; cursor:pointer; width:100%; font-family:'Sora'; color:#161A22;" class="hv-armpag-2">{" "}
            <span style="font-family:'Sora', sans-serif; font-weight:700; font-size:0.75rem; color:#F6F3EC; background:#161A22; width:26px; height:26px; border-radius:50%; display:flex; align-items:center; justify-content:center; flex-shrink:0; position:relative; z-index:1;">{st?.n}</span>{" "}
            <span style="display:block; flex:1;">{" "}
              <span style="font-family:'Sora', sans-serif; font-weight:700; font-size:0.9375rem;">{st?.title}</span>{" "}
              <span style="font-size:0.875rem; color:#4A4F5C;">{" "}—{" "}{st?.desc}</span>{" "}
            </span>{" "}
            <span style="font-size:0.71875rem; font-weight:700; color:#B23B2E; flex-shrink:0; white-space:nowrap; margin-top:2px;">Learn more →</span>{" "}
          </button>{" "}
        </Fragment>))}{" "}
      </div>{" "}
    </div>{" "}
  </div>
</section>)}

{(v.activeStep) && (<Fragment>{" "}
  <div onClick={v.closeStepDetail} style="position:fixed; inset:0; background:rgba(22,26,34,0.55); z-index:100; display:flex; align-items:center; justify-content:center; padding:24px;">{" "}
    <div data-dialog role="dialog" aria-modal="true" onClick={v.stopPropagation} style="background:#F6F3EC; max-width:580px; width:100%; padding:36px; position:relative; border-radius:6px; box-shadow:0 30px 70px rgba(0,0,0,0.35);">{" "}
      <button type="button" onClick={v.closeStepDetail} aria-label="Close" style="position:absolute; top:16px; right:18px; background:none; border:none; font-size:1.125rem; color:#4A4F5C; cursor:pointer;">✕</button>{" "}
      <div style="font-size:0.71875rem; font-weight:700; letter-spacing:0.08em; text-transform:uppercase; color:#B23B2E; margin-bottom:10px;">Step{" "}{v.activeStep?.n}</div>{" "}
      <h3 style="font-family:'Sora', sans-serif; font-weight:700; letter-spacing:-0.01em; font-size:1.25rem; margin:0 0 14px; line-height:1.3;">{v.activeStep?.title}</h3>{" "}
      <p style="font-size:0.96875rem; line-height:1.6; color:#3A3F4B; margin:0; text-wrap:pretty;">{brandify(v.activeStep?.detail)}</p>{" "}
    </div>{" "}
  </div>
</Fragment>)}

{(v.workstreams ?? []).length > 0 && <section style="max-width:var(--page-max); box-sizing:border-box; margin:0 auto; padding:64px 32px;">{" "}
  <div style="font-size:0.8125rem; font-weight:700; letter-spacing:0.14em; text-transform:uppercase; color:#B23B2E; margin-bottom:16px;">Workstreams</div>{" "}
  <h2 style="font-family:'Sora', sans-serif; font-weight:700; letter-spacing:-0.01em; font-size:clamp(20px,2.4vw,25px); line-height:1.15; margin:0 0 10px;">Organised by purpose.</h2>{" "}
  <p style="font-size:0.96875rem; color:#4A4F5C; margin:0 0 36px; max-width:640px;">Outputs, reports and engagements are published here as they're released.</p>{" "}
  <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(min(260px, 100%), 1fr)); gap:16px; align-items:start;">{" "}
    {(v.workstreams ?? []).map((ws, $index) => (<Fragment key={$index}>{" "}
      <div onMouseEnter={ws?.onEnter} onMouseLeave={ws?.onLeave} style="background:#EFEAE0; border:1px solid #DCD6C8; padding:26px 24px; transition:transform 0.2s ease, box-shadow 0.2s ease;" class="hv-armpag-3">{" "}
        <div style={`font-size:0.65625rem; font-weight:700; letter-spacing:0.06em; text-transform:uppercase; color:${ws?.tagColor ?? ""}; margin-bottom:10px;`}>{ws?.tag}</div>{" "}
        <h3 style="font-family:'Sora', sans-serif; font-weight:700; letter-spacing:-0.01em; font-size:1.125rem; margin:0 0 8px;">{ws?.title}</h3>{" "}
        <p style="font-size:0.90625rem; line-height:1.5; color:#4A4F5C; margin:0;">{ws?.desc}</p>{" "}
        {(ws?.hovered) && (<Fragment>{" "}
          <p style="font-size:0.875rem; line-height:1.5; color:#3A3F4B; margin:12px 0 0; padding-top:12px; border-top:1px solid #DCD6C8;">{brandify(ws?.detail)}</p>{" "}
        </Fragment>)}{" "}
      </div>{" "}
    </Fragment>))}{" "}
  </div>
</section>}

{!p0.bodyOnly && (
<section style="max-width:var(--page-max); box-sizing:border-box; margin:0 auto; padding:56px 32px;">{" "}
  <div style="font-size:0.8125rem; font-weight:700; letter-spacing:0.14em; text-transform:uppercase; color:#B23B2E; margin-bottom:20px;">Explore the other arms</div>{" "}
  <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(min(260px, 100%), 1fr)); gap:16px;">{" "}
    {(v.otherArms ?? []).map((oa, $index) => (<Fragment key={$index}>{" "}
      <a href={oa?.href} style={`text-decoration:none; color:#161A22; border:1px solid #DCD6C8; border-top:4px solid ${oa?.accent ?? ""}; padding:24px 22px; background:#EFEAE0; display:flex; flex-direction:column; gap:10px; transition:background 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease;`} class="hv-armpag-4">{" "}
        <div style={`width:34px; height:34px; border-radius:50%; background:${oa?.accent ?? ""}; color:#F6F3EC; display:flex; align-items:center; justify-content:center; font-family:'Sora', sans-serif; font-weight:800; font-size:0.8125rem;`}>{oa?.num}</div>{" "}
        <div style="font-family:'Sora', sans-serif; font-size:1.125rem; font-weight:700;"><span style="color:#B23B2E;">ai</span>policy{oa?.nameRest}</div>{" "}
        <span style={`font-size:0.8125rem; font-weight:700; color:${oa?.accent ?? ""}; margin-top:4px;`}>Open →</span>{" "}
      </a>{" "}
    </Fragment>))}{" "}
  </div>
</section>
)}
</Fragment>
    );
  }
}
