"""Local administrator settings. Never return the saved key to a browser."""
import os,json,subprocess,tempfile
from pathlib import Path
from . import connector,inbox
from workspace_db import DATA
PATH=DATA/'field-gateway.json'

def protect(value,decode=False):
    if os.name!='nt':
        raise inbox.Problem(422,'请在 Windows 工作台保存，其他系统可使用环境变量配置。')
    script="$ErrorActionPreference='Stop';$v=[Console]::In.ReadToEnd();"
    script+=("$s=ConvertTo-SecureString $v;[Console]::Write([Net.NetworkCredential]::new('',$s).Password)" if decode else
             "[Console]::Write((ConvertFrom-SecureString (ConvertTo-SecureString $v -AsPlainText -Force)))")
    try:
        result=subprocess.run([str(Path(os.environ['SystemRoot'])/'System32/WindowsPowerShell/v1.0/powershell.exe'),'-NoProfile','-NonInteractive','-Command',script],
            input=value.encode('ascii'),capture_output=True,creationflags=subprocess.CREATE_NO_WINDOW,timeout=8,check=True)
        if result.stdout:return result.stdout.decode('ascii').strip()
    except (subprocess.SubprocessError,OSError,ValueError):pass
    raise inbox.Problem(422,'无法使用当前 Windows 账户保护或读取密钥，请重新填写。')

def read():
    if PATH.exists():return json.loads(PATH.read_text(encoding='utf8'))
    return dict(url=os.getenv('CF_FIELD_URL',''),env=True)

def getkey(s):
    if s.get('env'):return os.getenv('CF_FIELD_KEY','')
    return protect(s['secret'],True) if s.get('secret') else ''

def write(s):
    PATH.parent.mkdir(exist_ok=True,parents=True)
    with tempfile.NamedTemporaryFile(dir=PATH.parent,delete=False) as f:
        f.write(json.dumps(s).encode())
    os.replace(f.name,PATH)

def start(callback):
    if not PATH.exists():return connector.start(callback)
    try:
        s=read()
        if s.get('url'):return connector.Connector(callback,s['url'],getkey(s))
    except (inbox.Problem,ValueError,OSError):return connector.Connector(callback,'invalid','')

def handle(bridge,op,p,staff):
    old=read()
    if op=='settings':
        return dict(url=old.get('url',''),saved=bool(old.get('secret') or old.get('env') and os.getenv('CF_FIELD_KEY')),
                    online=bool(bridge.remote and bridge.remote.url))
    if op=='disable':
        write({'url':''})
    else:
        raw=p.get('url','').strip().rstrip('/')
        key=p.get('key','').strip()
        if not key and raw and raw==old.get('url'):key=getkey(old)
        try:
            origin=connector.config(raw,key)
            if not origin.startswith('https://'):raise ValueError()
        except ValueError:raise inbox.Problem(422,'请填写企业 HTTPS 根地址和 32 至 128 位连接密钥。')
        if op=='probe':
            from http.client import HTTPSConnection,HTTPException
            c=HTTPSConnection(origin[8:],timeout=7)
            try:
                c.request('POST','/field/bridge/ready',b'{}',{'Content-Type':'application/json','Authorization':'Bearer '+key})
                r=c.getresponse()
                if r.status in (401,403):raise inbox.Problem(422,'企业网关拒绝连接，请核对密钥。')
                if r.status!=200 or json.loads(r.read(2048)).get('protocol')!=connector.HANDSHAKE:raise ValueError()
                return {'ok':True}
            except (HTTPException,OSError,ValueError,AttributeError):
                raise inbox.Problem(422,'连接失败，请检查域名、证书及企业网关是否运行。')
            finally:c.close()
        write({'url':origin,'secret':protect(key)})
    with bridge.lock:
        if bridge.remote:bridge.remote.close()
        bridge.remote=None
        if op=='configure' and inbox.live():bridge.remote=start(staff)
    return {'ok':True}

