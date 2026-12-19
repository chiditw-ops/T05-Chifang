/* Shared full-resolution viewer. The image is never downsampled for a download or a print. */
;(function(){
 if(window.openHD)return;
 const css=document.createElement('style');
 css.textContent=__HDSTYLE__;document.head.append(css);
 const dlg=document.createElement('dialog');dlg.id='cfHD';dlg.setAttribute('aria-label','高清查看与打印');
 dlg.innerHTML='<div class="hdRow"><div class="hdName"><strong></strong><span></span></div><button type="button" data-hd="exit">关闭 ✕</button></div><div class="hdView"><img draggable="false" alt=""></div><div class="hdFoot"><div class="hdRow"><div class="hdTools"><button data-hd="fit">适应</button><button data-hd="minus" aria-label="缩小">−</button><button data-hd="actual" title="原始像素"></button><button data-hd="plus" aria-label="放大">＋</button><button data-hd="one">1:1</button></div><div class="hdTools hdActions"><button data-hd="save">下载原图</button><button data-hd="print">打印</button></div></div><div class="hdInfo"></div></div>';
 document.body.append(dlg);
 const btn=k=>dlg.querySelector('[data-hd="'+k+'"]'),box=dlg.querySelector('.hdView'),im=box.querySelector('img');
 let cfg=null,scale=1,fit=1,x=0,y=0,w=0,h=0,startDist=0,pointers=new Map(),id=0;
 function show(){
  if(!w||!h)return;
  const W=box.clientWidth,H=box.clientHeight;
  const keep=(v,a,b)=>a<=b?Math.max(a,Math.min(b,v)):(a+b)/2;
  x=keep(x,W-w*scale,0);y=keep(y,H-h*scale,0);
  im.style.transform='translate3d('+x+'px,'+y+'px,0) scale('+scale+')';
  btn('actual').textContent=(scale*100).toFixed(scale<.1?1:0)+'%';
 }
 function reset(){
  if(!w||!box.clientWidth)return;
  fit=Math.min(box.clientWidth/w,box.clientHeight/h,1);scale=fit;x=0;y=0;show()
 }
 function zoom(z,px=box.clientWidth/2,py=box.clientHeight/2){
  z=Math.max(fit,Math.min(8,z));x=px-(px-x)*z/scale;y=py-(py-y)*z/scale;scale=z;show()
 }
 const span=()=>{let [a,b]=pointers.values();return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0};
 box.onpointerdown=e=>{box.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});startDist=span()};
 box.onpointermove=e=>{
  const p=pointers.get(e.pointerId);if(!p)return;
  const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;
  if(pointers.size===1){x+=dx;y+=dy;show()}
  else if(pointers.size===2){
   const now=span(),rect=box.getBoundingClientRect(),[a,b]=pointers.values();
   if(startDist)zoom(scale*now/startDist,(a.x+b.x)/2-rect.left,(a.y+b.y)/2-rect.top);
   startDist=now
  }
 };
 box.onlostpointercapture=box.onpointerup=box.onpointercancel=e=>{pointers.delete(e.pointerId);startDist=span()};
 box.addEventListener('wheel',e=>{e.preventDefault();const r=box.getBoundingClientRect();zoom(scale*(e.deltaY>0?.8:1.25),e.clientX-r.left,e.clientY-r.top)},{passive:false});
 box.ondblclick=e=>{const r=box.getBoundingClientRect();if(scale>fit+.001)reset();else zoom(Math.max(1,fit*2),e.clientX-r.left,e.clientY-r.top)};
 btn('fit').onclick=reset;btn('plus').onclick=()=>zoom(scale*1.4);btn('minus').onclick=()=>zoom(scale/1.4);
 btn('one').onclick=btn('actual').onclick=()=>zoom(1);btn('exit').onclick=()=>dlg.close();
 dlg.onkeydown=e=>{if(['+','=','-','0','1'].includes(e.key)){e.preventDefault();if(e.key==='0')reset();else zoom(e.key==='1'?1:e.key==='-'?scale/1.4:scale*1.4)}};
 let priorWidth=0,priorHeight=0;
 new ResizeObserver(()=>{if(dlg.open&&(priorWidth!==box.clientWidth||priorHeight!==box.clientHeight)){priorWidth=box.clientWidth;priorHeight=box.clientHeight;reset()}}).observe(box);
 btn('save').onclick=()=>{
  if(!w||!cfg)return;
  const a=document.createElement('a');a.href=cfg.src;
  const ext=cfg.src.startsWith('data:image/png')?'png':cfg.src.startsWith('data:image/svg')?'svg':'jpg';
  a.download=(cfg.fileName||((cfg.title||'高清图片')+(cfg.illustration?' · 示意':'')+'.'+ext)).replace(/[\\/:*?"<>|]/g,'_');a.click()
 };
 const sheet=document.createElement('div'),rule=document.createElement('style');sheet.id='cfHDSheet';
 document.body.append(sheet);document.head.append(rule);
 function unprint(){document.body.classList.remove('cfHDPrinting');sheet.replaceChildren();rule.textContent=''}
 window.addEventListener('afterprint',unprint);
 btn('print').onclick=async()=>{
  if(!cfg||!w)return;
  if(cfg.printAction){cfg.printAction();return}
  const paper=cfg.widthMM>0&&cfg.heightMM>0?[+cfg.widthMM,+cfg.heightMM]:w>=h?[297,210]:[210,297];
  const stamp=cfg.illustration||cfg.private;
  const maxw=paper[0]-16,maxh=paper[1]-(stamp?24:16),factor=Math.min(maxw/w,maxh/h);
  const copy=new Image();copy.src=cfg.src;copy.style.cssText='display:block;width:'+w*factor+'mm!important;height:'+h*factor+'mm!important;max-width:none!important;max-height:none!important;margin:0 auto!important';
  try{await copy.decode()}catch{return alert('无法读取原图，请重新打开。')}
  if(!dlg.open||!cfg||copy.src!==cfg.src)return;
  sheet.replaceChildren(copy);
  if(stamp){const label=document.createElement('div');label.textContent=(cfg.illustration?'效果示意　':'')+(cfg.private?'项目内部　':'')+cfg.title;sheet.append(label)}
  rule.textContent='@media print{@page{size:'+paper.join('mm ')+'mm;margin:7mm}}';
  document.body.classList.add('cfHDPrinting');window.print()
 };
 function cleanup(){if(cfg?.revoke)URL.revokeObjectURL(cfg.src);cfg=null;w=h=0;pointers.clear();im.removeAttribute('src');unprint()}
 dlg.onclose=()=>{if(!dlg.open){id++;cleanup()}};
 window.openHD=async function(settings){
  if(!settings||!/^data:image\/|^blob:/.test(settings.src||''))return;
  cleanup();const serial=++id;cfg=settings;
  if(!dlg.open)dlg.showModal();
  const t=cfg.title||'高清大图';dlg.querySelector('strong').textContent=t;im.alt=t;
  dlg.querySelector('.hdName span').textContent='读取原图…';
  dlg.querySelector('.hdInfo').textContent='';im.style.opacity='0';
  btn('print').textContent=cfg.printLabel||'打印 / PDF';
  btn('print').disabled=btn('save').disabled=true;
  im.src=cfg.src;
  try{await im.decode()}catch{if(serial===id)dlg.querySelector('.hdName span').textContent='图片读取失败，请重新选择';return}
  if(serial!==id||!dlg.open)return;
  w=im.naturalWidth;h=im.naturalHeight;
  im.style.width=w+'px';im.style.height=h+'px';im.style.opacity='1';
  const mm=v=>Math.floor(v*25.4/300);
  dlg.querySelector('.hdName span').textContent=w+' × '+h+' px　·　300 ppi 下约 '+mm(w)+' × '+mm(h)+' mm';
  dlg.querySelector('.hdInfo').textContent=(cfg.caption?cfg.caption+'　':'')+'滚轮或双指缩放，拖动查看细节。';
  btn('print').disabled=btn('save').disabled=false;reset()
 }
})();

