// ---------- Concept B: The Constellation ----------
window.REST=.8;CLK.T=.8;
const LANES=['Law','Authority','Enforcement','Incident','Remedy'],LW=['provision','authority','enforcement action','incident','remedy'],LWP=['provisions','authorities','enforcement actions','incidents','remedies'];
const NODES={L0:[0,-.78],L1:[0,-.34],L2:[0,.08],L3:[0,.8],A0:[1,-.62],A1:[1,-.12],A2:[1,.5],A3:[1,.86],E0:[2,-.8],E1:[2,-.46],E2:[2,-.08],E3:[2,.3],E4:[2,.78],I0:[3,-.7],I1:[3,-.26],I2:[3,.18],I3:[3,.62],R0:[4,-.55],R1:[4,0],R2:[4,.6],
 L4:[0,.46,1],A4:[1,.18,1],E5:[2,.55,1],I4:[3,-.5,1]};
const LINKS=['L0-A0','L1-A0','L1-A1','L2-A1','L2-A2','L3-A2','L3-A3','A0-E0','A0-E1','A1-E1','A1-E2','A2-E3','A3-E4','E0-I0','E1-I1','E2-I1','E2-I2','E3-I3','E4-I3','I0-R0','I1-R0','I1-R1','I2-R1','I3-R2',
 'L4-A4*','L4-A2*','A4-E5*','A4-E3*','E5-I3*','E1-I4*','I4-R0*'];
const NEWN=['L4','A4','E5',null,'I4'],AUTO=['L4','A4','E5','I3','R2'],AUTOL=['L4-A4','A4-E5','E5-I3','I3-R2'];
const LENS={db:n=>NODES[n][0]!=3,obs:n=>NODES[n][0]==3||NODES[n][2],res:()=>false,news:n=>!!NODES[n][2]};
function drawB(el,L){
 const {W,H,cx,cy,R,land,id}=L,G=R+18,sp=L.sp,ph=L.phone;
 const pol=(r,d)=>[cx+r*Math.cos(d*Math.PI/180),cy+r*Math.sin(d*Math.PI/180)];
 const hh=i=>Math.sqrt(Math.pow(R-16,2)-Math.pow(Math.abs(i-2)*sp+(land?sp*.42:0),2))-(land?34:12);
 const xy={};let k=0;for(const n in NODES){const [l,c]=NODES[n],al=(l-2)*sp+((k*37)%19-9)*sp/60,cr=c*hh(l);xy[n]=land?[cx+al,cy+cr]:[cx+cr,cy+al];k++}
 const gate=land?[cx-G+9,cy]:[cx,cy-G+9],pen=land?[cx-G-30,cy+98]:[cx-52,cy-G-6];
 const src=D.sources.map((s,i)=>land?[L.sx,cy+(i-2)*L.sgap]:[cx+(i-2)*L.sgap,L.sy]);
 const lens=D.arms.map((a,j)=>land?[L.lx,cy+(j-1.5)*L.lgap]:[L.l0+j*L.lgap,L.ly]);
 let s=`<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Diagram: public sources pass one review gate, where a person approves each record, into the Knowledge Engine, a network of linked records. Four arms are four lenses on the same records. Advisory is separate, behind a firewall.">
<defs><radialGradient id="sky${id}" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="#252C3A"/><stop offset="1" stop-color="#12151C"/></radialGradient>
<linearGradient id="bd${id}" ${land?'x1="0" x2="1" y1="0" y2="0"':'x1="0" x2="0" y1="0" y2="1"'}><stop offset="0" stop-color="#E8785A" stop-opacity="0"/><stop offset=".85" stop-color="#E8785A" stop-opacity=".22"/><stop offset="1" stop-color="#F6C9B8" stop-opacity=".75"/></linearGradient>
<clipPath id="cl${id}"><circle cx="${cx}" cy="${cy}" r="${R}"/></clipPath>
<pattern id="hx${id}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#F3DAD3"/><line x1="0" y1="0" x2="0" y2="6" stroke="#B23B2E" stroke-width="2.2"/></pattern>
<marker id="ah${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M1 1L9 5L1 9" fill="none" stroke="#8E2E24" stroke-width="1.6"/></marker>
<marker id="ag${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M1 1L9 5L1 9" fill="none" stroke="#4A4F5C" stroke-width="1.6"/></marker></defs>`;
 // beams (under the disc)
 let lensS='';
 D.arms.forEach((a,j)=>{const p=lens[j],ang=Math.atan2(p[1]-cy,p[0]-cx)*180/Math.PI,a1=pol(G,ang-(land?9:11)),a2=pol(G,ang+(land?9:11)),lr=L.lr;
  const lab=land?`<text x="${p[0]+lr+14}" y="${p[1]-3}" font-size="15" font-weight="700" fill="#161A22" letter-spacing="-.2">${a.name}</text><text x="${p[0]+lr+14}" y="${p[1]+15}" font-size="12.5" fill="#4A4F5C">${a.n} ${a.u}</text>${stat(p[0]+lr+14+(a.n+a.u).length*6.9+16,p[1]+11,a.st,0,1)}`
   :a.name.split(' & ').map((t,q,ar)=>`<text x="${p[0]}" y="${p[1]+lr+16+q*13.5}" text-anchor="middle" font-size="${ph?10.5:11.5}" font-weight="700" fill="#161A22">${t}${q==0&&ar.length>1?' &amp;':''}</text>`).join('')+stat(p[0]+lr-1,p[1]-lr+2,a.st);
  lensS+=`<g class="lens" data-arm="${a.id}" tabindex="0" role="button" aria-pressed="false" aria-label="${a.name}, ${ST[a.st][0].toLowerCase()}. ${a.t}"><polygon class="beam" points="${p[0]},${p[1]} ${a1[0].toFixed(1)},${a1[1].toFixed(1)} ${a2[0].toFixed(1)},${a2[1].toFixed(1)}" fill="${a.c}"/>
  <circle class="ring" cx="${p[0]}" cy="${p[1]}" r="${lr+6}" fill="none" stroke="#B23B2E" stroke-width="2.5"/><g class="disc"><circle cx="${p[0]}" cy="${p[1]}" r="${lr}" fill="#fff" stroke="${a.c}" stroke-width="3"/><circle class="glow" cx="${p[0]}" cy="${p[1]}" r="${lr}" fill="${a.c}" style="opacity:0"/>${icon(a.ic,p[0]-lr*.48,p[1]-lr*.48,lr*.96,a.c,1.9)}</g>${lab}<rect x="${p[0]-lr-4}" y="${p[1]-lr-4}" width="${land?220:2*lr+8}" height="${2*lr+(land?8:36)}" fill="transparent"/></g>`});
 // streams
 src.forEach((p,i)=>{s+=`<line x1="${p[0]}" y1="${p[1]}" x2="${gate[0]}" y2="${gate[1]}" stroke="#9AA0AC" stroke-width="1" stroke-dasharray="1.5 4" stroke-linecap="round"/>`});
 // ring + sky
 s+=`<circle cx="${cx}" cy="${cy}" r="${G+10}" fill="none" stroke="#DCD6C8"/><circle cx="${cx}" cy="${cy}" r="${G}" fill="#fff" stroke="#B23B2E" stroke-width="1.6"/>`;
 for(let d=0;d<360;d+=6){const a=pol(R+4,d),b=pol(R+(d%30?9:13),d);s+=`<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="#161A22" stroke-opacity="${d%30?.3:.7}"/>`}
 s+=`<circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#sky${id})"/><g clip-path="url(#cl${id})">`;
 for(let i=0;i<46;i++){const a=(i*137.5)%360,r=R*Math.sqrt((i*.618)%1);const p=pol(r,a);s+=`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${i%5?.7:1.1}" fill="#fff" opacity="${i%3?.16:.3}"/>`}
 for(let i=0;i<5;i++){const a=(i-2)*sp;s+=land?`<line x1="${cx+a}" y1="${cy-R}" x2="${cx+a}" y2="${cy+R}" stroke="#fff" stroke-opacity=".06" stroke-dasharray="2 6"/>`:`<line x1="${cx-R}" y1="${cy+a}" x2="${cx+R}" y2="${cy+a}" stroke="#fff" stroke-opacity="${ph?.1:.06}" stroke-dasharray="2 6"/>`}
 const bw=L.bw;s+=`<g class="band" style="opacity:0"><rect ${land?`x="${-bw}" y="${cy-R}" width="${bw}" height="${2*R}"`:`x="${cx-R}" y="${-bw}" width="${2*R}" height="${bw}"`} fill="url(#bd${id})"/></g>`;
 LINKS.forEach(l=>{const nw=l.endsWith('*'),[a,b]=l.replace('*','').split('-');s+=`<line class="lk${nw?' nw':''}" data-l="${a}-${b}" x1="${xy[a][0].toFixed(1)}" y1="${xy[a][1].toFixed(1)}" x2="${xy[b][0].toFixed(1)}" y2="${xy[b][1].toFixed(1)}" style="opacity:${nw?0:.6}"/>`});
 s+='</g>';
 for(const n in NODES){const p=xy[n],l=NODES[n][0],r=L.nr*(l==0?1.25:1);s+=`<g class="nd${NODES[n][2]?' nw':''}" data-n="${n}"><circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${L.nr*3}" fill="transparent"/>${l==0?`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${r+3.5}" fill="none" stroke="#D9DCE3" stroke-opacity=".5"/>`:''}<circle class="c" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${r}"/></g>`}
 // lane labels
 LANES.forEach((t,i)=>{const a=(i-2)*sp;if(land){const y=cy+hh(i)+30;s+=`<text class="m" x="${cx+a}" y="${y}" text-anchor="middle" font-size="9.5" font-weight="700" letter-spacing="1.3" fill="#C9CDD6">${t.toUpperCase()}</text>`}
  else{const x=cx-Math.sqrt(G*G-a*a)-(ph?5:9);s+=`<text class="m" x="${x}" y="${cy+a+3}" text-anchor="end" font-size="${ph?8.5:9.5}" font-weight="700" letter-spacing="${ph?.3:1}" fill="#4A4F5C">${t.toUpperCase()}</text>`}});
 // gate
 const gp=land?[gate[0]-9,gate[1]]:[gate[0],gate[1]-9];
 s+=land?`<rect x="${gp[0]-3}" y="${gp[1]-13}" width="24" height="26" fill="#fff"/><path d="M${gp[0]-5} ${gp[1]-14}h30M${gp[0]-5} ${gp[1]+14}h30" stroke="#B23B2E" stroke-width="3" stroke-linecap="round"/>`
  :`<rect x="${gp[0]-13}" y="${gp[1]-3}" width="26" height="24" fill="#fff"/><path d="M${gp[0]-14} ${gp[1]-5}v30M${gp[0]+14} ${gp[1]-5}v30" stroke="#B23B2E" stroke-width="3" stroke-linecap="round"/>`;
 s+=`<circle class="gok" cx="${gate[0]}" cy="${gate[1]}" r="8" fill="#2F5D62" style="opacity:0"/><path class="gok" d="M${gate[0]-3.5} ${gate[1]}l2.5 2.6 4.5-5" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" style="opacity:0"/>`;
 const pb=land?[gp[0]-4,gp[1]-36]:[gp[0]+34,gp[1]-2];
 s+=`<circle cx="${pb[0]}" cy="${pb[1]}" r="12.5" fill="#161A22"/>`+icon('person',pb[0]-8,pb[1]-8.5,16,'#fff',2);
 s+=`<circle cx="${pen[0]}" cy="${pen[1]}" r="9" fill="#FBF3E0" stroke="#8A5A0B" stroke-dasharray="3 2.5"/>`;
 // sources
 src.forEach((p,i)=>{const q=D.sources[i];s+=`<circle cx="${p[0]}" cy="${p[1]}" r="${L.sr}" fill="#fff" stroke="#BDB6A6"/>`+icon(q[0],p[0]-L.sr*.55,p[1]-L.sr*.55,L.sr*1.1,'#161A22',1.7)+(land?`<text x="${p[0]-L.sr-10}" y="${p[1]+4.5}" text-anchor="end" font-size="13.5" font-weight="600" fill="#161A22">${q[1]}</text>`:`<text x="${p[0]}" y="${p[1]-L.sr-6}" text-anchor="middle" font-size="${ph?9:10.5}" font-weight="600" fill="#161A22">${q[2]}</text>`)});
 // dots
 for(let i=0;i<5;i++)s+=`<g class="dot" style="opacity:0"><circle r="${L.nr+1}" fill="${i==3?'#FBF3E0':'#161A22'}" stroke="${i==3?'#8A5A0B':'#fff'}" stroke-width="1.3" ${i==3?'stroke-dasharray="2.5 2"':''}/></g>`;
 s+=lensS+(L.post?L.post({pol,gate,pb,pen,G,src,lens}):'')+'</svg>';
 el.innerHTML=s;
 const svg=$('svg',el),nd={},lk={};$$('.nd',el).forEach(g=>nd[g.dataset.n]=g);$$('.lk',el).forEach(g=>lk[g.dataset.l]=g);
 const dots=$$('.dot',el),band=$('.band',el),gok=$$('.gok',el),glow=$$('.glow',el),nwl=$$('.lk.nw',el);
 const o=(n,v)=>{n.style.opacity=v.toFixed(3)};let sel=null,auto=-1;
 const hot=(ns,ls,color)=>{for(const n in nd)nd[n].classList.toggle('hot',ns.includes(n));for(const l in lk)lk[l].classList.toggle('hot',ls.includes(l));svg.classList.toggle('sel',ns.length+ls.length>0);svg.style.setProperty('--hot',color||'#E8785A')};
 const pairs=LINKS.map(l=>l.replace('*','').split('-'));
 const trace=n=>{const ns=new Set([n]),ls=[];const walk=(x,dir)=>pairs.forEach(([a,b])=>{const from=dir?a:b,to=dir?b:a;if(from==x){ls.push(a+'-'+b);if(!ns.has(to)){ns.add(to);walk(to,dir)}else walk(to,dir)}});walk(n,1);walk(n,0);return [[...ns],[...new Set(ls)]]};
 const say=h=>{if(L.ro)L.ro.innerHTML=h};
 const DEF='Hover or tap any point to trace its chain: <b>provision → authority → enforcement → incident → remedy</b>. The points are samples; links between records are in build.';
 const api={
  node(n){sel='n';const [ns,ls]=trace(n);hot(ns,ls);const c=[0,0,0,0,0];ns.forEach(x=>c[NODES[x][0]]++);say('Sample chain: '+c.map((v,i)=>`<b>${v}</b> ${v==1?LW[i]:LWP[i]}`).join(' → ')+'. Each link carries its source and its basis.');$$('.lens',el).forEach(g=>g.setAttribute('aria-pressed','false'))},
  arm(id){const a=D.arms.find(x=>x.id==id);sel='a';hot(Object.keys(NODES).filter(LENS[id]),id=='res'?Object.keys(lk):[],a.cd);say(`<b>${a.name}</b> · ${ST[a.st][0].toLowerCase()}. ${a.t}`);$$('.lens',el).forEach(g=>g.setAttribute('aria-pressed',String(g.dataset.arm==id)))},
  clear(){sel=null;auto=-1;hot([],[]);say(DEF);$$('.lens',el).forEach(g=>g.setAttribute('aria-pressed','false'));draw(CLK.T)}};
 say(DEF);
 let pin=null;const back=()=>pin?(pin[0]=='n'?api.node(pin[1]):api.arm(pin[1])):api.clear();
 for(const n in nd){nd[n].addEventListener('pointerenter',e=>{if(e.pointerType=='mouse')api.node(n)});nd[n].addEventListener('pointerleave',e=>{if(e.pointerType=='mouse')back()});nd[n].addEventListener('click',()=>{pin=['n',n];api.node(n)})}
 $$('.lens',el).forEach(g=>{const id=g.dataset.arm,t=()=>{if(pin&&pin[1]==id){pin=null;api.clear()}else{pin=['a',id];api.arm(id)}};g.addEventListener('click',t);g.addEventListener('keydown',e=>{if(e.key=='Enter'||e.key==' '){e.preventDefault();t()}if(e.key=='Escape'){pin=null;api.clear()}});
  g.addEventListener('pointerenter',e=>{if(e.pointerType=='mouse'&&!pin)api.arm(id)});g.addEventListener('pointerleave',e=>{if(e.pointerType=='mouse'&&!pin)api.clear()})});
 api.pin=(k,v)=>{pin=v?[k,v]:null;back()};
 function draw(T){
  dots.forEach((d,i)=>{const dl=i*.035,a=src[i],held=i==3,tg=held?pen:xy[NEWN[i]];let p,t;
   if(T<.2+dl){t=ease(seg(T,.02+dl,.14+dl));p=[lerp(a[0],gate[0],t),lerp(a[1],gate[1],t)]}else{t=ease(seg(T,.2+dl,held?.26+dl:.3+dl));p=[lerp(gate[0],tg[0],t),lerp(gate[1],tg[1],t)]}
   d.style.transform=`translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`;o(d,Math.min(seg(T,.02+dl,.04+dl),held?1-seg(T,.95,.99):1-seg(T,.3+dl,.33+dl)));
   if(!held)o(nd[NEWN[i]],seg(T,.29+dl,.33+dl)*(1-seg(T,.97,1)))});
  let g=0;for(let i=0;i<5;i++){const dl=i*.035;if(i!=3&&T>.15+dl&&T<.2+dl)g=1}gok.forEach(x=>o(x,g));
  const sw=seg(T,.36,.62);band.style.transform=land?`translateX(${lerp(cx-R,cx+R+bw,sw).toFixed(1)}px)`:`translateY(${lerp(cy-R,cy+R+bw,sw).toFixed(1)}px)`;o(band,Math.sin(Math.PI*sw)>0?Math.min(1,Math.sin(Math.PI*sw)*3):0);
  nwl.forEach((l,k)=>o(l,.85*seg(T,.4+k*.03,.44+k*.03)*(1-seg(T,.97,1))));
  glow.forEach((c,j)=>o(c,.55*Math.sin(Math.PI*seg(T,.84+j*.03,.9+j*.03))));
  if(!sel){const n=T<.64||T>.965?0:Math.min(5,1+Math.floor((T-.64)/.04));if(n!=auto){auto=n;hot(AUTO.slice(0,n),AUTOL.slice(0,Math.max(0,n-1)))}}
 }
 CLK.subs.push(draw);return api}
const aiOff=(x,y)=>`<g transform="translate(${x} ${y})"><rect width="50" height="17" rx="8.5" fill="none" stroke="#4A4F5C" stroke-dasharray="3 2"/><text class="m" x="25" y="12" text-anchor="middle" font-size="9" font-weight="700" fill="#4A4F5C" letter-spacing=".8">AI OFF</text></g>`;
const hd=(x,y,n,t,sub,o)=>{o=o||{};const an=o.end?'end':'start';return `<text class="m" x="${x}" y="${y-(o.fs||15)-3}" text-anchor="${an}" font-size="10.5" font-weight="700" fill="#B23B2E">${n}</text><text x="${x}" y="${y}" text-anchor="${an}" font-size="${o.fs||15}" font-weight="700" fill="#161A22" letter-spacing="-.2">${t}</text>`+(sub||[]).map((q,i)=>`<text x="${x}" y="${y+16+i*15}" text-anchor="${an}" font-size="${o.ss||11.5}" fill="#4A4F5C">${q}</text>`).join('')};
function portrait(W,ph,id){
 const R=ph?116:150,cx=ph?W-R-44:W/2+34,cy=ph?276:266,H=ph?622:628;
 return {W,H,cx,cy,R,id,phone:ph,sp:R*.33,nr:ph?3.6:4.2,bw:60,sgap:ph?62:74,sy:ph?62:42,sr:ph?13:15,lr:ph?19:23,l0:W/8,lgap:W/4,ly:cy+R+(ph?74:80),
 post({pol,gate,pb,pen,G,lens}){const ra=G+(ph?16:24);let s='';
  s+=ph?`<text class="m" x="4" y="16" font-size="10.5" font-weight="700" fill="#B23B2E">01</text><text x="24" y="16" font-size="12.5" font-weight="700" fill="#161A22">Public sources</text>`:hd(4,32,'01','Sources',[],{fs:13.5});
  s+=`<text x="${cx-70}" y="${gate[1]-12}" text-anchor="end" font-size="${ph?10.5:11.5}" fill="#4A4F5C"><tspan class="m" font-size="10.5" font-weight="700" fill="#B23B2E">02 </tspan>${ph?'checked at source':'checked against the source'}</text>`;
  s+=`<text x="${pb[0]+18}" y="${pb[1]+1}" font-size="${ph?10.5:11.5}" font-weight="700" fill="#161A22">a person</text><text x="${pb[0]+18}" y="${pb[1]+14}" font-size="${ph?10.5:11.5}" font-weight="700" fill="#161A22">approves</text>`+aiOff(W-52,gate[1]-34-(ph?20:0)+(ph?0:0));
  const a=pol(ra,58),b=pol(ra,ph?-40:-50);
  s+=`<path d="M${a[0].toFixed(1)} ${a[1].toFixed(1)} A${ra} ${ra} 0 0 0 ${b[0].toFixed(1)} ${b[1].toFixed(1)}" fill="none" stroke="#8E2E24" stroke-width="1.2" stroke-dasharray="4 3" marker-end="url(#ah${id})"/><path id="cp${id}" d="M${pol(ra+5,-50).map(v=>v.toFixed(1)).join(' ')} A${ra+5} ${ra+5} 0 0 1 ${pol(ra+5,50).map(v=>v.toFixed(1)).join(' ')}" fill="none"/><text class="m" font-size="9.5" font-weight="700" fill="#8E2E24"><textPath href="#cp${id}" startOffset="50%" text-anchor="middle">corrections from readers</textPath></text>`;
  s+=hd(4,cy+R+(ph?8:6),'03','Knowledge Engine',['one shared record'],{fs:ph?12.5:13.5,ss:ph?10.5:11.5});
  s+=`<text class="m" x="4" y="${lens[0][1]-8}" font-size="10.5" font-weight="700" fill="#B23B2E">04</text>`;
  const uy=H-(ph?70:30);
  if(ph){s+=`<text class="m" x="4" y="${uy-8}" font-size="10.5" font-weight="700" fill="#B23B2E">05</text><text x="24" y="${uy-8}" font-size="12.5" font-weight="700" fill="#161A22">What you can use</text>`;
   D.uses.forEach((u,i)=>{const x=6+i*(W-12)/5+(W-12)/10;s+=icon(u[0],x-8,uy,16,'#161A22')+stat(x+13,uy+2,u[2])+`<text x="${x}" y="${uy+29}" text-anchor="middle" font-size="10" font-weight="600" fill="#161A22">${u[1].replace(' aipolicy','')}</text>`});
   s+=`<rect x="4" y="${uy+52}" width="74" height="9" fill="url(#hx${id})" stroke="#B23B2E" stroke-width=".8"/><text class="m" x="84" y="${uy+60}" font-size="9" font-weight="700" fill="#8E2E24" letter-spacing="1">FIREWALL</text><text x="140" y="${uy+60}" font-size="10.5" fill="#161A22"><tspan font-weight="700">Advisory</tspan> · separate, published only</text>`}
  else{s+=`<text class="m" x="4" y="${uy+4}" font-size="10.5" font-weight="700" fill="#B23B2E">05</text>`;let x=26;D.uses.forEach(u=>{const t=u[1].replace(' aipolicy','');s+=icon(u[0],x,uy-9,15,'#161A22')+`<text x="${x+19}" y="${uy+4}" font-size="10.5" font-weight="600" fill="#161A22">${t}</text>`+stat(x+19+t.length*5.9+6,uy,u[2]);x+=19+t.length*5.9+17});
   s+=`<rect x="${x+2}" y="${uy-16}" width="9" height="30" fill="url(#hx${id})" stroke="#B23B2E" stroke-width=".8"/><text x="${x+19}" y="${uy-2}" font-size="11.5" font-weight="700" fill="#161A22">Advisory</text><text x="${x+19}" y="${uy+11}" font-size="9.5" fill="#4A4F5C">behind a firewall</text>`}
  return s}}}
function landscape(id){
 const W=1260,H=722,cx=590,cy=352,R=262;
 return {W,H,cx,cy,R,id,land:1,sp:88,nr:5,bw:110,sx:204,sgap:84,sr:19,lx:988,lgap:104,lr:31,
 post({pol,gate,pb,pen,G,lens}){const ra=G+22;let s='';
  s+=hd(24,96,'01','Public sources',['free and official only','read once a month'],{fs:17,ss:12.5});
  s+=hd(250,48,'02','One review gate',['checked against the source','a person approves each record'],{fs:17,ss:12.5})+aiOff(250+150,33)+`<path d="M${pb[0]} ${pb[1]-14} V96" stroke="#161A22" fill="none"/>`;
  s+=`<text x="${pen[0]+10}" y="${pen[1]+25}" text-anchor="end" font-size="11" font-weight="600" fill="#8A5A0B">held in review</text>`;
  s+=hd(744,48,'03','Knowledge Engine',['one shared record · every part links to it'],{fs:17,ss:12.5});
  [['Search index','live'],['Records','build'],['Links','build']].forEach((q,i)=>{const x=744+[0,112,190][i];s+=stat(x+4,82,q[1])+`<text x="${x+13}" y="${86}" font-size="11.5" font-weight="600" fill="#161A22">${q[0]}</text>`});
  s+=hd(1022,138,'04','Four arms',[],{fs:17})+`<text x="1114" y="138" font-size="12" fill="#4A4F5C">four lenses, one record</text>`;
  const a=pol(ra,46),b=pol(ra,173);
  s+=`<path d="M${a[0].toFixed(1)} ${a[1].toFixed(1)} A${ra} ${ra} 0 0 1 ${b[0].toFixed(1)} ${b[1].toFixed(1)}" fill="none" stroke="#8E2E24" stroke-width="1.3" stroke-dasharray="5 4" marker-end="url(#ah${id})"/><path id="cp${id}" d="M${pol(ra+15,125).map(v=>v.toFixed(1)).join(' ')} A${ra+15} ${ra+15} 0 0 0 ${pol(ra+15,55).map(v=>v.toFixed(1)).join(' ')}" fill="none"/><text class="m" font-size="10.5" font-weight="700" fill="#8E2E24" letter-spacing=".4"><textPath href="#cp${id}" startOffset="50%" text-anchor="middle">corrections from readers · made in public, with the date</textPath></text>`;
  const ux=800,uy=640;s+=hd(ux,uy-8,'05','What you can use',[],{fs:17});
  D.uses.forEach((u,i)=>{const x=ux+i*92;s+=icon(u[0],x,uy+8,20,'#161A22')+stat(x+27,uy+11,u[2])+`<text x="${x}" y="${uy+48}" font-size="12" font-weight="600" fill="#161A22">${u[1]}</text>`});
  // firewall arc + advisory
  const w1=pol(338,124),w2=pol(338,152),w3=pol(350,152),w4=pol(350,124);
  s+=`<path d="M${w1[0].toFixed(1)} ${w1[1].toFixed(1)} A338 338 0 0 1 ${w2[0].toFixed(1)} ${w2[1].toFixed(1)} L${w3[0].toFixed(1)} ${w3[1].toFixed(1)} A350 350 0 0 0 ${w4[0].toFixed(1)} ${w4[1].toFixed(1)}Z" fill="url(#hx${id})" stroke="#B23B2E"/><path id="fw${id}" d="M${pol(366,153).map(v=>v.toFixed(1)).join(' ')} A366 366 0 0 0 ${pol(366,123).map(v=>v.toFixed(1)).join(' ')}" fill="none"/><text class="m" font-size="10.5" font-weight="700" fill="#8E2E24" letter-spacing="2"><textPath href="#fw${id}" startOffset="50%" text-anchor="middle">FIREWALL</textPath></text>`;
  const m=[210,650];s+=`<circle cx="${m[0]}" cy="${m[1]}" r="27" fill="#FBF8F1" stroke="#7C8290" stroke-dasharray="5 3"/>`+icon('case',m[0]-11,m[1]-11,22,'#161A22')+`<text x="${m[0]-40}" y="${m[1]-2}" text-anchor="end" font-size="17" font-weight="700" fill="#161A22">Advisory</text><text x="${m[0]-40}" y="${m[1]+16}" text-anchor="end" font-size="12" fill="#4A4F5C">separate paid service</text>`;
  s+=`<path d="M${ux-14} ${uy+44} C640 706 420 706 ${m[0]+34} ${m[1]+12}" fill="none" stroke="#4A4F5C" stroke-width="1.2" stroke-dasharray="2 4" marker-end="url(#ag${id})"/><text class="m" x="500" y="${H-6}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#4A4F5C">published records only</text>`;
  return s}}}
boot(phone=>{
 drawB($('#compact'),portrait(phone?358:520,phone,'c'));
 const L=phone?portrait(358,1,'e'):landscape('e');L.ro=$('#ro');const api=drawB($('#expanded'),L);
 $$('[data-node]').forEach(b=>b.onclick=()=>api.pin('n',b.dataset.node));$('#clr').onclick=()=>api.pin();window.__b=api;
});
