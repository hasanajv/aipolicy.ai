// ---------- Concept C: The Blueprint ----------
const INK='#161A22',RED='#B23B2E';
const LV=[null,
 ['Foundations','Public sources','Public and free sources only. Nothing private, nothing paid for.',D.sources.map(s=>[s[1]])],
 ['Ground floor','The checking hall','Every record is checked against its source before publication. One run each month.',[['Collect, monthly','live'],['Check against the source','live'],['An evidence class on every record','live'],['Review gate: a person approves','live'],['AI: off today','off']]],
 ['First floor','The archive','The Knowledge Engine. One record, kept in one place; every other part links to it.',[['Search index','live'],['Records','build'],['Links: law, authority, enforcement, incident, remedy','build']]],
 ['Second floor','Four arms','Four rooms on the same floor, each built on the same records.',D.arms.map(a=>[a.name+' · '+a.n+' '+a.u,a.st])],
 ['Roof terrace','What you can use','Open to everyone, from the public to researchers and officials.',D.uses.map(u=>[u[1],u[2]])]];
function person(x,y,h,solid,c){c=c||INK;const f=solid?c:'#F6F3EC',w=Math.max(1,h*.035);return `<g stroke="${c}" stroke-width="${w}" fill="${f}"><path d="M${x-h*.06} ${y-h*.45}V${y}M${x+h*.06} ${y-h*.45}V${y}" stroke-width="${h*.085}" stroke="${c}" stroke-linecap="round"/><path d="M${x-h*.15} ${y-h*.42}v${-h*.2}a${h*.15} ${h*.15} 0 0 1 ${h*.3} 0v${h*.2}z"/><circle cx="${x}" cy="${y-h*.88}" r="${h*.105}"/></g>`}
function drawC(el,L){
 const {W,H,bx,bw,y,big,ph,id}=L,[yc,y5,y4,y3,y0,yf]=y,fx=t=>bx+bw*t,m=big?9.5:ph?8:8.5,nm=big?13:ph?10:11,sw=big?6:4.5;
 const T=(x,yy,t,o)=>{o=o||{};return `<text ${o.m?'class="m"':''} x="${x}" y="${yy}" text-anchor="${o.a||'start'}" font-size="${o.s||(o.m?m:nm)}" font-weight="${o.w||(o.m?700:600)}" fill="${o.f||INK}" ${o.m?`letter-spacing="${o.ls==null?.8:o.ls}"`:''}>${t}</text>`};
 const ln=(x1,y1,x2,y2,o)=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${(o&&o.c)||INK}" stroke-width="${(o&&o.w)||1}" ${o&&o.d?`stroke-dasharray="${o.d}"`:''} stroke-linecap="round"/>`;
 const rx=fx(.75),rw=big?26:18,r0=rx-rw/2,r1=rx+rw/2;
 let s=`<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Section drawing of aipolicy as a building. Foundations: public sources. Ground floor: a checking hall where a person approves each record. First floor: one archive, the Knowledge Engine. Second floor: four rooms, the four arms. Roof terrace: what you can use. Advisory is a separate building behind a firewall.">
<defs><pattern id="gr${id}" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#E3DDCF" stroke-width="1"/></pattern>
<pattern id="ea${id}" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="9" stroke="#161A22" stroke-opacity=".28" stroke-width="1"/></pattern>
<pattern id="hx${id}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#F3DAD3"/><line x1="0" y1="0" x2="0" y2="6" stroke="#B23B2E" stroke-width="2.2"/></pattern>
<marker id="ah${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M1 1L9 5L1 9" fill="none" stroke="#8E2E24" stroke-width="1.6"/></marker></defs>
<rect width="${W}" height="${H}" fill="url(#gr${id})"/>`;
 const lv=(k,body)=>`<g class="lv" data-k="${k}"><g class="lvi">${body}</g></g>`;
 const head=(k,x,yy,t)=>big?'':T(x,yy,String(k).padStart(2,'0'),{m:1,f:RED,s:ph?9:9.5})+T(x+(ph?17:19),yy,t,{w:700,s:ph?11:12});
 // ---- 1 foundations
 {let g=`<rect x="${L.gx0}" y="${y0}" width="${L.gx1-L.gx0}" height="${yf-y0}" fill="url(#ea${id})"/><rect x="${L.gx0}" y="${yf-14}" width="${L.gx1-L.gx0}" height="16" fill="#F6F3EC" opacity=".8"/>`;
  const cy=y0+(big?26:20);g+=`<rect x="${fx(.07)-5}" y="${y0}" width="${fx(.9)-fx(.07)+10}" height="${cy-y0+5}" fill="#F6F3EC"/>`+ln(fx(.07),cy,fx(.9),cy,{w:1.2})+ln(fx(.07),cy,fx(.07),y0,{w:1.2});
  D.sources.forEach((q,i)=>{const x=fx(.1+i*.2),pw=big?44:ph?26:30,py=cy+(big?34:26),hh=big?30:24;
   g+=`<path d="M${x-pw/2} ${py+hh}h${pw}l${-pw*.22} ${-hh}h${-pw*.56}z" fill="#fff" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>`+ln(x,cy,x,py,{w:1.2})+icon(q[0],x-(big?8:6.5),py+(big?7:5),big?16:13,INK,1.7);
   (big?q[1].split(' & ').map((t,j,ar)=>t+(j==0&&ar.length>1?' &amp;':'')):[q[2]]).forEach((t,j)=>g+=T(x,py+hh+(big?16:13)+j*14,t,{a:'middle',s:big?11.5:ph?9:9.5,w:600}))});
  g+=head(1,bx+4,yf+(ph?14:16),'Public sources')+(big?'':T(bx+bw,yf+(ph?14:16),'free and official only',{a:'end',s:ph?9.5:10.5,w:400,f:'#4A4F5C'}));
  s+=lv(1,g)}
 // ---- 2 checking hall
 {const fl=y0-sw/2,xs=[.07,.26,.44,.6].map(fx);let g=`<rect x="${bx}" y="${y3}" width="${bw}" height="${y0-y3}" fill="#FDFBF7"/><rect x="${L.gx0}" y="${y0-sw/2}" width="${L.gx1-L.gx0}" height="${sw}" fill="${INK}"/><rect x="${bx}" y="${y3}" width="${sw}" height="${y0-y3}" fill="${INK}"/><rect x="${bx+bw-sw}" y="${y3}" width="${sw}" height="${y0-y3}" fill="${INK}"/>`;
  const dk=(x,w,ic,lab)=>{const h=big?26:20;return ln(x-w/2,fl-h,x+w/2,fl-h,{w:2})+ln(x-w/2+3,fl-h,x-w/2+3,fl)+ln(x+w/2-3,fl-h,x+w/2-3,fl)+`<circle cx="${x}" cy="${fl-h-(big?44:34)}" r="${big?13:10.5}" fill="#fff" stroke="${INK}"/>`+icon(ic,x-(big?8:6.5),fl-h-(big?52:40.5),big?16:13,INK,1.8)+T(x,y3+(big?24:ph?28:30),lab,{m:1,a:'middle',s:m})};
  IC.tag='M4 4h8l8 8-8 8-8-8z M8.5 8.5h.01';IC.inbox='M4 13l3-8h10l3 8v6H4z M4 13h5l1 2h4l1-2h5';
  g+=dk(xs[0],big?46:34,'inbox','COLLECT')+dk(xs[1],big?46:34,'search','CHECK')+dk(xs[2],big?46:34,'tag',big?'EVIDENCE CLASS':'CLASS');
  // gate
  const gx=xs[3],gh=big?42:32;g+=ln(gx,fl,gx,fl-gh,{w:2.4})+`<line class="arm" x1="${gx}" y1="${fl-gh*.62}" x2="${gx+(big?44:32)}" y2="${fl-gh*.62}" stroke="${RED}" stroke-width="${big?4:3.2}" stroke-linecap="round"/>`+`<circle cx="${gx}" cy="${fl-gh}" r="${big?4.5:3.6}" fill="#fff" stroke="${INK}" stroke-width="1.4"/><circle class="lok" cx="${gx}" cy="${fl-gh}" r="${big?4.5:3.6}" fill="#3E8A91" style="opacity:0"/><circle class="lno" cx="${gx}" cy="${fl-gh}" r="${big?4.5:3.6}" fill="#D49A1F" style="opacity:0"/>`;
  g+=person(gx+(big?22:16),fl,big?64:50,1)+T(gx+(big?26:16),y3+(big?24:ph?28:30),big?'REVIEW GATE':'GATE',{m:1,a:'middle',s:m,f:RED});
  if(big)g+=T(gx+26,y3+37,'A PERSON APPROVES',{m:1,a:'middle',s:m,f:RED});
  // held box
  const hx=gx-(big?40:30);g+=`<rect x="${hx-(big?13:10)}" y="${fl-(big?20:16)}" width="${big?26:20}" height="${big?20:16}" fill="#FBF3E0" stroke="#8A5A0B" stroke-dasharray="3 2.5"/>`+(big?T(hx,fl-27,'HELD',{m:1,a:'middle',s:8.5,f:'#8A5A0B'}):'');
  // dimension line = monthly cycle
  const dy=y3+(big?54:ph?40:42),de=gx+(big?44:32);g+=ln(xs[0],dy,de,dy,{c:RED})+ln(xs[0],dy-4,xs[0],dy+4,{c:RED})+ln(de,dy-4,de,dy+4,{c:RED})+`<rect x="${(xs[0]+de)/2-(big?64:50)}" y="${dy-7}" width="${big?128:100}" height="14" fill="#FDFBF7"/>`+T((xs[0]+de)/2,dy+3.5,'ONE MONTHLY CYCLE',{m:1,a:'middle',f:RED,s:m});
  // AI switch
  const ax=fx(.87),ay=y3+(big?40:36);g+=`<rect x="${ax-(big?26:21)}" y="${ay}" width="${big?52:42}" height="${big?40:32}" rx="3" fill="#fff" stroke="${INK}"/><circle cx="${ax-(big?10:8)}" cy="${ay+(big?14:11)}" r="${big?4:3.2}" fill="none" stroke="${INK}"/>`+ln(ax-(big?10:8),ay+(big?14:11),ax-(big?2:1),ay+(big?26:21),{w:2.2})+T(ax+(big?9:7),ay+(big?18:14),'AI',{m:1,a:'middle',s:m,ls:0})+T(ax+(big?9:7),ay+(big?30:24),'OFF',{m:1,a:'middle',s:m,ls:0,f:'#4A4F5C'});
  g+=head(2,bx+sw+6,y3+(ph?15:16),'Checked against the source');
  s+=lv(2,g)}
 // ---- 3 archive
 {let g=`<rect x="${bx}" y="${y4}" width="${bw}" height="${y3-y4}" fill="#161A22"/><rect x="${bx}" y="${y3-sw/2}" width="${bw}" height="${sw}" fill="#000"/>`;
  const cab=(t0,t1,lab,st,kind)=>{const x0=fx(t0),x1=fx(t1),top=y4+(big?40:ph?34:36),bot=y3-sw/2-(big?8:6),n=Math.max(3,Math.round((x1-x0)/(big?17:13))),rows=3,cw=(x1-x0)/n,rh=(bot-top)/rows;let c=T(x0,top-7,lab,{m:1,f:'#C9CDD6',s:m})+stat(x1-4,top-10,st,1);
   for(let r=0;r<rows;r++)for(let i=0;i<n;i++){const on=kind=='rec'?(r*n+i)%7!=3:kind=='idx'?1:0;c+=`<rect x="${(x0+i*cw+1.5).toFixed(1)}" y="${(top+r*rh+1.5).toFixed(1)}" width="${(cw-3).toFixed(1)}" height="${(rh-3).toFixed(1)}" rx="1.5" fill="${kind=='lnk'?'none':on?(kind=='idx'?'#8FC7CC':'#E8785A'):'none'}" fill-opacity="${kind=='idx'?.5:.85}" stroke="${kind=='lnk'?'none':'#6B7388'}" stroke-width=".8"/>`}
   if(kind=='lnk'){const P=[];for(let i=0;i<5;i++)for(let r=0;r<(i%2?2:3);r++)P.push([x0+(i+.5)*(x1-x0)/5,top+(r+(i%2?1:.5))*rh,i]);P.forEach(a=>P.forEach(b=>{if(b[2]==a[2]+1&&Math.abs(a[1]-b[1])<rh*.8)c+=ln(a[0],a[1],b[0],b[1],{c:'#E8785A',w:1.1})}));P.forEach(a=>c+=`<circle cx="${a[0].toFixed(1)}" cy="${a[1].toFixed(1)}" r="${big?3.4:2.6}" fill="#F6F3EC"/>`)}
   return c};
  g+=cab(.035,.33,'RECORDS','build','rec')+cab(.37,.69,big?'LINKS · LAW → REMEDY':'LINKS','build','lnk')+cab(.815,.965,big?'SEARCH INDEX':'SEARCH','live','idx');
  g+=big?'':T(bx+sw+6,y4+(ph?15:16),'03',{m:1,f:'#E8785A',s:ph?9:9.5})+T(bx+sw+6+(ph?17:19),y4+(ph?15:16),'One shared record · Knowledge Engine',{w:700,s:ph?11:12,f:'#F6F3EC'});
  s+=lv(3,g)}
 // ---- 4 rooms
 {let g=`<rect x="${bx}" y="${y5}" width="${bw}" height="${y4-y5}" fill="#FDFBF7"/>`;
  D.arms.forEach((a,i)=>{const x0=fx(i*.25),x1=fx((i+1)*.25),p=big?14:ph?7:9,hs=big?0:20;g+=`<rect x="${x0}" y="${y5+hs}" width="${x1-x0}" height="${y4-y5-hs}" fill="${a.c}" fill-opacity=".1"/><rect x="${x0}" y="${y5+hs+(big?sw/2:0)}" width="${x1-x0}" height="${big?5:4}" fill="${a.c}"/>`+icon(a.ic,x0+p,y5+(big?18:30),big?20:15,a.c,1.9)+stat(x1-p-(big?58:1),y5+(big?28:37),a.st,0,big);
   const nmL=a.name.split(' & ').map((t,q,ar)=>t+(q==0&&ar.length>1?' &amp;':''));nmL.forEach((t,q)=>g+=T(x0+p,y5+(big?62:60)+q*(big?16:nm+2),t,{w:700,s:big?13.5:nm}));
   g+=T(x0+p,y4-(big?16:ph?9:10),`<tspan class="m" font-weight="700" font-size="${big?15:nm+1}">${a.n}</tspan> ${a.u}`,{s:big?12:ph?9:9.5,w:400,f:'#3A3F4B'});
   if(i)g+=`<rect x="${x0-1.5}" y="${y5+hs}" width="3" height="${y4-y5-hs-(big?34:24)}" fill="${INK}"/>`});
  g+=`<rect x="${bx}" y="${y4-sw/2}" width="${bw}" height="${sw}" fill="${INK}"/><rect x="${bx}" y="${y5}" width="${sw}" height="${y4-y5}" fill="${INK}"/><rect x="${bx+bw-sw}" y="${y5}" width="${sw}" height="${y4-y5}" fill="${INK}"/>`;
  g+=head(4,bx+sw+6,y5+15,'Four arms')+(big?'':T(bx+bw-sw-6,y5+15,'four rooms, one record',{a:'end',s:ph?9.5:10.5,w:400,f:'#4A4F5C'}));
  s+=lv(4,g)}
 // ---- 5 terrace
 {let g=`<rect x="${bx-8}" y="${y5-sw/2}" width="${bw+16}" height="${sw}" fill="${INK}"/>`+ln(bx-8,yc,bx+bw+8,yc,{w:2})+ln(bx-8,yc+4,bx+bw+8,yc+4,{w:.8});
  for(let i=0;i<=5;i++)g+=ln(fx(i*.2)+(i==0?2:i==5?-2:0),yc+4,fx(i*.2)+(i==0?2:i==5?-2:0),y5-sw/2,{w:i%5?1:1.6});
  D.uses.forEach((u,i)=>{const x=fx(.1+i*.2),iy=yc+(big?22:ph?24:26);g+=icon(u[0],x-(big?11:8.5),iy,big?22:17,INK,1.7)+stat(x+(big?20:15),iy+3,u[2])+T(x,y5-sw/2-(big?12:8),big?u[1]:u[1].replace(' aipolicy',''),{a:'middle',s:big?12.5:ph?9.5:10.5,w:600})+`<circle class="kp" cx="${x}" cy="${iy+(big?11:8.5)}" r="${big?22:17}" fill="none" stroke="${RED}" stroke-width="1.5" style="opacity:0"/>`});
  g+=head(5,bx+4,yc-(ph?7:8),'What you can use')+(big?'':T(bx+bw,yc-(ph?7:8),'open to everyone',{a:'end',s:ph?9.5:10.5,w:400,f:'#4A4F5C'}));
  s+=lv(5,g)}
 // riser (drawn over levels 2-4)
 s+=`<g class="riser"><rect x="${r0}" y="${y5+ (y4-y5)*.0+ (big?0:0)}" width="${rw}" height="${0}" fill="none"/>`+ln(r0,y4-sw/2,r0,y0-sw,{c:'#8A90A0',d:'3 3'})+ln(r1,y4-sw/2,r1,y0-sw,{c:'#8A90A0',d:'3 3'})+'</g>';
 // corrections chute
 {const cxx=bx-(big?16:ph?0:9);if(!ph)s+=`<path d="M${cxx} ${yc+16} V${y0-(big?30:24)} h${bx-cxx+sw+2}" fill="none" stroke="#8E2E24" stroke-width="1.3" stroke-dasharray="5 4" marker-end="url(#ah${id})"/>`+`<text class="m" transform="translate(${cxx-6} ${(y5+y3)/2+(big?0:10)}) rotate(-90)" text-anchor="middle" font-size="${big?10:8.5}" font-weight="700" fill="#8E2E24" letter-spacing=".6">${big?'CORRECTIONS CHUTE · FROM READERS':'CORRECTIONS FROM READERS'}</text>`}
 // tokens
 for(let i=0;i<5;i++){const w=big?13:10,h=big?16:12.5;s+=`<g class="tk" style="opacity:0"><g class="sh"><path d="M${-w/2} ${-h/2}h${w*.62}l${w*.38} ${w*.38}v${h-w*.38}h${-w}z" fill="#fff" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/><path class="t1" d="M${-w*.28} ${-h*.08}h${w*.56}" stroke="#3E8A91" stroke-width="1.8" style="opacity:0"/><path class="t2" d="M${-w*.28} ${h*.18}h${w*.56}" stroke="#3E8A91" stroke-width="1.8" style="opacity:0"/><rect class="t3" x="${-w/2}" y="${-h/2}" width="${w*.36}" height="${w*.36}" fill="#D49A1F" style="opacity:0"/><circle class="seal" cx="${w*.3}" cy="${h*.34}" r="${w*.3}" fill="${RED}" stroke="#fff" stroke-width="1" style="opacity:0"/></g><rect class="cu" x="${-w/2}" y="${-h/2+1}" width="${w}" height="${h-2}" rx="1.5" fill="#E8785A" stroke="#fff" stroke-width="1" style="opacity:0"/></g>`}
 D.arms.forEach(a=>s+=`<circle class="ad" r="${big?5:4}" fill="${a.c}" stroke="#fff" stroke-width="1.4" style="opacity:0"/>`);
 s+=(L.post?L.post({fx,T,ln,person,sw,m,nm}):'')+'</svg>';
 el.innerHTML=s;const svg=$('svg',el);
 // ---- paths
 const fl=y0-sw/2-(big?35:27),cyy=y0+(big?26:20),am=(y4+y3)/2+(big?14:11),xs=[.07,.26,.44,.6].map(fx),gateX=xs[3]-(big?14:10),heldX=xs[3]-(big?40:30);
 const walk=(pts,t)=>{let len=[],tot=0;for(let i=1;i<pts.length;i++){const d=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);len.push(d);tot+=d}let d=clamp(t,0,1)*tot;for(let i=0;i<len.length;i++){if(d<=len[i]||i==len.length-1){const u=len[i]?d/len[i]:0;return [lerp(pts[i][0],pts[i+1][0],u),lerp(pts[i][1],pts[i+1][1],u)]}d-=len[i]}return pts[0]};
 const slot=i=>[fx(.07+((i*3)%5)*.055),am];
 const tk=$$('.tk',el),ad=$$('.ad',el),kp=$$('.kp',el),lok=$('.lok',el),lno=$('.lno',el),lvs=$$('.lv',el);
 const o=(n,v)=>{n.style.opacity=v.toFixed(3)};
 const draw=T=>{let ok=0,no=0;
  tk.forEach((g,i)=>{const f=(T+i*.2)%1,held=i==3,px=fx(.1+i*.2),py=cyy+(big?40:30);let p;
   if(f<.2)p=walk([[px,py],[px,cyy],[xs[0],cyy],[xs[0],fl]],ease(seg(f,.02,.2)));
   else if(f<.36)p=walk([[xs[0],fl],[xs[1],fl]],ease(seg(f,.2,.27)));
   else if(f<.47)p=walk([[xs[1],fl],[xs[2],fl]],ease(seg(f,.36,.42)));
   else if(f<.6||held)p=held?walk([[xs[2],fl],[gateX,fl],[gateX,fl],[heldX,y0-sw/2-(big?10:8)]],seg(f,.47,.64)):walk([[xs[2],fl],[gateX,fl]],ease(seg(f,.47,.53)));
   else p=walk([[gateX,fl],[rx,fl],[rx,am],slot(i)],ease(seg(f,.6,.78)));
   g.style.transform=`translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`;o(g,Math.min(seg(f,0,.03),held?1-seg(f,.86,.95):1-seg(f,.975,1)));
   const q=n=>$(n,g);o(q('.t1'),seg(f,.29,.31));o(q('.t2'),seg(f,.32,.34));o(q('.t3'),seg(f,.43,.45));o(q('.seal'),held?0:seg(f,.55,.57));o(q('.sh'),1-seg(f,.7,.73));o(q('.cu'),seg(f,.7,.73));
   if(!held&&f>.55&&f<.62)ok=1;if(held&&f>.53&&f<.64)no=1});
  o(lok,ok);o(lno,no);
  const f=T%1,rm=(y5+y4)/2+(big?30:24);
  ad.forEach((c,j)=>{const rxm=fx(.125+j*.25),kx=fx(.1+(j+(j>1?1:0))*.2);const p=f<.9?walk([slot(0),[rx,am],[rx,rm],[rxm,rm]],ease(seg(f,.78,.9))):walk([[rxm,rm],[rxm,y5-sw-(big?30:24)]],ease(seg(f,.9,.97)));c.style.transform=`translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`;o(c,Math.min(seg(f,.78,.8),1-seg(f,.96,.99)))});
  kp.forEach(c=>o(c,Math.sin(Math.PI*seg(f,.95,1))*.9))};
 CLK.subs.push(draw);
 return {svg,setP(p){lvs.forEach(g=>{const k=+g.dataset.k,v=RM.matches?1:ease(seg(p,(k-1)*.17,(k-1)*.17+.26));g.style.opacity=v.toFixed(3);g.style.transform=`translateY(${((1-v)*-(big?46:30)).toFixed(1)}px)`})},
  sel(k){k?svg.setAttribute('data-sel',k):svg.removeAttribute('data-sel')}}}
function layoutC(kind,id){
 if(kind=='big'){const L={W:1260,H:770,bx:306,bw:560,y:[78,172,294,414,558,700],big:1,id,gx0:270,gx1:1130,
  post({fx,T,ln,person}){let s='';const [yc,y5,y4,y3,y0,yf]=L.y,mid=[null,(y0+yf)/2,(y3+y0)/2,(y4+y3)/2,(y5+y4)/2,(yc+y5)/2];
   for(let k=1;k<=5;k++){const yy=mid[k];s+=`<g class="mg" data-lv="${k}"><rect x="14" y="${yy-34}" width="240" height="62" fill="transparent"/>${T(24,yy-16,'LEVEL 0'+k+' · '+LV[k][0].toUpperCase(),{m:1,f:RED,s:10})}${T(24,yy+4,LV[k][1],{w:700,s:17})}${T(24,yy+21,['','free and official only','a person approves each record','the Knowledge Engine','one record, four uses of it','open to everyone'][k],{s:12,w:400,f:'#4A4F5C'})}</g>`+ln(228,yy,258,yy)+`<path d="M258 ${yy}l-7-4v8z" fill="${INK}"/>`}
   // firewall + annex
   const wx=902,ax=950,aw=172,ay=430;
   s+=`<rect x="${wx}" y="112" width="18" height="${y0+52-112}" fill="url(#hx${id})" stroke="${RED}" stroke-width="1.2"/><g transform="translate(${wx+9} 300) rotate(-90)"><rect x="-52" y="-10" width="104" height="20" rx="3" fill="#F6F3EC" stroke="${RED}"/>${T(0,4,'FIREWALL',{m:1,a:'middle',f:'#8E2E24',s:11,ls:2.4})}</g>`;
   s+=`<rect x="${ax}" y="${ay}" width="${aw}" height="${y0-ay}" fill="#FDFBF7" stroke="${INK}" stroke-width="1.6"/><path d="M${ax-8} ${ay}h${aw+16}" stroke="${INK}" stroke-width="5"/><rect x="${ax+aw-42}" y="${y0-44}" width="26" height="44" fill="#F6F3EC" stroke="${INK}"/>`+icon('case',ax+16,ay+13,22,INK)+T(ax+16,ay+56,'Advisory',{w:700,s:16})+T(ax+16,ay+72,'separate paid service',{s:11.5,w:400,f:'#4A4F5C'})+stat(ax+20,ay+92,'live',0,1)+person(ax+aw+26,y0-3,50,0);
   s+=T(ax,ay-44,'NEXT DOOR, NOT INSIDE',{m:1,f:RED})+T(ax,ay-27,'Sees published records only,',{s:12,w:400,f:'#3A3F4B'})+T(ax,ay-12,'like any reader.',{s:12,w:400,f:'#3A3F4B'});
   s+=ln(wx+18,150,wx+52,134)+T(wx+58,130,'Nothing passes before publication.',{s:12,w:600})+T(wx+58,146,'Advisory does not certify developers',{s:11.5,w:400,f:'#4A4F5C'})+T(wx+58,161,'whose systems aipolicy examines.',{s:11.5,w:400,f:'#4A4F5C'});
   // readers on terrace + title block
   s+=`<g class="lv" data-k="5"><g class="lvi">${person(fx(.2),y5-3,34,0)+person(fx(.6),y5-3,34,0)}</g></g>`;
   const tx=950,ty=640;s+=`<rect x="${tx}" y="${ty}" width="290" height="84" fill="#F6F3EC" stroke="${INK}" stroke-width="1.4"/>`+ln(tx,ty+30,tx+290,ty+30)+ln(tx,ty+57,tx+290,ty+57)+ln(tx+150,ty+30,tx+150,ty+84)+`<text x="${tx+12}" y="${ty+21}" font-size="16" font-weight="800" letter-spacing="-.5"><tspan fill="${RED}">ai</tspan><tspan fill="${INK}">policy</tspan></text>`+T(tx+278,ty+20,'SECTION A–A',{m:1,a:'end'})+T(tx+12,ty+48,'HOW IT IS BUILT',{m:1,s:9})+T(tx+162,ty+48,'NOT TO SCALE',{m:1,s:9})+T(tx+12,ty+75,'SAMPLE FIGURES',{m:1,s:9,f:RED})+T(tx+162,ty+75,'REV 1 DEC 2026',{m:1,s:9});
   s+=`<circle cx="284" cy="60" r="11" fill="#F6F3EC" stroke="${INK}"/>`+T(284,64.5,'A',{a:'middle',w:700,s:12})+`<circle cx="888" cy="60" r="11" fill="#F6F3EC" stroke="${INK}"/>`+T(888,64.5,'A',{a:'middle',w:700,s:12})+ln(295,60,330,60,{d:'8 3 2 3'})+ln(842,60,877,60,{d:'8 3 2 3'});
   return s}};return L}
 const ph=kind=='phone',W=ph?358:520;
 const L={W,H:ph?616:574,bx:ph?8:28,bw:ph?342:372,y:ph?[34,100,196,280,400,486]:[36,106,204,290,412,500],ph,id,gx0:ph?0:8,gx1:ph?358:512,
  post({fx,T,ln,person}){let s='';const [yc,y5,y4,y3,y0,yf]=L.y;
   if(ph){const yy=yf+34;s+=T(8,yy,'↑ corrections from readers go back to the checking hall',{m:1,f:'#8E2E24',s:8.5,ls:0})+`<rect x="8" y="${yy+12}" width="342" height="9" fill="url(#hx${id})" stroke="${RED}" stroke-width=".8"/><rect x="${W/2-40}" y="${yy+7}" width="80" height="19" rx="3" fill="#F6F3EC" stroke="${RED}"/>${T(W/2,yy+20.5,'FIREWALL',{m:1,a:'middle',f:'#8E2E24',s:9.5,ls:1.4})}<rect x="8" y="${yy+36}" width="342" height="42" fill="#FDFBF7" stroke="${INK}" stroke-width="1.4"/>`+icon('case',20,yy+47,20,INK)+T(50,yy+55,'Advisory',{w:700,s:13})+T(50,yy+69,'separate paid service · sees published records only',{s:10,w:400,f:'#4A4F5C'})}
   else{const wx=414,ax=438,aw=74,ay=318;s+=`<rect x="${wx}" y="62" width="11" height="${y0+34-62}" fill="url(#hx${id})" stroke="${RED}" stroke-width="1"/><g transform="translate(${wx+5.5} 200) rotate(-90)"><rect x="-40" y="-8.5" width="80" height="17" rx="3" fill="#F6F3EC" stroke="${RED}"/>${T(0,3.5,'FIREWALL',{m:1,a:'middle',f:'#8E2E24',s:9,ls:1.8})}</g>`;
    s+=`<rect x="${ax}" y="${ay}" width="${aw}" height="${y0-ay}" fill="#FDFBF7" stroke="${INK}" stroke-width="1.4"/><path d="M${ax-5} ${ay}h${aw+10}" stroke="${INK}" stroke-width="4"/>`+icon('case',ax+9,ay+12,17,INK)+T(ax+9,ay+48,'Advisory',{w:700,s:12})+T(ax+9,ay+62,'separate',{s:9.5,w:400,f:'#4A4F5C'})+T(ax+9,ay+74,'service',{s:9.5,w:400,f:'#4A4F5C'})}
   return s}};return L}
boot(phone=>{
 const c=drawC($('#compact'),layoutC(phone?'phone':'small','c'));c.setP(1);
 const e=drawC($('#expanded'),layoutC(phone?'phone':'big','e'));
 const fig=$('#expanded');let forced=null;
 const onS=()=>{if(forced!=null)return;const r=fig.getBoundingClientRect(),vh=innerHeight;e.setP(clamp((vh-r.top-vh*.12)/(Math.min(r.height,vh)*.55),0,1))};
 addEventListener('scroll',onS,{passive:true});addEventListener('resize',onS);onS();
 window.__setP=p=>{forced=p;e.setP(p)};
 const set=k=>{e.sel(k);$$('[data-lv]').forEach(b=>b.tagName=='BUTTON'&&b.setAttribute('aria-pressed',String(+b.dataset.lv==k&&k>0)));
  if(k){const v=LV[k];$('#ck').textContent='Level 0'+k+' · '+v[0];$('#ch').textContent=v[1];$('#cp').textContent=v[2];$('#cu').innerHTML=v[3].map(q=>`<li>${q[1]?`<span class="pill ${q[1]}">${q[1]=='off'?'AI OFF':ST[q[1]][0]}</span>`:''}${q[0]}</li>`).join('')}
  else{$('#ck').textContent='Section A–A';$('#ch').textContent='The whole building';$('#cp').textContent='Read it from the ground up: public sources, a checking hall with a person at the gate, one archive, four arms, and a terrace open to everyone. Peel a layer to see what is live and what is in build.';$('#cu').innerHTML=''}};
 let cur=0;$$('[data-lv]').forEach(b=>b.addEventListener('click',()=>{const k=+b.dataset.lv;cur=cur==k?0:k;set(cur)}));set(0);
 document.addEventListener('keydown',ev=>{if(ev.key=='Escape'){cur=0;set(0)}});
});
