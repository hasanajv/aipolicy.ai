// Blueprint (concept C) on the home page: compact in the hero, expanded with "peel a layer" and A's "follow one record" stepper.
const CSTEPS=[[.12,'Collected','Once a month, every listed public source is read. A new document is picked up from the foundations.'],
[.31,'Quote matched','At the checking desk, the words in the record are found in the source itself.'],
[.345,'Date checked','The date in the record is checked against the source.'],
[.45,'Evidence class','The record says what kind of evidence stands behind it.'],
[.585,'A person approves','Changes are approved by a person before they are published. What fails stays in review.'],
[.77,'One record','Stored once in the archive, the Knowledge Engine. Every change is kept and dated.'],
[.90,'Four arms','The same record serves Databases, Observatories, Research & Analysis and News & Publications.'],
[.975,'Yours to use','Search it, download it, cite it. Found an error? It goes back to the checking hall.']];
const CSB=[0,.21,.335,.39,.47,.62,.80,.935,1.01];
let curL=null;
boot(phone=>{
 const c=drawC($('#compact'),layoutC(phone?'phone':'small','c'));c.setP(1);
 const L=layoutC(phone?'phone':'big','e');curL=L;
 const fn=$('#fn'),ft=$('#ft'),fx=$('#fx'),fr=$('#fr');let cs=-1;
 L.onT=f=>{let i=0;while(f>=CSB[i+1])i++;if(i!=cs){cs=i;fn.textContent=String(i+1).padStart(2,'0')+' / 08';ft.textContent=CSTEPS[i][1];fx.textContent=CSTEPS[i][2];if(document.activeElement!=fr)fr.value=i+1}};
 const e=drawC($('#expanded'),L);
 const fig=$('#expanded');let forced=null;
 const onS=()=>{if(forced!=null)return;const r=fig.getBoundingClientRect(),vh=innerHeight;e.setP(clamp((vh-r.top-vh*.12)/(Math.min(r.height,vh)*.55),0,1))};
 addEventListener('scroll',onS,{passive:true});addEventListener('resize',onS);onS();
 window.__setP=p=>{forced=p;e.setP(p)};
 const set=k=>{e.sel(k);$$('[data-lv]').forEach(b=>b.tagName=='BUTTON'&&b.setAttribute('aria-pressed',String(+b.dataset.lv==k&&k>0)));
  if(k){const v=LV[k];$('#ck').textContent='Level 0'+k+' · '+v[0];$('#ch').textContent=v[1];$('#cp').textContent=v[2];$('#cu').innerHTML=v[3].map(q=>`<li>${q[1]?`<span class="pill ${q[1]}">${q[1]=='off'?'AI OFF':'LIVE'}</span>`:''}${q[0]}</li>`).join('')}
  else{$('#ck').textContent='Section A–A';$('#ch').textContent='The whole building';$('#cp').textContent='Read it from the ground up: public sources, a checking hall with a person at the gate, one archive, four arms, and a terrace open to everyone. Peel a layer to see what is in it.';$('#cu').innerHTML=''}};
 let cur=0;$$('[data-lv]').forEach(b=>b.onclick=()=>{const k=+b.dataset.lv;cur=cur==k?0:k;set(cur)});set(0);
 document.onkeydown=ev=>{if(ev.key=='Escape'){cur=0;set(0)}};
 const go=i=>{i=clamp(i,1,8);L.follow=1;CLK.pause();fx.setAttribute('aria-live','polite');fr.value=i;if(cur){cur=0;set(0)}forced=1;e.setP(1);CLK.seek(CSTEPS[i-1][0])};
 fr.oninput=()=>go(+fr.value);$('#fprev').onclick=()=>go(cs);$('#fnext').onclick=()=>go(cs+2);
 window.__go=go;
});
// Play resumes the general animation: leave "follow" mode
$$('[data-play]').forEach(b=>b.addEventListener('click',()=>{if(curL)curL.follow=0},true));
