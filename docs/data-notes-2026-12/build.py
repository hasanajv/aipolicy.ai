#!/usr/bin/env python3
"""Builds the figures, table alternatives and the statement-to-record map for the first two aipolicy data notes.
Reads only: obs-dump.json (read-only dump of a COPY of scratchpad/obs-sg/pg, taken 1 Dec 2026), fable-verify-obs/findings.json,
api/data/law-provisions/release-1.json + release-2.json, provmatrix-b2/release-1-v3-patch.json, provmatrix-b2/timeline.json,
fable-verify-matrix/cells.json, fable-verify-matrix-b2/cells.json. Writes only into scratchpad/data-notes/.
No AI step: every number below is a count over those records by the rules written in each note's method box."""
import json, re, datetime, collections, html, os, sys

S = '/tmp/claude-0/-home-user-aipolicy-ai/f7e7793b-d6d6-5cd2-b4c4-a4a8f9e3c5f6/scratchpad/'
R = '/home/user/aipolicy.ai/design_handoff_aipolicy_site/'
OUT = S + 'data-notes/'
W = OUT + 'work/'
os.makedirs(OUT + 'charts', exist_ok=True)

# ------------------------------------------------------------------ palette (dataviz reference palette; validated, see work/palette-check.txt)
INK, INK2, GRID, SURF = '#191919', '#666666', '#e3e3e3', '#ffffff'
BLUE_D, BLUE_L = '#1b64be', '#84b9f3'      # ordinal blue ramp, steps 550 and 250 (validated --ordinal on #ffffff)
GREY_M, GREY_L = '#8a8a8a', '#cfcfcf'      # neutral "not assessed" (not a series hue)
FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
esc = html.escape

def svg_open(w, h, title, desc):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" role="img" aria-labelledby="t d" font-family="{FONT}">\n'
            f'<title id="t">{esc(title)}</title>\n<desc id="d">{esc(desc)}</desc>\n'
            f'<defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="{GREY_L}"/><rect width="2.5" height="6" fill="{GREY_M}"/></pattern></defs>\n'
            f'<rect width="{w}" height="{h}" fill="{SURF}"/>\n')

def text(x, y, s, size=13, fill=INK, weight=400, anchor='start', extra=''):
    return f'<text x="{x}" y="{y}" font-size="{size}" fill="{fill}" font-weight="{weight}" text-anchor="{anchor}" {extra}>{esc(str(s))}</text>\n'

def head(title, sub, w):
    return text(24, 34, title, 17, INK, 600) + text(24, 56, sub, 13, INK2)

def foot(y, s):
    return text(24, y, s, 11, INK2)

def d(s):
    return datetime.date.fromisoformat(s)

def fmt(s):
    """YYYY-MM-DD -> 2 August 2026; YYYY-MM -> February 2025."""
    M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
    p = s.split('-')
    return f'{int(p[2])} {M[int(p[1]) - 1]} {p[0]}' if len(p) == 3 else f'{M[int(p[1]) - 1]} {p[0]}' if len(p) == 2 else s

sources = {'generated_on': '2026-12-01', 'status': 'DRAFT — for the owner; nothing here is published',
           'how_to_read': 'Each statement id (A1, A2 … / B1, B2 …) appears in the note as a superscript-style tag. "records" lists the record ids or matrix cells the statement is counted from; "check" lists the independent-check rows that confirm them.',
           'inputs': {}, 'notes': {}}

# =================================================================== NOTE 1 — Seoul 2024
dump = json.load(open(W + 'obs-dump.json'))
findings = json.load(open(S + 'fable-verify-obs/findings.json'))
fv = collections.defaultdict(set)
for r in findings:
    fv[r['item_id']].add(r['final_verdict'])
verdict = lambda i: 'confirmed' if fv[i] == {'confirmed'} else ('needs_person' if 'needs_person' in fv[i] else '/'.join(sorted(fv[i])) or 'not_checked')
fw = {r['id']: r for r in dump['osf_frameworks']}
seoul = sorted([r for r in dump['osc_commitments'] if r['instrument'] == 'seoul_frontier_2024'], key=lambda r: r['developer_name'].lower())
assert len(seoul) == 20
DUE = '2025-02-10'; MADE = '2024-05-21'
assert all(r['due_on'] == DUE for r in seoul)

rows1 = []
for r in seoul:
    v = verdict(r['id'])
    m = re.search(r'SF-[0-9A-F]{8}', r['delivery_basis'] or '')
    sf = m.group(0) if m else None
    if v != 'confirmed':
        grp, why = 'held', 'Held for a person by the independent check: a framework document exists, but it states no publication date'
    elif r['delivery_status'] == 'done':
        grp, why = 'evidence', 'Framework version dated on or before the summit'
    elif sf:
        grp, why = 'held', 'A framework document is dated only to the month of the summit (February 2025); a person decides'
    else:
        grp, why = 'none', 'No dated framework version of this organisation is in the tracker'
    f = fw.get(sf) if sf else None
    use_f = bool(f) and verdict(sf) == 'confirmed'
    rows1.append({'commitment_id': r['id'], 'organisation': r['developer_name'], 'listed_on': r['made_on'], 'due_on': r['due_on'],
                  'stored_status': r['delivery_status'], 'independent_check': v, 'shown_as': grp, 'reason': why,
                  'framework_id': sf if (grp == 'evidence' or use_f) else None,
                  'framework': f"{f['framework_name']}, {f['version_label']}" if (f and (grp == 'evidence' or use_f)) else None,
                  'framework_dated': f['published_on'] if (f and (grp == 'evidence' or use_f)) else None,
                  'date_basis': f['date_basis'] if (f and (grp == 'evidence' or use_f)) else None,
                  'date_quote': f['date_quote'] if (f and grp == 'evidence') else None,
                  'evidence_url': r['delivery_url'] if grp == 'evidence' else None,
                  'risk_domains': f['risk_domains'] if (f and grp == 'evidence') else None,
                  'document_not_read': f['not_read_note'] if (f and grp == 'evidence') else None})
ev = [x for x in rows1 if x['shown_as'] == 'evidence']
held = [x for x in rows1 if x['shown_as'] == 'held']
none = [x for x in rows1 if x['shown_as'] == 'none']
assert (len(ev), len(held), len(none)) == (6, 3, 11), (len(ev), len(held), len(none))
for x in ev:
    assert verdict(x['framework_id']) == 'confirmed' and x['framework_dated'] <= DUE and len(x['framework_dated']) == 10
    x['days_before_summit'] = (d(DUE) - d(x['framework_dated'])).days
ev.sort(key=lambda x: x['framework_dated'])

# first confirmed, fully dated version per developer in the tracker (for the timeline's hollow dots)
ALIAS = {'Google DeepMind': 'Google', 'NAVER': 'Naver'}
conf_fw = [f for f in dump['osf_frameworks'] if verdict(f['id']) == 'confirmed']
first = {}
for f in sorted(conf_fw, key=lambda f: f['published_on']):
    first.setdefault(ALIAS.get(f['developer_name'], f['developer_name']), f)
before_list = [x for x in ev if first[x['organisation']]['published_on'] < x['listed_on'] and len(first[x['organisation']]['published_on']) == 10]
after_due = [f for f in conf_fw if f['published_on'][:7] > DUE[:7]]
fw_devs = sorted({ALIAS.get(f['developer_name'], f['developer_name']) for f in conf_fw})

# ---- chart 1.1: 20 organisations by evidence status (unit chart, every unit named)
def chart_1_1():
    w, h = 720, 512
    s = svg_open(w, h, 'Frontier AI Safety Commitments (Seoul, 2024): 20 organisations by public evidence of a published safety framework',
                 f'{len(ev)} of 20 organisations have a framework version in the tracker dated on or before 10 February 2025; {len(held)} have a framework document whose date cannot be placed against that day; {len(none)} have no dated framework version in the tracker. The last two groups are shown as not yet assessed.')
    s += head('6 of 20 organisations: a framework dated on or before the Paris summit', 'Frontier AI Safety Commitments (Seoul, 2024) · one square per organisation · status on 1 December 2026', w)
    # strip of 20 units
    x0, y0, u, g = 24, 78, 30, 2
    order = [(BLUE_D, ev), ('url(#hatch)', held), (GREY_L, none)]
    i = 0
    for fill, grp in order:
        for _ in grp:
            s += f'<rect x="{x0 + i * (u + g)}" y="{y0}" width="{u}" height="18" fill="{fill}"/>\n'; i += 1
    # three named groups
    y = 136
    blocks = [(BLUE_D, f'{len(ev)}', 'Public evidence: a framework version dated on or before 10 February 2025', sorted(ev, key=lambda x: x['organisation'].lower())),
              ('url(#hatch)', f'{len(held)}', 'Not yet assessed: a framework document exists, but its date is not settled', held),
              (GREY_L, f'{len(none)}', 'Not yet assessed: no dated framework version in the tracker', none)]
    for fill, n, label, grp in blocks:
        s += text(24, y + 6, n, 26, INK, 600) + text(62 if len(n) == 1 else 72, y + 2, label, 13, INK, 600)
        yy = y + 30
        for j, x in enumerate(grp):
            cx = 62 + (j % 3) * 216; cy = yy + (j // 3) * 26
            s += f'<rect x="{cx}" y="{cy - 11}" width="13" height="13" rx="2" fill="{fill}"/>' + text(cx + 20, cy, x['organisation'], 13)
        y = yy + ((len(grp) - 1) // 3 + 1) * 26 + 26
    s += foot(h - 46, '"Not yet assessed" is not a finding that nothing was published: no dated document has been confirmed in the tracker.')
    s += foot(h - 30, 'Source: aipolicy Commitments vs Delivery and Safety frameworks trackers; items confirmed by the independent')
    s += foot(h - 14, 'check of 1 December 2026. DRAFT.')
    return s + '</svg>\n'

# ---- chart 1.2: timeline of the framework versions against the two dates
def chart_1_2():
    w, h = 720, 462
    x0, x1 = 190, 696
    t0, t1 = d('2023-08-01'), d('2025-11-01')
    X = lambda day: x0 + (x1 - x0) * ((day - t0).days / (t1 - t0).days)
    s = svg_open(w, h, 'When the six frameworks were dated, against the day the commitments were published and the first day of the Paris summit',
                 'Dot plot. For each of the six organisations with public evidence: the framework version in force on 10 February 2025 (filled dot) and, where different, the first version in the tracker (hollow dot). ' +
                 '; '.join(f"{x['organisation']}: {fmt(x['framework_dated'])}, {x['days_before_summit']} days before the summit" for x in ev) + '. Microsoft\'s framework is dated February 2025 without a day.')
    s += head('Two of the six frameworks are dated within a week of the summit', 'Filled dot: version in force on 10 February 2025 · hollow dot: first version in the tracker', w)
    top, rh = 108, 38
    rows = ev + [{'organisation': 'Microsoft', 'band': True}]
    bottom = top + rh * len(rows)
    # axis: half-year ticks
    for tk in ['2023-09-01', '2024-01-01', '2024-05-01', '2024-09-01', '2025-01-01', '2025-05-01', '2025-09-01']:
        xx = X(d(tk)); s += f'<line x1="{xx:.1f}" y1="{top - 14}" x2="{xx:.1f}" y2="{bottom}" stroke="{GRID}" stroke-width="1"/>' + text(f'{xx:.1f}', bottom + 18, fmt(tk)[2:] if False else datetime.date.fromisoformat(tk).strftime('%b %Y'), 11, INK2, anchor='middle')
    # reference lines
    for day, lab, anchor, dx in [(MADE, 'Commitments published, 21 May 2024', 'end', -6), (DUE, 'Summit opens, 10 Feb 2025', 'start', 6)]:
        xx = X(d(day)); s += f'<line x1="{xx:.1f}" y1="{top - 22}" x2="{xx:.1f}" y2="{bottom}" stroke="{INK}" stroke-width="1"/>' + text(f'{xx + dx:.1f}', top - 26, lab, 11, INK, 600, anchor)
    for i, x in enumerate(rows):
        cy = top + rh * i + rh / 2
        s += text(24, cy + 4, x['organisation'], 13, INK, 600)
        s += f'<line x1="{x0}" y1="{cy}" x2="{x1}" y2="{cy}" stroke="{GRID}" stroke-width="1"/>'
        if x.get('band'):
            a, b = X(d('2025-02-01')), X(d('2025-02-28'))
            s += f'<rect x="{a:.1f}" y="{cy - 6}" width="{b - a:.1f}" height="12" fill="url(#hatch)"/>' + text(f'{a - 8:.1f}', cy + 4, 'Feb 2025, day not stated', 11, INK2, anchor='end')
            continue
        f1 = first[x['organisation']]
        if f1['id'] != x['framework_id']:
            xa = X(d(f1['published_on']))
            s += f'<line x1="{xa:.1f}" y1="{cy}" x2="{X(d(x["framework_dated"])):.1f}" y2="{cy}" stroke="{BLUE_L}" stroke-width="2"/>'
            s += f'<circle cx="{xa:.1f}" cy="{cy}" r="5" fill="{SURF}" stroke="{BLUE_D}" stroke-width="2"/>' + text(f'{xa - 10:.1f}', cy + 4, datetime.date.fromisoformat(f1['published_on']).strftime('%-d %b %Y'), 11, INK2, anchor='end')
        xb = X(d(x['framework_dated']))
        s += f'<circle cx="{xb:.1f}" cy="{cy}" r="6" fill="{BLUE_D}" stroke="{SURF}" stroke-width="2"/>'
        lab = f"{datetime.date.fromisoformat(x['framework_dated']).strftime('%-d %b %Y')} · {x['days_before_summit']} day{'' if x['days_before_summit'] == 1 else 's'} before"
        s += f'<rect x="{xb + 9:.1f}" y="{cy - 8}" width="{len(lab) * 5.9 + 6:.0f}" height="16" fill="{SURF}"/>' + text(f'{xb + 12:.1f}', cy + 4, lab, 11, INK)
    s += foot(h - 46, 'Dates are those the document or the developer\'s own page states. Amazon\'s date is from Amazon\'s page; the PDF')
    s += foot(h - 30, 'itself is closed to automated readers and was not read. Hatched: dated to the month only, not yet assessed.')
    s += foot(h - 14, 'Source: aipolicy Safety frameworks tracker; versions confirmed by the independent check of 1 December 2026. DRAFT.')
    return s + '</svg>\n'

# ---- chart 1.3: risk domains named, per framework (dot matrix)
DOM = [('cbrn', 'CBRN weapons'), ('cyber', 'Cyber offence'), ('autonomy', 'Autonomy & replication'), ('ai_rnd', 'AI R&D'), ('loss_of_control', 'Loss of control'), ('manipulation', 'Persuasion & manipulation')]
read = [x for x in ev if not x['document_not_read']]
dom_n = {k: sum(1 for x in read if k in x['risk_domains']) for k, _ in DOM}
def chart_1_3():
    w, h = 720, 420
    s = svg_open(w, h, 'Risk domains named in the quoted words of each framework version in force at the summit',
                 'Dot matrix, five framework documents that were read by six risk domains. ' + '; '.join(f"{x['organisation']} ({x['framework']}): {', '.join(dict(DOM)[k] for k in x['risk_domains']) or 'none coded'}" for x in read) + '. Amazon: document not read.')
    s += head(f'CBRN weapons is the domain named most often: {dom_n["cbrn"]} of the {len(read)} documents read', 'Version in force on 10 February 2025 · dot: the document\'s quoted words name the domain', w)
    x0, cw, top, rh = 290, 76, 130, 34
    for j, (k, lab) in enumerate(DOM):
        cx = x0 + j * cw
        parts = lab.replace(' & ', ' &|').split('|') if '&' in lab else lab.split(' ', 1)
        for li, p in enumerate(parts):
            s += text(cx, 92 + li * 14, p, 11, INK, 600, 'middle')
    for i, x in enumerate(sorted(ev, key=lambda x: x['organisation'].lower())):
        cy = top + i * rh
        s += text(24, cy - 2, x['organisation'], 13, INK, 600) + text(24, cy + 12, x['framework'], 10.5, INK2)
        s += f'<line x1="{x0 - 30}" y1="{cy + 20}" x2="{x0 + 5 * cw + 30}" y2="{cy + 20}" stroke="{GRID}" stroke-width="1"/>'
        if x['document_not_read']:
            s += text(x0 - 12, cy + 4, 'document not read (PDF closed to automated readers): not coded', 11, INK2)
            continue
        for j, (k, lab) in enumerate(DOM):
            cx = x0 + j * cw
            if k in x['risk_domains']:
                s += f'<circle cx="{cx}" cy="{cy}" r="7" fill="{BLUE_D}"><title>{esc(x["organisation"])}: names {esc(lab)}</title></circle>'
            else:
                s += f'<circle cx="{cx}" cy="{cy}" r="2" fill="{GREY_L}"/>'
    cy = top + len(ev) * rh + 8
    s += text(24, cy, f'Documents naming it (of {len(read)})', 12, INK, 600)
    for j, (k, lab) in enumerate(DOM):
        s += text(x0 + j * cw, cy, dom_n[k], 14, INK, 600, 'middle')
    s += foot(h - 46, 'No dot: the quoted words do not name the domain. It does not mean the framework ignores that risk. Not a rating.')
    s += foot(h - 30, 'Source: aipolicy Safety frameworks tracker (risk domains by a written keyword rule over the quoted words);')
    s += foot(h - 14, 'versions confirmed by the independent check of 1 December 2026. DRAFT.')
    return s + '</svg>\n'

open(OUT + 'charts/note1-fig1-status.svg', 'w').write(chart_1_1())
open(OUT + 'charts/note1-fig2-timeline.svg', 'w').write(chart_1_2())
open(OUT + 'charts/note1-fig3-risk-domains.svg', 'w').write(chart_1_3())

# table alternatives (markdown)
LBL = {'evidence': 'Public evidence, dated on or before 10 Feb 2025', 'held': 'Not yet assessed (document exists, date not settled)', 'none': 'Not yet assessed (no dated version in the tracker)'}
t1 = '| Organisation | Listed on | Shown as | Framework version (date stated) | Record |\n|---|---|---|---|---|\n' + ''.join(
    f"| {x['organisation']} | {fmt(x['listed_on'])} | {LBL[x['shown_as']]} | {(x['framework'] + ' (' + fmt(x['framework_dated']) + ')') if x['shown_as'] == 'evidence' else ('Frontier Governance Framework, Version 1 (February 2025, no day)' if x['organisation'] == 'Microsoft' else '—')} | {x['commitment_id']} |\n" for x in rows1)
t2 = '| Organisation | Version in force on 10 Feb 2025 | Date stated | Days before the summit | Where the date is stated | First version in the tracker |\n|---|---|---|---|---|---|\n' + ''.join(
    f"| {x['organisation']} | {x['framework']} | {fmt(x['framework_dated'])} | {x['days_before_summit']} | {'developer\'s page' if x['date_basis'] == 'developer_page' else 'the document'} | {first[x['organisation']]['version_label']} ({fmt(first[x['organisation']]['published_on'])}) |\n" for x in ev)
t3 = '| Organisation | Framework version | ' + ' | '.join(l for _, l in DOM) + ' |\n|---|---|' + '---|' * len(DOM) + '\n' + ''.join(
    f"| {x['organisation']} | {x['framework']} | " + (' | '.join('named' if k in x['risk_domains'] else '—' for k, _ in DOM) if not x['document_not_read'] else ' | '.join(['not read'] * len(DOM))) + ' |\n' for x in sorted(ev, key=lambda x: x['organisation'].lower())) + \
    f"| **Documents naming it (of {len(read)})** | | " + ' | '.join(f'**{dom_n[k]}**' for k, _ in DOM) + ' |\n'
json.dump({'fig1': rows1, 'fig2': ev, 'fig3_domain_counts': dom_n}, open(OUT + 'charts/note1-data.json', 'w'), indent=1, ensure_ascii=False)

chk = lambda ids: [f'fable-verify-obs/findings.json#item_id={i} (final_verdict={verdict(i)})' for i in ids]
n1 = {
 'A1': {'statement': '20 organisations are listed as having agreed to the Frontier AI Safety Commitments (16 on 21 May 2024, 4 added on 7 February 2025).',
        'value': {'total': 20, 'listed_2024-05-21': sum(1 for x in rows1 if x['listed_on'] == MADE), 'added_2025-02-07': sum(1 for x in rows1 if x['listed_on'] == '2025-02-07')},
        'records': [x['commitment_id'] for x in rows1], 'fields': ['osc_commitments.developer_name', 'made_on', 'named_quote'], 'check': 'fable-verify-obs/findings.json: field "developer named on official page" for each id'},
 'A2': {'statement': 'The promise and its deadline, quoted.', 'value': {'promise_quote': seoul[0]['promise_quote'], 'due_on': DUE, 'due_quote': seoul[0]['due_quote'], 'promise_url': seoul[0]['promise_url'], 'due_url': seoul[0]['due_url']},
        'records': [seoul[0]['id']], 'fields': ['promise_quote', 'due_on', 'due_quote'], 'curated_source': 'api/src/modules/datasets/safety-commitments/instruments.ts (seoul_frontier_2024)'},
 'A3': {'statement': '6 of 20 organisations have a confirmed framework version dated on or before 10 February 2025.', 'value': len(ev),
        'records': [x['commitment_id'] for x in ev] + [x['framework_id'] for x in ev], 'rule': 'delivery_status = done AND final_verdict = confirmed for the commitment and for the framework version it rests on', 'check': chk([x['commitment_id'] for x in ev] + [x['framework_id'] for x in ev])},
 'A4': {'statement': '14 organisations are shown as not yet assessed: 3 with a framework document whose date cannot be placed against the summit day, 11 with no dated framework version in the tracker.',
        'value': {'not_yet_assessed': len(held) + len(none), 'document_date_not_settled': [x['organisation'] for x in held], 'no_dated_version_in_tracker': [x['organisation'] for x in none]},
        'records': [x['commitment_id'] for x in held + none], 'rule': 'final_verdict = needs_person → shown as not yet assessed (NVIDIA SC-0683E99B, xAI SC-96C10BC7); stored delivery_status = not_assessed → not yet assessed',
        'check': chk([x['commitment_id'] for x in held])},
 'A5': {'statement': 'Dates of the six framework versions and days before the summit.', 'value': {x['organisation']: {'version': x['framework'], 'dated': x['framework_dated'], 'days_before_summit': x['days_before_summit'], 'date_quote': x['date_quote'], 'date_basis': x['date_basis']} for x in ev},
        'records': [x['framework_id'] for x in ev], 'fields': ['osf_frameworks.published_on', 'date_quote', 'date_basis'], 'rule': 'days = 2025-02-10 minus published_on'},
 'A6': {'statement': 'Two of the six versions are dated within seven days of the summit. For three organisations (OpenAI, Anthropic, Google) a framework version in the tracker is dated before the commitments were published on 21 May 2024. Magic\'s policy (2 July 2024) is dated before Magic was added to the list (7 February 2025).',
        'value': {'within_7_days': [x['organisation'] for x in ev if x['days_before_summit'] <= 7], 'version_in_force_predates_listing': [x['organisation'] for x in ev if x['framework_dated'] < x['listed_on']],
                  'first_version_predates_listing': {x['organisation']: first[x['organisation']]['id'] + ' ' + first[x['organisation']]['published_on'] for x in before_list}},
        'records': [x['framework_id'] for x in ev] + [first[x['organisation']]['id'] for x in before_list]},
 'A7': {'statement': f'Risk domains named in the quoted words of the {len(read)} documents read (Amazon\'s PDF was not read).', 'value': dom_n, 'records': [x['framework_id'] for x in ev], 'fields': ['osf_frameworks.risk_domains', 'domain_quotes', 'thresholds_stated', 'not_read_note'],
        'rule': 'keyword rule DOMAIN_RULES in api/src/modules/datasets/safety-frameworks/frameworks.ts'},
 'A8': {'statement': f'The tracker holds {len(conf_fw)} confirmed framework versions from {len(fw_devs)} developers; {len(after_due)} are dated after February 2025.', 'value': {'confirmed_versions': len(conf_fw), 'developers': fw_devs, 'dated_after_2025-02': len(after_due), 'held_for_a_person': [f['id'] for f in dump['osf_frameworks'] if verdict(f['id']) != 'confirmed']},
        'records': [f['id'] for f in conf_fw], 'rule': 'final_verdict = confirmed; "after" = published_on month later than 2025-02'},
 'A9': {'statement': 'Limit: documents left out of the tracker because they state no date or could not be read (Meta, OpenAI "Frontier Governance Framework", Cohere, G42).', 'records': [], 'curated_source': 'api/src/modules/datasets/safety-frameworks/frameworks.ts, header comment "Left out on 1 Dec 2026"; fable-verify-obs/report.md, systemic issue 5'},
}
sources['notes']['note-1-seoul-2024'] = n1

# =================================================================== NOTE 2 — content labelling
r1 = json.load(open(R + 'api/data/law-provisions/release-1.json'))
r2 = json.load(open(R + 'api/data/law-provisions/release-2.json'))
patch = json.load(open(S + 'provmatrix-b2/release-1-v3-patch.json'))
assert not [c for c in patch['changes'] if c['cell'].endswith('/content_labelling')]   # the v3 patch does not touch a labelling cell
ver = {}
for f, rel in [('fable-verify-matrix/cells.json', 'release-1'), ('fable-verify-matrix-b2/cells.json', 'release-2')]:
    for c in json.load(open(S + f)):
        ver[(c['law'], c['provision_key'])] = (c, f)
tl = {l['law']: l for l in json.load(open(S + 'provmatrix-b2/timeline.json'))['laws']}
GROUP = {'eu-ai-act': 'European Union', 'kr-ai-basic-act': 'Republic of Korea', 'kr-ai-basic-act-decree': 'Republic of Korea', 'jp-ai-promotion': 'Japan', 'it-l132-2025': 'Italy', 'tw-ai-basic-act': 'Taiwan', 'coe-ai-convention': 'Council of Europe (treaty)'}
def cell(L, key):
    return [c for c in L['cells'] if c['provision'] == key][0]
def confirmed(law, key):
    c, f = ver[(law, key)]
    return bool(c['agree']) and not c.get('needs_person')
rows2 = []
for rel, D in [('release-1', r1), ('release-2', r2)]:
    for L in D['laws']:
        k = L['law']['key']; c = cell(L, 'content_labelling'); v, vf = ver[(k, 'content_labelling')]
        assert confirmed(k, 'content_labelling') and v['coder_value'] == c['value'] == v['your_value']
        g = GROUP.get(k) or ('China' if k.startswith('cn-') else 'United States (state laws and rules)' if k.startswith('us-') else None)
        row = {'law': k, 'short': L['law']['short'], 'jurisdiction': L['law']['jurisdiction'], 'group': g, 'release': rel, 'language': L['law']['language'], 'value': c['value'], 'articles': c.get('articles'),
               'quote': c.get('quote'), 'translation': c.get('translation'), 'note': c.get('note'), 'cell': f'{k}/content_labelling', 'check_file': vf, 'state_only': 'Binds the State, not operators' in (c.get('note') or '')}
        # the day the labelling duty applies (only for "present")
        if c['value'] == 'present':
            eif = cell(L, 'entry_into_force'); assert confirmed(k, 'entry_into_force') and confirmed(k, 'application_dates')
            if k in tl:
                row['applies_from'] = tl[k]['provisions']['content_labelling']['applies_from']; row['applies_basis'] = 'provmatrix-b2/timeline.json, provisions.content_labelling.applies_from (checked: fable-verify-matrix-b2/timeline-check.json)'
            elif k == 'eu-ai-act':
                ad = cell(L, 'application_dates')['structured']['dates']
                row['applies_from'] = [x['date'] for x in ad if 'Article 50' in x['what'] and 'General application' in x['what']][0]
                row['applies_also'] = [x['date'] for x in ad if 'Article 50(2)' in x['what']][0]
                row['applies_basis'] = 'eu-ai-act/application_dates, structured.dates ("General application (including Article 50 …)" and "Article 50(2) for systems already on the market before 2 August 2026")'
            else:
                row['applies_from'] = eif['structured']['date']; row['applies_basis'] = f'{k}/entry_into_force, structured.date (no later date for the labelling article in {k}/application_dates)'
        rows2.append(row)
assert len(rows2) == 20
cnt = collections.Counter(r['value'] for r in rows2)
assert (cnt['present'], cnt['partial'], cnt['absent']) == (9, 2, 9)
GORDER = ['China', 'Republic of Korea', 'European Union', 'United States (state laws and rules)', 'Council of Europe (treaty)', 'Taiwan', 'Italy', 'Japan']
by_g = {g: collections.Counter(r['value'] for r in rows2 if r['group'] == g) for g in GORDER}
assert sum(sum(c.values()) for c in by_g.values()) == 20
VAL = {'present': 'Labelling duty found', 'partial': 'Partly: binds the State only, no labelling rule', 'absent': 'Not found in the text'}
FILL = {'present': BLUE_D, 'partial': BLUE_L, 'absent': SURF}

def mark(cx, cy, v, r=7):
    if v == 'absent':
        return f'<circle cx="{cx}" cy="{cy}" r="{r - 1}" fill="{SURF}" stroke="{GREY_M}" stroke-width="1.5"/>'
    return f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{FILL[v]}"/>'
def legend(x, y):
    s = ''
    for v, wdt in [('present', 170), ('partial', 300), ('absent', 0)]:
        s += mark(x + 7, y - 4, v) + text(x + 20, y, VAL[v], 12, INK); x += wdt + 20
    return s

def short_art(a):
    return a.replace('Bus. & Prof. Code ', '') if a else '—'

def chart_2_1():
    ordered = [r for g in GORDER for r in sorted([r for r in rows2 if r['group'] == g], key=lambda r: ({'present': 0, 'partial': 1, 'absent': 2}[r['value']], r['short']))]
    w, rh, top = 720, 24, 112
    nG = len(GORDER); h = top + len(ordered) * rh + nG * 10 + 66
    s = svg_open(w, h, 'How 20 legal instruments treat the labelling of AI-generated content', f'{cnt["present"]} instruments contain a labelling duty, {cnt["partial"]} bind only the State without a labelling rule, {cnt["absent"]} contain none. ' + '; '.join(f"{r['short']}: {VAL[r['value']]}{' (' + r['articles'] + ')' if r['articles'] else ''}" for r in ordered))
    s += head(f'{cnt["present"]} of 20 instruments contain a duty to label AI-generated content', 'AI Law Provision Matrix, provision "Labelling of AI-generated content" · texts as in force on 1 December 2026', w)
    s += legend(24, 84)
    y = top; lastg = None
    for r in ordered:
        if r['group'] != lastg:
            y += 10; s += f'<line x1="24" y1="{y - 8}" x2="{w - 24}" y2="{y - 8}" stroke="{GRID}" stroke-width="1"/>'; lastg = r['group']
            s += text(24, y + 8, r['group'].replace(' (state laws and rules)', '').replace(' (treaty)', ''), 11.5, INK2, 600)
        s += mark(178, y + 4, r['value']) + text(194, y + 8, r['short'].replace('California CCPA regulations (ADMT, risk assessments, cybersecurity audits)', 'California CCPA regulations (ADMT)').replace('China Interim Measures for Anthropomorphic AI Interaction Services', 'China Anthropomorphic AI Interaction Measures').replace('Council of Europe Framework Convention on AI (CETS 225)', 'Framework Convention on AI (CETS 225)'), 12.5, INK)
        s += text(w - 24, y + 8, short_art(r['articles']), 11.5, INK2, anchor='end')
        y += rh
    s += foot(h - 46, '"Not found" describes the text coded, not the whole legal system: another instrument of the same jurisdiction')
    s += foot(h - 30, 'may contain a labelling rule.')
    s += foot(h - 14, 'Source: aipolicy AI Law Provision Matrix, releases 1 and 2; all 20 cells confirmed by the independent check, 1 Dec 2026. DRAFT.')
    return s + '</svg>\n'

def chart_2_2():
    w, rh, top = 720, 34, 112
    h = top + len(GORDER) * rh + 72
    s = svg_open(w, h, 'Labelling of AI-generated content: instruments coded, by jurisdiction', '; '.join(f"{g}: {by_g[g]['present']} with a duty, {by_g[g]['partial']} partly, {by_g[g]['absent']} not found" for g in GORDER))
    s += head('Labelling duties: 5 of 5 Chinese texts, 1 of 8 US state texts', 'One mark per instrument coded · the 20 texts in the Matrix, not all law of each jurisdiction', w)
    s += legend(24, 84)
    for i, g in enumerate(GORDER):
        cy = top + i * rh + 14
        s += text(24, cy + 4, g, 13, INK)
        x = 290
        for v in ['present', 'partial', 'absent']:
            for _ in range(by_g[g][v]):
                s += mark(x, cy, v, 8); x += 22
        tot = sum(by_g[g].values())
        lab = f"{by_g[g]['present']} of {tot}" if tot > 1 else {'present': '1 of 1', 'partial': 'partly', 'absent': '0 of 1'}[[v for v in by_g[g] if by_g[g][v]][0]]
        s += text(x + 8, cy + 4, lab + (' with a duty' if i == 0 else ''), 12, INK2)
        s += f'<line x1="24" y1="{cy + 17}" x2="{w - 24}" y2="{cy + 17}" stroke="{GRID}" stroke-width="1"/>'
    s += foot(h - 46, 'The Matrix codes selected instruments. The eight US texts are state statutes or rules (California, Colorado,')
    s += foot(h - 30, 'New York, Texas, Utah); no US federal text is coded.')
    s += foot(h - 14, 'Source: aipolicy AI Law Provision Matrix, releases 1 and 2; cells confirmed by the independent check, 1 Dec 2026. DRAFT.')
    return s + '</svg>\n'

pres = sorted([r for r in rows2 if r['value'] == 'present'], key=lambda r: (r['applies_from'], r['short']))
def chart_2_3():
    w, rh, top = 720, 30, 104
    x0, x1 = 330, 690
    t0, t1 = d('2022-01-01'), d('2027-07-01')
    X = lambda day: x0 + (x1 - x0) * ((day - t0).days / (t1 - t0).days)
    bottom = top + len(pres) * rh
    h = bottom + 86
    s = svg_open(w, h, 'From when the labelling duty applies, for the nine instruments that contain one', '; '.join(f"{r['short']}: {fmt(r['applies_from'])}" + (f" (and {fmt(r['applies_also'])} for systems already on the market)" if r.get('applies_also') else '') for r in pres))
    n2026 = sum(1 for r in pres if r['applies_from'].startswith('2026'))
    s += head(f'{n2026} of the 9 labelling duties began to apply in 2026', 'Date from which the labelling provision applies, as the instrument states it · coded on 1 December 2026', w)
    for yr in range(2022, 2028):
        xx = X(d(f'{yr}-01-01')); s += f'<line x1="{xx:.1f}" y1="{top - 10}" x2="{xx:.1f}" y2="{bottom}" stroke="{GRID}" stroke-width="1"/>' + text(f'{xx:.1f}', bottom + 18, yr, 11, INK2, anchor='middle')
    xx = X(d('2026-12-01')); s += f'<line x1="{xx:.1f}" y1="{top - 10}" x2="{xx:.1f}" y2="{bottom}" stroke="{INK}" stroke-width="1"/>' + text(f'{xx + 5:.1f}', top - 14, 'coded 1 Dec 2026', 10.5, INK, 600, 'middle')
    for i, r in enumerate(pres):
        cy = top + i * rh + rh / 2
        nm = r['short'].replace('China Interim Measures for Anthropomorphic AI Interaction Services', 'China Anthropomorphic AI Interaction Measures').replace('China Interim Measures for Generative AI Services', 'China Generative AI Measures')
        s += text(24, cy + 4, nm, 12.5, INK)
        s += f'<line x1="{x0}" y1="{cy}" x2="{x1}" y2="{cy}" stroke="{GRID}" stroke-width="1"/>'
        xb = X(d(r['applies_from']))
        lab = datetime.date.fromisoformat(r['applies_from']).strftime('%-d %b %Y')
        if r.get('applies_also'):
            xc = X(d(r['applies_also']))
            s += f'<circle cx="{xc:.1f}" cy="{cy}" r="5" fill="{SURF}" stroke="{BLUE_D}" stroke-width="2"><title>Article 50(2) for systems already on the market: {fmt(r["applies_also"])}</title></circle>'
        s += f'<circle cx="{xb:.1f}" cy="{cy}" r="6" fill="{BLUE_D}" stroke="{SURF}" stroke-width="2"/>'
        if xb > x0 + 180:
            s += text(f'{xb - 12:.1f}', cy + 4, lab + (' · hollow: 2 Dec 2026, systems already on the market' if False else ''), 11, INK, anchor='end')
        else:
            s += text(f'{xb + 12:.1f}', cy + 4, lab, 11, INK)
    s += foot(h - 46, 'Hollow dot (EU AI Act): 2 December 2026, for systems already on the market before 2 August 2026 (Article 111(4)).')
    s += foot(h - 30, 'Source: aipolicy AI Law Provision Matrix (entry-into-force and application-date cells, provision timeline);')
    s += foot(h - 14, 'cells confirmed by the independent check of 1 December 2026. DRAFT.')
    return s + '</svg>\n'

open(OUT + 'charts/note2-fig1-matrix.svg', 'w').write(chart_2_1())
open(OUT + 'charts/note2-fig2-by-jurisdiction.svg', 'w').write(chart_2_2())
open(OUT + 'charts/note2-fig3-applies-from.svg', 'w').write(chart_2_3())
json.dump({'fig1': rows2, 'fig2': {g: dict(by_g[g]) for g in GORDER}, 'fig3': [{k: r.get(k) for k in ('law', 'short', 'applies_from', 'applies_also', 'applies_basis')} for r in pres]}, open(OUT + 'charts/note2-data.json', 'w'), indent=1, ensure_ascii=False)

u1 = '| Jurisdiction | Instrument | Coded value | Article cited | Matrix cell |\n|---|---|---|---|---|\n' + ''.join(f"| {r['group']} | {r['short']} | {VAL[r['value']]} | {r['articles'] or '—'} | `{r['cell']}` ({r['release']}) |\n" for g in GORDER for r in rows2 if r['group'] == g)
u2 = '| Jurisdiction | Instruments coded | Labelling duty found | Partly (State only) | Not found |\n|---|---|---|---|---|\n' + ''.join(f"| {g} | {sum(by_g[g].values())} | {by_g[g]['present']} | {by_g[g]['partial']} | {by_g[g]['absent']} |\n" for g in GORDER) + f"| **Total** | **20** | **{cnt['present']}** | **{cnt['partial']}** | **{cnt['absent']}** |\n"
u3 = '| Instrument | Labelling duty applies from | Basis |\n|---|---|---|\n' + ''.join(f"| {r['short']} | {fmt(r['applies_from'])}" + (f"; {fmt(r['applies_also'])} for systems already on the market before 2 August 2026" if r.get('applies_also') else '') + f" | {r['applies_basis'].split(',')[0]} |\n" for r in pres)

cells = lambda rs: [r['cell'] + ' @' + r['release'] for r in rs]
P = lambda v: [r for r in rows2 if r['value'] == v]
n2 = {
 'B1': {'statement': '20 instruments are coded for the provision "Labelling of AI-generated content" (9 in release 1, 11 in release 2); all 20 cells were confirmed by the independent check.', 'value': {'release-1': 9, 'release-2': 11, 'confirmed': 20},
        'records': cells(rows2), 'check': ['fable-verify-matrix/cells.json (provision_key=content_labelling, 9 rows, agree=true)', 'fable-verify-matrix-b2/cells.json (provision_key=content_labelling, 11 rows, agree=true)'],
        'codebook': 'api/src/modules/datasets/law-provisions/codebook.ts, content_labelling: "A duty to label, watermark or otherwise mark content as generated or altered by AI, including deepfake disclosure."',
        'patch_note': 'provmatrix-b2/release-1-v3-patch.json changes 5 release-1 cells, none of them a content_labelling cell.'},
 'B2': {'statement': '9 contain a labelling duty, 2 are coded "partly", 9 contain none.', 'value': dict(cnt), 'records': {'present': cells(P('present')), 'partial': cells(P('partial')), 'absent': cells(P('absent'))}},
 'B3': {'statement': 'Counts by jurisdiction.', 'value': {g: dict(by_g[g]) for g in GORDER}, 'records': {g: cells([r for r in rows2 if r['group'] == g]) for g in GORDER}},
 'B4': {'statement': 'Quotations and articles for the nine duties and the two "partly" cells.', 'value': {r['short']: {'articles': r['articles'], 'quote': r['quote'], 'working_translation_not_official': r['translation'], 'language': r['language']} for r in P('present') + P('partial')}, 'records': cells(P('present') + P('partial')),
        'check': 'article_ok = true and quote_supports = true for each of these cells in the two cells.json files; quotation found word for word inside the cited article by the coder\'s program (release method)'},
 'B5': {'statement': 'The two "partly" cells bind the State, not operators, and set no labelling rule.', 'value': {r['short']: r['note'] for r in P('partial')}, 'records': cells(P('partial'))},
 'B6': {'statement': 'Dates from which the nine duties apply; ' + str(sum(1 for r in pres if r['applies_from'].startswith('2026'))) + ' of 9 in 2026; the earliest and latest.', 'value': {r['short']: {'applies_from': r['applies_from'], **({'also': r['applies_also']} if r.get('applies_also') else {})} for r in pres},
        'records': {r['short']: r['applies_basis'] for r in pres}, 'check': 'entry_into_force and application_dates cells of these laws: agree = true in cells.json; timeline: fable-verify-matrix-b2/timeline-check.json ("confirmed" list)'},
 'B7': {'statement': 'What the notes of the cells record about the kind of mark (machine-readable / visible), as quoted in the text of the note.', 'value': {r['short']: r['note'] for r in P('present')}, 'records': cells(P('present'))},
 'B8': {'statement': 'Italy: Article 26 criminalises spreading deceptive AI-altered content (a ban, not a labelling duty). California SB 243: notifications concern the interaction, not the content.', 'value': {r['short']: r['note'] for r in P('absent') if r['law'] in ('it-l132-2025', 'us-ca-sb243')}, 'records': ['it-l132-2025/content_labelling @release-2', 'us-ca-sb243/content_labelling @release-2']},
 'B9': {'statement': 'Limit: Council of Europe Convention status and entry into force are not verified (held for a person); no date is shown for it.', 'records': ['coe-ai-convention/entry_into_force @release-2 (needs_person = true)'], 'check': 'fable-verify-matrix-b2/report.md, "Final re-check": 340 of 341 confirmed'},
}
sources['notes']['note-2-content-labelling'] = n2
sources['inputs'] = {
 'safety trackers': {'read': 'a private COPY of scratchpad/obs-sg/pg (PGlite), one process, read-only, on 1 Dec 2026; the copy was deleted; dump kept at data-notes/work/obs-dump.json', 'tables': ['osc_commitments (44 rows, 20 Seoul)', 'osf_frameworks (27 rows)'],
                     'curated files': ['api/src/modules/datasets/safety-commitments/instruments.ts', 'api/src/modules/datasets/safety-frameworks/frameworks.ts'], 'independent check': 'scratchpad/fable-verify-obs/findings.json (item-level final_verdict)'},
 'provision matrix': {'files': ['api/data/law-provisions/release-1.json', 'api/data/law-provisions/release-2.json', 'scratchpad/provmatrix-b2/release-1-v3-patch.json', 'scratchpad/provmatrix-b2/timeline.json'],
                      'independent check': ['scratchpad/fable-verify-matrix/cells.json', 'scratchpad/fable-verify-matrix-b2/cells.json', 'scratchpad/fable-verify-matrix-b2/timeline-check.json']},
 'figures': {'palette': 'dataviz reference palette: ordinal blue steps 550 (#1b64be) and 250 (#84b9f3) on #ffffff, validated with validate_palette.js --ordinal; neutral greys for "not yet assessed"', 'build': 'data-notes/work/build.py'},
}
json.dump(sources, open(OUT + 'notes-sources.json', 'w'), indent=1, ensure_ascii=False)
open(W + 'tables.md', 'w').write('\n\n'.join(['## note1 fig1', t1, '## note1 fig2', t2, '## note1 fig3', t3, '## note2 fig1', u1, '## note2 fig2', u2, '## note2 fig3', u3]))

# facts for the writer
print(json.dumps({'A': {'ev': [(x['organisation'], x['framework'], x['framework_dated'], x['days_before_summit'], x['date_basis']) for x in ev], 'held': [x['organisation'] for x in held], 'none': [x['organisation'] for x in none],
                        'first': {k: (v['version_label'], v['published_on']) for k, v in first.items()}, 'before_list': [x['organisation'] for x in before_list], 'dom_n': dom_n, 'conf_fw': len(conf_fw), 'fw_devs': fw_devs, 'after_due': len(after_due)},
                  'B': {'cnt': cnt, 'by_g': {g: dict(by_g[g]) for g in GORDER}, 'pres': [(r['short'], r['applies_from'], r.get('applies_also')) for r in pres]}}, indent=1, default=str))
