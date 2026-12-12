import sys,hashlib,os,json
K=sys.argv[1]; base=os.path.dirname(os.path.abspath(__file__))
old={}
for l in open(f'{base}/before-{K}.md5'):
    h,p=l.split(None,1); old[p.strip()[2:]]=h
new={}
root=f'{base}/{K}'
for d,_,fs in os.walk(root):
    for f in fs:
        p=os.path.relpath(os.path.join(d,f),root); new[p]=hashlib.md5(open(os.path.join(d,f),'rb').read()).hexdigest()
rm=sorted(p for p in old if p not in new)
up=sorted(p for p in new if old.get(p)!=new[p])
# index.html is the page itself (published via file_path) - keep it out of files
up=[p for p in up if p!='index.html']; rm=[p for p in rm if p!='index.html']
items=[(p,None) for p in rm]+[(p,p) for p in up]
chunks=[];cur=[];sz=0
for p,v in items:
    n=os.path.getsize(os.path.join(root,p)) if v else 0
    if cur and (len(cur)>=250 or sz+n>60_000_000): chunks.append(cur);cur=[];sz=0
    cur.append((p,v));sz+=n
if cur: chunks.append(cur)
for i,c in enumerate(chunks,1): json.dump(dict(c),open(f'{base}/pub-{K}-{i}.json','w'),indent=0)
with open(f'{base}/after-{K}.md5','w') as o:
    for p in sorted(new): o.write(f'{new[p]}  ./{p}\n')
print(K,'old',len(old),'new',len(new),'rm',len(rm),'up',len(up),'chunks',len(chunks),'index changed', old.get('index.html')!=new.get('index.html'))
