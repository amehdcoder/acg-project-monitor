import glob,os,re,sys
REF_OLD='vhuixgcjmrmfowzrulac'; REF_NEW='xcewvdoywubzdhzepchg'
KEY_NEW=re.search(r'sb_publishable_[A-Za-z0-9_-]+',open('/dev-server/src/integrations/supabase/client.ts').read()).group(0)
files=sorted(glob.glob('/dev-server/supabase/migrations/*.sql'))+['/tmp/rehearse/gap.sql']+sorted(glob.glob('/dev-server/drizzle/migrations/*.sql'))
out=[]; 
for f in files:
    b=os.path.basename(f); p='/tmp/rehearse/patched/'+b
    s=open(p if os.path.exists(p) else f).read()
    s='\n'.join(l for l in s.split('\n') if 'sandbox_exec' not in l)
    s=s.replace(REF_OLD,REF_NEW)
    s=re.sub(r'eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+',KEY_NEW,s)
    s=re.sub(r"(INSERT INTO storage\.buckets \(id, name, public\) VALUES \('[a-z-]+', '[a-z-]+', (?:true|false)\));",r"\1 ON CONFLICT (id) DO NOTHING;",s)
    s=s.replace('--> statement-breakpoint','')
    if s.strip().startswith('-- skipped') and '\n' not in s.strip(): continue
    out.append((b,"-- ===== %s =====\nBEGIN;\n%s\nCOMMIT;\n"%(b,s.strip())))
N=int(sys.argv[1]) if len(sys.argv)>1 else 4
total=sum(len(x[1]) for x in out); target=total/N
parts=[[] for _ in range(N)]; i=0; acc=0
for b,s in out:
    if acc>target and i<N-1: i+=1; acc=0
    parts[i].append(s); acc+=len(s)
os.makedirs('/tmp/rehearse/out',exist_ok=True)
for i,p in enumerate(parts):
    head="-- Amehnities database rebuild, part %d of %d. Run the parts in order; each must finish without an error before the next.\n"%(i+1,N)
    body=(open('/tmp/rehearse/clear.sql').read()+'\n' if i==0 else '')+'\n'.join(p)
    open('/tmp/rehearse/out/rebuild-part-%d-of-%d.sql'%(i+1,N),'w').write(head+body)
    print(i+1,len(head+body))
