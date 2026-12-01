import { writeFileSync, readdirSync } from 'node:fs';
const D='/home/user/aipolicy.ai/design_handoff_aipolicy_site/api/src/modules/datasets/';
const out:any = {};
const isVocab = (v:any) => v && typeof v==='object' && !Array.isArray(v) && Object.keys(v).length>0 && Object.values(v).every((x:any)=> (x && typeof x==='object' && typeof x.label==='string') || typeof x==='string');
const mods = ['accountability/definition','ai-models/definition','ai-models/disclosure','ai-risk/definition','enforcement/definition','evaluations/definition','impact-assessments/definition','observatory-developments/definition','research-publications/definition','research-publications/relevance','safety-commitments/definition','safety-frameworks/definition','socioeconomic/definition','socioeconomic/rules','standards-implementation/definition','strategic-measures/definition','../observatories/taxonomy'];
for (const m of mods) { const x = await import(D+m+'.ts'); out[m] = {}; for (const [k,v] of Object.entries(x)) { if (isVocab(v) || (Array.isArray(v) && v.every((y)=>typeof y==='string'))) out[m][k]=v; } }
writeFileSync(process.argv[2]+'/vocabs.json', JSON.stringify(out,null,1));
console.log(Object.entries(out).map(([k,v]:any)=>k+': '+Object.keys(v).join(',')).join('\n'));
process.exit(0);
