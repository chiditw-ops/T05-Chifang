// Local geometry checks only. Coordinates are image fractions, never metric survey data.
function inspectVenue26(canvas) {
 const missing=[.25,.36,.75,.74],reject=reason=>({status:'reject',confidence:0,reason,wall:missing,features:[],obstacles:[]});
 if(!canvas||Math.min(canvas.width,canvas.height)<140||Math.max(canvas.width,canvas.height)<260)return reject('照片尺寸过小，请上传能看清墙地交界的横向全景。');
 const W=320,H=200,N=W*H,{abs,min,max,hypot,round}=Math;
 const c=document.createElement('canvas');c.width=W;c.height=H;
 const ctx=c.getContext('2d',{willReadFrequently:true});
 ctx.imageSmoothingQuality='high';ctx.drawImage(canvas,0,0,W,H);
 const data=ctx.getImageData(0,0,W,H).data;
 const gray=new Float32Array(N),hist=new Uint32Array(4096),gx=new Float32Array(N),gy=new Float32Array(N);
 let peak=0,texture=0,flat=0,exposed=0,vertical=0,horizontal=0,activity=0;
 for(let j=0;j<N;j++){
   const i=j*4,r=data[i],g=data[i+1],b=data[i+2];
   gray[j]=.299*r+.587*g+.114*b;
   if(gray[j]>244||gray[j]<9)exposed++;
   const index=(r>>4)*256+(g>>4)*16+(b>>4);peak=max(peak,++hist[index]);
 }
 for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){
   const j=y*W+x;
   const dx=(gray[j+1]-gray[j-1])*.5+(gray[j-W+1]+gray[j+W+1]-gray[j-W-1]-gray[j+W-1])*.25;
   const dy=(gray[j+W]-gray[j-W])*.5+(gray[j+W-1]+gray[j+W+1]-gray[j-W-1]-gray[j-W+1])*.25;
   const len=hypot(dx,dy);
   if(len<1.3)flat++;
   if(len>=1.3&&len<22)texture++;
   
   if(len>10){activity++;if(abs(dx)>4*abs(dy))vertical++;else if(abs(dy)>4*abs(dx))horizontal++;}
   const factor=min(1/len,1/19);gx[j]=dx*factor;gy[j]=dy*factor;
 }

 if(flat>N*.62||peak>N*.43||texture<N*.17||exposed>N*.49)return reject('图像以平坦色块、文字或线稿为主。请将图纸放入平面图栏，场地照片请用现场全景。');
 if(activity<N*.016||vertical<N*.002||horizontal<N*.002)return reject('可用结构线过少，请在光线充足时正对会场拍照。');

 // Contrast orientation and polarity coherence along horizontal and vertical segments.
 function score(i,step,n,g,o){
   let a=0,b=0;
   for(let k=0;k<n;k++,i+=step){
    const v=max(0,abs(g[i])-.95*abs(o[i]));
    if(g[i]>0)a+=v;else b+=v
   }
   return (max(a,b)+.25*min(a,b))/n;
 }
 function rows(y,l,r){return score(y*W+l,1,r-l,gy,gx)}
 function cols(x,t,b){return score(t*W+x,W,b-t,gx,gy)}
 function select(from,to,fn){
   let out=[],sel=[];
   for(let i=from;i<to;i++)out.push([i,fn(i)]);
   out.sort((a,b)=>b[1]-a[1]);
   for(const [i,s] of out)if(!sel.some(x=>abs(x-i)<5)&&sel.length<8)sel.push(i);
   return sel
 }
 const L=select(25,132,x=>cols(x,92,133)),R=select(188,295,x=>cols(x,92,133));
 const T=select(34,107,y=>rows(y,99,221)),B=select(113,178,y=>rows(y,99,221));
 // A vertical edge and a horizontal edge alone also match a screen or a poster.
 // Test for a diagonal boundary leaving each corner toward the image edges.
 function ray(x,y,sx,sy){
   const dx=sx<0?x:W-1-x,dy=sy<0?y:H-1-y;
   let best=0,m=0;
   for(let slope=.095;slope<1.55;slope+=.018){
    const stop=min(dx-3,Math.floor((dy-3)/slope),95);
    if(stop<18)continue;
    const den=Math.sqrt(1+slope*slope),ratio=slope*sx*sy;
    let sum=0,pos=0,neg=0;
    for(let i=3;i<stop;i+=2){
     let j=(y+sy*round(i*slope))*W+x+sx*i,p=0,q=0;
     for(let k=j-W;k<=j+W;k+=W){
      const normal=(gy[k]-gx[k]*ratio)/den;
      const along=abs(gx[k]+gy[k]*ratio)/den;
      const strength=max(0,abs(normal)-1.7*along)*(gx[k]*gy[k]*ratio<0?1:.15);
      if(normal>0)p=max(p,strength);else q=max(q,strength)
     }
     pos+=p;neg+=q;sum++;
    }
    const val=(max(pos,neg)+.13*min(pos,neg))/sum;
    if(val>best){best=val;m=slope}
   }
   return [best,m]
 }
 const cache=new Map();
 function getRay(x,y){const key=y*W+x;if(!cache.has(key))cache.set(key,ray(x,y,x<W/2?-1:1,y<H/2?-1:1));return cache.get(key)}
 let best=-999,wall=missing,dirs,borders;
 for(let l of L)for(let r of R)for(let t of T)for(let b of B){
   if(r-l<.24*W||b-t<.16*H)continue;
   const side=[cols(l,t,b),cols(r,t,b),rows(t,l,r),rows(b,l,r)];
   const corners=[getRay(l,t),getRay(r,t),getRay(l,b),getRay(r,b)];
   const sum=ar=>ar.reduce((a,b)=>a+b,0);
   const dxl=l,dxr=W-r,cl=rows(t,3,l),cr=rows(t,r,W-3),fl=rows(b,3,l),fr=rows(b,r,W-3);
   const outside=cl+cr+fl+fr+cols(l,2,t)+cols(r,2,t)+cols(l,b,H-2)+cols(r,b,H-2);
   const merit=.62*sum(side.map(v=>min(.65,v)))+sum(corners.map(d=>d[0]))-.15*outside-.003*abs(dxl-dxr);
   if(merit>best){best=merit;wall=[l/W,t/H,r/W,b/H];dirs=corners;borders=side}
 }

 // Scores are geometric evidence, not a class probability.
 const sideCount=borders.filter(v=>v>.34).length;
 const angleCount=dirs.filter(([v])=>v>.36).length;
 const strong=best>3.05&&sideCount>=3&&angleCount>=3&&min(...borders)>.12
   &&vertical>N*.009&&horizontal>N*.009&&abs(wall[0]+wall[2]-1)<.18;
 const weak=best<1.9||sideCount<2||angleCount<1||max(borders[0],borders[1])<.25||max(borders[2],borders[3])<.25;
 const ar=canvas.width/canvas.height;
 const status=weak?'reject':strong&&ar>=1.02&&ar<3.2?'pass':'review';
 const confidence=round(min(status==='pass'?.96:status==='review'?.69:.29,.1*best+.06*sideCount+.06*angleCount)*100)/100;
 if(status==='reject')return {...reject('未找到可靠的墙角和地面透视线。请对准整面背景墙并拍入地面和天花。'),confidence};
 const [left,top,right,bottom]=wall.map((v,i)=>round((i%2?H:W)*v));
 const wh=bottom-top,ww=right-left,features=['墙边线索 '+sideCount+'/4','透视方向 '+angleCount+'/4'];
 const obstacles=[];
 function add(x,y,r,b,name){
   x=max(0,x);y=max(0,y);r=min(W,r);b=min(H,b);
   obstacles.push({x:x/W,y:y/H,w:(r-x)/W,h:(b-y)/H,name});
 }
 function middle(x1,y1,x2,y2){
   let sum=0,sum2=0,n=0;
   for(let y=y1;y<y2;y++)for(let x=x1;x<x2;x++){
    const k=gray[y*W+x];sum+=k;sum2+=k*k;n++
   }
   return [sum/n,Math.sqrt(max(0,sum2/n-(sum/n)**2))]
 }
 // Paired vertical edges touching the floor, with a header and an interior
 // brighter or darker than the adjacent wall. Keep ambiguous boxes for review.
 const doors=[];
 const y0=bottom-round(wh*.32);
 const rails=select(left-1,right+2,x=>cols(x,y0,bottom-2)).filter(x=>cols(x,y0,bottom-2)>.61);
 for(let x of rails)for(let r of rails){
  const width=r-x;
  if(width<max(8,.045*ww)||width>ww*.32)continue;
  for(let y=top+round(wh*.22);y<=bottom-round(wh*.28);y++){
   const dh=bottom-y,aspect=width*ar*H/(W*dh);
   if(aspect<.26||aspect>2.6)continue;
   const cap=rows(y,x+1,r-1),ll=cols(x,y+1,bottom-2),rr=cols(r,y+1,bottom-2);
   if(min(ll,rr,cap)<.55||cols(x,y-8,y-1)>.52||cols(r,y-8,y-1)>.52)continue;
   const [inside,spread]=middle(x+2,y+2,r-1,bottom-2);
   const [above]=middle(x+2,y-5,r-1,y-1),[before]=middle(x-5,y+2,x-1,bottom-2),[after]=middle(r+2,y+2,r+6,bottom-2);
   const d=above-inside;
   if(abs(d)<16||Math.sign(d)*(before-inside)<12||Math.sign(d)*(after-inside)<12||spread>abs(d)*1.2)continue;
   doors.push({x,y,r,quality:cap+ll+rr+.01*width-.006*spread});
  }
 }
 for(const door of doors.sort((a,b)=>b.quality-a.quality)){
   if(obstacles.length>=4)break;
   if(obstacles.some(o=>door.x<(o.x+o.w)*W&&door.r>o.x*W))continue;
   add(door.x-1,door.y-1,door.r+2,bottom+1,'疑似门洞');
 }
 // Foreground column candidates must cross the rear wall floor line and end
 // below it. Discard repeated window mullions and patterned curtains.
 const ends=[];
 for(let x=4;x<W-4;x++){
   const edge=cols(x,round(top*.61),bottom+10);
   if(edge<.72||cols(x,bottom-2,bottom+10)<.71||cols(x,round(top*.54),top+4)<.56)continue;
   let tip=bottom+10;
   while(tip<H-8&&cols(x,tip-2,tip+4)>.52)tip++;
   if(tip<bottom+13||tip>H-11||cols(x,tip+3,tip+9)>.43)continue;
   if(ends.length&&ends[ends.length-1].x>=x-3){if(edge>ends[ends.length-1].edge)ends.pop();else continue}
   ends.push({x,tip,edge})
 }
 for(let j=0;j<ends.length;j++){
   let {x,tip}=ends[j],r;
   if(x>W*.895){r=W;if(j&&ends[j-1].x>W*.895)continue}
   else if(x<W*.105){if(ends[j+1]?.x<W*.105)continue;r=x;x=0}
   else{
    const pair=ends[j+1];
    if(!pair||pair.x-x<6||pair.x-x>W*.12||abs(pair.tip-tip)>6)continue;
    r=pair.x;tip=max(pair.tip,tip);
   }
   if(r-x<7)continue;
   const [value,spread]=middle(x+2,top,r-1,bottom);
   if(spread>35||value<20||value>240)continue;
   let stride=0;
   for(let q=x+3;q<r-2;q++)if(cols(q,top,bottom)>.63)stride++;
   if(stride>max(3,(r-x)*.23))continue;
   if(x===0||r===W){
    const end=x===0?r:x;
    if(cols(end,top-18,top+3)<.69||tip<bottom+18)continue;
   }
   // A glossy floor may continue the vertical line as a reflection.
   let bestLine=.47,foot=tip;
   for(let y=bottom+11;y<=tip;y++){
     const sc=rows(y,x+2,r-2);
     if(sc>bestLine){bestLine=sc;foot=y}
   }
   add(x-1,0,r+1,foot+2,'疑似立柱');
   if(obstacles.length>=6)break
 }
 // Repeated vertical supports plus a bright area suggest a glazed bay.
 // This is a light-source cue only, not a physical clearance or a doorway.
 function lightBay(from,to){
   if(to-from<22)return false;
   let pale=0,bars=0;
   const offset=round(.12*wh),u=top+offset,v=bottom-offset;
   for(let x=from;x<to;x++){
     if(cols(x,u,v)>.58)bars++;
     for(let y=u;y<v;y++)if(gray[y*W+x]>195)pale++;
   }
   return pale>.115*(to-from)*(v-u)&&bars>.17*(to-from)
 }
 const litL=lightBay(2,left-3),litR=lightBay(right+3,W-2);
 if(litL||litR)features.push((litL&&litR?'两侧':litL?'左侧':'右侧')+'疑似采光窗');
 else{
   const [a]=middle(3,top+3,left-3,bottom-3),[b]=middle(right+3,top+3,W-3,bottom-3);
   if(abs(a-b)>22)features.push(a>b?'左侧较亮':'右侧较亮');
   else features.push('两侧亮度接近');
 }
 if(obstacles.length)features.push('需核查遮挡 '+obstacles.length+' 处');
 const reason=status==='pass'?'识别到正面墙轮廓与延伸线，请核对墙角位置。':'墙面边界不确定，请校正四边后确认，或重拍正面全景。';
 return {status,reason,confidence,wall,features,obstacles}
}
