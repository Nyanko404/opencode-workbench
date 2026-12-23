"""僅讀取 OpenCode 用量欄位及各服務的額度，不儲存對話和憑證。"""
import datetime as dt, json, pathlib, sqlite3, os, sys, time, urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
home=pathlib.Path.home()
def stats(db,today=None):
    today=today or dt.date.today()
    days,providers,by_account=Counter(),Counter(),Counter()
    models=Counter()
    labels=dict(db.execute("select id,label from credential where integration_id='github-copilot'"))
    # 僅取認證類型和內部對應，絕不取得或輸出 API 金鑰內容。
    creds={}
    keys={}
    kinds={}
    def blank():
        return dict(count=0,reported=0,missing=0,input=0,output=0,reasoning=0,read=0,write=0,total=0)
    for cid,pid,kind in db.execute("""select id,integration_id,json_extract(value,'$.type')
      from credential where json_valid(value)"""):
        creds[cid]=(pid,kind)
        kinds.setdefault(pid,set()).add(kind)
        if kind=='key':
            keys.setdefault(pid,blank())['count']+=1
    other=unknown=missing=0
    inferred=0
    longest=0
    # 已按 session_id、seq 排序，只在同一個工作階段、同一輪內配對。
    current_sid=None
    started=None
    last_end=None
    completed_turns=0
    # 每個步驟只計一次，含壓縮、子工作及封存。時間依本機時區。
    sql="""select session_id,type,time_created,json_extract(data,'$.credentialID'),date(time_created/1000,'unixepoch','localtime'),
      json_extract(data,'$.model.providerID'),json_extract(data,'$.model.id'),json_extract(data,'$.tokens'),
      json_extract(data,'$.time.completed')
      from session_message where type in ('user','assistant','compaction') and json_valid(data) order by session_id,seq"""
    for sid,message_type,ts,cred,day,provider,model,raw,completed in db.execute(sql):
        if sid!=current_sid or message_type=='user':
            if last_end is not None:
                longest=max(longest,last_end-started)
                completed_turns+=1
            current_sid=sid
            started=ts if message_type=='user' else None
            last_end=None
        if message_type=='user' or not day or day>str(today):continue
        # 先記錄完成時間，再處理憑證和 Token。忽略未完成、壓縮和反向時間。
        if message_type=='assistant' and started is not None and isinstance(completed,(int,float)) and started<=ts<=completed:
            last_end=completed
        pid,kind=creds.get(cred,(provider,None))
        # 歷史缺失 credentialID 時只在該供應商全為 key 時推定，另計推定值。
        guess=not cred and kinds.get(provider)=={'key'}
        api=keys.get(pid) if kind=='key' or guess else None
        if not raw:
            if kind=='key' or guess:api['missing']+=1
            missing+=1
            continue
        t=json.loads(raw) or {}
        cache=t.get('cache') or {}
        n=sum(t.get(k,0) or 0 for k in ('input','output','reasoning'))+sum(cache.get(k,0) or 0 for k in ('read','write'))
        if n<=0:
            missing+=1
            if api is not None:api['missing']+=1
            continue
        if api is not None:
            api['reported']+=1
            api['total']+=n
            if guess:inferred+=n
            for k in ('input','output','reasoning'):api[k]+=t.get(k,0) or 0
            for k in ('read','write'):api[k]+=cache.get(k,0) or 0
        elif kind:other+=n
        else:unknown+=n
        days[day]+=n
        models[(provider or '未分類')+' / '+(model or '未回報')]+=n
        if cred in labels:by_account[labels[cred]]+=n
        providers[provider or '未分類']+=n
    if last_end is not None:
        longest=max(longest,last_end-started)
        completed_turns+=1
    best=run=0
    prev=None
    for key in sorted(days):
        day=dt.date.fromisoformat(key)
        run=run+1 if prev and (day-prev).days==1 else 1
        prev=day
        best=max(best,run)
    start=today-dt.timedelta(days=364+today.weekday())
    series=[(start+dt.timedelta(days=i)).isoformat() for i in range(371)]
    total=sum(days.values())
    acc=total-sum(days[k] for k in series)
    daily=[]; weekly=[]; cumulative=[]
    for i,k in enumerate(series):
        n=days[k]
        acc+=n
        if i%7==0: weekly.append(0)
        weekly[-1]+=n
        daily.append(n if k<=str(today) else -1)
        cumulative.append(acc if k<=str(today) else -1)
    active=db.execute("select label from credential where integration_id='github-copilot' and active=1 limit 1").fetchone()
    return dict(asOf=str(today),year=sum(n for k,n in days.items() if k[:4]==str(today)[:4]),api=sorted(keys.items(),key=lambda pair:(-pair[1]['total'],pair[0])),apiTotal=sum(x['total'] for x in keys.values()),other=other,unknown=unknown,missing=missing,inferred=inferred,models=models.most_common(),active=active[0] if active else '',byAccount=dict(by_account),total=total,peak=max(days.values(),default=0),duration=int(longest/1000),durationMs=int(longest),completedTurns=completed_turns,
      best=best,run=run if prev and (today-prev).days in (0,1) else 0,
      today=days[str(today)],month=sum(n for k,n in days.items() if k[:7]==str(today)[:7]),
      providers=providers.most_common(),dates=series,series=[daily,weekly,cumulative])
def pct(n):
    return str(round(max(0,min(100,float(n))),1)).removesuffix('.0')+'%'
def copilot(row):
    label,active,token=row
    entry={'label':label,'active':bool(active),'used':'未取得'}
    # 每筆連線獨立查詢，絕不切換目前帳號或回退到預設帳號。
    class Direct(urllib.request.HTTPRedirectHandler):
        def redirect_request(self,*args):return None
    req=urllib.request.Request('https://api.github.com/copilot_internal/user',
        headers={'Authorization':'Bearer '+token,'Accept':'application/json','User-Agent':'OpenCode-Usage'})
    try:
        with urllib.request.build_opener(Direct).open(req,timeout=9) as f:info=json.load(f)
        data=info['quota_snapshots']['chat']
        entry['identity']=info.get('id') or info.get('login')
        entry['name']=info.get('login') or label
        if not data['unlimited'] and data.get('quota_remaining') is not None:
            entry['amount']=f"{data['entitlement']-data['quota_remaining']:.2f}".rstrip('0').rstrip('.')+' / '+str(data['entitlement'])
        entry['used']='不限量' if data['unlimited'] else pct(100-float(data['percent_remaining']))
        entry['reset']=info.get('quota_reset_date') or ''
    except urllib.error.HTTPError as e:entry['used']='HTTP '+str(e.code)
    except Exception:pass
    return entry
def accounts(db):
    rows=list(db.execute("""select label,active,json_extract(value,'$.access') from credential
      where integration_id='github-copilot' order by length(label),label,id"""))
    with ThreadPoolExecutor(5) as pool:result=list(pool.map(copilot,rows))
    ids=[r.pop('identity',None) for r in result]
    for i,r in enumerate(result):
        if ids[i] and ids.count(ids[i])>1:
            r['shared']='、'.join(str(j+1) for j,v in enumerate(ids) if v==ids[i])
    return result
def epoch(value):
    if isinstance(value,(int,float)):return float(value)
    return dt.datetime.fromisoformat(value.replace('Z','+00:00')).timestamp()

import subprocess,threading,shutil
def query_cli(args,requests,claude=False):
    # 只發送控制訊息，不建立模型回合。逾時只停止本次啟動的查詢程序。
    with subprocess.Popen(args,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,
                          creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0)) as p:
        timer=threading.Timer(16,p.kill)
        timer.start()
        try:
            for request in requests:
                p.stdin.write(json.dumps(request).encode()+b'\n')
                p.stdin.flush()
                if request.get('method')=='initialized':continue
                for line in p.stdout:
                    try:reply=json.loads(line)
                    except ValueError:continue
                    if claude:
                        if reply.get('type')!='control_response':continue
                        response=reply['response']
                        if response.get('request_id')!=request['request_id']:continue
                        if response.get('subtype')!='success':raise RuntimeError('control failed')
                        result=response['response']
                    else:
                        if reply.get('id')!=request.get('id'):continue
                        result=reply['result']
                    break
                else:raise RuntimeError('CLI exited')
            return result
        finally:
            timer.cancel()
            try:p.stdin.close()
            except OSError:pass
            try:p.wait(timeout=1)
            except subprocess.TimeoutExpired:p.kill()

def active_claude():
    exe=home/'.local/bin/claude.exe'
    if not exe.exists():exe=shutil.which('claude.exe')
    if not exe:raise FileNotFoundError
    args=[str(exe),'--safe-mode','--strict-mcp-config','--no-session-persistence','--print','--verbose','--input-format','stream-json','--output-format','stream-json']
    result=query_cli(args,[dict(type='control_request',request_id='usage',request=dict(subtype='get_usage',skip_behaviors=True))],True)
    limits=result['rate_limits']
    return time.time(),[limits.get(k) or {} for k in ('five_hour','seven_day')]

def active_gpt():
    package=home/'AppData/Roaming/npm/node_modules/@openai/codex/node_modules/@openai'
    exe=shutil.which('codex.exe') or next(package.glob('codex-win32-*/vendor/*/bin/codex.exe'))
    result=query_cli([str(exe),'app-server'],[
        dict(id=1,method='initialize',params=dict(clientInfo=dict(name='opencode_usage',version='1.4.0'))),
        dict(method='initialized'),dict(id=2,method='account/rateLimits/read',params={})])
    limits=result['rateLimits']
    buckets={w['windowDurationMins']:w for w in [limits.get('primary'),limits.get('secondary')] if w}
    return time.time(),[dict(used_percent=buckets[k]['usedPercent'],resets_at=buckets[k]['resetsAt']) if k in buckets else {} for k in (300,10080)]

def active_quota(reader):
    try:
        stamp,windows=reader()
        now=time.time()
        vals=[]
        for window in windows:
            try:
                used=window.get('used_percent',window.get('utilization_precise'))
                if used is None:used=window.get('utilization')
                if window.get('utilization')==100:used=100
                if not 0<=float(used)<=100 or not now<epoch(window['resets_at']):raise ValueError
                vals.append((pct(100-float(used)),epoch(window['resets_at'])))
            except (TypeError,KeyError,ValueError,AttributeError,OverflowError):vals.append(('—',0))
        return vals,dt.datetime.fromtimestamp(stamp).strftime('%H:%M:%S')
    except Exception:return [('—',0),('—',0)],'未取得'

if __name__=='__main__':
    uri=(home/'.local/share/opencode/opencode.db').as_uri()+'?mode=ro'
    if '--copilot' in sys.argv:
        with sqlite3.connect(uri,uri=True) as db:out=accounts(db)
    elif '--quota' in sys.argv:
        with ThreadPoolExecutor(2) as pool:
            pairs=list(pool.map(active_quota,[active_claude,active_gpt]))
        print(json.dumps(dict(value=[' / '.join(v for v,_ in vals) for vals,_ in pairs],
            ttl=[[max(0,int(t-time.time())) for _,t in vals] for vals,_ in pairs],
            checked='  ·  '.join(k+' '+t for k,(_,t) in zip(('Claude','GPT'),pairs)))))
        sys.exit(0)
    else:
        with sqlite3.connect(uri,uri=True) as db:out=stats(db)
    print(json.dumps(dict(value=out,checked=dt.datetime.now().strftime('%H:%M:%S'))))
