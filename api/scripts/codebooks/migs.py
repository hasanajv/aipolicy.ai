import re, os, json
MIG='/home/user/aipolicy.ai/design_handoff_aipolicy_site/api/migrations'
TYPES=r'(text|integer|int|bigint|bigserial|serial|numeric|boolean|date|timestamptz|timestamp|jsonb|uuid|double precision|real|smallint|char)'
def parse():
    comments={}  # (table,col) -> (comment, file)
    history={}   # table -> [(file, firstline)]
    files=sorted(f for f in os.listdir(MIG) if f.endswith('.sql'))
    for f in files:
        txt=open(os.path.join(MIG,f),encoding='utf8').read()
        first=''
        for line in txt.splitlines():
            if line.startswith('--'):
                first=line.lstrip('- ').strip(); break
        cur=None; alter=None
        for line in txt.splitlines():
            m=re.match(r'\s*CREATE TABLE (?:IF NOT EXISTS )?(\w+)\s*\(',line,re.I)
            if m: cur=m.group(1); history.setdefault(cur,[]).append((f,first)); continue
            if cur and re.match(r'\s*\)\s*;',line): cur=None; continue
            m=re.match(r'\s*ALTER TABLE (?:IF EXISTS )?(?:ONLY )?(\w+)',line,re.I)
            if m:
                alter=m.group(1)
                if not history.get(alter) or history[alter][-1][0]!=f: history.setdefault(alter,[]).append((f,first))
            tbl=None; col=None
            mc=re.match(r'\s+(\w+)\s+'+TYPES+r'\b',line,re.I)
            if cur and mc and mc.group(1).upper() not in ('CONSTRAINT','PRIMARY','UNIQUE','CHECK','FOREIGN'):
                tbl=cur; col=mc.group(1)
            ma=re.search(r'ADD COLUMN (?:IF NOT EXISTS )?(\w+)',line,re.I)
            if alter and ma: tbl=alter; col=ma.group(1)
            if tbl and col and '--' in line:
                c=line.split('--',1)[1].strip()
                if c: comments[(tbl,col)]=(c,f)
            elif tbl and col and (tbl,col) not in comments:
                pass
            if alter and line.rstrip().endswith(';'): alter=None
    return comments, history
if __name__=='__main__':
    c,h=parse()
    print(len(c)); print([ (k,v) for k,v in c.items() if k[0]=='enf_actions'][:5]); print(h.get('enf_actions'))
