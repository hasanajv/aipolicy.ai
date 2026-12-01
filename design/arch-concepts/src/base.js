const RM=matchMedia('(prefers-reduced-motion: reduce)'),PHONE=matchMedia('(max-width: 760px)');
const $=(s,r)=>(r||document).querySelector(s),$$=(s,r)=>[...(r||document).querySelectorAll(s)];
const IC={doc:'M6 3h8l4 4v14H6z M14 3v4h4 M9 12h6 M9 16h6',bank:'M4 10l8-5 8 5 M5.5 10v8 M10 10v8 M14 10v8 M18.5 10v8 M3 20h18',table:'M4 5h16v14H4z M4 10h16 M4 15h16 M10 5v14',chip:'M8 8h8v8H8z M10 4v4 M14 4v4 M10 16v4 M14 16v4 M4 10h4 M4 14h4 M16 10h4 M16 14h4',book:'M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z M5 18a2 2 0 0 1 2-2h12 M9 8h6',search:'M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14z M16 16l4.5 4.5',download:'M12 4v11 M7 11l5 5 5-5 M5 20h14',quote:'M6 8h4v4c0 2-1 3.5-3 4 M14 8h4v4c0 2-1 3.5-3 4',bell:'M6 17v-6a6 6 0 0 1 12 0v6l1.5 2h-15z M10 21.5h4',chat:'M4 5h16v11H10l-4 4v-4H4z M8 9h8 M8 12h5',eye:'M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z M12 9.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5z',bars:'M4 20h16 M7 20v-7 M12 20V6 M17 20V10',news:'M4 5h13v14H6a2 2 0 0 1-2-2z M17 9h3v8a2 2 0 0 1-2 2 M7 9h7 M7 12h7 M7 15h4',db:'M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3z M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6 M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6',person:'M12 4a3.5 3.5 0 1 0 0 7a3.5 3.5 0 0 0 0-7z M5 21c0-4 3-7 7-7s7 3 7 7',shield:'M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z M9 12l2.2 2.2L15 10',case:'M4 8h16v11H4z M9 8V5h6v3 M4 13h16',check:'M5 12l4.5 4.5L19 7',lock:'M6 11h12v9H6z M8.5 11V8a3.5 3.5 0 0 1 7 0v3'};
function icon(n,x,y,s,c,w){return `<g transform="translate(${x} ${y}) scale(${s/24})" fill="none" stroke="${c}" stroke-width="${w||1.7}" stroke-linecap="round" stroke-linejoin="round"><path d="${IC[n]}"/></g>`}
const ST={live:['LIVE','#2F5D62','#8FC7CC'],build:['IN BUILD','#8A5A0B','#E3B55E'],planned:['PLANNED','#4A4F5C','#B9BDC6']};
// small status mark: dot (live = filled, build = ring, planned = dotted ring) + optional word
function stat(x,y,s,dark,word){const c=ST[s][dark?2:1];const d=s=='live'?`<circle cx="${x}" cy="${y}" r="3.2" fill="${c}"/>`:`<circle cx="${x}" cy="${y}" r="2.7" fill="none" stroke="${c}" stroke-width="1.5" ${s=='planned'?'stroke-dasharray="1.5 1.5"':''}/>`;return d+(word?`<text class="m" x="${x+7}" y="${y+3.2}" font-size="9" font-weight="700" letter-spacing=".7" fill="${c}">${ST[s][0]}</text>`:'')}
const D={
 sources:[['doc','Gazettes & legislatures','Gazettes'],['bank','Regulators & courts','Regulators'],['table','Public registers','Registers'],['chip','AI developers','Developers'],['book','Research','Research']],
 arms:[{id:'db',name:'Databases',c:'#8E2E24',cd:'#E8785A',st:'live',n:'10',u:'databases',ic:'db',t:'The record of how AI is governed: open, sourced, updated monthly.'},
  {id:'obs',name:'Observatories',c:'#2F5D62',cd:'#8FC7CC',st:'build',n:'6',u:'observatories',ic:'eye',t:'Watching AI itself and its effects.'},
  {id:'res',name:'Research & Analysis',c:'#7A5C3E',cd:'#D2B48C',st:'live',n:'4',u:'data tools',ic:'bars',t:'What the records show, counted by written rules.'},
  {id:'news',name:'News & Publications',c:'#B23B2E',cd:'#F0A08A',st:'build',n:'Daily',u:'news',ic:'news',t:'What changes, in plain language, with the sources.'}],
 uses:[['search','Search','live'],['download','Data & API','live'],['quote','Citations','live'],['bell','Alerts','build'],['chat','Ask aipolicy','build']]
};
function altList(){const s=k=>`<span class="pill ${k}">${ST[k][0]}</span>`;return `<h3>The architecture as a list</h3><ol>
<li><span class="m">01</span><b>Sources</b>Public and free sources only.<ul>${D.sources.map(x=>`<li>${x[1]}</li>`).join('')}</ul></li>
<li><span class="m">02</span><b>Monthly cycle: collect, check, review</b>Every record is checked against its source before publication. <ul><li>Collect, once a month, from every listed source</li><li>Check against the source (quote and date)</li><li>An evidence class on every record</li><li>Review gate: a person approves; what fails stays in review</li><li>AI: off today</li></ul></li>
<li><span class="m">03</span><b>Knowledge Engine: one shared record system</b>One record, kept in one place; every other part links to it.<ul><li>Search index ${s('live')}</li><li>Records ${s('build')}</li><li>Links between laws, authorities, enforcement, incidents and remedies ${s('build')}</li></ul></li>
<li><span class="m">04</span><b>Four arms</b><ul>${D.arms.map(a=>`<li>${a.name} ${s(a.st)} · ${a.t}</li>`).join('')}</ul></li>
<li><span class="m">05</span><b>What you can use</b><ul>${D.uses.map(u=>`<li>${u[1]} ${s(u[2])}</li>`).join('')}</ul></li>
<li><span class="m">+</span><b>Outside the platform</b><ul><li>Corrections: readers report an error; it goes back to checking and is corrected in public, with the date ${s('live')}</li><li>Advisory: a separate paid service behind a firewall. It sees published records only ${s('live')}</li></ul></li></ol>`}
// one clock for all diagrams on the page. T runs 0..1 over `period` seconds.
const CLK={T:window.REST||.34,playing:false,subs:[],period:16,
 draw(){this.subs.forEach(f=>f(this.T))},
 seek(t){this.T=((t%1)+1)%1;this.draw()},
 play(){if(this.playing)return;this.playing=true;let last=performance.now();const step=n=>{if(!this.playing)return;this.T=(this.T+(n-last)/1000/this.period)%1;last=n;this.draw();requestAnimationFrame(step)};requestAnimationFrame(step);this.sync()},
 pause(){this.playing=false;this.sync()},
 sync(){$$('[data-play]').forEach(b=>{b.textContent=this.playing?'Pause the animation':'Play the animation';b.setAttribute('aria-pressed',String(!this.playing))})}};
window.__clk=CLK;
function boot(build){
 const go=()=>{CLK.subs=[];build(PHONE.matches);CLK.draw()};go();
 let was=PHONE.matches;PHONE.addEventListener('change',()=>{if(PHONE.matches!=was){was=PHONE.matches;go()}});
 $$('[data-play]').forEach(b=>b.onclick=()=>CLK.playing?CLK.pause():CLK.play());
 $$('[data-list]').forEach(b=>b.onclick=()=>{const a=$('#alt');a.hidden=!a.hidden;b.setAttribute('aria-expanded',String(!a.hidden));b.textContent=a.hidden?'Show as a list':'Hide the list'});
 $('#alt').innerHTML=altList();
 if(!RM.matches&&!/[?&]still/.test(location.search))CLK.play();else CLK.sync();
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&CLK.playing){CLK.pause();CLK._auto=1}else if(CLK._auto){CLK._auto=0;CLK.play()}});
}
const lerp=(a,b,t)=>a+(b-a)*t,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),ease=t=>t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2,seg=(t,a,b)=>clamp((t-a)/(b-a),0,1);
