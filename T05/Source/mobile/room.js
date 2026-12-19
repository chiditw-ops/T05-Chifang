'use strict';
(()=>{
 const owner=!!ADMIN,key=ADMIN||location.hash.slice(1);
 const pending=new Map(),localPics=new Map(),busy=new Set();
 let state=null,filter=0,dead=false,online=false,candidate=null,review=null,assignment=null,saving=false,importRev=0;
 const nonce=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
 const note=(msg,alert=false)=>{$('notice').textContent=msg;$('notice').className=alert?'alert':''};
 const el=(k,t,cls)=>{const x=document.createElement(k);if(t)x.textContent=t;if(cls)x.className=cls;return x};
 const button=(label,run,cls)=>{const b=el('button',label,cls);b.onclick=run;return b};
 const usable=(s,n)=>typeof s==='string'&&s.trim()&&s.length<=n&&!/[\x00-\x1f\x7f]/.test(s);
 function connected(ok){
  online=ok;$('network').textContent=dead?'已停用':!ok?'离线 · 自动重连中':pending.size?'等待同步 '+pending.size:'已连接';
  $('network').classList.toggle('offline',!ok||!!pending.size);
  for(const id of ['publish','rotate','end','export','handoff'])$(id).disabled=!ok||saving
 }
 function expire(){
  dead=true;state=null;pending.clear();localPics.clear();indexRows=[];projectID='';connected(false);
  $('photoZoom').close();$('manual').close();$('dispatch').close();$('cards').replaceChildren();$('checkSummary').replaceChildren();$('room').hidden=$('setup').hidden=true;$('project').textContent='项目已关闭';
  note('协作已结束或二维码已失效。请向负责人确认后重新扫码。',true)
 }
 async function api(route,payload){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
  try{
   const res=await fetch('/'+route,{method:'POST',headers:{'Content-Type':'application/json','X-Site-Key':key},cache:'no-store',body:JSON.stringify(payload),signal:controller.signal});
   const data=await res.json();
   if(!res.ok){if(res.status===410||res.status===403)expire();throw Object.assign(Error(data.error),{code:res.status})}
   return data
  }finally{clearTimeout(timer)}
 }
 // The original file stays in the handset's memory. Revoke the local, temporary
 // URL every time the viewer switches images or closes.
 const viewer=$('photoZoom'),port=$('imagePort'),image=$('viewPic'),touches=new Map();
 let current=null,localUrl='',zoomRev=0,ready=false,k=1,tx=0,ty=0,lastTap=0;
 function releasePhoto(){
  ready=false;zoomRev++;touches.clear();lastTap=0;
  image.style.visibility='hidden';image.removeAttribute('src');
  if(localUrl)URL.revokeObjectURL(localUrl);localUrl='';
 }
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 const fitRatio=()=>Math.min(port.clientWidth/image.naturalWidth,port.clientHeight/image.naturalHeight,1);
 function position(){
  if(!ready)return;
  const bounds=(t,a,b)=>a>=b?(a-b)/2:clamp(t,a-b,0);
  tx=bounds(tx,port.clientWidth,image.naturalWidth*k);
  ty=bounds(ty,port.clientHeight,image.naturalHeight*k);
  image.style.transform='translate('+tx+'px,'+ty+'px) scale('+k+')';
  $('pixelInfo').textContent=image.naturalWidth+' × '+image.naturalHeight+' px · '+Math.round(k*1000)/10+'%';
  $('smaller').disabled=k<=fitRatio()+1e-6;
  $('larger').disabled=k>=6;
 }
 function fit(){
  if(!ready)return;
  k=fitRatio();tx=ty=0;position()
 }
 function scaleAt(s,x=port.clientWidth/2,y=port.clientHeight/2){
  if(!ready)return;
  const next=clamp(s,fitRatio(),6);
  tx=x-(x-tx)*next/k;ty=y-(y-ty)*next/k;k=next;position()
 }
 async function zoom(ctx,live=false){
  if(!ctx||!(live?ctx.file:ctx.ref))return;
  releasePhoto();current=ctx;const rev=zoomRev;
  $('photoName').textContent=ctx.name+' · '+(live?'现场原图':'参考示意');
  $('photoType').hidden=!(ctx.file&&ctx.ref);
  $('viewRef').setAttribute('aria-pressed',String(!live));
  $('viewLive').setAttribute('aria-pressed',String(live));
  $('pixelInfo').textContent='读取本机图片…';
  $('printPhoto').disabled=true;
  if(!viewer.open)viewer.showModal();
  image.src=live?(localUrl=URL.createObjectURL(ctx.file)):ctx.ref;
  try{
   await image.decode();
   if(rev!==zoomRev||!viewer.open)return;
   image.style.width=image.naturalWidth+'px';
   image.style.height=image.naturalHeight+'px';
   ready=true;fit();image.style.visibility='visible';$('printPhoto').disabled=false
  }catch{if(rev===zoomRev)$('pixelInfo').textContent='原图暂时无法读取，请重新选图。'}
 }
 function point(e){const r=port.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}}
 function gesture(){
  const [a,b]=touches.values();
  if(!b)return {...a,d:0};
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)}
 }
 port.onpointerdown=e=>{
  if(!ready||touches.size>=2||e.button!==0)return;
  const p=point(e);touches.set(e.pointerId,{...p,sx:p.x,sy:p.y,t:Date.now()});
  port.setPointerCapture(e.pointerId);
  if(touches.size>1){lastTap=0;for(const a of touches.values())a.t=0}
 };
 port.onpointermove=e=>{
  if(!touches.has(e.pointerId))return;
  const old=gesture(),p=touches.get(e.pointerId);
  Object.assign(p,point(e));
  if(Math.hypot(p.x-p.sx,p.y-p.sy)>9)p.t=0;
  const now=gesture();
  tx+=now.x-old.x;ty+=now.y-old.y;
  if(now.d&&old.d)scaleAt(k*now.d/old.d,now.x,now.y);else position()
 };
 port.onpointerup=port.onpointercancel=port.onlostpointercapture=e=>{
  const p=touches.get(e.pointerId);touches.delete(e.pointerId);
  if(!p||e.type!=='pointerup'||Date.now()-p.t>300)return;
  if(lastTap&&Date.now()-lastTap.t<330&&Math.hypot(p.x-lastTap.x,p.y-lastTap.y)<32){
   if(k>fitRatio()*1.1)fit();else scaleAt(Math.max(1,k*2),p.x,p.y);lastTap=0
  }else lastTap=p
 };
 port.addEventListener('wheel',e=>{e.preventDefault();const p=point(e);scaleAt(k*(e.deltaY<0?1.25:.8),p.x,p.y)},{passive:false});
 viewer.onkeydown=e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(['+','='].includes(e.key))scaleAt(k*1.4);
  else if(e.key==='-')scaleAt(k/1.4);
  else if(e.key==='0')fit();
  else if(e.key==='1')scaleAt(1);
  else if(e.key.startsWith('Arrow')){
   tx+=e.key==='ArrowLeft'?50:e.key==='ArrowRight'?-50:0;
   ty+=e.key==='ArrowUp'?50:e.key==='ArrowDown'?-50:0;position()
  }else return;
  e.preventDefault()
 };
 $('fitPhoto').onclick=fit;$('nativePhoto').onclick=()=>scaleAt(1);
 $('larger').onclick=()=>scaleAt(k*1.5);$('smaller').onclick=()=>scaleAt(k/1.5);
 $('viewRef').onclick=()=>zoom(current,false);$('viewLive').onclick=()=>zoom(current,true);
 $('printPhoto').onclick=()=>{if(ready)window.print()};
 $('closePhoto').onclick=()=>viewer.close();
 viewer.onclose=()=>{if(!viewer.open){releasePhoto();current=null}};
 window.addEventListener('resize',fit);
 function picture(data,title,ctx={name:title,ref:data},live=false){
  const f=el('figure');
  if(data){const im=el('img');im.src=data;im.alt=title;im.loading='lazy';im.tabIndex=0;im.setAttribute('role','button');im.setAttribute('aria-label','放大'+ctx.name+(live?'现场照':'参考图'));im.onclick=()=>zoom(ctx,live);im.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();im.click()}};f.append(im)}
  f.append(el('figcaption',title));return f
 }
 function preview(p){
  candidate=p;$('preview').replaceChildren();$('draft').hidden=!p;
  if(!p)return;
  $('candidate').textContent=p.title+' · '+p.points.length+' 个点位';
  p.points.forEach(r=>{
   const f=picture(r.ref,r.name+(r.ref?'':' · 无图须复核')),input=el('input');
   input.type='file';input.accept='image/jpeg,image/png,image/webp';input.hidden=true;
   const choose=button(r.ref?'更换参考图':'添加参考图',()=>input.click());
   input.onchange=async()=>{
    const file=input.files[0];input.value='';if(!file||saving)return;
    try{
     const c=await imageFrom(file,1200);
     if(candidate!==p||saving)return;
     let jpg;
     for(const q of [.92,.86,.78,.67,.55]){
      jpg=c.toDataURL('image/jpeg',q);
      if(jpg.length<250000)break
     }
     c.width=c.height=1;
     if(jpg.length>=250000||p.points.reduce((sum,v)=>sum+(v===r?jpg.length:v.ref.length),0)>3340000)throw Error('参考图合计过大，请换用较小的图片。');
     r.ref=jpg;preview(p)
    }catch(e){note(e.name==='Error'?e.message:'无法读取参考图，请改用 JPG 或 PNG。',true)}
   };
   f.append(input,choose);
   if(r.ref)f.append(button('移除',()=>{if(!saving){r.ref='';preview(p)}}));
   $('preview').append(f)
  });
  note('')
 }
 function validate(p){
  if(!usable(p.title,34)||!Array.isArray(p.points)||!p.points.length||p.points.length>80||p.points.some(v=>!usable(v.name,40)||typeof v.ref!=='string'||v.ref.length>=250000||v.ref&&!/^data:image\/jpeg;base64,\/9j\//.test(v.ref))||new Set(p.points.map(v=>v.name.trim())).size!==p.points.length)throw Error('检查项目名称和点位。每个点位名称须唯一，使用施工交接单中的 JPEG 参考图。')
 }
 $('mode').textContent=owner?'负责人 · 局域网':'施工人员 · 局域网';
 $('setup').hidden=$('manager').hidden=!owner;$('member').hidden=owner;
 $('pick').onkeydown=e=>{if(e.key==='Enter')$('source').click()};
 $('source').onchange=async()=>{
  const file=$('source').files[0];$('source').value='';if(!file)return;
  const token=++importRev;preview(null);
  try{
   if(file.size>3450000)throw Error('交接单过大，请使用场地布置提案导出的施工交接单。');
   const src=JSON.parse(await file.text());if(src?.format!=='CF-SITE-1')throw Error('请选择场地布置提案导出的施工交接单，报价文件不含参考图。');
   const p={format:src.format,title:src.title,projectId:src.projectId??'',sourceRev:src.sourceRev??'',points:src.points.map(v=>({name:v.name,ref:v.ref||''}))};validate(p);
   if(![p.projectId,p.sourceRev].every(s=>typeof s==='string'&&/^[A-Za-z0-9_-]{0,80}$/.test(s)))throw Error('项目标识或修订号无效，请从 26 重新导出。');
   for(const r of p.points)if(r.ref){const im=new Image();im.src=r.ref;await im.decode();if(im.naturalHeight*im.naturalWidth>6000000)throw Error('参考图分辨率过高，请使用场地布置提案原始交接单。')}
   if(token===importRev)preview(p)
  }catch(e){if(token===importRev)note(e.name==='Error'?e.message:'无法读取交接单。请重新从场地布置提案导出。',true)}
 };
 $('build').onclick=()=>{
  importRev++;preview(null);const p={format:'CF-SITE-1',title:$('manualTitle').value.trim(),points:$('manualPoints').value.split('\n').map(name=>name.trim()).filter(Boolean).map(name=>({name,ref:''}))};
  try{validate(p);preview(p)}catch(e){note(e.message,true)}
 };
 $('discard').onclick=()=>{importRev++;preview(null)};
 function makeLink(){
  if(!owner)return;
  $('localLink').href=state.local;$('qrs').replaceChildren();
  state.links.forEach(r=>{
   const f=el('figure');
   // Only the locally generated QR path is rendered, never imported markup.
   f.innerHTML=r.qr;f.append(el('figcaption',new URL(r.href).host));$('qrs').append(f)
  });
  if(!state.links.length)$('qrs').append(el('p','未找到可用的局域网地址。连接可信 Wi-Fi 后重启服务。'))
 }
 function checklist(rows){
  const box=$('checkSummary'),remaining=rows.filter(r=>status(r)!==1);
  box.replaceChildren(el('strong',remaining.length?'清单核对 · 待处理 '+remaining.length:'清单核对 · 全部完成'));
  for(const [s,title] of [[3,'不符'],[4,'复核'],[2,'未打卡']]){
   const hits=rows.filter(r=>status(r)===s);if(!hits.length)continue;
   const msg=hits.slice(0,2).map(r=>r.name).join('、')+(hits.length>2?' 等 '+hits.length+' 项':'');
   const jump=button(title+'　'+msg,()=>{
    filter=s;draw();$('tabs').scrollIntoView({block:'start'});
   },s===3?'issue':'');
   jump.setAttribute('aria-label','只看'+title+'的点位，'+msg);
   box.append(jump)
  }
 }
 // Publishing, review and dispatch all advance the row version. Only a
 // successful capture sets "by". An unshot assignment must stay missing.
 function present(r){return {...r,live:!!r.by}}
 const when=s=>new Date(s).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
 const mine=t=>t&&(owner||t.owner===$('worker').value.trim());
 const late=t=>late28(t);
 function hits(r,f){
  const t=r.ticket;
  if(f==='todo')return mine(t)&&t.state==='open';
  if(f==='confirm')return mine(t)&&t.state==='review';
  if(f==='late')return mine(t)&&late(t);
  return !f||status(r)===f
 }
 function taskBar(rows){
  const bar=$('tasks');
  bar.replaceChildren();bar.hidden=!rows.some(r=>r.ticket);
  if(bar.hidden)return;
  for(const [f,label] of [['todo',owner?'待整改':'我的待办'],['confirm','待签认'],['late','已逾期']]){
   const n=rows.filter(r=>hits(r,f)).length;
   const b=button(label+' '+n,()=>{filter=filter===f?0:f;draw()},filter===f?'on':f==='late'&&n?'danger':'');
   b.setAttribute('aria-pressed',String(filter===f));bar.append(b)
  }
  bar.append(el('small',owner?'按期限从近到远排列。重拍后须现场签认。':'填写与派工单相同的班组名查看本组工单。'))
 }
 function taskCard(card,r){
  const t=r.ticket;
  if(t){
   const block=el('div','','workOrder'+(late(t)?' late':''));
   const stage=t.state==='closed'?'已签认':t.state==='review'?(late(t)?'待签认 · 逾期':'待现场签认'):late(t)?'整改逾期':'待整改';
   block.append(el('strong',stage+' · '+t.owner),el('span',t.reason),el('small',t.by+' 派工 · 截止 '+when(t.due)),el('small',t.id+' · 已提交 '+t.round+' 次'));
   card.append(block)
  }
  if(r.taskLog?.length){
   const details=el('details');
   details.append(el('summary','处理记录 · '+r.taskLog.length));
   for(const a of [...r.taskLog].reverse())details.append(el('p',a.time+'　'+a.by+' '+a.action+(a.owner?' → '+a.owner+'，截止 '+when(a.due):'')+'\n'+a.reason));
   card.append(details)
  }
 }
 $('worker').oninput=()=>{if(state)draw()};
 function draw(){
  if(dead)return;
  $('room').hidden=!state;$('setup').hidden=!owner||!!state;
  $('project').textContent=state?state.title:'施工验收';
  const cards=$('cards');cards.replaceChildren();
  if(!state){$('qrs').replaceChildren();$('localLink').removeAttribute('href');return}
  const rows=state.points,n=counts(rows),pct=Math.round(n[1]*100/n[0]);
  $('pct').textContent=pct+'%';$('counts').textContent=n[1]+' / '+n[0]+' 个点位已完成';document.querySelector('progress').value=pct;
  checklist(rows);taskBar(rows);
  $('tabs').replaceChildren(...labels28.map((s,i)=>{
   const b=button(i===3?'不符':s,()=>{filter=i;draw()},i===filter?'on':'');
   b.append(el('span',' '+n[i]));b.setAttribute('aria-pressed',String(i===filter));return b
  }));
  const visible=rows.map((r,i)=>({r,i})).filter(({r})=>hits(r,filter));
  if(typeof filter==='string')visible.sort((a,b)=>Date.parse(a.r.ticket.due)-Date.parse(b.r.ticket.due));
  visible.forEach(({r,i})=>{
   const st=status(r),t=r.ticket;
   const card=el('article','','point'),head=el('div','','flex');
   head.append(el('h3',String(i+1).padStart(2,'0')+'　'+r.name),el('span',labels28[st],'state s'+st));card.append(head);
   taskCard(card,r);
   const pair=el('div','','pair'),photo=localPics.get(i),ctx={name:r.name,ref:r.ref,file:photo?.file,index:i};
   pair.append(picture(r.ref,r.ref?'参考效果 · 示意':'无参考图',ctx));
   if(!owner)pair.append(picture(photo?.src,photo?photo.tip:r.live?'已提交 · 本机无预览':'本机未拍照',ctx,true));
   card.append(pair);
   if(busy.has(i)){
    card.classList.add('busy');card.append(el('p','正在核对 '+rows.length+' 个点位…','syncing'))
   }
   if(r.live){
    card.append(el('p',r.by+' · '+r.time));
    card.append(el('p',(r.manual?'原初筛　':'')+r.reason+(r.diff!=null?' · 差异指数 '+r.diff:''),st===3?'observation':st===4?'waiting':''));
    if(r.manual)card.append(el('p',r.reviewer+' 复核 · '+r.basis+' · '+r.checked))
   }else if(!busy.has(i)&&!pending.has(i))card.append(el('p',r.ref?'尚未打卡':'尚未打卡。缺少参考图，打卡后需负责人复核。'));
   if(owner){
    const controls=el('div','','flex');
    if(r.live&&(!t||t.state==='review'))controls.append(button(t?'复核签认':'人工复核',()=>{review={id:state.id,index:i,ver:r.ver};$('reviewTip').textContent='请到场核实「'+r.name+'」。协作端不会上传现场照片。';$('basis').value='';$('manual').showModal()},t?'primary':''));
    controls.append(button(t?.state==='open'?'调整派工':r.live?'退回复拍':'派工',()=>dispatch(i,r)));
    card.append(controls)
   }
   if(!owner&&(!t||t.state==='open')){
    const group=el('div','','flex');
    for(const camera of [true,false]){
     const input=el('input','',camera?'camera':'gallery');input.type='file';input.hidden=true;input.accept='image/jpeg,image/png,image/webp';
     if(camera)input.setAttribute('capture','environment');
     input.onchange=()=>{const f=input.files[0];input.value='';if(f)shoot(i,r,f)};
     const choose=button(camera?(r.live?'重新打卡':'拍照打卡'):'从相册选',()=>{
      if(!$('worker').value.trim()){note('请先填写施工人员或班组。',true);$('worker').focus();return}
      if(t&&!mine(t)){note('当前点位已派给 '+t.owner+'，请核对班组名。',true);$('worker').focus();return}
      input.click()
     },camera?'primary':'');
     choose.disabled=busy.has(i)||pending.has(i)||!!(t&&$('worker').value.trim()&&!mine(t));
     group.append(input,choose)
    }
    card.append(group);
    if(pending.has(i))card.append(el('p','待同步，暂未计入进度。联网后自动重试。'))
   }
   cards.append(card)
  });
  if(!cards.children.length)cards.append(el('p',!owner&&typeof filter==='string'&&!$('worker').value.trim()?'请先填写派工单上的班组名。':'当前筛选下没有点位。'))
 }
 // Keep only the small text submission until acknowledged. No image, URL,
 // invite or reference enters local storage. Retry under a renewed invite
 // only after the server confirms the exact same room.
 const queuePrefix='cf28.outbox.v1.';
 const storageKey=v=>queuePrefix+v.id+'.'+v.nonce;
 function retain(v){
  try{localStorage.setItem(storageKey(v),JSON.stringify({saved:Date.now(),v}));return true}catch{return false}
 }
 function acknowledge(v){
  pending.delete(v.index);
  try{localStorage.removeItem(storageKey(v))}catch{}
 }
 function restoreQueue(){
  if(owner)return;
  try{
   for(const k of Object.keys(localStorage).filter(k=>k.startsWith(queuePrefix))){
    try{
     const {v,saved}=JSON.parse(localStorage.getItem(k));
     if(!Number.isFinite(saved)||Date.now()-saved>7*86400000){localStorage.removeItem(k);continue}
     if(v.id!==state.id||k!==storageKey(v)||!Number.isInteger(v.index)||!state.points[v.index]||pending.has(v.index))continue;
     if(!usable(v.by,20)||!usable(v.reason,100)||!/^[0-9a-f]{32}$/.test(v.nonce)||!Number.isInteger(v.ver)||![1,3,4].includes(v.auto)||!(v.diff===null||Number.isInteger(v.diff)))continue;
     const {id,index,ver,nonce,by,auto,reason,diff}=v;
     pending.set(index,{id,index,ver,nonce,by,auto,reason,diff});
     if(!$('worker').value)$('worker').value=by
    }catch{}
   }
  }catch{}
  connected(online)
 }
 let refreshing=false,again=false,lateCount=0;
 async function refresh(){
  if(dead)return;
  if(refreshing){again=true;return}
  refreshing=true;
  try{
   const q=await api('state',{id:state?.id||'',rev:state?.rev||0,invite:state?.invite||''});
   if(dead)return;
   connected(true);
   if(q.empty){if(state){state=null;filter=0;draw()}}
   else if(!q.same){
    const same=state?.id===q.id;
    if(!same){filter=0;pending.clear();localPics.clear()}
    const update=!same||state.invite!==q.invite;
    q.points.forEach((r,i)=>{
     if(same)r.ref=state.points[i].ref;
     q.points[i]=present(r);
     if(localPics.get(i)?.version<(r.shotVer||r.ver))dropPicture(i)
    });
    state=q;if(!same)restoreQueue();if(update)makeLink();draw()
   }
   const expired=state?.points.filter(r=>late(r.ticket)).length||0;
   if(q.same&&lateCount!==expired)draw();
   lateCount=expired;
   for(const i of pending.keys())send(i)
  }catch(e){if(!dead)connected(false)}
  finally{refreshing=false;if(again){again=false;refresh()}}
 }
 const sending=new Set();
 async function send(i){
  const v=pending.get(i);if(!v||sending.has(i)||dead)return;
  sending.add(i);
  try{
   await api('result',v);if(dead||pending.get(i)!==v)return;
   acknowledge(v);if(localPics.has(i))localPics.get(i).tip='本机原图 · 已同步结果';
   note(state.points[i].name+' 已同步'+(state.points[i].ticket?'，请等负责人现场签认。':'，照片仅在本机显示。'));connected(true);if(filter!=='todo')filter=0;draw();refresh()
  }catch(e){
   if(dead||pending.get(i)!==v)return;
   if(e.code&&e.code<500){
    acknowledge(v);dropPicture(i);note(e.message,true);draw();refresh()
   }else{connected(false);note('提交结果尚未确认，网络恢复后会自动重试。',true)}
  }finally{sending.delete(i)}
 }
 // Reuse the reference-image signatures between captures. Each comparison
 // includes only local image data. No pixel or image hash enters the queue.
 let indexRows=[],projectID='';
 function dropPicture(i){
  if(current?.index===i&&current?.file)viewer.close();
  localPics.delete(i);
  // Discard the cached signature along with the stale preview.
  if(indexRows[i])indexRows[i]={name:indexRows[i].name,ref:indexRows[i].ref}
 }
 function lookupRows(){
  if(projectID!==state.id){
   indexRows=state.points.map(r=>({name:r.name,ref:r.ref}));projectID=state.id
  }
  indexRows.forEach((row,j)=>{row.live=localPics.get(j)?.src||''});
  return indexRows
 }
 async function shoot(i,r,file){
  const by=$('worker').value.trim();
  if(!usable(by,20)){note('请填写 1–20 字的班组名称。',true);return}
  if(r.ticket&&(r.ticket.state!=='open'||r.ticket.owner!==by)){note('请检查整改人和派工状态。',true);return}
  if(pending.has(i)||busy.has(i)||dead)return;
  const project=state.id;
  busy.add(i);draw();
  try{
   // Match the reference scale for comparison; the original file is kept
   // separately for zooming and printing. Do not enlarge a low-resolution shot.
   let limit=1200;
   if(r.ref){
    const ref=new Image();ref.src=r.ref;await ref.decode();
    limit=Math.min(limit,Math.max(480,ref.naturalWidth,ref.naturalHeight))
   }
   const c=await imageFrom(file,limit),photo=c.toDataURL('image/jpeg',.9);
   c.width=c.height=1;
   if(r.ticket&&photo===localPics.get(i)?.src)throw Error('本机已使用该照片，请整改后重新拍摄。');
   const test={name:r.name,ref:r.ref,live:photo};await examine(test);
   if(dead||project!==state?.id)return;
   await matchChecklist28(test,lookupRows(),i);
   if(dead)return;
   if(project!==state?.id||state.points[i].ver!==r.ver)throw Error('该点位刚被更新，请核对后重拍。');
   dropPicture(i);localPics.set(i,{src:photo,file,version:r.ver+1,tip:'本机原图 · 待同步'});
   pending.set(i,{id:state.id,index:i,ver:r.ver,nonce:nonce(),by,auto:test.auto,reason:test.reason.slice(0,100),diff:test.diff});
   if(!retain(pending.get(i)))note('此浏览器无法保留待传记录，请在同步前保持页面开启。',true);
   connected(online);send(i)
  }catch(e){if(!dead)note(e.name==='Error'?e.message:'无法读取照片，请改用 JPG、PNG 或 WebP。',true)}
  finally{busy.delete(i);draw()}
 }
 async function adminWrite(route,body,msg){
  if(saving||!owner||dead)return;
  saving=true;connected(online);
  try{
   await api(route,body);if(route==='publish')preview(null);if(route==='review')$('manual').close();if(route==='dispatch')$('dispatch').close();
   note(msg)
  }catch(e){if(!dead){
   const msg=e.code?e.message:'未确认更改，请联网后核对最新状态。';
   if(e.code===409){$('manual').close();$('dispatch').close()}
   if($('manual').open||$('dispatch').open)alert(msg);
   note(msg,true)
  }}
  finally{saving=false;connected(online);refresh()}
 }
 $('publish').onclick=()=>{if(candidate&&confirm('已确认参考图允许向本项目人员发布？原始现场照片不会同步。'))adminWrite('publish',{id:state?.id||'',rev:state?.rev||0,data:candidate},'已发布。请核对班组加入方式，再开始打卡。')};
 $('rotate').onclick=()=>{if(state&&confirm('原二维码立即失效，旧设备需重新扫码。确认继续？'))adminWrite('rotate',{id:state.id},'二维码已更新，原链接已失效。')};
 $('end').onclick=()=>{if(state&&confirm('结束后将清空协作进度，所有链接失效。请先导出进度表。确定结束？'))adminWrite('end',{id:state.id,rev:state.rev},'已结束并清空协作数据。')};
 $('back').onclick=()=>$('manual').close();
 function approve(manual){
  const by=$('reviewer').value.trim(),basis=$('basis').value.trim().replace(/[\r\n]+/g,' ');
  if(!usable(by,20)||!usable(basis,100))return alert('请填写复核人及现场依据。');
  adminWrite('review',{...review,by,basis,manual,nonce:nonce()},'已保存复核结果。')
 }
 function dispatch(i,r,fromReview=false){
  const t=r.ticket,d=new Date(Date.now()+2*3600000);
  assignment={id:state.id,index:i,ver:r.ver};
  $('taskTitle').textContent=(t?.state==='open'?'调整派工':r.live?'退回复拍':'派工')+' · '+r.name;
  $('taskTip').textContent='指定班组打卡后，需负责人到场核实并签认。所有成员均可见下列内容。';
  if(fromReview)$('issuer').value=$('reviewer').value;
  $('assignee').value=t?.owner||r.by||'';
  $('deadline').value=new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
  $('request').value=fromReview?$('basis').value:t?.reason||'';
  $('dispatch').showModal()
 }
 $('cancelTask').onclick=()=>$('dispatch').close();
 $('assign').onclick=()=>{
  const by=$('issuer').value.trim(),person=$('assignee').value.trim(),due=new Date($('deadline').value),reason=$('request').value.trim().replace(/[\r\n]+/g,' ');
  if(!usable(by,20)||!usable(person,20)||!usable(reason,100)||!(due.getTime()>Date.now()))return alert('请填写派工人、整改人、整改要求和未来的截止时间。');
  adminWrite('dispatch',{...assignment,nonce:nonce(),by,owner:person,reason,due:due.toISOString()},'已派给 '+person+'，打卡后需现场签认。')
 };
 $('passSite').onclick=()=>approve(1);
 $('rejectSite').onclick=()=>{
  $('manual').close();
  if(state?.id!==review.id||state.points[review.index].ver!==review.ver)return note('该点位已更新，请重新核对。',true);
  dispatch(review.index,state.points[review.index],true)
 };
 // Explicit export allowlist: no room credentials, preview, reference,
 // local shot, external quotation or arbitrary imported field.
 function receipt(latest,rows){
  const {projectId,sourceRev,roomId,title,rev}=latest;
  return {format:'CF-FIELD-1',projectId,sourceRev,roomId,title,rev,exportedAt:new Date().toISOString(),points:rows.map(r=>{
   const {name,by,time,reason,reviewer,basis,checked,ticket:t}=r;
   const ticket=t?{state:t.state,owner:t.owner,by:t.by,reason:t.reason,due:t.due}:null;
   return {name,status:status(r),by,time,reason,reviewer,basis,checked,ticket}
  })}
 }
 async function exportProgress(json){
  if(!state)return;
  try{
   const latest=await api('state',{});if(state?.id!==latest.id)throw Error('项目已变更');
   const rows=latest.points.map(present);
   if(json)saveFile('28-施工协作进度.json',JSON.stringify(receipt(latest,rows),null,2),'application/json');
   else saveFile('施工协作进度.csv',report({name:latest.title,rows}),'text/csv;charset=utf-8')
  }catch(e){if(!dead)note('无法核实最新进度，请重连后再导出。',true)}
 }
 $('export').onclick=()=>exportProgress(false);$('handoff').onclick=()=>exportProgress(true);
 window.addEventListener('beforeunload',e=>{if(pending.size||busy.size){e.preventDefault();e.returnValue=''}});
 window.addEventListener('online',refresh);
 window.addEventListener('offline',()=>connected(false));
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
 connected(false);refresh();setInterval(refresh,1900)
})();
