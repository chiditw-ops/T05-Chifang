'use strict';
// Store the current project, references and decisions. Never upload a handset photo.
// Do not persist administrator secrets, invitation tokens or arbitrary file paths.
const fs=require('node:fs'),os=require('node:os'),http=require('node:http'),crypto=require('node:crypto'),path=require('node:path'),QR=require('./qr');
const uid=()=>crypto.randomBytes(24).toString('base64url');
const priv=v=>/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(v);
const addresses=()=>[...new Set(Object.values(os.networkInterfaces()).flat().filter(v=>v.family==='IPv4'&&!v.internal&&priv(v.address)).map(v=>v.address))];
function code(url){
 const q=new QR(0,1);q.addData(url);q.make();let w=q.modules.length+8;
 return '<svg viewBox="0 0 '+w+' '+w+'" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path d="'+q.modules.map((r,y)=>r.map((a,x)=>a?'M'+(x+4)+' '+(y+4)+'h1v1h-1Z':'').join('')).join('')+'"/></svg>'
}
const asset=n=>fs.readFileSync(path.join(__dirname,n),'utf8');
const text=(s,n)=>typeof s==='string'&&s.trim().length>0&&s.length<=n&&!/[\x00-\x1f\x7f]/.test(s)&&!s.includes('base64,');
const exact=(p,keys)=>p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(p).length===keys.length&&keys.every(k=>Object.hasOwn(p,k));
function decode(data){
 const ids=['projectId','sourceRev'].filter(k=>Object.hasOwn(data||{},k));
 if(!exact(data,['format','title','points',...ids])||ids.some(k=>typeof data[k]!=='string'||!/^[A-Za-z0-9_-]{0,80}$/.test(data[k]))||data.format!=='CF-SITE-1'||!text(data.title,34)||!Array.isArray(data.points)||!data.points.length||data.points.length>80)return;
 const points=[];
 for(const p of data.points){
  if(!exact(p,['name','ref'])||!text(p.name,40)||points.some(r=>r.name===p.name.trim())||typeof p.ref!=='string'||p.ref.length>=250000)return;
  if(p.ref&&(!/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(p.ref)||!Buffer.from(p.ref.slice(23),'base64').subarray(-2).equals(Buffer.from([255,217]))))return;
  points.push({name:p.name.trim(),ref:p.ref,ver:0,auto:2,by:'',time:'',reason:'',diff:null,manual:0,checked:'',reviewer:'',basis:''})
 }
 return {id:uid(),publicId:crypto.randomBytes(16).toString('base64url'),rev:1,projectId:data.projectId||'',sourceRev:data.sourceRev||'',title:data.title.trim(),points};
}
const now=()=>new Date().toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
async function start({port=8798,local=false,dbFile=null}={}){
 const offline=asset('../28.html');
 // Reuse the production comparison and report functions. Do not initialize
 // the single-user database or load its UI in a collaboration session.
 const field=asset('../src/28.js');
 const header=field.indexOf("if(typeof document!=='undefined'){");
 const pixelsStart=field.indexOf('const SIDE=',header);
 const pixelsEnd=field.indexOf('function valid(p)',pixelsStart);
 if(header<0||pixelsStart<header||pixelsEnd<=pixelsStart)
   throw Error('请使用本版本随附的 src/28.js 和 src/studio.js。');
 const shared=[asset('../src/studio.js'),field.slice(0,header),field.slice(pixelsStart,pixelsEnd)].join('\n');
 const admin=uid(),shell=asset('room.html')
   .replace('/*__STYLE__*/',()=>[asset('room.css'),asset('appearance.css'),asset('room-dark.css')].join('\n'))
   .replace('/*__APPEARANCE__*/',()=>asset('appearance.js')),script=asset('room.js');
 let token='',room=null,links=[],origin='',servers=[],memo=new Map();
 const {DatabaseSync}=require('node:sqlite');
 const dataDir=process.env.CF_DATA_DIR||path.join(process.env.LOCALAPPDATA||path.join(os.homedir(),'.local','share'),'Chifang','T05');
 if(!dbFile){fs.mkdirSync(dataDir,{recursive:true});dbFile=path.join(dataDir,'field.sqlite3')}
 const db=new DatabaseSync(dbFile);
 db.exec('PRAGMA secure_delete=ON; PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS field_session (id INTEGER PRIMARY KEY, payload TEXT NOT NULL, updated_utc TEXT NOT NULL)');
 const read=db.prepare('SELECT payload FROM field_session WHERE id=1');
 const write=db.prepare('INSERT OR REPLACE INTO field_session VALUES(1,?,CURRENT_TIMESTAMP)');
 const remove=db.prepare('DELETE FROM field_session WHERE id=1');
 function restore(){
  const row=read.get();
  if(row){
   const saved=JSON.parse(row.payload);room=saved.room;memo=new Map(saved.memo);
   if(!room.publicId){room.publicId=crypto.randomBytes(16).toString('base64url');write.run(JSON.stringify(saved))}
  }
  else{room=null;memo.clear()}
 }
 function commit(s){
  try{
   if(room)write.run(JSON.stringify({room,memo:[...memo]}));else remove.run();
   return respond(s,{ok:true})
  }catch{
   restore();
   return respond(s,{error:'数据库写入失败，请检查磁盘后重试。'},503)
  }
 }
 const joinLink=base=>base+'/join#'+token;
 function page(owner){
  return shell.replace('/*__BOOT__*/',()=>'const ADMIN='+JSON.stringify(owner?admin:'')+';\n'+shared+'\n'+script)
 }
 const phone=page(false),dashboard=page(true);
 function respond(s,data,code=200,html=false){
  if(s.destroyed||s.writableEnded)return;
  s.writeHead(code,{'Content-Type':html?'text/html;charset=utf-8':'application/json;charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; img-src blob: data:; connect-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"});
  s.end(html?data:JSON.stringify(data))
 }
 function rotate(){token=uid();links=servers.slice(1).map(({base})=>({href:joinLink(base),qr:code(joinLink(base))}))}
 function handler(loop){return async(r,s)=>{
  const no=(n=403,error='权限不足')=>respond(s,{error},n);
  try{
   const here=r.socket.localAddress+':'+r.socket.localPort;
   if(r.headers.host!==here||!(loop?r.socket.remoteAddress==='127.0.0.1':priv(r.socket.remoteAddress)))return no();
   if(r.method==='GET'){
    if(r.url==='/join')return respond(s,phone,200,true);
    if(loop&&r.url==='/')return respond(s,dashboard,200,true);
    if(r.url==='/single')return respond(s,offline,200,true);
    return no(404,'页面不存在')
   }
   if(r.method!=='POST'||r.headers.origin!=='http://'+here||r.headers['content-type']!=='application/json'||r.headers['transfer-encoding'])return no();
   const key=r.headers['x-site-key'],owner=loop&&key===admin;
   if(!owner&&(!token||key!==token))return no(410,'链接已失效，请向负责人重新扫码');
   const op=r.url;
   if(!['/result','/state'].includes(op)&&!owner)return no();
   const limit=op==='/publish'?3500000:1400;
   if(!/^\d{1,7}$/.test(r.headers['content-length'])||Number(r.headers['content-length'])>limit)return no(413,'请缩小交接单或照片');
   const chunks=[];for await(const c of r)chunks.push(c);
   const p=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   if(!owner&&key!==token)return no(410,'链接已失效，请向负责人重新扫码');
   if(!p||typeof p!=='object')return no(422,'数据格式错误');
   if(op==='/state'){
    if(!room)return respond(s,{empty:true});
    if(p.id===room.id&&p.rev===room.rev&&(!owner||p.invite===token))return respond(s,{same:true});
    const full=p.id!==room.id;
    return respond(s,{id:room.id,rev:room.rev,title:room.title,points:room.points.map(({ref,...rest})=>full?{...rest,ref}:rest),...(owner?{roomId:room.publicId,projectId:room.projectId||'',sourceRev:room.sourceRev||'',invite:token,links,local:joinLink(origin)}:{})})
   }
   if((room?.id||'')!==p.id)return no(409,'项目已变更，请重新打开');
   if(op==='/publish'){
    const next=decode(p.data);if(!next)return no(422,'交接文件或点位格式不正确');
    if(room&&room.rev!==p.rev)return no(409,'项目进度刚有更新，请先导出');
    room=next;memo.clear();rotate();return commit(s)
   }
   if(!room)return no(410,'项目已结束');
   if(op==='/rotate'){rotate();return respond(s,{ok:true})}
   if(op==='/end'){if(p.rev!==room.rev)return no(409,'项目进度刚有更新，请先导出');room=null;token='';links=[];memo.clear();return commit(s)}
   const review=op==='/review',dispatch=op==='/dispatch';
   if(!review&&!dispatch&&op!=='/result')return no(404,'不存在');
   const row=Number.isInteger(p.index)&&room.points[p.index], fields=['id','index','ver','nonce','by'];
   if(!row||!exact(p,fields.concat(dispatch?['owner','due','reason']:review?['manual','basis']:['auto','reason','diff']))||!text(p.by,20)||!text(p.nonce,60))return no(422,'提交资料不完整');
   const repeat=memo.get(p.nonce);
   if(repeat)return repeat===JSON.stringify(p)?respond(s,{ok:true}):no(409,'重复请求');
   if(p.ver!==row.ver)return no(409,'该点位已被更新，本次未覆盖，请核对后重新打卡');
   const task=row.ticket,by=p.by.trim(),time=now();
   function log(action,info){
    row.taskLog=[...(row.taskLog||[]).slice(-39),{action,by,time,...info}];
   }
   if(dispatch){
    if(!text(p.owner,20)||!text(p.reason,100)||!text(p.due,24)||!Number.isFinite(Date.parse(p.due))||new Date(p.due).toISOString()!==p.due||Date.parse(p.due)<=Date.now())return no(422,'请填写整改人、整改要求和未来的截止时间。');
    const fresh=!task||task.state==='closed';
    row.ticket={state:'open',owner:p.owner.trim(),by,reason:p.reason.trim(),due:p.due,
     id:fresh?'SG-'+(p.index+1)+'-'+(row.ver+1):task.id,round:fresh?0:task.round};
    log(task?.state==='open'?'调整派工':row.by?'退回复拍':'派工',{owner:row.ticket.owner,reason:row.ticket.reason,due:p.due});
    Object.assign(row,{manual:0,reviewer:'',basis:'',checked:''});
   }else if(review){
    if(!row.by||![1,3].includes(p.manual)||!text(p.basis,100))return no(422,'请先打卡并填写复核依据');
    if(task&&(task.state!=='review'||p.manual!==1))return no(409,'需整改人重新打卡后方可签认，返工请重新派工。');
    if(task)task.state='closed';
    log(p.manual===1?'签认完成':'复核不符',{reason:p.basis});
    Object.assign(row,{manual:p.manual,reviewer:by,checked:time,basis:p.basis});
   }else{
    if(![1,3,4].includes(p.auto)||(!row.ref&&p.auto!==4)||!text(p.reason,100)||!(p.diff===null||Number.isInteger(p.diff)&&p.diff>=0&&p.diff<=100))return no(422,'打卡状态不正确');
    if(task){
     if(task.state!=='open'||task.owner!==by)return no(409,'仅当前待办的指定班组可以提交，请检查派工状态及班组名。');
     task.state='review';task.round++;log('打卡待签认',{reason:p.reason});
    }
    Object.assign(row,{shotVer:row.ver+1,auto:p.auto,by,time,diff:p.diff,reason:p.reason,manual:0,basis:'',reviewer:'',checked:''})
   }
   row.ver++;room.rev++;memo.set(p.nonce,JSON.stringify(p));if(memo.size>600)memo.delete(memo.keys().next().value);
   commit(s)
  }catch{return no(400,'请求读取失败，请稍后重试')}
 }}
 async function bind(ip){
  const srv=http.createServer({requestTimeout:15000,headersTimeout:10000},handler(ip==='127.0.0.1'));
  await new Promise((ok,fail)=>{srv.once('error',fail);srv.listen(port,ip,ok)});
  port=srv.address().port;const base='http://'+ip+':'+port;
  servers.push({srv,base});return base
 }
 origin=await bind('127.0.0.1');
 if(!local)for(const ip of addresses())try{await bind(ip)}catch{console.warn('未能绑定 '+ip)}
 restore();if(room)rotate();
 return {origin,close:async()=>{db.close();room=null;links=[];token='';memo.clear();await Promise.all(servers.map(({srv})=>new Promise(ok=>{srv.close(ok);srv.closeAllConnections?.()})))}}
}
module.exports={start};
if(require.main===module){
 const test=process.argv.includes('--test');
 start(test?{port:0,local:true,dbFile:':memory:'}:{}).then(async({origin,close})=>{
  if(!test){
   if(process.platform==='win32'&&process.argv.includes('--open')){
    const child=require('node:child_process').spawn('rundll32.exe',['url.dll,FileProtocolHandler',origin+'/'],{windowsHide:true,stdio:'ignore',detached:true});
    child.on('error',()=>console.log('请在浏览器打开下方地址。'));child.unref()
   }
   console.log(origin+'/　仅供项目内部可信 Wi-Fi。Ctrl+C 保留进度，重启需重新扫码。');return}
  const assert=require('node:assert/strict');
  try{
   const res=await fetch(origin+'/'),html=await res.text();assert.equal(res.status,200);
   const secret=html.match(/const ADMIN="([\w-]+)"/)[1];
   const api=async(route,data,key=secret)=>fetch(origin+route,{method:'POST',headers:{Origin:origin,'X-Site-Key':key,'Content-Type':'application/json'},body:JSON.stringify(data)});
   assert.equal((await api('/state',{},'bad')).status,410);
   assert.equal((await api('/publish',{id:'',data:{format:'CF-SITE-1',title:'测试工程',points:[{name:'入口',ref:''},{name:'主舞台',ref:''}]}})).status,200);
   const state=await (await api('/state',{})).json(),k=state.invite;
   const a={id:state.id,index:0,ver:0,nonce:uid(),auto:4,reason:'待核对',diff:null,by:'甲'};
   assert.equal((await api('/result',a,k)).status,200);
   assert.equal((await api('/result',a,k)).status,200);
   assert.equal((await api('/result',{...a,nonce:uid()},k)).status,409);
   assert.equal((await api('/result',{...a,index:1,nonce:uid()},k)).status,200);
   assert.equal((await api('/result',{...a,nonce:uid(),photo:'no'},k)).status,422);
   assert.equal((await api('/rotate',{id:state.id},k)).status,403);
   assert.equal((await api('/rotate',{id:state.id})).status,200);
   assert.equal((await api('/state',{},k)).status,410);
   assert.equal((await api('/end',{id:state.id,rev:3})).status,200);
   assert((await (await api('/state',{})).json()).empty);
   console.log('Phone service loopback PASS · auth / same-point conflicts / retry / session isolation')
  }finally{await close()}
 }).catch(e=>{console.error(e.message);process.exitCode=1})
}

