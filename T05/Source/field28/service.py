"""Separate staff-only LAN and optional HTTPS routes from the loopback manager."""
import ipaddress
import json
import os
import socket
import sqlite3
import threading
import time
from collections import defaultdict,deque
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from . import inbox,connector,settings

PAGE=Path(__file__).with_name('phone.html')
MAX=3600000
PRIVATE=tuple(ipaddress.ip_network(net) for net in ('192.168.0.0/16','172.16.0.0/12','10.0.0.0/8'))
def lan(ip):
    return any(ipaddress.ip_address(ip) in x for x in PRIVATE)

def windows_lan():
    import ctypes as c
    from ctypes import wintypes as w
    class Unicast(c.Structure):pass
    class Adapter(c.Structure):pass
    addr=c.POINTER(Unicast);adapter=c.POINTER(Adapter)
    Unicast._fields_=[('alignment',c.c_uint64),('next',addr),('sockaddr',c.c_void_p),('length',c.c_int)]
    Adapter._fields_=[('alignment',c.c_uint64),('next',adapter),('key',c.c_char_p),('first',addr),
                      ('anycast',c.c_void_p),('multicast',c.c_void_p),('dns',c.c_void_p),('suffix',w.LPWSTR),
                      ('description',w.LPWSTR),('name',w.LPWSTR),('mac',c.c_ubyte*8),('maclen',w.ULONG),
                      ('flags',w.ULONG),('mtu',w.ULONG),('kind',w.ULONG),('state',c.c_int)]
    size=w.ULONG(0)
    get=c.windll.iphlpapi.GetAdaptersAddresses
    get(socket.AF_INET,14,None,None,c.byref(size))
    buf=c.create_string_buffer(size.value)
    if get(socket.AF_INET,14,None,buf,c.byref(size)):return []
    cur=c.cast(buf,adapter);found=[]
    while cur:
        a=cur.contents;cur=a.next
        if a.state!=1 or a.kind not in (71,6):continue
        hint=((a.name or '')+' '+(a.description or '')).lower()
        if any(s in hint for s in ('virtual','hyper-v','vmware','vethernet','tap-','vpn','wsl','loopback','docker','tailscale','zerotier','bluetooth','虚拟')):continue
        ip=a.first
        while ip:
            v=ip.contents;ip=v.next
            if not v.sockaddr or v.length<8:continue
            s=socket.inet_ntoa(c.string_at(v.sockaddr+4,4))
            if lan(s):found.append((0 if a.kind==71 else 1,a.name or '局域网',s))
    return [(name,ip) for _,name,ip in sorted(found)]

def interfaces():
    try:
        if os.name=='nt':return windows_lan()
        return [('局域网',ip) for ip in sorted(set(socket.gethostbyname_ex(socket.gethostname())[2])) if lan(ip)]
    except (OSError,AttributeError,ValueError):return []

def body(req,limit):
    if req.headers.get_content_type()!='application/json' or req.headers.get('Transfer-Encoding') or len(req.headers.get_all('Content-Length',[]))!=1:raise ValueError()
    n=req.headers['Content-Length']
    if not n.isdigit() or len(n)>7 or not 2<=int(n)<=limit:raise ValueError()
    data=req.rfile.read(int(n))
    if len(data)!=int(n):raise ValueError()
    return json.loads(data.decode('utf-8'))

def staff(op,p):
    return inbox.run(inbox.employee,op,p)

class Staff(BaseHTTPRequestHandler):
    server_version='Chifang'
    sys_version=''
    def log_message(self,*args):pass
    def setup(self):
        super().setup()
        self.connection.settimeout(35)
    def reply(self,status,data):
        html=isinstance(data,bytes)
        if not html:data=json.dumps(data,ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type',('text/html' if html else 'application/json')+'; charset=utf-8')
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('Content-Security-Policy',"default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'")
        self.end_headers()
        try:self.wfile.write(data)
        except OSError:pass
    def allowed(self):
        return self.headers.get_all('Host')==[self.server.address] and self.server.limit(self.client_address[0])
    def do_GET(self):
        if not self.allowed() or self.path.split('?')[0] not in ('/field','/field/'):return self.reply(404,{'error':'请使用有效的员工二维码。'})
        self.reply(200,PAGE.read_bytes())
    def do_POST(self):
        if not self.allowed() or self.headers.get_all('Origin')!=['http://'+self.server.address]:
            return self.reply(403,{'error':'请使用员工扫码页。'})
        if self.path not in ('/field/api/info','/field/api/upload'):
            return self.reply(403,{'error':'仅允许员工打卡。'})
        op=self.path.rsplit('/',1)[1]
        try:p=body(self,MAX if op=='upload' else 2048)
        except (OSError,ValueError,RecursionError):return self.reply(400,{'error':'上传不完整或照片过大，请重试。'})
        self.reply(*staff(op,p))

class PhoneServer(ThreadingHTTPServer):
    allow_reuse_address=False
    request_queue_size=36
    def __init__(self,ip,port):
        self.times=defaultdict(deque);self.lock=threading.Lock();self.slots=threading.BoundedSemaphore(12)
        super().__init__((ip,port),Staff)
        self.address=ip+':'+str(self.server_port)
    def server_bind(self):
        if os.name=='nt':self.socket.setsockopt(socket.SOL_SOCKET,socket.SO_EXCLUSIVEADDRUSE,1)
        super().server_bind()
    def verify_request(self,request,peer):
        return lan(peer[0]) and self.slots.acquire(False)
    def process_request_thread(self,request,peer):
        try:super().process_request_thread(request,peer)
        finally:self.slots.release()
    def handle_error(self,request,client_address):pass
    def limit(self,ip):
        now=time.monotonic()
        with self.lock:
            q=self.times[ip]
            while q and q[0]<now-60:q.popleft()
            if len(q)>=120:return False
            q.append(now)
            if len(self.times)>512:self.times.pop(next(iter(self.times)))
            return True

class Bridge:
    def __init__(self):
        self.lock=threading.RLock();self.servers={};self.remote=None
        self.last=None;self.prepared=False;self.closed=False
        self.failed=False;self.drain_until=0
    def prepare(self):
        if not self.prepared:inbox.ensure();self.prepared=True
    def enable(self,force=False):
        # No listeners are opened before the first explicit publication.
        if self.closed:return
        if not force and self.last and time.monotonic()-self.last<20:return
        self.last=time.monotonic()
        targets=dict((ip,name) for name,ip in interfaces())
        for ip in list(self.servers):
            if ip not in targets:self.stop_server(ip)
        for ip,label in targets.items():
            if ip in self.servers:continue
            for port in range(18782,18792):
                try:srv=PhoneServer(ip,port)
                except OSError:continue
                self.servers[ip]=(label,srv)
                threading.Thread(target=srv.serve_forever,args=(.2,),daemon=True).start()
                break
        self.failed=len(self.servers)<len(targets)
        if not self.remote:self.remote=settings.start(staff)
    def stop_server(self,ip):
        _,srv=self.servers.pop(ip)
        srv.shutdown();srv.server_close()
    def stop(self):
        for ip in list(self.servers):self.stop_server(ip)
        if self.remote:self.remote.close();self.remote=None
        self.last=None
    def close(self):
        with self.lock:
            self.closed=True
            self.stop()
    def resume(self):
        try:
            with self.lock:
                if inbox.live():self.enable()
            while not self.closed:
                time.sleep(15)
                if self.last or self.remote:
                    with self.lock:
                        if self.closed:return
                        if not inbox.live():
                            if self.drain_until<=time.monotonic():self.stop()
                        else:self.enable()
        except (OSError,sqlite3.Error):return
    def run(self,op,p):
        if op in ("settings","configure","disable","probe"):return settings.handle(self,op,p,staff)
        with self.lock:
            self.prepare()
            out=inbox.desktop(op,p)
            if op=='photo':return out
            token=out.pop('_token')
            if token:
                self.drain_until=0
                self.enable(force=op=='publish')
                suffix='/field#'+token
                remote=self.remote
                if remote and remote.url:out['links'].append({'label':'异地 · 手机流量 / Wi-Fi','url':remote.url+suffix})
                for label,srv in self.servers.values():
                    out['links'].append({'label':'同一局域网 · '+label,'url':'http://'+srv.address+suffix})
                tips=[]
                if not remote:tips.append('异地入口尚未配置。内网码仅限可信的同一局域网。')
                elif remote.notice:tips.append(remote.notice)
                if not self.servers:tips.append('未找到可用的局域网地址，请检查电脑 Wi-Fi 或网线。')
                elif self.failed:tips.append('部分网络接口不可用，请检查网络。')
                out['notice']=' '.join(tips)
            elif op=='revoke' and not inbox.live():
                # Answer already-open phones with an explicit 410 for the next
                # few poll cycles. Deleted invitations cannot accept uploads.
                for ip in list(self.servers):self.stop_server(ip)
                self.last=None
                if self.remote:self.drain_until=time.monotonic()+35
            return out
    def handle(self,req,origin):
        if not req.valid() or req.headers.get_all('Origin')!=[origin] or req.headers.get('X-Chifang')!='workspace':
            return req.send({'error':'仅可通过公司本机工作台审批。'},code=403)
        try:
            req.connection.settimeout(15)
            msg=body(req,28000)
        except (ValueError,OSError,RecursionError):return req.send({'error':'请核对提交内容。'},code=400)
        status,data=inbox.run(self.run,req.path[len('/api/field28/'):],msg)
        return req.send(data,code=status)

