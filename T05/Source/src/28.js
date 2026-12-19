'use strict';
const labels28=['全部','已完成','缺项','与效果图不符','待复核'];
// Mean absolute RGB error plus a gradient term. The reported index is a heuristic, not a probability.
function compare(a,b){
 let color=0,edge=0;
 const side=Math.sqrt(a.length/4);
 for(let i=0;i<a.length;i+=4){
  for(let j=0;j<3;j++){
   color+=Math.abs(a[i+j]-b[i+j]);
   if(i>=4&&(i/4)%side)edge+=Math.abs((a[i+j]-a[i+j-4])-(b[i+j]-b[i+j-4]))
  }
 }
 return Math.min(100,Math.round((color+.42*edge)/(a.length/4*3*255)*100))
}
function status(r){return !r.live?2:r.manual||r.decision||(!r.ref||r.diff==null?4:r.auto||(r.diff>27?3:1))}
function counts(rows){const a=[rows.length,0,0,0,0];rows.forEach(r=>a[status(r)]++);return a}
function safeCell(x){const s=String(x).replace(/[\r\n\t\0]/g,' ');return '"'+(/^\s*[+=@＝＋－＠-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'}
function report(project){
 const n=counts(project.rows),head=['项目','点位','状态','打卡时间','施工人员','差异指数','判定来源','备注','初筛结论','复核人（自填）','复核时间','复核依据','AI 结论','AI 依据','建议点位','模型','核对时间'];
 const data=project.rows.map(r=>[project.name,r.name,labels28[status(r)],r.time||'',r.by||'',r.diff==null?'':r.diff,r.manual?'人工':r.ai?'AI 视觉与本机核对':r.live?'本机初筛':'未提交',r.note||'',r.reason||'',r.reviewer||'',r.checked||'',r.basis||'',({match:'相符',mismatch:'不符',review:'待复核',missing:'缺项'})[r.ai?.status]||'',r.ai?.reason||r.aiError||'',r.ai?.matchedPoint||'',r.ai?.model||'',r.ai?.at||'']);
 const total=['汇总',n[0]+' 个点位',...n.slice(1).map((v,i)=>labels28[i+1]+' '+v),'完成率 '+Math.round(100*n[1]/n[0])+'%'];
 while(total.length<head.length)total.push('');
 return '\uFEFF'+[head,...data,total].map(line=>line.map(safeCell).join(',')).join('\r\n')
}
if(typeof document!=='undefined'){
const key28='cfT05-field-project-28-v1';
function emptyProject28(){return {name:'',worker:'',rows:[]}}
const SIDE=96;
async function pixels(src){
 const im=new Image();im.src=src;await im.decode();const c=document.createElement('canvas');c.width=c.height=SIDE;
 const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(im,0,0,SIDE,SIDE);
 return {data:x.getImageData(0,0,SIDE,SIDE).data,ratio:im.width/im.height,size:Math.min(im.width,im.height)}
}
// A small reversed arrow can be lost in the whole-image average. Check 12×12 and 24×24 local patches
// and global color shifts separately. Exposure differences alone require human review.
function inspect(a,b){
 const A=a.data,B=b.data,n=SIDE*SIDE,diff=compare(A,B);
 let m=0,k=0,s=0,t=0;
 for(let i=0;i<n*4;i+=4){
  const x=.3*A[i]+.59*A[i+1]+.11*A[i+2],y=.3*B[i]+.59*B[i+1]+.11*B[i+2];
  m+=x;k+=y;s+=x*x;t+=y*y
 }
 m/=n;k/=n;
 const spreadA=Math.sqrt(Math.max(0,s/n-m*m)),spreadB=Math.sqrt(Math.max(0,t/n-k*k));
 let sum=0,max=0,ink=0;
 const blocks=new Float32Array(144),details=new Float32Array(576),scale=k>0?m/k:1;
 for(let i=0;i<n;i++){
  const p=i*4,v=(Math.abs(A[p]-B[p])+Math.abs(A[p+1]-B[p+1])+Math.abs(A[p+2]-B[p+2]))/765;
  sum+=v;
  const block=((i%SIDE)>>3)+12*Math.floor(i/(SIDE*8));
  const fine=((i%SIDE)>>2)+24*Math.floor(i/(SIDE*4));max=Math.max(max,blocks[block]+=100*v/64,details[fine]+=100*v/16);
  for(let j=p;j<p+3;j++)ink+=Math.abs(A[j]-B[j]*scale)
 }
 const delta=100*sum/n,local=Math.round(max),light=100*ink/(765*n);
 const result=(auto,reason)=>({auto,reason,diff});
 if(Math.min(a.size,b.size)<64)return result(4,'画面过小，请重新拍摄');
 if(spreadB<6&&spreadA>=15)return result(3,'现场缺少可辨识轮廓，请核查缺件或遮挡');
 if(spreadA<6||spreadB<6)return result(4,'画面细节不足，无法可靠比对');
 if(Math.abs(Math.log(b.ratio/a.ratio))>.18)return result(4,'构图比例差异大，请对齐角度重拍');
 if(delta>5&&light<4&&Math.abs(m-k)>16)return result(4,'整体明暗有变化，请人工确认');
 if(delta>=12||diff>20)return result(3,'主色或整体布局差异明显');
 if(local>=26)return result(3,'局部图形差异明显，检查缺件与方向');
 if(delta>=3||local>=11||diff>6)return result(4,'存在局部差异，请核对细节与拍摄角度');
 return result(1,'画面接近，初筛通过')
}
async function examine(r){
 if(!r.live||!r.ref){Object.assign(r,{diff:null,auto:r.live?4:2,reason:r.live?'缺少效果图，请补图后再比对':'尚未打卡'});return}
 Object.assign(r,inspect(...await Promise.all([pixels(r.ref),pixels(r.live)])))
}
// Compare the photograph with all references, not just the selected tile.
// Signatures are ephemeral; never include images in status messages or exports.
const signatures28=new WeakMap();
async function lookup28(r,key){
 if(typeof r?.[key]!=='string'||!r[key])return null;
 let memo=signatures28.get(r);if(!memo){memo={};signatures28.set(r,memo)}
 if(memo[key]?.src===r[key])return memo[key].promise;
 const promise=pixels(r[key]).catch(()=>null);
 memo[key]={src:r[key],promise};return promise
}
async function matchChecklist28(row,rows,index){
 if(!row.live)return;
 const b=await lookup28(row,'live');if(!b)return;
 const own=row.ref?await lookup28(row,'ref'):null;
 const home=own?inspect(own,b):null;
 let dup='',best=null;
 for(let j=0;j<rows.length;j++){
  if(j===index)continue;
  const q=rows[j];if(!q)continue;
  if(typeof q.live==='string'&&q.live){
   if(row.live===q.live)dup=q.name;
   else if(!dup){
    const taken=await lookup28(q,'live');
    if(taken&&Math.abs(Math.log(taken.ratio/b.ratio))<.01&&compare(taken.data,b.data)===0&&inspect(taken,b).auto===1)dup=q.name
   }
  }
  if(!q.ref||home?.auto===1)continue;
  const target=await lookup28(q,'ref');if(!target)continue;
  const score=inspect(target,b);
  if(score.auto===1&&(!best||score.diff<best.diff))best={name:q.name,diff:score.diff}
 }
 if(best){
  row.auto=own?3:4;row.wrongPoint=best.name;row.reason=('疑似拍错点位，更接近「'+best.name+'」的参考图。请确认位置后重新打卡。').slice(0,100)
 }else if(dup){
  row.duplicate=dup;row.auto=home?.auto===3?3:4;
  row.reason=('与「'+dup+'」的打卡照重复，请核实是否误用同一张照片。').slice(0,100)
 }
}


function valid(p){
 if(p?.name===''&&p.worker===''&&Array.isArray(p.rows)&&p.rows.length===0)return true;
 const field=(s,len)=>typeof s==='string'&&s.trim()&&s.length<=len&&!/[\r\n\0]/.test(s);
 return !!p&&field(p.name,48)&&field(p.worker,20)&&Array.isArray(p.rows)&&p.rows.length>=1&&p.rows.length<=80&&
 p.rows.every(r=>r&&field(r.name,40)&&[r.live,r.ref].every(x=>!x||typeof x==='string'&&x.length<4300000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(x))&&
 (!r.manual||[1,3].includes(r.manual))&&(!r.auto||[1,2,3,4].includes(r.auto)))&&new Set(p.rows.map(r=>r.name)).size===p.rows.length
}
let db,proj,filter=0,rev=0,channel,backend='memory',busy=false,syncPending=false;
const conflict='另一页面已修改项目，已停止覆盖。请按最新记录重试。';
function openDB(){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(key28,1);
  req.onupgradeneeded=()=>{for(const k of ['project','points','originals'])if(!req.result.objectStoreNames.contains(k))req.result.createObjectStore(k)};
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('浏览器繁忙'))
 })
}
function readProject(){
 if(backend==='sqlite')return cfDB.read().then(v=>v?{...v,ver:cfDB.version}:null);
 if(backend==='memory')return null;
 if(backend==='local')return load(key28,null);
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(['project','points'],'readonly'),meta=tx.objectStore('project').get(1),rows=tx.objectStore('points').getAll();
  tx.oncomplete=()=>{
   const p=meta.result;if(!p)return resolve(null);
   try{const index=new Map(rows.result.map(r=>[r.name,r]));resolve({name:p.name,worker:p.worker,ver:p.ver,rows:p.keys.map(key=>index.get(key))})}catch{reject(Error('本机记录无法解析'))}
  };
  tx.onabort=()=>reject(tx.error||Error('读取失败'))
 })
}
// The version check and all writes are in the same transaction. Only changed points are copied.
async function writeProject(next){
 if(!valid(next))throw Error('请检查点位名称、重复项、照片与项目资料。');
 if(backend==='sqlite'){
  if(cfDB.version!==rev)throw Error(conflict);
  try {await cfDB.save(next)} catch(e){if(e.status===409)throw Error(conflict);throw e}
  if(db)try{
    await new Promise((resolve,reject)=>{
      const tx=db.transaction('originals','readwrite'), originals=tx.objectStore('originals'),keep=new Set(references28(next));
      for(const k of references28(proj))if(!keep.has(k))originals.delete(k);
      for(const k of keep)if(originals28.has(k))originals.put(originals28.get(k),k);
      tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)
    });
    originals28.clear()
  }catch{say('本机已保留比对副本，浏览器无法另存原件，请备份上传文件。',true)}
 }
 if(backend==='local'){
  if((load(key28,null)?.ver||0)!==rev)throw Error(conflict);
  if(!persist(key28,{...next,ver:rev+1}))throw Error('浏览器可用空间不足，原记录仍保留。')
 }
 if(backend==='idb')await new Promise((resolve,reject)=>{
  const tx=db.transaction(['project','points','originals'],'readwrite'),meta=tx.objectStore('project'),points=tx.objectStore('points'),request=meta.get(1);
  let changed=false;
  request.onsuccess=()=>{
   if((request.result?.ver||0)!==rev){changed=true;tx.abort();return}
   const originals=tx.objectStore('originals'),keep=new Set(references28(next));
   for(const k of references28(proj))if(!keep.has(k))originals.delete(k);
   for(const k of keep)if(originals28.has(k))originals.put(originals28.get(k),k);
   const keys=next.rows.map(x=>x.name),existing=new Set(proj?.rows||[]);
   for(const name of request.result?.keys||[])if(!keys.includes(name))points.delete(name);
   for(const r of next.rows)if(!existing.has(r))points.put(r,r.name);
   meta.put({name:next.name,worker:next.worker,keys,ver:rev+1},1)
  };
  tx.oncomplete=resolve;tx.onabort=()=>reject(Error(changed?conflict:'本机写入失败，请检查空间和浏览器存储权限。'))
 });
 if(backend==='idb')originals28.clear();else{const keep=new Set(references28(next));for(const k of originals28.keys())if(!keep.has(k))originals28.delete(k)}
 if(changed28(proj,next))disarm28();
 proj=next;rev++;
 try{channel?.postMessage(rev)}catch{}
}
function say(s,error=false){$('announce').textContent=s;$('announce').classList.toggle('error',error)}
function saved(){
 $('saved').textContent=(backend==='memory'?'临时模式，关闭页面即丢失，请先导出':backend==='sqlite'?'已保存至本机项目库':backend==='idb'?'已保存至本机':'已保存至浏览器，容量有限')+' · '+proj.worker;
 $('saved').classList.toggle('error',backend==='memory')
}
let updating28=false;
async function updateFromDisk(){
 if(!proj||backend==='memory'||cfDB.dirty||updating28)return;
 if(busy){syncPending=true;return}
 try{
  updating28=true;const next=await readProject();
  if(!next||next.ver<=rev||busy)return;
  if(!valid(next))throw Error('记录异常');
  disarm28();rev=next.ver;proj=next;filter=0;$('editor').hidden=true;draw28();say('已同步本机另一页面的最新进度。',true)
 }catch{say('无法读取其他页面更新，请刷新后再操作。',true)}finally{updating28=false}
}
function lock(flag){
 busy=flag;$('ai28Run').disabled=flag||active28;
 for(const id of ['actions','editor','cards','settings','tabs','export','print28','taskList28'])$(id).inert=flag;
 if(!flag&&syncPending){syncPending=false;updateFromDisk()}
}
let pendingNotes=Promise.resolve(),noteError=false;
function editNote(i,value){
 const ver=proj.rows[i].name;
 pendingNotes=pendingNotes.then(async()=>{
  if(proj.rows[i]?.name!==ver)throw Error(conflict);
  await writeProject(replaceRow(i,{...proj.rows[i],note:value}));
  noteError=false;saved()
 }).catch(e=>{
  noteError=true;say('备注未保存。'+e.message,true);
  $('saved').textContent='备注未保存，请重试';$('saved').classList.add('error');
  if(e.message===conflict)updateFromDisk()
 })
}
async function change(builder,announce,options={}){
 if(busy)throw Error('请等待当前操作结束。');
 lock(true);
 try{
  await pendingNotes;
  if(noteError&&!options.clear)throw Error('请先重新编辑未保存的备注，或刷新页面后重试。');
  const next=await builder();
  await writeProject(next);
  filter=0;noteError=false;$('editor').hidden=true;draw28();
  const msg=typeof announce==='function'?announce():announce;
  say(msg+(backend==='memory'?'（临时模式，尚未保存）':''),backend==='memory');
  if(options.index!=null)$('cards').children[options.index]?.scrollIntoView({block:'nearest'});
 
 }catch(e){
  if(e.message===conflict)syncPending=true;
  throw e
 }finally{lock(false)}
}
function requestChange(...args){
 return change(...args).catch(e=>{say('更改未保存。'+e.message,true);alert('更改未保存。'+e.message)})
}
function replaceRow(i,row){return {...proj,rows:proj.rows.map((r,j)=>i===j?row:r)}}
window.loadBrief=p=>change(async()=>{
 disarm28();const site=p.format==='CF-SITE-1';
 const rows=site?p.points.map(r=>({name:r.name,ref:r.ref,diagram:true})):p.lines.map(r=>({name:r[0].slice(3).trim()}));
 if(site)for(const r of rows){
  const im=new Image();im.src=r.ref;
  try{await im.decode()}catch{throw Error('点位图片损坏，保留原项目。')}
  if(Math.min(im.width,im.height)<96||Math.max(im.width,im.height)>1200)throw Error('点位图片尺寸异常，保留原项目。')
 }
 return {name:p.title.trim(),worker:'现场一组',rows}
},p.format==='CF-SITE-1'?'已导入 '+p.points.length+' 个点位及对应设计示意图。尽量按图取景，签认图有变化时请替换参考。':'已导入无图清单，可从 #26 导出施工交接单自动配图。');
function time28(){return new Date().toLocaleString('zh-CN',{hour12:false})}
const clearReview={manual:0,reviewer:'',checked:'',basis:''};
function draw28(){
 $('zoom').close();$('photo').removeAttribute('src');$('caption').textContent='';
 const empty=proj.rows.length===0;
 for(const id of ['clear','progress28','tools28','cancel','editHint28','askAI'])if($(id))$(id).hidden=empty;
 $('title').textContent=empty?'新建验收项目':proj.name;say('');
 $('editorTitle28').textContent=empty?'填写项目资料':'编辑项目';
 $('apply').textContent=empty?'创建项目':'保存清单';
 if(empty){
  $('editor').hidden=false;$('event').value='';$('worker').value='';$('points').value='';
  $('csv28Msg').textContent='支持 UTF-8 表格，自动提取点位名称并合并重复项。';
  for(const id of ['tabs','cards','counts','taskList28','checkSummary','saved','ai28Progress'])$(id).replaceChildren();
  if(backend==='memory')say('当前为临时模式，关闭页面后记录将丢失。请在操作后导出进度。',true);
  return
 }
 saved();
 summary28();const c=counts(proj.rows),pct=Math.round(100*c[1]/c[0]);
 $('counts').innerHTML=['完成率','已完成','缺项','不符','待复核'].map((n,i)=>'<div class="stat"><small>'+n+'</small><b>'+(i?c[i]:pct+'%')+'</b></div>').join('');
 $('bar').style.width=pct+'%';$('tabs').replaceChildren();$('cards').replaceChildren();
 labels28.forEach((s,i)=>{const b=document.createElement('button');b.textContent=s+' '+c[i];b.className=i===filter?'primary':'';b.setAttribute('aria-pressed',filter===i);b.onclick=()=>{filter=i;draw28()};$('tabs').append(b)});
 proj.rows.forEach((r,i)=>{
  let st=status(r);if(filter&&filter!==st)return;
  let card=document.createElement('article');card.className='card site state'+st;
  let summary=r.live?[r.time,r.by,r.diff==null?'':'全图差异指数 '+r.diff+'/100'].filter(Boolean).join(' · '):'尚未提交，选择现场照片即打卡。';
  if(r.live)summary+=' · '+result28(r);
  card.innerHTML='<div class="line"><h2><small>'+String(i+1).padStart(2,'0')+' / </small>'+esc(r.name)+'</h2><span class="badge '+(st===1?'':'warn')+'">'+labels28[st]+'</span></div><div class="pair"></div><div class="meta"><p class="note">'+esc(summary)+'</p>'+(r.live?'<p class="reason">'+(r.manual?'原初筛　':'')+esc(r.reason)+'</p>':'')+(r.manual?'<p class="note">'+esc(r.reviewer+' · '+r.checked+' · '+r.basis)+'</p>':'')+'</div><div class="buttons upload"></div><details><summary>人工复核与备注'+(r.note?'　• 已备注':'')+'</summary><label>现场备注（换图时重置）<input maxlength="100" aria-label="复核备注" placeholder="记录复核依据或返工原因" value="'+esc(r.note||'')+'"></label><div class="review"></div></details>';
  if(r.ai||r.aiError){
   const box=document.createElement('div');box.className='ai28Answer';
   const key=document.createElement('b');key.textContent=r.ai?'AI '+({match:'相符',mismatch:'不符',review:'待复核',missing:'缺项'})[r.ai.status]+' · '+r.ai.model+(r.ai.usage?' · '+r.ai.usage+' tokens':''):'AI 核对未完成';
   box.append(key,document.createTextNode(r.ai?r.ai.reason+(r.ai.matchedPoint&&r.ai.matchedPoint!==r.name?'　建议核对「'+r.ai.matchedPoint+'」。':''):r.aiError));
   card.querySelector('.meta').append(box)
  }
  for(const field of ['ref','live']){
   let box=document.createElement('div'),label=field==='ref'?(r.diagram?'点位示意':'效果图'):'现场照';box.innerHTML='<p>'+label+'</p>';
   if(r[field]){
    let im=new Image();im.alt=label;im.src=r[field];im.loading='lazy';im.tabIndex=0;im.setAttribute('role','button');im.setAttribute('aria-label','放大'+r.name+label);
    im.onclick=()=>large28(r,field,label);
    im.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();im.click()}};box.append(im)
   }else box.innerHTML+='<div class="placeholder">暂无'+label+'</div>';
   card.querySelector('.pair').append(box)
  }
  for(const field of ['live','ref']){
   const button=document.createElement('button'),f=document.createElement('input');f.type='file';f.accept='image/jpeg,image/png,image/webp';
   button.textContent=field==='live'?(r.live?'重新打卡':'拍照打卡'):(r.ref?'替换效果图':'上传效果图');
   if(field==='live')button.className='primary';
   button.onclick=()=>{if(field==='live')f.setAttribute('capture','environment');f.click()};
   f.onchange=async()=>{
    const file=f.files[0];f.value='';if(!file||!card.isConnected)return;
    const text=button.textContent,fileKey=shotKey28();button.textContent='处理中…';
    try{
     await requestChange(async()=>{
      const c=await imageFrom(file,1536),next={...proj.rows[i],...clearReview,note:'',ai:null,decision:null,aiError:'',wrongPoint:'',duplicate:''};
      originals28.set(fileKey,file);next[field+'File']=fileKey;
      next[field]=c.toDataURL('image/jpeg',.91);if(next[field].length>4000000)next[field]=c.toDataURL('image/jpeg',.78);
      if(field==='live'){next.time=time28();next.by=proj.worker}else next.diagram=false
      await examine(next);if(next.live)await matchChecklist28(next,proj.rows,i);return replaceRow(i,next)
     },()=>r.name+' · '+(field==='live'?'已打卡':'效果图已更新')+'　'+labels28[status(proj.rows[i])],{index:i})
    if(proj.rows[i]?.[field+'File']===fileKey&&armed28&&proj.rows[i].live)await inspectBatch28([i]);
    }finally{if(proj.rows[i]?.[field+'File']!==fileKey)originals28.delete(fileKey);button.textContent=text}
   };card.querySelector('.upload').append(button);
   if(field==='live'){
    let gallery=button.cloneNode();gallery.textContent='从相册选';gallery.className='';gallery.onclick=()=>{f.removeAttribute('capture');f.click()};card.querySelector('.upload').append(gallery)
   }
  }
  let note=card.querySelector('details input');note.oninput=()=>editNote(i,note.value);
  const controls=card.querySelector('.review');
  if(r.live){
   controls.innerHTML='<label>复核人（自填，非身份验证）<input class="reviewer" maxlength="20" placeholder="判定通过或不符时填写"></label>';
   for(const [title,v] of [['验收通过',1],['标记不符',3],['恢复自动',0],['撤回照片',2]]){
    let b=document.createElement('button');b.className='inline';b.textContent=title;
    b.onclick=()=>{
     const who=card.querySelector('.reviewer'),reviewer=who.value.trim(),basis=note.value.trim();
     if(v===1||v===3){
      if(v===1&&!r.ref)return alert('请先上传效果图，再复核通过。');
      if(!basis){alert('请先填写复核依据。');note.focus();return}
      if(!reviewer){alert('请填写复核人。');who.focus();return}
      if(v===1&&r.auto!==1&&!confirm('现场照片未通过自动初筛。已现场核对并确认通过？'))return
     }else if(!confirm(v===2?'撤回现场照及该次复核记录？':'恢复自动判定并移除人工复核记录？'))return;
     requestChange(()=>{
      const next={...proj.rows[i],...clearReview};
      if(v===2)Object.assign(next,{live:'',liveFile:null,ai:null,aiError:'',decision:null,wrongPoint:'',duplicate:'',diff:null,auto:2,reason:'尚未打卡',time:'',by:'',note:''});
      if(v===1||v===3)Object.assign(next,{manual:v,reviewer,basis,checked:time28()});
      return replaceRow(i,next)
     },r.name+' · '+title,{index:i})
    };controls.append(b)
   }
  }
  $('cards').append(card)
 });
 if(!$('cards').children.length)$('cards').textContent='当前筛选下没有点位。'
}
/*__CHECK28__*/
$('actions').innerHTML='<button id="clear" hidden>清空项目</button>';
$('close').onclick=()=>$('zoom').close();
$('zoom').onclose=()=>$('photo').removeAttribute('src');
$('settings').onclick=()=>{
 $('csv28Msg').textContent='支持 #27 底表，仅取「点位」列。';$('event').value=proj.name;$('worker').value=proj.worker;$('points').value=proj.rows.map(r=>r.name).join('\n');$('editor').hidden=!$('editor').hidden
};
$('cancel').onclick=()=>{$('editor').hidden=true};
$('apply').onclick=()=>{
 const names=$('points').value.split('\n').map(n=>n.trim()).filter(Boolean),name=$('event').value.trim(),worker=$('worker').value.trim();
 if(!name||!worker||!names.length||names.length>80||new Set(names).size!==names.length||names.some(x=>x.length>40))return alert('请填写项目、施工人员及 1–80 个不重复点位，每个不超过 40 字。');
 if(name!==proj.name&&proj.rows.some(r=>r.live||r.ref||r.note)){if(!confirm('更换项目将清空原有图像与记录，请先导出。继续？'))return}
 else if(proj.rows.some(r=>!names.includes(r.name)&&(r.live||r.ref||r.note))&&!confirm('移除或改名的点位将失去照片及记录，继续？'))return;
 requestChange(()=>({name,worker,rows:names.map(n=>(name===proj.name&&proj.rows.find(r=>r.name===n))||{name:n})}),'已更新 '+names.length+' 个点位。')
};
$('export').onclick=async()=>{
 await pendingNotes;if(noteError)return alert('备注尚未保存，请确认后重试。');
 await updateFromDisk();if(!proj?.rows.length)return;
 saveFile('内部验收进度.csv',report(proj),'text/csv;charset=utf-8')
};
$('clear').onclick=()=>{if(confirm('确定删除当前项目的点位、照片及复核记录？此操作不可撤销。请先导出需要保留的进度。'))requestChange(emptyProject28,'本机项目已清空。',{clear:true})};
window.ready28=(async()=>{
 lock(true);$('saved').textContent='正在读取本机点位…';
 try{
  try{
   db=await openDB();backend='idb';
   db.onversionchange=()=>db.close()
  }catch{
   try{localStorage.getItem(key28);backend='local'}catch{}
  }
  try{channel=new BroadcastChannel(key28);channel.onmessage=e=>{if(e.data>rev)updateFromDisk()}}catch{}
  window.addEventListener('focus',updateFromDisk);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateFromDisk()});
  let prev;
  if(cfDB.enabled){
   backend='sqlite';
   const value=await cfDB.ready;
   if(cfDB.message)throw Error(cfDB.message);
   prev=value?{...value,ver:cfDB.version}:null
  }else prev=await readProject();
  if(prev&&(!valid(prev)||!(prev.ver>0)))throw Error('本机记录无法解析，已停止写入。');
  proj=prev||emptyProject28();rev=prev?.ver||cfDB.version||0;
  draw28()
 }catch(e){$('saved').textContent='读取失败';say('未能读取本机记录。请刷新页面或在独立浏览器中打开。',true);throw e}
 finally{if(proj)lock(false)}
})()
}
