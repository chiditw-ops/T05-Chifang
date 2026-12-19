(()=>{
 if(location.protocol!=='http:'||location.hostname!=='127.0.0.1')return;
 let code=new URLSearchParams(location.search).get('project');
 const valid=x=>/^CF-[0-9]{4,10}$/.test(x||'');
 if(code==null){
   try{code=localStorage.getItem('cfLastProject')}catch{}
   if(!valid(code))code='CF-0001';
   history.replaceState(null,'',location.pathname+'?project='+code+location.hash)
 }
 window.cfProject=code;
 const $=el, names={26:'提案',27:'报价',28:'验收',29:'印刷',field:'现场',inbox28:'照片审批'},cards=Array.from(document.querySelectorAll('.cards button'));
 const node=(tag,text,klass='')=>{const a=document.createElement(tag);a.textContent=text;a.className=klass;return a};
 const stamp=iso=>iso?new Date(iso).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}):'';
 const money=v=>v==null?'待核算':'¥'+(Number(v)/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
 const guard=e=>{if(e){$('syncError').hidden=false;$('syncError').textContent=e.message||String(e)}else $('syncError').hidden=true};
 const item=(dest,kind,label,time='',fn=null,urgent=false)=>{
   const a=node(fn?'button':'div','','itemline'+(urgent?' urgent':''));
   a.append(node('b',kind),node('span',label));if(time)a.append(node('small',time));if(fn)a.onclick=fn;
   $(dest).append(a)
 };
 let data,serial=0,timer,editing=false,output=[],actions=[];
 const current=()=>Object.values(cache).map(frame=>frame.contentWindow.cfDB).filter(Boolean);
 const settle=async()=>{const states=current();await Promise.all(states.map(db=>db.pending));if(states.some(db=>db.dirty))throw Error('有未保存的修改。请回到对应页面导出或重试，避免丢失。')};
 async function request(op,options={}){
   const body=new Blob([JSON.stringify({project:code,...options,op}),'\n'],{type:'application/octet-stream'});
   const r=await fetch('/api/work/projects',{method:'POST',headers:{'X-Chifang':'workspace'},body,signal:AbortSignal.timeout(15000)}).catch(()=>{throw Error('无法连接项目库，请重启工作台。')});
   const value=await r.json();if(!r.ok)throw Error(value.error||'操作未完成');return value
 }
 function render(d){
   data=d;
   const {project:p,jobs:j,events}=d,plan=j[26],price=j[27],site=j[28],press=j[29],field=j.field;
   try{localStorage.setItem('cfLastProject',p.code)}catch{}
   $('deskbar').hidden=$('hub').hidden=false;
   $('projectName').textContent=p.name;
   $('projectCode').textContent=p.code+'　/　'+(p.archived?'已归档':p.private?'仅本机处理':'可申请 AI 辅助');
   $('projectInfo').textContent=[p.client,p.due&&'交付日 '+p.due,plan?.name&&plan.name!==p.name?'活动 '+plan.name:''].filter(Boolean).join('　·　')||'从场地尺寸或照片开始，按同一版提案核对报价、施工和印刷。';
   $('mode').textContent=d.projects.filter(x=>!x.archived).length+' 个进行中　·　'+(events.length?'最近更新 '+stamp(events[0].stamp):'尚无工作记录');
   $('boardTitle').textContent='项目进度';
   $('editProject').disabled=$('readField').disabled=!!p.archived;
   const blocks=[];actions=[];
   const photo=d.photoInbox||{};
   if(photo.pending)blocks.push([28,photo.pending+' 张员工照片待 AI 核对','inbox28']);
   $('mobileSummary28').textContent=photo.total?'待 AI 核对 '+photo.pending+' 张　·　已通过 '+photo.approved+' 张　·　已退回 '+photo.rejected+' 张':'员工扫码上传，AI 自动对照效果图。';
   $('mobileReview28').disabled=!!p.archived;
   for(const id of [27,28,29,'field'])if(j[id]?.outdated)blocks.push([id,'提案已更新，请'+(id==='field'?'重新发布清单并导入新回执':'从最新方案重新交接'),26]);
   if(!plan)actions.push([26,'填写场地和人数，生成第一版提案']);
   else if(plan.shortage||plan.excess)blocks.unshift([26,[plan.shortage?'缺 '+plan.shortage+' 席':'',plan.excess?'单场超出规划容量 '+plan.excess+' 人':''].filter(Boolean).join('，')+'，请调整排布或场次。']);
   else if(plan.placed==null)actions.push([26,'旧方案需重新生成，核对席位与点位']);
   if(plan)for(const id of [27,28,29])if(!j[id])actions.push([id,'从提案转入'+names[id]+'，或进入工具单独处理',26]);
   if(price?.issues&&!price.outdated)blocks.push([27,price.issues+' 处待复核，当前含税差额 '+money(price.delta)]);
   if(site&&!site.outdated){
     for(const t of site.tickets||[])blocks.push([28,t.point+' · '+(t.owner||'待指派')+' · '+(t.state==='review'?'待复核':'待整改')+(t.due?' · '+(Date.parse(t.due)<Date.now()?'已逾期 ':'截止 ')+stamp(t.due):'')]);
     if(site.done<site.total)actions.push([28,'尚有 '+(site.total-site.done)+' 处未完成，含 '+site.missing+' 处未拍']);
   }
   if(press&&!press.outdated){
     if(press.pending)blocks.push([29,press.pending+' 条出片记录待确认收件']);
     if(press.stale)blocks.push([29,press.stale+' 份已出片物料有改动，核对新稿']);
     if(press.ready<press.total)actions.push([29,'核对剩余 '+(press.total-press.ready)+' 项稿件及分辨率']);
     else if(press.issued<press.total)actions.push([29,'核对待出片的 '+(press.total-press.issued)+' 项物料'])
   }
   if(field&&!field.outdated&&field.done<field.total)actions.push(['field','手机端还有 '+(field.total-field.done)+' 个点位未完成','field']);
   const info=[
    plan?.placed!=null?[plan.batches+' 场 · 每场 '+plan.placed+' 席',plan.shortage?'缺 '+plan.shortage+' 席':plan.points+' 个点位 · '+money(plan.total)]:['排座与动线','录入场地、人数与物料'],
    price?.amount!=null?[money(price.amount),'含税差额 '+money(price.delta)+' · '+price.issues+' 处待核']:['复核报价','检查漏报、重复与单价'],
    site?[site.done+' / '+site.total+' 已验收',site.missing+' 缺图 · '+site.wrong+' 异常 · '+site.review+' 待核']:['现场照片 AI 审核','员工扫码打卡 · 核对点位'],
    press?.ready!=null?[press.ready+' / '+press.total+' 可印',press.issued+' 项已出片 · '+press.reprints+' 次补印']:['印前检查','核对尺寸、出血与清晰度']
   ];
   output=[['项目编号','项目名称','客户','交付日','环节','摘要','说明','本机存档','状态']];
   function add(...a){output.push([p.code,p.name,p.client,p.due,...a])}
   cards.forEach((card,i)=>{
     const id=i+26,rec=j[id],flag=rec?.outdated?'提案已变更':rec?rec.sourceRev?'已关联':'独立记录':'未开始';
     const detail=card.querySelector('span');
     detail.replaceChildren(node('span',rec?.outdated?'提案已变更':info[i][0],'metric'+(blocks.some(t=>t[0]===id)?' flag':'')),node('span',rec?.outdated?'重新交接后再交付':info[i][1]));
     card.disabled=!!p.archived;card.title=flag+(rec?' · 第 '+rec.version+' 次保存':'');
     add(names[id],...info[i],rec?.version||'',flag)
   });
   if(field&&!field.outdated)for(const pt of field.points){
     if(['open','review'].includes(pt.ticket)&&Date.parse(pt.due)<Date.now())blocks.push(['field',pt.name+' · '+(pt.owner||pt.by||'未指派')+' · 手机整改已逾期','field'])
   }
   const prev=d.priorPlan;
   $('impact').hidden=true;$('diffRows').replaceChildren();
   if(prev&&plan){
     function change(title,body,detail){
       $('impact').hidden=false;item('diffRows',title,body,detail);add('提案变更',title,body,detail,'对比上版')
     }
     for(const [key,label,fmt] of [['visitors','来宾',String],['batches','场次',String],['placed','每场席位',String],['shortage','每场缺口',String],['unit','租椅单价',money],['rental','租椅合计',money],['total','含税报价',money]]){
       if(prev[key]==null||plan[key]==null)continue;
       const delta=Number(plan[key])-Number(prev[key]);
       if(!delta&&key!=='total')continue;
       change(label,fmt(prev[key])+' → '+fmt(plan[key]),!delta?'不变':(delta>0?'+':'−')+fmt(Math.abs(delta)))
     }
     if(plan.scope&&prev.scope){
       const before=new Map(prev.scope.map(obj=>[obj.name,obj])),after=new Map(plan.scope.map(obj=>[obj.name,obj]));
       let changed=0;
       for(const name of new Set([...before.keys(),...after.keys()])){
         const a=before.get(name),b=after.get(name);
         if(!a||!b){change('点位',name,b?'新增':'移除');changed++;continue}
         const labels=['x','y','w','d','h','m'].filter(k=>a[k]!==b[k]).map(k=>({x:'横坐标',y:'纵坐标',w:'宽',d:'深',h:'高',m:'材质'})[k]+' '+a[k]+' → '+b[k]);
         if(labels.length){changed++;change(name,labels.join('、'),'现场复测')}
       }
       if(!changed)change('点位','位置、尺寸和材质未变','另核对图稿')
     }
   }
   const all=[...blocks,...actions];$('taskList').replaceChildren();
   $('taskTitle').textContent=blocks.length?'优先处理 '+blocks.length+' 项':all.length?'下一步':'当前记录暂无待办';
   function open(id){if(id==='inbox28')return mobile28('f28Inbox');if(id==='field'){$('readField').closest('details').open=true;$('readField').scrollIntoView({block:'center'})}else jump(id)}
   for(const [idx,[id,label,dest]] of all.entries()){
     const urgent=idx<blocks.length;
     item('taskList',names[id],label,p.archived?'归档':(dest===26&&id!==26?'去提案':'查看')+' →',p.archived?null:()=>open(dest||id),urgent);
     add(names[id],label,'','',urgent?'优先处理':'待跟进')
   }
   if(!all.length)$('taskList').append(node('p','请核对最终报价、签认和印厂收件情况。'));
   const btn=$('go'),target=all[0]?.[2]||all[0]?.[0]||26;
   btn.textContent=(p.archived?'恢复项目':!plan&&!blocks.length?'进入场地规划':all.length?(target===26&&all[0][0]!==26?(j[all[0][0]]?.outdated?'重新交接':'转入')+names[all[0][0]]:'处理'+names[target]+'待办'):'查看场地提案')+'　→';
   btn.onclick=()=>p.archived?archive(p):open(target);
   $('fieldList').replaceChildren();
   $('fieldInfo').textContent=field?(field.outdated?'过期回执 · ':'')+field.done+' / '+field.total+' 已完成　·　'+stamp(field.stamp)+' 导入':'导入负责人导出的 JSON 文件，单独对照班组进度。';
   if(field)for(const pt of field.points){
     const status=['','已完成','未拍摄','需整改','待复核'][pt.status],who=pt.owner||pt.by||'未指派';
     const late=['open','review'].includes(pt.ticket)&&Date.parse(pt.due)<Date.now();
     item('fieldList',status,pt.name,who+(late?' · 逾期':''),null,late);
     add('手机回执',pt.name,who+' '+pt.due,field.sequence,(field.outdated?'旧版 ':'')+status)
   }
   $('journal').replaceChildren();$('logCount').textContent='· 最近 '+events.length+' 条';
   for(const e of events){
     const v=e.detail||{},desc=e.job==='27'&&v.amount!=null?money(v.amount)+' · '+v.issues+' 处待核':e.job==='26'&&v.placed!=null?v.placed+' 席 × '+v.batches+' 场':v.done!=null?v.done+'/'+v.total+' 完成':v.issued!=null?v.issued+' 项出片':v.name||'';
     item('journal',names[e.job]||'项目',[e.action,e.revision?'第 '+e.revision+' 次':'',desc].filter(Boolean).join(' · '),stamp(e.stamp))
   }
   guard(null)
 }

 async function refresh(){
   const id=++serial;
   try{
     await settle();const value=await request('detail');
     if(id===serial)render(value);
     return id===serial
   }catch(e){
     guard(e);
     if(!data){const a=node('button','打开首个项目','ctrl');a.onclick=()=>select('CF-0001');$('syncError').append(' ',a)}
     return false
   }
 }
 async function mobile28(btn){
   jump(28);
   const f=cache[28];
   if(!f.contentWindow.ready28)await new Promise(resolve=>f.addEventListener('load',resolve,{once:true}));
   await f.contentWindow.ready28;
   if(!f.hidden)f.contentDocument.getElementById(btn)?.click()
 }

 $('mobileReview28').onclick=()=>mobile28('f28Inbox');
 window.dashboardRefresh=refresh;
 setInterval(()=>{if(data&&!document.hidden&&!document.body.classList.contains('open')&&!document.querySelector('dialog[open]')&&!$('taskList').contains(document.activeElement)&&!current().some(s=>s.dirty))refresh()},10000);
 window.cfJobSaved=()=>{clearTimeout(timer);timer=setTimeout(()=>{if(!document.body.classList.contains('open'))refresh()},220)};
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!document.body.classList.contains('open')&&!document.querySelector('dialog[open]'))refresh()});
 $('refreshHub').onclick=refresh;
 async function select(dest){
   try{await settle();if(!valid(dest))throw Error('请核对项目编号');
     if(Object.keys(cache).length&&!confirm('切换会关闭当前工具页。请确认场地输入已生成方案、其他编辑已保存。继续？'))return;
     location.assign(location.pathname+'?project='+dest)
   }catch(e){alert(e.message)}
 }
 async function archive(p){
   try{
     if(!confirm((p.archived?'恢复':'归档')+'「'+p.name+'」？'+(p.archived?'':'将保留全部已保存的工作记录并锁定编辑。')))return;
     await settle();
     await request(p.archived?'restore':'archive',{project:p.code,version:p.version});
     if(p.code===code)return location.reload();
     await refresh();list()
   }catch(e){alert(e.message)}
 }
 function list(){
   $('projectList').replaceChildren();const q=$('searchProject').value.trim().toLowerCase();
   for(const p of data.projects){
     if(!!p.archived!==$('pastOnly').checked||![p.name,p.code,p.client].join(' ').toLowerCase().includes(q))continue;
     const row=node('div','','row'),link=node('button',(p.code===code?'当前 · ':'')+p.name),arc=node('button',p.archived?'恢复':'归档','ctrl');
     link.append(node('small',[p.code,p.client,p.due].filter(Boolean).join(' · ')));
     link.onclick=()=>p.code===code?$('chooser').close():select(p.code);
     arc.onclick=()=>archive(p);row.append(link,arc);$('projectList').append(row)
   }
   if(!$('projectList').children.length)$('projectList').append(node('p','没有符合条件的项目。'))
 }
 $('switchProject').onclick=async()=>{if(!await refresh())return;$('searchProject').value='';$('pastOnly').checked=false;list();$('chooser').showModal()};
 $('searchProject').oninput=$('pastOnly').onchange=list;
 document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
 let editVersion;
 function form(edit){
   const p=edit?data.project:{private:true};editing=edit;editVersion=p.version;
   $('pname').value=p.name||'';$('pclient').value=p.client||'';$('pdue').value=p.due||'';$('pprivate').checked=!!p.private;
   $('editorTitle').textContent=edit?'项目设置':'新建项目';
   $('editor').showModal();$('pname').focus()
 }
 $('newProject').onclick=()=>form(false);$('editProject').onclick=()=>form(true);
 $('projectForm').onsubmit=async e=>{
   e.preventDefault();
   if($('saveProject').disabled||!$('pname').value.trim())return;
   $('saveProject').disabled=true;
   try{
     await settle();
     if(Object.keys(cache).length&&!confirm('保存后将重新加载工作台，尚未生成的提案输入会丢失。确认继续？'))return;
     const d=await request(editing?'edit':'create',{version:editVersion,name:$('pname').value.trim(),client:$('pclient').value.trim(),due:$('pdue').value,private:$('pprivate').checked});
     $('editor').close();location.assign(location.pathname+'?project='+d.project.code)
   }catch(e){alert(e.message)}finally{$('saveProject').disabled=false}
 };
 $('readField').onclick=()=>$('fieldFile').click();
 $('fieldFile').onchange=async e=>{
   const file=e.target.files[0];e.target.value='';if(!file)return;
   try{
     if(file.size>950000)throw Error('请导入小于 950 KB 的进度回执。');
     const r=JSON.parse(await file.text());
     if(r.format!=='CF-FIELD-1'||r.projectId!==code||!Array.isArray(r.points))throw Error('请选择本项目的手机进度 JSON 回执。');
     const prev=data.jobs.field;
     if(!confirm('导入「'+String(r.title||'').slice(0,48)+'」的 '+r.points.length+' 个点位？'+(prev&&prev.room!==r.roomId?'本次来自不同现场任务，将替换当前进度摘要。':'电脑上的照片与验收记录保持不变。')))return;
     await settle();++serial;render(await request('field',{report:r,seen:prev?.version||0}))
   }catch(e){alert(e instanceof SyntaxError?'无法读取回执，请检查文件。':e.message)}
 };
 $('printHub').onclick=async()=>{if(await refresh())window.print()};
 $('exportHub').onclick=async()=>{
   if(!await refresh())return;
   const cell=x=>{let v=String(x??'').replace(/[\r\n\t\0]/g,' ');return '"'+(/^\s*[+=@＝＋－＠-]/.test(v)?"'":'')+v.replaceAll('"','""')+'"'};
   const file=new Blob(['\uFEFF',output.map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
   const a=node('a','');a.href=URL.createObjectURL(file);a.download=code+'-内部跟进表.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
})();
