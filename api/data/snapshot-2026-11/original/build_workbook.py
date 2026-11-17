#!/usr/bin/env python3
"""Builds the Global AI Policy Country Database workbook from the researchers' JSON files.

Usage: python3 build_workbook.py <output.xlsx>
Reads, from this folder: countries.json, methods_and_trackers.json, international.json and the regional files
(europe, americas, east_asia_pacific, south_central_west_asia, africa).json. Validates every coded value against the
controlled vocabularies and writes what it finds to the QA_Report sheet. Nothing is invented here: a value that is
missing or not allowed is written as "unknown" and reported.
"""
import json, os, re, sys, datetime
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import CellIsRule, FormulaRule

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'Global AI Policy Country Database 2026-11.xlsx')
SNAPSHOT_ID, SNAPSHOT_DATE, VERSION = '2026-11', '2026-11-16', '1.0.0'
REGIONAL = ['europe', 'americas', 'east_asia_pacific', 'south_central_west_asia', 'africa']

ISO3 = dict(AF='AFG',AL='ALB',DZ='DZA',AD='AND',AO='AGO',AG='ATG',AR='ARG',AM='ARM',AU='AUS',AT='AUT',AZ='AZE',BS='BHS',BH='BHR',BD='BGD',BB='BRB',BY='BLR',BE='BEL',BZ='BLZ',BJ='BEN',BT='BTN',BO='BOL',BA='BIH',BW='BWA',BR='BRA',BN='BRN',BG='BGR',BF='BFA',BI='BDI',CV='CPV',KH='KHM',CM='CMR',CA='CAN',CF='CAF',TD='TCD',CL='CHL',CN='CHN',CO='COL',KM='COM',CG='COG',CD='COD',CR='CRI',CI='CIV',HR='HRV',CU='CUB',CY='CYP',CZ='CZE',DK='DNK',DJ='DJI',DM='DMA',DO='DOM',EC='ECU',EG='EGY',SV='SLV',GQ='GNQ',ER='ERI',EE='EST',SZ='SWZ',ET='ETH',FJ='FJI',FI='FIN',FR='FRA',GA='GAB',GM='GMB',GE='GEO',DE='DEU',GH='GHA',GR='GRC',GD='GRD',GT='GTM',GN='GIN',GW='GNB',GY='GUY',HT='HTI',VA='VAT',HN='HND',HK='HKG',HU='HUN',IS='ISL',IN='IND',ID='IDN',IR='IRN',IQ='IRQ',IE='IRL',IL='ISR',IT='ITA',JM='JAM',JP='JPN',JO='JOR',KZ='KAZ',KE='KEN',KI='KIR',KP='PRK',KR='KOR',KW='KWT',KG='KGZ',LA='LAO',LV='LVA',LB='LBN',LS='LSO',LR='LBR',LY='LBY',LI='LIE',LT='LTU',LU='LUX',MO='MAC',MG='MDG',MW='MWI',MY='MYS',MV='MDV',ML='MLI',MT='MLT',MH='MHL',MR='MRT',MU='MUS',MX='MEX',FM='FSM',MD='MDA',MC='MCO',MN='MNG',ME='MNE',MA='MAR',MZ='MOZ',MM='MMR',NA='NAM',NR='NRU',NP='NPL',NL='NLD',NZ='NZL',NI='NIC',NE='NER',NG='NGA',MK='MKD',NO='NOR',OM='OMN',PK='PAK',PW='PLW',PS='PSE',PA='PAN',PG='PNG',PY='PRY',PE='PER',PH='PHL',PL='POL',PT='PRT',QA='QAT',RO='ROU',RU='RUS',RW='RWA',KN='KNA',LC='LCA',VC='VCT',WS='WSM',SM='SMR',ST='STP',SA='SAU',SN='SEN',RS='SRB',SC='SYC',SL='SLE',SG='SGP',SK='SVK',SI='SVN',SB='SLB',SO='SOM',ZA='ZAF',SS='SSD',ES='ESP',LK='LKA',SD='SDN',SR='SUR',SE='SWE',CH='CHE',SY='SYR',TW='TWN',TJ='TJK',TZ='TZA',TH='THA',TL='TLS',TG='TGO',TO='TON',TT='TTO',TN='TUN',TR='TUR',TM='TKM',TV='TUV',UG='UGA',UA='UKR',AE='ARE',GB='GBR',US='USA',UY='URY',UZ='UZB',VU='VUT',VE='VEN',VN='VNM',YE='YEM',ZM='ZMB',ZW='ZWE',XK='XKX',EU='EUU')

# ------------------------------------------------------------------ controlled vocabularies (Taxonomy sheet)
APPROACH = [
    ('comprehensive_law_in_force', 'A horizontal AI law applies in the jurisdiction, at least in part (including a supranational regime that binds directly, e.g. the EU AI Act in EU member states).'),
    ('comprehensive_law_adopted_not_yet_applicable', 'A horizontal AI law has been adopted, but none of its obligations applies yet.'),
    ('comprehensive_bill_pending', 'A horizontal AI bill is formally before the legislature or has been published by the government for adoption.'),
    ('targeted_binding_rules', 'Binding AI-specific rules exist for particular uses or technologies (e.g. generative AI, deepfakes, automated decisions in government) but there is no horizontal AI law.'),
    ('soft_law_only', 'AI-specific guidelines, frameworks or ethics principles exist; nothing AI-specific is binding.'),
    ('strategy_only', 'A national AI strategy or policy exists, but no AI-specific rules or guidance were identified.'),
    ('no_ai_specific_instrument_identified', 'No AI-specific strategy, guidance or rule was identified in the sources checked.'),
    ('unknown', 'Not researched or could not be verified for this snapshot.'),
]
YPNU = ['yes', 'partial', 'no', 'unknown']
STRATEGY = ['yes', 'in_development', 'no', 'unknown']
DPL = ['yes', 'draft', 'no', 'unknown']
CONF = ['high', 'medium', 'low']
TIER = ['A', 'B']
ITYPE = [('law', 'Primary legislation adopted by a legislature.'), ('regulation_or_decree', 'Secondary legislation, decree, administrative measure or binding rule issued by the executive or a regulator.'),
         ('bill', 'Draft legislation formally proposed but not adopted.'), ('executive_order', 'Order or directive of a head of state or government.'),
         ('strategy_or_plan', 'National strategy, policy, action plan or roadmap.'), ('guideline_or_framework', 'Non-binding guidance, ethics principles, governance framework or code of practice.'),
         ('standard', 'Technical standard (national or international).'), ('treaty', 'International agreement binding on its parties.'), ('other', 'Anything else (court decision, institutional decision…).')]
BIND = ['binding', 'non_binding']
STATUS = [('proposed', 'Formally proposed or published as a draft; not adopted.'), ('adopted', 'Adopted or signed, not yet in force.'), ('in_force', 'In force and fully applicable.'),
          ('partially_applicable', 'In force with phased application: some obligations apply, others on later dates.'), ('repealed_or_withdrawn', 'Repealed, revoked, withdrawn or vetoed.'), ('lapsed', 'Expired or died with the end of a legislative term.')]
SCOPE = [('horizontal', 'Applies across sectors and AI technologies.'), ('sectoral', 'Applies to one sector (finance, health, employment…).'), ('public_sector', 'Governs AI use by public bodies.'),
         ('genai_specific', 'Specific to generative AI or synthetic content.'), ('frontier_models', 'Specific to frontier or general-purpose models.'), ('data_or_related', 'Data protection, online safety or other adjacent law with AI-relevant provisions.')]
LEVEL = ['national', 'supranational', 'subnational']
TOPICS = [
    ('risk_management', 'Risk assessment and mitigation duties', 'EU AI Act Art. 9; NIST AI RMF (Map, Measure, Manage); ISO/IEC 23894'),
    ('transparency_disclosure', 'Informing people or regulators about AI use, capabilities and limits', 'EU AI Act Art. 13, 50; OECD Principle 1.3'),
    ('synthetic_content_labelling', 'Labelling or watermarking of AI-generated content', 'EU AI Act Art. 50; China Labelling Measures 2025'),
    ('prohibited_uses', 'AI practices banned outright', 'EU AI Act Art. 5'),
    ('high_risk_systems', 'Special duties for systems classed as high-risk or high-impact', 'EU AI Act Art. 6 and Annex III; Korea AI Basic Act'),
    ('general_purpose_frontier_models', 'Duties on developers of general-purpose or frontier models', 'EU AI Act Ch. V; California SB 53'),
    ('safety_testing_evaluation', 'Testing, evaluation, red-teaming, incident reporting', 'NIST AI RMF (Measure); International AI Safety Report'),
    ('accountability_liability', 'Who answers for harm; liability and redress', 'OECD Principle 1.5; EU Product Liability Directive 2024/2853'),
    ('human_oversight', 'Human control and review of AI decisions', 'EU AI Act Art. 14; UNESCO Recommendation'),
    ('data_governance_privacy', 'Training data, personal data, automated decision-making rights', 'GDPR Art. 22; EU AI Act Art. 10'),
    ('copyright_ip', 'Copyright and intellectual property in training and outputs', 'EU AI Act Art. 53; national copyright laws'),
    ('public_sector_use', 'Use of AI by government bodies', 'OECD Recommendation; Canada Directive on Automated Decision-Making'),
    ('procurement', 'Rules for buying AI', 'US OMB M-25-22; EU model clauses'),
    ('biometric_surveillance', 'Facial recognition and biometric identification', 'EU AI Act Art. 5(1)(h)'),
    ('employment_hr', 'AI in hiring and the workplace', 'EU AI Act Annex III(4); NYC Local Law 144'),
    ('health', 'AI in health and medical devices', 'WHO guidance on AI for health'),
    ('finance', 'AI in financial services', 'IOSCO/FSB AI reports; national supervisors'),
    ('education', 'AI in education', 'UNESCO guidance for generative AI in education'),
    ('children_online_safety', 'Protection of minors; online safety', 'UNICEF policy guidance on AI for children'),
    ('elections_deepfakes', 'Election integrity and deepfakes', 'National election and criminal laws'),
    ('national_security_defence', 'Military and security uses', 'REAIM; Political Declaration on Responsible Military Use of AI'),
    ('compute_infrastructure', 'Compute, data centres, chips', 'OECD AI compute work; national AI plans'),
    ('talent_skills', 'Skills, AI literacy, workforce', 'EU AI Act Art. 4; national strategies'),
    ('r_and_d_funding', 'Public funding for research and development', 'OECD STI policy typology'),
    ('innovation_sandboxes', 'Regulatory sandboxes and testbeds', 'EU AI Act Art. 57; OECD sandbox report'),
    ('standards_conformity', 'Standards, certification, conformity assessment', 'ISO/IEC 42001; CEN-CENELEC JTC 21'),
    ('institutional_setup', 'Creation of AI offices, councils, regulators', 'OECD.AI governance bodies typology'),
    ('international_cooperation', 'Cross-border cooperation commitments', 'OECD Principle 2.5; UN Global Digital Compact'),
    ('export_controls', 'Controls on chips, models or technology transfer', 'US EAR; national export regimes'),
    ('environment_energy', 'Energy use and environmental impact of AI', 'Paris AI Action Summit statement (2025)'),
]
TOPIC_SET = {t[0] for t in TOPICS}

# Columns of the Countries sheet that come from international.json: (column header, instrument id candidates)
INTL_COLS = [
    ('coe_ai_convention', ['coe_ai_convention']),
    ('oecd_ai_principles', ['oecd_ai_principles']),
    ('bletchley_declaration_2023', ['bletchley_declaration']),
    ('seoul_ministerial_statement_2024', ['seoul_ministerial_statement']),
    ('paris_statement_2025', ['paris_ai_action_statement']),
    ('delhi_declaration_2026', ['delhi_ai_impact_declaration']),
    ('ai_measurement_network', ['intl_network_ai_measurement']),
    ('hiroshima_friends_group', ['hiroshima_friends_group']),
]
GROUP_COLS = [('eu_member', ['eu_members']), ('oecd_member', ['oecd_members']), ('g7', ['g7_members']), ('g20', ['g20_members']), ('brics', ['brics_members']), ('asean', ['asean_members']), ('african_union', ['au_members'])]

issues = []   # (severity, sheet, key, message)
def issue(sev, sheet, key, msg): issues.append((sev, sheet, key, msg))

def load(name, default=None):
    p = os.path.join(HERE, name)
    if not os.path.exists(p):
        issue('error', 'input', name, 'file missing: this part of the research is absent from the workbook')
        return default
    try:
        return json.load(open(p, encoding='utf-8'))
    except Exception as e:
        issue('error', 'input', name, f'not valid JSON: {e}')
        return default

def norm(v, allowed, sheet, key, field, default='unknown'):
    s = str(v or '').strip().lower().replace(' ', '_').replace('-', '_')
    if s in allowed: return s
    if s in ('', 'none', 'n/a', 'na', 'null'):
        return default
    issue('warn', sheet, key, f'{field}: value "{v}" is not in the vocabulary; recorded as "{default}"')
    return default

def text(v, limit=None):
    if v is None: return ''
    if isinstance(v, (list, tuple)): v = '; '.join(str(x) for x in v if x)
    s = re.sub(r'\s+', ' ', str(v)).strip()
    if s.startswith(('=', '+', '-', '@')) and not re.match(r'^-?\d', s): s = "'" + s   # never let a text cell become a formula
    return s[:limit] if limit else s

DATE_RE = re.compile(r'^\d{4}(-\d{2}(-\d{2})?)?$')
def date(v, sheet, key, field):
    s = text(v)
    if not s: return ''
    if DATE_RE.match(s): return s
    issue('warn', sheet, key, f'{field}: "{s}" is not YYYY, YYYY-MM or YYYY-MM-DD; kept as text')
    return s

def url(v):
    s = text(v)
    return s if re.match(r'^https?://\S+$', s) else ''

# ------------------------------------------------------------------ read inputs
countries = [c for c in load('countries.json', []) if c.get('kind') in ('country', 'supranational')]
by_code = {c['code']: c for c in countries}
J, I = {}, []
for r in REGIONAL:
    d = load(f'{r}.json', {}) or {}
    for j in d.get('jurisdictions', []):
        code = text(j.get('code')).upper()
        if code not in by_code:
            issue('warn', 'Countries', code, f'{r}.json: code is not in countries.json; row skipped'); continue
        if code in J: issue('warn', 'Countries', code, f'coded by two researchers ({J[code]["_file"]} and {r}); the first is kept'); continue
        j['_file'] = r; J[code] = j
    for x in d.get('instruments', []):
        x['_file'] = r; I.append(x)
intl = load('international.json', {}) or {}
methods = load('methods_and_trackers.json', []) or []
intl_instruments = intl.get('instruments', [])
memberships = intl.get('memberships', [])
intl_ids = {x.get('id') for x in intl_instruments}
mem = {}
for m in memberships:
    code = text(m.get('code')).upper()
    if m.get('instrument_id') not in intl_ids: issue('warn', 'Intl_Memberships', f'{m.get("instrument_id")}/{code}', 'instrument id is not in the register')
    if code not in by_code: issue('warn', 'Intl_Memberships', f'{m.get("instrument_id")}/{code}', 'country code is not in countries.json'); continue
    mem.setdefault(m.get('instrument_id'), {})[code] = m
def pick(cands): return next((i for i in cands if i in mem), None)

# ------------------------------------------------------------------ styles
FONT = 'Arial'
NAVY, PAPER, RED, GRID = '161A22', 'F6F3EC', 'B23B2E', 'D9D5CB'
hfont = Font(name=FONT, bold=True, color='FFFFFF', size=10)
hfill = PatternFill('solid', fgColor=NAVY)
bfont = Font(name=FONT, size=10)
link = Font(name=FONT, size=10, color='0563C1', underline='single')
thin = Side(style='thin', color=GRID)
wrap = Alignment(wrap_text=True, vertical='top')

def sheet(wb, title, headers, rows, widths=None, freeze='A2', links=()):
    ws = wb.create_sheet(title)
    ws.append(headers)
    for c in ws[1]:
        c.font, c.fill, c.alignment = hfont, hfill, Alignment(wrap_text=True, vertical='center')
    ws.row_dimensions[1].height = 32
    for r in rows:
        ws.append(r)
    for row in ws.iter_rows(min_row=2, max_row=ws.max_row):
        for c in row:
            c.font, c.alignment = bfont, wrap
            c.border = Border(bottom=thin)
    for col in links:
        ci = headers.index(col) + 1
        for r in range(2, ws.max_row + 1):
            c = ws.cell(r, ci)
            if isinstance(c.value, str) and c.value.startswith('http'):
                c.hyperlink, c.font = c.value, link
    for i, h in enumerate(headers, 1):
        ws.column_dimensions[get_column_letter(i)].width = (widths or {}).get(h, 16)
    ws.freeze_panes = freeze
    if rows: ws.auto_filter.ref = f'A1:{get_column_letter(len(headers))}{ws.max_row}'
    ws.sheet_view.zoomScale = 90
    return ws

def dropdown(ws, headers, col, values, last):
    dv = DataValidation(type='list', formula1='"' + ','.join(values) + '"', allow_blank=True, showErrorMessage=True,
                        errorTitle='Not in the codebook', error='Choose a value from the list (see the Taxonomy sheet).')
    L = get_column_letter(headers.index(col) + 1)
    dv.add(f'{L}2:{L}{last}')
    ws.add_data_validation(dv)

wb = Workbook()
wb.remove(wb.active)

# ------------------------------------------------------------------ Countries
C_HEAD = ['code', 'iso3', 'name', 'region', 'subregion'] + [g[0] for g in GROUP_COLS] + [
    'coverage_tier', 'regulatory_approach', 'supranational_regime', 'ai_binding_law', 'ai_binding_law_name',
    'national_ai_strategy', 'strategy_title', 'strategy_year_first', 'strategy_year_latest',
    'lead_ai_body', 'ai_supervisory_authority', 'ai_safety_institute', 'data_protection_law', 'data_protection_law_name',
    'f_risk_based_tiers', 'f_prohibited_practices', 'f_genai_content_labelling', 'f_frontier_gpai_rules', 'f_public_sector_ai_rules', 'f_regulatory_sandbox', 'f_penalties',
] + [c[0] for c in INTL_COLS] + ['instruments_in_database', 'key_developments_2025_2026', 'pending', 'confidence',
    'source_1', 'source_2', 'source_3', 'source_4', 'source_titles', 'notes', 'snapshot_id', 'last_verified']
F_COLS = [h for h in C_HEAD if h.startswith('f_')]
approach_ok = {a[0] for a in APPROACH}
c_rows = []
group_ids = [(h, pick(c)) for h, c in GROUP_COLS]
intl_col_ids = [(h, pick(c)) for h, c in INTL_COLS]
for h, i in group_ids + intl_col_ids:
    if not i: issue('warn', 'Countries', h, 'no matching instrument id in international.json: column left empty')
order = sorted(countries, key=lambda c: (c['kind'] != 'supranational', c['region'], c['name']))
for c in order:
    code = c['code']; j = J.get(code)
    if not j:
        issue('error', 'Countries', code, f'{c["name"]}: no research row; coded "unknown"'); j = {}
    k = f'{code} {c["name"]}'
    src = [s for s in (j.get('sources') or []) if isinstance(s, dict) and url(s.get('url'))][:4]
    if j and not src: issue('warn', 'Countries', code, f'{c["name"]}: no source URL')
    row = [code, ISO3.get(code, ''), c['name'], c['region'], c['subregion']]
    row += [('yes' if (gid and code in mem[gid]) else ('no' if gid else '')) for _, gid in group_ids]
    row += [norm(j.get('coverage_tier'), {'a', 'b'}, 'Countries', k, 'coverage_tier', 'b').upper() if j else '',
            norm(j.get('regulatory_approach'), approach_ok, 'Countries', k, 'regulatory_approach'), text(j.get('supranational_regime')),
            norm(j.get('ai_binding_law'), set(YPNU), 'Countries', k, 'ai_binding_law'), text(j.get('ai_binding_law_name')),
            norm(j.get('national_ai_strategy'), set(STRATEGY), 'Countries', k, 'national_ai_strategy'), text(j.get('strategy_title')),
            text(j.get('strategy_year_first')), text(j.get('strategy_year_latest')),
            text(j.get('lead_ai_body')), text(j.get('ai_supervisory_authority')), text(j.get('ai_safety_institute')),
            norm(j.get('data_protection_law'), set(DPL), 'Countries', k, 'data_protection_law'), text(j.get('data_protection_law_name'))]
    row += [norm(j.get(f), set(YPNU), 'Countries', k, f) for f in F_COLS]
    for _, iid in intl_col_ids:
        m = mem.get(iid, {}).get(code) if iid else None
        row.append((text(m.get('status')) + (f' ({text(m.get("date"))})' if m.get('date') else '')) if m else ('—' if iid else ''))
    row += [None, text(j.get('key_developments_2025_2026'), 600), text(j.get('pending'), 400), norm(j.get('confidence'), set(CONF), 'Countries', k, 'confidence', 'low') if j else '']
    row += [url(s.get('url')) for s in src] + [''] * (4 - len(src))
    row += ['; '.join(f'{text(s.get("title"))} ({text(s.get("publisher"))}{", " + text(s.get("date")) if s.get("date") else ""})' for s in src), text(j.get('notes'), 800), SNAPSHOT_ID, SNAPSHOT_DATE if j else '']
    c_rows.append(row)

# ------------------------------------------------------------------ Instruments
I_HEAD = ['instrument_id', 'jurisdiction', 'jurisdiction_name', 'level', 'subnational_unit', 'title_en', 'title_original', 'instrument_type', 'bindingness', 'status', 'scope',
          'date_proposed', 'date_adopted', 'date_in_force', 'application_milestones', 'issuing_body', 'topics', 'summary', 'official_url', 'secondary_url', 'notes',
          'record_valid_from', 'record_valid_to', 'last_verified', 'record_version']
itype_ok, status_ok, scope_ok = {t[0] for t in ITYPE}, {s[0] for s in STATUS}, {s[0] for s in SCOPE}
i_rows, counters, seen = [], {}, set()
I.sort(key=lambda x: (text(x.get('jurisdiction')).upper() != 'EU', by_code.get(text(x.get('jurisdiction')).upper(), {}).get('name', 'zz'), text(x.get('level')), text(x.get('date_adopted') or x.get('date_proposed') or x.get('date_in_force') or '9999')))
for x in I:
    code = text(x.get('jurisdiction')).upper(); title = text(x.get('title_en'))
    if code not in by_code: issue('warn', 'Instruments', title[:60], f'jurisdiction "{code}" is not in countries.json; row skipped'); continue
    if not title: issue('warn', 'Instruments', code, 'instrument without a title; row skipped'); continue
    dk = (code, text(x.get('subnational_unit')).lower(), re.sub(r'[^a-z0-9]', '', title.lower())[:60])
    if dk in seen: issue('warn', 'Instruments', f'{code} {title[:60]}', 'duplicate of an earlier row; skipped'); continue
    seen.add(dk)
    counters[code] = counters.get(code, 0) + 1
    iid = f'{code}-{counters[code]:03d}'; k = f'{iid} {title[:50]}'
    topics = [t for t in (x.get('topics') or []) if t in TOPIC_SET]
    bad = [t for t in (x.get('topics') or []) if t not in TOPIC_SET]
    if bad: issue('warn', 'Instruments', k, f'topics not in the taxonomy dropped: {", ".join(map(str, bad))}')
    o, s2 = url(x.get('official_url')), url(x.get('secondary_url'))
    if not o and not s2: issue('warn', 'Instruments', k, 'no official or secondary URL')
    i_rows.append([iid, code, by_code[code]['name'], norm(x.get('level'), set(LEVEL), 'Instruments', k, 'level', 'national'), text(x.get('subnational_unit')), title, text(x.get('title_original')),
                   norm(x.get('instrument_type'), itype_ok, 'Instruments', k, 'instrument_type', 'other'), norm(x.get('bindingness'), set(BIND), 'Instruments', k, 'bindingness', 'non_binding'),
                   norm(x.get('status'), status_ok, 'Instruments', k, 'status', 'proposed'), norm(x.get('scope'), scope_ok, 'Instruments', k, 'scope', 'horizontal'),
                   date(x.get('date_proposed'), 'Instruments', k, 'date_proposed'), date(x.get('date_adopted'), 'Instruments', k, 'date_adopted'), date(x.get('date_in_force'), 'Instruments', k, 'date_in_force'),
                   text(x.get('application_milestones'), 600), text(x.get('issuing_body')), '; '.join(topics), text(x.get('summary'), 600), o, s2, text(x.get('notes'), 600),
                   SNAPSHOT_DATE, '', SNAPSHOT_DATE, 1])

# ------------------------------------------------------------------ write data sheets (README and Dashboard are created last, then moved first)
cw = {'name': 24, 'subregion': 20, 'regulatory_approach': 30, 'supranational_regime': 26, 'ai_binding_law_name': 34, 'strategy_title': 38, 'lead_ai_body': 34, 'ai_supervisory_authority': 34,
      'ai_safety_institute': 28, 'data_protection_law_name': 34, 'key_developments_2025_2026': 60, 'pending': 44, 'source_1': 34, 'source_2': 34, 'source_3': 34, 'source_4': 34, 'source_titles': 50, 'notes': 50,
      'code': 7, 'iso3': 7, 'coverage_tier': 9, 'confidence': 11}
wsC = sheet(wb, 'Countries', C_HEAD, c_rows, cw, freeze='D2', links=('source_1', 'source_2', 'source_3', 'source_4'))
lastC = len(c_rows) + 1
ci = lambda h: get_column_letter(C_HEAD.index(h) + 1)
for r in range(2, lastC + 1):   # live count of this country's instruments
    wsC[f'{ci("instruments_in_database")}{r}'] = f'=COUNTIF(Instruments!$B:$B,$A{r})'
dropdown(wsC, C_HEAD, 'regulatory_approach', [a[0] for a in APPROACH], lastC + 200)
for h in ['ai_binding_law'] + F_COLS: dropdown(wsC, C_HEAD, h, YPNU, lastC + 200)
dropdown(wsC, C_HEAD, 'national_ai_strategy', STRATEGY, lastC + 200)
dropdown(wsC, C_HEAD, 'data_protection_law', DPL, lastC + 200)
dropdown(wsC, C_HEAD, 'confidence', CONF, lastC + 200)
dropdown(wsC, C_HEAD, 'coverage_tier', TIER, lastC + 200)
A = ci('regulatory_approach')
for val, colour in [('comprehensive_law_in_force', 'C6E0B4'), ('comprehensive_law_adopted_not_yet_applicable', 'DDEBF7'), ('comprehensive_bill_pending', 'FFF2CC'), ('targeted_binding_rules', 'FCE4D6'), ('unknown', 'E7E6E6')]:
    wsC.conditional_formatting.add(f'{A}2:{A}{lastC}', CellIsRule(operator='equal', formula=[f'"{val}"'], fill=PatternFill('solid', bgColor=colour)))
for h in F_COLS + ['ai_binding_law']:
    L = ci(h); wsC.conditional_formatting.add(f'{L}2:{L}{lastC}', CellIsRule(operator='equal', formula=['"yes"'], fill=PatternFill('solid', bgColor='C6E0B4')))

iw = {'instrument_id': 12, 'jurisdiction': 7, 'jurisdiction_name': 20, 'title_en': 46, 'title_original': 34, 'instrument_type': 20, 'status': 18, 'application_milestones': 44, 'issuing_body': 28, 'topics': 40,
      'summary': 60, 'official_url': 40, 'secondary_url': 40, 'notes': 44, 'record_version': 9}
wsI = sheet(wb, 'Instruments', I_HEAD, i_rows, iw, freeze='G2', links=('official_url', 'secondary_url'))
lastI = len(i_rows) + 1
dropdown(wsI, I_HEAD, 'level', LEVEL, lastI + 500); dropdown(wsI, I_HEAD, 'instrument_type', [t[0] for t in ITYPE], lastI + 500)
dropdown(wsI, I_HEAD, 'bindingness', BIND, lastI + 500); dropdown(wsI, I_HEAD, 'status', [s[0] for s in STATUS], lastI + 500); dropdown(wsI, I_HEAD, 'scope', [s[0] for s in SCOPE], lastI + 500)

II_HEAD = ['id', 'name', 'type', 'body', 'date_adopted', 'date_in_force', 'binding', 'participants_in_database', 'summary', 'url', 'membership_source_url', 'status_note']
ii_rows = [[text(x.get('id')), text(x.get('name')), text(x.get('type')), text(x.get('body')), text(x.get('date_adopted')), text(x.get('date_in_force')), text(x.get('binding')), None,
            text(x.get('summary'), 500), url(x.get('url')), url(x.get('membership_source_url')), text(x.get('status_note'), 500)] for x in intl_instruments]
wsII = sheet(wb, 'Intl_Instruments', II_HEAD, ii_rows, {'id': 30, 'name': 50, 'type': 24, 'body': 24, 'summary': 60, 'url': 40, 'membership_source_url': 40, 'status_note': 50}, freeze='C2', links=('url', 'membership_source_url'))
for r in range(2, len(ii_rows) + 2): wsII[f'H{r}'] = f'=COUNTIF(Intl_Memberships!$A:$A,$A{r})'
IM_HEAD = ['instrument_id', 'code', 'country', 'status', 'date', 'note']
im_rows = sorted([[text(m.get('instrument_id')), text(m.get('code')).upper(), by_code[text(m.get('code')).upper()]['name'], text(m.get('status')), text(m.get('date')), text(m.get('note'), 300)]
                  for m in memberships if text(m.get('code')).upper() in by_code], key=lambda r: (r[0], r[2]))
sheet(wb, 'Intl_Memberships', IM_HEAD, im_rows, {'instrument_id': 34, 'country': 26, 'note': 60, 'code': 7})

# ------------------------------------------------------------------ Taxonomy
t_rows = [['regulatory_approach', a, d, ''] for a, d in APPROACH]
t_rows += [['instrument_type', a, d, 'OECD.AI / STIP Compass policy-instrument typology (adapted)'] for a, d in ITYPE]
t_rows += [['status', a, d, 'Legislative life-cycle; compatible with IAPP and AGORA status fields'] for a, d in STATUS]
t_rows += [['scope', a, d, ''] for a, d in SCOPE]
t_rows += [['level', a, '', ''] for a in LEVEL] + [['bindingness', 'binding', 'Creates legal obligations enforceable by a public authority or court.', ''], ['bindingness', 'non_binding', 'Guidance, strategy, principles, voluntary commitments.', '']]
t_rows += [['yes_partial_no', 'yes', 'The feature exists in binding rules that apply in the jurisdiction.', ''], ['yes_partial_no', 'partial', 'Exists for some sectors, uses or levels of government only, or adopted but not yet applicable.', ''],
           ['yes_partial_no', 'no', 'Checked and not found.', ''], ['yes_partial_no', 'unknown', 'Not verified.', '']]
t_rows += [['confidence', 'high', 'Coded from primary sources and checked.', ''], ['confidence', 'medium', 'Coded from reliable secondary sources or partly verified.', ''], ['confidence', 'low', 'Thin or dated sources; treat as provisional.', '']]
t_rows += [['coverage_tier', 'A', 'Researched in depth: instruments recorded, features coded from sources.', ''], ['coverage_tier', 'B', 'Baseline check: strategy, data protection law and any AI bill or guidance, from trackers.', '']]
t_rows += [['topic', t, d, x] for t, d, x in TOPICS]
sheet(wb, 'Taxonomy', ['vocabulary', 'value', 'definition', 'crosswalk_or_reference'], t_rows, {'vocabulary': 22, 'value': 44, 'definition': 90, 'crosswalk_or_reference': 60})

# ------------------------------------------------------------------ Codebook (variables, coding rules, reference documents for each category)
CB = json.load(open(os.path.join(HERE, 'codebook.json'), encoding='utf-8')) if os.path.exists(os.path.join(HERE, 'codebook.json')) else []
if not CB: issue('error', 'Codebook', 'codebook.json', 'codebook file missing')
sheet(wb, 'Codebook', ['sheet', 'category', 'variable', 'definition', 'values', 'coding_rule', 'why_it_is_in_the_database', 'reference_document', 'reference_url'],
      [[r.get(k, '') for k in ('sheet', 'category', 'variable', 'definition', 'values', 'coding_rule', 'why', 'reference', 'reference_url')] for r in CB],
      {'sheet': 14, 'category': 24, 'variable': 28, 'definition': 60, 'values': 34, 'coding_rule': 60, 'why_it_is_in_the_database': 50, 'reference_document': 50, 'reference_url': 46}, freeze='D2', links=('reference_url',))

# ------------------------------------------------------------------ Reference library
R_HEAD = ['category', 'name', 'publisher', 'url', 'covers', 'coverage', 'unit_of_analysis', 'variables', 'latest_edition', 'update_frequency', 'access_and_licence', 'use_in_database', 'limitations']
r_rows = sorted([[text(m.get(h), 700) if h != 'url' else url(m.get('url')) for h in R_HEAD] for m in methods if isinstance(m, dict)], key=lambda r: (r[0], r[1]))
sheet(wb, 'Reference_Library', R_HEAD, r_rows, {'category': 26, 'name': 40, 'publisher': 26, 'url': 40, 'covers': 50, 'coverage': 22, 'unit_of_analysis': 22, 'variables': 50, 'latest_edition': 24, 'update_frequency': 18,
                                                   'access_and_licence': 30, 'use_in_database': 44, 'limitations': 44}, freeze='C2', links=('url',))

# ------------------------------------------------------------------ Update protocol and changelog
UP = [
    ('1. What a snapshot is', 'The Countries sheet is a dated cross-section: one row per jurisdiction, valid on the snapshot date (snapshot_id, e.g. 2026-11). It is never edited after release, except to correct errors (recorded in the Changelog).'),
    ('2. How time is kept', 'Instruments carry their own history: status and dates per instrument, plus record_valid_from / record_valid_to and record_version. When an instrument changes (adopted, delayed, amended, repealed), close the old row (fill record_valid_to) and add a new row with the same instrument_id and record_version + 1. The current state is always the rows with an empty record_valid_to.'),
    ('3. Making the next snapshot', 'Copy the Countries sheet to Countries_<snapshot_id> (archive), then update the live Countries sheet: new snapshot_id, re-verified values, last_verified dates. Country time series come from stacking the archived sheets (long format: code, snapshot_id, variable, value).'),
    ('4. Cadence', 'Instruments and memberships: continuous (as events happen) with a monthly sweep. Countries snapshot: twice a year (May and November) or after a major event (e.g. a new comprehensive law). Reference_Library: once a year.'),
    ('5. Monitoring sources', 'For each sweep check: OECD.AI Policy Navigator; IAPP Global AI Law and Policy Tracker; the Council of Europe Treaty Office chart for CETS 225; official gazettes of Tier A jurisdictions; the trackers listed in Reference_Library; the aipolicy Intelligence Hub review queue.'),
    ('6. Evidence rule', 'No value without a source. Every changed cell needs a source URL (primary where one exists) and a last_verified date. If a value cannot be verified, code it "unknown": do not carry an old value forward silently.'),
    ('7. Coding rules', 'Code what binds on the snapshot date, not what is announced. A bill is "proposed" until adopted; an adopted law not yet applicable is "adopted"; phased laws are "partially_applicable" with the dates in application_milestones. Supranational law that binds directly (EU AI Act) is coded for each member state.'),
    ('8. Two-person check', 'One person codes, a second verifies against the source before release (four-eyes). Disagreements are recorded in notes. For research use, double-code a 10% random sample at each snapshot and report agreement (Cohen\'s kappa) per variable in the QA_Report.'),
    ('9. Changelog', 'Every release gets a version: MAJOR.MINOR.PATCH (MAJOR: codebook change that breaks comparability; MINOR: new snapshot or new variables; PATCH: corrections). Each change: date, sheet, key, field, old value, new value, reason, source, editor.'),
    ('10. Extending the database', 'New variables go in the Codebook first (definition, values, coding rule, reference), then as new columns. New topics go in the Taxonomy. Never reuse a retired code; mark it deprecated.'),
    ('11. Citation', f'Suggested citation: aipolicy (2026). Global AI Policy Country Database, snapshot {SNAPSHOT_ID}, version {VERSION}. Cite the snapshot and version you used.'),
    ('12. First verification pass (before any publication)', 'Open the primary text behind every Tier A row and every instrument; confirm status and dates; replace secondary links with official ones; raise confidence only after that. Start with the rows the researchers flagged in notes (conflicting sources, single-source claims, values from background knowledge) and with all rows of low confidence.'),
    ('13. Planned extensions (version 1.1)', 'From the review of existing trackers: (a) an Events sheet (one row per legal event: proposed, adopted, in force, amended, delayed, repealed) so that status is derived from dated events; (b) an Authorities sheet (one row per AI body); (c) an ai_specificity field (AI-specific / AI provisions in a wider law / AI-relevant) because scope differences explain most disagreements between published counts; (d) a third bindingness value, binding_on_government_only, for executive orders and procurement rules; (e) strategy-quality flags (funded, implementing body, monitoring); (f) a search_effort field per jurisdiction to make coverage bias measurable; (g) each release archived with a DOI.'),
    ('14. Known limits of this release', 'Tier B countries were checked against trackers only. Feature flags (f_*) summarise complex laws in one word and should be read with the instrument rows. Sources in languages other than English were read in translation in some cases. See QA_Report for unknown shares and open issues.'),
]
sheet(wb, 'Update_Protocol', ['step', 'rule'], [list(x) for x in UP], {'step': 30, 'rule': 140})
sheet(wb, 'Changelog', ['version', 'date', 'sheet', 'key', 'field', 'old_value', 'new_value', 'reason', 'source_url', 'editor'],
      [[VERSION, SNAPSHOT_DATE, 'all', '', '', '', '', f'First release: snapshot {SNAPSHOT_ID}.', '', 'aipolicy research'],
       ['(example) 1.0.1', '2027-01-15', 'Instruments', 'XX-001', 'status', 'proposed', 'adopted', 'Example row showing the format: bill adopted by parliament on 2027-01-10.', 'https://example.org/official-gazette', 'initials']],
      {'reason': 70, 'source_url': 40, 'old_value': 22, 'new_value': 22, 'key': 14})

# ------------------------------------------------------------------ QA report
coded = [r for r in c_rows if r[C_HEAD.index('last_verified')]]
def share_unknown(h):
    i = C_HEAD.index(h); n = len(coded) or 1
    return sum(1 for r in coded if r[i] == 'unknown') / n
qa = [['summary', 'jurisdictions in the database', len(c_rows), ''], ['summary', 'jurisdictions with a research row', len(coded), ''],
      ['summary', 'Tier A (in depth)', sum(1 for r in coded if r[C_HEAD.index('coverage_tier')] == 'A'), ''], ['summary', 'Tier B (baseline)', sum(1 for r in coded if r[C_HEAD.index('coverage_tier')] == 'B'), ''],
      ['summary', 'policy instruments', len(i_rows), ''], ['summary', 'international instruments and groups', len(ii_rows), ''], ['summary', 'membership records', len(im_rows), ''], ['summary', 'reference sources', len(r_rows), ''],
      ['summary', 'confidence high / medium / low', ' / '.join(str(sum(1 for r in coded if r[C_HEAD.index('confidence')] == c)) for c in CONF), '']]
for h in ['regulatory_approach', 'ai_binding_law', 'national_ai_strategy', 'data_protection_law'] + F_COLS:
    qa.append(['share coded "unknown"', h, round(share_unknown(h), 3), 'share of researched jurisdictions'])
qa += [[sev, f'{sh}: {key}', msg, ''] for sev, sh, key, msg in sorted(issues, key=lambda x: (x[0] != 'error', x[1], x[2]))]
wsQ = sheet(wb, 'QA_Report', ['type', 'item', 'value_or_message', 'note'], qa, {'type': 24, 'item': 50, 'value_or_message': 100, 'note': 34})
for r in range(2, wsQ.max_row + 1):
    if wsQ.cell(r, 1).value == 'share coded "unknown"': wsQ.cell(r, 3).number_format = '0.0%'

# ------------------------------------------------------------------ Dashboard (formulas over the Countries and Instruments sheets)
wsD = wb.create_sheet('Dashboard')
def put(cell, v, bold=False, size=10, colour=None, fmt=None, fill=None):
    c = wsD[cell]; c.value = v; c.font = Font(name=FONT, bold=bold, size=size, color=colour or '000000'); c.alignment = Alignment(vertical='center', wrap_text=False)
    if fmt: c.number_format = fmt
    if fill: c.fill = PatternFill('solid', fgColor=fill)
put('A1', 'Global AI Policy Country Database: dashboard', True, 16)
put('A2', f'Snapshot {SNAPSHOT_ID} (reference date {SNAPSHOT_DATE}). Every figure below is a live formula over the Countries and Instruments sheets.', size=10, colour='555555')
rngC = lambda h: f'Countries!${ci(h)}$2:${ci(h)}${lastC}'
row = 4
def block(title, col_label, items, rng, total=True):
    global row
    put(f'A{row}', title, True, 11, 'FFFFFF', fill=NAVY); put(f'B{row}', col_label, True, 10, 'FFFFFF', fill=NAVY); put(f'C{row}', 'Share', True, 10, 'FFFFFF', fill=NAVY)
    first = row + 1
    for label, crit in items:
        row += 1
        put(f'A{row}', label); wsD[f'B{row}'] = f'=COUNTIF({rng},"{crit}")'; wsD[f'B{row}'].font = bfont
    lastr = row
    for r in range(first, lastr + 1):
        wsD[f'C{r}'] = f'=IF(SUM($B${first}:$B${lastr})=0,0,B{r}/SUM($B${first}:$B${lastr}))'; wsD[f'C{r}'].number_format = '0.0%'; wsD[f'C{r}'].font = bfont
    if total:
        row += 1; put(f'A{row}', 'Total', True); wsD[f'B{row}'] = f'=SUM(B{first}:B{lastr})'; wsD[f'B{row}'].font = Font(name=FONT, bold=True, size=10)
    row += 2
block('Regulatory approach', 'Jurisdictions', [(a[0], a[0]) for a in APPROACH], rngC('regulatory_approach'))
block('National AI strategy', 'Jurisdictions', [(s, s) for s in STRATEGY], rngC('national_ai_strategy'))
block('National AI-specific binding law', 'Jurisdictions', [(s, s) for s in YPNU], rngC('ai_binding_law'))
block('Data protection law', 'Jurisdictions', [(s, s) for s in DPL], rngC('data_protection_law'))
put(f'A{row}', 'Binding features ("yes" or "partial")', True, 11, 'FFFFFF', fill=NAVY); put(f'B{row}', 'Yes', True, 10, 'FFFFFF', fill=NAVY); put(f'C{row}', 'Partial', True, 10, 'FFFFFF', fill=NAVY)
for h in F_COLS:
    row += 1; put(f'A{row}', h); wsD[f'B{row}'] = f'=COUNTIF({rngC(h)},"yes")'; wsD[f'C{row}'] = f'=COUNTIF({rngC(h)},"partial")'; wsD[f'B{row}'].font = wsD[f'C{row}'].font = bfont
row += 2
put(f'A{row}', 'Comprehensive AI law in force, by region', True, 11, 'FFFFFF', fill=NAVY); put(f'B{row}', 'In force', True, 10, 'FFFFFF', fill=NAVY); put(f'C{row}', 'All jurisdictions', True, 10, 'FFFFFF', fill=NAVY)
for reg in ['Africa', 'Americas', 'Asia', 'Europe', 'Oceania']:
    row += 1; put(f'A{row}', reg)
    wsD[f'B{row}'] = f'=COUNTIFS({rngC("region")},"{reg}",{rngC("regulatory_approach")},"comprehensive_law_in_force")'; wsD[f'C{row}'] = f'=COUNTIF({rngC("region")},"{reg}")'; wsD[f'B{row}'].font = wsD[f'C{row}'].font = bfont
row += 2
rngI = lambda h: f'Instruments!${get_column_letter(I_HEAD.index(h) + 1)}$2:${get_column_letter(I_HEAD.index(h) + 1)}${max(lastI, 2)}'
block('Policy instruments by type', 'Instruments', [(t[0], t[0]) for t in ITYPE], rngI('instrument_type'))
block('Policy instruments by status', 'Instruments', [(s[0], s[0]) for s in STATUS], rngI('status'))
block('Policy instruments by bindingness', 'Instruments', [(b, b) for b in BIND], rngI('bindingness'))
wsD.column_dimensions['A'].width = 52; wsD.column_dimensions['B'].width = 16; wsD.column_dimensions['C'].width = 16
wsD.sheet_view.showGridLines = False

# ------------------------------------------------------------------ README
wsR = wb.create_sheet('README')
lines = [
    ('Global AI Policy Country Database', 'title'),
    (f'Snapshot {SNAPSHOT_ID} · reference date {SNAPSHOT_DATE} · version {VERSION}', 'sub'),
    ('', ''),
    ('What this is', 'h'),
    ('A research database of the state of AI policy and regulation in every country: what each government has adopted, what binds, what is pending, who is in charge, and which international commitments each country has made. It is a dated snapshot designed to be updated: instruments carry their own history, and each new snapshot is archived, so the data can become a time series.', 'p'),
    ('How it is organised', 'h'),
    ('Dashboard: live counts computed from the data sheets (regulatory approach, strategies, features, instruments).', 'p'),
    ('Countries: one row per jurisdiction (all UN member states, the EU and selected other jurisdictions): regulatory approach, national law, strategy, institutions, seven binding features, international commitments, key developments, sources and confidence.', 'p'),
    ('Instruments: one row per policy instrument (law, bill, decree, strategy, guideline…) with type, bindingness, status, dates, topics, summary and links. National, supranational (EU) and selected subnational instruments (e.g. US states).', 'p'),
    ('Intl_Instruments and Intl_Memberships: treaties, principles, declarations and networks, and exactly which countries joined each.', 'p'),
    ('Codebook: every variable, its definition, allowed values, coding rule, why it is included and the reference document behind it.', 'p'),
    ('Taxonomy: the controlled vocabularies (approach, instrument types, statuses, 30 policy topics) with crosswalks to the EU AI Act, OECD and NIST.', 'p'),
    ('Reference_Library: the trackers, indices and datasets this design builds on, with coverage, method and limits of each.', 'p'),
    ('Update_Protocol and Changelog: how to keep the database current and how every change is recorded.', 'p'),
    ('QA_Report: what was checked automatically, shares of "unknown", and every open issue.', 'p'),
    ('How to read it', 'h'),
    ('Coverage tiers: A = researched in depth; B = baseline check against trackers. Confidence: high / medium / low per jurisdiction. "unknown" means not verified, never "no".', 'p'),
    ('The seven features (f_ columns) say whether binding rules that apply in the jurisdiction include: risk tiers, prohibited practices, labelling of AI-generated content, duties on general-purpose or frontier models, rules for government use, a regulatory sandbox, and AI-specific penalties. They include supranational law (the EU AI Act for EU members).', 'p'),
    ('Cells with dropdowns accept only codebook values. Blue underlined cells are links to sources.', 'p'),
    ('Method in brief', 'h'),
    ('Research was carried out on 16 November 2026, region by region, with live web searches to establish the current status and dates of each law, bill and strategy, and the sources are cited in each row. Coded values were validated against the controlled vocabularies; anything outside them was set to "unknown" and reported in QA_Report. International membership lists were copied from the official list of each instrument where it could be retrieved; lists that could not be retrieved were left uncoded, never reconstructed.', 'p'),
    ('Important: in this first release most values were coded from search-result summaries of the cited sources, because the source pages themselves could not be opened from the research environment. Facts that come from background knowledge and were not re-verified are marked in the notes column. This is why most rows carry medium or low confidence. Treat the snapshot as a well-sourced first coding that still needs a verification pass against the primary texts.', 'p'),
    ('Limits', 'h'),
    ('This is a first release. It has not been externally peer-reviewed or double-coded. Tier B rows rely on secondary trackers. Links were not machine-checked (except the Codebook references). Hong Kong and Macao are recorded under China (subnational rows). Laws are summarised, not reproduced: consult the linked official text before relying on any entry. Corrections are welcome and are recorded in the Changelog.', 'p'),
]
r = 1
for t, kind in lines:
    c = wsR.cell(r, 1, t)
    c.alignment = Alignment(wrap_text=True, vertical='top')
    c.font = {'title': Font(name=FONT, bold=True, size=20), 'sub': Font(name=FONT, size=11, color='555555'), 'h': Font(name=FONT, bold=True, size=12, color=RED), 'p': Font(name=FONT, size=10.5)}.get(kind, bfont)
    if kind == 'p': wsR.row_dimensions[r].height = max(18, 15 * (len(t) // 135 + 1))
    r += 1
wsR.column_dimensions['A'].width = 150
wsR.sheet_view.showGridLines = False

order_names = ['README', 'Dashboard', 'Countries', 'Instruments', 'Intl_Instruments', 'Intl_Memberships', 'Codebook', 'Taxonomy', 'Reference_Library', 'Update_Protocol', 'Changelog', 'QA_Report']
wb._sheets = [wb[n] for n in order_names]
wb.active = 0
wb.properties.title = 'Global AI Policy Country Database'
wb.properties.creator = 'aipolicy research'
wb.save(OUT)
print(json.dumps({'out': OUT, 'countries': len(c_rows), 'researched': len(coded), 'instruments': len(i_rows), 'intl_instruments': len(ii_rows), 'memberships': len(im_rows), 'references': len(r_rows),
                  'errors': sum(1 for i in issues if i[0] == 'error'), 'warnings': sum(1 for i in issues if i[0] == 'warn')}, indent=1))
