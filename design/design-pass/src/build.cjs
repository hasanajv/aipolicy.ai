// Assembles the standalone prototypes. Usage: node src/build.cjs   (from design-pass/)
const fs=require('fs'),path=require('path');
const here=__dirname,out=path.join(here,'..'),R='/home/user/aipolicy.ai/design_handoff_aipolicy_site/design/arch-concepts/src/';
const rd=f=>fs.readFileSync(f,'utf8');
const rep=(s,a,b,all)=>{if(!s.includes(a))throw new Error('patch target missing: '+a.slice(0,60));return all?s.split(a).join(b):s.replace(a,()=>b)};
// ---- the approved concepts, patched to the "everything visible is Live" rule (DECISIONS.md, 1 Dec 2026)
let base=rd(R+'base.js');
base=rep(base,"st:'build'","st:'live'",1);
base=rep(base,"uses:[['search','Search','live'],['download','Data & API','live'],['quote','Citations','live'],['bell','Alerts','build'],['chat','Ask aipolicy','build']]","uses:[['search','Search','live'],['download','Data & API','live'],['quote','Citations','live'],['compare','Compare laws','live'],['globe','Country pages','live']]");
base=rep(base,"const ST=","IC.compare='M4 6h6v12H4z M14 6h6v12h-6z M10 10h4 M10 14h4';IC.globe='M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z M3 12h18 M12 3c3 3 3 15 0 18 M12 3c-3 3-3 15 0 18';const ST=");
base=rep(base,"<li>Records ${s('build')}</li><li>Links between laws, authorities, enforcement, incidents and remedies ${s('build')}</li>","<li>Records ${s('live')}</li><li>Versions: every change to a record is kept and dated ${s('live')}</li>");
base=rep(base,"<li>AI: off today</li>","<li>AI: off</li>");
let c=rd(R+'c.js');c=c.slice(0,c.lastIndexOf('boot(phone=>{'));
c=rep(c,"[['Search index','live'],['Records','build'],['Links: law, authority, enforcement, incident, remedy','build']]","[['Search index','live'],['Records','live'],['Versions: every change kept and dated','live']]");
c=rep(c,"['AI: off today','off']","['AI: off','off']");
c=rep(c,"cab(.035,.33,'RECORDS','build','rec')+cab(.37,.69,big?'LINKS · LAW → REMEDY':'LINKS','build','lnk')","cab(.035,.33,'RECORDS','live','rec')+cab(.37,.69,big?'VERSIONS · DATED':'VERSIONS','live','ver')");
c=rep(c,"kind=='idx'?1:0;","kind=='idx'?1:kind=='ver'?(i+r*2)%4!=3:0;");
c=rep(c,"(kind=='idx'?'#8FC7CC':'#E8785A')","(kind=='idx'?'#8FC7CC':kind=='ver'?'#D9C7A3':'#E8785A')");
c=rep(c,"m=big?9.5:ph?8:8.5","m=big?9.5:9");
c=rep(c,"D.arms.forEach(a=>s+=`<circle class=\"ad\"","s+=`<circle class=\"fol\" r=\"${big?15:12}\" fill=\"none\" stroke=\"${RED}\" stroke-width=\"2\" style=\"opacity:0\"/>`;D.arms.forEach(a=>s+=`<circle class=\"ad\"");
c=rep(c,"const tk=$$('.tk',el),","const fol=$('.fol',el),tk=$$('.tk',el),");
c=rep(c,"const q=n=>$(n,g);","if(L.follow){if(i==0){fol.style.transform=g.style.transform;o(fol,Math.min(seg(f,0,.03),1-seg(f,.74,.78)))}else g.style.opacity=(+g.style.opacity*.18).toFixed(3)}else if(i==0)o(fol,0);const q=n=>$(n,g);");
c=rep(c,"const draw=T=>{let ok=0,no=0;","const draw=T=>{let ok=0,no=0;if(L.onT)L.onT(T%1);");
c=rep(c,"'SAMPLE FIGURES'","'COUNTS: SAMPLE'");
c=rep(c,"'a person approves each record'","'checked, then approved'");
c=rep(c,"big?u[1]:u[1].replace(' aipolicy','')","big?u[1]:u[1].replace(' laws','').replace('Country pages','Countries')");
let a=rd(R+'a.js');
a=rep(a,"[['Search index','live'],['Records','build'],['Links','build']]","[['Search index','live'],['Records','live'],['Versions','live']]");
a=rep(a,"Nothing is published until a reviewer signs it off. What fails stays in review.","Changes are approved by a person before they are published. What fails stays in review.");
a=rep(a,"u[1].replace(' aipolicy','')","({'Compare laws':'Compare','Country pages':'Countries'}[u[1]]||u[1])",1);
const JS={none:'',blueprint:base+'\n'+c+'\n'+rd(here+'/blueprint-boot.js'),assay:base+'\n'+a};
const css=rd(here+'/ds.css'),ds=rd(here+'/ds.js'),matrix=rd(here+'/matrix.json');
const PAGES=[['home','Home'],['record','Record page'],['observatory','Observatory'],['matrix','Provision Matrix'],['method','How we verify'],['design-system','Design system']];
const nav=cur=>`<header class="site"><div class="site__bar"><a class="logo" href="home.html" aria-label="aipolicy, home"><span class="ai">ai</span>policy</a>
<nav aria-label="Main"><a href="record.html"${cur=='db'?' aria-current="page"':''}>Databases</a><a href="observatory.html"${cur=='obs'?' aria-current="page"':''}>Observatories</a><a href="matrix.html"${cur=='res'?' aria-current="page"':''}>Research &amp; Analysis</a><a href="home.html#today">News &amp; Publications</a><a href="method.html"${cur=='about'?' aria-current="page"':''}><span class="ai">ai</span>policy ▾</a></nav>
<div class="site__act"><button class="icon-btn" type="button" aria-label="Search"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14z M16 16l4.5 4.5"/></svg></button><a class="btn s" href="home.html#start">Start here</a><button class="icon-btn menu-btn" type="button" aria-label="Menu"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button></div></div></header>`;
const footer=`<footer class="footer"><div class="wrap r"><div class="footer__g"><div><a class="logo" href="home.html" aria-label="aipolicy, home"><span class="ai">ai</span>policy</a><p style="margin-top:12px;max-width:320px">Every record is checked against its source before publication. Bern, Switzerland.</p></div>
<div><h3>The platform</h3><ul><li><a href="record.html">Databases</a></li><li><a href="observatory.html">Observatories</a></li><li><a href="matrix.html">Research &amp; Analysis</a></li><li><a href="home.html#today">News &amp; Publications</a></li></ul></div>
<div><h3>Trust</h3><ul><li><a href="method.html">How we verify</a></li><li><a href="home.html#built">How aipolicy is built</a></li><li><a href="#">Standards &amp; independence</a></li><li><a href="#">Corrections</a></li></ul></div>
<div><h3>Use it</h3><ul><li><a href="#">Data &amp; API</a></li><li><a href="#">Cite aipolicy</a></li><li><a href="#">Press kit</a></li><li><a href="design-system.html">Design system (prototype)</a></li></ul></div></div>
<div class="footer__base"><span>© 2026 <span class="ai">ai</span>policy · Prototype footer: links shortened</span><span>Privacy · Imprint · Changelog</span></div></div></footer>`;
for(const [k,name] of PAGES){ if(!fs.existsSync(here+'/pages/'+k+'.html')){console.log('skip',k);continue}
 let body=rd(here+'/pages/'+k+'.html');const meta=Object.fromEntries((body.match(/^<!--(.*?)-->/)||['',''])[1].split(';').filter(Boolean).map(x=>x.split(':').map(y=>y.trim())));
 body=body.replace(/^<!--.*?-->\n?/,'').replace('%%MATRIX%%',()=>matrix);
 const pageCss=fs.existsSync(here+'/pages/'+k+'.css')?rd(here+'/pages/'+k+'.css'):'',pageJs=fs.existsSync(here+'/pages/'+k+'.js')?rd(here+'/pages/'+k+'.js').replace('%%MATRIX%%',()=>matrix):'';
 const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>aipolicy design pass: ${meta.title||name}</title>
<style>${css}\n${pageCss}</style></head><body>
<a class="skip" href="#main">Skip to content</a>
<div class="ribbon">Design pass prototype · <b>${name}</b> · wording DRAFT · ${PAGES.map(p=>p[0]==k?'':`<a href="${p[0]}.html">${p[1]}</a>`).join('')}</div>
${nav(meta.nav||'')}
<main id="main">${body}</main>
${footer}
<script>${ds}</script>
<script>${JS[meta.js||'none']}</script>
<script>${pageJs}</script>
</body></html>`;
 fs.writeFileSync(path.join(out,k+'.html'),html);console.log(k+'.html',(html.length/1024).toFixed(0)+' KB')}
