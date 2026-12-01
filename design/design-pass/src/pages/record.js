(()=>{const {q}=DS,d=q('#drawing'),a=q('#v-draw'),b=q('#v-plain');
const set=p=>{d.classList.toggle('plainview',p);a.setAttribute('aria-selected',!p);b.setAttribute('aria-selected',p);dispatchEvent(new Event('resize'))};
a.onclick=()=>set(false);b.onclick=()=>set(true);
q('#copy').onclick=e=>{navigator.clipboard&&navigator.clipboard.writeText(q('#cite').textContent);e.target.textContent='Copied'};
})();
