#!/usr/bin/env python3
"""Applies the independent checks' "fix" lines to the research files before import (8 Dec 2026).

    python3 -I scripts/p4-apply-check-fixes-2026-12-08.py [--judges data/research-2026-12/adjudication/dec19b-final.jsonl]

Inputs (api/data/research-2026-12/):
  p4-core-countries/{law-standards,enforcement,r2-*-law-standards,r2-*-enforcement}.jsonl with their -check.jsonl files
  p3-observatories/deep-thin-frontier-models.jsonl with deep-thin-frontier-models-check.jsonl

What it does, per research line (the research files are rewritten in place; git keeps the researcher's original):
  - verdict "fix": every key of the check line's `fix` object is applied exactly (field values, quotes, added sources,
    notes); then `check` = passed, naming the check file and the keys applied. Free-text instructions in a fix (notes
    "Replace ... with ...") are carried out as written (FREE_TEXT below, one entry per instruction).
  - verdict "pass": `check` = passed (the importer also reads the check file; the line now says so itself).
  - verdict "fail": `check` = failed (the importer drops it; the line stays in its file as a lead).
  - uncertain (round 1) and the scope questions: decided by the decision-17 panel (dec19b-final.jsonl, --judges):
    publish -> check passed; reject / merge -> held_reason with the panel's reason (imported unpublished, then rejected or
    merged by scripts/dec19b-apply-2026-12-08.mts). Without --judges these lines stay as they are (held).
  - enforcement source types the importer does not know ("regulator", "court", ...) are mapped to the enforcement
    vocabulary (official_decision | court_judgment | authority_announcement | official_report), so that the blocking
    official-source check can see the official source (r2 EMEA check, cross-cutting note).
  - round-1 code values that are not codes (final_status "decided"/"ongoing", appeal_status "none", finding "not stated"
    for an investigation) are mapped to codes (r2 APAC check, "Minor, all decided lines (also round-1 KR-001)").
Idempotent: a line whose `check.fixes_applied` is set is not fixed twice.
"""
import json
import os
import re
import sys

API = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.join(API, 'data', 'research-2026-12')
TODAY = '2026-12-08'

P4 = 'p4-core-countries'
FILES = [
    (P4, 'law-standards'), (P4, 'enforcement'),
    (P4, 'r2-apac-law-standards'), (P4, 'r2-apac-enforcement'),
    (P4, 'r2-americas-law-standards'), (P4, 'r2-americas-enforcement'),
    (P4, 'r2-emea-law-standards'), (P4, 'r2-emea-enforcement'),
    ('p3-observatories', 'deep-thin-frontier-models'),
]
# Round-1 AU-001's fix line sits in the APAC Law & Standards check file (checked there at the owner's request).
EXTRA_CHECKS = {(P4, 'law-standards'): [(P4, 'r2-apac-law-standards')]}

# Free-text fix instructions, carried out as the checker wrote them: (id, fix key) -> function(line) -> None
def _notes_replace(x, new):
    x['notes'] = new

def _notes_add(x, add):
    n = (x.get('notes') or '').strip()
    x['notes'] = f'{n} {add}'.strip() if add not in n else n

def _notes_sub(x, old, new):
    n = x.get('notes') or ''
    if new in n:
        return
    if old not in n:
        raise SystemExit(f'{x["id"]}: notes do not contain {old!r}')
    x['notes'] = n.replace(old, new)

FREE_TEXT = {
    ('obs-2026-12-b3-tfm-004', 'notes'): lambda x: _notes_replace(x, "The blog post (and LG Corp.'s press release lg.co.kr/media/release/29770, also dated 2026-01-12) is the developer's first dated announcement; the Hugging Face repository existed from 2025-12-26 and the press release says the model trended on Hugging Face right after its release there."),
    ('obs-2026-12-b3-tfm-007', 'notes'): lambda x: _notes_sub(x, 'Press reports (leads, not sources) date the announcement 23 July 2026.', "Upstage's Korean press release (upstage.ai/ko/news/solar-open-2-release) is dated 23 July 2026; the English blog announcement is dated 22 July 2026."),
    ('obs-2026-12-b3-tfm-008', 'notes'): lambda x: _notes_replace(x, "Developer's press release dated 6 January 2026; repository created 10 December 2025 (possibly private until release). Claims are the developer's own."),
    ('obs-2026-12-b3-tfm-010', 'notes'): lambda x: _notes_add(x, "'Korea's first hyperscale model' is the developer's own claim. Weights date not stated by the developer (repository commit history: from 31 Dec 2025)."),
    ('obs-2026-12-b3-tfm-013', 'notes'): lambda x: _notes_sub(x, "Press reports (leads) say NAVER Cloud was excluded on the independence criterion (frozen encoder weights); the ministry's own text on this point should be read by a person before that is stated.", "Press reports (leads) about NAVER Cloud's exclusion are not stated here; the ministry's attachment names NAVER Cloud only among teams invited to the additional call."),
    ('obs-2026-12-b3-tfm-050', 'notes'): lambda x: _notes_add(x, "The 'result' quote is a flattened results table (model, score, replay link)."),
    ('obs-2026-12-b3-tfm-058', 'notes'): lambda x: _notes_sub(x, 'read in full before publication.', "Post read in full by the independent check (8 Dec 2026): Kimi K3.1 Pro released October 2026, open weights November; Claude Mythos 5 evaluated with system-level safeguards disabled; AISI's stated limits: the ranges have no active defenders, impose no penalty for alerts and (Doing Life ranges) contain an intentional attack path. Summary consistent."),
    ('obs-2026-12-b3-tfm-071', 'notes'): lambda x: _notes_sub(x, "the TAIDE project is publicly described as a government-backed initiative, which a person should confirm from the project's own page before the record says so.", "government backing is not stated in the record."),
}

# Round-1 code values that are not codes (no fix line names them except KR-001's "decided").
ROUND1_CODES = {
    'P4-ENF-KR-001': {'final_status': 'unknown'},                       # decided; no appeal information in the source
    'P4-ENF-TR-001': {'final_status': 'pending', 'finding': 'none'},    # interim measure inside an open investigation
    'P4-ENF-TR-002': {'final_status': 'pending', 'finding': 'none'},
    'P4-ENF-CO-001': {'appeal_status': 'decided'},                      # Res. 45710/2026 decided the appeal against Res. 78798/2025
    'P4-ENF-JP-001': {'final_status': 'unknown'},                       # r2 APAC check: further appeal not known
    'P4-ENF-SG-001': {'final_status': 'unknown'},
    'P4-ENF-CN-001': {},
}
# The open scope questions the checkers left to "a person": decided by the decision-17 panel (dec19b-*.jsonl). Until the
# panel's final decision is read (--judges), these lines stay uncertain (held), even where their code fixes are applied.
PANEL = {
    'P4-ENF-KR-002', 'P4-ENF-KR-004', 'P4-ENF-MX-001', 'P4-ENF-MX-002', 'P4-ENF-CO-003', 'P4-ENF-CO-004', 'P4-ENF-CO-005',
    'P4-ENF-ZA-001', 'P4-ENF-CO-001',
    'P4-LAW-CO-002', 'P4-LAW-CL-001', 'P4-LAW-AR-002', 'P4-LAW-AR-003', 'P4-LAW-CA-003', 'P4-LAW-AE-002',
    'P4-LAW-CO-001', 'P4-LAW-PE-001', 'P4-LAW-VN-001', 'P4-LAW-KE-001',
}
ENF_TYPES = {'official_decision', 'court_judgment', 'court_filing', 'authority_announcement', 'official_register', 'official_report',
             'respondent_statement', 'press', 'ngo_report', 'research', 'other'}


# Format fixes found by the importer's dry run (codes only; the research's own wording is kept in the notes):
# development kinds and evidence statuses outside the codebook, and weights wording the weights mapper cannot read.
FORMAT = {}
for n in range(39, 48):
    FORMAT[f'obs-2026-12-b3-tfm-{n:03d}'] = {'kind': ('regulator filing list (generative AI services)', 'other')}
for n in range(48, 58):
    FORMAT[f'obs-2026-12-b3-tfm-{n:03d}'] = {'kind': ('benchmark results (benchmark owner)', 'evaluation (benchmark results published by the benchmark owner)'),
                                             'evidence_status': ('published by the benchmark owner', 'reported by third party (the benchmark owner, not the model developers)')}
FORMAT['obs-2026-12-b3-tfm-059'] = {'kind': ('official analysis', 'analysis (official, by a public body)')}
FORMAT['obs-2026-12-b3-tfm-026'] = {'weights_access': ('closed (weights licensable to companies, per the developer)', 'closed weights (licensable to companies, per the developer)')}
FORMAT['obs-2026-12-b3-tfm-061'] = {'weights_access': ('open source on Hugging Face (announced)', 'open weights (announced as open source on Hugging Face)')}
FORMAT['obs-2026-12-b3-tfm-063'] = {'weights_access': ('closed (API, partners, enterprise licence)', 'closed weights (API, partners, enterprise licence)')}
FORMAT['obs-2026-12-b3-tfm-069'] = {'weights_access': ('open', 'open weights')}
FORMAT['P4-ENF-CO-002'] = {'opened_on': (None, 'not stated')}
# The check set subtype "guidance" (regulatory guidance) on four lines the research had coded kind "policy": that subtype
# exists only under kind "legal", as for the eleven other regulator-guidance lines of these files (C4).
for _id in ('P4-LAW-CN-003', 'P4-LAW-JP-002', 'P4-LAW-KR-002', 'P4-LAW-ID-002'):
    FORMAT[_id] = {'kind': ('policy', 'legal')}
# BR-001: the check's notes keep the daily fine in 'outcome' for a preliminary finding; the database allows an amount only
# once decided (enf_sanction_only_when_decided), so the amount the fix line also gave is not stored as a field.
FORMAT['P4-ENF-BR-001'] = {'sanction_amount': (250000, None), 'sanction_currency': ('BRL', None)}
FORMAT['P4-ENF-CO-005'] = {'opened_on': ('2024 (tutelas decided at first instance Nov-Dec 2024)', '2024')}
# the trigger aim_never_ranks: a developer's superlative is not repeated in our summary; it stays in the source quote
_RANK = {
    '031': ('; the team calls it the best fully open European-made LLM to date (its own claim).', '; the team\'s own comparison with other European models is in the quoted source.'),
    '036': (', which it calls its most capable model to date for agentic, software-engineering and long-horizon tasks,', ', which it describes as built for agentic, software-engineering and long-horizon tasks,'),
    '069': ('; the developer states it sets a new state of the art among open deep-research agents on 9 of 10 benchmarks (its own evaluation).', '; the developer reports its own benchmark results against other open deep-research agents (its own evaluation, in the quoted source).'),
    '072': ('; the developer calls it the most capable multilingual open-weight model at its scale (its own claim).', '; the developer\'s own comparison with other models of its size is in the quoted source.'),
}


def apply_format(x):
    done = []
    r = _RANK.get(x['id'].rsplit('-', 1)[-1]) if x['id'].startswith('obs-2026-12-b3-tfm-') else None
    if r and r[0] in (x.get('summary') or ''):
        x['summary'] = x['summary'].replace(r[0], r[1])
        _notes_add(x, f'Summary reworded on {TODAY}: the developer\'s own superlative is kept only in the quoted source (rule aim_never_ranks).')
        done.append('summary (never ranks)')
    for f, (old, new) in FORMAT.get(x['id'], {}).items():
        if x.get(f) == new:
            continue
        if old is not None and x.get(f) != old:
            raise SystemExit(f'{x["id"]}: {f} is {x.get(f)!r}, expected {old!r}')
        was = x.get(f)
        x[f] = new
        _notes_add(x, f'Research wording of {f}: "{was}" (coded for the importer on {TODAY}).')
        done.append(f'{f} (format)')
    return done


def norm_url(u):
    return (u or '').strip().rstrip('/')


def enf_source_type(x, s):
    t = (s.get('source_type') or s.get('type') or '').strip()
    if t in ENF_TYPES:
        return t
    is_dec = norm_url(s.get('url')) == norm_url(x.get('official_decision_url'))
    if t in ('regulator', 'decision'):
        return 'official_decision' if is_dec or t == 'decision' else 'authority_announcement'
    if t in ('court', 'court_decision'):
        return 'court_judgment' if is_dec or t == 'court_decision' else 'authority_announcement'
    if t in ('court_bulletin', 'official_press_release', 'press_release', 'gazette'):
        return 'authority_announcement'
    if t == 'annual_report':
        return 'official_report'
    if t == '' and x.get('action_type') == 'litigation':
        return 'court_judgment'   # a source a fix added untyped: the court's own ruling (P4-ENF-CL-001, Rol 23.322-2025)
    raise SystemExit(f'{x["id"]}: enforcement source type {t!r} has no mapping')


def load(path):
    with open(path, encoding='utf-8') as f:
        return [json.loads(l) for l in f if l.strip()]


def dump(path, rows):
    with open(path, 'w', encoding='utf-8') as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + '\n')


def add_sources(x, srcs):
    srcs = srcs if isinstance(srcs, list) else [srcs]
    have = x.setdefault('sources', [])
    for s in srcs:
        s = {k: v for k, v in s.items()}
        if not any(norm_url(h.get('url')) == norm_url(s['url']) and (h.get('quote') or '') == (s.get('quote') or '') for h in have):
            have.append(s)


def first_sentence_replace(text, new):
    m = re.match(r'(.+?[.;])(\s|$)', text or '', re.S)
    return new + (text[m.end(1):] if m else '')


def apply_fix(x, fix, applied):
    for k, v in fix.items():
        if (x['id'], k) in FREE_TEXT:
            FREE_TEXT[(x['id'], k)](x)
        elif k.startswith('quotes.') and '/' not in k:
            x.setdefault('quotes', {})[k[7:]] = v
        elif k == 'add_source' or k == 'add_sources' or k == 'sources.add':
            add_sources(x, v)
        elif k == 'add_quotes':
            x.setdefault('quotes', {}).update(v)
        elif k == 'add_quotes_en':
            tr = x.get('translation') or {'by': 'aipolicy', 'note': 'English translations of non-English quotes are aipolicy\'s own.'}
            tr.setdefault('quotes_en', {}).update(v)
            x['translation'] = tr
        elif k.startswith('translation.'):
            tr = x.get('translation') or {}
            tr[k[len('translation.'):]] = v
            x['translation'] = tr
        elif k == 'notes_append':
            _notes_add(x, v)
        elif k == 'notes_replace':
            _notes_replace(x, v)
        elif k in ('main_obligations_append', 'outcome_append'):
            f = k[:-len('_append')]
            cur = (x.get(f) or '').strip()
            if v not in cur:
                x[f] = f'{cur} {v}'.strip()
        elif k == 'summary_replace_first_sentence':
            if not (x.get('summary') or '').startswith(v):
                x['summary'] = first_sentence_replace(x.get('summary'), v)
        elif k == 'sources_source_type':
            for i, t in enumerate(v):
                x['sources'][i]['source_type'] = t
        elif k == 'remedy_note':
            _notes_add(x, v)
        elif k == 'sources[attachment entries].licence_or_terms':
            n = 0
            for s in x['sources']:
                if 'fileDown.do' in s.get('url', ''):
                    s['licence_or_terms'] = v; n += 1
            if not n:
                raise SystemExit(f'{x["id"]}: no attachment source')
        elif re.fullmatch(r'sources\[(\d+)\]\.(\w+)', k):
            i, f = re.fullmatch(r'sources\[(\d+)\]\.(\w+)', k).groups()
            x['sources'][int(i)][f] = v
        elif k == 'quotes.result / sources[0].quote / source_quote':
            new = "OpenAI's Astra (max) scores 62.7% on ARC-AGI-3 Semi-Private for $26K."
            x['quotes']['result'] = new; x['source_quote'] = new
            for s in x['sources']:
                if (s.get('quote') or '').endswith(new):
                    s['quote'] = new
        elif k == 'kind/record_type':
            # recommended: kind 'model update', record_type 'observatory-developments'
            x['kind'] = 'model update'; x['record_type'] = 'observatory-developments'
        else:
            x[k] = v
        applied.append(k)


def run(judges=None):
    report = []
    finals = {}
    if judges:
        for d in load(judges):
            finals[d['id']] = d
    for d, base in FILES:
        path = os.path.join(ROOT, d, base + '.jsonl')
        rows = load(path)
        checks = {}
        for cd, cb in [(d, base)] + EXTRA_CHECKS.get((d, base), []):
            cp = os.path.join(ROOT, cd, cb + '-check.jsonl')
            for c in load(cp):
                if c['id'] in {r['id'] for r in rows}:
                    checks[c['id']] = (c, f'{cd}/{cb}-check.jsonl')
        enf = base.endswith('enforcement')
        for x in rows:
            rid = x['id']
            c, cfile = checks.get(rid, (None, None))
            prev = x.get('check') or {}
            done = prev.get('fixes_applied') is not None
            applied = []
            verdict = (c or {}).get('verdict') or (c or {}).get('status')
            if c and not done:
                if verdict == 'fix':
                    apply_fix(x, c['fix'], applied)
                if enf:
                    for k, v in ROUND1_CODES.get(rid, {}).items():
                        if x.get(k) != v:
                            x[k] = v; applied.append(f'{k} (code)')
                status = {'pass': 'passed', 'passed': 'passed', 'fix': 'passed', 'fail': 'failed', 'failed': 'failed'}.get(verdict, 'uncertain')
                if rid in PANEL and status != 'failed':
                    status = 'uncertain'   # until the panel's decision (dec19b-final.jsonl) is applied
                x['check'] = {'status': status, 'date': c.get('date') or c.get('checked_on') or TODAY, 'gate': 'passed',
                              'notes': f'Independent check ({cfile}): {verdict}.' + (f' Fixes applied on {TODAY}: {", ".join(applied)}.' if applied else ''),
                              'checked_by': c.get('checked_by'), 'fixes_applied': applied}
            applied += apply_format(x)
            if enf:
                for s in x.get('sources', []):
                    t = enf_source_type(x, s)
                    if s.get('source_type') != t:
                        s['source_type'] = t
                        applied.append(f'source type {t}')
                # the official report the closure is stated in (official_decision_url) establishes the procedural status
                if not any(s.get('role') in ('establishes_status', 'official_decision') for s in x.get('sources', [])):
                    for s in x.get('sources', []):
                        if s.get('source_type') == 'official_report' and norm_url(s.get('url')) == norm_url(x.get('official_decision_url')):
                            s['role'] = 'establishes_status'; applied.append('source role establishes_status'); break
            j = finals.get(rid)
            if rid in PANEL and not j and x['check'].get('status') == 'uncertain':
                x['held_reason'] = 'Open scope question of the independent check: waits for the decision-17 panel (adjudication/dec19b-*.jsonl).'
            if j and x['check'].get('panel') != j['decision']:
                if j['decision'] == 'publish':
                    for f in j.get('fixes') or []:
                        x[f['field']] = f['value']
                    x['held_reason'] = None
                    x['check'] = {**x['check'], 'status': 'passed', 'panel': 'publish',
                                  'notes': f"{x['check']['notes']} Decided by the decision-17 panel (adjudication/dec19b-final.jsonl, {j['basis']}): publish. {j['reason'][:600]}"}
                else:
                    x['held_reason'] = f"Decided by the decision-17 panel ({j['basis']}): {j['decision']}. {j['reason'][:900]}"
                    x['check'] = {**x['check'], 'status': 'passed' if x['check'].get('status') != 'failed' else 'failed', 'panel': j['decision']}
            report.append((f'{d}/{base}', rid, verdict, x['check'].get('status'), x['check'].get('panel'), applied))
        dump(path, rows)
    return report


if __name__ == '__main__':
    j = None
    if '--judges' in sys.argv:
        j = sys.argv[sys.argv.index('--judges') + 1]
        j = j if os.path.isabs(j) else os.path.join(API, j)
    for r in run(j):
        print(json.dumps(r, ensure_ascii=False))
