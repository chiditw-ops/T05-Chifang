// Full-size files live in their own IndexedDB store. No file/EXIF goes to AI.
const originals28=new Map();
function shotKey28(){return Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16)).join('-')}
function references28(p){return (p?.rows||[]).flatMap(r=>[r?.liveFile,r?.refFile].filter(Boolean)).concat((p?.rectLog||[]).map(event=>event.liveFile).filter(Boolean))}
async function large28(r,field,label){
 const key=r[field+'File'];let raw;
 try{
  raw=originals28.get(key);
  if(key&&db&&!raw)raw=await new Promise((resolve,reject)=>{
   const req=db.transaction('originals').objectStore('originals').get(key);
   req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)
  })
 }catch{}
 if(!raw&&!r[field]){alert('此浏览器未保留该次原件，请核查打卡设备的本机存档。');return}
 const url=raw?URL.createObjectURL(raw):r[field];
 const ext=raw?({'image/png':'png','image/webp':'webp'}[raw.type]||'jpg'):'jpg';
 const name=r.name+' · '+label;
 window.openHD({src:url,revoke:!!raw,title:name,private:true,illustration:!!r.diagram&&field==='ref',
  fileName:name+'.'+ext,caption:key&&!raw?'本机未保留原件，当前为比对副本。':raw?'原始文件，仅限项目内部。':'项目点位资料，仅限项目内部。'})
}
function result28(r){
 if(r.manual)return '人工复核';
 if(r.fieldSubmission&&!r.ai&&r.reason==='手机现场照已收到，待 AI 核对')return '待 AI 核对';
 if(!r.live)return '未打卡';
 if(r.ai)return r.ai.mode==='vision'?'AI 视觉与本机核对':'AI 文字与本机初筛';
 return r.aiError?'本机初筛 · AI 未完成':'本机初筛'
}
function summary28(){
 if(!proj?.rows?.length)return;
 const n=counts(proj.rows),done=proj.rows.filter(r=>r.ai).length;
 $('checkSummary').textContent=proj.rows.length+' 个点位 · 已交照片 '+proj.rows.filter(r=>r.live).length+' 处'+(done?' · AI 已核 '+done+' 处':'');
 const list=$('taskList28');list.replaceChildren();
 for(const [v,label] of [[2,'缺项'],[3,'不符'],[4,'待复核']]){
  const subset=proj.rows.filter(r=>status(r)===v);
  if(!subset.length)continue;
  const b=document.createElement('button');b.className='list28 s'+v;
  const a=document.createElement('b');a.textContent=label+' '+n[v];
  const s=document.createElement('span');s.textContent=subset.map(r=>r.name).join('、');b.title=s.textContent;
  b.append(a,s);b.onclick=()=>{filter=v;draw28();$('tabs').scrollIntoView({block:'start'})};list.append(b)
 }
 if(!list.children.length)list.textContent='清单内全部点位已完成。';
 $('ai28State').textContent=provider28?.private?'此项目禁止外发 · 仅本机核对':armed28?'正在核对本次授权照片':provider28?.configured?'已配置 '+provider28.model+' · '+(provider28.mode==='vision'?'可比对双图':'仅核对文字'):provider28?'未配置模型凭据 · 仅本机核对':'本机核对 · 未发送照片';
 $('ai28Run').textContent=armed28?'再次核对清单':'AI 核对清单';
 $('ai28Off').hidden=!armed28;$('ai28Run').disabled=busy||active28;
}
let provider28=null,armed28=false,active28=false,abort28=null,epoch28=0;
const localServer28=(()=>{try{return /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(document.location.origin==='null'?parent.location.origin:location.origin)}catch{return false}})();
async function checkProvider28(){
 if(!localServer28)return;
 try{const res=await fetch('/api/status28',{cache:'no-store',signal:AbortSignal.timeout(4500)});const p=await res.json();if(res.ok&&p.ok)provider28=p;else provider28=null}catch{provider28=null}
 if(provider28?.private&&armed28)disarm28();
 if(proj)summary28()
}
function disarm28(){
 armed28=false;epoch28++;abort28?.abort();$('ai28Progress').textContent='';if(proj)summary28()
}
function changed28(a,b){
 return !a||a.name!==b.name||a.rows.length!==b.rows.length||a.rows.some((r,i)=>r.name!==b.rows[i].name)
}
async function prepareAI28(r,run){

 const local={status:({1:'match',2:'missing',3:'mismatch',4:'review'})[r.auto]||'review',reason:r.reason||'',diff:r.diff??null};
 const body={point:r.name,points:proj.rows.map(q=>q.name),reference:r.ref||'',live:r.live,consent:true,local};
 const controller=abort28=new AbortController(),timer=setTimeout(()=>controller.abort(),90000);
 try{
  const res=await fetch('/api/inspect28',{method:'POST',headers:{'Content-Type':'application/json','X-SAIG':'local'},body:JSON.stringify(body),signal:controller.signal});
  const out=await res.json();
  if(run!==epoch28)return;
  if(!res.ok||!out.ok||!['match','mismatch','review','missing'].includes(out.status)||!out.reason||!['vision','text'].includes(out.mode))throw Error(out.error||'模型结果不完整，须复核');
  const ai={status:out.status,mode:out.mode,reason:String(out.reason).slice(0,400),matchedPoint:proj.rows.some(v=>v.name===out.matchedPoint)?out.matchedPoint:'',model:String(out.model||provider28.model).slice(0,90),usage:Number(out.usage)||0,at:time28()};
  // Keep local evidence, AI output and the final state separate.
  let decision=r.auto;
  if(ai.mode==='vision'){
   if(ai.status==='missing')decision=2;
   else if(ai.status==='mismatch'||(ai.matchedPoint&&ai.matchedPoint!==r.name))decision=3;
   else if(ai.status==='match'&&r.ref)decision=r.auto===3||r.duplicate||r.diff==null||r.diff>34?4:1;
   else decision=4
  }else if(ai.status!=='match'&&r.auto===1)decision=4;
  if(r.wrongPoint&&r.ref)decision=3;
  if(!r.ref)decision=4;
  return {ai,decision,aiError:''}
 }finally{clearTimeout(timer);if(abort28===controller)abort28=null}
}
async function inspectBatch28(indices){
 if(!armed28||busy||active28||!proj)return;
 const selected=indices.filter(i=>proj.rows[i]?.live);
 if(!selected.length){$('ai28Progress').textContent='当前没有现场照，请先拍照打卡。';return}
 const run=epoch28;let successes=0,errors=0;active28=true;lock(true);summary28();
 const log=$('ai28Progress');
 try{
  await pendingNotes;if(noteError)throw Error('备注待保存，暂缓核对。');
  if(await window.cfDB?.checkExternal?.()===false){disarm28();log.textContent='已停止外部核对，继续使用本机初筛。';return}
  for(const i of selected){
   if(run!==epoch28)break;
   const row=proj.rows[i],r={...row,ai:null,decision:null,aiError:''};
   log.textContent='正在核对 '+(successes+errors+1)+' / '+selected.length+'　'+r.name;
   let result;
   try{result=await prepareAI28(r,run)}catch(e){
    if(run!==epoch28)break;
    result={aiError:e.name==='AbortError'?'请求超时':e.message||'服务不可用',decision:r.auto===1?4:r.auto}
   }
   if(run!==epoch28||!result)break;
   Object.assign(r,result);await writeProject(replaceRow(i,r));
   if(r.ai)successes++;else errors++;
   draw28();
   if(errors>=2)break
  }
  log.textContent=run!==epoch28?'已停止后续核对。已发送的请求无法撤回。':'本次 AI 已核 '+successes+' 处'+(errors?'，'+errors+' 处失败，请检查提示后重试。':'。')+(selected.length-successes-errors>0?'其余点位未发送。':'')
 }catch(e){log.textContent='已暂停。'+e.message;if(e.message===conflict)syncPending=true}
 finally{active28=false;armed28=false;lock(false);summary28()}
}
$('ai28Off').onclick=disarm28;
$('ai28Run').onclick=async()=>{
 if(busy||!proj)return;
 const btn=$('ai28Run');btn.disabled=true;await checkProvider28();btn.disabled=false;
 if(busy)return;
 const go=!!provider28?.configured;
 if(go&&await window.cfDB?.checkExternal?.()===false){disarm28();return}
 if(busy)return;
 $('ai28Allow').hidden=!go;
 const picks=$('chooseAI28');picks.replaceChildren();
 const amount=proj.rows.filter(r=>r.live).length;
 if(go)proj.rows.forEach((r,i)=>{if(!r.live)return;const label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.value=i;input.checked=true;input.style.cssText='width:18px;height:18px;margin-right:8px';label.style.cssText='display:flex;align-items:center;padding:6px';label.append(input,r.name+(r.fieldSubmission?' · 员工扫码':'')+(r.manual?' · 已人工复核':''));picks.append(label);input.onchange=()=>{$('ai28Consent').checked=false;$('ai28Allow').disabled=true}});
 $('ai28Dialog').dataset.revision=String(rev);
 $('ai28Allow').hidden=!go||!amount;
 $('ai28Desc').textContent=go?
  '项目「'+proj.name+'」有 '+amount+' 处已打卡，可取消勾选不外发的照片。确认后，将点位名称清单、当前点位名称和'+(provider28.mode==='vision'?'现场图及参考图的比对副本':'文字结果')+'发送至 '+(provider28.host||'视觉模型')+'（'+provider28.model+'）。每次发送一处。未打卡点位直接列为缺项。原始文件、报价、人员和备注不发送。':
  provider28?.private?'该项目已设为仅本机处理或已归档。外部 AI 已停用，打卡仍可在本机自动比对。':
  localServer28?'视觉模型尚未就绪，请在启动窗口配置密钥，再重新打开。可继续本机核对。':'请解压完整交付包，双击「启动工作台.cmd」，在新打开的页面进入验收。直接打开 HTML 时只运行本机核对。两个入口的浏览器记录独立保存。';
 $('ai28Dialog').dataset.version=String(epoch28);
 $('ai28Consent').checked=false;$('ai28Allow').disabled=true;
 $('ai28Privacy').hidden=!go||!amount;if(go&&!amount)$('ai28Desc').textContent='还没有现场照，请先拍照打卡或从AI 审核记录同步照片。';$('ai28Dialog').showModal()
};
$('ai28Consent').onchange=()=>{$('ai28Allow').disabled=!$('ai28Consent').checked||!$('chooseAI28').querySelector('input:checked')};
$('ai28Dismiss').onclick=()=>$('ai28Dialog').close();
$('ai28Allow').onclick=()=>{
 if(!$('ai28Consent').checked)return;
 $('ai28Dialog').close();if(busy||!provider28?.configured||$('ai28Dialog').dataset.version!==String(epoch28))return;
 if(String(rev)!==$('ai28Dialog').dataset.revision)return say('点位已更新，请重新确认。',true);
 armed28=true;summary28();inspectBatch28([...$('chooseAI28').querySelectorAll('input:checked')].map(el=>Number(el.value)))
};
$('csv28').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 try{
  if(file.size>256*1024)throw Error('请使用 256 KB 以内的 CSV。');
  const lines=(await file.text()).replace(/^\uFEFF/,'').trim().split(/\r?\n/).filter(x=>x.trim());
  function parse(s){
   const cells=[];let c='',quoted=false;
   for(let j=0;j<s.length;j++){
    if(s[j]==='"'){if(quoted&&s[j+1]==='"'){c+='"';j++}else quoted=!quoted}
    else if(!quoted&&',，\t'.includes(s[j])){cells.push(c.trim());c=''}else c+=s[j]
   }
   if(quoted)throw Error('请检查 CSV 引号。');cells.push(c.trim());return cells
  }
  const header=parse(lines.shift()||''),column=header.findIndex(c=>['点位','点位名称','施工点位','名称'].includes(c));
  if(column===-1)throw Error('第一行请使用「点位」列名，另存为 UTF-8 CSV。');
  let names=lines.map(line=>parse(line)[column]);
  if(!names.length||names.some(n=>!n||n.length>40||n.includes('\uFFFD')))throw Error('点位为空、编码无效或超过 40 字。');
  const unique=[...new Set(names)];if(unique.length>80)throw Error('最多 80 个点位。');
  $('points').value=unique.join('\n');$('csv28Msg').textContent='预览 '+unique.length+' 处，合并 '+(names.length-unique.length)+' 个同名项。仅提取名称，核对后保存。'
 }catch(e){$('csv28Msg').textContent=e.message}
};
$('print28').onclick=async()=>{
 await pendingNotes;if(noteError||busy)return;await updateFromDisk();if(!proj?.rows.length)return;
 const n=counts(proj.rows);$('sheet28').innerHTML='<h1>'+esc(proj.name)+'</h1><p>施工验收进度　·　项目内部　·　'+esc(time28())+'</p><h2>完成 '+n[1]+' / '+n[0]+'　缺项 '+n[2]+'　不符 '+n[3]+'　待复核 '+n[4]+'</h2><table><thead><tr><th>点位</th><th>状态</th><th>核对依据</th><th>人员及时间</th></tr></thead><tbody>'+proj.rows.map((r,i)=>'<tr><td>'+(i+1)+'　'+esc(r.name)+'</td><td>'+labels28[status(r)]+'</td><td>'+esc([result28(r),r.ai?.reason,r.reason,r.aiError,r.note,rectInfo28(r.ticket),r.manual?r.reviewer+' · '+r.basis:''].filter(Boolean).join(' / '))+'</td><td>'+esc([r.by,r.time].filter(Boolean).join(' · '))+'</td></tr>').join('')+'</tbody></table>';
 document.body.classList.add('summaryPrint');window.print()
};
window.addEventListener('afterprint',()=>{document.body.classList.remove('summaryPrint');$('sheet28').replaceChildren()});
checkProvider28();

