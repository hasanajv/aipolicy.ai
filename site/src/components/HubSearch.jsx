// Interactive island: the "Search the tracked corpus" library on the Intelligence Hub page.
// Recreated from design reference pages/IntelligenceHub.dc.html (Component.renderVals, search part).
import { Component, Fragment } from 'preact';
import hub from '../content/arms/intelligence-hub.json';

const SEED_DOCS = hub.seedDocs;
const SEARCH = hub.search; // wording shared with the app's AI Hub screen
// Stage chip colours (visual only).
const STAGE_COLORS = {"Proposed": {"color": "#8A5B12", "bg": "#C98A2E1F"}, "Enacted": {"color": "#2F5D62", "bg": "#2F5D621F"}, "In force": {"color": "#2E7D52", "bg": "#4A9E6E1F"}, "Published": {"color": "#4A4F5C", "bg": "#4A4F5C1F"}};

export default class HubSearch extends Component {
  state = { query: '' };
  renderVals() {
    const q = this.state.query.trim().toLowerCase();
    const results = q ? SEED_DOCS.filter(d =>
      d.title.toLowerCase().includes(q) || d.country.toLowerCase().includes(q) || d.sector.toLowerCase().includes(q) || d.type.toLowerCase().includes(q)
    ).map(d => ({ ...d, stageColor: (STAGE_COLORS[d.stage] || {}).color || '#4A4F5C', stageBg: (STAGE_COLORS[d.stage] || {}).bg || '#4A4F5C1F' })) : [];
    return {
      query: this.state.query,
      onQueryChange: (e) => this.setState({ query: e.target.value }),
      hasQuery: q.length > 0,
      results,
      resultCount: results.length,
      noResults: q.length > 0 && results.length === 0,
    };
  }
  render() {
    const v = this.renderVals();
    return (
<section style="background:#EDE8DB; padding:56px 0;">{" "}
    <div style="max-width:1440px; margin:0 auto; padding:0 32px;">{" "}
      <div style="font-size:13px; font-weight:700; letter-spacing:0.14em; text-transform:uppercase; color:#B23B2E; margin-bottom:18px;">Library</div>{" "}
      <h2 style="font-family:'Sora', sans-serif; font-weight:700; letter-spacing:-0.01em; font-size:clamp(22px,2.8vw,30px); line-height:1.15; margin:0 0 14px;">{SEARCH.title}</h2>{" "}
      <p style="font-size:16px; color:#4A4F5C; margin:0 0 12px; max-width:680px;">{SEARCH.intro}</p>{" "}
      <p style="font-size:14px; color:#4A4F5C; margin:0 0 28px; max-width:680px;">{SEARCH.access}</p>{" "}
      <input type="text" value={v.query} onInput={v.onQueryChange} placeholder={SEARCH.placeholder} aria-label={SEARCH.placeholder} style="width:100%; box-sizing:border-box; font-family:'Sora', sans-serif; font-size:15px; padding:16px 18px; border:1px solid #DCD6C8; background:#F6F3EC; color:#161A22; margin-bottom:24px;" />{" "}
      {(v.hasQuery) && (<Fragment>{" "}
        <div role="status" style="margin-bottom:20px; font-size:13px; color:#4A4F5C;">{v.resultCount}{" "}result(s)</div>{" "}
        <div style="display:flex; flex-direction:column; gap:1px; background:#DCD6C8; border:1px solid #DCD6C8;">{" "}
          {(v.results ?? []).map((r, $index) => (<Fragment key={$index}>{" "}
            <div style="background:#F6F3EC; padding:20px 22px; display:flex; justify-content:space-between; gap:16px; flex-wrap:wrap; align-items:center;">{" "}
              <div>{" "}
                <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:4px;">{" "}
                  <span style="font-weight:700; font-size:14.5px;">{r?.title}</span>{" "}
                  <span style={`font-family:'SF Mono','Roboto Mono',monospace; font-size:9.5px; font-weight:700; letter-spacing:0.04em; text-transform:uppercase; padding:3px 8px; border-radius:10px; color:${r?.stageColor ?? ""}; background:${r?.stageBg ?? ""};`}>{r?.stage}</span>{" "}
                </div>{" "}
                <div style="font-size:12.5px; color:#4A4F5C;">{r?.country}{" "}·{" "}{r?.sector}{" "}·{" "}{r?.type}</div>{" "}
              </div>{" "}
              <div style="display:flex; align-items:center; gap:16px;">{" "}
                <a href="/auth/" title={SEARCH.fullTextTitle} style="display:flex; align-items:center; gap:6px; text-decoration:none; font-size:12px; font-weight:700; color:#4A4F5C;">{" "}
                  <svg width="11" height="11" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="9" width="12" height="8" rx="1.5"></rect><path d="M6.5 9V6.5a3.5 3.5 0 0 1 7 0V9"></path></svg>{" "}
                  Full text{" "}
                </a>{" "}
                <div style="font-family:'SF Mono', 'Roboto Mono', monospace; font-size:12px; color:#B23B2E; white-space:nowrap;">{r?.date}</div>{" "}
              </div>{" "}
            </div>{" "}
          </Fragment>))}{" "}
        </div>{" "}
        {(v.noResults) && (<Fragment>{" "}
          <div style="border:1px dashed #DCD6C8; padding:40px 32px; text-align:center; background:#F6F3EC;">{" "}
            <p style="font-size:15.5px; color:#4A4F5C; margin:0;">No matches in this sample set. The corpus is being built toward 100+ jurisdictions —{" "}<a href="/contact/">contact us</a>{" "}for a custom briefing.</p>{" "}
          </div>{" "}
        </Fragment>)}{" "}
      </Fragment>)}{" "}
      {(v.hasQuery) && (<Fragment>{" "}
      </Fragment>)}{" "}
    </div>{" "}
  </section>
    );
  }
}
