# Keeps a preview bundle under the 512-file limit once "Look up a public office" lists thousands of offices (8 Dec 2026):
# the per-office pages (public-offices--PO-*.html) become one page, public-offices--office.html?id=PO-…, which rebuilds
# the exact office page from a shared template plus that office's small difference, stored in a few data/po-pack-N.json.
# Every page is rebuilt here and compared with the original before anything is removed. Run after pack.py.
import json, os, re, sys, glob, difflib
B = sys.argv[1]
pages = sorted(glob.glob(B + '/public-offices--PO-*.html'))
if not pages: print(B, 'no office pages'); sys.exit(0)
tpl = open(pages[0], encoding='utf-8').read()
TOK_T = None; OFF_T = None
TOK = re.compile(r'[^<>"]*[<>"]|[^<>"]+$')
def toks(x): return TOK.findall(x)
def patch(t, p):
    a = TOK_T; b = toks(p); off = OFF_T; out = []
    pos_b = [0]
    for w in b: pos_b.append(pos_b[-1] + len(w))
    sm = difflib.SequenceMatcher(None, a, b, autojunk=False)
    for op, i1, i2, j1, j2 in sm.get_opcodes():
        if op != 'equal': out.append([off[i1], off[i2], p[pos_b[j1]:pos_b[j2]]])
    return out
def apply(t, ops):
    r = []; k = 0
    for i1, i2, s in ops: r.append(t[k:i1]); r.append(s); k = i2
    r.append(t[k:]); return ''.join(r)
TOK_T = toks(tpl); OFF_T = [0]
for w in TOK_T: OFF_T.append(OFF_T[-1] + len(w))
assert ''.join(TOK_T) == tpl
LIMIT = 8_000_000; packs = []; cur = {}; size = 0
for f in pages:
    pid = re.search(r'--(PO-[A-Za-z0-9]+)\.html$', f).group(1); p = open(f, encoding='utf-8').read()
    ops = patch(tpl, p); assert apply(tpl, ops) == p, 'rebuild differs for ' + pid
    n = len(json.dumps(ops))
    if cur and size + n > LIMIT: packs.append(cur); cur = {}; size = 0
    cur[pid] = ops; size += n
packs.append(cur); man = {}
for i, p in enumerate(packs):
    json.dump(p, open(f'{B}/data/po-pack-{i}.json', 'w'), separators=(',', ':'))
    for k in p: man[k] = i
json.dump({'packs': man}, open(f'{B}/data/po-index.json', 'w'), separators=(',', ':'))
open(f'{B}/data/po-template.html', 'w', encoding='utf-8').write(tpl)
loader = ('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Public office</title>'
  '<style>body{background:#F6F3EC;color:#161A22;font-family:Sora,system-ui,sans-serif;padding:48px 16px}</style></head><body><p id="m">Opening the office page…</p><script>'
  '(function(){var id=new URLSearchParams(location.search).get("id")||"";var m=document.getElementById("m");'
  'function j(u){return fetch(u).then(function(r){if(!r.ok)throw new Error(u);return r.text();});}'
  'j("data/po-index.json").then(function(t){var n=JSON.parse(t).packs[id];if(n===undefined)throw new Error("unknown office");'
  'return Promise.all([j("data/po-template.html"),j("data/po-pack-"+n+".json")]);}).then(function(a){var t=a[0],ops=JSON.parse(a[1])[id],r=[],k=0;'
  'ops.forEach(function(o){r.push(t.slice(k,o[0]),o[2]);k=o[1];});r.push(t.slice(k));document.open();document.write(r.join(""));document.close();})'
  '.catch(function(){m.textContent="This office page is not included in this preview copy. It is available on the live site.";});})();'
  '</script></body></html>')
open(f'{B}/public-offices--office.html', 'w', encoding='utf-8').write(loader)
for f in pages: os.remove(f)
rx = re.compile(r'public-offices--(PO-[A-Za-z0-9]+)\.html')
for f in glob.glob(B + '/*.html') + [B + '/data/po-template.html']:
    t = open(f, encoding='utf-8').read(); u = rx.sub(r'public-offices--office.html?id=\1', t)
    if u != t: open(f, 'w', encoding='utf-8').write(u)
js = open(B + '/preview-api.js', encoding='utf-8').read()
old = "var site = function (h) {"
new = ("var flat0 = flat; flat = function (u) { return flat0(u).replace(/^public-offices--(PO-[A-Za-z0-9]+)\\.html(\\?)?/, function (_, id, q) { return 'public-offices--office.html?id=' + id + (q ? '&' : ''); }); };\n  var site = function (h) {")
assert js.count(old) == 1, 'site line not found once'
open(B + '/preview-api.js', 'w', encoding='utf-8').write(js.replace(old, new))
print(B, 'office pages', len(pages), 'into', len(packs), 'packs;', sum(len(fs) for _, _, fs in os.walk(B)), 'files now')
