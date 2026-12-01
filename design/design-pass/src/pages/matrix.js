(()=>{const M=%%MATRIX%%,{q,qa,esc}=DS,phone=matchMedia('(max-width:760px)');
const VL={present:'Present',partial:'Partly',absent:'Not found',not_applicable:'Not applicable',unclear:'Unclear'};
const mark=v=>v=='present'?'<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.5" fill="#00707B"/></svg>':v=='partial'?'<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="5.8" fill="#FDFBF7" stroke="#B47A12" stroke-width="1.5"/><path d="M8 2.200a5.800 5.800 0 0 0 0 11.600z" fill="#B47A12"/></svg>':v=='absent'?'<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="3.6" fill="none" stroke="#8C8577" stroke-width="1.3"/></svg>':v=='not_applicable'?'<svg viewBox="0 0 16 16"><path d="M4 8h8" stroke="#8C8577" stroke-width="1.5"/></svg>':'<svg viewBox="0 0 16 16"><text x="8" y="12" text-anchor="middle" font-size="11" font-weight="700" fill="#4A4F5C">?</text></svg>';
const cells=Object.values(M.cells).flatMap(o=>Object.values(o));
q('#sum').innerHTML=[[M.laws.length,'laws coded'],[M.provs.length,'provisions per law'],[cells.length,'cells published'],[cells.filter(c=>c.q).length,'with a quotation']].map(x=>`<li><b>${x[0]}</b>${x[1]}</li>`).join('');
q('#legend').innerHTML=Object.keys(VL).map(k=>`<span>${mark(k)}${VL[k]}</span>`).join('')+'<span class="note">Shape carries the answer; colour repeats it.</span>';
q('#mx-foot').textContent='Releases 1 and 2, coded on 1 Dec 2026 from the official texts. "Not found" means the text read on that date contains no such rule; other laws of the same jurisdiction are outside the cell.';
// ---- table
let h='<colgroup><col class="c0">'+M.laws.map(()=>'<col class="cl">').join('')+'</colgroup><thead><tr><th class="corner" scope="col">Provision</th>'+M.laws.map((l,i)=>`<th scope="col"><button type="button" class="colh" data-l="${i}" aria-pressed="false" title="${esc(l.short)} · ${esc(l.jur)}"><span class="num"></span><i>${l.j}</i>${esc(l.ab)}</button></th>`).join('')+'</tr></thead><tbody>';
M.themes.forEach(t=>{h+=`<tr class="theme" data-t="${t[0]}"><th scope="colgroup" colspan="${M.laws.length+1}">${t[1]}</th></tr>`;
 M.provs.filter(p=>p.theme==t[0]).forEach(p=>{h+=`<tr data-p="${p.key}" data-t="${t[0]}"><th scope="row"><button type="button" class="rowh" title="${esc(p.q)}">${esc(p.label)}</button></th>`+M.laws.map((l,i)=>{const c=M.cells[l.key][p.key];return `<td data-l="${i}"><button type="button" class="cellb" data-l="${i}" data-p="${p.key}" aria-label="${esc(l.ab)}, ${esc(p.label)}: ${VL[c.v]}${c.a?', '+esc(c.a):''}">${mark(c.v)}</button></td>`}).join('')+'</tr>'})});
q('#mx').innerHTML=h+'</tbody>';
// ---- compare overlay
let sel=['eu-ai-act','kr-ai-basic-act','us-ca-sb53'].map(k=>M.laws.findIndex(l=>l.key==k));
const wrap=q('#wrap'),stage=q('#stage'),over=q('#over'),diffBox=q('#diff');
const differs=p=>new Set(sel.map(i=>M.cells[M.laws[i].key][p].v)).size>1;
function render(){const on=sel.length>=2;wrap.classList.toggle('cmp',on);wrap.classList.toggle('diffonly',on&&diffBox.checked);
 qa('.colh').forEach(b=>{const k=sel.indexOf(+b.dataset.l);b.setAttribute('aria-pressed',k>=0);b.classList.toggle('off',on&&k<0);q('.num',b).textContent=k>=0?'ABCD'[k]:''});
 qa('#mx td').forEach(td=>td.classList.toggle('off',on&&!sel.includes(+td.dataset.l)));
 let nd=0;qa('#mx tr[data-p]').forEach(tr=>{const d=on&&differs(tr.dataset.p);nd+=d;tr.classList.toggle('diff',d);tr.classList.toggle('same',on&&!d)});
 qa('#mx tr.theme').forEach(tr=>tr.classList.toggle('empty',on&&!qa(`#mx tr.diff[data-t="${tr.dataset.t}"]`).length));
 q('#sel').innerHTML=sel.length?sel.map((i,k)=>`<button type="button" class="lawchip" data-l="${i}" aria-label="Remove ${esc(M.laws[i].ab)} from the comparison"><span class="num">${'ABCD'[k]}</span>${esc(M.laws[i].ab)}</button>`).join('')+(on?`<span><b style="color:var(--ink)">${nd} of ${M.provs.length}</b> provisions differ</span>`:'<span>Pick one more law to compare.</span>'):'<span>No laws chosen.</span>';
 q('#hint').hidden=on;drawOver(on,nd);sheet(on,nd)}
function drawOver(on,nd){if(!on){over.innerHTML='';return}const sb=stage.getBoundingClientRect(),rows=qa('#mx tbody tr').filter(r=>r.offsetParent),first=rows[0].getBoundingClientRect(),last=rows[rows.length-1].getBoundingClientRect();let s='';
 const vr=rows.find(r=>r.dataset.p),cols=sel.map(i=>q(`td[data-l="${i}"]`,vr).getBoundingClientRect()),xs=cols.map(c=>c.left-sb.left+c.width/2),x0=Math.min(...xs),x1=Math.max(...xs),tw=q('#mx').getBoundingClientRect();
 qa('#mx tr.diff').forEach(tr=>{if(!tr.offsetParent)return;const r=tr.getBoundingClientRect(),y=r.top-sb.top;s+=`<rect class="rowdiff" x="${r.left-sb.left}" y="${y+1}" width="${r.width}" height="${r.height-1}"/><line class="span" x1="${x0}" y1="${y+r.height/2}" x2="${x1}" y2="${y+r.height/2}"/>`});
 cols.forEach(c=>{s+=`<rect class="colsel" x="${c.left-sb.left+3}" y="${first.top-sb.top-4}" width="${c.width-6}" height="${last.bottom-first.top+8}" rx="3"/>`});
 // dimension line in the right margin: how many rows differ
 const dx=tw.right-sb.left+14,y0=first.top-sb.top,y1=last.bottom-sb.top;s+=`<line class="span" x1="${dx}" y1="${y0}" x2="${dx}" y2="${y1}"/><line class="span" x1="${dx-4}" y1="${y0}" x2="${dx+4}" y2="${y0}"/><line class="span" x1="${dx-4}" y1="${y1}" x2="${dx+4}" y2="${y1}"/><text class="dimt" transform="translate(${dx+16} ${(y0+y1)/2}) rotate(90)" text-anchor="middle">${nd} OF ${M.provs.length} DIFFER</text>`;
 over.innerHTML=s}
function sheet(on,nd){const box=q('#difflist');q('#diff-h').textContent=on?`Where ${sel.map(i=>M.laws[i].ab).join(', ').replace(/, ([^,]*)$/,' and $1')} differ`:'Where the chosen laws differ';
 if(!on){box.innerHTML='<p class="note">Choose at least two laws in the matrix.</p>';return}
 const ps=M.provs.filter(p=>differs(p.key)),show=box.dataset.all?ps:ps.slice(0,4);
 box.innerHTML=show.map(p=>`<article class="dcard"><div class="dcard__p"><p class="key">${esc(M.themes.find(t=>t[0]==p.theme)[1])}</p><h3>${esc(p.label)}</h3><p>${esc(p.q)}</p></div><div class="dcard__l">${sel.map((i,k)=>{const l=M.laws[i],c=M.cells[l.key][p.key];return `<div class="dcard__c"><h4><span class="num">${'ABCD'[k]}</span>${esc(l.ab)}</h4><p class="v">${mark(c.v)}${VL[c.v]}</p>${c.a?`<p class="a">${esc(c.a)}</p>`:''}<p class="qq">${c.q?'“'+esc(c.q)+'”':esc(c.n||'No such rule found in the text read.')}</p><button type="button" data-l="${i}" data-p="${p.key}" class="open">Read the cell</button></div>`}).join('')}</div></article>`).join('')+(ps.length>show.length?`<button class="tb dmore" type="button" id="dmore">Show all ${ps.length} differing provisions</button>`:'')}
q('#difflist').addEventListener('click',e=>{if(e.target.id=='dmore'){q('#difflist').dataset.all=1;render()}const b=e.target.closest('.open');if(b)openZoom(b,+b.dataset.l,b.dataset.p)});
q('#mx').addEventListener('click',e=>{const c=e.target.closest('.colh');if(c){const i=+c.dataset.l,k=sel.indexOf(i);if(k>=0)sel.splice(k,1);else if(sel.length<4)sel.push(i);render();return}const b=e.target.closest('.cellb');if(b)openZoom(b,+b.dataset.l,b.dataset.p)});
q('#sel').addEventListener('click',e=>{const b=e.target.closest('.lawchip');if(b){sel.splice(sel.indexOf(+b.dataset.l),1);render()}});
q('#clear').onclick=()=>{sel=[];diffBox.checked=false;render()};diffBox.onchange=()=>{render()};
// arrow keys move between cells
q('#mx').addEventListener('keydown',e=>{const b=e.target.closest('.cellb');if(!b||!/^Arrow/.test(e.key))return;e.preventDefault();const rows=qa('#mx tr[data-p]').filter(r=>r.offsetParent),ri=rows.indexOf(b.closest('tr')),l=+b.dataset.l,nr=Math.max(0,Math.min(rows.length-1,ri+(e.key=='ArrowDown'?1:e.key=='ArrowUp'?-1:0))),nl=Math.max(0,Math.min(M.laws.length-1,l+(e.key=='ArrowRight'?1:e.key=='ArrowLeft'?-1:0)));q(`.cellb[data-l="${nl}"]`,rows[nr]).focus()});
// ---- one-cell zoom
const zoom=q('#zoom'),zl=q('#zlead');let zfrom=null,zcell=null;
function lead(){if(zoom.hidden||!zcell){zl.classList.remove('on');return}const c=zcell.getBoundingClientRect(),z=zoom.getBoundingClientRect(),cx=c.left+c.width/2,cy=c.top+c.height/2;
 q('circle',zl).setAttribute('cx',cx);q('circle',zl).setAttribute('cy',cy);const zy=Math.max(z.top+24,Math.min(z.bottom-24,cy));q('path',zl).setAttribute('d',`M${cx+13} ${cy}H${Math.max(cx+13,z.left-26)}L${z.left} ${zy}`);zl.classList.toggle('on',cy>60&&cy<innerHeight)}
function openZoom(from,i,pk){const l=M.laws[i],p=M.provs.find(x=>x.key==pk),c=M.cells[l.key][pk];zfrom=from;zcell=q(`.cellb[data-l="${i}"][data-p="${pk}"]`);
 q('#zoom-k').textContent='Detail · '+l.ab;q('#zoom-h').textContent=p.label;q('#zoom-q').textContent=p.q;
 q('#zoom-v').innerHTML=`<span class="v">${mark(c.v)}${VL[c.v]}</span><span class="a">${esc(c.a||'no article')}</span>`;
 const qe=q('#zoom-quote');qe.hidden=!c.q;qe.innerHTML=c.q?`“<mark>${esc(c.q)}</mark>”<cite>${esc(l.short)} · ${esc(c.a)} · exact words of the official text</cite>`:'';
 q('#zoom-n').textContent=c.n||(c.q?'':'No such rule was found in the text read on the coding date.');
 q('#zoom-c').innerHTML=(c.q?'<li><span class="tick"></span>Quotation found word for word in the cited article (program check)</li>':'')+(c.s=='agree'?'<li><span class="tick"></span>Second coding pass agrees</li>':'')+'<li><span class="tick"></span>Text version: '+esc(l.ver.split(':')[0].slice(0,90))+'</li>';
 q('#zoom-src').href=l.url;
 if(zoom.hidden){zoom.hidden=false;zoom.classList.add('enter');requestAnimationFrame(()=>requestAnimationFrame(()=>zoom.classList.remove('enter')))}
 setTimeout(lead,340);lead();q('#zoom-x').focus({preventScroll:true})}
const closeZoom=()=>{if(zoom.hidden)return;zoom.hidden=true;zl.classList.remove('on');zfrom&&zfrom.focus({preventScroll:true})};
q('#zoom-x').onclick=closeZoom;document.addEventListener('keydown',e=>{if(e.key=='Escape')closeZoom()});
addEventListener('scroll',lead,{passive:true,capture:true});addEventListener('resize',()=>{lead();render()});
if(document.fonts)document.fonts.ready.then(render);render();
window.__mx={openZoom:(lk,pk)=>{const i=M.laws.findIndex(l=>l.key==lk);openZoom(q(`.cellb[data-l="${i}"][data-p="${pk}"]`),i,pk)},setDiff:v=>{diffBox.checked=v;render()}};
})();
