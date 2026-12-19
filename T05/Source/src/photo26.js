'use strict';
// 远墙上贴地的遮挡区域用比例换算，纵向深度为待复测的预留值。
// 仅以确实投影到远墙内的区域参与排位，近景遮挡不能由单张相片反推深度。
function reserves26(s){
 const [L,T,R,B]=s.view.wall, list=[];
 for(const m of s.view.masks){
  if(m.y+m.h<B-.038||m.y+m.h>B+.075||m.y>=B||m.x>=R||m.x+m.w<=L)continue;
  const a=Math.max(0,Math.floor((m.x-L)/(R-L)*s.w*100)/100-.14);
  const b=Math.min(s.w,Math.ceil((m.x+m.w-L)/(R-L)*s.w*100)/100+.14);
  if(b-a>.05)list.push([a,b])
 }
 const merged=[];
 for(const [a,b] of list.sort((a,b)=>a[0]-b[0])){
  const tail=merged.at(-1);
  if(tail&&a<=tail[1])tail[1]=Math.max(tail[1],b);else merged.push([a,b]);
 }
 return merged.map(([a,b])=>({x:round(a),y:0,w:round(b-a),d:1.5,name:'照片保护区预留（须实测）'}))
}
function pose26(file){
 const v=file?.view;
 return v&&Array.isArray(v.wall)&&v.wall.length===4&&v.wall.every(n=>Number.isFinite(n)&&n>=0&&n<=1)&&v.wall[2]-v.wall[0]>=.08&&v.wall[3]-v.wall[1]>=.07&&v.wall[3]<.995&&Array.isArray(v.masks)&&v.masks.length<=12&&v.masks.every(r=>[r.x,r.y,r.w,r.h].every(t=>Number.isFinite(t)&&t>=0&&t<=1)&&r.x+r.w<1.001&&r.y+r.h<1.001)&&Number.isFinite(v.eye)&&v.eye>=.5&&v.eye<=4
}
let atlasLoad26;
// The packaged AI scene photos already carry a visible label. Recognise only
// exact matches, never assume an uploaded photo is AI based on its filename.
async function knownScene26(file){
 const samples={
  152585:'2f333ed75235c515e02ce21a919aa3fbdcaa6b0e033887d2595067a3367907de',
  169276:'0a2efbb3b52b44bdeed6d0715ac7d9a8d8610d1d2126fba5d3cad0f241d97bf3',
  440207:'31ec2c6daae61dee4d9610300db1d1c1ae53600466d29442d2c2f1b9c3f6c4e7',
  518577:'5423d8086f2d81bcd60b1a63bd836c5ba56efd7903eb44cefb276be16de4a9ba',
  450334:'0552714f5b64d3405f14a13bfcc606ace7b9b241e2e69254ac40492ed9312e7e',
  467898:'1d35bb7b52a5866a2ce17ec7ad53c3585eba041b803c789a46be582fac206e0b'
 };
 if(!samples[file.size]||!crypto.subtle)return false;
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()));
 return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')===samples[file.size]
}

// Mark a display/export copy only. The uploaded file, vision input, saved
// database record and previous shared revisions remain byte-for-byte intact.
const copies26=new WeakMap();
async function labeledCopy26(uri,text,corner){
 const im=new Image();im.src=uri;await im.decode();
 const c=document.createElement('canvas');
 try{
  c.width=im.naturalWidth;c.height=im.naturalHeight;
  const ctx=c.getContext('2d',{alpha:false});
  ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(im,0,0);
  markImage26(c,text,corner);
  const jpg=jpeg300_26(c.toDataURL('image/jpeg',.96));
  if(!jpg.startsWith('data:image/jpeg;base64,')||ctx.isContextLost?.())throw Error('标识写入失败，请重新选择图片。');
  return jpg
 }finally{c.width=c.height=1}
}
async function prepareImages26(s){
 if(!s.photo)return;
 const copies={};
 if(s.view?.aiSource&&!s.view.prelabelled)
  copies.photo=await labeledCopy26(s.photo,'AI 生成 · 场地底图','top-left');
 // Previous local composites said only “示意”. Label the old rendered
 // pixels without rerendering the room from a lower-resolution backup.
 const local=s.edited?s.local:s.shot;
 if(!s.labelVersion&&local&&(s.view?.aiSource||legacyTextures26(s,generate(s)))){
  copies.local=local;
  copies.marked=await labeledCopy26(local,s.view?.aiSource?'AI 生成底图':'含 AI 生成素材','bottom-left')
 }
 copies26.set(s,copies)
}
function textures26(){
 if(!atlasLoad26)atlasLoad26=Promise.all((window.studioTextures26||[]).map(async uri=>{
  const i=new Image();i.src=uri;await i.decode();return i
 })).catch(()=>[]);
 return atlasLoad26
}
function photoStudio26(onChange,apply,abandon){
 const panel=$('venuePanel'),canvas=$('alignCanvas'),ctx=canvas.getContext('2d'),clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
 const board=$('board26'),input=$('photo'),zone=$('select26'),precise=$('wallNums'),remote=$('remote26');
 const safeImage=async data=>{const im=new Image();im.src=data;await im.decode();return im};
 const pct=n=>+(n*100).toFixed(1);
 const sizes=['左边界 %','上边界 %','右边界 %','下边界 %'];
 precise.innerHTML=sizes.map((t,i)=>'<label>'+t+'<input type="number" id="bound'+i+'" min="0" max="100" step="0.1"></label>').join('');
 let src=null,scan=null,view=null,data='',seq=0,mode='wall',drag=null,draft=null,adjusted=false,fromCloud=false,waiting=Promise.resolve(),options={},active=null;
 let previous=null,sourceFile=null,prelabelled=false;
 function scanPhoto(c){
  // Copy native pixels to a CPU-backed canvas before the detector creates
  // its 320 × 200 working image. GPU mipmapping can move structural lines.
  const cpu=document.createElement('canvas');cpu.width=c.width;cpu.height=c.height;
  const ctx=cpu.getContext('2d',{willReadFrequently:true});
  ctx.putImageData(c.getContext('2d').getImageData(0,0,c.width,c.height),0,0);
  return inspectVenue26(cpu)
 }
 const info=(msg,err=false)=>{$('imgStatus').textContent=msg;$('imgStatus').style.color=err?'var(--red, #902f14)':'var(--muted, #575173)'};
 const within=()=>panel.hidden===false;
 const hasCloud=()=>{try{return /^http:\/\/127\.0\.0\.1:\d+$/.test((location.protocol==='about:'?parent:window).location.origin)}catch{return false}};
 if(hasCloud())fetch('/photo-options',{cache:'no-store'}).then(r=>r.ok?r.json():{}).then(o=>{options=o||{};buttons()}).catch(()=>{});
 function buttons(){
  $('visionButton').hidden=!(options.vision&&data&&scan&&scan.status!=='reject');
  $('where26').textContent=options.vision?'仅在你确认后发送照片。AI 复核服务为 '+options.visionHost+'。':'本地结构线初筛，无法判断所有照片内容。原图不会自动上传。';
 }
 const original=()=>({wall:scan.wall?.length===4?scan.wall.slice():[.24,.29,.76,.69],eye:scan.eye||1.75,masks:(scan.obstacles||[]).slice(0,12).map(r=>({...r}))});
 function sync(){
  if(!view)return;
  view.wall.forEach((n,i)=>$('bound'+i).value=pct(n));
  $('photoEye').value=view.eye;
  const list=$('protectionList');list.replaceChildren();
  view.masks.forEach((r,i)=>{const b=document.createElement('button');b.type='button';b.textContent=(i+1)+' '+(r.name||'保护区')+' ×';b.title='移除此保护区';b.onclick=()=>{view.masks.splice(i,1);sync()};list.append(b)});
  render()
 }
 function render(){
  if(!src||!view)return;
  const W=canvas.width,H=canvas.height;
  ctx.drawImage(src,0,0,W,H);
  if($('aiSource26').checked&&!prelabelled)markImage26(canvas,'AI 生成 · 场地底图','top-left');
  const px=Math.max(1,W/(board.clientWidth||780));ctx.lineWidth=px*2;
  const box=(q,color,title,anchors)=>{
   const [x,y,r,b]=[q[0]*W,q[1]*H,q[2]*W,q[3]*H];
   ctx.fillStyle=color+'22';ctx.fillRect(x,y,r-x,b-y);
   ctx.strokeStyle=color;ctx.strokeRect(x,y,r-x,b-y);
   ctx.font='600 '+Math.round(px*12)+'px sans-serif';
   const width=ctx.measureText(title).width+px*12,left=clamp(x,0,W-width),top=clamp(y-23*px,0,H-21*px);
   ctx.fillStyle=color;ctx.fillRect(left,top,width,21*px);ctx.fillStyle='white';ctx.fillText(title,left+6*px,top+15*px);
   if(anchors)for(const X of [x,r])for(const Y of [y,b]){ctx.fillStyle='white';ctx.beginPath();ctx.arc(X,Y,5.5*px,0,2*Math.PI);ctx.fill();ctx.stroke()}
  };
  box(view.wall,'#3a44d4','远墙',mode==='wall');
  view.masks.forEach((r,i)=>box([r.x,r.y,r.x+r.w,r.y+r.h],'#b34e12','保护 '+(i+1)));
  if(draft)box(draft,mode==='wall'?'#3a44d4':'#b34e12','拖动中')
 }
 $('aiSource26').addEventListener('change',render);
 function choose(m){
  mode=m;drag=draft=null;
  $('wallMode').setAttribute('aria-pressed',String(m==='wall'));$('maskMode').setAttribute('aria-pressed',String(m==='mask'));
  $('boardTip').textContent=m==='wall'?'蓝框贴合远墙四边。拖动四角校正，或在照片上重新拉框。下方也能输入精确边界。':'拖框标记门、窗或立柱。橙框内保留原图，点下方名称可移除该框。';
  render()
 }
 $('wallMode').onclick=()=>choose('wall');$('maskMode').onclick=()=>choose('mask');
 $('wallReset').onclick=()=>{view=original();adjusted=false;$('confirmVenue').checked=false;choose('wall');sync()};
 function point(e){let r=canvas.getBoundingClientRect();return [clamp((e.clientX-r.left)/r.width),clamp((e.clientY-r.top)/r.height)]}
 canvas.onpointerdown=e=>{
  if(!view||!e.isPrimary)return;canvas.setPointerCapture(e.pointerId);
  const [x,y]=point(e),[l,t,r,b]=view.wall;
  drag=[x,y];
  if(mode==='wall'){
   const dist=(a,b)=>Math.hypot((x-a)*canvas.clientWidth,(y-b)*canvas.clientHeight);
   for(const X of [l,r])for(const Y of [t,b])if(dist(X,Y)<22)drag=[X===l?r:l,Y===t?b:t]
  }
 };
 canvas.onpointermove=e=>{if(!drag||!e.isPrimary)return;let [x,y]=point(e);draft=[Math.min(x,drag[0]),Math.min(y,drag[1]),Math.max(x,drag[0]),Math.max(y,drag[1])];render()};
 canvas.onpointerup=e=>{
  if(!drag||!e.isPrimary)return;
  canvas.onpointermove(e);const [x,y,r,b]=draft,w=r-x,h=b-y;
  if(mode==='wall'&&w>=.08&&h>=.07&&b<.995){view.wall=draft.slice();adjusted=true}
  else if(mode==='mask'&&w>.008&&h>.008&&view.masks.length<12)view.masks.push({x,y,w,h,name:'手动保护'});
  else $('boardTip').textContent=mode==='wall'?'框选区域太小或没有保留地面，请重画。':'最多 12 个保护框，请拖出有宽度及高度的矩形。';
  drag=draft=null;sync()
 };
 canvas.onpointercancel=()=>{drag=draft=null;render()};
 if(window.ResizeObserver)new ResizeObserver(()=>{if(within())render()}).observe(board);
 for(let i=0;i<4;i++)$('bound'+i).oninput=e=>{if(!view)return;view.wall[i]=e.target.valueAsNumber/100;adjusted=true;if(view.wall.every(Number.isFinite))render()};
 $('photoEye').oninput=e=>{if(view)view.eye=e.target.valueAsNumber};
 function show(){
  panel.hidden=false;panel.dataset.status=scan.status;
  const bad=scan.status==='reject',review=scan.status==='review';
  $('assessTitle').textContent=bad?'照片未通过场地核验':review?'请人工核对场地':'核对远墙与保护区';
  $('analysisText').textContent=scan.reason||'请核实照片及远墙范围。';
  $('proof26').textContent=(fromCloud?'AI 复核 · ':'本机分析 · ')+(scan.features||[]).join('　·　');
  $('planControls').hidden=bad;$('placePhoto').hidden=bad;
  $('confirmFrame').hidden=!review;$('confirmVenue').checked=false;
  $('current26').replaceChildren();
  if(data){const im=document.createElement('img');im.src=data;im.alt='本次上传';$('current26').append(im,document.createTextNode(bad?'未通过，不会出图':review?'需校正并确认':'已定位，请核对后生成'))}
  info(bad?'请上传真实室内场地照片，勿用海报或平面图。':'请填写场地实测尺寸，照片不会自动测距。',bad);
  if(!bad){canvas.width=src.width;canvas.height=src.height;choose('wall');sync()}
  buttons();
 }
 function cancel(){seq++;if(active)active.abort();if(remote.open)remote.close();data='';view=src=scan=drag=draft=sourceFile=null;adjusted=fromCloud=false;previous=null;panel.hidden=true;input.value='';canvas.width=canvas.height=1;waiting=Promise.resolve();info('')}
 function inspect(file,preset){
  const id=++seq;onChange(true);
  const mark=$('aiSource26');
  prelabelled=!!preset?.view?.prelabelled;
  mark.checked=!!preset?.view?.aiSource;mark.disabled=prelabelled;drag=draft=null;panel.hidden=false;panel.dataset.status='review';$('analysisText').textContent='正在读取照片、分析空间边界…';$('assessTitle').textContent='核验场地照片';
  $('planControls').hidden=$('placePhoto').hidden=true;$('visionButton').hidden=true;info('正在分析…');
  scan=view=src=null;data='';fromCloud=adjusted=false;previous=null;
  waiting=(async()=>{
   try{
    let c;
    if(typeof file==='string'){const im=await safeImage(file);c=document.createElement('canvas');c.width=im.width;c.height=im.height;c.getContext('2d',{willReadFrequently:true}).drawImage(im,0,0)}
    else{
     const known=await knownScene26(file);
     if(id!==seq)return;
     if(known)prelabelled=mark.checked=mark.disabled=true;
     c=await imageFrom(file,1800);
     if(id!==seq)return;
    }
    if(id!==seq)return;
    // Keep a reference to the local original. Only this reduced, metadata-free
    // preview may be included in the proposal or shared with the AI endpoint.
    sourceFile=typeof file==='string'?preset?.original||null:file;
    src=c;data=c.toDataURL('image/jpeg',.94);
    if(data.length>4100000)data=c.toDataURL('image/jpeg',.8);
    scan=scanPhoto(c);view=original();
    if(preset&&scan.status!=='reject'&&pose26(preset)){data=preset.photo;view=structuredClone(preset.view);adjusted=!!preset.view.confirmed}
   }catch(err){if(id!==seq)return;scan={status:'reject',reason:'无法读取场地照片，请使用 24 MB 内完整的 JPG、PNG 或 WebP 文件。'};view=null}
   if(id!==seq)return;
   show();panel.scrollIntoView({block:'start'})
  })();
  return waiting
 }
 input.onchange=()=>{const f=input.files[0];if(f){input.value='';inspect(f)}};
 zone.onclick=$('replacePhoto').onclick=()=>input.click();
 zone.ondragover=e=>{e.preventDefault();zone.classList.add('over')};
 zone.ondragleave=()=>zone.classList.remove('over');
 zone.ondrop=e=>{e.preventDefault();zone.classList.remove('over');if(e.dataTransfer.files[0])inspect(e.dataTransfer.files[0])};
 $('cancelPhoto').onclick=()=>{cancel();abandon()};
 $('placePhoto').onclick=()=>apply();
 function selected(){
  if(!within())return null;
  if(!data||!view||!scan||scan.status==='reject')throw Error('当前照片未通过核验。请换一张场地照片，或明确选择「仅用尺寸规划」。');
  if(!pose26({view}))throw Error('请检查远墙范围，底部需留出地面。拍摄高度为 0.5–4 米。');
  if(scan.status==='review'&&(!adjusted||!$('confirmVenue').checked))throw Error('识别依据不足，请校正远墙并勾选人工确认。');
  return {photo:data,original:sourceFile,view:{...structuredClone(view),aiSource:prelabelled||$('aiSource26').checked,prelabelled,confirmed:true,method:fromCloud?'vision':adjusted?'manual':'local'}}
 }
 async function create(s,g){
  const raw=s.original?URL.createObjectURL(s.original):null;
  const c=document.createElement('canvas');
  try{
   const im=await safeImage(raw||s.photo),textures=await textures26();
   const w=im.naturalWidth,h=im.naturalHeight;
   const ratio=Math.min(4096/Math.max(w,h),Math.sqrt(12000000/(w*h)));
   c.width=Math.max(1,Math.round(w*ratio));c.height=Math.max(1,Math.round(h*ratio));
   s.view={...s.view,aspect:w/h,sourceW:w,sourceH:h};
   paintVenue26(c,im,s,g,{...s.view,textures});
   s.shot=jpeg300_26(c.toDataURL('image/jpeg',.95));s.edited=false;s.labelVersion=1;
   if(!s.shot||s.shot.length<2000)throw Error('照片渲染失败，请更换图片。')
  }finally{
   c.width=c.height=1;if(raw)URL.revokeObjectURL(raw)
  }
 }
 async function guide(s){
  const im=await safeImage(s.shot);
  if(im.width*im.height<=12000000&&s.shot.length<4100000)return s.shot;
  const k=Math.min(1,2048/Math.max(im.width,im.height)),c=document.createElement('canvas');
  c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);
  const ctx=c.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(im,0,0,c.width,c.height);
  const uri=c.toDataURL('image/jpeg',.86);c.width=c.height=1;return uri
 }
 function explainCloud(){
  return '照片精修需要配置视觉识别与图片编辑服务。请按根目录 README.md 配置已授权的图像服务。未配置时可在本机合成和下载效果图。'
 }
 function remoteDialog(title,message,image,yes,fn,instructions=''){
  const el=(tag,t)=>{let a=document.createElement(tag);a.textContent=t;return a};
  const img=new Image();img.src=image;img.alt='待核对的照片';
  remote.replaceChildren(el('h2',title),el('p',message),img);
  if(instructions)remote.append(el('pre',instructions));
  const bar=el('div',''),back=el('button','关闭'),ok=el('button',yes),status=el('p','');
  bar.className='buttons';ok.className='primary';back.onclick=()=>remote.close();bar.append(back);
  if(fn)bar.append(ok);remote.append(status,bar);
  if(!remote.open)remote.showModal();
  remote.onclose=()=>{if(active)active.abort();active=null;remote.replaceChildren()};
  ok.onclick=async()=>{
   ok.disabled=true;status.textContent='处理中，关闭可取消等待…';
   const req=new AbortController();active=req;
   try{await fn(req.signal)}catch(e){if(!req.signal.aborted)status.textContent=(e.message||'请求失败')+'，未替换本机方案。'}finally{if(active===req)active=null;ok.disabled=false}
  }
 }
 async function api(payload,signal){
  if(await window.cfDB?.checkExternal?.()===false)throw Error('项目限制外发，已暂停 AI 处理。');
  const timer=AbortSignal.timeout(170000);
  const res=await fetch('/saig',{method:'POST',headers:{'Content-Type':'application/json','X-SAIG':'local'},body:JSON.stringify({id:26,...payload}),signal:AbortSignal.any([signal,timer])});
  const r=await res.json();if(!res.ok)throw Error(r.error||'服务未就绪');if(signal.aborted)throw Error('已取消');return r
 }
 $('visionButton').onclick=()=>{
  const token=seq;
  remoteDialog('AI 复核场地','将把这张照片发送至 '+options.visionHost+'。仅使用获授权的非敏感图片。不会另发报价或平面图。请先处理照片中的人脸等个人信息。',data,'确认并发送照片',async signal=>{
   const r=await api({kind:'vision',photo:data,text:'核对活动场地'},signal);if(token!==seq)return;
   fromCloud=true;scan={status:!r.venue?'reject':r.wall?'pass':'review',reason:r.summary,features:r.features,wall:r.wall,obstacles:r.obstacles};
   view=original();adjusted=false;show();remote.close()
  })
 };
 function refine(s,accept){
  if(!options.edit)return remoteDialog('如何开启 AI 精修',explainCloud(),attached26(s).after,'',null);
  const g=generate(s),text=['活动 '+s.title,'需求 '+s.brief,'净宽、深、高 '+[s.w,s.h,s.z].join(' × ')+' m；'+s.n+' 人；配色 '+themes[g.style][3],'坐标以场地后方左角为原点，向右、向镜头为正，单位为米。仅布置以下物料，精细呈现现场透视、接触阴影、真实窗光与材质。',
    ...g.items.map(it=>it.name+' '+it.material+' 左上角 '+it.x+','+it.y+' 宽深高 '+[it.w,it.d,it.h].join(' × ')),
    seatInstruction26(g.seats),
    '场地图像保护区域（左、上、宽、高，相对照片比例）'+JSON.stringify(s.view.masks.map(m=>[m.x,m.y,m.w,m.h].map(t=>+t.toFixed(3))))].join('\n');
  remoteDialog('按原图精修效果','原照将先发至 '+options.visionHost+' 复核，确认是场地后再将原照、下方设计说明'+(options.guide?'和本地合成图':'')+'发至 '+options.editHost+'。不发送单价、报价和底图。请确认场地方授权，并检查模型费用。',attached26(s).photo,'确认发送并精修',async signal=>{
   const verdict=await api({kind:'vision',photo:s.photo,text:'核对活动场地'},signal);
   if(!verdict.venue)throw Error('AI 未确认场地，已取消精修');
   const layout=options.guide?await guide(s):null;
   const r=await api({kind:'edit',photo:s.photo,text,...(layout?{guide:layout}:{})},signal);
   if(!/^data:image\/(jpeg|png|webp);base64,/.test(r.pic))throw Error('返回的图片格式有误');
   if(r.pic===s.photo||r.pic===s.shot||r.pic===layout)throw Error('服务返回了未编辑的原图或合成图，请核对模型能力');
   const im=await safeImage(r.pic);if(im.width<500||im.height<280||im.width*im.height>36000000)throw Error('生成图尺寸不适用');
   if(Math.abs((im.width/im.height)/(s.view.aspect||1)-1)>.26)throw Error('生成图画幅变化过大，建议调整图像服务的输出比例');
   const c=document.createElement('canvas'),k=Math.min(1,6000/Math.max(im.width,im.height),Math.sqrt(16000000/(im.width*im.height)));c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);
   c.getContext('2d').drawImage(im,0,0,c.width,c.height);
   markImage26(c,'AI 生成 · 布置效果示意');
   const result=jpeg300_26(c.toDataURL('image/jpeg',.94));if(signal.aborted)return;
   remoteDialog('复核 AI 效果示意','请对照原照和点位图，核对座椅、建筑、门窗和品牌字样。采用后才会进入提案，不改变物料和价格。',result,'采用这张图',()=>{accept(result);remote.close()});
   const orig=document.createElement('button');orig.textContent='对比原图';orig.onclick=()=>{const img=remote.querySelector('img');if(orig.textContent==='对比原图'){img.src=attached26(s).photo;orig.textContent='返回效果图'}else{img.src=result;orig.textContent='对比原图'}};remote.querySelector('.buttons').prepend(orig)
  },text)
 }
 return {cancel,inspect,selected,ready:()=>waiting,within,create,refine,info,preview:(img)=>remoteDialog('布置效果示意','可下载效果图或导出完整提案。',img,'下载 JPG',()=>saveFile('布置效果示意.jpg',Uint8Array.from(atob(img.split(',')[1]),c=>c.charCodeAt(0)),'image/jpeg'))}
}
