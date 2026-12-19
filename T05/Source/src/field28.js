// Runs inside 28.js. The manager API is only reachable through the local workspace.
(()=>{
 const host=$('field28');
 if(!host)return;
 host.innerHTML='<div class="line"><div class="f28intro"><div class="f28icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 8V4h4m8 0h4v4m0 8v4h-4m-8 0H4v-4"/><rect x="7" y="8" width="10" height="8" rx="2"/><circle cx="12" cy="12" r="1.5"/></svg></div><div><h2>现场照片 AI 审核</h2><div id="f28Status" class="f28Muted" role="status">正在读取手机提交记录…</div></div></div><div class="f28actions"><button class="primary" id="auto28">开启 AI 自动审核</button><button id="f28Settings">异地上传设置</button><button class="primary" id="f28Inbox">AI 审核记录<span id="f28Pending">0</span></button></div></div><p id="autoMsg28" role="status">开启后自动对照效果图，主体一致且无明显差异即可通过，允许光线和角度变化。请保持本页打开。</p><p class="f28error" id="f28Notice" role="status"></p>';
 if(!window.cfDB?.enabled){
  $('auto28').disabled=$('f28Settings').disabled=$('f28Inbox').disabled=true;
  $('f28Status').textContent='请从「一键启动T05」进入本机工作台，才能接收手机照片。';
  return
 }
 function modal(id,title,body,more=''){
  const dlg=document.createElement('dialog');dlg.className='f28Modal noPrint';dlg.id=id;
  dlg.setAttribute('aria-labelledby',id+'Name');
  dlg.innerHTML='<div class="f28head"><div><h2 id="'+id+'Name">'+title+'</h2><small id="'+id+'Hint"></small></div><div class="f28actions">'+more+'<button type="button" data-dismiss>关闭</button></div></div>'+body;
  dlg.querySelector('[data-dismiss]').onclick=()=>dlg.close();
  document.body.append(dlg);return dlg
 }
 let pointName='',captureLocal=null;
 const share=modal('f28Invitation','拍照打卡',`
 <div class="f28body">
  <div class="line" style="margin-bottom:14px;gap:10px"><strong id="f28ThisPoint"></strong><button id="f28MoreSettings">异地上传设置</button><button id="f28Local">本机拍照</button></div>
  <div id="f28Share" hidden>
   <div id="f28QR" role="img" aria-label="员工现场拍照上传二维码"></div>
   <div>
    <label>扫码地址<select id="f28Address"></select></label>
    <p id="f28Network"></p>
    <p id="f28NetworkHelp" class="f28Muted"></p>
    <input id="f28Link" readonly aria-label="员工上传链接">
    <div class="f28actions"><button id="f28Copy">复制链接</button><button id="f28SaveQR">保存二维码</button></div>
    <small role="status" id="f28Copied"></small>
   </div>
  </div>
  <div id="f28Presets"><strong id="f28PointCount"></strong><p id="f28Points"></p></div>
  <p id="f28Privacy" class="f28Muted"></p>
  <p id="f28ShareNotice" class="f28error" role="status"></p>
  <p id="f28ShareError" class="f28error" role="alert"></p>
  <div class="f28actions"><button id="f28Revoke" hidden>停用二维码</button><button id="f28Publish" class="primary" disabled>生成员工二维码</button></div>
 </div>`);
 const desk=modal('f28Approval','现场照片 AI 审核',`
 <div class="f28desk">
  <div class="f28rail">
   <div class="f28filter"><select id="f28Filter" aria-label="按审批状态筛选"><option value="pending">待 AI 核对</option><option value="approved">已通过</option><option value="rejected">已退回</option><option value="all">全部记录</option></select><button id="f28Refresh">刷新</button></div>
   <div id="f28Entries" aria-label="提交记录"></div>
  </div>
  <div id="f28Empty" class="f28empty"><strong></strong><p></p></div>
  <div id="f28Detail" hidden>
   <div class="line"><h3 id="f28PointName"></h3><span id="f28State" class="f28tag"></span></div>
   <p class="f28Muted" id="f28Sender"></p><p id="f28Note"></p>
   <div id="f28Pictures" hidden>
    <button id="f28Reference" hidden><img alt="点位参考图" id="f28Ref"><span>参考图 · 放大</span></button>
    <button id="f28Expand"><img id="f28Photo" alt="员工提交的现场照片"><span>现场照片 · 放大</span></button>
   </div>
   <p id="f28Inspect" role="status"></p>
   <p id="f28Decision" hidden></p>
   <form id="f28DecisionForm" hidden>
    <label>审批人<input id="f28Reviewer" maxlength="20" placeholder="填写姓名" autocomplete="off" required></label>
    <label>审批意见<textarea id="f28Comment" rows="1" maxlength="300" placeholder="退回时请说明重拍要求"></textarea></label>
    <label id="f28SyncLine"><input type="checkbox" id="f28Sync">通过后同步到验收点位</label>
    <div class="f28actions"><small>审批结果将同步至员工手机</small><button type="button" id="f28Reject">退回重拍</button><button type="button" id="f28Accept" class="primary">通过</button></div>
   </form>
   <p id="f28ReviewMessage" role="status"></p>
   <p id="f28ReviewError" class="f28error" role="alert"></p>
   <div class="f28actions"><button id="f28Import" hidden>同步到验收点位</button><button id="f28Next" class="primary" hidden>查看下一张</button></div>
   <p id="f28ImportHint" class="f28Muted"></p>
  </div>
 </div>
 <p id="f28DeskAlert" class="f28error" role="alert"></p>`,'<button id="f28CSV">导出记录</button>');
 const viewer=modal('f28PhotoDialog','照片详情','<div class="f28enlarge"><img id="f28Large" alt="放大查看" tabindex="0" role="button" aria-label="切换原始尺寸"></div>');
 const label={pending:'待 AI 核对',approved:'已通过',rejected:'已退回',all:'全部记录'};
 const fmt=(s)=>s?stamp28(s):'';
 const names=()=>proj?.rows?.length?proj.rows.map(r=>r.name):['现场全景'];
 const nameOf=s=>s.pointName||store.points.find(p=>p.id===s.point)?.name||'现场全景';
 const match=s=>proj?.rows?.find(r=>r.name===nameOf(s));
 const txt=(id,value)=>{$(id).textContent=value||''};
 const hide=(id,yes=true)=>{$(id).hidden=!!yes};
 const count=status=>store.submissions.filter(s=>s.status===status).length;
 let store={links:[],points:[],submissions:[]},known=false,workspaceName='',selected='',loaded=null,choice='',version=0,reading=false,saving=false,photoSeq=0;
 let qrKey='',renderKey='',photoKey='',draftTitle='',draftNames=[];
 const current=()=>store.submissions.find(s=>s.id===selected);
 async function call(op,params={}){
  let res;
  try{
   res=await fetch('/api/field28/'+op,{method:'POST',headers:{'Content-Type':'application/json','X-Chifang':'workspace'},body:JSON.stringify({project:scope28,...params}),cache:'no-store',signal:AbortSignal.timeout(30000)})
  }catch{throw Error('无法连接工作台。请检查本机服务后重试。')}
  const data=await res.json().catch(()=>null);
  if(!res.ok||data?.error||!data)throw Error(data?.error||'请关闭旧服务后重新启动最新版工作台。');
  return data
 }
 function setError(s){
  for(const id of ['f28Notice','f28DeskAlert','f28ShareError'])txt(id,s)
 }
 function usedNames(){return store.points.map(p=>p.name)}
 function outdated(){return store.active&&JSON.stringify(usedNames())!==JSON.stringify(names())}
 function refreshSummary(){
  const pending=count('pending'),active=store.active&&store.links.length>0;
  txt('f28Pending',String(pending));$('f28Pending').dataset.on=String(pending>0);
  const status=$('f28Status');
  if(known){
   const intro=store.archived?'已归档 · 仅查看':active?'扫码上传已开启':store.active?'待连接上传服务':'在点位的「拍照打卡」中生成员工二维码';
   const extra=store.submissions.length?' · 待 AI 核对 '+pending+' · 已通过 '+count('approved')+' · 已退回 '+count('rejected'):'';
   const key=intro+extra;
   if(status.textContent!==key){
    status.replaceChildren();const s=document.createElement(active?'b':'span');s.textContent=intro;status.append(s,extra)
   }
  }
  txt('f28Notice',outdated()?'验收点位已更改，重新生成二维码后员工才能看到新清单。':store.active&&!active?store.notice||'暂时没有可用的扫码地址，请检查网络。':'');
 }
 const recent=document.createElement('div');
 recent.id='recent28';recent.setAttribute('aria-label','手机最新上传');host.append(recent);
 const photos=new Map();
 function receiptPhoto(s){
  if(!photos.has(s.id)){
   const task=call('photo',{id:s.id}).then(({photo})=>{
    if(!photo?.startsWith('data:image/jpeg;base64,'))throw Error('现场照格式异常');
    return photo
   }).catch(e=>{photos.delete(s.id);throw e});
   photos.set(s.id,task);
   if(photos.size>12)photos.delete(photos.keys().next().value)
  }
  return photos.get(s.id)
 }
 let recentKey='',importing=false;
 function preview(){
  const latest=store.submissions.slice(0,6),key=JSON.stringify(latest.map(s=>[s.id,s.status]));
  if(key===recentKey)return;
  recentKey=key;recent.replaceChildren();
  for(const s of latest){
   const btn=document.createElement('button'),img=new Image(),caption=document.createElement('span');
   btn.type='button';img.alt='读取中';caption.textContent=nameOf(s)+' · '+label[s.status]+'\n'+s.by+' · '+fmt(s.created);
   btn.append(img,caption);recent.append(btn);
   receiptPhoto(s).then(photo=>{
    img.alt=nameOf(s)+'现场照';img.src=photo;
    btn.onclick=()=>large28({name:nameOf(s),live:photo},'live','手机现场照')
   }).catch(()=>{img.alt='重新读取';recentKey=''})
  }
 }
 async function receive(){
  if(importing||running||busy||saving||active28||!proj||store.archived||!$('editor').hidden||document.activeElement?.matches('input,textarea'))return;
  importing=true;
  try{
   const seen=new Set(),items=[];
   for(const s of store.submissions){
    const row=match(s);
    if(!row||seen.has(row))continue;
    seen.add(row);
    if(s.status!=='pending'||row.fieldSubmission===s.id||row.ticket||row.manual)continue;
    items.push({s,row});if(items.length===4)break
   }
   if(!items.length)return;
   const updated=new Map();
   for(const {s,row} of items){
    const photo=await receiptPhoto(s);
    updated.set(row,{...row,live:photo,liveFile:null,liveHash:await photoHash28(photo),fieldSubmission:s.id,by:s.by,time:fmt(s.created),note:(s.note||row.note||'').slice(0,100),ai:null,aiError:'',auto:4,decision:4,reason:'手机现场照已收到，待 AI 核对',diff:null,duplicate:'',wrongPoint:''})
   }
   if(busy||saving||active28||!$('editor').hidden||document.activeElement?.matches('input,textarea'))return;
   await change(async()=>{
    if(items.some(({s,row})=>match(s)!==row||store.submissions.find(x=>x.id===s.id)?.status!=='pending'))throw Error('记录已更新');
    return {...proj,rows:proj.rows.map(row=>updated.get(row)||row)}
   },'收到手机上传 · '+items.map(({row})=>row.name).join('、')+' · 待 AI 核对')
  }catch(e){setError('照片已收，点位同步将重试。'+e.message)}
  finally{importing=false}
 }
 function applyState(data){
  if(!Array.isArray(data.submissions))throw Error('未能读取审批记录，请重新打开工作台。');
  store={links:[],points:[],...data};known=true;
  txt('f28DeskAlert','');refreshSummary();preview();
  if(share.open)paintQR();
  if(desk.open)paintDesk()
 }
 async function refresh(force=false){
  if(saving||(!force&&(reading||document.hidden||window.frameElement?.hidden)))return;
  const seq=++version;reading=true;
  try{
   const data=await call('list');
   if(seq===version){applyState(data);await receive();if(autoOn)drain28()}
  }catch(e){if(seq===version){setError(e.message);if(!known)txt('f28Status','暂未连接审批服务')}}
  finally{if(seq===version)reading=false}
 }
 function pendingAction(on){
  saving=on;
  if(on){version++;reading=false}
  for(const id of ['f28DecisionForm','f28Entries','f28Filter','f28Refresh','f28Import','f28Revoke','f28Publish','f28Next'])$(id).inert=on;
  for(const el of [desk,share])el.querySelector('[data-dismiss]').disabled=on
 }
 for(const el of [desk,share])el.oncancel=e=>{if(saving)e.preventDefault()};
 function newPlan(){
  draftNames=names();draftTitle=proj?.name||workspaceName||scope28
 }
 function paintQR(){
  const links=store.links||[],active=store.active&&links.length&&!store.archived&&usedNames().includes(pointName);
  const fresh=outdated();
  const currentTitle=store.active?store.title||draftTitle:draftTitle;
  txt('f28InvitationHint',currentTitle+' · '+scope28);
  $('f28Publish').disabled=!known||!!store.archived||!proj;
  txt('f28Publish',store.archived?'项目已归档':store.active?'重新生成二维码':'生成员工二维码');
  hide('f28Revoke',!store.active||store.archived);hide('f28Share',!active);
  const currentPoints=store.active?usedNames():draftNames;
  txt('f28PointCount',(store.active?'已发布':'将发布')+' · '+currentPoints.length+' 个点位');
  txt('f28Points',currentPoints.join('、')+(!proj?.rows?.length&&!store.active?'。如需分点验收，请先保存下方点位清单。':''));
  txt('f28Privacy',store.archived?'项目已归档，请恢复后再接收新照片。':active?
   '扫码后自动选中当前点位。请仅向项目员工分享二维码。员工可在原手机浏览器查看审批结果。停止或更换二维码后，旧链接失效，已上传的照片仍可审批。':
   '二维码有效期为 24 小时。持码人可查看项目名称和点位、提交照片并查询自己的审批结果。请仅向项目员工分享。');
  txt('f28ShareNotice',[store.notice,fresh?'清单已改变。重新生成将发布当前 '+names().length+' 个点位，旧码随即失效。':''].filter(Boolean).join(' '));
  const k=JSON.stringify([active,links,store.expires]);
  if(qrKey===k)return;
  qrKey=k;
  $('f28Address').replaceChildren();$('f28QR').replaceChildren();$('f28Link').value='';txt('f28Copied','');
  if(!active)return;
  for(const [i,link] of links.entries()){
   const opt=document.createElement('option');opt.value=String(i);
   const host=new URL(link.url).host;
   opt.textContent=(link.label||'扫码入口')+(link.label?.includes(host)?'':' · '+host);
   opt.selected=choice?host===choice:i===0;
   $('f28Address').append(opt)
  }
  showLink()
 }
 function showLink(){
  const item=store.links[Number($('f28Address').value)];if(!item)return;
  const url=new URL(item.url);choice=url.host;const point=store.points.find(p=>p.name===pointName);if(!point)return;url.hash+='&point='+point.id;
  const secure=url.protocol==='https:';
  txt('f28Copied','');txt('f28Network','有效至 '+fmt(store.expires));
  txt('f28NetworkHelp',secure?'员工可在手机浏览器打开公司上传地址，拍照后提交。':'手机和电脑请连接同一可信的局域网，并保持工作台运行。若有多个地址，请选择手机可访问的网卡。');
  $('f28Link').value=url.href;
  $('f28QR').replaceChildren();
  try{$('f28QR').innerHTML=window.cfFieldQR(url.href);$('f28SaveQR').disabled=false}
  catch{txt('f28QR','请复制链接发给员工');$('f28SaveQR').disabled=true}
 }
 $('f28Address').onchange=showLink;
 $('f28Local').onclick=()=>{const action=captureLocal;share.close();action?.()};
 window.cfCapture28=async(name,capture)=>{
  pointName=name;captureLocal=capture;txt('f28ThisPoint',name+' · 手机扫码打卡');
  txt('f28ShareError','');qrKey='';newPlan();share.showModal();paintQR();
  try{await window.ready28;if(!workspaceName)workspaceName=await cfDB.projectName();newPlan();await refresh(true)}
  catch(e){txt('f28ShareError',e.message)}
 };
 share.onclose=()=>{$('f28QR').replaceChildren();$('f28Link').value='';qrKey=''};
 $('f28Copy').onclick=async()=>{
  const link=$('f28Link');
  try{await navigator.clipboard.writeText(link.value);txt('f28Copied','员工链接已复制。')}
  catch{link.focus();link.select();txt('f28Copied','请按 Ctrl+C 复制选中的链接。')}
 };
 $('f28SaveQR').onclick=async()=>{
  const el=$('f28QR').querySelector('svg');if(!el)return;
  const img=new Image(),canvas=document.createElement('canvas');
  const svg=el.cloneNode(true);svg.setAttribute('width','1024');svg.setAttribute('height','1024');
  const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));
  try{
   img.src=url;await img.decode();canvas.width=canvas.height=1024;
   const context=canvas.getContext('2d');context.fillStyle='#ffffff';context.fillRect(0,0,1024,1024);context.drawImage(img,0,0,1024,1024);
   const file=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!file)throw Error();
   saveFile(scope28+'-点位'+(store.points.findIndex(p=>p.name===pointName)+1)+'-员工上传二维码.png',file,'image/png');txt('f28Copied','已生成二维码图片，请仅在项目内部分享。')
  }catch{txt('f28Copied','未能保存图片，请复制员工链接。')}
  finally{URL.revokeObjectURL(url)}
 };
 async function changeInvite(op){
  if(saving||store.archived)return;
  const publish=op==='publish';
  if(store.active&&!confirm((publish?'重新生成后，员工需要扫描新二维码。':'停用后，员工将无法继续使用原二维码。')+'其他点位的旧码也会失效，已提交的照片和审批记录会保留。是否继续？'))return;
  pendingAction(true);txt('f28ShareError','');
  try{
   if(publish){
    await window.ready28;await pendingNotes;await updateFromDisk();
    if(busy||noteError||cfDB.dirty)throw Error('请先确认验收清单已保存，再发布二维码。');
    newPlan()
   }
   const data=await call(op,publish?{title:draftTitle,points:draftNames}:{});
   qrKey='';applyState(data);
   if(publish&&store.active&&store.links.length)$('f28Share').scrollIntoView({block:'nearest'})
  }catch(e){txt('f28ShareError',e.message)}
  finally{pendingAction(false)}
 }
 $('f28Publish').onclick=()=>changeInvite('publish');
 $('f28Revoke').onclick=()=>changeInvite('revoke');

 function paintDesk(){
  txt('f28ApprovalHint',(store.title||proj?.name||scope28)+' · '+count('pending')+' 张待 AI 核对');
  const filter=$('f28Filter');
  for(const opt of filter.options)opt.textContent=label[opt.value]+' · '+(opt.value==='all'?store.submissions.length:count(opt.value));
  $('f28CSV').disabled=!store.submissions.length;
  const rows=store.submissions.filter(s=>filter.value==='all'||filter.value===s.status);
  if(!rows.some(s=>s.id===selected))selected=rows[0]?.id||'';
  const list=$('f28Entries');
  const key=JSON.stringify([filter.value,selected,rows.map(s=>[s.id,s.status])]);
  if(renderKey!==key){
   renderKey=key;
   const scroll=[list.scrollLeft,list.scrollTop];list.replaceChildren();
   for(const row of rows){
    const b=document.createElement('button');b.type='button';b.setAttribute('aria-pressed',String(selected===row.id));
    b.innerHTML='<span class="line"><span class="f28title">'+esc(nameOf(row))+'</span><span class="f28tag" data-status="'+esc(row.status)+'">'+esc(label[row.status])+'</span></span><small>'+esc(row.by)+' · '+esc(fmt(row.created))+'</small>';
    b.onclick=()=>{if(!saving){selected=row.id;paintDesk()}};
    list.append(b)
   }
   list.scrollLeft=scroll[0];list.scrollTop=scroll[1]
  }
  const s=current();
  hide('f28Detail',!s);hide('f28Empty',!!s);
  if(!s){
   photoSeq++;loaded=null;photoKey='';$('f28Photo').removeAttribute('src');$('f28Ref').removeAttribute('src');
   $('f28Empty').querySelector('strong').textContent=!known?'正在连接工作台…':filter.value==='pending'?'没有待 AI 核对的照片':'尚无匹配记录';
   $('f28Empty').querySelector('p').textContent=store.submissions.length?'切换左侧筛选可查看其他记录。':store.active?'员工上传后，照片会自动出现在这里。':'在点位的「拍照打卡」中生成二维码，员工扫码后即可拍照上传。';
   return
  }
  const newKey=JSON.stringify([s.id,s.status,store.archived]);
  if(photoKey!==newKey){
   const previousID=loaded?.id;photoKey=newKey;photoSeq++;
   if(previousID!==s.id){loaded=null;$('f28Comment').value='';txt('f28ReviewMessage','');txt('f28ReviewError','');$('f28Detail').scrollTop=0}
   txt('f28PointName',nameOf(s));txt('f28Sender',s.by+' · '+fmt(s.created)+' 提交');txt('f28Note',s.note?'现场说明　'+s.note:'');hide('f28Note',!s.note);
   txt('f28State',label[s.status]);$('f28State').dataset.status=s.status;
   const pending=s.status==='pending';
   hide('f28DecisionForm',true);hide('f28Decision',false);
   txt('f28Decision',pending?'等待 AI 核对，请在验收页开启自动审核。':[s.reviewer,fmt(s.reviewed),label[s.status]].join(' · ')+(s.comment?'\n'+s.comment:''));
   $('f28Accept').disabled=$('f28Reject').disabled=true;
   hide('f28SyncLine');hide('f28Import');txt('f28ImportHint','');
   if(loaded?.id===s.id)showPhoto(s);else fetchPhoto(s,photoSeq)
  }else if(loaded&&(loaded.row!==match(s)||loaded.rev!==rev)){
   loaded=null;photoSeq++;fetchPhoto(s,photoSeq)
  }
  hide('f28Next',s.status==='pending'||!count('pending')||store.archived)
 }
 function showPhoto(s){
  const {photo,result,row}=loaded;
  $('f28Photo').src=photo;
  if(row?.ref)$('f28Ref').src=row.ref;else $('f28Ref').removeAttribute('src');
  hide('f28Reference',!row?.ref);hide('f28Pictures',false);
  const text=result?'本机初筛 · '+result.reason+(result.diff!=null?'　差异指数 '+result.diff+'/100':''):'清单中暂无此点位，仍可直接审批照片。';
  txt('f28Inspect',text);$('f28Inspect').dataset.match=result?.auto===1?'yes':'no';
  const canSync=row&&!row.ticket&&!store.archived&&row.fieldSubmission!==s.id;
  const autoSync=canSync&&!row.live&&!row.note&&!row.manual;
  hide('f28SyncLine');
  $('f28Sync').checked=!!autoSync;
  hide('f28Import');
  txt('f28Import',row?.live?'替换点位现场照':'同步到验收点位');
  txt('f28ImportHint',true||s.status==='rejected'?'':!row?'如需计入验收进度，请先保存同名点位，再从已通过的记录中同步。':
    row.fieldSubmission===s.id?'已同步到本机验收清单。':row.ticket?'此点位有关联的整改工单。审批照片不会改变工单，请在整改台账中处理。':
    !autoSync?'点位已有照片或记录，通过后可手动选择是否替换。':'现场照片仅在本机核对，审批通过后可计入验收进度。');
  $('f28Accept').disabled=$('f28Reject').disabled=false
 }
 async function fetchPhoto(s,seq){
  hide('f28Pictures');hide('f28SyncLine');hide('f28Import');txt('f28ImportHint','');
  $('f28Accept').disabled=$('f28Reject').disabled=true;
  $('f28Photo').removeAttribute('src');$('f28Ref').removeAttribute('src');
  $('f28Inspect').dataset.match='';txt('f28Inspect','正在读取现场照并与点位清单比对…');
  try{
   const photo=await receiptPhoto(s);
   if(seq!==photoSeq)return;
   if(!photo?.startsWith('data:image/jpeg;base64,'))throw Error('现场照片格式异常。');
   const image=new Image();image.src=photo;await image.decode();
   const row=match(s),result=row?{name:row.name,ref:row.ref,live:photo}:null,at=rev;
   if(result){
    await examine(result);
    await matchChecklist28(result,proj.rows,proj.rows.indexOf(row))
   }
   if(seq!==photoSeq||selected!==s.id)return;
   loaded={id:s.id,photo,result,row,rev:at};showPhoto(s)
  }catch(e){
   if(seq!==photoSeq)return;
   txt('f28Inspect','照片暂时无法读取，请刷新后重试。');txt('f28ReviewError',e.message)
  }
 }
 function toggleFull(){
  const el=$('f28Large');el.dataset.full=String(el.dataset.full!=='true');
  $('f28PhotoDialog').querySelector('.f28enlarge').scrollTo(0,0)
 }
 $('f28Large').onclick=toggleFull;
 $('f28Large').onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();toggleFull()}};
 viewer.onclose=()=>$('f28Large').removeAttribute('src');
 function enlarge(ref){
  const s=current();if(!loaded||!s||s.id!==loaded.id)return;
  const src=ref?loaded.row?.ref:loaded.photo;if(!src)return;
  txt('f28PhotoDialogName',nameOf(s)+' · '+(ref?'参考图':'现场照片'));txt('f28PhotoDialogHint','点击图片切换原始尺寸');
  $('f28Large').src=src;$('f28Large').dataset.full='false';viewer.showModal()
 }
 $('f28Expand').onclick=()=>enlarge(false);$('f28Reference').onclick=()=>enlarge(true);
 async function syncPoint(s,picture,manual){
  if(s.status!=='approved'||store.archived||!picture||s.id!==picture.id)throw Error('请重新选择已通过的照片。');
  const expected=picture.row;
  if(!expected||expected.ticket||expected!==match(s)||picture.rev!==rev)throw Error('点位已更新，请刷新审批记录再同步。');
  if(expected.fieldSubmission===s.id)return;
  if(expected.live||expected.note||expected.manual){
   if(!manual)throw Error('点位已有记录，请核对后手动同步。');
   if(!confirm('同步将替换「'+expected.name+'」现有现场照、备注与复核记录。原手机提交记录仍保留。确认替换？'))return false
  }
  const i=proj.rows.indexOf(expected),fileKey=shotKey28();
  try{
   await change(async()=>{
    await verifySource28();
    if(proj.rows[i]!==expected||rev!==picture.rev||match(s)!==expected||!picture.result)throw Error('清单已更新，请刷新重试。');
    const binary=atob(picture.photo.slice(picture.photo.indexOf(',')+1)),bytes=new Uint8Array(binary.length);
    for(let j=0;j<binary.length;j++)bytes[j]=binary.charCodeAt(j);
    const file=new Blob([bytes],{type:'image/jpeg'});originals28.set(fileKey,file);
    const next={...expected,...clearReview,fieldSubmission:s.id,manual:1,reviewer:s.reviewer,checked:fmt(s.reviewed),basis:s.comment||'现场照片 AI 审核通过',time:fmt(s.created),by:s.by,note:(s.note||'').replace(/[\r\n\t]+/g,' ').slice(0,100),live:picture.photo,liveFile:fileKey,liveHash:await photoHash28(picture.photo),decision:null,wrongPoint:'',duplicate:'',ai:null,aiError:''};
    await examine(next);await matchChecklist28(next,proj.rows,i);
    return replaceRow(i,next)
   },expected.name+' · 手机照片已同步，审批通过。');
   picture.row=match(s);picture.rev=rev;
   return true
  }finally{if(proj?.rows[i]?.liveFile!==fileKey)originals28.delete(fileKey)}
 }
 async function decide(status){
  const s=current(),picture=loaded;
  if(!s||s.status!=='pending'||saving||store.archived||!picture||s.id!==picture.id)return;
  txt('f28ReviewError','');txt('f28ReviewMessage','');
  const reviewer=$('f28Reviewer').value.trim(),comment=$('f28Comment').value.trim(),accept=status==='approved';
  if(!reviewer){txt('f28ReviewError','请填写审批人姓名。');$('f28Reviewer').focus();return}
  if(!accept&&!comment){txt('f28ReviewError','请填写退回原因和重拍要求。');$('f28Comment').focus();return}
  const sync=accept&&!$('f28SyncLine').hidden&&$('f28Sync').checked;
  if(accept&&(picture.row!==match(s)||picture.rev!==rev)){txt('f28ReviewError','点位已变化，请刷新记录并核对新参考图。');return}
  if(accept&&picture.result?.auto===3&&!confirm('本机初筛发现差异。请确认已核实现场，仍要通过这张照片吗？'))return;
  pendingAction(true);
  try{
   const data=await call('review',{id:s.id,reviewer,comment,status});
   const recorded=data.submissions.find(r=>r.id===s.id);
   let note=accept?'已通过审批。':'已退回，员工可在原手机浏览器查看意见并重拍。',warning='';
   if(sync){
    try{if(await syncPoint(recorded,picture,false))note='审批已通过，现场照已同步至验收点位。'}
    catch(e){warning='审批已保存，点位尚未同步。'+e.message}
   }
   $('f28Filter').value='all';applyState(data);
   txt('f28ReviewMessage',note);txt('f28ReviewError',warning)
  }catch(e){txt('f28ReviewError',e.message)}
  finally{pendingAction(false)}
 }
 $('f28DecisionForm').onsubmit=e=>e.preventDefault();
 $('f28Accept').onclick=()=>decide('approved');
 $('f28Reject').onclick=()=>decide('rejected');
 $('f28Import').onclick=async()=>{
  if(saving)return;
  pendingAction(true);txt('f28ReviewError','');
  try{
   if(await syncPoint(current(),loaded,true)){showPhoto(current());txt('f28ReviewMessage','已同步到验收点位。')}
  }catch(e){txt('f28ReviewError',e.message)}
  finally{pendingAction(false)}
 };
 $('f28CSV').onclick=()=>{
  const records=[['项目编号','点位','提交人','提交时间','现场说明','审批状态','审批人','审批时间','审批意见','提交单号'],...store.submissions.map(s=>[scope28,nameOf(s),s.by,fmt(s.created),s.note,label[s.status],s.reviewer,fmt(s.reviewed),s.comment,s.id])];
  saveFile(scope28+'-现场照片 AI 审核记录.csv','\uFEFF'+records.map(row=>row.map(safeCell).join(',')).join('\r\n'),'text/csv;charset=utf-8')
 };
 $('f28Next').onclick=()=>{$('f28Filter').value='pending';selected='';paintDesk()};
 $('f28Filter').onchange=()=>{selected='';paintDesk()};
 $('f28Refresh').onclick=async()=>{if(!loaded)photoKey='';txt('f28ReviewError','');await refresh(true)};
 $('f28Inbox').onclick=()=>{
  selected='';renderKey='';photoKey='';
  $('f28Filter').value=count('pending')||!store.submissions.length?'pending':'all';
  desk.showModal();paintDesk();refresh(true)
 };
 desk.onclose=()=>{
  photoSeq++;loaded=null;selected='';photoKey='';$('f28Photo').removeAttribute('src');$('f28Ref').removeAttribute('src');
  $('f28Comment').value='';$('f28Reviewer').value=''
 };
 const configUI=modal('f28Config','异地上传设置',`
 <div class="f28body">
 <p id="netState28" role="status"></p>
 <div class="netModes"><button id="netLan28" type="button">同一局域网<small>手机与电脑内网直连</small></button><button id="netWan28" type="button">企业 HTTPS 网关<small>支持 4G、5G 和异地 Wi-Fi</small></button></div>
 <p id="netLanHelp28">仅使用内网地址。员工和电脑需连接同一可信局域网。</p>
 <section id="netFields28">
 <label>企业服务器地址<input id="netUrl28" type="url" autocomplete="off" placeholder="https://field.example.com"></label>
 <label>网关连接密钥<input type="password" id="netSecret28" autocomplete="new-password" maxlength="128" placeholder="由企业管理员提供"></label>
 <small>仅填写公司自管的网关。测试会向此地址验证密钥，不发送项目照片。保存后应用于本机全部项目，保留内网入口。</small>
 <details><summary>企业如何接入</summary><p>在公司服务器上运行随附的网关并配置 HTTPS。将服务器地址和相同的连接密钥填入此处，测试成功后保存。在点位的「拍照打卡」中生成二维码，连接成功后选择异地地址。公司工作台需保持在线。</p><p>部署说明位于 Source / field28 / 异地部署.md</p></details>
 </section>
 <p id="netResult28" role="status"></p>
 <div class="f28actions"><button id="netTest28">测试连接</button><button class="primary" id="netSave28">保存设置</button></div>
 </div>`);
 let useWan=true,netBusy=false,storedURL='',hasSecret=false;
 function setMode28(wan){
  useWan=wan;
  $('netLan28').setAttribute('aria-pressed',String(!wan));$('netWan28').setAttribute('aria-pressed',String(wan));
  $('netFields28').hidden=$('netTest28').hidden=!wan;$('netLanHelp28').hidden=wan;
  $('netResult28').textContent='';
 }
 $('netWan28').onclick=()=>setMode28(true);$('netLan28').onclick=()=>setMode28(false);
 function hint28(){
   $('netSecret28').placeholder=hasSecret&&$('netUrl28').value.trim().replace(/\/+$/,'')===storedURL?'已保存，留空沿用原密钥':'由企业管理员提供，32 至 128 位';
   $('netResult28').textContent=''
 }
 $('netUrl28').oninput=$('netSecret28').oninput=hint28;
 function netLock28(on){netBusy=on;configUI.querySelectorAll('button,input').forEach(e=>e.disabled=on)}
 configUI.oncancel=e=>{if(netBusy)e.preventDefault()};
 configUI.onclose=()=>{$('netSecret28').value=''};
 async function showConfig(){
   configUI.showModal();netLock28(true);setMode28(true);
   $('netState28').textContent='正在读取本机设置…';$('netUrl28').value='';$('netSecret28').value='';
   try{const d=await call('settings');storedURL=d.url;hasSecret=d.saved;
    $('netUrl28').value=storedURL;hint28();
    $('netState28').textContent=d.online?'企业网关已连接 · 异地与内网均可用':storedURL?'已配置企业网关 · '+(store.active?'等待连接':'发布打卡码后连接'):'当前仅限局域网 · 尚未配置企业服务器';
   }catch(e){$('netState28').textContent=e.message}finally{netLock28(false)}
 }
 $('f28Settings').onclick=$('f28MoreSettings').onclick=showConfig;
 async function netAction28(save){
  if(netBusy)return;
  const url=$('netUrl28').value.trim().replace(/\/+$/,''),key=$('netSecret28').value.trim();
  const msg=$('netResult28');
  if(useWan&&(!/^https:\/\/[^/?#@]+$/i.test(url)||(!key&&(!hasSecret||url!==storedURL)))){msg.textContent='请填写企业 HTTPS 根地址和网关连接密钥。';return}
  if(!useWan&&storedURL&&!confirm('切换后本机所有项目将停止异地收件，并移除本机保存的网关配置。继续吗？'))return;
  netLock28(true);msg.textContent=save?'保存中…':'正在验证企业网关…';
  try{
   if(!useWan){await call('disable')}
   else await call(save?'configure':'probe',{url,key});
   if(save){
    storedURL=useWan?url:'';hasSecret=useWan;
    $('netSecret28').value='';$('netUrl28').value=storedURL;hint28();
    $('netState28').textContent=useWan?'企业配置已保存 · 连接成功后可使用异地码':'当前仅限局域网';
    msg.textContent=useWan?'设置已保存。请在拍照打卡中查看网关连接状态。':'已保存局域网模式。';
    choice='';qrKey='';await refresh(true)
   }else msg.textContent='企业网关验证成功。测试不会更改已保存的设置。'
  }catch(e){msg.textContent=e.message}finally{netLock28(false)}
 }
 $('netTest28').onclick=()=>netAction28(false);$('netSave28').onclick=()=>netAction28(true);



 let autoOn=false,running=false;
 const backoff=new Map(),msg=t=>txt('autoMsg28',t);
 $('auto28').onclick=async()=>{
  if(autoOn){autoOn=false;txt('auto28','开启 AI 自动审核');msg('已暂停。已发出的请求可能仍会完成。');return}
  await checkProvider28();
  if(!provider28?.configured||provider28.private||provider28.mode!=='vision')return msg('请先允许项目外发并配置视觉模型。');
  if(!confirm('本次打开的项目「'+proj.name+'」将把待核对和后续扫码照片、效果图及点位名称发送给已配置的视觉模型。请确认已获授权且照片不含敏感信息。AI 将直接通过或退回，无需人工审批。关闭或刷新页面即停止。'))return;
  autoOn=true;backoff.clear();txt('auto28','暂停 AI 自动审核');msg('自动审核已开启，等待员工上传。');refresh(true)
 };
 async function drain28(){
  if(running||busy||active28||saving||store.archived||!proj||!$('editor').hidden)return;
  const s=store.submissions.filter(x=>x.status==='pending'&&!(backoff.get(x.id)>Date.now())).sort((a,b)=>String(a.created).localeCompare(String(b.created)))[0];
  if(!s)return;
  running=true;
  try{
   await updateFromDisk();
   const row=match(s),i=proj.rows.indexOf(row);
   if(!row?.ref)throw Error('请先补齐同名点位及效果图');
   if(!autoOn||busy||active28)return;
   msg('AI 正在核对 · '+row.name);
   let verdict=row;
   if(row.fieldSubmission!==s.id||!row.ai){
    const photo=await receiptPhoto(s);
    if(!autoOn||active28||busy)return;
    await change(async()=>{
     await verifySource28();
     if(match(s)!==row||!autoOn||!await cfDB.checkExternal())throw Error('项目已变化或禁止外发');
     const next={...row,...clearReview,live:photo,liveHash:await photoHash28(photo),liveFile:null,fieldSubmission:s.id,by:s.by,time:fmt(s.created),note:row.fieldSubmission===s.id?row.note:[row.note,s.note].filter(Boolean).join(' ').slice(0,100),ai:null,aiError:'',decision:null,duplicate:'',wrongPoint:''};
     await examine(next);await matchChecklist28(next,proj.rows,i);
     if(!autoOn)throw Error('已暂停');
     const answer=await prepareAI28(next,epoch28);
     if(answer?.ai?.mode!=='vision'||!autoOn)throw Error('未取得有效的视觉核对结果');
     Object.assign(next,answer);
     if(next.duplicate||next.liveHash&&next.liveHash===await photoHash28(next.ref)){next.decision=3;next.ai.reason='照片重复或与效果图完全相同，请重新实拍。'}
     verdict=next;
     if(row.ticket||row.manual)return replaceRow(i,row);
     return replaceRow(i,next)
    },row.name+' · AI 核对完成')
   }
   const pass=verdict.decision===1,comment=((pass?'匹配。':'请重新拍摄。')+(verdict.wrongPoint||verdict.duplicate||verdict.ai.reason)).slice(0,290);
   const data=await call('review',{id:s.id,reviewer:'AI视觉核对',status:pass?'approved':'rejected',comment});
   applyState(data);msg(row.name+' · '+comment+(row.ticket||row.manual?'（保留已有工单或人工结论）':'')+' · 自动审核中')
  }catch(e){backoff.set(s.id,Date.now()+60000);msg(nameOf(s)+' · '+e.message+'，1 分钟后重试。')}
  finally{running=false}
 }
 const start=()=>refresh(true);
 queueMicrotask(()=>Promise.resolve(window.ready28).then(start,start));
 setInterval(()=>{if(!reading)refresh(autoOn)},1000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
 window.addEventListener('focus',()=>refresh())
})();
