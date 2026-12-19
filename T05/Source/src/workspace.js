// One current project per workflow, shared by all local browser profiles.
// Save requests are queued per page. A stale revision can never overwrite a newer one.
(() => {
 const source=location.protocol==='about:'?parent:window;
 const enabled=source.location.hostname==='127.0.0.1'&&source.location.protocol==='http:'&&source.location.pathname!=='/single';
 const job=document.body.dataset.job;
 const url='/api/work/'+job;
 const indicator=document.createElement('div');
 indicator.id='projectStorage';
 indicator.setAttribute('role','status');
 indicator.className='noPrint';
 document.body.prepend(indicator);
 function status(message,error=false) {
   indicator.textContent=message;
   indicator.classList.toggle('error',error);
 }
 const refresh='项目库连接中断，请先导出修改，检查工作台服务后重新打开。';
 async function request(msg,files=[]) {
   const body=new Blob([JSON.stringify(msg),'\n',...files],{type:'application/octet-stream'});
   const res=await fetch(url,{method:'POST',headers:{'X-Chifang':'workspace'},body,signal:AbortSignal.timeout(90000)}).catch(()=>{throw Error(refresh)});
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
   enabled,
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
       version=result.version;lastError=''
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
   window.addEventListener('beforeunload',e=>{if(api.dirty){e.preventDefault();e.returnValue=true}})
 }else{
   status('离线处理 · 项目库未连接，请导出文件备份');
   api.ready=Promise.resolve(null)
 }
})();
