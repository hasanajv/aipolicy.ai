const fs=require('fs'),p=require('path'),S=p.join(__dirname,'src');const r=f=>fs.readFileSync(p.join(S,f),'utf8');
const C={a:['A','The Assay','Public documents fall through four layers: checked against their source, approved by a person, stored once, then used by four arms. Advisory stands apart, behind a firewall.'],
b:['B','The Constellation','Every checked record becomes a point in one shared sky, linked from law to authority to enforcement to incident to remedy. Four arms are four ways of looking at it.'],
c:['C','The Blueprint','A section through the building: public sources as foundations, a checking hall with a person at the gate, one archive, four rooms, and a terrace open to everyone.']};
for(const k of (process.argv[2]||'abc')){if(!fs.existsSync(p.join(S,k+'.js')))continue;const [L,N,LE]=C[k];
let h=r('page.html').replace(/%%L%%/g,L).replace(/%%NAME%%/g,N).replace('%%LEDE%%',LE).replace('%%BASECSS%%',()=>r('base.css')).replace('%%CSS%%',()=>r(k+'.css')).replace('%%BODY%%',()=>r(k+'.html')).replace('%%BASEJS%%',()=>r('base.js')).replace('%%JS%%',()=>r(k+'.js'));
fs.writeFileSync(p.join(__dirname,'concept-'+k+'.html'),h);console.log('concept-'+k+'.html',(h.length/1024).toFixed(1)+' KB')}
