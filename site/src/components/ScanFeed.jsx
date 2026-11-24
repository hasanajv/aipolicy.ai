// Animated "engine" feed: rows arrive as SCANNING…, resolve to their finding, counters tick up.
// Shared by the app home and the website's app band. Illustrative only — the disclaimer always shows.
// Wording and rows come from content/home.json (page.engine, scanTicker, regTicker).
import { Component } from 'preact';
import home from '../content/home.json';
import '../styles/scan-feed.css';
import { brandify } from './Brand.jsx';

const E = home.page.engine;
const POOLS = { bias: home.scanTicker, reg: home.regTicker };
const BASE = { bias: 128940, reg: 41230 };
const HITS = { bias: /FLAG/i, reg: /IN FORCE/i };
const MAX = 5;
const clock = () => new Date().toTimeString().slice(0, 8);

export default class ScanFeed extends Component {
  state = { mode: 'bias', rows: [], scanned: BASE.bias, hits: 0, running: false };
  n = 0; id = 0; inMode = 0; manual = false;

  componentDidMount() {
    this.reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.seed('bias');
    if (this.reduce) return;
    // Only animate while visible on screen and while the tab is in the foreground.
    this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.sync(); }, { threshold: 0.15 });
    this.io.observe(this.root);
    this.onVis = () => this.sync();
    document.addEventListener('visibilitychange', this.onVis);
  }
  componentWillUnmount() { this.stop(); this.io?.disconnect(); document.removeEventListener('visibilitychange', this.onVis); }

  sync() { (this.visible && !document.hidden) ? this.start() : this.stop(); }
  start() { if (this.timer) return; this.setState({ running: true }); this.tick(); this.timer = setInterval(() => this.tick(), 1700); }
  stop() { clearInterval(this.timer); this.timer = null; clearTimeout(this.resolveT); if (this.state.running) this.setState({ running: false }); }

  seed(mode) {
    const pool = POOLS[mode];
    const rows = pool.slice(0, this.reduce ? MAX : 3).map((item) => ({ id: ++this.id, item, done: true }));
    this.n = rows.length;
    this.setState({ mode, rows, scanned: BASE[mode], hits: rows.filter((r) => HITS[mode].test(r.item.tag)).length });
  }

  tick() {
    if (this.props.cycle && !this.manual && ++this.inMode > (this.props.cycleEvery || 5)) {
      this.switchTo(this.state.mode === 'bias' ? 'reg' : 'bias', true);
      return;
    }
    const { mode } = this.state, pool = POOLS[mode];
    const item = { ...pool[this.n++ % pool.length], time: clock() };
    const row = { id: ++this.id, item, done: false };
    this.setState((s) => ({ rows: [row, ...s.rows].slice(0, MAX), scanned: s.scanned + 400 + Math.floor(Math.random() * 1800) }));
    this.resolveT = setTimeout(() => {
      this.setState((s) => ({
        rows: s.rows.map((r) => (r.id === row.id ? { ...r, done: true } : r)),
        hits: s.hits + (HITS[mode].test(item.tag) ? 1 : 0),
      }), () => {
        // Let the surrounding page react to a finding (hero cards beside the phone).
        if (this.props.broadcast) window.dispatchEvent(new CustomEvent('aipolicy:scan-hit', { detail: {
          mode, modeLabel: mode === 'bias' ? E.biasScan : E.regScan, label: item.label, tag: item.tag, color: item.tagColor, time: item.time,
          scanned: this.state.scanned, hits: this.state.hits, hitsLabel: mode === 'bias' ? E.flagged : E.newRules, scannedLabel: E.scanned,
        } }));
      });
    }, 900);
  }

  switchTo(mode, auto = false) {
    if (!auto) this.manual = true;
    this.inMode = 0;
    if (mode === this.state.mode) return;
    this.stop(); this.seed(mode);
    if (!this.reduce) setTimeout(() => this.sync(), 50);
  }

  render() {
    const s = this.state, bias = s.mode === 'bias';
    return (
      <div ref={(el) => (this.root = el)} class={`sf${this.props.compact ? ' sf--compact' : ''}${s.running ? ' is-running' : ''}`} aria-label={E.title} role="group">
        <div class="sf__head">
          <span class="sf__title"><span class="sf__pulse" aria-hidden="true"></span>{brandify(E.title)}</span>
          <span class="sf__count" aria-hidden="true">{s.scanned.toLocaleString('en')} {E.scanned}</span>
        </div>
        {!this.props.compact && (
          <div class="sf__seg" role="tablist">
            <button type="button" role="tab" aria-selected={bias} onClick={() => this.switchTo('bias')}>{E.biasScan}</button>
            <button type="button" role="tab" aria-selected={!bias} onClick={() => this.switchTo('reg')}>{E.regScan}</button>
          </div>
        )}
        <div class="sf__screen" role="tabpanel" key={s.mode}>
          <span class="sf__sweep" aria-hidden="true"></span>
          <ul class="sf__rows" aria-live="off">
            {s.rows.map((r) => (
              <li key={r.id} class={r.done ? 'is-done' : 'is-scan'}>
                <span class="sf__time">{r.item.time}</span>
                <span class="sf__label">{r.item.label}</span>
                <span class="sf__tag" style={r.done ? `color:${r.item.tagColor}; border-color:${r.item.tagColor}` : undefined}>{r.done ? r.item.tag : '···'}</span>
              </li>
            ))}
          </ul>
        </div>
        <div class="sf__foot">
          <span><b class="sf__dot" aria-hidden="true">●</b> {s.hits} {bias ? E.flagged : E.newRules}</span>
          <span class="sf__note">{E.disclaimer}</span>
        </div>
      </div>
    );
  }
}
