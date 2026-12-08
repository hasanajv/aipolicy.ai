#!/usr/bin/env node
// Builds design/film/source/film-data.json (and film-data.js, the same data for the film page opened from file://)
// from the site's own files, so wording and structure changes on the site reach the film without touching film code.
//
//   node design/film/source/build-film-data.mjs            (FILM_API=<api base> also asks GET /v1/app/latest)
//
// Reads: site/src/content/features.json (both profiles, onWhenData lists), arms/databases.json (cards: the 8 databases
// in their 4 groups, approved names, Phase 2 additions with their switches), arms/observatories.json (the 4
// observatories, approved names and one-liners; researchTool), research/library-ui.json, app-promo.json, home.json
// (kinetic words), navigation.json (Search, Report AI bias, Ask aipolicy labels) and film-beats.json (the beat list:
// template, chapter, feature key, seconds per cut). Nothing here is typed by hand except film-beats.json.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const C = (f) => path.join(ROOT, 'site/src/content', f);
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const inputs = [];
const load = (f) => { inputs.push(f); return read(f); };

const F = load(C('features.json'));
const DB = load(C('arms/databases.json')).cards;
const OBS = load(C('arms/observatories.json'));
const LIB = load(C('research/library-ui.json')).library;
const APP = load(C('app-promo.json'));
const HOME = load(C('home.json'));
const NAV = load(C('navigation.json'));
const BEATS = load(path.join(HERE, 'film-beats.json'));

// ---- which features are on in each profile (as site/src/lib/features.js decides at build time)
const dataOn = (k) => {
  const w = F.features[k]?.onWhenData; if (!w) return false;
  try { const d = read(C(w.file)); return Array.isArray(d?.[w.list]) && d[w.list].length > 0; } catch { return false; }
};
const baseOn = Object.keys(F.features).filter((k) => F.features[k].on === true || dataOn(k));
const profiles = { pre: [...baseOn].sort(), launch: [...new Set([...baseOn, ...(F.profiles.launch.on ?? [])])].sort() };

// ---- labels from the navigation (Search, Report AI bias, Ask aipolicy)
const navLabels = {};
(function walk(x) { if (Array.isArray(x)) return x.forEach(walk); if (x && typeof x === 'object') { if (x.href && x.label && !navLabels[x.href]) navLabels[x.href] = x.label; Object.entries(x).forEach(([k, v]) => { if (!k.startsWith('_')) walk(v); }); } })(NAV);

// ---- the databases in their groups; a database of a switched-off feature carries its key and is left out where off
const DB_FEATURE = { 'bias-registry': 'biasReporting', 'where-to-turn': 'whereToTurn', 'public-procurement': 'publicProcurement' };
const databases = DB.groups.map((g) => ({ id: g.id, title: g.title, color: g.color,
  items: g.items.map((id) => ({ id, name: DB.items[id].name, ...(DB_FEATURE[id] ? { feature: DB_FEATURE[id] } : {}),
    // the views the owner listed for the film (Phase 7: "Compare proposals", Phase 10 C), under their database, when live
    views: (DB.items[id].parts ?? []).filter((p) => p.liveWhen === 'compareProposals').map((p) => ({ name: p.label, feature: p.liveWhen })) })) }));

// ---- the observatories (approved names and one-liners)
const observatories = OBS.items.map((o) => ({ slug: o.slug, name: o.name, line: o.short }));

// ---- Research & Analysis: the library, AI Research Intelligence, the Index (only with a public edition), the data
// tools, the Research Lab's built-in experiments, charts others can embed
const research = [
  { title: 'Library', items: [{ name: LIB.title }, { name: OBS.researchTool.title }, { name: 'aipolicy AI Accountability Index', feature: 'accountabilityIndex' }] },
  { title: 'Data tools', items: ['Compare jurisdictions', 'Timeline', 'Trends', 'Signals'].map((name) => ({ name })) },
  { title: 'Research Lab', feature: 'researchLab', items: [{ name: 'Built-in experiments', feature: 'researchLab' }] },
  { title: 'Charts others can embed', feature: 'chartEmbeds', items: [{ name: 'Embed a chart, with its source', feature: 'chartEmbeds' }] },
];

// ---- For you
const forYou = [
  { title: 'Use the records', items: [{ name: navLabels['/search/'] ?? 'Search' }, { name: 'Cite' }, { name: 'Download' }, { name: 'Open API' }] },
  { title: 'Was an algorithm used on me?', feature: 'officeLookup', items: [{ name: 'Find an office, see what it published, know your rights', feature: 'officeLookup' }] },
  { title: navLabels['/report-bias/'] ?? 'Report AI bias', feature: 'biasReporting', items: [{ name: 'Anonymous, with consent for each use', feature: 'biasReporting' }] },
  { title: navLabels['/ask/'] ?? 'Ask aipolicy', feature: 'ask', items: [{ name: 'Answers from the published records, each cited', feature: 'ask' }] },
];

// ---- the app chapter: only with a current version (GET /v1/app/latest); without the API it is left out
let appCurrent = null;
if (process.env.FILM_API) {
  try {
    const r = await fetch(`${process.env.FILM_API.replace(/\/$/, '')}/v1/app/latest`);
    const j = r.ok ? await r.json() : null;
    if (j && (j.version || j.item?.version)) appCurrent = { version: j.version ?? j.item.version };
  } catch { /* unreachable: no current version known, chapter left out */ }
}
// the QR code to https://aipolicy.ai/get-app/, made here with the site's own qrcode package (no outside service);
// one horizontal stroke per run of dark modules, so the film can draw it in
const QR = createRequire(path.join(ROOT, 'site/package.json'))('qrcode');
const q = QR.create('https://aipolicy.ai/get-app/', { errorCorrectionLevel: 'M' }), qs = q.modules.size, M = 2;
let qrPath = '';
for (let y = 0; y < qs; y++) { let x = 0; while (x < qs) { if (q.modules.get(y, x)) { let e = x; while (e < qs && q.modules.get(y, e)) e++; qrPath += `M${x + M} ${y + M + 0.5}h${e - x}`; x = e; } else x++; } }
const app = { qrPath, qrSize: qs + 2 * M, current: !!appCurrent, version: appCurrent?.version ?? null, eyebrow: APP.eyebrow, titleLead: APP.titleLead, titleAccent: APP.titleAccent,
  download: APP.download, qr: APP.qr, url: 'aipolicy.ai/get-app/', qrUrl: 'https://aipolicy.ai/get-app/' };

// ---- end card: the home heading's kinetic word (owner, 7 Dec 2026)
const end = { words: HOME.kineticWords, still: HOME.kineticStill };

const data = {
  _note: 'GENERATED by build-film-data.mjs from the site\'s files; do not edit. Change the site files or film-beats.json and re-run bash design/film/render-all.sh.',
  profiles, chapters: BEATS.chapters, beats: BEATS.beats,
  databases, observatories, research, forYou, app, end,
};
const json = JSON.stringify(data, null, 1);
const sum = crypto.createHash('sha256').update(json).digest('hex').slice(0, 16);
fs.writeFileSync(path.join(HERE, 'film-data.json'), json + '\n');
fs.writeFileSync(path.join(HERE, 'film-data.js'), `// GENERATED by build-film-data.mjs (checksum ${sum}); the film page reads this.\nwindow.FILM_DATA = ${json};\n`);
console.log(`film-data.json ${sum} · pre: ${profiles.pre.join(',') || '(none)'} · launch: ${profiles.launch.join(',')} · app chapter: ${app.current ? 'yes' : 'no'}`);
