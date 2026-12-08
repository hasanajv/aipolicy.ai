#!/usr/bin/env python3
"""Print the markdown table of A/B disagreements for a group, with a cause per item. Usage: mk_dis.py <group> <causes.json>"""
import json, sys
D = '/home/user/aipolicy.ai/design_handoff_aipolicy_site/api/data/research-2026-12/adjudication/'
def load(p):
    out = {}
    for l in open(p):
        try: r = json.loads(l); out[r['id']] = r
        except Exception: pass
    return out
g = sys.argv[1]; causes = json.load(open(sys.argv[2]))
I, A, B = (load(D + g + s) for s in ('-items.jsonl', '-judge-A.jsonl', '-judge-B.jsonl'))
cut = lambda t, n=230: (t[:n].rsplit(' ', 1)[0] + ' …') if len(t) > n else t
esc = lambda t: t.replace('|', '/').replace('\n', ' ')
print('| Item | A | B | A\'s reason (shortened) | B\'s reason (shortened) | Cause |')
print('|---|---|---|---|---|---|')
for k in I:
    if k in A and k in B and A[k]['decision'] != B[k]['decision']:
        print(f"| {k}: {esc(cut(I[k]['title'], 80))} | {A[k]['decision']} | {B[k]['decision']} | {esc(cut(A[k]['reason']))} | {esc(cut(B[k]['reason']))} | {causes.get(k, '?')} |")
