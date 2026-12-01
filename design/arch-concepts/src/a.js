// ---------- Concept A: The Assay ----------
const STEPS=[[.10,'Collected','Once a month, every listed public source is read. A new document is picked up.'],
[.31,'Quote matched','The words in the record are found in the source itself.'],
[.37,'Date checked','The date in the record is checked against the source.'],
[.425,'Evidence class','The record says what kind of evidence stands behind it.'],
[.545,'A person approves','Nothing is published until a reviewer signs it off. What fails stays in review.'],
[.72,'One record','Stored once in the Knowledge Engine and linked to related laws, authorities and cases.'],
[.86,'Four arms','The same record feeds Databases, Observatories, Research & Analysis and News.'],
[.955,'Yours to use','Search it, download it, cite it. Found an error? It goes back to checking.']];
const SB=[0,.21,.35,.39,.46,.60,.78,.92,1.01];
function drawA(el,L){
 const P=L.plates,W=L.W,H=L.H,big=L.big;
 const pt=(k,u,v,dz)=>{const p=P[k];return [p.cx+u*p.U-v*p.V,p.cy+(u*p.U+v*p.V)/2-(dz||0)]};
 const pp=a=>a.map(q=>q[0].toFixed(1)+','+q[1].toFixed(1)).join(' ');
 const poly=(a,at)=>`<polygon points="${pp(a)}" ${at}/>`;
 const quad=(k,u0,v0,u1,v1,dz,at)=>poly([pt(k,u0,v0,dz),pt(k,u1,v0,dz),pt(k,u1,v1,dz),pt(k,u0,v1,dz)],at);
 const slab=(k,u0,v0,u1,v1,th,top,l,r,st,dz)=>{dz=dz||0;return poly([pt(k,u0,v1,dz),pt(k,u1,v1,dz),pt(k,u1,v1,dz-th),pt(k,u0,v1,dz-th)],`fill="${l}"`)+poly([pt(k,u1,v1,dz),pt(k,u1,v0,dz),pt(k,u1,v0,dz-th),pt(k,u1,v1,dz-th)],`fill="${r}"`)+quad(k,u0,v0,u1,v1,dz,`fill="${top}" stroke="${st}" stroke-width="1" stroke-linejoin="round"`)};
 const ln=(a,b,at)=>`<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" ${at}/>`;
 const TH=L.th,w=L.way;
 const shadow=k=>quad(k,-1,-1,1,1,-TH-16,'fill="#161A22" opacity=".07"')+quad(k,-.96,-.96,.96,.96,-TH-9,'fill="#161A22" opacity=".06"');
 let s=`<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Diagram: public sources are checked against the source, approved by a person, stored as one shared record and used by four arms. Advisory is separate, behind a firewall.">
<defs><pattern id="hx${L.id}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#F3DAD3"/><line x1="0" y1="0" x2="0" y2="6" stroke="#B23B2E" stroke-width="2.2"/></pattern>
<marker id="ah${L.id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M1 1L9 5L1 9" fill="none" stroke="#8E2E24" stroke-width="1.6"/></marker>
<marker id="ag${L.id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M1 1L9 5L1 9" fill="none" stroke="#4A4F5C" stroke-width="1.6"/></marker></defs>`;
 // chutes between plates (cascade only)
 if(big)for(let k=0;k<3;k++){const a=pt(k,1,-.16,TH*.2),b=pt(k,1,.16,TH*.2),c=pt(k+1,-1,.16),d=pt(k+1,-1,-.16);s+=poly([a,b,c,d],'fill="#E9E3D5" stroke="#BDB5A2" stroke-width="1"')}
 else s+=ln(pt(0,1,1),pt(3,-1,-1),'stroke="#BDB5A2" stroke-dasharray="2 5" stroke-width="1.2"');
 // ---- plate 4 first? no: paint back to front = top plate first for cascade, but stack overlaps need lower plates first
 const order=[3,2,1,0];
 const plate=[];
 // P1 sources
 {let g=shadow(0)+slab(0,-1,-1,1,1,TH,'#FDFBF7','#E3DCCC','#D2CAB7','#B9B19E');
  w.src.forEach((q,i)=>{for(let j=0;j<3;j++)g+=quad(0,q[1]-.17,q[2]-.13,q[1]+.17,q[2]+.13,j*2.2+1,`fill="${j==2?'#fff':'#F1EDE3'}" stroke="#7C8290" stroke-width=".9" stroke-linejoin="round"`);
   g+=ln(pt(0,q[1]-.1,q[2]-.05,5.4),pt(0,q[1]+.1,q[2]-.05,5.4),'stroke="#9AA0AC" stroke-width="1"')+ln(pt(0,q[1]-.1,q[2]+.03,5.4),pt(0,q[1]+.04,q[2]+.03,5.4),'stroke="#9AA0AC" stroke-width="1"')});
  plate[0]=g}
 // P2 assay
 {let g=shadow(1)+slab(1,-1,-1,1,1,TH,'#FFFFFF','#E6E0D2','#D6CEBC','#B9B19E');
  const [sa,sb]=w.scanAB,[ga,gb]=w.gateAB,hs=L.hs;
  g+=poly([pt(1,sa[0],sa[1]),pt(1,sb[0],sb[1]),pt(1,sb[0]+w.dir[0]*.2,sb[1]+w.dir[1]*.2),pt(1,sa[0]+w.dir[0]*.2,sa[1]+w.dir[1]*.2)],'fill="#E4EEEE" stroke="#2F5D62" stroke-width=".8" stroke-dasharray="2 3"');
  g+=quad(1,w.trayR[0],w.trayR[1],w.trayR[2],w.trayR[3],0,'fill="#FBF3E0" stroke="#8A5A0B" stroke-width="1" stroke-dasharray="3 3"');
  plate[1]=g;
  // scanner + gate drawn above tokens (portals)
  const A=pt(1,sa[0],sa[1]),B=pt(1,sb[0],sb[1]),A2=pt(1,sa[0],sa[1],hs),B2=pt(1,sb[0],sb[1],hs);
  L.portal=ln(A,A2,'stroke="#2F5D62" stroke-width="2.4" stroke-linecap="round"')+ln(B,B2,'stroke="#2F5D62" stroke-width="2.4" stroke-linecap="round"')+ln(A2,B2,'stroke="#2F5D62" stroke-width="3.4" stroke-linecap="round"')+
   `<g class="scanl" style="opacity:0">${poly([A,B,B2,A2],'fill="#2F5D62" opacity=".13"')}<g class="scanm">${ln(A2,B2,'stroke="#3E8A91" stroke-width="2"')}</g></g>`;
  const G=pt(1,ga[0],ga[1]),Gb=pt(1,gb[0],gb[1]),G2=pt(1,ga[0],ga[1],hs*.8),Gb2=pt(1,gb[0],gb[1],hs*.8);
  L.portal+=ln(G,G2,'stroke="#161A22" stroke-width="2.4" stroke-linecap="round"')+ln(Gb,Gb2,'stroke="#161A22" stroke-width="2.4" stroke-linecap="round"')+ln(G2,Gb2,'stroke="#B23B2E" stroke-width="4" stroke-linecap="round"')+
   `<circle cx="${G2[0]}" cy="${G2[1]}" r="3.6" fill="#fff" stroke="#161A22" stroke-width="1.4"/><circle class="lampok" cx="${G2[0]}" cy="${G2[1]}" r="3.6" fill="#3E8A91" style="opacity:0"/><circle class="lampno" cx="${G2[0]}" cy="${G2[1]}" r="3.6" fill="#D49A1F" style="opacity:0"/>`;
  const pe=pt(1,w.person[0],w.person[1]);L.pe=pe;
  L.portal+=`<ellipse cx="${pe[0]}" cy="${pe[1]}" rx="9" ry="3.6" fill="#161A22" opacity=".14"/><g transform="translate(${pe[0]-9} ${pe[1]-24})"><circle cx="9" cy="5" r="4.2" fill="#161A22"/><path d="M1.5 24v-6a7.5 7.5 0 0 1 15 0v6z" fill="#161A22"/></g>`}
 // P3 record
 {let g=shadow(2)+slab(2,-1,-1,1,1,TH,'#161A22','#090B10','#262C3A','#090B10');
  for(let i=-3;i<=3;i++){const c=i/4+.0;g+=ln(pt(2,c,-.94),pt(2,c,.94),'stroke="#fff" stroke-opacity=".07"')+ln(pt(2,-.94,c),pt(2,.94,c),'stroke="#fff" stroke-opacity=".07"')}
  const cube=(u,v,c,l,r)=>slab(2,u-.085,v-.085,u+.085,v+.085,6,c,l,r,'none',6);
  L.links.forEach(([a,b])=>{g+=ln(pt(2,...L.tiles[a],1),pt(2,...L.tiles[b],1),'stroke="#E8785A" stroke-width="1.3" stroke-opacity=".8"')});
  L.tiles.forEach((t,i)=>{g+=i<L.nred?cube(t[0],t[1],'#E8785A','#8E2E24','#B94F36'):cube(t[0],t[1],'#59627A','#2B3040','#3D4458')});
  plate[2]=g}
 // P4 arms
 {let g=shadow(3);const q=[[-1,-1,-.05,-.05],[.05,-1,1,-.05],[-1,.05,-.05,1],[.05,.05,1,1]];
  const dk=(c,f)=>'#'+[1,3,5].map(i=>Math.round(parseInt(c.slice(i,i+2),16)*f).toString(16).padStart(2,'0')).join('');
  D.arms.forEach((a,i)=>{const r=q[i];g+=slab(3,r[0],r[1],r[2],r[3],TH+2,a.c,dk(a.c,.55),dk(a.c,.75),dk(a.c,.55));
   const c=pt(3,(r[0]+r[2])/2,(r[1]+r[3])/2),sc=P[3].U/150;
   g+=`<g transform="matrix(${1.5*sc} ${.75*sc} ${-1.5*sc} ${.75*sc} ${c[0]} ${c[1]})"><g transform="translate(-12 -12)" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${IC[a.ic]}"/></g></g>`;
   g+=quad(3,r[0],r[1],r[2],r[3],0,`class="qg" fill="#fff" style="opacity:0"`)});
  plate[3]=g}
 s+=L.pre||'';
 // paint order: stack = bottom plate first; cascade also right-to-left is fine (no overlap)
 const tokensHTML=()=>{let t='';const p1=P[1];const sh=[[-.15,-.11],[.15,-.11],[.15,.11],[-.15,.11]].map(([u,v])=>[u*p1.U-v*p1.V,(u*p1.U+v*p1.V)/2]);
  const cu=(()=>{const a=.085,U=P[2].U,V=P[2].V,f=(u,v,z)=>[(u*U-v*V).toFixed(1),((u*U+v*V)/2-z).toFixed(1)].join(',');return `<polygon points="${f(-a,a,6)} ${f(a,a,6)} ${f(a,a,0)} ${f(-a,a,0)}" fill="#8E2E24"/><polygon points="${f(a,a,6)} ${f(a,-a,6)} ${f(a,-a,0)} ${f(a,a,0)}" fill="#B94F36"/><polygon points="${f(-a,-a,6)} ${f(a,-a,6)} ${f(a,a,6)} ${f(-a,a,6)}" fill="#E8785A"/>`})();
  for(let i=0;i<5;i++){t+=`<g class="tk" data-i="${i}" style="opacity:0">${i==0?`<ellipse class="halo" rx="${p1.U*.34}" ry="${p1.U*.17}" fill="none" stroke="#B23B2E" stroke-width="1.6" stroke-dasharray="3 3"/>`:''}
   <g class="sh"><polygon points="${pp(sh)}" fill="#fff" stroke="#161A22" stroke-width="1.2" stroke-linejoin="round"/><line x1="${sh[0][0]*.55}" y1="${sh[0][1]*.55-1}" x2="${sh[1][0]*.5}" y2="${sh[1][1]*.5+2}" stroke="#9AA0AC"/>
   <circle class="t1" cx="${-p1.U*.07}" cy="1.5" r="2.6" fill="#3E8A91" style="opacity:0"/><circle class="t2" cx="0" cy="${p1.U*.035+1.5}" r="2.6" fill="#3E8A91" style="opacity:0"/><circle class="t3" cx="${p1.U*.07}" cy="1.5" r="2.6" fill="#D49A1F" style="opacity:0"/>
   <g class="seal" style="opacity:0"><circle cy="-1" r="${p1.U*.085+2}" fill="#B23B2E"/><path d="M-3 -1l2 2.2 4-4.4" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/></g>
   <g class="hold" style="opacity:0"><polygon points="${pp(sh)}" fill="#FBF3E0" stroke="#8A5A0B" stroke-width="1.3" stroke-dasharray="3 2"/></g></g>
   <g class="cu" style="opacity:0">${cu}</g></g>`}
  D.arms.forEach((a,j)=>t+=`<circle class="bm" data-j="${j}" r="${big?4.2:3.6}" fill="${a.c}" stroke="#fff" stroke-width="1.3" style="opacity:0"/>`);return t};
 // stack: paint 3,2,1,0 with tokens above everything except portals. For simplicity tokens are top layer; plates in order.
 s+=plate[3]+plate[2]+plate[1]+plate[0]+`<g class="tks">${tokensHTML()}</g>`+L.portal+(L.post||'')+'</svg>';
 el.innerHTML=s;
 // ---- animation
 const tk=$$('.tk',el),bm=$$('.bm',el),qg=$$('.qg',el),scanl=$('.scanl',el),scanm=$('.scanm',el),lok=$('.lampok',el),lno=$('.lampno',el),act=$$('.act',el);
 const path=(arr,t)=>{const n=arr.length-1,x=clamp(t,0,.9999)*n,i=Math.floor(x),A=pt(arr[i][0],arr[i][1],arr[i][2],arr[i][0]==2?1:3),B=pt(arr[i+1][0],arr[i+1][1],arr[i+1][2],arr[i+1][0]==2?1:3),e=ease(x-i);return [lerp(A[0],B[0],e),lerp(A[1],B[1],e)]};
 const o=(n,v)=>{n.style.opacity=v.toFixed(3)};
 return T=>{let scan=0,ok=0,no=0;
  tk.forEach((g,i)=>{const f=(T+i*.2)%1,held=i==3;let p;
   if(f<.21)p=path([w.src[i],w.src[i],w.exit1,w.in2],seg(f,0,.21));
   else if(f<.29)p=path([w.in2,w.scan],seg(f,.21,.29));
   else if(f<.42)p=path([w.scan,w.scan],0);
   else if(f<.50)p=path([w.scan,w.gate],seg(f,.42,.50));
   else if(held)p=path([w.gate,w.gate,w.tray],seg(f,.50,.66));
   else if(f<.57)p=path([w.gate,w.gate],0);
   else if(f<.75)p=path([w.gate,w.exit2,w.in3,w.slot[i]],seg(f,.57,.75));
   else p=path([w.slot[i],w.slot[i]],0);
   g.style.transform=`translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`;
   o(g,Math.min(seg(f,0,.04),held?1-seg(f,.86,.96):1-seg(f,.975,1)));
   const q=n=>$(n,g);o(q('.t1'),seg(f,.30,.32));o(q('.t2'),seg(f,.36,.38));o(q('.t3'),seg(f,.40,.42));
   o(q('.seal'),held?0:seg(f,.53,.55));o(q('.hold'),held?seg(f,.52,.55):0);
   o(q('.sh'),1-seg(f,.64,.68));o(q('.cu'),seg(f,.64,.68));
   if(f>.29&&f<.42)scan=1;if(!held&&f>.53&&f<.60)ok=1;if(held&&f>.52&&f<.62)no=1;
  });
  o(scanl,scan);scanm.style.transform=`translateY(${(L.hs*(.5-.5*Math.cos(T*Math.PI*2*18))).toFixed(1)}px)`;o(lok,ok);o(lno,no);
  const f=T%1,b=seg(f,.76,.92);
  bm.forEach((c,j)=>{const p=path([w.slot[0],w.exit3,w.in4,w.quad[j]],b);c.style.transform=`translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`;o(c,Math.min(seg(f,.76,.78),1-seg(f,.95,.99)))});
  qg.forEach(c=>o(c,.32*Math.sin(Math.PI*seg(f,.9,.99))));
  const layer=f<.21?0:f<.58?1:f<.76?2:f<.92?3:4;act.forEach(a=>o(a,+a.dataset.k==layer?1:0));
  if(L.onT)L.onT(f)}
}
// callout: number, name, sub lines
function co(x,y,n,name,subs,k,o){o=o||{};const an=o.end?'end':'start',fs=o.fs||14.5,ss=o.ss||11.5;
 return `<circle class="act" data-k="${k}" cx="${o.end?x+9:x-9}" cy="${y-fs-7}" r="3" fill="#B23B2E" style="opacity:0"/><text class="m" x="${x}" y="${y-fs-3}" text-anchor="${an}" font-size="10.5" font-weight="700" fill="#B23B2E" letter-spacing=".5">${n}</text><text x="${x}" y="${y}" text-anchor="${an}" font-size="${fs}" font-weight="700" fill="#161A22" letter-spacing="-.2">${name}</text>`+subs.map((t,i)=>`<text x="${x}" y="${y+ss+5+i*(ss+3.5)}" text-anchor="${an}" font-size="${ss}" fill="#4A4F5C">${t}</text>`).join('')}
const aiOff=(x,y)=>`<g transform="translate(${x} ${y})"><rect width="50" height="17" rx="8.5" fill="none" stroke="#4A4F5C" stroke-dasharray="3 2"/><text class="m" x="25" y="12" text-anchor="middle" font-size="9" font-weight="700" fill="#4A4F5C" letter-spacing=".8">AI OFF</text></g>`;
function stackLayout(W,phone,id){
 const U=phone?54:62,cx=phone?114:160,sp=phone?112:130,y0=phone?62:74,lx=phone?238:330,fs=phone?13:14.5,ss=phone?10.5:11.5,H=phone?640:630;
 const P=[0,1,2,3].map(i=>({cx,cy:y0+i*sp,U,V:U}));
 const L={id,W,H,plates:P,th:phone?10:12,hs:phone?24:30,nred:5,
  tiles:[[-.5,-.5],[0,-.5],[-.5,0],[.5,-.25],[0,.25],[-.75,.5],[.25,.75],[.75,.25],[-.25,-.75]],links:[[0,1],[0,2],[1,3],[2,4],[3,4]],
  way:{src:[[0,-.55,-.5],[0,.15,-.6],[0,-.6,.15],[0,.55,-.1],[0,-.05,.3]],exit1:[0,.84,.84],in2:[1,-.55,-.55],scan:[1,-.1,-.1],gate:[1,.62,.62],tray:[1,.62,-.62],exit2:[1,.8,.8],in3:[2,-.55,-.55],
   slot:[[2,.5,.5],[2,-.25,.5],[2,.25,-.25],[2,0,0],[2,.5,0]],exit3:[2,.84,.84],in4:[3,-.5,-.5],quad:[[3,-.52,-.52],[3,.52,-.52],[3,-.52,.52],[3,.52,.52]],
   scanAB:[[.38,-.58],[-.58,.38]],gateAB:[[1,.24],[.24,1]],dir:[.14,.14],trayR:[.36,-.9,.9,-.36],person:[.98,-.1]}};
 const c=i=>P[i].cy,lead=i=>`<line x1="${cx+2*U+3}" y1="${c(i)}" x2="${lx-14}" y2="${c(i)}" stroke="#161A22" stroke-width="1"/><circle cx="${cx+2*U+3}" cy="${c(i)}" r="2" fill="#161A22"/>`;
 let s='';
 s+=lead(0)+co(lx,c(0)+2,'01','Public sources',[phone?'free, official':'free and official only'],0,{fs,ss});
 s+=lead(1)+co(lx,c(1)-8,'02','Checked',['against the source','a person approves'],1,{fs,ss})+aiOff(lx,c(1)+ss*2+10);
 s+=lead(2)+co(lx,c(2)+2,'03',phone?'One record':'One shared record',['Knowledge Engine'],2,{fs,ss});
 s+=lead(3)+co(lx,c(3)-22,'04','Four arms',[],3,{fs,ss});
 D.arms.forEach((a,i)=>{const y=c(3)-6+i*(phone?16:17);s+=`<rect x="${lx}" y="${y-8}" width="9" height="9" rx="2" fill="${a.c}"/><text x="${lx+14}" y="${y}" font-size="${phone?11:11.5}" font-weight="600" fill="#161A22">${phone&&i>1?a.name.split(' ')[0]:a.name}</text>`+stat(phone?W-8:W-9,y-3.5,a.st)});
 // use row
 const uy=c(3)+U+(phone?28:34),cw=phone?(W-12)/5:63,ux=phone?6:14;
 s+=`<text class="m" x="${ux+4}" y="${uy}" font-size="10.5" font-weight="700" fill="#B23B2E" letter-spacing=".5">05</text><text x="${ux+24}" y="${uy}" font-size="${phone?13:13.5}" font-weight="700" fill="#161A22">What you can use</text><circle class="act" data-k="4" cx="${ux-3}" cy="${uy-4}" r="3" fill="#B23B2E" style="opacity:0"/>`;
 D.uses.forEach((u,i)=>{const x=ux+i*cw+cw/2;s+=icon(u[0],x-9,uy+10,18,'#161A22')+`<text x="${x}" y="${uy+43}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#161A22">${u[1].replace(' aipolicy','')}</text>`+stat(x+14,uy+12,u[2])});
 // advisory + firewall
 if(phone){const y=uy+76;s+=`<rect x="6" y="${y}" width="${W-12}" height="9" fill="url(#hx${id})" stroke="#B23B2E" stroke-width=".8"/><rect x="${W/2-40}" y="${y-5}" width="80" height="19" rx="3" fill="#F6F3EC" stroke="#B23B2E"/><text class="m" x="${W/2}" y="${y+8.5}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#8E2E24" letter-spacing="1.4">FIREWALL</text>
  <rect x="6" y="${y+24}" width="${W-12}" height="42" rx="6" fill="none" stroke="#7C8290" stroke-dasharray="4 3"/>${icon('case',18,y+35,20,'#161A22')}<text x="48" y="${y+43}" font-size="13" font-weight="700" fill="#161A22">Advisory</text><text x="48" y="${y+57}" font-size="10.5" fill="#4A4F5C">separate paid service · sees published records only</text>`}
 else{const y=uy-14,x=ux+5*cw+26;s+=`<rect x="${x}" y="${y}" width="10" height="72" fill="url(#hx${id})" stroke="#B23B2E" stroke-width=".8"/><text class="m" transform="translate(${x-5} ${y+36}) rotate(-90)" text-anchor="middle" font-size="8.5" font-weight="700" fill="#8E2E24" letter-spacing="1.4">FIREWALL</text>
  <rect x="${x+22}" y="${y+4}" width="${W-x-24}" height="64" rx="6" fill="none" stroke="#7C8290" stroke-dasharray="4 3"/>${icon('case',x+32,y+13,18,'#161A22')}<text x="${x+32}" y="${y+47}" font-size="13" font-weight="700" fill="#161A22">Advisory</text><text x="${x+32}" y="${y+60}" font-size="10" fill="#4A4F5C">separate service</text>`}
 // corrections loop
 const D2=[cx-2*U,c(1)];
 s+=`<path d="M${phone?5:9} ${uy+2} V${D2[1]+22} Q${phone?5:9} ${D2[1]+5} ${D2[0]-3} ${D2[1]+2}" fill="none" stroke="#8E2E24" stroke-width="1.2" stroke-dasharray="4 3" marker-end="url(#ah${id})"/>`+(phone?`<text class="m" x="14" y="${uy+60}" font-size="9.5" font-weight="700" fill="#8E2E24">↑ corrections from readers go back to checking</text>`:`<text class="m" transform="translate(20 ${c(2)+U+18}) rotate(-90)" font-size="9.5" font-weight="700" fill="#8E2E24" letter-spacing=".3">corrections from readers</text>`);
 L.post=s;return L}
function cascadeLayout(id){
 const U=104,V=84,x0=200,y0=120,dx=278,dy=163,W=1260,H=782;
 const P=[0,1,2,3].map(i=>({cx:x0+i*dx,cy:y0+i*dy,U,V}));
 const L={id,W,H,big:1,plates:P,th:14,hs:38,nred:6,
  tiles:[[-.5,-.5],[0,-.5],[-.5,0],[.5,-.25],[0,.25],[-.75,.5],[.25,.75],[.75,.5],[-.25,-.75],[.5,-.75],[-.75,-.25]],links:[[0,1],[0,2],[1,3],[2,4],[3,4],[4,5]],
  way:{src:[[0,-.6,-.55],[0,-.05,-.6],[0,-.62,.1],[0,.35,-.1],[0,-.1,.5]],exit1:[0,1,0],in2:[1,-1,0],scan:[1,-.42,0],gate:[1,.5,0],tray:[1,.5,-.66],exit2:[1,1,0],in3:[2,-1,0],
   slot:[[2,.5,.25],[2,-.25,.5],[2,.25,-.25],[2,0,0],[2,.5,0]],exit3:[2,1,0],in4:[3,-1,0],quad:[[3,-.52,-.52],[3,.52,-.52],[3,-.52,.52],[3,.52,.52]],
   scanAB:[[-.52,-.6],[-.52,.6]],gateAB:[[.62,-.34],[.62,.34]],dir:[.2,0],trayR:[.2,-.94,.84,-.44],person:[.72,.66]}};
 const pt=(k,u,v)=>[P[k].cx+u*U-v*V,P[k].cy+(u*U+v*V)/2];
 const tag=(a,b,t,end)=>`<path d="M${a[0]} ${a[1]} L${b[0]} ${b[1]} h${end?-8:8}" fill="none" stroke="#161A22" stroke-width="1"/><circle cx="${a[0]}" cy="${a[1]}" r="2" fill="#161A22"/><text x="${b[0]+(end?-12:12)}" y="${b[1]+4}" text-anchor="${end?'end':'start'}" font-size="12" font-weight="600" fill="#161A22">${t}</text>`;
 let s='';
 // P1 callout (below-left... use upper right of plate edge)
 const B=i=>pt(i,1,-1),A=i=>pt(i,-1,-1),Dp=i=>pt(i,-1,1),C=i=>pt(i,1,1);
 s+=co(A(0)[0]+118,A(0)[1]+22,'01','Public sources',['free and official only'],0,{fs:17,ss:12.5});
 D.sources.forEach((q,i)=>{const x=452,y=50+i*21;s+=icon(q[0],x,y-13,16,'#4A4F5C',1.6)+`<text x="${x+22}" y="${y}" font-size="12" fill="#3A3F4B">${q[1]}</text>`});
 s+=`<text class="m" x="452" y="26" font-size="10" font-weight="700" fill="#4A4F5C" letter-spacing=".8">READ ONCE A MONTH</text>`;
 s+=co(A(1)[0]+122,A(1)[1]+20,'02','Checked against the source',['quote matched · date checked · evidence class'],1,{fs:17,ss:12.5})+aiOff(A(1)[0]+122+250,A(1)[1]+5);
 s+=tag(pt(1,.84,-.9),[pt(1,.84,-.9)[0]+34,pt(1,.84,-.9)[1]-8],'held in review');
 {const q=pt(1,.72,.66);s+=`<path d="M${q[0]-2} ${q[1]+6} L${q[0]-14} ${q[1]+62}" fill="none" stroke="#161A22"/><circle cx="${q[0]-2}" cy="${q[1]+6}" r="2" fill="#161A22"/><text x="${q[0]-16}" y="${q[1]+78}" text-anchor="middle" font-size="12" font-weight="600" fill="#161A22">Review gate: a person approves</text>`}
 s+=co(A(2)[0]+122,A(2)[1]+20,'03','One shared record',['the Knowledge Engine'],2,{fs:17,ss:12.5});
 [['Search index','live'],['Records','build'],['Links','build']].forEach((q,i)=>{const x=A(2)[0]+122+[0,106,184][i],y=A(2)[1]+58;s+=stat(x+4,y-4,q[1])+`<text x="${x+13}" y="${y}" font-size="11.5" font-weight="600" fill="#161A22">${q[0]}</text>`});
 s+=co(1250,A(3)[1]-90,'04','Four arms',[],3,{fs:17,ss:12.5,end:1});
 D.arms.forEach((a,i)=>{const y=A(3)[1]-68+i*19;s+=`<text x="1224" y="${y}" text-anchor="end" font-size="12.5" font-weight="600" fill="#161A22">${a.name} <tspan fill="#4A4F5C" font-weight="400">· ${a.n} ${a.u}</tspan></text><rect x="1230" y="${y-9}" width="10" height="10" rx="2" fill="${a.c}"/>`+stat(1250,y-4,a.st)});
 // use row, below-left of P4
 const uy=H-70,ux=600;
 s+=`<circle class="act" data-k="4" cx="${ux-9}" cy="${uy-25}" r="3" fill="#B23B2E" style="opacity:0"/><text class="m" x="${ux}" y="${uy-21}" font-size="10.5" font-weight="700" fill="#B23B2E">05</text><text x="${ux+24}" y="${uy-20}" font-size="17" font-weight="700" fill="#161A22" letter-spacing="-.2">What you can use</text>`;
 D.uses.forEach((u,i)=>{const x=ux+i*76;s+=`<rect x="${x}" y="${uy-6}" width="66" height="62" rx="8" fill="#fff" stroke="#CFC8B8"/>`+icon(u[0],x+23,uy+3,20,'#161A22')+`<text x="${x+33}" y="${uy+42}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#161A22">${u[1].replace(' aipolicy','')}</text>`+stat(x+56,uy+4,u[2])});
 s+=`<path d="M900 644 L886 ${uy-12}" fill="none" stroke="#4A4F5C" stroke-width="1.2" stroke-dasharray="2 4" marker-end="url(#ag${id})"/>`;
 // corrections
 const e=pt(1,-.7,1);s+=`<path d="M${ux+16} ${uy-46} C${ux-120} ${uy-60} ${e[0]+6} ${e[1]+220} ${e[0]+2} ${e[1]+22}" fill="none" stroke="#8E2E24" stroke-width="1.3" stroke-dasharray="5 4" marker-end="url(#ah${id})"/><text class="m" x="${e[0]+110}" y="${e[1]+218}" font-size="10.5" font-weight="700" fill="#8E2E24">corrections from readers</text><text x="${e[0]+110}" y="${e[1]+233}" font-size="11" fill="#4A4F5C">made in public, with the date</text>`;
 // firewall wall + advisory
 const wx=250,wy=596,wl=230,wh=58;
 let pre=`<polygon points="${wx},${wy} ${wx+wl},${wy+wl/2} ${wx+wl},${wy+wl/2-wh} ${wx},${wy-wh}" fill="url(#hx${id})" stroke="#B23B2E" stroke-width="1"/><polygon points="${wx},${wy-wh} ${wx+wl},${wy+wl/2-wh} ${wx+wl+12},${wy+wl/2-wh-6} ${wx+12},${wy-wh-6}" fill="#F3DAD3" stroke="#B23B2E" stroke-width="1"/><polygon points="${wx+wl},${wy+wl/2} ${wx+wl+12},${wy+wl/2-6} ${wx+wl+12},${wy+wl/2-wh-6} ${wx+wl},${wy+wl/2-wh}" fill="#D9A79D" stroke="#B23B2E" stroke-width="1"/>
 <g transform="matrix(1 .5 0 1 ${wx+62} ${wy-wh+52})"><rect x="-8" y="-13" width="100" height="19" rx="3" fill="#F6F3EC" stroke="#B23B2E"/><text class="m" x="42" y="1" text-anchor="middle" font-size="10.5" font-weight="700" fill="#8E2E24" letter-spacing="1.8">FIREWALL</text></g>`;
 const ap={cx:128,cy:676,U:60,V:50},aq=(u,v,z)=>[(ap.cx+u*ap.U-v*ap.V).toFixed(1),(ap.cy+(u*ap.U+v*ap.V)/2-(z||0)).toFixed(1)].join(',');
 pre+=`<polygon points="${aq(-1,1)} ${aq(1,1)} ${aq(1,1,-10)} ${aq(-1,1,-10)}" fill="#E3DCCC"/><polygon points="${aq(1,1)} ${aq(1,-1)} ${aq(1,-1,-10)} ${aq(1,1,-10)}" fill="#D2CAB7"/><polygon points="${aq(-1,-1)} ${aq(1,-1)} ${aq(1,1)} ${aq(-1,1)}" fill="#FBF8F1" stroke="#7C8290" stroke-dasharray="5 3"/>`+icon('case',ap.cx-11,ap.cy-12,22,'#161A22');
 s+=`<text x="24" y="${ap.cy-78}" font-size="17" font-weight="700" fill="#161A22" letter-spacing="-.2">Advisory</text><text x="24" y="${ap.cy-61}" font-size="12" fill="#4A4F5C">separate paid service</text>`+stat(110,ap.cy-83,'live',0,1);
 s+=`<path d="M${ux-10} ${uy+34} C${ux-60} ${uy+48} ${wx+wl+30} ${uy+56} ${ap.cx+96} ${ap.cy+34}" fill="none" stroke="#4A4F5C" stroke-width="1.2" stroke-dasharray="2 4" marker-end="url(#ag${id})"/><text class="m" x="${wx+wl-6}" y="${H-6}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#4A4F5C">published records only</text>`;
 L.pre=pre;L.post=s;return L}
boot(phone=>{
 const c=drawA($('#compact'),stackLayout(phone?358:520,phone,'c'));CLK.subs.push(c);
 const L=phone?stackLayout(358,1,'e'):cascadeLayout('e');
 const fn=$('#fn'),ft=$('#ft'),fx=$('#fx'),fr=$('#fr');let cur=-1;
 L.onT=f=>{let i=0;while(f>=SB[i+1])i++;if(i!=cur){cur=i;fn.textContent=String(i+1).padStart(2,'0')+' / 08';ft.textContent=STEPS[i][1];fx.textContent=STEPS[i][2];if(document.activeElement!=fr)fr.value=i+1}};
 CLK.subs.push(drawA($('#expanded'),L));
 const go=i=>{i=clamp(i,1,8);CLK.pause();fx.setAttribute('aria-live','polite');fr.value=i;CLK.seek(STEPS[i-1][0])};
 fr.oninput=()=>go(+fr.value);$('#fprev').onclick=()=>go(cur);$('#fnext').onclick=()=>go(cur+2);
});
