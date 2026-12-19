// Project scope travels with each operation, including file reads and AI permissions.
// Save requests are queued per page. A stale revision can never overwrite a newer one.
(() => {
 const source=location.protocol==='about:'?parent:window;
 const enabled=source.location.hostname==='127.0.0.1'&&source.location.protocol==='http:'&&source.location.pathname!=='/single';
 const job=document.body.dataset.job;
 const url='/api/work/'+job;
 const project=new URLSearchParams(source.location.search).get('project')??'CF-0001';
 const valid=/^CF-[0-9]{4,10}$/.test(project);
 if(enabled){
   const send=window.fetch.bind(window);
   window.fetch=(path,opts={})=>{
     if(['/saig','/api/inspect28','/api/status28','/photo-options'].includes(path)){
       const headers=new Headers(opts.headers);headers.set('X-CF-Project',valid?project:'invalid');
       return send(path,{...opts,headers})
     }
     return send(path,opts)
   }
 }
 const banner=document.createElement('div');banner.id='revisionBanner';banner.className='noPrint';banner.hidden=true;
 banner.setAttribute('role','alert');document.body.prepend(banner);
 function notice(message){banner.textContent=message;banner.hidden=!message}
 const indicator=document.createElement('div');
 indicator.id='projectStorage';
 indicator.setAttribute('role','status');
 indicator.className='noPrint';
 document.body.prepend(indicator);
 function status(message,error=false) {
   indicator.textContent=(enabled&&valid?project+' · ':'')+message;
   indicator.classList.toggle('error',error);
 }
 const refresh='项目库连接中断，请先导出修改，检查工作台服务后重新打开。';
 async function request(msg,files=[],path=url) {
   if(!valid)throw Error('项目编号无效，请回到工作台选择项目。');
   const body=new Blob([JSON.stringify({...msg,project}),'\n',...files],{type:'application/octet-stream'});
   const res=await fetch(path,{method:'POST',headers:{'X-Chifang':'workspace'},body,signal:AbortSignal.timeout(90000)}).catch(()=>{throw Error(refresh)});
   if(!res.ok) {
     const data=await res.json().catch(()=>({}));
     const err=Error(data.error||refresh);err.status=res.status;throw err
   }
   return msg.op==='file'?res.blob():res.json()
 }
 let version=0,active=0,chain=Promise.resolve(),blocked='',lastError='';
 function fail(e){
   lastError=e.message||refresh;
   if(e.status===409)blocked=lastError;
   status('未保存 · '+lastError,true)
 }
 function idle(){
   if(!active&&!lastError)status('本机项目库 · 已保存')
 }
 const api=window.cfDB={
   enabled,project,
   async projectName(){
     if(!enabled)return '';
     try{return (await request({op:'check'},[],'/api/work/projects')).project.name}catch{return ''}
   },
   async checkExternal(){
     if(!enabled)return true;
     try{
       const data=await request({op:'check'},[],'/api/work/projects');
       if(!data.project.private&&!data.project.archived)return true;
       alert('当前项目禁止外发。获得授权后，在工作台的「项目设置」中关闭仅本机处理。')
     }catch(e){alert(e.message)}
     return false
   },
   async checkSource(rev){
     if(!enabled)return true;
     if(blocked||lastError){notice(blocked||lastError);return false}
     try{
       const data=await request({op:'check'},[],'/api/work/projects');
       if(data.project.archived)notice('项目已归档。请先在工作台恢复项目。');
       else if(rev&&data.linked&&rev!==data.sourceRev)notice('提案已变更，请从最新场地提案重新交接，核对后再交付。');
       else {notice('');return true}
     }catch(e){notice(e.message)}
     banner.scrollIntoView({block:'nearest'});return false
   },
   async inspectSource(){
     if(!enabled)return;
     try{
       await chain;
       const data=await request({op:'check'},[],'/api/work/projects');
       const item=data.jobs[job];
       if(data.project.archived)return notice('项目已归档。请先在工作台恢复项目。');
       if(item?.outdated){
         notice('提案已变更，请从最新场地提案重新交接，核对后再交付。');
         if(job==='29')window.printSourceChanged?.(data.sourceRev)
       }else if(item&&version&&item.version!==version&&!active)notice('其他窗口已修改本页，请先导出未保存的内容再刷新。');
       else notice('')
     }catch(e){notice(e.message)}
   },
   get version(){return version},
   get dirty(){return !!active||!!lastError},
   get pending(){return chain},
   get message(){return lastError},
   fail,
   async read(){
     if(!enabled)return null;
     const result=await request({op:'read'});
     version=result.version;lastError=blocked='';
     status(version&&result.value?'本机项目库 · 已载入':'本机项目库 · 自动保存');
     return result.value
   },
   async file(asset){
     return request({op:'file',asset})
   },
   save(value,parts=[]){
     if(!enabled)return Promise.resolve();
     const snapshot=structuredClone(value);
     active++;
     status('正在保存至本机项目库…');
     const action=async()=>{
       if(blocked)throw Error(blocked);
       const result=await request({op:'save',value:snapshot,version,
         files:parts.map(({asset,file})=>({asset,size:file.size}))},parts.map(f=>f.file));
       version=result.version;lastError='';source.cfJobSaved?.(document.body.dataset.job)
     };
     const job=chain.then(action);
     chain=job.catch(fail).finally(()=>{active--;idle()});
     return job
   }
 };
 if(enabled){
   status('正在读取本机项目库…');
   document.body.inert=true;
   api.ready=api.read().catch(e=>{
     blocked=e.message||refresh;
     fail(e);return null
   }).finally(()=>{document.body.inert=false});
   window.addEventListener('load',()=>api.ready.then(api.inspectSource));
   window.addEventListener('beforeunload',e=>{if(api.dirty){e.preventDefault();e.returnValue=true}})
 }else{
   status('离线处理 · 项目库未连接，请导出文件备份');
   api.ready=Promise.resolve(null)
 }
})();
