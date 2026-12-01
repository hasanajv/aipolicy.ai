(()=>{const {q,qa,esc}=DS;
// the real record's own artefact at each step (EN-F500A251; fields from api/data/snapshot-2026-11)
const ART=[['Source picked up','<span class="mono">https://data.rechtspraak.nl/uitspraken/content?id=ECLI:NL:RBDHA:2020:1878</span><br>Rechtbank Den Haag / de Rechtspraak · court judgment'],
['Quotation, found word for word','“the legislation pertaining to the application of SyRI is insufficiently transparent and verifiable”'],
['Date and what it is','<span class="mono">2020-02-05</span> · the date of the judgment, as printed on the decision'],
['Evidence class','<span class="tag ev">Official source</span> a court\'s own text'],
['Review gate','Published <span class="mono">24 Nov 2026</span>. Held items are not shown.'],
['Stored once','<span class="mono">EN-F500A251</span> · 7 stored versions · linked to Incident Map case <span class="mono">IM-BE38FF</span>'],
['Where it appears','Enforcement &amp; litigation database · the Netherlands country page · search'],
['What you can do with it','Cite it (record, version, date accessed) · download it · ask for a correction']];
const ST=[['Collected','Once a month, every listed public source is read.',['Program'],'A source that cannot be reached is flagged; nothing is guessed.'],
['Quote matched','The quoted words are found in the source text itself.',['Program'],'No match, no publication: the record stays in review.'],
['Date checked','The date in the record is checked against the source, with what the date is.',['Program','Second AI pass (first release)'],'An unclear date is recorded as unclear.'],
['Evidence class','The record says what kind of evidence stands behind it.',['Written rule'],'A class is never raised without a source that supports it.'],
['Review gate','Changes are approved by a person before they are published.',['Person'],'What fails stays in review and is not shown.'],
['One record','Stored once in the Knowledge Engine. Every change is kept as a dated version.',['Program'],'Nothing is recorded twice; other pages link to the one record.'],
['Four arms','The same record serves Databases, Observatories, Research & Analysis and News & Publications.',['Program'],'Observatories link to records; they never store them again.'],
['Yours to use','Search it, download it, cite it.',['You'],'Found an error? It goes back to checking.']];
const ms=q('#msteps');ms.innerHTML=ST.map((s,i)=>`<li><button type="button" data-i="${i+1}"><b>${s[0]}</b><span class="d">${s[1]}</span><span class="by">${s[2].map(b=>`<span class="tag">${b}</span>`).join('')}</span><span class="fail">${s[3]}</span></button></li>`).join('');
const art=q('#artifact'),fn=q('#fn');
const sync=()=>{const i=parseInt(fn.textContent)||1;art.innerHTML=`<p class="k">On the real record · ${ART[i-1][0]}</p><p>${ART[i-1][1]}</p>`;qa('button',ms).forEach(b=>b.dataset.i==i?b.setAttribute('aria-current','step'):b.removeAttribute('aria-current'))};
new MutationObserver(sync).observe(fn,{childList:true,characterData:true,subtree:true});sync();
ms.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const r=q('#fr');r.value=b.dataset.i;r.dispatchEvent(new Event('input'));q('#assay').scrollIntoView({behavior:DS.rm.matches?'auto':'smooth',block:'start'})});
window.__step=i=>{const r=q('#fr');r.value=i;r.dispatchEvent(new Event('input'))};
})();
