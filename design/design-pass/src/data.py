import json,re,sys
R='/home/user/aipolicy.ai/design_handoff_aipolicy_site/'
laws={}
for f in ['release-1.json','release-2.json']:
    d=json.load(open(R+'api/data/law-provisions/'+f))
    for L in d['laws']: laws[L['law']['key']]=L
cb=open(R+'api/src/modules/datasets/law-provisions/codebook.ts').read()
provs=[{'key':m[0],'theme':m[1],'label':m[2],'q':m[3]} for m in re.findall(r"P\('(\w+)', '(\w+)', '((?:[^'\\]|\\.)*)', '((?:[^'\\]|\\.)*)'",cb)]
assert len(provs)==31,len(provs)
order=[('eu-ai-act','EU AI Act','EU'),('coe-ai-convention','CoE AI Convention','CoE'),('it-l132-2025','Italy Law 132/2025','IT'),('kr-ai-basic-act','Korea AI Basic Act','KR'),('kr-ai-basic-act-decree','Korea Enforcement Decree','KR'),('jp-ai-promotion','Japan AI Promotion Act','JP'),('tw-ai-basic-act','Taiwan AI Basic Act','TW'),('cn-algorithm-recommendation','China Algorithm Provisions','CN'),('cn-deep-synthesis','China Deep Synthesis','CN'),('cn-genai-measures','China GenAI Measures','CN'),('cn-ai-labelling-measures','China Labelling Measures','CN'),('cn-anthropomorphic-ai','China Anthropomorphic AI','CN'),('us-ca-sb53','California SB 53','US-CA'),('us-ca-sb243','California SB 243','US-CA'),('us-ca-sb942','California SB 942','US-CA'),('us-ca-ccpa-admt','California CCPA ADMT rules','US-CA'),('us-co-sb26-189','Colorado SB 26-189','US-CO'),('us-ny-raise','New York RAISE Act','US-NY'),('us-tx-hb149','Texas TRAIGA','US-TX'),('us-ut-aipa','Utah AI Policy Act','US-UT')]
out={'provs':provs,'themes':[['scope','Scope and definitions'],['risk','Risk approach'],['obligations','Obligations'],['gpai','General-purpose and frontier models'],['rights','Rights and remedies'],['governance','Governance and enforcement']],'laws':[],'cells':{}}
for k,ab,j in order:
    L=laws[k]; out['laws'].append({'key':k,'ab':ab,'j':j,'short':L['law']['short'],'jur':L['law']['jurisdiction'],'url':L['law']['source_url'],'ver':L['law']['text_version'][:160]})
    out['cells'][k]={c['provision']:{'v':c['value'],'a':c.get('articles') or '','q':(c.get('quote') or '')[:520],'n':(c.get('note') or '')[:300],'s':c.get('second_pass') or ''} for c in L['cells']}
json.dump(out,open('src/matrix.json','w'),ensure_ascii=False)
print(len(json.dumps(out)))
