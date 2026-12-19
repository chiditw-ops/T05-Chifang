"""Transactional, single-workstation project store. No access outside the local API."""
from contextlib import closing
import json
import os
from pathlib import Path
import re
import sqlite3
import threading

MiB = 1024 * 1024
LIMITS = {"26": 64*MiB, "27": 2*MiB, "28": 128*MiB, "29": 128*MiB}
DATA = Path(os.environ.get("CF_DATA_DIR") or
            Path(os.getenv("LOCALAPPDATA") or Path.home()/".local"/"share")/"Chifang"/"T05")
DB = DATA / "workspace.sqlite3"
LOCK = threading.BoundedSemaphore(2)
TOKEN = re.compile(r"^[a-f0-9]{32}$")

def connect():
    DATA.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(DB, timeout=12)
    db.execute("PRAGMA secure_delete=ON")
    db.execute("CREATE TABLE IF NOT EXISTS current_job (job TEXT PRIMARY KEY, revision INTEGER NOT NULL, payload TEXT, updated_utc TEXT NOT NULL)")
    db.execute("CREATE TABLE IF NOT EXISTS artwork (token TEXT PRIMARY KEY, body BLOB NOT NULL)")
    return db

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

def transact(job, data):
    header, _, files=data.partition(b"\n")
    msg=json.loads(header.decode("utf-8"))
    if not isinstance(msg,dict):
        raise ValueError()
    with closing(connect()) as db, db:
        op=msg.get("op")
        if op=="file" and job=="29" and TOKEN.fullmatch(msg.get("asset","")):
            row=db.execute("SELECT body FROM artwork WHERE token=?",(msg["asset"],)).fetchone()
            return (200,row[0]) if row else (404,{"error":"印刷稿已变更。请刷新订单。"})
        if op=="read":
            row=db.execute("SELECT revision,payload FROM current_job WHERE job=?",(job,)).fetchone()
            return 200,{"version":row[0] if row else 0,"value":json.loads(row[1]) if row and row[1] else None}
        if op!="save" or type(msg.get("version")) is not int or "value" not in msg:
            raise ValueError()
        refs=validate(job,msg["value"])
        db.execute("BEGIN IMMEDIATE")
        current=db.execute("SELECT revision FROM current_job WHERE job=?",(job,)).fetchone()
        version=current[0] if current else 0
        if version!=msg["version"]:
            return 409,{"error":"另一窗口已更新此项目。请先导出修改，再刷新读取新版本。"}
        if job=="29":
            stored={row[0] for row in db.execute("SELECT token FROM artwork")}
            offset=0
            for entry in msg.get("files",[]):
                token=entry["asset"]
                size=entry["size"]
                if token not in refs or token in stored or type(size) is not int or not 0<size<=24*MiB or offset+size>len(files):
                    raise ValueError()
                blob=memoryview(files)[offset:offset+size]
                if bytes(blob[:2])!=b"\xff\xd8" and bytes(blob[:8])!=b"\x89PNG\r\n\x1a\n" and not (bytes(blob[:4])==b"RIFF" and bytes(blob[8:12])==b"WEBP"):
                    raise ValueError()
                db.execute("INSERT INTO artwork VALUES(?,?)",(token,blob))
                stored.add(token)
                offset+=size
            if offset!=len(files) or not refs.issubset(stored):
                raise ValueError()
            db.executemany("DELETE FROM artwork WHERE token=?",[(t,) for t in stored-refs])
        payload=json.dumps(msg["value"],ensure_ascii=True,separators=(",",":"),allow_nan=False) if msg["value"] is not None else None
        db.execute("INSERT OR REPLACE INTO current_job VALUES(?,?,?,CURRENT_TIMESTAMP)",(job,version+1,payload))
        return 200,{"version":version+1}

def handle(web, origin):
    job=web.path.split("/")[-1]
    if (job not in LIMITS or not web.valid() or web.headers.get("Origin")!=origin
            or web.headers.get("X-Chifang")!="workspace" or web.headers.get_content_type()!="application/octet-stream"
            or web.headers.get("Transfer-Encoding") or len(web.headers.get_all("Content-Length",[]))!=1):
        return web.send({"error":"请通过本机工作台访问。"},code=403)
    n=web.headers["Content-Length"]
    if not n.isdigit() or len(n)>9 or not 1<=int(n)<=LIMITS[job]:
        return web.send({"error":"项目过大，未写入。请拆批处理并导出备份。"},code=413)
    try:
        web.connection.settimeout(50)
        with LOCK:
            data=web.rfile.read(int(n))
            if len(data)!=int(n):raise ValueError()
            status,reply=transact(job,data)
    except (TypeError, KeyError, ValueError, RecursionError):
        return web.send({"error":"项目数据校验失败，原记录已保留。"},code=422)
    except (OSError,sqlite3.Error):
        return web.send({"error":"无法读写项目库。请检查磁盘和权限。"},code=503)
    if isinstance(reply,bytes):return web.send(reply,"application/octet-stream",status)
    return web.send(reply,code=status)

