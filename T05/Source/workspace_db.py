"""One workstation, many projects. Project data, artwork and change journal share a transaction."""
from contextlib import closing
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import sqlite3
import threading

MiB=1024*1024
LIMITS={"26":64*MiB,"27":2*MiB,"28":128*MiB,"29":128*MiB}
DATA=Path(os.environ.get("CF_DATA_DIR") or Path(os.getenv("LOCALAPPDATA") or Path.home()/".local"/"share")/"Chifang"/"T05")
DB=DATA/"workspace.sqlite3"
LOCK=threading.BoundedSemaphore(2)
TOKEN=re.compile(r"^[a-f0-9]{32}$")
DEFAULT="CF-0001"
PROJECT=re.compile(r"CF-[0-9]{4,10}")
REV=re.compile(r"[A-Za-z0-9_-]{1,80}")
def moment():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")

def clean(s,limit=48,empty=False):
    if not isinstance(s,str) or len(s.strip())>limit or (not s.strip() and not empty) or any(ord(c)<32 for c in s):
        raise ValueError()
    return s.strip()

def summary(job,v):
    if v is None:return {}
    info={"sourceRev":str(v.get("sourceRev") or "")[:80],"name":str(v.get("title") or v.get("name") or "")[:64]}
    def fields(src,keys):
        return {k:src[k] for k in keys.split() if isinstance(src,dict) and k in src and type(src[k]) in (int,float,str,bool) and len(str(src[k]))<38}
    if job=="26":
        info.update(fields(v,"n w h"))
        info.update(fields(v.get("planSummary"),"requested placed capacity shortage net total batches points peak visitors excess rental chairs unit"))
        names=(v.get("planSummary") or {}).get("pointNames")
        if names is not None:
            if not isinstance(names,list) or not 1<=len(names)<=80:raise ValueError()
            info["pointNames"]=[clean(name,40) for name in names]
        geom=(v.get("planSummary") or {}).get("scope")
        if geom is not None:
            if not isinstance(geom,list) or len(geom)>80:raise ValueError()
            info['scope']=[{k:str(ob.get(k,""))[:60] for k in ('name','x','y','w','d','h','m')} for ob in geom]
    elif job=="27":
        info["lines"]=len(v["quote"])
        info.update(fields(v.get("changeSummary27"),"amount baseline delta issues corrected"))
    elif job=="28":
        counts=[0]*5
        tickets=[]
        for row in v["rows"]:
            if not isinstance(row,dict):raise ValueError()
            t=row.get("ticket")
            if not isinstance(t,dict):t={}
            state=t.get("state")
            if state in ("open","review"):
                tickets.append({"point":str(row.get("name",""))[:40],"due":str(t.get("due",""))[:32],"owner":str(t.get("owner",""))[:30],"state":state})
            status=2 if not row.get("live") else 4 if state=="review" else 3 if state=="open" else row.get("manual") or row.get("decision") or (4 if not row.get("ref") or row.get("diff")==None else row.get("auto") or (3 if float(row["diff"])>27 else 1))
            counts[int(status) if str(status) in ("1","2","3","4") else 4]+=1
        info.update(total=len(v["rows"]),done=counts[1],missing=counts[2],wrong=counts[3],review=counts[4],tickets=tickets)
    else:
        info["total"]=len(v["items"])
        info.update(fields(v.get("printSummary"),"ready total issued stale pending units reprints"))
    return info

def event(db,project,job,action,version,view):
    db.execute("INSERT INTO project_log(project,job,action,revision,detail,stamp) VALUES (?,?,?,?,?,?)",
               (project,job,action,version,json.dumps({k:v for k,v in view.items() if k not in ("tickets","pointNames")},ensure_ascii=False),moment()))
    db.execute("UPDATE projects SET updated=? WHERE code=?",(moment(),project))

def connect():
    DATA.mkdir(parents=True,exist_ok=True)
    db=sqlite3.connect(DB,timeout=15)
    db.row_factory=sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    db.execute("PRAGMA secure_delete=ON")
    try:
        if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='projects'").fetchone():
            db.execute("BEGIN IMMEDIATE")
            if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='projects'").fetchone():
                db.execute("""CREATE TABLE projects(code TEXT PRIMARY KEY, name TEXT NOT NULL, client TEXT NOT NULL,
                  due TEXT NOT NULL, archived INTEGER NOT NULL, version INTEGER NOT NULL, updated TEXT NOT NULL, private INTEGER NOT NULL DEFAULT 0)""")
                db.execute("""CREATE TABLE jobs(project TEXT REFERENCES projects(code),job TEXT,revision INTEGER,
                  payload TEXT,summary TEXT,stamp TEXT,PRIMARY KEY(project,job))""")
                db.execute("""CREATE TABLE media(project TEXT REFERENCES projects(code),token TEXT,body BLOB,PRIMARY KEY(project,token))""")
                db.execute("""CREATE TABLE project_log(id INTEGER PRIMARY KEY,project TEXT REFERENCES projects(code),job TEXT,
                  action TEXT,revision INTEGER,detail TEXT,stamp TEXT)""")
                db.execute("CREATE INDEX log_idx ON project_log(project,id)")
                db.execute("INSERT INTO projects VALUES(?,?,?, ?,0,1,?,1)",(DEFAULT,"首个项目","","",moment()))
                tables={r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
                if "current_job" in tables:
                    for row in db.execute("SELECT job,revision,payload,updated_utc FROM current_job"):
                        job,version,raw,stamp=row
                        if job not in LIMITS:continue
                        value=json.loads(raw) if raw else None
                        view=summary(job,value)
                        db.execute("INSERT INTO jobs VALUES(?,?,?,?,?,?)",(DEFAULT,job,version,raw,json.dumps(view),stamp))
                        if job=="26" and view.get("name"):db.execute("UPDATE projects SET name=? WHERE code=?",(view["name"],DEFAULT))
                        event(db,DEFAULT,job,"迁入原工作记录",version,view)
                    if "artwork" in tables:
                        db.execute("INSERT INTO media SELECT ?,token,body FROM artwork",(DEFAULT,))
            db.commit()
        return db
    except Exception:
        db.close()
        raise

def validate(job, value):
    if value is None:
        return set()
    if not isinstance(value, dict):
        raise ValueError()
    if job == "26":
        if not isinstance(value.get("title"),str) or not value["title"].strip() or len(value["title"])>34:
            raise ValueError()
        for image in ("shot","local","photo","plan"):
            if image in value and not re.fullmatch(r"data:image/(?:jpeg|png);base64,[a-zA-Z0-9+/]+=*", value[image]):
                raise ValueError()
    if job == "27":
        if not isinstance(value.get("name"),str) or any(not isinstance(value.get(k), list) or len(value[k])>200 for k in ("base","quote")):
            raise ValueError()
    if job == "28":
        if not isinstance(value.get("name"),str) or not isinstance(value.get("rows"),list) or len(value["rows"])>80:
            raise ValueError()
    if job == "29":
        rows = value.get("items")
        if not isinstance(rows,list) or not 1<=len(rows)<=50:
            raise ValueError()
        ids=set()
        refs=set()
        for row in rows:
            code=row.get("id","") if isinstance(row,dict) else ""
            if not re.fullmatch(r"[A-Za-z0-9一-鿿_-]{1,24}",code) or code.lower() in ids:
                raise ValueError()
            ids.add(code.lower())
            if "asset" in row:
                if not TOKEN.fullmatch(row["asset"]) or not isinstance(row.get("file"),str):
                    raise ValueError()
                refs.add(row["asset"])
        return refs
    return set()



def mobile_receipt(db,code,msg,item):
    if item['archived']:return 409,{"error":"归档项目需恢复后才能接收进度。"}
    raw=msg['report']
    if not isinstance(raw,dict) or raw.get('format')!='CF-FIELD-1' or type(raw.get('rev')) is not int or raw['rev']<0:raise ValueError()
    if raw.get('projectId')!=code:return 422,{"error":"回执不属于当前项目。请用本项目生成的施工交接单发布任务。"}
    linked=db.execute("SELECT summary FROM jobs WHERE job='26' AND project=?",(code,)).fetchone()
    latest=json.loads(linked[0]) if linked else {}
    if not latest.get('sourceRev') or latest['sourceRev']!=raw.get('sourceRev'):
        return 409,{"error":"回执对应的提案已过期。请按当前版本重新发布施工交接单。"}
    if not isinstance(raw.get('points'),list) or not 1<=len(raw['points'])<=80:raise ValueError()
    if latest.get('points') and len(raw['points'])!=latest['points']:
        return 422,{"error":"点位数量与提案不符，未覆盖已收到的进度。"}
    rows=[];seen=set()
    for point in raw['points']:
        state=point['status']
        name=clean(point['name'],40)
        if type(state) is not int or not 1<=state<=4 or name in seen:raise ValueError()
        seen.add(name)
        t=point.get('ticket') or {}
        if t.get('state','') not in ('open','review','closed',''):raise ValueError()
        rows.append(dict(name=name,status=state,by=clean(point.get('by') or '',48,True),owner=clean(t.get('owner') or '',48,True),
                         ticket=t.get('state',''),due=clean(t.get('due') or '',36,True),reviewer=clean(point.get('reviewer') or '',48,True)))
    if latest.get('pointNames') and set(latest['pointNames'])!=seen:
        return 422,{"error":"回执点位名称与提案不符，请核对点位清单。"}
    room=clean(raw.get('roomId') or '',80,True)
    if room and not REV.fullmatch(room):raise ValueError()
    previous=db.execute("SELECT revision,summary FROM jobs WHERE project=? AND job='field'",(code,)).fetchone()
    if (previous[0] if previous else 0)!=msg.get('seen',0):
        return 409,{"error":"现场回执已在另一窗口更新，请刷新再核对。"}
    if previous:
        old=json.loads(previous[1])
        if old['sourceRev']==latest['sourceRev'] and old['room']==room and old['sequence']>=raw['rev']:
            return 409,{"error":"该回执已导入或比当前进度更早。"}
    data=dict(points=rows,room=room,sourceRev=latest['sourceRev'],sequence=raw['rev'],done=sum(r['status']==1 for r in rows),total=len(rows))
    version=1+(previous[0] if previous else 0)
    db.execute("INSERT OR REPLACE INTO jobs VALUES(?,?,?,NULL,?,?)",(code,"field",version,json.dumps(data),moment()))
    event(db,code,"field","导入手机进度",version,{"done":data["done"],"total":len(rows)})
    return None

def external_allowed(project):
    if not isinstance(project,str) or not PROJECT.fullmatch(project):return False
    with closing(connect()) as db:
        row=db.execute("SELECT private,archived FROM projects WHERE code=?",(project,)).fetchone()
        return bool(row and not row[0] and not row[1])

def portfolio(db,code,msg):
    op=msg.get("op")
    if op=="create":
        n=db.execute("SELECT coalesce(max(CAST(substr(code,4) AS INTEGER)),0)+1 FROM projects").fetchone()[0]
        code=f"CF-{n:04d}"
    item=db.execute("SELECT * FROM projects WHERE code=?",(code,)).fetchone()
    if not item and op!="create":return 404,{"error":"该项目不存在，请返回项目列表。"}
    if op in ("edit","archive","restore") and msg.get("version")!=item["version"]:
        return 409,{"error":"项目信息已更改，请刷新后再操作。"}
    if op=="field":
        error=mobile_receipt(db,code,msg,item)
        if error:return error
    if op in ("create","edit"):
        private=int(msg.get("private",True) is not False)
        name=clean(msg["name"])
        client=clean(msg.get("client",""),48,True)
        due=clean(msg.get("due",""),10,True)
        if due and (not re.fullmatch(r"\d{4}-\d\d-\d\d",due) or not datetime.strptime(due,"%Y-%m-%d")): raise ValueError()
        if op=="create":
            db.execute("INSERT INTO projects VALUES(?,?,?,?,0,1,?,?)",(code,name,client,due,moment(),private))
        else:
            db.execute("UPDATE projects SET name=?,client=?,due=?,private=?,version=version+1 WHERE code=?",(name,client,due,private,code))
        event(db,code,"","新建项目" if op=="create" else "修改项目信息",0,{"name":name})
    elif op in ("archive","restore"):
        db.execute("UPDATE projects SET archived=?,version=version+1 WHERE code=?",(int(op=="archive"),code))
        event(db,code,"","归档" if op=="archive" else "恢复项目",0,{})
    elif op not in ("list","detail","check","field"):raise ValueError()
    item=dict(db.execute("SELECT * FROM projects WHERE code=?",(code,)).fetchone())
    jobs={}
    for job,version,summ,stamp in db.execute("SELECT job,revision,summary,stamp FROM jobs WHERE project=?",(code,)):
        data=json.loads(summ)
        if data:jobs[job]={**data,"version":version,"stamp":stamp}
    rev=jobs.get("26",{}).get("sourceRev","")
    for job,v in jobs.items():
        v["outdated"]=bool(job!="26" and v.get("sourceRev") and (v["sourceRev"]!=rev and ("26" in jobs or db.execute("SELECT 1 FROM jobs WHERE project=? AND job='26'",(code,)).fetchone())))
    result={"project":item,"jobs":jobs,"sourceRev":rev,"linked":bool(db.execute("SELECT 1 FROM jobs WHERE project=? AND job='26'",(code,)).fetchone())}
    if op=="check":return 200,result
    if db.execute("SELECT 1 FROM sqlite_master WHERE name='field28_receipts'").fetchone():
        counts={k:0 for k in ('approved','pending','rejected')}
        counts.update(dict(db.execute('SELECT status,count(*) FROM field28_receipts WHERE project=? GROUP BY status',(code,))))
        result['photoInbox']={**counts,'total':sum(counts.values())}
    if rev:
        # Most recent distinct version, regardless of later non-plan edits or repeated saves.
        for prior, in db.execute("SELECT detail FROM project_log WHERE project=? AND job='26' ORDER BY id DESC LIMIT 250",(code,)):
            old=json.loads(prior)
            if not old:break
            if old.get("sourceRev") and old["sourceRev"]!=rev:
                result["priorPlan"]=old
                break
    result["events"]=[{**dict(r),"detail":json.loads(r["detail"])} for r in db.execute("SELECT id,job,action,revision,detail,stamp FROM project_log WHERE project=? ORDER BY id DESC LIMIT 80",(code,))]
    result["projects"]=[dict(r) for r in db.execute("SELECT * FROM projects ORDER BY archived,updated DESC,code DESC")]
    return 200,result

def transact(job,data):
    header,_,files=data.partition(b"\n")
    msg=json.loads(header.decode("utf-8"))
    if not isinstance(msg,dict):raise ValueError()
    project=msg.get("project",DEFAULT)
    if not isinstance(project,str) or not PROJECT.fullmatch(project):raise ValueError()
    with closing(connect()) as db,db:
        op=msg.get("op")
        db.execute("BEGIN IMMEDIATE" if op in ("save","create","edit","archive","restore","field") else "BEGIN")
        if job=="projects":return portfolio(db,project,msg)
        if job not in LIMITS:raise ValueError()
        meta=db.execute("SELECT name,archived FROM projects WHERE code=?",(project,)).fetchone()
        if not meta:return 404,{"error":"请先新建或选择项目。"}
        if op=="file" and job=="29" and TOKEN.fullmatch(msg.get("asset","")):
            row=db.execute("SELECT body FROM media WHERE project=? AND token=?",(project,msg["asset"])).fetchone()
            return (200,row[0]) if row else (404,{"error":"印刷稿已变更。请刷新订单。"})
        if op=="read":
            row=db.execute("SELECT revision,payload FROM jobs WHERE project=? AND job=?",(project,job)).fetchone()
            return 200,{"version":row[0] if row else 0,"value":json.loads(row[1]) if row and row[1] else None}
        if op!="save" or type(msg.get("version")) is not int or "value" not in msg:raise ValueError()
        if meta["archived"]:return 409,{"error":"项目已归档，请在项目管理中恢复后继续。"}
        value=msg["value"]
        refs=validate(job,value)
        if value and value.get("sourceRev") and not REV.fullmatch(value["sourceRev"]):raise ValueError()
        current=db.execute("SELECT revision FROM jobs WHERE project=? AND job=?",(project,job)).fetchone()
        version=current[0] if current else 0
        if version!=msg["version"]:return 409,{"error":"另一窗口已更新此项目。请先导出修改，再刷新读取新版本。"}
        if job=="29":
            stored={row[0] for row in db.execute("SELECT token FROM media WHERE project=?",(project,))}
            offset=0
            for entry in msg.get("files",[]):
                token=entry["asset"]; size=entry["size"]
                if token not in refs or token in stored or type(size) is not int or not 0<size<=24*MiB or offset+size>len(files):raise ValueError()
                blob=memoryview(files)[offset:offset+size]
                if bytes(blob[:2])!=b"\xff\xd8" and bytes(blob[:8])!=b"\x89PNG\r\n\x1a\n" and not (bytes(blob[:4])==b"RIFF" and bytes(blob[8:12])==b"WEBP"):raise ValueError()
                db.execute("INSERT INTO media VALUES(?,?,?)",(project,token,blob))
                stored.add(token);offset+=size
            if offset!=len(files) or not refs.issubset(stored):raise ValueError()
            db.executemany("DELETE FROM media WHERE project=? AND token=?",[(project,t) for t in stored-refs])
        view=summary(job,value)
        payload=json.dumps(value,ensure_ascii=False,separators=(",",":"),allow_nan=False) if value is not None else None
        db.execute("INSERT OR REPLACE INTO jobs VALUES(?,?,?,?,?,?)",(project,job,version+1,payload,json.dumps(view),moment()))
        if job=="26" and value and meta["name"]=="首个项目" and version==0:
            db.execute("UPDATE projects SET name=?,version=version+1 WHERE code=?",(value["title"],project))
        event(db,project,job,"保存" if value is not None else "清空",version+1,view)
        return 200,{"version":version+1}

def handle(web, origin):
    job=web.path.split("/")[-1]
    if ((job not in LIMITS and job!="projects") or not web.valid() or web.headers.get("Origin")!=origin
            or web.headers.get("X-Chifang")!="workspace" or web.headers.get_content_type()!="application/octet-stream"
            or web.headers.get("Transfer-Encoding") or len(web.headers.get_all("Content-Length",[]))!=1):
        return web.send({"error":"请通过本机工作台访问。"},code=403)
    n=web.headers["Content-Length"]
    if not n.isdigit() or len(n)>9 or not 1<=int(n)<=LIMITS.get(job,MiB):
        return web.send({"error":"项目过大，未写入。请拆批处理并导出备份。"},code=413)
    try:
        web.connection.settimeout(50)
        with LOCK:
            data=web.rfile.read(int(n))
            if len(data)!=int(n):raise ValueError()
            status,reply=transact(job,data)
    except (TypeError, KeyError, ValueError, RecursionError, OverflowError, AttributeError):
        return web.send({"error":"项目数据校验失败，原记录已保留。"},code=422)
    except (OSError,sqlite3.Error):
        return web.send({"error":"无法读写项目库。请检查磁盘和权限。"},code=503)
    if isinstance(reply,bytes):return web.send(reply,"application/octet-stream",status)
    return web.send(reply,code=status)



