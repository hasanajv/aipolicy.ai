// aipolicy design pass — shared behaviour (prototype). Motion is transform/opacity only; everything is complete at rest.
document.documentElement.classList.add('js');
const DS=(()=>{
 const q=(s,r)=>(r||document).querySelector(s),qa=(s,r)=>[...(r||document).querySelectorAll(s)];
 const rm=matchMedia('(prefers-reduced-motion: reduce)');
 const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 // ---- reveal on scroll
 function reveal(){const els=qa('[data-reveal]');if(rm.matches||!('IntersectionObserver' in window)){els.forEach(e=>e.classList.add('in'));return}
  const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{rootMargin:'0px 0px -8% 0px'});els.forEach(e=>io.observe(e))}
 // ---- tooltip for chart marks (hover + keyboard focus)
 let tip;
 function tips(){tip=document.createElement('div');tip.className='tip';tip.setAttribute('role','status');document.body.appendChild(tip);
  const show=(t,x,y)=>{tip.innerHTML=t.dataset.tip;tip.classList.add('on');const r=tip.getBoundingClientRect();tip.style.left=Math.max(8,Math.min(innerWidth-r.width-8,x+12))+'px';tip.style.top=Math.max(8,y-r.height-12)+'px'};
  document.addEventListener('pointermove',e=>{const t=e.target.closest&&e.target.closest('[data-tip]');if(t)show(t,e.clientX,e.clientY);else tip.classList.remove('on')});
  document.addEventListener('focusin',e=>{const t=e.target.closest&&e.target.closest('[data-tip]');if(t){const r=t.getBoundingClientRect();show(t,r.left+r.width/2,r.top)}});
  document.addEventListener('focusout',()=>tip.classList.remove('on'))}
 // ---- leader lines: connect [data-lead="id"] (the note) to [data-anchor="id"] (the point) inside a container
 function leaders(box){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('class','leaders');svg.setAttribute('aria-hidden','true');box.appendChild(svg);
  const draw=()=>{const b=box.getBoundingClientRect();let s='',nl=0,nr=0;if(getComputedStyle(box).getPropertyValue('--leaders').trim()=='off'){svg.innerHTML='';return}
   qa('[data-lead]',box).forEach(n=>{const a=q('[data-anchor="'+n.dataset.lead+'"]',box);if(!a)return;const r=n.getBoundingClientRect(),t=a.getBoundingClientRect();if(!r.width||!t.width)return;
    const left=r.left<t.left,x1=(left?r.right:r.left)-b.left,y1=r.top-b.top+11,x2=(left?t.left:t.right)-b.left+(left?-2:2),y2=t.top-b.top+Math.min(t.height/2,16);const k=left?nl++:nr++,gx=left?x1+16+k*11:x1-16-k*11;
    s+=`<g data-for="${n.dataset.lead}"><path d="M${x1.toFixed(1)} ${y1.toFixed(1)}H${gx.toFixed(1)}V${y2.toFixed(1)}H${x2.toFixed(1)}"/><circle cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" r="3.5"/></g>`});
   svg.innerHTML=s};
  draw();new ResizeObserver(draw).observe(box);addEventListener('resize',draw);if(document.fonts)document.fonts.ready.then(draw);
  // hover / focus a note: its leader and its anchor light up
  qa('[data-lead]',box).forEach(n=>{const on=v=>{const g=q('g[data-for="'+n.dataset.lead+'"]',svg);g&&g.classList.toggle('hot',v);const a=q('[data-anchor="'+n.dataset.lead+'"]',box);a&&a.classList.toggle('hot',v)};
   n.addEventListener('pointerenter',()=>on(1));n.addEventListener('pointerleave',()=>on(0));n.addEventListener('focusin',()=>on(1));n.addEventListener('focusout',()=>on(0))});
  return draw}
 // ---- figure tabs (Chart / Table / Method): the method is a layer under the chart
 function ftabs(){qa('.ftabs').forEach(tl=>{const fig=tl.closest('.figure'),btns=qa('button',tl);
  const sel=k=>{btns.forEach(b=>{const on=b.dataset.k==k;b.setAttribute('aria-selected',on);b.tabIndex=on?0:-1});
   qa('.layer',fig).forEach(l=>{const on=l.dataset.k==k;if(on&&l.hidden){l.hidden=false;l.classList.add('enter');requestAnimationFrame(()=>requestAnimationFrame(()=>l.classList.remove('enter')))}else if(!on)l.hidden=true})};
  btns.forEach((b,i)=>{b.addEventListener('click',()=>sel(b.dataset.k));b.addEventListener('keydown',e=>{if(e.key=='ArrowRight'||e.key=='ArrowLeft'){const n=btns[(i+(e.key=='ArrowRight'?1:btns.length-1))%btns.length];n.focus();sel(n.dataset.k)}})})})}
 // ---- charts (SVG; text in text inks, colour on marks only; 4px rounded data-ends; 2px surface gaps)
 const C={c1:'#00707B',c2:'#B23B2E',c3:'#B47A12',c4:'#3B66B0',other:'#8C8577',light:'#5FA8AE',grid:'#E6E0D2',ink:'#161A22',muted:'#4A4F5C',sheet:'#FDFBF7'};
 const rbar=(x,y,w,h,r,fill,extra)=>{r=Math.min(r,w/2,h/2);return `<path d="M${x} ${y}h${w-r}a${r} ${r} 0 0 1 ${r} ${r}v${h-2*r}a${r} ${r} 0 0 1 -${r} ${r}h${-(w-r)}z" fill="${fill}" ${extra||''}/>`};
 const rcol=(x,y,w,h,r,fill,extra)=>{r=Math.min(r,w/2,h);return `<path d="M${x} ${y+h}v${-(h-r)}a${r} ${r} 0 0 1 ${r} ${-r}h${w-2*r}a${r} ${r} 0 0 1 ${r} ${r}v${h-r}z" fill="${fill}" ${extra||''}/>`};
 // stacked horizontal bars. rows:[{label,vals:[..]}], series:[{name,color}], opts:{W,labelW,max,ann:[{row,text,key}]}
 function hbars(el,rows,series,o){o=o||{};const W=o.W||720,lw=o.labelW||150,bh=o.bh||16,gap=o.gap||12,top=o.top||6,rw=o.right||40,pw=W-lw-rw,max=o.max||Math.max(...rows.map(r=>r.vals.reduce((a,b)=>a+b,0))),H=top+rows.length*(bh+gap)+(o.axis===false?0:22);
  let s=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label||'Bar chart')}">`;
  const ticks=o.ticks||[0,max];if(o.axis!==false)ticks.forEach(t=>{const x=lw+pw*t/max;s+=`<line x1="${x}" y1="${top-2}" x2="${x}" y2="${H-20}" stroke="${C.grid}"/><text class="ax" x="${x}" y="${H-5}" text-anchor="middle">${t}</text>`});
  rows.forEach((r,i)=>{const y=top+i*(bh+gap);let x=lw,tot=r.vals.reduce((a,b)=>a+b,0);s+=`<text class="ax" x="${lw-10}" y="${y+bh/2+4}" text-anchor="end" style="font-size:${o.fs||12.5}px;fill:${C.ink}">${esc(r.label)}</text>`;
   const last=r.vals.map((v,j)=>v>0?j:-1).filter(j=>j>=0).pop();
   r.vals.forEach((v,j)=>{if(!v)return;const w=pw*v/max,ww=Math.max(2,w-(j==last?0:2));const t=`data-tip="${esc(r.label)} · ${esc(series[j].name)}: &lt;b&gt;${v}&lt;/b&gt;" tabindex="-1"`;s+=j==last?rbar(x,y,ww,bh,4,series[j].color,t):`<rect x="${x}" y="${y}" width="${ww}" height="${bh}" fill="${series[j].color}" ${t}/>`;x+=w});
   if(o.values!==false)s+=`<text class="val" x="${x+7}" y="${y+bh/2+4}">${tot}${r.suffix||''}</text>`});
  s+=`<line x1="${lw}" y1="${top-2}" x2="${lw}" y2="${top+rows.length*(bh+gap)-gap+2}" stroke="${C.ink}"/>`;
  (o.ann||[]).forEach(a=>{const y=top+a.row*(bh+gap)+bh/2,x0=lw+pw*a.at/max+ (a.dx||34),x1=a.x||W-170;s+=`<path d="M${x0} ${y}H${x1-8}" stroke="${C.ink}" fill="none"/><circle cx="${x0}" cy="${y}" r="3" fill="${C.c2}"/><text class="ann-k" x="${x1}" y="${y-6}">${esc(a.key)}</text>`+a.text.map((t,k)=>`<text class="ann" x="${x1}" y="${y+8+k*14}">${esc(t)}</text>`).join('')});
  el.innerHTML=s+'</svg>'}
 // columns over time. data:[{label,v}], opts:{W,H,max,ticks,color,ann}
 function cols(el,data,o){o=o||{};const W=o.W||720,H=o.H||220,l=34,r=12,t=14,b=26,pw=W-l-r,ph=H-t-b,max=o.max||Math.max(...data.map(d=>d.v)),bw=Math.min(24,pw/data.length-4);
  let s=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label||'Column chart')}">`;
  (o.ticks||[0,max]).forEach(v=>{const y=t+ph*(1-v/max);s+=`<line x1="${l}" y1="${y}" x2="${W-r}" y2="${y}" stroke="${v?C.grid:C.ink}"/><text class="ax" x="${l-8}" y="${y+4}" text-anchor="end">${v}</text>`});
  data.forEach((d,i)=>{const cx=l+pw*(i+.5)/data.length,h=ph*d.v/max;if(d.v)s+=rcol(cx-bw/2,t+ph-h,bw,h,4,o.color||C.c1,`data-tip="${esc(d.tip||d.label)}: &lt;b&gt;${d.v}&lt;/b&gt;" tabindex="-1"`);
   if(d.v&&(o.labelAll||d.mark))s+=`<text class="val" x="${cx}" y="${t+ph-h-6}" text-anchor="middle">${d.v}</text>`;
   if(!o.every||i%o.every==0||d.mark)s+=`<text class="ax" x="${cx}" y="${H-8}" text-anchor="middle">${esc(d.label)}</text>`;
   if(d.ann){const y=t+ph-h+10,x1=cx-bw/2-8,tx=o.annX||cx-250;s+=`<path d="M${x1} ${y}H${tx+ (o.annW||190)}" stroke="${C.ink}" fill="none"/><circle cx="${x1}" cy="${y}" r="3" fill="${C.c2}"/><text class="ann-k" x="${tx}" y="${y-22}">${esc(d.ann.key)}</text>`+d.ann.text.map((x,k)=>`<text class="ann" x="${tx}" y="${y-8+k*14}">${esc(x)}</text>`).join('')}});
  el.innerHTML=s+'</svg>'}
 // dot matrix: rows × cols, value 1 filled / 0 ring
 function dots(el,rows,colsL,o){o=o||{};const W=o.W||720,lw=o.labelW||150,top=o.top||46,rh=o.rh||26,pw=W-lw-10,H=top+rows.length*rh+6;
  let s=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label||'Matrix')}">`;
  colsL.forEach((c,j)=>{const x=lw+pw*(j+.5)/colsL.length;c.split('|').forEach((t,k,a)=>s+=`<text class="ax" x="${x}" y="${top-14-(a.length-1-k)*13}" text-anchor="middle" style="font-size:${o.hfs||11}px;font-weight:600;fill:${C.ink}">${esc(t)}</text>`)});
  rows.forEach((r,i)=>{const y=top+i*rh+rh/2;s+=`<line x1="0" y1="${top+i*rh}" x2="${W}" y2="${top+i*rh}" stroke="${C.grid}"/><text class="ax" x="${lw-12}" y="${y+4}" text-anchor="end" style="font-size:12.5px;fill:${C.ink}">${esc(r.label)}</text>`;
   r.vals.forEach((v,j)=>{const x=lw+pw*(j+.5)/colsL.length,t=`data-tip="${esc(r.label)} · ${esc(colsL[j].replace('|',' '))}: &lt;b&gt;${v?(o.yes||'named'):(o.no||'not found')}&lt;/b&gt;" tabindex="-1"`;s+=v?`<circle cx="${x}" cy="${y}" r="6" fill="${C.c1}" ${t}/>`:`<circle cx="${x}" cy="${y}" r="4.5" fill="${C.sheet}" stroke="${C.other}" stroke-width="1.3" ${t}/>`})});
  el.innerHTML=s+'</svg>'}
 // contrast ratio (WCAG 2.x)
 const lum=h=>{const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4));return .2126*c[0]+.7152*c[1]+.0722*c[2]};
 const contrast=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
 function init(){reveal();tips();ftabs();qa('[data-leaders]').forEach(leaders)}
 if(document.readyState!='loading')setTimeout(init,0);else document.addEventListener('DOMContentLoaded',init);
 return {q,qa,esc,rm,hbars,cols,dots,contrast,C,leaders}})();
