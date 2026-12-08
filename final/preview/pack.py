# Keeps a preview bundle under the artifact's 512-file limit: packs the download parts (data/dl/*, not index.json) and the
# algorithm-register detail chunks (data/algo-meta-*) into a few data/pack-N.json files, and teaches preview-api.js to read
# them from there. Run after package.sh, before diffpub.py. Usage: python3 pack.py <bundle dir>
import json, os, re, sys, glob
B = sys.argv[1]
files = sorted(f for f in glob.glob(B + '/data/dl/*') if not f.endswith('/index.json')) + sorted(glob.glob(B + '/data/algo-meta-*'))
if not files: print('nothing to pack'); sys.exit(0)
LIMIT = 12_000_000; packs = []; cur = {}; size = 0
for f in files:
    rel = os.path.relpath(f, B); t = open(f, encoding='utf-8').read()
    if cur and size + len(t) > LIMIT: packs.append(cur); cur = {}; size = 0
    cur[rel] = t; size += len(t)
packs.append(cur); man = {}
for i, p in enumerate(packs):
    name = 'pack-%d.json' % i
    json.dump(p, open(f'{B}/data/{name}', 'w'), separators=(',', ':'))
    for k in p: man[k] = name
json.dump(man, open(f'{B}/data/packs.json', 'w'), separators=(',', ':'))
for f in files: os.remove(f)
js = open(B + '/preview-api.js', encoding='utf-8').read()
old = 'realFetch = window.fetch.bind(window)'
new = ("realFetch = (function (f) { var man, got = {}; return function (u, o) { if (typeof u === 'string') u = u.replace('data/dl/../', 'data/');"
       " if (typeof u === 'string' && /^data\\/(dl\\/(?!index\\.json)|algo-meta-)/.test(u)) {"
       " return (man || (man = f('data/packs.json').then(function (r) { return r.json(); }))).then(function (m) { var k = m[u]; if (!k) return f(u, o);"
       " return (got[k] || (got[k] = f('data/' + k).then(function (r) { if (!r.ok) throw new Error('missing ' + k); return r.json(); }))).then(function (p) {"
       " return new Response(p[u], { status: 200, headers: { 'content-type': 'text/plain' } }); }); }); }"
       " return f(u, o); }; })(window.fetch.bind(window))")
assert js.count(old) == 1, 'realFetch line not found once'
open(B + '/preview-api.js', 'w', encoding='utf-8').write(js.replace(old, new))
print(B, 'packed', len(files), 'files into', len(packs), 'packs;', sum(len(fs) for _, _, fs in os.walk(B)), 'files now')
