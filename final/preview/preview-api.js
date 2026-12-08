// Shareable preview only: there is no server here, so API calls are answered from data files published with the page
// (copies of the published databases: the Hub's law database and Algorithm Register, and the Incident Map), and site links are mapped to the preview's flat file names.
(function () {
  var realFetch = window.fetch.bind(window), files = {};
  var load = function (n) { return files[n] || (files[n] = realFetch('data/' + n + '.json').then(function (r) { return r.json(); })); };
  var json = function (d, s) { return new Response(JSON.stringify(d), { status: s || 200, headers: { 'content-type': 'application/json' } }); };
  var norm = function (x) { var e = Array.from(x.searchParams.entries()).filter(function (p) { return p[1] !== ''; }).sort(function (a, b) { return a[0].localeCompare(b[0]); });
    return x.pathname + (e.length ? '?' + e.map(function (p) { return p[0] + '=' + p[1]; }).join('&') : ''); };
  var list = function (v) { return (v || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean); };
  var has = function (t, q) { return (t || '').toLowerCase().indexOf(q) >= 0; };
  var PAGE = 25;
  function records(core, q) {
    var region = {}; core.countries.forEach(function (c) { region[c.code] = c.region; });
    var cs = list(q.country).map(function (s) { return s.toUpperCase(); }), kinds = list(q.kind), subs = list(q.subtype), sts = list(q.status);
    var outs = []; list(q.outcome).forEach(function (o) { outs = outs.concat(o === 'verified' ? core.verified : o === 'unresolved' ? core.unresolved : [o]); });
    var text = (q.q || '').trim().toLowerCase();
    var rows = core.allRecords.filter(function (r) {
      if (cs.length && cs.indexOf(r.country) < 0) return false;
      if (q.region && region[r.country] !== q.region) return false;
      if (kinds.length && kinds.indexOf(r.kind) < 0) return false;
      if (subs.length && subs.indexOf(r.subtype) < 0) return false;
      if (sts.length && sts.indexOf(r.status) < 0) return false;
      if (q.sector && (r.sectors || []).indexOf(q.sector) < 0) return false;
      if (q.theme && (r.themes || []).indexOf(q.theme) < 0) return false;
      if (q.ai && r.ai_relation !== q.ai) return false;
      if (q.lang && r.original_language !== q.lang) return false;
      if (outs.length && !(outs.indexOf(r.verification_outcome) >= 0 || (outs.indexOf('not_verified') >= 0 && !r.verification_outcome))) return false;
      if (q.implementation && r.implementation_state !== q.implementation) return false;
      if (q.year_published && String(r.published_on || '').slice(0, 4) !== q.year_published) return false;
      if (q.year_adopted && String(r.adopted_on || '').slice(0, 4) !== q.year_adopted) return false;
      if (q.year_in_force && String(r.in_force_on || '').slice(0, 4) !== q.year_in_force) return false;
      if (text.length >= 2 && !(has(r.title, text) || has(r.original_title, text) || has(r.summary, text))) return false;
      var yr = String(r.adopted_on || r.published_on || r.introduced_on || r.announced_on || '').slice(0, 4);
      if (/^\d{4}$/.test(q.year_from || '') && !(yr && yr >= q.year_from)) return false;
      if (/^\d{4}$/.test(q.year_to || '') && !(yr && yr <= q.year_to)) return false;
      return true;
    });
    if (q.in_force_on_or_before) { var lim = q.in_force_on_or_before, LIVE = ['in_force', 'partially_applicable', 'fully_applicable', 'amended'];
      rows = rows.filter(function (r) { if (!r.in_force_on || LIVE.indexOf(r.status) < 0) return false; var d = String(r.in_force_on); d = d.length === 4 ? d + '-01-01' : d.length === 7 ? d + '-01' : d; return d <= lim; }); }
    var by = function (f) { rows = rows.slice().sort(f); }, asc = q.dir === 'asc';
    var dated = function (k, defAsc) { var up = q.dir ? asc : defAsc; by(function (a, b) { var x = a[k] || '', y = b[k] || ''; if (!x || !y) return (x ? -1 : 0) - (y ? -1 : 0); return up ? String(x).localeCompare(String(y)) : String(y).localeCompare(String(x)); }); };
    var text = function (f) { by(function (a, b) { var c = f(a).localeCompare(f(b)); return q.dir === 'desc' ? -c : c; }); };
    if (q.sort === 'title') text(function (a) { return a.title || ''; });
    else if (q.sort === 'country') text(function (a) { return a.country_name || '~'; });
    else if (q.sort === 'updated') dated('updated_at', false);
    else if (q.sort === 'verified') dated('verification_at', false);
    else if (q.sort === 'in_force') dated('in_force_on', false);
    else if (q.sort === 'adopted') dated('adopted_on', false);
    else if (q.sort === 'recent' && asc) rows = rows.slice().reverse();
    if (q._all) return rows;
    var size = Math.max(1, Math.min(50, Number(q.pageSize) || PAGE));
    var page = Math.max(1, Number(q.page) || 1);
    return { items: rows.slice((page - 1) * size, page * size), total: rows.length, page: page, pageSize: size };
    // eslint-disable-next-line no-unreachable
    return { items: rows.slice((page - 1) * PAGE, page * PAGE), total: rows.length, page: page, pageSize: PAGE };
  }
  function developments(core, q) {
    var cs = list(q.country).map(function (s) { return s.toUpperCase(); }), cats = list(q.category), text = (q.q || '').trim().toLowerCase();
    var rows = core.allDevs.filter(function (d) {
      var when = d.event_on || d.published_on || '';
      return !(cs.length && cs.indexOf(d.country) < 0) && !(q.region && d.region !== q.region) && !(cats.length && cats.indexOf(d.category) < 0) && !(q.sector && (d.sectors || []).indexOf(q.sector) < 0)
        && !(q.since && when < q.since) && !(q.until && when > q.until) && !(text.length >= 2 && !(has(d.headline, text) || has(d.summary, text)));
    });
    var all = rows.length;
    if (q.verified === '1') rows = rows.filter(function (d) { return core.verified.indexOf(d.record_verification_outcome) >= 0; });
    var size = Math.max(1, Math.min(PAGE, Number(q.limit) || PAGE)), page = Math.max(1, Number(q.page) || 1);
    return { items: rows.slice((page - 1) * size, page * size), total: rows.length, totalUnfiltered: all, page: page, pageSize: size };
  }
  function search(core, q) {
    var t = (q.q || '').trim().toLowerCase(); if (t.length < 2) return { records: [], institutions: [], countries: [], developments: [] };
    return {
      records: core.allRecords.filter(function (r) { return has(r.title, t) || has(r.original_title, t) || has(r.summary, t) || has(r.country_name, t); }).slice(0, 40).map(function (r) { return Object.assign({}, r, { slug: r.country_slug }); }),
      institutions: core.institutions.filter(function (i) { return has(i.name, t) || has(i.original_name, t) || has(i.country_name, t); }).slice(0, 20),
      countries: core.countries.filter(function (c) { return has(c.name, t); }).slice(0, 10),
      developments: core.allDevs.filter(function (d) { return has(d.headline, t) || has(d.summary, t); }).slice(0, 20), semantic: false };
  }
  // ================================================================ Site search (/v1/search)
  // The search page asks the two databases directly (answered below, as everywhere). The site-wide index of the server is not part of
  // this copy: laws and documents, institutions and countries are searched here by name and summary; news articles, newsletter editions
  // and research outputs are not searched (their groups are empty).
  function snippet(text, max) { max = max || 220; var s = String(text == null ? '' : text).replace(/[#*_`>]+/g, ' ').replace(/\s+/g, ' ').trim(); if (s.length <= max) return s;
    var cut = s.slice(0, max - 1), at = cut.lastIndexOf(' '); return (at > max / 2 ? cut.slice(0, at) : cut).replace(/[\s,;:–-]+$/, '') + '…'; }
  function siteSearch(core, q, suggest) {
    var text = (q.q || '').trim(), TYPES = ['record', 'institution', 'country', 'news', 'newsletter', 'research'];
    if (text.length < 2 || text.length > 120) return json({ error: 'invalid' }, 400);
    var t = text.toLowerCase(), starts = function (v) { return (v || '').toLowerCase().indexOf(t) === 0 ? 0 : 1; }, HUB = '/intelligence-hub';
    if (suggest) { var pre = function (rows, k, n) { return rows.filter(function (r) { return has(r[k], t); }).sort(function (a, b) { return starts(a[k]) - starts(b[k]) || cmp(a[k], b[k]); }).slice(0, n); };
      return json({ q: text, items: pre(core.countries, 'name', 3).map(function (r) { return { type: 'country', title: r.name, url_path: HUB + '/countries/' + r.slug + '/' }; })
        .concat(pre(core.institutions, 'name', 3).map(function (r) { return { type: 'institution', title: r.name, url_path: HUB + '/institution/?id=' + r.id }; }))
        .concat(core.allRecords.filter(function (r) { return has(r.title, t); }).sort(function (a, b) { return starts(a.title) - starts(b.title) || cmp(b.updated_at || '', a.updated_at || ''); }).slice(0, 8).map(function (r) { return { type: 'record', title: r.title, url_path: HUB + '/record/?id=' + r.id }; })).slice(0, 8) }); }
    var type = q.type || null, country = q.country ? q.country.trim().toUpperCase() : null, limit = q.limit === undefined || q.limit === '' ? 6 : Number(q.limit);
    if ((type && TYPES.indexOf(type) < 0) || (country && !/^([A-Z]{2}|EU|INT)$/.test(country)) || !(limit >= 1 && limit <= 20 && Math.floor(limit) === limit)) return json({ error: 'invalid' }, 400);
    var ws = words(text), hit = function (fields, titles) { if (titles.some(function (v) { return has(v, t); })) return true; if (!ws.length) return false; var s = tokens(fields); return ws.every(function (w) { return s.indexOf(' ' + w) >= 0; }); };
    var inC = function (r) { return !country || r.country === country; }, date = function (r) { return r.in_force_on || r.adopted_on || r.published_on || r.introduced_on || r.announced_on || null; };
    var found = {
      record: core.allRecords.filter(function (r) { return inC(r) && hit([r.title, r.original_title, r.summary], [r.title, r.original_title]); }).sort(function (a, b) { return (has(a.title, t) ? 0 : 1) - (has(b.title, t) ? 0 : 1) || cmp(date(b) || '', date(a) || '') || cmp(a.id, b.id); })
        .map(function (r) { return { type: 'record', id: r.id, title: r.title, snippet: snippet(r.summary), url_path: HUB + '/record/?id=' + r.id, country: r.country, country_name: r.country_name, date: date(r), source_kind: 'original_record' }; }),
      institution: core.institutions.filter(function (r) { return inC(r) && hit([r.name, r.original_name, r.mandate], [r.name, r.original_name]); }).sort(function (a, b) { return (has(a.name, t) ? 0 : 1) - (has(b.name, t) ? 0 : 1) || cmp(a.name, b.name) || cmp(a.id, b.id); })
        .map(function (r) { return { type: 'institution', id: r.id, title: r.name, snippet: snippet(r.mandate), url_path: HUB + '/institution/?id=' + r.id, country: r.country, country_name: r.country_name, date: null, source_kind: 'original_record' }; }),
      country: core.countries.filter(function (r) { return r.slug && (!country || r.code === country) && (has(r.name, t) || r.code === text.toUpperCase()); }).sort(function (a, b) { return starts(a.name) - starts(b.name) || cmp(a.name, b.name); })
        .map(function (r) { return { type: 'country', id: r.code, title: r.name, snippet: r.subregion === r.region ? r.region : r.subregion + ', ' + r.region, url_path: HUB + '/countries/' + r.slug + '/', country: r.code, country_name: r.name, date: null, source_kind: 'original_record' }; }),
      news: [], newsletter: [], research: [] };
    var counts = {}, total = 0; TYPES.forEach(function (k) { counts[k] = found[k].length; total += found[k].length; });
    return json({ q: text, type: type, country: country, total: total, counts: counts,
      groups: TYPES.filter(function (k) { return !type || k === type; }).map(function (k) { return { type: k, count: counts[k], items: found[k].slice(0, limit) }; }) });
  }
  // ================================================================ The full explorer (publish3, 2 Dec 2026)
  // data/explorer.json (capture-explorer.mjs): every published row of the six observatory-scaffold databases and of every
  // table tracker of the observatories, with the unfiltered facets; lists, facets and pages are counted here as the server
  // counts them (each facet without its own filter). Search looks at the title and summary (the server's text search also
  // reads a few more fields). Law & Standards facets (facets=1) are counted from data/core.json.
  var xtData; var xtLoad = function () { return xtData || (xtData = load('extra').catch(function () { return { exact: {}, text: {} }; })); };
  var exData; var exLoad = function () { return exData || (exData = load('explorer').catch(function () { return { obs: {}, trackers: {}, intel: {}, exact: {} }; })); };
  var low = function (t) { return String(t == null ? '' : t).toLowerCase(); };
  function obsList(D, q) {
    var text = (q.q || '').trim().toLowerCase(), names = D.facetNames;
    var test = function (r, skip) {
      if (text.length >= 2 && !(low(r.title).indexOf(text) >= 0 || low(r.summary).indexOf(text) >= 0 || r.id === text.toUpperCase())) return false;
      var cs = list(q.country).map(function (c) { return c.toUpperCase(); }); if (cs.length && skip !== 'country' && cs.indexOf(r.country) < 0) return false;
      for (var i = 0; i < names.length; i++) { var v = list(q[names[i]]); if (v.length && skip !== names[i] && v.indexOf(String(r[names[i]])) < 0) return false; }
      if (skip !== 'year') { if (/^\d{4}$/.test(q.year_from || '') && !(r.year && r.year >= Number(q.year_from))) return false; if (/^\d{4}$/.test(q.year_to || '') && !(r.year && r.year <= Number(q.year_to))) return false; }
      return true; };
    var rows = D.items.filter(function (r) { return test(r); });
    var s = q.sort || (D.dated ? '-date' : 'title'), desc = s.charAt(0) === '-', k = s.replace(/^-/, ''), col = { date: 'date', title: 'title', country: 'country_name', published: 'published_at' }[k] || 'date';
    rows.sort(function (a, b) { var x = a[col], y = b[col]; if (x == null || y == null) return (x == null) - (y == null) || cmp(a.id, b.id); var c = String(x).localeCompare(String(y)); return (desc ? -c : c) || cmp(a.id, b.id); });
    var facets = {};
    ['country'].concat(names, ['year']).forEach(function (n) { var cnt = {}; D.items.forEach(function (r) { if (test(r, n)) { var v = n === 'year' ? r.year : r[n]; if (v != null) cnt[v] = (cnt[v] || 0) + 1; } });
      var base = (D.facets[n] || []).map(function (x) { return { code: x.code, label: x.label, n: cnt[x.code] || 0 }; });
      Object.keys(cnt).forEach(function (c) { if (!base.some(function (x) { return String(x.code) === c; })) base.push({ code: n === 'year' ? Number(c) : c, label: c, n: cnt[c] }); });
      facets[n] = base.filter(function (x) { return x.n > 0 || names.indexOf(n) >= 0; }); });
    var size = Math.min(100, Math.max(1, Number(q.pageSize) || 25)), page = clamp(q, rows.length, size);
    return { total: rows.length, page: page, pageSize: size, pages: Math.ceil(rows.length / size), items: rows.slice((page - 1) * size, page * size), facets: facets };
  }
  function trackerList(T, q) {
    var fs = T.filters || [], text = (q.q || '').trim(), sorts = T.sorts || [];
    for (var k in q) if (['q', 'sort', 'page', 'pageSize', 'ids'].indexOf(k) < 0 && !fs.some(function (f) { return f.field === k; })) return { error: 'invalid', field: k };
    if (text && (text.length < 2 || text.length > 120)) return { error: 'invalid', field: 'q' };
    var t = text.toLowerCase();
    var test = function (it, skip) {
      if (t && !(low(it.title).indexOf(t) >= 0 || low(JSON.stringify(it.values)).indexOf(t) >= 0)) return false;
      for (var i = 0; i < fs.length; i++) { var f = fs[i], v = q[f.field]; if (!v || f.field === skip) continue; var have = it.values[f.field];
        if (f.kind === 'enum_list' ? (have || []).indexOf(v) < 0 : String(have) !== v) return false; }
      return true; };
    var rows = T.items.filter(function (it) { return test(it); });
    var sort = q.sort || T.defaultSort, def = sorts.filter(function (x) { return x.key === sort; })[0];
    if (sort !== 'content' && !def) return { error: 'invalid', field: 'sort' };
    if (def) { var desc = def.dir === 'desc', get = function (it) { return sort === 'date' ? it.date : it.values[sort] != null ? it.values[sort] : null; };
      rows = rows.slice().sort(function (a, b) { var x = get(a), y = get(b); if (x == null || y == null) return (x == null) - (y == null) || low(a.title).localeCompare(low(b.title));
        var c = typeof x === 'number' && typeof y === 'number' ? x - y : low(x).localeCompare(low(y)); return (desc ? -c : c) || low(a.title).localeCompare(low(b.title)); }); }
    var facets = {};
    fs.forEach(function (f) { var cnt = {}; T.items.forEach(function (it) { if (!test(it, f.field)) return; [].concat(f.kind === 'enum_list' ? it.values[f.field] || [] : [it.values[f.field]]).forEach(function (v) { if (v != null) cnt[v] = (cnt[v] || 0) + 1; }); });
      var labels = {}; (T.facets[f.field] || []).forEach(function (x) { labels[x.value] = x.label; });
      var order = (T.facets[f.field] || []).map(function (x) { return x.value; });
      facets[f.field] = Object.keys(cnt).map(function (v) { return { value: v, label: labels[v] || v, n: cnt[v] }; })
        .sort(function (a, b) { var i = order.indexOf(a.value), j = order.indexOf(b.value); return f.kind === 'values' ? a.label.localeCompare(b.label) : (i < 0 ? 999 : i) - (j < 0 ? 999 : j); }); });
    var size = Math.min(100, Math.max(1, Number(q.pageSize) || 25)), page = Math.max(1, Number(q.page) || 1);
    return { observatory: T.observatory, tracker: T.tracker, mode: 'public', total: rows.length, page: page, pageSize: size, sort: sort, facets: facets, items: rows.slice((page - 1) * size, page * size) };
  }
  function intelFacets(core, L, q) {
    var names = {}; core.countries.forEach(function (c) { names[c.code] = c.name; });
    var lab = function (n, c) { var x = (L[n] || []).filter(function (y) { return y.code === c; })[0]; return x ? x.label : n === 'country' ? names[c] || c : c; };
    var defs = [['country', ['country'], function (r) { return r.country; }], ['kind', ['kind'], function (r) { return r.kind; }], ['status', ['status'], function (r) { return r.status; }],
      ['ai', ['ai'], function (r) { return r.ai_relation; }], ['sector', ['sector'], function (r) { return r.sectors || []; }], ['theme', ['theme'], function (r) { return r.themes || []; }],
      ['year', ['year_from', 'year_to'], function (r) { return String(r.adopted_on || r.published_on || r.introduced_on || r.announced_on || '').slice(0, 4) || null; }]];
    var out = {};
    defs.forEach(function (d) { var qq = Object.assign({}, q, { _all: 1 }); d[1].forEach(function (k) { delete qq[k]; });
      var cnt = {}; records(core, qq).forEach(function (r) { [].concat(d[2](r)).forEach(function (v) { if (v) cnt[v] = (cnt[v] || 0) + 1; }); });
      out[d[0]] = Object.keys(cnt).map(function (c) { return { code: c, label: lab(d[0], c), n: cnt[c] }; }).sort(function (a, b) { return d[0] === 'year' ? a.code.localeCompare(b.code) : b.n - a.n || String(a.label).localeCompare(String(b.label)); }); });
    return out;
  }
  // ================================================================ Global Algorithm Register (/v1/algorithms)
  // Lists are filtered, sorted, paged and counted here from data/algo-list.json exactly as the server does, with one
  // difference: free-text search looks at the name, the public body, the region/city and the developer (the server
  // also searches the long description, which is too large to ship in the list). Search ignores accents, as on the
  // server. Full records load on demand from the detail chunks (data/algo-d-NN.json).
  var CODE = /^[a-z_]{2,40}$/, uniq = function (a) { return a.filter(function (v, i) { return a.indexOf(v) === i; }); };
  var pick = function (s, re, max) { return s ? uniq(String(s).split(',').map(function (v) { return v.trim(); }).filter(function (v) { return re.test(v); })).slice(0, max || 30) : []; };
  var words = function (t) { return t.replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).filter(function (w) { return w.length > 1; }).slice(0, 10).map(function (w) { return w.toLowerCase(); }); };
  var tokens = function (parts) { return ' ' + parts.filter(Boolean).join(' ').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).join(' '); };
  var cmp = function (a, b) { return a < b ? -1 : a > b ? 1 : 0; };
  // The server's aip_fold (accent-insensitive comparison): the table is published with the data, read from the server's own definition.
  var foldOf = function (F) { var map = {}; Array.from(F.from).forEach(function (ch, i) { map[ch] = F.to.charAt(i); });
    return function (t) { var s = String(t == null ? '' : t), o = '', i, ch; F.pairs.forEach(function (p) { s = s.split(p[0]).join(p[1]); });
      for (i = 0; i < s.length; i++) { ch = s.charAt(i); o += map[ch] !== undefined ? map[ch] : ch; } return o.toLowerCase(); }; };
  var clamp = function (q, total, size) { return Math.min(Math.max(1, Number(q.page) || 1), Math.max(1, Math.ceil(total / size))); };
  // Country codes in the order of their names (the server sorts by the name that is shown, with the English collation).
  var byName = function (names) { var out = {}; Object.keys(names).sort(function (a, b) { return String(names[a]).localeCompare(String(names[b]), 'en'); }).forEach(function (c, i) { out[c] = i; }); return out; };
  var guard = function (v) { return v && '=+-@'.indexOf(v.charAt(0)) >= 0 && !/^[+-]?[\d.,]+$/.test(v) ? "'" + v : v; };
  var csvCell = function (v) { var s = guard(v == null ? '' : String(v)); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  var csv = function (lines, name) { return new Response('﻿' + lines.join('\r\n') + '\r\n', { status: 200, headers: { 'content-type': 'text/csv; charset=utf-8', 'x-filename': name, 'x-total-count': String(lines.length - 1) } }); };
  var bad = function (f) { return json({ error: 'invalid', field: f }, 400); }, missing = function () { return json({ error: 'not_found' }, 404); };
  var num = function (q, n) { return q[n] !== undefined && q[n] !== '' && !/^\d{1,6}$/.test(q[n]); };
  var AR_ENUM = { kind: 'kind', level: 'level', status: 'status', policy_area: 'policy_area', function: 'function', technology: 'technology', role: 'role', personal_data: 'personal_data', impact_assessment: 'impact_assessment' };
  var AR_FACETS = ['country', 'kind', 'level', 'status', 'policy_area', 'function', 'technology', 'role', 'personal_data', 'impact_assessment', 'source'];
  // Sort key → the row value it compares. Names and bodies by the server's own rank (nr, br); the country by its name; the source by its name; "in use since" as a date (_ss).
  var AR_SORTS = { official: '_k', name: 'nr', public_body: 'br', country: '_c', status: 'status', start_date: '_ss', kind: 'kind', source: '_sn', level: 'level', policy_area: 'policy_area', function: 'function', technology: 'technology', updated: 'source_updated', retrieved: 'retrieved_at' };
  var arData;
  var arList = function () { return arData || (arData = load('algo-list').then(function (d) {
    var cr = byName(d.countryNames); d.fold = foldOf(d.fold);
    d.items = d.rows.map(function (r, i) { var o = { _i: i }; d.cols.forEach(function (k, j) { o[k] = r[j]; }); var y = /^\d{4}/.exec(o.start_date || ''); o._y = y ? Number(y[0]) : null;
      var s = /^(?:19|20)\d{2}(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)?/.exec(o.start_date || ''); o._ss = s ? s[0] + '-01-01'.slice(s[0].length === 4 ? 0 : s[0].length === 7 ? 3 : 6) : null;
      var k = d.enums.kind.indexOf(o.kind); o._k = k < 0 ? null : k; o._c = cr[o.country] === undefined ? null : cr[o.country]; o._sn = d.sourceNames[o.source_id] == null ? null : String(d.sourceNames[o.source_id]).toLowerCase(); return o; }); d.rows = null; return d; })); };
  function arInvalid(d, q) {
    var wrong = function (n, re) { return q[n] !== undefined && q[n] !== '' && q[n].split(',').some(function (v) { return !re.test(v.trim()); }); };
    // An enum filter accepts only the codes of /meta: anything else is an error, also inside a comma list.
    var unknown = function (n) { return (q[n] || '').split(',').map(function (v) { return v.trim(); }).filter(Boolean).some(function (v) { return d.enums[n].indexOf(v) < 0; }); };
    if (wrong('country', /^[A-Za-z]{2}$/)) return 'country';
    for (var n in AR_ENUM) if (wrong(n, CODE) || unknown(n)) return n;
    if (wrong('source', /^[a-z0-9-]{2,60}$/)) return 'source';
    if (wrong('language', /^[A-Za-z]{2}$/)) return 'language';
    if (q.year_from !== undefined && q.year_from !== '' && !/^\d{4}$/.test(q.year_from)) return 'year_from';
    if (q.year_to !== undefined && q.year_to !== '' && !/^\d{4}$/.test(q.year_to)) return 'year_to';
    if (q.sort !== undefined && q.sort !== '' && q.sort !== 'relevance' && !AR_SORTS[q.sort]) return 'sort';
    if (q.dir !== undefined && q.dir !== '' && q.dir !== 'asc' && q.dir !== 'desc') return 'dir';
    if (q.withdrawn !== undefined && q.withdrawn !== '' && ['exclude', 'include', 'only'].indexOf(q.withdrawn) < 0) return 'withdrawn';
    if (num(q, 'page')) return 'page'; if (num(q, 'pageSize')) return 'pageSize';
    return null;
  }
  /** The server's WHERE clause as a test on one row. `skip` leaves one filter out (a facet counts without its own filter). */
  function arFilter(d, q, skip) {
    var fold = d.fold, tests = [], wd = q.withdrawn === 'include' || q.withdrawn === 'only' ? q.withdrawn : 'exclude';
    if (wd === 'exclude') tests.push(function (r) { return !r.withdrawn_at; });
    if (wd === 'only') tests.push(function (r) { return !!r.withdrawn_at; });
    var text = (q.q || '').trim().slice(0, 120), ts = false;
    if (text.length >= 2) { var t = fold(text), ws = words(text), wf = ws.map(fold), up = text.toUpperCase(); ts = ws.length > 0;
      tests.push(function (r) { var L = r._lf || (r._lf = [r.name, r.name_en, r.public_body, r.subnational_unit].map(fold));
        if ((text.length >= 3 && (L[0].indexOf(t) >= 0 || L[1].indexOf(t) >= 0 || L[2].indexOf(t) >= 0 || L[3].indexOf(t) >= 0)) || r.id === up) return true;
        if (!ws.length) return false; var s = r._s || (r._s = tokens([r.name, r.name_en, r.public_body, r.subnational_unit, r.developer])); r._sf = r._sf || fold(s);
        return ws.every(function (w) { return s.indexOf(' ' + w) >= 0; }) || wf.every(function (w) { return r._sf.indexOf(' ' + w) >= 0; }); }); }
    var cs = pick((q.country || '').toUpperCase(), /^[A-Z]{2}$/);
    if (cs.length && skip !== 'country') tests.push(function (r) { return cs.indexOf(r.country) >= 0; });
    Object.keys(AR_ENUM).forEach(function (n) { var vals = pick(q[n], CODE), col = AR_ENUM[n]; if (vals.length && skip !== n) tests.push(function (r) { return vals.indexOf(r[col]) >= 0; }); });
    var srcs = pick(q.source, /^[a-z0-9-]{2,60}$/);
    if (srcs.length && skip !== 'source') tests.push(function (r) { return srcs.indexOf(r.source_id) >= 0; });
    var body = (q.body || '').trim().slice(0, 900), bf = fold(body);
    if (body) tests.push(function (r) { return r.public_body != null && fold(r.public_body) === bf; });
    var langs = pick((q.language || '').toLowerCase(), /^[a-z]{2}$/);
    if (langs.length) tests.push(function (r) { return langs.indexOf(r.language) >= 0; });
    if (q.year_from && /^\d{4}$/.test(q.year_from)) tests.push(function (r) { return r._y != null && r._y >= Number(q.year_from); });
    if (q.year_to && /^\d{4}$/.test(q.year_to)) tests.push(function (r) { return r._y != null && r._y <= Number(q.year_to); });
    var f = function (r) { for (var i = 0; i < tests.length; i++) if (!tests[i](r)) return false; return true; }; f.ts = ts; return f;
  }
  function arItem(d, r) { var lab = function (k) { return r[k] == null ? null : (d.labels[k][r[k]] === undefined ? null : d.labels[k][r[k]]); };
    return { id: r.id, kind: r.kind, country: r.country, country_name: d.countryNames[r.country], level: r.level, subnational_unit: r.subnational_unit, public_body: r.public_body, name: r.name, name_en: r.name_en, status: r.status,
      start_date: r.start_date, policy_area: r.policy_area, function: r.function, technology: r.technology, role: r.role, source_id: r.source_id, source_name: d.sourceNames[r.source_id], language: r.language, withdrawn_at: r.withdrawn_at,
      policy_area_basis: r.policy_area_basis, function_basis: r.function_basis, role_basis: r.role_basis,
      labels: { kind: lab('kind'), level: lab('level'), status: lab('status'), policy_area: lab('policy_area'), function: lab('function'), technology: lab('technology'), role: lab('role') } }; }
  function arSystems(d, q) {
    var size = Math.min(100, Math.max(1, Number(q.pageSize) || 25));
    var f = arFilter(d, q), rows = d.items.filter(f), desc = q.dir === 'desc', sort = q.sort && AR_SORTS[q.sort] ? q.sort : null;
    // The second key of every order is the name (as the server files it: without leading punctuation, capitals or accents), then the id.
    var tail = function (a, b) { return a.nr - b.nr || cmp(a.id, b.id); };
    // "official": official register entries first, then the other kinds in the order of /meta, each by country name and system name. dir reverses the kinds only.
    var official = function (a, b) { var x = a._k == null, y = b._k == null, c = x || y ? (x && y ? 0 : x ? 1 : -1) : desc ? b._k - a._k : a._k - b._k; return c || a._c - b._c || tail(a, b); };
    if (sort === 'official' || (!sort && !f.ts)) rows.sort(official);
    else if (sort) { var col = AR_SORTS[sort];
      rows.sort(function (a, b) { var x = a[col] == null, y = b[col] == null; if (x || y) return x && y ? tail(a, b) : x ? 1 : -1; var c = cmp(a[col], b[col]); return (desc ? -c : c) || tail(a, b); }); }
    // Relevance is approximated: a match in the name comes before a match elsewhere (the server ranks with the database's text search).
    else { var ws = words((q.q || '').trim().slice(0, 120)).map(d.fold), tier = function (r) { r._a = r._a || d.fold(tokens([r.name, r.name_en])); return ws.every(function (w) { return r._a.indexOf(' ' + w) >= 0; }) ? 0 : 1; };
      rows = rows.map(function (r) { return [tier(r), r]; }).sort(function (a, b) { return a[0] - b[0] || tail(a[1], b[1]); }).map(function (p) { return p[1]; }); }
    var facets = {};
    if (q.facets !== '0') AR_FACETS.forEach(function (name) { var ff = arFilter(d, q, name), col = name === 'source' ? 'source_id' : name, n = {};
      d.items.forEach(function (r) { if (ff(r)) n[r[col]] = (n[r[col]] || 0) + 1; });
      facets[name] = Object.keys(n).map(function (c) { return { code: c === 'null' ? null : c, n: n[c], label: name === 'country' ? d.countryNames[c] : name === 'source' ? d.ingested[c] || c : (d.labels[name] && d.labels[name][c]) || c }; })
        .sort(function (a, b) { return b.n - a.n || cmp(a.code, b.code); }); });
    // A page beyond the last one answers the last page.
    var page = clamp(q, rows.length, size);
    return { total: rows.length, page: page, pageSize: size, pages: Math.ceil(rows.length / size), sort: sort || (f.ts ? 'relevance' : 'official'), dir: desc ? 'desc' : 'asc',
      items: rows.slice((page - 1) * size, page * size).map(function (r) { return arItem(d, r); }), facets: facets };
  }
  var arChunk = function (n) { return load('algo-d-' + (n < 10 ? '0' : '') + n).then(function (c) { if (!c.at) { c.at = {}; c.keys.forEach(function (k, i) { c.at[k] = i; }); c.byId = {}; c.items.forEach(function (r) { c.byId[r[c.at.id]] = r; }); } return c; }); };
  var arRecord = function (c, row) { var o = {}; c.order.forEach(function (k) { o[k] = k === 'labels' ? c.L[row[c.keys.length]] : k === 'source' ? c.S[row[c.at.source_id]] : row[c.at[k]]; }); return o; };
  async function arExport(q) {
    var d = await arList(), core = await load('algo'), rows = d.items.filter(arFilter(d, q)).sort(function (a, b) { return a.cr - b.cr; });
    var chunks = {}; await Promise.all(uniq(rows.map(function (r) { return r.ch; })).map(function (n) { return arChunk(n).then(function (c) { chunks[n] = c; }); }));
    var lines = [core.csvHead];
    rows.forEach(function (r) { var c = chunks[r.ch], x = arRecord(c, c.byId[r.id]);
      lines.push(core.csvCols.map(function (f) { return csvCell(f === 'kind' ? x.kind_label : f === 'country' ? x.country_name : f === 'retrieved_at' ? (x.retrieved_at ? x.retrieved_at.replace(/\.\d{3}Z$/, 'Z') : null)
        : f === 'withdrawn_at' ? (x.withdrawn_at ? x.withdrawn_at.slice(0, 10) : null) : f === 'source_name' ? x.source.name : f === 'possible_duplicate_of' ? core.dup[x.id] : x[f]); }).join(',')); });
    return csv(lines, 'aipolicy-global-algorithm-register-' + (core.snapshot || 'export') + '.csv');
  }
  async function algorithms(x, q) {
    var p = x.pathname.replace(/^\/v1\/algorithms/, '').replace(/\/$/, ''), m;
    if (p === '/systems') { var d = await arList(), e = arInvalid(d, q); return e ? bad(e) : json(arSystems(d, q)); }
    if (DOWNLOADS.test(p)) return fileResponse(x);
    if ((m = p.match(/^\/systems\/([^/]+)$/))) { var id = decodeURIComponent(m[1]).toUpperCase(); if (!/^AR-[0-9A-F]{6,16}$/.test(id)) return missing();
      var n = (await load('algo-index'))[id]; if (n === undefined) return missing(); var c = await arChunk(n); return json(arRecord(c, c.byId[id])); }
    var core = await load('algo');
    if (p === '/changes') { var ch = core.changes, size = ch.pageSize || 50, types = ((core.exact['/meta'] || {}).enums || {}).change || [];
      if (q.type && !types.some(function (t) { return t.code === q.type; })) return bad('type'); if (q.country && !/^[A-Za-z]{2}$/.test(q.country)) return bad('country');
      if (q.snapshot && !/^[0-9a-z-]{4,20}$/.test(q.snapshot)) return bad('snapshot'); if (q.page && !/^\d{1,6}$/.test(q.page)) return bad('page');
      var it = ch.items.filter(function (r) { return !(q.snapshot && r.snapshot !== q.snapshot) && !(q.type && r.change !== q.type) && !(q.country && r.country !== q.country.toUpperCase()); }), page = clamp(q, it.length, size);
      return json({ snapshots: ch.snapshots, total: it.length, page: page, pageSize: size, pages: Math.ceil(it.length / size), items: it.slice((page - 1) * size, page * size), note: ch.note }); }
    if ((m = p.match(/^\/countries\/([A-Za-z]{2})$/))) p = '/countries/' + m[1].toUpperCase();
    var kinds = pick(q.kind, CODE), key = (p === '/dashboard' || p === '/map') && kinds.length ? p + '?kind=' + kinds.join(',') : p;
    if ((p === '/dashboard' || p === '/map') && q.kind && q.kind.split(',').some(function (v) { return !(core.exact['/meta'].kinds || []).some(function (k) { return k.code === v.trim(); }); })) return bad('kind');
    return core.exact[key] ? json(core.exact[key]) : missing();
  }

  // ================================================================ AI Incident Map (/v1/incidents)
  // All published cases are in data/incidents.json; lists, facets, the timeline and the changes are answered from it.
  var IM_ENUM = { sector: ['sector'], system_type: ['system_type'], harm: ['harm_types', 1], grounds: ['protected_grounds', 1], status: ['legal_status'], status_group: ['status_group'], deployer_type: ['deployer_type'], ai: ['ai_involved'] };
  // Relevance, as the database ranks it (PostgreSQL ts_rank over the weighted text: title and names A, organisation and place B, the
  // texts C), so a search lists the cases in the server's order. `tsIndex` is the word index of one case: word → [[position, weight], …].
  // The database computes in single precision (a rank close to 1 reaches 1 and then ties): Math.fround keeps the same rounding.
  var F32 = Math.fround, TS_W = { A: 1, B: F32(0.4), C: F32(0.2) };
  function tsIndex(parts) { var idx = {}, pos = 0, add = function (w, wt) { if (pos < 16383) pos++; var e = idx[w] || (idx[w] = []); if (e.length < 255) e.push([pos, wt]); };
    parts.forEach(function (p) { var wt = TS_W[p[0]], m, re = /[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*/gu, text = p[1].toLowerCase();
      while ((m = re.exec(text))) { if (m[0].indexOf('-') < 0) add(m[0], wt); else { add(m[0], wt); m[0].split('-').forEach(function (x) { add(x, wt); }); } } });
    idx['\u0000keys'] = Object.keys(idx).sort(); return idx; }
  var tsEntries = function (idx, w) { return idx['\u0000keys'].filter(function (k) { return k.lastIndexOf(w, 0) === 0; }).map(function (k) { return idx[k]; }); };
  function tsRankOr(idx, ws) { var res = 0;
    ws.forEach(function (w) { tsEntries(idx, w).forEach(function (post) { var resj = 0, wjm = -1, jm = 0;
      post.forEach(function (x, j) { resj = F32(resj + F32(x[1] / ((j + 1) * (j + 1)))); if (x[1] > wjm) { wjm = x[1]; jm = j; } });
      res = F32(res + (F32(F32(wjm + resj) - F32(wjm / ((jm + 1) * (jm + 1))))) / 1.64493406685); }); });
    return ws.length ? F32(res / ws.length) : res; }
  function tsRank(idx, ws) { if (ws.length < 2) return tsRankOr(idx, ws);
    var res = -1, pos = [], dist = function (w) { return w > 100 ? F32(1e-30) : F32(1 / (1.005 + 0.05 * Math.exp(w / 1.5 - 2))); };
    ws.forEach(function (w, i) { tsEntries(idx, w).forEach(function (post) { pos[i] = post;
      for (var k = 0; k < i; k++) { if (!pos[k]) continue; var ct = pos[k];
        for (var l = 0; l < post.length; l++) for (var p = 0; p < ct.length; p++) { var d = Math.abs(post[l][0] - ct[p][0]);
          if (d) { var cur = F32(Math.sqrt(F32(F32(post[l][1] * ct[p][1]) * dist(d)))); res = res < 0 ? cur : F32(1 - (1 - res) * (1 - cur)); } } } }); });
    return res < 0 ? F32(1e-20) : res; }
  var IM_ENUMS = { sector: 'sector', system_type: 'system_type', harm: 'harm_types', grounds: 'protected_grounds', status: 'legal_status', deployer_type: 'deployer_type', ai: 'ai_involved' };
  var IM_SORTS = { date: 'date_key', start: 'date_start', title: '_t', country: '_c', sector: 'sector', status: 'legal_status', grade: 'evidence_grade', deployer: '_d', published: 'published_at' };
  var imData;
  var imLoad = function () { return imData || (imData = load('incidents').then(function (d) {
    var fold = d.fold = foldOf(d.fold), names = {}; d.list.forEach(function (r) { names[r.country] = r.country_name; }); var cr = byName(names);
    d.list.forEach(function (r) { var c = d.cases[r.id] || {}; r._t = d.ranks.title[r.id]; r._d = r.deployer == null ? null : d.ranks.deployer[r.id]; r._o = (c.other_countries || []).map(function (o) { return o.code; });
      r._c = r.country == null ? null : cr[r.country];
      // Accent-insensitive, as on the server: the text and the query are folded the same way.
      r._like = [c.title, c.deployer, c.case_name, c.system_name, c.place].map(fold);
      var J = function (a) { return a.map(function (v) { return v == null ? '' : v; }).join(' '); }, P = [['A', J([c.title, c.case_name, c.system_name])], ['B', J([c.deployer, c.developer, c.place])], ['C', J([c.summary, c.what_the_system_did, c.outcome])]];
      r._ix = tsIndex(P); r._ixf = tsIndex(P.map(function (p) { return [p[0], fold(p[1])]; }));
      r._s = tokens([c.title, c.case_name, c.system_name, c.deployer, c.developer, c.place, c.summary, c.what_the_system_did, c.outcome]); r._sf = fold(r._s); });
    return d; })); };
  function imFilter(d, q, skip) {
    var tests = [], text = (q.q || '').trim().slice(0, 120), ts = false;
    if (text.length >= 2) { var t = d.fold(text), ws = words(text), wf = ws.map(d.fold), up = text.toUpperCase(); ts = ws.length > 0;
      tests.push(function (r) { return r._like.some(function (v) { return v.indexOf(t) >= 0; }) || r.id === up
        || (ws.length > 0 && (ws.every(function (w) { return r._s.indexOf(' ' + w) >= 0; }) || wf.every(function (w) { return r._sf.indexOf(' ' + w) >= 0; }))); }); }
    var cs = pick((q.country || '').toUpperCase(), /^[A-Z]{2}$/);
    if (cs.length && skip !== 'country') tests.push(function (r) { return cs.indexOf(r.country) >= 0 || r._o.some(function (c) { return cs.indexOf(c) >= 0; }); });
    Object.keys(IM_ENUM).forEach(function (n) { var vals = pick(q[n], /^[a-z_]{2,50}$/), col = IM_ENUM[n][0], arr = IM_ENUM[n][1];
      if (vals.length && skip !== n) tests.push(arr ? function (r) { return (r[col] || []).some(function (v) { return vals.indexOf(v) >= 0; }); } : function (r) { return vals.indexOf(r[col]) >= 0; }); });
    var grades = pick((q.grade || '').toUpperCase(), /^[ABC]$/);
    if (grades.length && skip !== 'grade') tests.push(function (r) { return grades.indexOf(r.evidence_grade) >= 0; });
    if (q.year_from && /^\d{4}$/.test(q.year_from)) tests.push(function (r) { return r.year != null && r.year >= Number(q.year_from); });
    if (q.year_to && /^\d{4}$/.test(q.year_to)) tests.push(function (r) { return r.year != null && r.year <= Number(q.year_to); });
    var f = function (r) { for (var i = 0; i < tests.length; i++) if (!tests[i](r)) return false; return true; }; f.ts = ts; return f;
  }
  function imInvalid(d, q) {
    var vals = function (n) { return (q[n] || '').split(',').map(function (v) { return v.trim(); }).filter(Boolean); }, meta = d.exact['/meta'] || {}, enums = meta.enums || {};
    // Only the codes of /meta are accepted (an unknown value is an error, not "no filter").
    var known = function (n, v) { return (n === 'status_group' ? meta.status_groups || [] : enums[IM_ENUMS[n]] || []).some(function (x) { return x.code === v; }); };
    if (vals('country').some(function (v) { return !/^[A-Za-z]{2}$/.test(v); })) return 'country';
    for (var n in IM_ENUM) if (vals(n).some(function (v) { return !known(n, v); })) return n;
    if (vals('grade').some(function (v) { return !/^[ABCabc]$/.test(v); })) return 'grade';
    if (q.year_from !== undefined && q.year_from !== '' && !/^\d{4}$/.test(q.year_from)) return 'year_from';
    if (q.year_to !== undefined && q.year_to !== '' && !/^\d{4}$/.test(q.year_to)) return 'year_to';
    if (q.sort !== undefined && q.sort !== '' && q.sort !== 'relevance' && !IM_SORTS[q.sort]) return 'sort';
    if (q.dir !== undefined && q.dir !== '' && q.dir !== 'asc' && q.dir !== 'desc') return 'dir';
    if (num(q, 'page')) return 'page'; if (num(q, 'pageSize')) return 'pageSize';
    return null;
  }
  var imPublic = function (r) { var o = {}; for (var k in r) if (k.charAt(0) !== '_') o[k] = r[k]; return o; };
  function imCases(d, q) {
    var size = Math.min(100, Math.max(1, Number(q.pageSize) || 25));
    var f = imFilter(d, q), rows = d.list.filter(f), sort = q.sort && IM_SORTS[q.sort] ? q.sort : null, page = clamp(q, rows.length, size);
    var desc = q.dir ? q.dir === 'desc' : !sort || sort === 'date' || sort === 'published', col = sort ? IM_SORTS[sort] : 'date_key';
    var by = function (col, desc) { rows.sort(function (a, b) { var x = a[col] == null, y = b[col] == null; if (x || y) return x && y ? cmp(a.id, b.id) : x ? 1 : -1; var c = cmp(a[col], b[col]); return (desc ? -c : c) || cmp(a.id, b.id); }); };
    // Relevance: the database's own rank (the better of the plain and the accent-folded text), then newest first.
    if (!sort && f.ts && q.sort !== 'date') { var ws = uniq(words((q.q || '').trim().slice(0, 120))), wf = uniq(ws.map(d.fold));
      by('date_key', true); rows = rows.map(function (r) { return [Math.max(tsRank(r._ix, ws), tsRank(r._ixf, wf)), r]; }).sort(function (a, b) { return b[0] - a[0]; }).map(function (p) { return p[1]; }); }
    else by(col, desc);
    var facets = {};
    if (q.facets !== '0') {
      var count = function (name, col, arr) { var ff = imFilter(d, q, name), n = {}; d.list.forEach(function (r) { if (!ff(r)) return; (arr ? r[col] || [] : [r[col]]).forEach(function (v) { if (v != null) n[v] = (n[v] || 0) + 1; }); });
        var lab = d.facetLabels[name] || {}; facets[name] = Object.keys(n).map(function (c) { return { code: c, label: lab[c] || c, n: n[c] }; }).sort(function (a, b) { return b.n - a.n || cmp(a.code, b.code); }); };
      count('country', 'country'); Object.keys(IM_ENUM).forEach(function (n) { count(n, IM_ENUM[n][0], IM_ENUM[n][1]); }); count('grade', 'evidence_grade');
    }
    return { total: rows.length, page: page, pageSize: size, pages: Math.ceil(rows.length / size), sort: sort || (f.ts ? 'relevance' : 'date'), dir: desc ? 'desc' : 'asc', items: rows.slice((page - 1) * size, page * size).map(imPublic), facets: facets };
  }
  async function incidents(x, q) {
    var p = x.pathname.replace(/^\/v1\/incidents/, '').replace(/\/$/, ''), d = await imLoad(), m;
    if (p === '/cases') { var e = imInvalid(d, q); return e ? bad(e) : json(imCases(d, q)); }
    if ((m = p.match(/^\/cases\/([^/]+)$/))) { var c = d.cases[decodeURIComponent(m[1]).toUpperCase()]; return c ? json(c) : missing(); }
    if (DOWNLOADS.test(p)) return fileResponse(x);
    if (p === '/timeline') { var D = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/; if (q.from && !D.test(q.from)) return bad('from'); if (q.to && !D.test(q.to)) return bad('to'); if (q.events && q.events !== 'key' && q.events !== 'all') return bad('events');
      var all = q.events === 'all', to = q.to ? q.to + '~' : null;
      return json({ items: d.timeline[all ? 'all' : 'key'].filter(function (r) { return !(q.from && !(r.date >= q.from)) && !(to && !(r.date <= to)); }), events: all ? 'all' : 'key' }); }
    // The cases the import published are the baseline, not news: they are left out unless baseline=include (the list, its total and the months count the same lines).
    if (p === '/changes') { var ch = d.changes, size = ch.pageSize || 50, inc = q.baseline === 'include';
      if (q.page && !/^\d{1,6}$/.test(q.page)) return bad('page'); if (q.type && !ch.types.some(function (t) { return t.code === q.type; })) return bad('type');
      if (q.month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(q.month)) return bad('month'); if (q.baseline && q.baseline !== 'exclude' && q.baseline !== 'include') return bad('baseline');
      var it = ch.items.filter(function (r) { return (inc || !r.baseline) && !(q.type && r.change !== q.type) && !(q.month && String(r.date).slice(0, 7) !== q.month); }), page = clamp(q, it.length, size), B = ch.baseline || {};
      return json({ total: it.length, page: page, pageSize: size, pages: Math.ceil(it.length / size), items: it.slice((page - 1) * size, page * size), months: inc ? ch.monthsAll : ch.months, types: ch.types,
        baseline: { cases: B.cases, date: B.date, included: inc, note: B.note } }); }
    return d.exact[p] ? json(d.exact[p]) : missing();
  }
  // Downloads (Track A, 8 Dec 2026). The bulk files (CSV, JSON, Excel, R) are real files captured from the API's own export
  // of the published records (data/dl/, capture-extra.mjs), with the licence, the citation ("AIPolicy …") and the field list
  // or codebook the API puts in them. Each is stored gzip + base64 as text (data/dl/index.json lists them); the browser
  // joins the parts, decodes and decompresses it, and saves it under the API's own file name. The live API serves these
  // files to anyone with a free reader account; this copy has no sign-in, so it serves them openly. A download with
  // filters gets the full file here (the live site applies the filters). A record's JSON is built from the record itself.
  var DOWNLOADS = /^\/(export\.(csv|json|xlsx|r\.zip)|dataset|dataset\/download|aggregates\.(csv|json|xlsx|r\.zip)|(codebook|observations)\.(csv|json|xlsx|r\.zip)|matrix\.csv|(duties|delivery|delivery-history|searches)\.csv|deadlines(\.ics)?)$/;
  // A bulk download address: /v1/<database>/<file> (also /v1/intel/institutions/export.json, /v1/intel/dataset/download).
  var isBulk = function (u) { if (u.pathname === '/v1/intel/dataset') return false; var m = u.pathname.match(/^\/v[12]\/(?:[a-z-]+\/)+?((?:dataset\/download)|[a-z.-]+)$/); return !!m && DOWNLOADS.test('/' + m[1]); };
  var dlIndex; var dlLoad = function () { return dlIndex || (dlIndex = realFetch('data/dl/index.json').then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; })); };
  var dlEntry = function (x) { return dlLoad().then(function (ix) { var k = norm(x); if (ix[k]) return { e: ix[k], full: false };
    var path = x.pathname, q = Array.from(x.searchParams.keys()).filter(function (k2) { return k2 !== 'ticket' && x.searchParams.get(k2) !== ''; });
    if (path === '/v1/intel/dataset/download') { var f = ix[path + '?format=' + (x.searchParams.get('format') === 'csv' ? 'csv' : 'xlsx')]; return f ? { e: f, full: q.filter(function (k2) { return k2 !== 'format'; }).length > 0 } : null; }
    return ix[path] ? { e: ix[path], full: q.length > 0 } : null; }); };
  var dlBlob = function (e) { return Promise.all(e.parts.map(function (f) { return realFetch('data/dl/' + f).then(function (r) { if (!r.ok) throw new Error('missing ' + f); return r.text(); }); })).then(function (t) {
    var b = atob(t.join('').replace(/\s+/g, '')), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    if (!e.gz) return new Blob([u], { type: e.type });
    return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).blob().then(function (d) { return new Blob([d], { type: e.type }); }); }); };
  var amFiles = {}; var algoMeta = function (n) { var f = 'algo-meta-' + (n < 10 ? '0' : '') + n + '.gz.b64.txt';
    return amFiles[f] || (amFiles[f] = dlBlob({ parts: ['../' + f], gz: true, type: 'application/json' }).then(function (b) { return b.text(); }).then(JSON.parse).catch(function () { return null; })); };
  /** The file of a download address as a Response (for a page that fetches it), or 404 when this copy has no such file. */
  function fileResponse(x) { return dlEntry(x).then(function (h) { if (!h) return json({ error: 'not_found' }, 404);
    return dlBlob(h.e).then(function (b) { return new Response(b, { status: 200, headers: { 'content-type': h.e.type, 'x-filename': h.e.name, 'content-disposition': 'attachment; filename="' + h.e.name + '"' } }); }); }); }
  var notice = function (text) { var d = document.getElementById('preview-notice') || document.createElement('div'); d.id = 'preview-notice'; d.setAttribute('role', 'status'); d.textContent = text;
    d.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;z-index:9999;max-width:520px;margin:0 auto;padding:12px 16px;border-radius:10px;background:#161A22;color:#F6F3EC;font:500 14px/1.45 Sora,system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.25)';
    document.body.appendChild(d); clearTimeout(notice.t); notice.t = setTimeout(function () { d.remove(); }, 7000); };
  var save = function (href, name) { var a = document.createElement('a'); a.href = href; a.download = name || ''; a.rel = 'noopener'; a.style.display = 'none'; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 1000); };
  var saveBlob = function (b, name) { var u = URL.createObjectURL(b); save(u, name); setTimeout(function () { URL.revokeObjectURL(u); }, 60000); };
  window.__previewDownloads = [];   // the files saved on this page (name and size), for the preview's own checks
  /** A bulk download: the captured file, saved under its own name. */
  function bulkDownload(x) { return dlEntry(x).then(function (h) { if (!h) { notice('This file is not included in this preview copy. It is available on the live site.'); window.__previewDownloads.push({ name: x.pathname, size: 0, missing: true }); return; }
    return dlBlob(h.e).then(function (b) { window.__previewDownloads.push({ name: h.e.name, size: b.size }); saveBlob(b, h.e.name);
      notice(h.full ? 'Preview copy: this is the full file. On the live site the download applies the filters you chose.' : 'Download started: ' + h.e.name + '.'); }); })
    .catch(function () { window.__previewDownloads.push({ name: x.pathname, size: 0, failed: true }); notice('This file could not be prepared in this preview copy. It is available on the live site.'); }); }
  function download(x) {
    return answer(x, 'GET').then(function (r) { if (!r.ok) return;
      var name = r.headers.get('x-filename') || 'aipolicy-' + x.pathname.replace(/^\/v1\//, '').replace(/\//g, '-').replace(/-(systems|cases)-/, '-').replace('algorithms', 'algorithm-register').replace('incidents', 'incident-map') + '.json';
      return r.blob().then(function (b) { window.__previewDownloads.push({ name: name, size: b.size }); saveBlob(b, name); notice('Download started: ' + name + '.'); }); });
  }
  async function answer(x, method) {
    if (method !== 'GET') return x.pathname === '/v1/collect' ? new Response(null, { status: 204 }) : json({ error: 'preview', message: 'This is a preview copy without a server. Forms and sign-in work on the live site.' }, 503);
    var q = Object.fromEntries(x.searchParams.entries()), p = x.pathname, m;
    // A NUL character in an address or query is an error on the server too.
    if (/^\/v1\/(algorithms|incidents)\//.test(p) && (/%00/i.test(x.pathname + x.search) || (x.pathname + x.search).indexOf('\0') >= 0)) return json({ error: 'invalid' }, 400);
    if (isBulk(x)) return fileResponse(x);
    if (p.indexOf('/v1/algorithms/') === 0) return algorithms(x, q);
    if (p.indexOf('/v1/incidents/') === 0) return incidents(x, q);
    // Track A (8 Dec 2026): answers captured from the API that the other files do not hold (data/extra.json): "In numbers",
    // "Over time", record meta, the knowledge graph, governance indicators, the Commitments Tracker, CSV figures.
    var X = await xtLoad(), xk = norm(x);
    if (X.exact[xk]) return json(X.exact[xk]);
    if (X.text[xk]) return new Response(X.text[xk].body, { status: 200, headers: { 'content-type': X.text[xk].type, 'x-filename': X.text[xk].name || xk.split('?')[0].split('/').pop() } });
    // The Algorithm Register's record meta (data/algo-meta-NN.gz.b64.txt, by the system's detail chunk).
    if ((m = p.match(/^\/v1\/records\/algorithm-register\/([^/]+)\/meta$/))) { var aid = decodeURIComponent(m[1]).toUpperCase(), an = (await load('algo-index'))[aid];
      if (an === undefined) return missing(); var am = await algoMeta(an); return am && am[aid] ? json(am[aid]) : missing(); }
    var core = await load('core');
    var E = await exLoad(), ex;
    if (E.exact && E.exact[norm(x)]) return json(E.exact[norm(x)]);
    if ((ex = p.match(/^\/v1\/(enforcement|evaluations|impact-assessments|standards-implementation|accountability|research-publications|commitments-tracker)\/records(?:\/([^/]+))?$/)) && E.obs[ex[1]]) {
      if (ex[2]) { var det = E.obs[ex[1]].details[decodeURIComponent(ex[2])]; return det ? json(det) : missing(); }
      return json(obsList(E.obs[ex[1]], q)); }
    if ((ex = p.match(/^\/v1\/observatories\/([a-z-]+)\/trackers\/([a-z_]+)$/)) && E.trackers[ex[1] + '/' + ex[2]]) { var tl = trackerList(E.trackers[ex[1] + '/' + ex[2]], q); return tl.error ? json(tl, 400) : json(tl); }
    var hit = core.exact[norm(x)]; if (hit) return json(hit);
    // Record pages: related records and changes over time (data/related.json); Intelligence profiles and governance jurisdictions (data/profiles.json).
    if ((m = p.match(/^\/v1\/intelligence\/related\/([a-z_]+)\/([^/]+)$/))) { var rel = await load('related'), rk = m[1] + '/' + decodeURIComponent(m[2]);
      if (rk in rel.items) return rel.items[rk] ? json(Object.assign({}, rel.common, rel.items[rk])) : missing();
      if (m[1] === 'algo_systems' && rel.algoRebuilt) { var ad = await arList(), sid = decodeURIComponent(m[2]).toUpperCase(), sys = ad.items.find(function (z) { return z.id === sid; });
        if (sys) return json(Object.assign({}, rel.common, { record: { type: 'algo_systems', id: sys.id, dataset: 'algorithm-register', title: sys.name_en || sys.name, url: '/intelligence-hub/algorithm-register/system/?id=' + sys.id, country: sys.country == null ? null : sys.country }, links: [] })); }
      return missing(); }
    if ((m = p.match(/^\/v1\/intel\/(records|institutions)\/([0-9a-f-]{36})\/timeline$/))) { var tl = (await load('related')).timeline[m[1] + '/' + m[2]]; return tl ? json(tl) : missing(); }
    if ((m = p.match(/^\/v1\/intelligence\/(countries|sectors|organisations)\/([^/]+)$/))) { var pr = (await load('profiles'))[m[1]], pk = decodeURIComponent(m[2]); pk = m[1] === 'countries' ? pk.toUpperCase() : pk;
      return pr[pk] ? json(pr[pk]) : missing(); }
    if ((m = p.match(/^\/v1\/governance-implementation\/jurisdictions\/([A-Za-z]{2,3})$/))) { var gjc = m[1].toUpperCase(), gj = (await load(gjc[0] <= 'M' ? 'gov-j-a' : 'gov-j-b'))[gjc]; return gj ? json(gj) : missing(); }
    if (p === '/v1/search' || p === '/v1/search/') return siteSearch(core, q, false);
    if (p === '/v1/search/suggest') return siteSearch(core, q, true);
    if ((m = p.match(/^\/v1\/intel\/records\/([0-9a-f-]{36})$/))) { var r = (await load('records'))[m[1]]; return r ? json(r) : json({ error: 'not_found' }, 404); }
    if ((m = p.match(/^\/v1\/intel\/countries\/([a-z0-9-]+)$/))) { var c = (await load('countries'))[m[1]]; return c ? json(c) : json({ error: 'not_found' }, 404); }
    if ((m = p.match(/^\/v1\/intel\/institutions\/([0-9a-f-]{36})$/))) { var i = (await load('institutions'))[m[1]]; return i ? json(i) : json({ error: 'not_found' }, 404); }
    if ((m = p.match(/^\/v1\/intel\/sectors\/([a-z_]+)$/))) return core.sectors[m[1]] ? json(core.sectors[m[1]]) : json({ error: 'not_found' }, 404);
    if (p === '/v1/intel/records') { var lr = records(core, q); if (q.facets === '1') lr.facets = intelFacets(core, (await exLoad()).intel || {}, q); return json(lr); }
    if (p === '/v1/intel/developments') return json(developments(core, q));
    if (p === '/v1/intel/search') return json(search(core, q));
    if (p === '/v1/intel/institutions') { var t = (q.q || '').trim().toLowerCase(), cc = list(q.country).map(function (s) { return s.toUpperCase(); });
      return json({ items: core.institutions.filter(function (z) { return !(cc.length && cc.indexOf(z.country) < 0) && !(q.region && z.region !== q.region) && !(q.type && z.type !== q.type) && !(t.length >= 2 && !(has(z.name, t) || has(z.original_name, t) || has(z.mandate, t))); }) }); }
    if (p === '/v1/intel/compare') { var parts = list(q.countries).map(function (s) { return core.compare[s.toUpperCase()]; }).filter(Boolean);
      if (!parts.length) return json({ error: 'invalid' }, 400);
      return json({ dimensions: parts[0].dimensions, definitions: parts[0].definitions, profile_definitions: parts[0].profile_definitions, countries: parts.flatMap(function (z) { return z.countries; }) }); }
    var same = Object.keys(core.exact).find(function (k) { return k.split('?')[0] === p; });
    return same ? json(core.exact[same]) : json({ error: 'not_found' }, 404);
  }
  // The site may be built with an absolute API base (e.g. http://localhost:8795): API calls are answered here whatever their origin,
  // as long as it is this page, a local server or the site's own API host.
  var apiOrigin = function (x) { return x.origin === location.origin || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(x.hostname) || /(^|\.)aipolicy\.ai$/.test(x.hostname); };
  window.fetch = function (input, init) {
    try { var raw = typeof input === 'string' ? input : input && input.url ? input.url : String(input), x = new URL(raw, location.href);
      if (/^\/v[12]\//.test(x.pathname) && (raw.charAt(0) === '/' || apiOrigin(x))) return answer(x, ((init && init.method) || (input && input.method) || 'GET').toUpperCase());
      if (raw.charAt(0) === '/' && raw.charAt(1) !== '/') return realFetch(raw.slice(1).split('?')[0].replace(/\//g, '--').replace(/^intelligence-hub--/, 'hub--'), init);
    } catch (e) {}
    return realFetch(input, init);
  };
  var beacon = navigator.sendBeacon && navigator.sendBeacon.bind(navigator);
  if (beacon) navigator.sendBeacon = function (u, d) { try { var x = new URL(String(u), location.href); if (/^\/v[12]\//.test(x.pathname) && apiOrigin(x)) return true; } catch (err) {} return beacon(u, d); };
  // Site links ("/intelligence-hub/about/") → the preview's flat files ("hub--about.html"); a country page → country.html?c=<slug> (one page for all).
  var flat = function (u) { var x = new URL(u, 'http://x'), s = x.pathname.replace(/^\/+|\/+$/g, ''), cm = s.match(/^intelligence-hub\/countries\/([a-z0-9-]+)$/);
    if (cm) return 'country.html?c=' + cm[1] + (x.search ? '&' + x.search.slice(1) : '') + x.hash; return (s ? s.replace(/\//g, '--').replace(/^intelligence-hub--countries--/, 'c--').replace(/^intelligence-hub--/, 'hub--') + '.html' : 'home.html') + x.search + x.hash; };
  var site = function (h) { return typeof h === 'string' && h.charAt(0) === '/' && h.charAt(1) !== '/' && !/^\/(v[12]|assets)\//.test(h) && !/\.[a-z0-9]{2,5}([?#]|$)/i.test(h.split('?')[0]); };
  document.addEventListener('click', function (e) { var a = e.target && e.target.closest && e.target.closest('a[href]'); if (!a) return; var h = a.getAttribute('href');
    if (a.hasAttribute('data-home-link')) { e.preventDefault(); e.stopPropagation(); try { history.scrollRestoration = 'manual'; } catch (err) {} window.scrollTo(0, 0); if (/home\.html$/.test(location.pathname)) location.replace('home.html'); else location.href = 'home.html'; return; }
    var dl = typeof h === 'string' && /^(https?:\/\/[^/]+)?\/v1\/(algorithms|incidents)\/(systems\/[^/?]+|cases\/[^/?]+)(\?.*)?$/.test(h) ? new URL(h, location.href) : null;
    if (dl && (apiOrigin(dl) || h.charAt(0) === '/')) { e.preventDefault(); e.stopPropagation(); download(dl); return; }
    var api = typeof h === 'string' && /^(https?:\/\/[^/]+)?\/v[12]\//.test(h) ? new URL(h, location.href) : null;
    if (api && apiOrigin(api) && isBulk(api)) { e.preventDefault(); e.stopPropagation(); bulkDownload(api); return; }
    if (api && apiOrigin(api)) { e.preventDefault(); e.stopPropagation(); answer(api, 'GET').then(function (r) { if (!r.ok) { notice('This file is not included in this preview copy. It is available on the live site.'); return; }
      var nm = r.headers.get('x-filename') || api.pathname.split('/').pop() || 'aipolicy-api.json';
      return r.blob().then(function (b) { window.__previewDownloads.push({ name: nm, size: b.size }); saveBlob(b, nm); notice('Download started: ' + nm + '.'); }); }); return; }
    if (site(h)) { e.preventDefault(); location.href = flat(h); } }, true);
  document.addEventListener('submit', function (e) { var f = e.target, h = f && f.getAttribute && f.getAttribute('action'); if (site(h)) f.setAttribute('action', flat(h).split('?')[0]); }, true);
  if (window.navigation && navigation.addEventListener) navigation.addEventListener('navigate', function (e) { try { var x = new URL(e.destination.url);
    if (x.protocol === 'blob:' || x.protocol === 'data:' || e.downloadRequest != null) return;
    if (x.origin === location.origin && e.cancelable && !e.hashChange && !/\.html$/.test(x.pathname) && !/\/data\/|\/assets\//.test(x.pathname)) {
      var base = location.pathname.replace(/[^/]*$/, ''); if (x.pathname.indexOf(base) === 0 && base !== '/') return;
      e.preventDefault(); location.href = flat(x.pathname + x.search + x.hash); } } catch (err) {} });
})();
