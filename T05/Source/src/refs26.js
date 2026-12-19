'use strict';
// Produce one front-elevation reference per line in the same order. The photo,
// plan, price, comments and the AI retouch never enter this rendering pass.
async function pointRefs26(s,g,{index=-1,print=false}={}){
  const title=s.title,brief=s.brief,style=g.style;
  const items=g.items.filter((_,i)=>index<0||i===index).map(({k,w,d,h})=>({k,w,d,h}));
  const textures=await textures26();
  const refs=[];
  for(const item of items){
    const r={...item};
    // The photo wall normally faces across the room. Rotate it to show
    // its printed surface rather than a narrow edge.
    if(r.k===4)[r.w,r.d]=[r.d,r.w];
    const portrait=r.k===3||r.k===5;
    const long=print?3508:1200,short=long*.75;
    const W=portrait?short:long,H=portrait?long:short;
    const make=()=>{const c=document.createElement('canvas');c.width=W;c.height=H;return c};
    const bg=make(),out=make(),x=bg.getContext('2d');
    const platform=r.k===1;
    const eye=platform?r.h+r.w*.57:1.58;
    const lens=platform?.56/r.d:.38/Math.max(1.9,r.w);
    const extra=/无摆件|不放摆件|空台|空桌|不放道具|净台/.test(brief)?0:
      r.k===2?.22:r.k===5?.53:0;
    const high=r.h+extra;
    const height=high+Math.max(0,eye-high)*(1-1/(1+lens*r.d));
    const scale=Math.min(.88*W/r.w,.805*H/height);
    const baseline=(H+height*scale)*.5;
    const seam=baseline-scale*eye*(1-1/(1+lens*(r.d+.25)));
    const gradient=x.createLinearGradient(0,0,W,H);
    gradient.addColorStop(0,'#f0f0ed');gradient.addColorStop(.65,'#d9d8d4');gradient.addColorStop(1,'#c7c7c6');
    x.fillStyle=gradient;x.fillRect(0,0,W,H);
    const floor=x.createLinearGradient(0,seam,0,H);
    floor.addColorStop(0,'#c4c2bd');floor.addColorStop(.14,'#d3d2ce');floor.addColorStop(1,'#ebeae7');
    x.fillStyle=floor;x.fillRect(0,seam,W,H-seam);
    // Use a virtual wall at the front face, with depth running away from
    // the camera. One metre has equal scale horizontally and vertically.
    const w=W/scale,z=Math.max(H/scale,eye/.75),B=baseline/H;
    const camera={wall:[0,B-z*scale/H,1,B],eye,seats:false,pointStudy:true,textures};
    r.x=(w-r.w)*.5;r.y=-r.d;
    paintVenue26(out,bg,{title,brief,w,h:.2/lens,z},{style,items:[r]},camera);
    let uri;
    for(const quality of print?[.962]:[.92,.85,.76,.65,.55,.45]){
      uri=out.toDataURL('image/jpeg',quality);
      if(uri.length<240000)break
    }
    if(!uri.startsWith('data:image/jpeg;base64,')||!print&&uri.length>=240000)
      throw Error('点位示意图生成失败，请重试。');
    refs.push(print?jpeg300_26(uri):uri);
    out.width=bg.width=1;
    if(refs.length<items.length)await new Promise(resolve=>setTimeout(resolve,0))
  }
  return refs
}

// Export an independent, self-contained drawing, with no prices or venue photos.
// The layout uses the very same SVG as the interactive map and seat list.
function sheet26(s,g){
 const [dark,accent,light]=themes[g.style],text=esc(s.title);
 const plan=floor26(s,g).replace('<svg ','<svg x="34" y="135" width="840" height="595" ');
 const items=g.items.map((r,i)=>{
  const coord='左上 ('+r.x+', '+r.y+') m';
  return '<g transform="translate(910 '+(226+i*86)+')">'+
   '<path d="M0 0H296" stroke="#c9cfd6"/><circle cx="16" cy="29" r="14" fill="#ddfa98" stroke="#1a3530" stroke-width="1.5"/>'+
   '<text x="16" y="35" font-weight="700" font-size="17" text-anchor="middle">'+(i+1)+'</text>'+
   '<text x="43" y="35" font-size="19" font-weight="700">'+r.name+'</text>'+
   '<text x="290" y="34" font-size="14" fill="#535b68" text-anchor="end">'+coord+'</text>'+
   '<text x="43" y="62" font-size="16">'+r.w+' × '+r.d+' × '+r.h+' m</text></g>'
 }).join('');
 const count=g.seats.positions.length;
 const seats=g.seats.target?'实排 '+count+' / '+g.seats.target+' 席':'仅站席';
 const flags=[block26(g)?'草案，须复核':'',g.seats.target>count?'缺 '+(g.seats.target-count)+' 席':'',g.blocks.length?g.blocks.length+' 处禁布区见斜纹':''].filter(Boolean);
 return '<svg xmlns="http://www.w3.org/2000/svg" width="420mm" height="297mm" viewBox="0 0 1240 876.8571" font-family="Microsoft YaHei, PingFang SC, sans-serif" fill="#202b39">'+
  '<rect width="1240" height="877" fill="white"/><rect width="1240" height="100" fill="#'+dark+'"/>'+
  '<text x="36" y="35" font-size="14" fill="#'+light+'" font-weight="600" letter-spacing="2">尺方　/　场地布置示意图　·　'+g.rounds+' 场轮换　·　单场上限按 '+g.peak+' 人规划</text>'+
  '<text x="34" y="77" font-weight="700" fill="white" font-size="'+Math.min(31,Math.floor(845/s.title.length))+'">'+text+'</text>'+
  '<text x="1204" y="40" font-size="15" text-anchor="end" fill="#'+light+'">净宽 × 进深 × 净高</text>'+
  '<text x="1204" y="76" font-size="25" font-weight="700" text-anchor="end" fill="white">'+[s.w,s.h,s.z].join(' × ')+' m</text>'+
  plan+
  '<text x="910" y="157" font-size="16" fill="#'+accent+'" font-weight="700">点位索引　/　'+g.items.length+' 处</text>'+
  '<text x="910" y="192" font-size="15">宽 × 深 × 高</text><text x="1203" y="192" text-anchor="end" font-size="15">坐标原点在场地左上角</text>'+
  items+
  '<text x="36" y="773" font-weight="700" font-size="22" fill="#'+dark+'">'+seats+'</text>'+
  '<text x="306" y="772" font-size="16">'+(count?g.seats.rows+' 排　左 '+g.seats.left+' / 右 '+g.seats.right+' 席　·　'+spacingText26(g.seats):'')+'</text>'+
  '<path d="M34 800H1206" stroke="#b5bfc9"/><text x="36" y="839" font-size="15">网格 1 × 1 m　·　横向向右、纵向向下　·　尺寸按标注，进场前复测</text>'+
  '<text x="1204" y="839" text-anchor="end" fill="'+(flags.length?'#aa361d':'#455263')+'" font-size="15" font-weight="600">'+(flags.join('　·　')||'A3 横版　 /　 点位与座位')+'</text></svg>'
}
// Browser canvas exports default to 96 dpi. Write the actual requested
// sampling density to pHYs, with CRC over the chunk type and payload.
function png300_26(uri){
 if(!uri.startsWith('data:image/png;base64,'))throw Error('浏览器无法生成大图。可下载矢量图打印。');
 const data=atob(uri.split(',')[1]);
 const u32=n=>String.fromCharCode(n>>>24,n>>>16&255,n>>>8&255,n&255);
 const phys='pHYs'+u32(11811)+u32(11811)+'\x01';
 let crc=0xffffffff;
 for(let k=0;k<phys.length;k++){
  crc^=phys.charCodeAt(k);
  for(let bit=0;bit<8;bit++)crc=crc&1?0xedb88320^(crc>>>1):crc>>>1
 }
 const parts=[data.slice(0,33),u32(9)+phys+u32(~crc)];
 for(let j=33;j+12<=data.length;){
  const type=data.slice(j+4,j+8);
  const len=data.charCodeAt(j)*16777216+data.charCodeAt(j+1)*65536+data.charCodeAt(j+2)*256+data.charCodeAt(j+3);
  if(type!=='pHYs')parts.push(data.slice(j,j+12+len));
  j+=len+12
 }
 return 'data:image/png;base64,'+btoa(parts.join(''))
}
async function raster26(svg,w,h){
 const c=document.createElement('canvas'),i=new Image();
 // Render the vector at the output resolution, avoiding a 96 dpi interim.
 i.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg.replace(/^<svg[^>]*>/,v=>v.replace(/ (width|height)="[^"]*"/g,'').replace('<svg ','<svg width="'+w+'" height="'+h+'" ')));
 try{
  await i.decode();c.width=w;c.height=h;
  const ctx=c.getContext('2d',{alpha:false});
  ctx.fillStyle='white';ctx.fillRect(0,0,w,h);ctx.drawImage(i,0,0,w,h);
  return png300_26(c.toDataURL('image/png'))
 }finally{c.width=c.height=1}
}
function printLimit26(w,h){
 return w+' × '+h+' px，300 ppi 约 '+Math.floor(w*25.4/300)+' × '+Math.floor(h*25.4/300)+' mm'
}
function imageInfo26(uri){
 const im=new Image();im.src=uri;
 return im.decode().then(()=>({w:im.naturalWidth,h:im.naturalHeight}))
}
async function fullPhoto26(s){
 if(!s.original)return attached26(s).photo;
 const uri=await new Promise((resolve,reject)=>{
  const rd=new FileReader();
  rd.onload=()=>resolve(rd.result);rd.onerror=()=>reject(Error('原照片读取失败，请重新上传。'));
  rd.readAsDataURL(s.original)
 });
 return s.view?.aiSource&&!s.view.prelabelled?labeledCopy26(uri,'AI 生成 · 场地底图','top-left'):uri
}

// Bind only to the live proposal. Exported HTML remains script-free.
function drawingTools26(s,alive){
 const g=generate(s),files=attached26(s),root=$('out'),map=$('map26');
 const el=(tag,cls='',txt='')=>{const a=document.createElement(tag);a.className=cls;a.textContent=txt;return a};
 const seen=()=>alive()&&map.isConnected;
 const stem=s.title.replace(/[\\/:*?"<>|\n\r]/g,'-').trim().slice(0,38);
 function action(parent,id,name,run,primary=false){
  const b=el('button',primary?'primary':'',name);b.id=id;b.type='button';parent.append(b);
  b.onclick=async()=>{
   if(!seen())return alert('请先更新方案，再查看或导出大图。');
   b.disabled=true;b.textContent='准备中…';
   try{await new Promise(r=>setTimeout(r,24));if(seen())await run()}
   catch(e){if(seen())alert('大图处理失败。'+(e.message||'请重试或下载矢量图。'))}
   finally{b.textContent=name;b.disabled=false}
  };
  return b
 }
 function link(im,b){
  if(!im)return;
  im.setAttribute('tabindex','0');im.setAttribute('role','button');im.setAttribute('aria-label',b.textContent);
  im.classList.add('zoomTarget26');im.onclick=()=>b.click();
  im.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();b.click()}}
 }
 function show(src,name,caption,extra={}){
  if(!seen())return;
  const ext=/^data:image\/png/.test(src)?'png':/^data:image\/webp/.test(src)?'webp':'jpg';
  const fileName=stem+'-'+name+'.'+ext;
  if(typeof window.openHD==='function')return window.openHD({src,title:s.title+' · '+name,caption,illustration:true,fileName,...extra});
  saveFile(fileName,Uint8Array.from(atob(src.split(',')[1]),x=>x.charCodeAt(0)),src.split(';')[0].slice(5))
 }
 const mapTools=el('div','noPrint sheetButtons26 buttons');
 map.querySelector('.seatSummary26').after(mapTools);
 const sheet=action(mapTools,'sheet26','点位大图与打印',async()=>{
  const src=await raster26(sheet26(s,g),4961,3508);
  return show(src,'点位与排座示意图','A3 横版 · 300 ppi · 点位与座椅按当前方案生成。施工前请复测。'+(s.plan&&!s.planSample?'底图清晰度受上传文件限制。':''),{widthMM:420,heightMM:297})
 },true);
 link(map.querySelector(':scope > svg'),sheet);
 action(mapTools,'vector26','下载矢量图 SVG',()=>saveFile(stem+'-点位与排座示意图.svg',sheet26(s,g),'image/svg+xml;charset=utf-8'));
 mapTools.append(el('small','','A3 横版　4961 × 3508 px'));
 const details=el('details','noPrint pointAlbum26');
 if(g.items.length){
  details.append(el('summary','','点位高清图集　'+g.items.length+' 张'));
  details.append(el('p','note','逐张放大、打印或保存。与验收清单使用同一套点位，交接时仅发送轻量示意图。'));
  const gallery=el('div','pointGrid26');details.append(gallery);
  map.querySelector('.legend').after(details);
  details.ontoggle=async()=>{
   if(!details.open||details.dataset.state==='ready'||!seen())return;
   details.dataset.state='ready';gallery.replaceChildren(el('small','','正在绘制各点位…'));
   try{
    const refs=await pointRefs26(s,g);
    if(!seen())return;
    gallery.replaceChildren();
    g.items.forEach((r,i)=>{
     const txt=String(i+1).padStart(2,'0')+'　'+r.name;
     const tile=el('div','pointTile26'),im=new Image();
     im.src=refs[i];im.alt=r.name+'示意';
     tile.append(im,el('b','',txt),el('small','',[r.w,r.d,r.h].join(' × ')+' m'));
     const b=action(tile,'pointHD26-'+i,'放大与打印',async()=>{
      const [src]=await pointRefs26(s,g,{index:i,print:true});
      return show(src,txt+'示意',r.material+'　·　宽 × 深 × 高　'+[r.w,r.d,r.h].join(' × ')+' m。尺寸需现场复核。')
     });
     link(im,b);gallery.append(tile)
    })
   }catch{details.dataset.state='';gallery.replaceChildren(el('p','note','无法生成点位图。请收起后重试。'))}
  }
 }
 const main=root.querySelector('.scene'),fig=main.querySelector('.after26');
 const extra=main.querySelector('details.extra26'),anchor=fig?$('compare26'):main.querySelector(':scope > svg');
 if(!anchor)return;
 const hd=el('div','noPrint hdBlock26'),controls=el('div','buttons'),note=el('small','detail26');
 hd.append(controls,note);
 if(fig)fig.after(hd);else anchor.after(hd);
 if(fig){
  const alt=fig.querySelector('img'),native=map.querySelector('.photo26 img.photo');
  const info=async()=>{
   const image=await imageInfo26(files.after),source=await imageInfo26(files.photo);
   const sw=s.view?.sourceW||source.w,sh=s.view?.sourceH||source.h;
   const tip=s.shot&&!s.edited&&(sw<image.w||sh<image.h)?'。布置元素按输出尺寸绘制，底图细节受原照限制。':'。';
   return (s.shot?(s.edited?'AI 精修图 ':'合成图 '):'效果示意图 ')+printLimit26(image.w,image.h)+'。底图 '+sw+' × '+sh+' px'+tip
  };
  info().then(v=>{if(seen())note.textContent=v}).catch(()=>{});
  const raw=async()=>{
   const src=await fullPhoto26(s),{w,h}=await imageInfo26(src);
   return show(src,s.view?.aiSource?'AI 生成场地底图':s.original?'场地原图':'场地工作副本',printLimit26(w,h)+(s.original?'。原文件可能包含拍摄位置等信息，请仅限项目内部使用。':'。本机工作副本，原文件请另行备份。'),{illustration:!!s.view?.aiSource||!s.original})
  };
  const big=action(controls,'hd26','放大与打印',async()=>{
   if(fig.classList.contains('is-original'))return raw();
   return show(files.after,s.shot?(s.edited?'AI 精修示意':'布置效果示意'):'布置效果示意',await info())
  },true);
  link(alt,big);
  link(native,action(controls,'raw26','查看场地原图',raw));

 }
 const ax=action(controls,'axonHD26','轴测大图',async()=>{
  const src=await raster26(axon26(s,g),4960,2635);
  return show(src,'空间轴测示意',seatText26(g.seats)+'。座椅、入口及物料位置来自当前方案。')
 },!fig);
 link(fig?extra?.querySelector('svg'):anchor,ax);
 if(!fig&&extra)link(extra.querySelector('svg'),action(controls,'frontHD26','舞台氛围大图',async()=>{
  const src=await raster26(front26(s,g),4800,2425);
  return show(src,'舞台正面示意','舞台氛围示意，实际尺寸请核对点位图。')
 }));
 if(!fig)note.textContent='轴测图　4960 × 2635 px　·　300 ppi 约 419 × 223 mm'
}
