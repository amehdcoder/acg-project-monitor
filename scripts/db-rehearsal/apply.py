"""Applies the rebuild to the connected Supabase project one history file per call (one transaction each)
through the temporary service-role-only public._rebuild_apply(text). Resumable: applied names are kept in /tmp/rebuild-applied.txt."""
import glob,os,re,sys,json,urllib.request,urllib.error
D=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(D+'/../..')
REF_OLD='vhuixgcjmrmfowzrulac'; REF_NEW='xcewvdoywubzdhzepchg'
KEY_NEW=re.search(r'sb_publishable_[A-Za-z0-9_-]+',open(ROOT+'/src/integrations/supabase/client.ts').read()).group(0)
# Files after this one are the clearing/helper steps of the rebuild itself and must never be replayed.
LAST='20261227104241_c5253d75-0f69-436b-baa8-e1d7609ab343.sql'
files=[f for f in sorted(glob.glob(ROOT+'/supabase/migrations/*.sql')) if os.path.basename(f)<=LAST]+[D+'/gap.sql']+sorted(glob.glob(ROOT+'/drizzle/migrations/*.sql'))
URL=os.environ['SUPABASE_URL']+'/rest/v1/rpc/_rebuild_apply'; K=os.environ['SUPABASE_SERVICE_ROLE_KEY']
STATE='/tmp/rebuild-applied.txt'
done=set(open(STATE).read().split('\n')) if os.path.exists(STATE) else set()
n=0
for f in files:
    b=os.path.basename(f); p=D+'/patched/'+b
    if b in done: continue
    s=open(p if os.path.exists(p) else f).read()
    s='\n'.join(l for l in s.split('\n') if 'sandbox_exec' not in l)
    s=s.replace(REF_OLD,REF_NEW)
    s=re.sub(r'eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+',KEY_NEW,s)
    s=re.sub(r"(INSERT INTO storage\.buckets \(id, name, public\) VALUES \('[a-z-]+', '[a-z-]+', (?:true|false)\));",r"\1 ON CONFLICT (id) DO NOTHING;",s)
    s=s.replace('--> statement-breakpoint','')
    # Supabase owns these tables and already has row level security on; only their policies can be changed.
    s=re.sub(r"(?im)^\s*ALTER TABLE (?:realtime\.messages|storage\.objects) ENABLE ROW LEVEL SECURITY;\s*$","",s)
    # The API role refuses UPDATE/DELETE without WHERE (safeupdate); these three whole-table steps get an explicit one.
    s=re.sub(r"(UPDATE public\.profiles SET approval_status = 'approved')\s*;",r"\1 WHERE true;",s)
    s=re.sub(r"(DELETE FROM public\.(?:push_subscriptions|bloomberg_validations))\s*;",r"\1 WHERE true;",s)
    if not (s.strip().startswith('-- skipped') and '\n' not in s.strip()):
        req=urllib.request.Request(URL,data=json.dumps({'_sql':s}).encode(),headers={'apikey':K,'Authorization':'Bearer '+K,'Content-Type':'application/json'})
        try: urllib.request.urlopen(req,timeout=120).read()
        except urllib.error.HTTPError as e:
            print('FAIL',b,e.code,e.read().decode()[:1500]); print('applied this run',n); sys.exit(1)
    open(STATE,'a').write(b+'\n'); n+=1
print('ALL DONE; applied this run',n,'of',len(files))
