(()=>{const {q,esc,hbars,cols,dots,C}=DS,phone=matchMedia('(max-width:760px)');
// Fig 1: model releases per developer (counts as shown in the 1 Dec 2026 review preview of the model tracker)
const DEV=[['Allen Institute for AI',5,0],['Microsoft',5,0],['NVIDIA',5,0],['OpenAI',0,3],['Amazon',0,2],['Cohere',0,2],['IBM',2,0],['Mistral AI',1,1],['Aleph Alpha',1,0],['Swiss AI Initiative',1,0],['xAI',0,1]];
const S=[{name:'Open weights',color:C.c1},{name:'Not stated',color:C.other}];
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].map((m,i)=>({label:m,tip:m+' 2026',v:i==10?14:0}));
MON[10].mark=1;MON[10].ann={key:'COLLECTION STARTS',text:['First monthly collection.','Earlier months are empty,','not quiet.']};
const DIS=[['Developer A',1,1,1,0,1],['Developer B',1,1,0,0,1],['Developer C',1,0,0,0,0],['Developer D',1,1,1,1,0],['Developer E',0,1,0,0,0]];
const draw=()=>{const p=phone.matches;
 hbars(q('#f1'),DEV.map(r=>({label:r[0],vals:[r[1],r[2]]})),S,{W:p?358:900,labelW:p?128:170,bh:p?14:16,gap:p?9:11,ticks:[0,1,2,3,4,5],max:5,fs:p?11.5:12.5,right:p?26:270,label:'Model releases per developer, split by open weights or not stated',
  ann:p?[]:[{row:3,at:3,key:'NOT STATED ≠ CLOSED',text:['No source we hold says','the weights are published.'],x:700},{row:8,at:1,key:'ONE RELEASE EACH',text:['Small counts: read as','what is tracked so far.'],x:700,dx:34}]});
 cols(q('#f2'),MON,{W:p?358:900,H:p?200:250,max:20,ticks:[0,10,20],label:'Compute and infrastructure announcements per month, 2026',annX:p?40:430,annW:p?150:200,every:p?2:1});
 dots(q('#f3'),DIS.map(r=>({label:r[0],vals:r.slice(1)})),['Evaluation|results','External|testing','Training|data','Compute|used','Safety|framework'],{W:p?358:900,labelW:p?92:170,top:50,rh:30,hfs:p?9.5:11,yes:'stated, with source'})};
draw();phone.addEventListener('change',draw);
q('#f1t').innerHTML='<thead><tr><th>Developer</th><th class="n">Open weights</th><th class="n">Not stated</th><th class="n">Releases</th></tr></thead><tbody>'+DEV.map(r=>`<tr><td>${r[0]}</td><td class="n">${r[1]}</td><td class="n">${r[2]}</td><td class="n">${r[1]+r[2]}</td></tr>`).join('')+'</tbody>';
q('#f2t').innerHTML='<thead><tr><th>Month (2026)</th><th class="n">Announcements</th></tr></thead><tbody>'+MON.map(m=>`<tr><td>${m.tip}</td><td class="n">${m.v}</td></tr>`).join('')+'</tbody>';
// tracker rows as shown in the review preview
const T=[['Introducing Grok 4.7','xAI','1 Dec 2026',0,'—'],['Introducing Mistral Multimodal Embed','Mistral AI','30 Nov 2026',0,'—'],['vermeer-L-CA','Microsoft','30 Nov 2026',1,'—'],['CogACT2-RoboDojo','Microsoft','26 Nov 2026',1,'—'],['CodonFM-Encodon-5B-CDWT-v1','NVIDIA','25 Nov 2026',1,'other'],['Amazon Bedrock Trusted Access API','Amazon','24 Nov 2026',0,'—'],['granite-docling-v2-2b','IBM','23 Nov 2026',1,'apache-2.0'],['Kolibri-1.1','Aleph Alpha','20 Nov 2026',1,'apache-2.0']];
q('#trk').innerHTML='<thead><tr><th>Model</th><th>Developer</th><th>Date</th><th>Weights</th><th>Licence</th><th>Evidence</th></tr></thead><tbody>'+T.map(r=>`<tr><td><a href="record.html"><b>${esc(r[0])}</b></a></td><td>${r[1]}</td><td class="mono">${r[2]}</td><td><span class="w"><i style="background:${r[3]?C.c1:C.other}"></i>${r[3]?'Open weights':'Not stated'}</span></td><td class="mono">${r[4]}</td><td><span class="tag ev">Official source</span></td></tr>`).join('')+'</tbody>';
// method strata (peelable layers, bottom up like the Blueprint)
const L=[['01','Sources read','official pages only','Each tracker has its own list of official sources: developers\' model pages and newsrooms, and public model repositories of the developers themselves.',['Developers\' announcements and model cards','Developers\' own repositories','No news reports as the source of a fact']],
['02','Inclusion rule','written, applied before review','A written rule decides what enters a tracker, so noise is filtered before a person sees it.',['A release must be announced by its developer','Repository names and scraped titles alone do not qualify','Precision is measured each month']],
['03','Checks','against the source','Every item keeps its source, the quoted words and what the date is.',['Source fetched','Quotation found word for word','Date basis recorded (announcement, repository created)']],
['04','Review gate','a person approves changes','Changes are approved by a person before they are published. What fails stays in review and is not shown.',['Monthly review queue per tracker','Rejected items are kept, not published']],
['05','Update path','monthly, with a last-updated date','Every tracker and chart has a declared update path, a visible last update, and a flag when a source fails.',['Collected monthly','Last collection: 1 Dec 2026','Source failures are shown, not hidden']]];
const st=q('#strata'),rd=q('#strata-read');
st.innerHTML=L.map((l,i)=>`<button type="button" role="tab" aria-selected="${i==0}" tabindex="${i==0?0:-1}" data-i="${i}"><span class="mono">L${l[0]}</span><b>${l[1]}</b><span>${l[2]}</span></button>`).join('');
const sel=i=>{[...st.children].forEach((b,j)=>{b.setAttribute('aria-selected',j==i);b.tabIndex=j==i?0:-1});const l=L[i];rd.innerHTML=`<p class="key">Layer ${l[0]}</p><h3>${l[1]}</h3><p>${l[3]}</p><ul>${l[4].map(x=>`<li><span class="tick"></span>${x}</li>`).join('')}</ul>`};
st.addEventListener('click',e=>{const b=e.target.closest('button');b&&sel(+b.dataset.i)});
st.addEventListener('keydown',e=>{const i=+document.activeElement.dataset.i;if(e.key=='ArrowUp'||e.key=='ArrowDown'){e.preventDefault();const n=Math.max(0,Math.min(L.length-1,i+(e.key=='ArrowUp'?1:-1)));sel(n);st.children[n].focus()}});
sel(0);
})();
