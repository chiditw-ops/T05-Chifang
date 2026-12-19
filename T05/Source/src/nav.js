(()=>{
const n=Number(document.body.dataset.job),by=id=>document.getElementById(id),suite=(()=>{try{return window.parent!==window&&parent.cfSuite===true}catch{return false}})();
const names=['活动布置提案','物料清单与报价','施工进度与现场验收','印刷文件制作'];
const short=['提案','报价','验收','印刷'];
const tips=[
['选择「上传场地照片」，使用能看到远墙和地面的横向照片。没有合适照片时，可选择仅用尺寸规划。','录入场地实测尺寸，蓝框对准远墙，橙框保护门窗和立柱。若出现待确认提示，重画蓝框并核实边界。','选择按人数排座、指定席数或仅站席。调节排距、椅间净距和过道宽度后重新排座，核实出入口和禁布区。','生成方案后，对照原图、点位图与物料报价。报价交接单含单价和税率，施工交接单仅附点位名称和示意图。'],
['在点位与价格底表填入约定规格、件数和单价，也可导入 UTF-8 编码的 CSV。','导入待核报价明细，或根据底表新建报价。请核对两张表所用的点位和物料名称。','打开待复核清单，逐项核实差异。回到金额汇总，检查税率、税额和人民币大写。','复核通过后导出 CSV，或打印存成 PDF。报价保留在本机，请及时导出备份。'],
['在项目与点位中录入清单，或导入施工交接单，核实各点位的参考图。多人协作请在可信的内部网络运行 Source 目录下的 PHONE.cmd。','选择现场打卡照片，尽可能与参考图保持相同角度。使用异常筛选检查错点、重复照片与缺项。','使用 AI 核对清单之前，请确认项目有外部处理授权。需要人工复核时，填写依据与复核人再签认。','进度表不附照片，仍含人员、时间与备注，仅供内部使用。更换项目会清除旧图，请先另存所需资料。'],
['导入 UTF-8 编码的尺寸表，宽高填写裁切后的成品尺寸，出血按单边计算。','按订单编号命名设计稿，批量选择 JPG、PNG 或 WebP 文件。确认每项物料的材质和有效分辨率。','对比原稿和印刷版，检查裁切位置、出血、编号和裁切标记。有效分辨率低于 300 ppi 时，请换用高清稿。','检查通过后按编号批量下载 PDF。请与印厂核对纸张、色彩和文件标准，刷新前请保存需要的文件。']
];
const el=(tag,value,id)=>{const a=document.createElement(tag);a.textContent=value;if(id)a.id=id;return a};
const button=(s,id,fn)=>{const a=el('button',s,id);a.onclick=fn;return a};
const bar=el('div','','cfbar'),line=el('div','');line.className='wrap';bar.append(line);document.body.prepend(bar);
document.querySelector('.job').dataset.n=n;document.querySelector('.job').textContent=names[n-26];
line.append(button('尺方','mark',()=>suite?parent.jump(0):window.scrollTo(0,0)));
const nav=el('nav','');if(suite){line.append(nav);names.forEach((name,i)=>{const b=button(short[i],null,()=>parent.jump(i+26));b.title=name;if(i===n-26)b.className='on';nav.append(b)})}
const find=el('input','','find');find.placeholder='搜索本页　↵';find.type='search';find.setAttribute('aria-label','搜索本页');line.append(find);
let last='',pos=-1;
find.onkeydown=e=>{if(e.key!=='Enter'||!find.value.trim())return;const q=find.value.trim().toLowerCase();const matches=[...document.querySelectorAll('main h1,main h2,main summary,main h3,main label,main tr,main button,main .record,main .item')].filter(a=>a.getClientRects().length&&(a.innerText+' '+[...a.querySelectorAll('input')].map(i=>i.value).join(' ')).toLowerCase().includes(q));if(!matches.length)return alert('本页没有可见的匹配项，请换个词。');pos=q===last?(pos+1)%matches.length:0;last=q;const a=matches[pos];a.scrollIntoView({block:'center'});a.animate([{outline:'3px solid #7a4aed'},{outline:'3px solid transparent'}],{duration:1800})};
const dialog=el('dialog','','guidebox');document.body.append(dialog);
function guide(){
 dialog.replaceChildren(el('small','操作指南'),el('h2',names[n-26]));let list=el('ol','');tips[n-26].forEach(t=>list.append(el('li',t)));dialog.append(list,button('开始操作','',()=>dialog.close()));dialog.showModal()
}
line.append(button('操作指南','hint',guide));
const actions=document.querySelector('header .buttons:last-child');
function scope(x){
 const projectId=window.cfDB?.project;
 if(x.projectId&&x.projectId!==projectId)throw Error('交接单属于其他项目，请切换到对应项目。');
 if(x.sourceRev&&!/^[A-Za-z0-9_-]{1,80}$/.test(x.sourceRev))throw Error('提案版本无效。');
 return {...x,projectId}
}
async function saved(x){
 await cfDB.pending;
 if(cfDB.message)throw Error(cfDB.message);
 if(!await cfDB.checkSource(x.sourceRev))throw Error('提案版本已变更或项目已锁定。请刷新工作台后重新交接。');
 return x
}
function validateSite(x){
 if(x?.format!=='CF-SITE-1'||typeof x.title!=='string'||!x.title.trim()||x.title.length>34||/[\r\n\x00]/.test(x.title)||!Array.isArray(x.points)||!x.points.length||x.points.length>10)throw Error('施工交接单无效。');
 const seen=new Set();
 const points=x.points.map(r=>{
  if(!r||typeof r.name!=='string'||!r.name.trim()||r.name.length>40||/[\r\n\x00]/.test(r.name)||seen.has(r.name.trim())||typeof r.ref!=='string'||r.ref.length>250000||!/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(r.ref))throw Error('缺少有效点位示意图，或点位名称重复。');
  const name=r.name.trim();seen.add(name);return {name,ref:r.ref}
 });
 return scope({format:'CF-SITE-1',title:x.title.trim(),points,projectId:x.projectId,sourceRev:x.sourceRev||''})
}
function check(x){
 if(!x||x.format!=='CF-1'||typeof x.title!=='string'||!x.title.trim()||x.title.length>34||!Array.isArray(x.lines)||x.lines.length<1||x.lines.length>10||x.lines.some((r,i)=>!Array.isArray(r)||r.length!==6||r.some(v=>typeof v!=='string'||v.length>40)||!r[0].startsWith(String(i+1).padStart(2,'0')+' '))||typeof x.tax!=='string'||typeof x.cents!=='string')throw Error('请选择从尺方提案导出的交接单。');return scope(x)
}
window.acceptCF=async x=>{
 try{await window.ready27;await window.ready28;await cfDB.ready;
 if(n===29)return await window.loadPrintBrief(await saved(scope(x)));
 const site=x?.format==='CF-SITE-1';
 if(n===27&&site)throw Error('施工交接单不含价格，请导入报价交接单。');
 x=await saved(site?validateSite(x):check(x));
 const quantity=site?x.points.length:x.lines.length;
 const msg=site?' 个点位和参考示意图':n===28?' 个点位（不带图，建议改用施工交接单）':' 个报价点位';
 if(!confirm('将「'+x.title+'」的 '+quantity+msg+'导入此页？将替换当前'+(n===27?'底表和报价。':'清单。同名同图点位保留，变更或移除点位的原验收失效。更换项目会清空旧记录。')))return false;
 if(await window.loadBrief(x)===false)return false;await cfDB.pending;if(cfDB.message)throw Error(cfDB.message);scrollTo(0,0);return true}catch(e){alert(e.message);return false}
};
if(n===26){
 function siteButton(title,id,go){
  const b=button(title,id,async()=>{
   b.disabled=true;b.textContent='制作点位图…';
   try{
    const x=await saved(validateSite(await window.siteData()));
    if(go){if(!window.frameElement?.hidden)parent.jump(28,x)}
    else saveFile('尺方-施工交接单.json',JSON.stringify(x),'application/json')
   }catch(e){alert(e.message)}finally{b.textContent=title;b.disabled=false}
  });
  b.title='包含各点位的独立设计示意，不含场地原图和报价';return b
 }
 if(suite)actions.append(button('转到报价 →','send27',async()=>{try{parent.jump(27,await saved(check(window.briefData())))}catch(e){alert(e.message)}}),siteButton('转到验收 →','send28',true));
 actions.append(button('导出报价交接单','pass',async()=>{try{const x=await saved(check(window.briefData()));saveFile('尺方-报价交接单.json',JSON.stringify(x,null,2),'application/json')}catch(e){alert(e.message)}}),siteButton('导出施工交接单','sitePass',false));
 const shortcut=el('div','','direct');shortcut.className='buttons';for(let [id,name] of [['out','看效果 ↓'],['map26','点位图 ↓'],['bill26','物料报价 ↓']])shortcut.append(button(name,'',()=>by(id).scrollIntoView()));document.querySelector('.title .buttons').append(shortcut)
}
if(suite&&(n===26||n===27))actions.append(button('转到印刷 →','send29',async()=>{
 try{
  await cfDB.pending;
  const x=await saved(scope(n===26?window.printData26():window.printData27()));
  parent.jump(29,{...x,from:n})
 }catch(e){alert(e.message)}
}));
if(n===27||n===28){
 const input=el('input','','importCF');input.type='file';input.accept='.json';input.hidden=true;actions.append(button('导入交接单','receive',()=>input.click()),input);
 input.onchange=async()=>{let f=input.files[0];if(!f)return;try{if(f.size>(n===28?2600000:20000))throw Error();await window.acceptCF(JSON.parse(await f.text()))}catch{alert('交接单损坏或格式不正确。')}input.value=''}
}
if([26,28].includes(n)&&/^http:\/\/127\.0\.0\.1:\d+$/.test((suite?parent:window).location.origin)){
 actions.append(button(n===26?'✧ AI 提案':'✧ AI 简报','askAI',()=>{
 if(n===28&&!by('tabs').children.length)return alert('请等点位加载完成。');const ctx=el('textarea','');ctx.rows=5;ctx.style.width='100%';ctx.value=n===26?['场地宽、深、高（米） '+['w','h','z'].map(k=>by(k).value).join(' × '),by('n').value+' 人',by('brief').value,window.seatBrief26?.()||'',by('theme').selectedOptions[0].text].join('\n'):[...by('tabs').children].map(b=>b.textContent).join('，');
 if(n===28)ctx.readOnly=true;
 const info=el('p','点击生成会把上框文字发送给外部模型。请先移除报价、个人信息及未经授权的内容。系统不会随文字附加现场照片。'),out=el('div','','assistOut');
 const run=async kind=>{if(!ctx.value.trim()||!await cfDB.checkExternal())return;out.textContent='生成中，请稍候…';for(let a of dialog.querySelectorAll('button'))a.disabled=true;
 try{const res=await fetch('/saig',{method:'POST',headers:{'Content-Type':'application/json','X-SAIG':'local'},body:JSON.stringify({id:n,kind,text:ctx.value}),signal:AbortSignal.timeout(195000)});const data=await res.json();if(!res.ok)throw Error(data.error||'请求失败');
 if(data.pic){
 if(n!==26)throw Error('此功能不接收图片');
 const img=new Image();img.src=data.pic;await img.decode();
 const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;
 c.getContext('2d').drawImage(img,0,0);
 markImage26(c,'AI 生成 · 舞台示意图');
 img.alt='AI 生成 · 舞台示意图';img.src=png300_26(c.toDataURL('image/png'));await img.decode();
 out.replaceChildren(img,button('下载示意图','',()=>saveFile('舞台示意.png',Uint8Array.from(atob(img.src.split(',')[1]),v=>v.charCodeAt(0)),'image/png')))
 }else{out.textContent=data.text;if(n===26)out.append(button('编辑后带入设计师说明','',()=>{const note=by('comment');if(!note)return;const msg=el('p','请复核下方建议并精简至 300 字，再带入方案。此操作将替换未提交的设计师说明。');const edit=el('textarea','');edit.value=data.text;edit.rows=7;edit.style.width='100%';const use=button('带入并返回编辑','',()=>{if(!edit.value.trim()||edit.value.length>300)return alert('请保留 1 至 300 个字符。');note.value=edit.value.trim();note.dispatchEvent(new Event('input',{bubbles:true}));by('layout').open=true;dialog.close();note.focus()});out.replaceChildren(msg,edit,use)}));out.append(button('保存草稿','',()=>saveFile('AI草稿.txt',data.text,'text/plain')))}
 }catch(e){out.textContent=e.message+'　可继续用本机功能。'}finally{for(let a of dialog.querySelectorAll('button'))a.disabled=false}
 };
 dialog.replaceChildren(el('h2','AI 辅助 · 人工复核后采用'),ctx,info,button('生成建议','',()=>run('text')));if(n===26)dialog.append(button('可选文生图 · 使用模型额度','',()=>run('image')));dialog.append(out,button('关闭','',()=>dialog.close()));dialog.showModal()
 }))
}
})();
