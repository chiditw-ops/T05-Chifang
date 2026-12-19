"""Company-side photo and decision records. Never send a photo to a handset."""
import base64
import hashlib
import json
import re
import secrets
import sqlite3
import struct
from contextlib import closing
from datetime import datetime, timedelta, timezone
import workspace_db as work

MIB=1024**2
DEVICE=re.compile(r'[a-f0-9]{32}')
INVITE=re.compile(r'[A-Za-z0-9_-]{43}')
COLS='id,point,pointName,by,note,status,created,reviewed,comment,reviewer,nonce'
SCHEMA=(
    """CREATE TABLE IF NOT EXISTS field28_codes(
       project TEXT PRIMARY KEY REFERENCES projects(code), token TEXT UNIQUE NOT NULL,
       title TEXT NOT NULL, points TEXT NOT NULL, expires TEXT NOT NULL)""",
    """CREATE TABLE IF NOT EXISTS field28_receipts(
       id TEXT PRIMARY KEY, project TEXT NOT NULL REFERENCES projects(code),
       device TEXT NOT NULL, nonce TEXT NOT NULL, point TEXT NOT NULL, pointName TEXT NOT NULL,
       by TEXT NOT NULL, note TEXT NOT NULL, created TEXT NOT NULL, digest TEXT NOT NULL,
       photo BLOB NOT NULL, status TEXT NOT NULL CHECK(status IN ('pending','approved','rejected')),
       reviewer TEXT NOT NULL DEFAULT '', comment TEXT NOT NULL DEFAULT '', reviewed TEXT NOT NULL DEFAULT '',
       UNIQUE(project,device,nonce))""",
    "CREATE INDEX IF NOT EXISTS ix_f28_project ON field28_receipts(project,created DESC)",
    "CREATE INDEX IF NOT EXISTS ix_f28_device ON field28_receipts(project,device,point,created DESC)"
)

class Problem(Exception):
    def __init__(self,status,message):
        self.status=status
        super().__init__(message)

def require(value,message,status=422):
    if not value:raise Problem(status,message)

def txt(s,n,empty=False):
    require(isinstance(s,str) and len(s)<=n,'内容超长或格式不正确。')
    s=s.strip()
    require((empty or s) and not re.search(r'[\x00-\x08\x0b-\x1f\x7f\ud800-\udfff]',s),'请填写有效内容。')
    return s

def now():
    return datetime.now(timezone.utc)

def ensure():
    with closing(work.connect()) as db,db:
        db.execute('BEGIN IMMEDIATE')
        for sql in SCHEMA:db.execute(sql)

def live():
    with closing(work.connect()) as db:
        if not db.execute("SELECT 1 FROM sqlite_master WHERE name='field28_codes'").fetchone():return False
        return bool(db.execute('SELECT 1 FROM field28_codes c JOIN projects p ON c.project=p.code WHERE NOT p.archived AND c.expires>? LIMIT 1',(now().isoformat(),)).fetchone())

def points_for(names):
    require(isinstance(names,list) and len(names)<=80,'最多设置 80 个点位。')
    names=[work.clean(s,40) for s in names] or ['现场全景']
    require(len(names)==len(set(names)),'点位名称不能重复。')
    return [{'id':hashlib.sha256(name.encode()).hexdigest()[:20],'name':name} for name in names]

def jpeg(value):
    require(isinstance(value,str) and value.startswith('data:image/jpeg;base64,'),'请重新拍摄或选择可读取的照片。')
    try:body=base64.b64decode(value[23:],validate=True)
    except (ValueError,TypeError):raise Problem(422,'照片数据损坏，请重新选择。')
    require(150<len(body)<=2621440,'照片无效或超过 2.5 MB。',413)
    bad='照片格式有误，请重新拍摄。'
    require(body.startswith(b'\xff\xd8\xff') and body.endswith(b'\xff\xd9'),bad)
    # Accept browser canvas JPEG streams, check dimensions and marker boundaries.
    pos=2
    dims=False
    while pos+4<len(body):
        require(body[pos]==255,bad)
        pos+=1
        while pos<len(body) and body[pos]==255:pos+=1
        require(pos+3<len(body),bad)
        tag=body[pos];pos+=1
        size=int.from_bytes(body[pos:pos+2],'big')
        require(2<=size and pos+size<len(body),bad)
        if tag in (192,193,194):
            require(size>=11,bad)
            h,w=struct.unpack('>HH',body[pos+3:pos+7])
            require(32<=min(h,w) and max(h,w)<=2048,'请使用清晰度合适的现场照片。')
            dims=True
        if tag==218:
            require(dims and size>=6 and pos+size+3<len(body),bad)
            return body
        pos+=size
    raise Problem(422,bad)

def snapshot(db,project,profile):
    code=db.execute('SELECT * FROM field28_codes WHERE project=?',(project,)).fetchone()
    active=bool(code and code['expires']>now().isoformat() and not profile['archived'])
    rows=db.execute('SELECT '+COLS+' FROM field28_receipts WHERE project=? ORDER BY created DESC',(project,))
    return dict(active=active,project=project,title=code['title'] if code else profile['name'],
                points=json.loads(code['points']) if code else [],expires=code['expires'] if code else '',
                submissions=[dict(r) for r in rows],archived=bool(profile['archived']),
                _token=code['token'] if active else '',links=[],notice='')

def desktop(op,p):
    require(isinstance(p,dict) and isinstance(p.get('project'),str) and work.PROJECT.fullmatch(p['project']),'请选择项目。')
    project=p['project']
    with closing(work.connect()) as db,db:
        db.execute('BEGIN IMMEDIATE' if op in ('publish','revoke','review') else 'BEGIN')
        profile=db.execute('SELECT name,archived FROM projects WHERE code=?',(project,)).fetchone()
        require(profile,'项目不存在。',404)
        if op not in ('list','photo','revoke'):
            require(not profile['archived'],'项目已归档。',409)
        if op=='publish':
            title=work.clean(p.get('title') or profile['name'],48)
            points=points_for(p['points'])
            db.execute('INSERT OR REPLACE INTO field28_codes VALUES (?,?,?,?,?)',
                (project,secrets.token_urlsafe(32),title,json.dumps(points,ensure_ascii=False),(now()+timedelta(hours=24)).isoformat()))
        elif op=='revoke':
            db.execute('DELETE FROM field28_codes WHERE project=?',(project,))
        elif op=='photo':
            row=db.execute('SELECT photo FROM field28_receipts WHERE project=? AND id=?',(project,txt(p['id'],40))).fetchone()
            require(row,'这张照片不属于当前项目或已移除。',404)
            return {'photo':'data:image/jpeg;base64,'+base64.b64encode(row[0]).decode()}
        elif op=='review':
            status=p['status']
            require(status in ('approved','rejected'),'请选择通过或退回。')
            who=work.clean(p['reviewer'],20)
            comment=txt(p.get('comment',''),300,True)
            require(status!='rejected' or comment,'退回时请填写复拍要求。')
            cur=db.execute("""UPDATE field28_receipts SET status=?,reviewer=?,comment=?,reviewed=?
                WHERE id=? AND project=? AND status='pending'""",
                (status,who,comment,now().isoformat(),txt(p['id'],40),project))
            require(cur.rowcount==1,'记录已由他人处理或已失效，请刷新。',409)
        elif op!='list':
            raise Problem(404,'操作不存在。')
        return snapshot(db,project,profile)

def employee(op,p):
    require(op in ('info','upload') and isinstance(p,dict),'该入口仅支持员工提交。',403)
    require(isinstance(p.get('token'),str) and INVITE.fullmatch(p['token']),'打卡码无效，请重新扫码。',410)
    require(isinstance(p.get('device'),str) and DEVICE.fullmatch(p['device']),'设备标识无效，请刷新后重试。')
    device=p['device']
    with closing(work.connect()) as db,db:
        db.execute('BEGIN IMMEDIATE' if op=='upload' else 'BEGIN')
        code=db.execute("""SELECT c.* FROM field28_codes c JOIN projects p ON c.project=p.code
            WHERE c.token=? AND c.expires>? AND NOT p.archived""",(p['token'],now().isoformat())).fetchone()
        require(code,'二维码已失效或项目已结束，请向负责人索取新码。',410)
        project=code['project'];points=json.loads(code['points'])
        if op=='info':
            items=db.execute('SELECT '+COLS+' FROM field28_receipts WHERE project=? AND device=? ORDER BY created DESC',(project,device))
            return dict(project=project,title=code['title'],points=points,expires=code['expires'],
                        submissions=[dict(row) for row in items])
        require(set(p)=={'device','token','nonce','by','point','note','photo'},'请使用员工打卡页面上传。')
        nonce=p['nonce']
        require(isinstance(nonce,str) and DEVICE.fullmatch(nonce),'上传编号无效。')
        by=work.clean(p['by'],20);note=txt(p['note'],300,True)
        point=next((r for r in points if r['id']==p['point']),None)
        require(point,'该点位已变更，请重新扫码。',409)
        photo=jpeg(p['photo'])
        digest=hashlib.sha256(photo).hexdigest()
        prev=db.execute('SELECT id,digest,by,point,note FROM field28_receipts WHERE project=? AND device=? AND nonce=?',(project,device,nonce)).fetchone()
        if prev:
            require((prev['digest'],prev['by'],prev['point'],prev['note'])==(digest,by,point['id'],note),'提交内容已变更，请重试。',409)
            return {'ok':True,'id':prev['id']}
        latest=db.execute('SELECT status,digest FROM field28_receipts WHERE project=? AND device=? AND point=? ORDER BY created DESC LIMIT 1',
                          (project,device,point['id'])).fetchone()
        if latest:
            require(latest['status']=='rejected','此点位已有待审批或已通过的照片。',409)
            require(latest['digest']!=digest,'这张照片已退回，请根据要求重新拍摄。',409)
        usage=db.execute('SELECT count(*),coalesce(sum(length(photo)),0) FROM field28_receipts WHERE project=?',(project,)).fetchone()
        require(usage[0]<3000 and usage[1]+len(photo)<=2048*MIB,'项目照片存储已满，请联系负责人。',507)
        ident=secrets.token_hex(16)
        db.execute("""INSERT INTO field28_receipts
          (id,project,device,nonce,point,pointName,by,note,created,digest,photo,status)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,'pending')""",
          (ident,project,device,nonce,point['id'],point['name'],by,note,now().isoformat(),digest,photo))
        return {'ok':True,'id':ident}

def run(handler,op,payload):
    try:return 200,handler(op,payload)
    except Problem as e:return e.status,{'error':str(e)}
    except (ValueError,TypeError,KeyError,AttributeError,RecursionError,OverflowError):
        return 422,{'error':'信息不完整或格式有误，请核对后重试。'}
    except (OSError,sqlite3.Error):
        return 503,{'error':'公司项目库暂不可用，请检查磁盘空间后重试。'}

