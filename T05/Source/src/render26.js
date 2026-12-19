// Set 300 ppi in the JFIF header of a freshly rendered JPEG. This changes
// print size, never image dimensions or the user's original camera file.
function jpeg300_26(uri){
  if(!uri.startsWith('data:image/jpeg;base64,'))return uri;
  const n=uri.indexOf(',')+1,pre=atob(uri.slice(n,n+32));
  if(pre.slice(2,11)!=='\xff\xe0\x00\x10JFIF\x00')return uri;
  return uri.slice(0,n)+btoa(pre.slice(0,13)+'\x01\x01\x2c\x01\x2c'+pre.slice(18))+uri.slice(n+32)
}

// Use the same drawing pass for screen, download, HTML, hand-off and print.
// Size the plate from the actual font metrics, including on portrait canvases.
function markImage26(canvas,text,corner='bottom-right'){
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  const font='px "Microsoft YaHei","PingFang SC",sans-serif';
  c.save();
  try{
    c.setTransform(1,0,0,1,0,0);
    c.font='600 100'+font;
    const em=c.measureText(text).width/100+1.34;
    const size=Math.min(Math.max(12,Math.min(w/47,h/29)),w*.92/(em+1.1),h/4);
    c.font='600 '+size+font;
    const pad=.66*size,gap=.65*size,bw=c.measureText(text).width+pad*2,bh=1.84*size;
    const left=corner.endsWith('left')?gap:w-gap-bw,top=corner.startsWith('top')?gap:h-gap-bh;
    c.fillStyle='rgba(15,22,36,.84)';
    c.beginPath();c.roundRect(left,top,bw,bh,size*.3);c.fill();
    c.fillStyle='#fff';c.textAlign='left';c.textBaseline='middle';
    c.fillText(text,left+pad,top+bh*.51,bw-pad*2);
  }finally{c.restore()}
  return canvas
}

// Only needed for proposals saved before per-image provenance was recorded.
function legacyTextures26(s,g){
  return g.seats.positions.length>0||g.items.some(({k})=>
    k===1?g.style!==1&&!/无花|不要花|不放花|不摆花|不放摆件|无摆件|净台|空台|极简|不加装饰/.test(s.brief):
    (k===5||k===2&&g.style!==1)&&!/无摆件|不放摆件|空台|空桌|不放道具|净台/.test(s.brief))
}

// Camera-aligned concept composite. The rear-wall rectangle is a calibration,
// not a metric reconstruction. All quoted volumes come from generate(s).
function paintVenue26(canvas,img,s,g,view={}){

  const W0=img.naturalWidth||img.width,H0=img.naturalHeight||img.height;
  if(!W0||!H0)throw Error('请先加载场地照片。');
  if(!canvas.width||!canvas.height||(canvas.width===300&&canvas.height===150)){
    const q=Math.min(1,4096/Math.max(W0,H0),Math.sqrt(12000000/(W0*H0)));
    canvas.width=Math.round(W0*q);canvas.height=Math.round(H0*q)
  }
  const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
  const make=(w,h)=>{let c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c};
  // Never downscale the artwork to a smaller offscreen buffer for print.
  const smp=Math.max(1,Math.min(2.5,2800/Math.max(canvas.width,canvas.height)));
  const frame=make(canvas.width*smp,canvas.height*smp),W=frame.width,H=frame.height,ctx=frame.getContext('2d',{alpha:false});
  ctx.imageSmoothingQuality='high';
  const wall=view.wall||[.24,.36,.76,.73],L=wall[0]*W,T=wall[1]*H,R=wall[2]*W,B=wall[3]*H;
  if(!Number.isFinite(L+T+R+B)||R<=L||B<=T)throw Error('请重新校准远墙范围。');
  const U=Math.min(H*1.8,W)/1254,px=(R-L)/s.w,pz=(B-T)/s.z;
  const eye=clamp(Number(view.eye)||1.75,.5,s.z*.78),vx=(L+R)*.5,vy=B-eye*pz;
  const near=clamp(Math.min(W/(R-L)*1.10,1+(H-B)*.89/(B-vy)),1.25,6);
  const lens=view.pointStudy?(1-1/near)/s.h:depthLens26(s.h,B/H,vy/H);
  function at(x,y,z=0){const q=1/Math.max(.12,1-lens*y);return [vx+(L+x*px-vx)*q,vy+(B-vy-z*pz)*q]}
  const project=(r,off=0)=>[at(r.x,r.y,off),at(r.x+r.w,r.y,off),at(r.x+r.w,r.y+r.d,off),at(r.x,r.y+r.d,off)];
  const mix=(x,y,k)=>x+(y-x)*k;
  const stops=(r,colors)=>{colors.forEach((v,i)=>r.addColorStop(i/(colors.length-1),v));return r};
  const grad=(a,b,...colors)=>stops(ctx.createLinearGradient(...a,...b),colors);
  const color=(hex,alpha=1)=>'rgba('+[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)).join(',')+','+alpha+')';
  function poly(points,fill,stroke,width){
    ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
    if(fill){ctx.fillStyle=fill;ctx.fill()}
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width||U;ctx.stroke()}
  }
  function line(a,b,stroke,width=U){
    ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()
  }
  function glow(x,y,w,h,tone,alpha=1,mode='screen'){
    if(!(w>0&&h>0))return;
    ctx.save();ctx.translate(x,y);ctx.scale(w,h);ctx.globalCompositeOperation=mode;
    const light=stops(ctx.createRadialGradient(0,0,0,0,0,1),[color(tone,alpha),color(tone,alpha*.48),color(tone,alpha*.13),color(tone,0)]);
    ctx.fillStyle=light;ctx.fillRect(-1,-1,2,2);ctx.restore()
  }
  function shadow(shape,blur,opacity){
    ctx.save();ctx.shadowColor='rgba(18,12,8,'+opacity+')';ctx.shadowBlur=blur;
    ctx.shadowOffsetX=W*2;ctx.translate(-W*2,0);poly(shape,'#080606');ctx.restore()
  }
  let seed=17123;
  const noise=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const grain=make(150,150),gc=grain.getContext('2d'),dust=gc.createImageData(150,150);
  for(let i=0;i<dust.data.length;i+=4){let n=Math.floor(noise()*256);dust.data.set([n,n,n,255],i)}
  gc.putImageData(dust,0,0);
  function fabric(c,w,h,a){
    c.save();c.globalCompositeOperation='soft-light';c.globalAlpha=a;c.fillStyle=c.createPattern(grain,'repeat');c.fillRect(0,0,w,h);c.restore()
  }
  ctx.drawImage(img,0,0,W,H);
  // Sample both walls to orient the occlusion, and sample the floor to
  // estimate the strength of reflected light without changing its texture.
  const probe=make(64,40),pc=probe.getContext('2d');pc.drawImage(img,0,0,64,40);
  const data=pc.getImageData(0,0,64,40).data;
  function luma(x,y){let k=4*(64*y+x);return .3*data[k]+.58*data[k+1]+.12*data[k+2]}
  let east=0,west=0,level=0,detail=0,floor=0;
  for(let j=0;j<40;j++)for(let i=0;i<64;i++){
    let v=luma(i,j);
    if(i<12)west+=v;if(i>=52)east+=v;level+=v;
    if(j>=33){floor+=v;detail+=v*v}
  }
  const sun=(east-west)>0?-1:1;
  const env=clamp(level/(2560*175),.4,1.15);
  const sheen=clamp(Math.sqrt(Math.max(0,detail/448-(floor/448)**2))/42,.16,1);
  const cool=g.style===1,warm=g.style===2;
  const [black,deep,base,bright,ink,beam,metal]=cool?
    ['#01071e','#04123e','#092566','#0b57ed','#dcfcff','#189cff','#89faff']:
    warm?['#381010','#6d1e16','#ac4626','#cd6437','#fff0d9','#f07a38','#ffdfa6']:
    ['#061612','#0a2622','#114238','#267763','#fff4cd','#ffc169','#eed097'];
  const faces=g.items.slice().sort((a,b)=>a.y+a.d-b.y-b.d||a.k-b.k);
  const label=(s.title||'').trim(),title=label.split(/[·｜|]/).pop().trim()||label;
  const pre=label===title?'':label.slice(0,label.lastIndexOf(title)).replace(/[·｜|\s]+$/,'');
  const sans='"Microsoft YaHei","PingFang SC",system-ui,sans-serif';
  const serif='"STZhongsong","Songti SC",SimSun,serif';
  // Texture atlases are embedded in the offline app. Orientation is picked
  // from the camera ray, lighting is sampled from the original room.
  const [chairSheet,decorSheet]=view.textures||[];
  const sprites=new Map();
  const chairCrops=[
    [92,37,258,368],[486,38,281,370],[890,37,305,372],
    [83,439,274,382],[487,444,285,379],[898,439,309,385],
    [84,856,272,374],[473,856,302,374],[894,855,311,388]
  ];
  function sprite(sheet,id,light=1){
    const strength=Math.round(light*20)*5;
    const cacheKey=(sheet===chairSheet?'c':'d')+id+'-'+strength;
    if(sprites.has(cacheKey))return sprites.get(cacheKey);
    const [x,y,w,h]=sheet===chairSheet?chairCrops[id]:[id%3*512,Math.floor(id/3)*512,512,512];
    const tile=make(w,h),tc=tile.getContext('2d');
    if(strength!==100)tc.filter='brightness('+strength+'%)';
    tc.drawImage(sheet,x,y,w,h,0,0,w,h);
    sprites.set(cacheKey,tile);
    return tile
  }
  function prop(index,pos,h,align=.961,mirror=false){
    if(!decorSheet||!h)return;
    const [x,y]=pos,spriteImage=sprite(decorSheet,index);
    glow(x,y,h*.29,h*.055,'#1b1311',.88,'multiply');
    ctx.save();ctx.translate(x,y);ctx.scale(mirror?-1:1,1);
    ctx.drawImage(spriteImage,-h/2,-align*h,h,h);ctx.restore()
  }
  function roomLight(x,y){
    const i=clamp(Math.round(x*63/W),0,63),j=clamp(Math.round(y*39/H),0,39);
    return clamp((luma(i,j)+luma(i,Math.min(39,j+1)))/336,.42,1.4)
  }
  const feet26=[
    [[.105,.977],[.88,.977],[.116,.835],[.86,.835]],
    [[.085,.952],[.71,.97],[.27,.822],[.96,.855]],
    [[.064,.897],[.46,.979],[.57,.814],[.956,.901]],
    [[.078,.974],[.916,.975]],
    [[.052,.949],[.724,.978],[.26,.816],[.956,.85]],
    [[.042,.891],[.425,.98],[.58,.774],[.945,.891]],
    [[.045,.979],[.936,.978]],
    [[.05,.951],[.74,.982],[.304,.819],[.966,.859]],
    [[.051,.865],[.454,.97],[.594,.762],[.948,.878]]
  ];
  function chairImage(r,point,near,mid,width,height,contacts=false){
    const side=mid[0]<vx?1:-1;
    const a=Math.abs(mid[0]-vx)/W;
    const angle=a<.077?0:a<.224?1:2;
    const ratio=height/Math.max(.1,width),dh=height*clamp(1.69/ratio,.82,1.03);
    const w=width*(angle===2?1.22:angle?1.11:1.01);
    const foot=point(.5,.94),cx=foot[0]*.7+mid[0]*.3;
    const l=roomLight(mid[0],mid[1]);
    const jit=Math.sin((r.x*10.21+r.y*22.7)*3.41);
    if(contacts){
      for(const [u,v] of feet26[g.style*3+angle]){
        const x=cx+(u-.5)*side*w,y=foot[1]+dh*(v-.987);
        glow(x+sun*w*.105,y,w*.37,dh*.032,'#271e17',.39,'multiply');
        glow(x,y,w*.115,dh*.017,'#1a120d',.78,'multiply')
      }
      return
    }
    const brightness=clamp(.966+(l-.8)*.20+env*.038+(vx-mid[0])/W*sun*.22+jit*.025,.83,1.15);
    const stamp=sprite(chairSheet,g.style*3+angle,brightness);
    ctx.save();ctx.translate(cx,foot[1]+dh*.013);
    ctx.scale(side,1);ctx.rotate(jit*.009);
    ctx.drawImage(stamp,-w*.5,-dh,w,dh);
    ctx.restore()
  }
  function stageStyling(r){
    if(!decorSheet||r.k!==1||/无花|不要花|不放花|不摆花|不放摆件|无摆件|净台|空台|极简|不加装饰/.test(s.brief))return;
    const y=r.y+r.d*.4;
    const h=Math.min(1.17,r.w*.122)*pz/(1-lens*y);
    if(!cool)for(const dir of [-1,1]){
      const x=r.x+(dir===-1?.076:.924)*r.w;
      prop(warm?2:0,at(x,y,r.h),h,.97,dir===1);
      if(!warm)prop(1,at(x-dir*r.w*.048,y+r.d*.13,r.h),h*.63,.82,dir===1);
    }
  }
  function artwork(r,side=false){
    const k=r.k,narrow=k===3,photo=k===4;
    const X=narrow?540:photo?1250:1700;
    const Y=view.pointStudy?(narrow?1350:photo?800:720):Math.round(clamp(X*r.h*pz/((photo?r.d:r.w)*px),500,1780));
    // Lay out in design units, but rasterize the lettering and curves at
    // the size required by the projected face, even in the close-up sheets.
    const factor=view.pointStudy?clamp(Math.max(W/X,H/Y)*.98,1,3):
      clamp((k===4?r.d:r.w)*px/(1-lens*(r.y+r.d))/X,1,1.6);
    const t=make(X*factor,Y*factor),c=t.getContext('2d');
    c.scale(t.width/X,t.height/Y);
    c.fillStyle=stops(c.createLinearGradient(0,0,X,Y),[deep,base,deep,black]);c.fillRect(0,0,X,Y);
    const spot=(x,y,r,hue,a)=>{
      c.fillStyle=stops(c.createRadialGradient(x,y,0,x,y,r),[color(hue,a),color(hue,a*.35),color(hue,0)]);c.fillRect(0,0,X,Y)
    };
    spot(X*.7,Y*.48,Y*.85,bright,.37);spot(X*.2,Y*.82,Y*.75,black,.7);
    if(cool){spot(X*.68,Y,Y*.64,beam,.6);spot(X*.05,Y*.48,Y*.57,bright,.6)}
    // Lines printed on the fabric. Density remains tied to the overall
    // artwork rather than screen resolution, so side returns share a motif.
    c.save();c.scale(X/1000,Y/500);
    if(warm){
      c.fillStyle=stops(c.createLinearGradient(10,20,900,500),['#8b391f','#b7532f','#914023','#762516']);
      c.fillRect(0,0,1000,500);
      for(const [x,y,rx,ry,t] of [[497,248,498,180,-.22],[330,334,510,265,-.75],[680,276,431,217,-.45]]){
        c.strokeStyle=color('#f7ce9e',.69);c.lineWidth=1.07;c.beginPath();c.ellipse(x,y,rx,ry,t,0,Math.PI*2);c.stroke()
      }
      c.fillStyle='rgba(75,28,13,.11)';
      for(let i=0;i<23;i++){const a=i*11.2;c.fillRect(a+3,-1,.9,502)}
    }else{
      for(let pass=0;pass<(cool?3:2);pass++){
        for(let i=0;i<44;i++){
          const u=i/44;
          c.globalCompositeOperation=cool?'lighter':'source-over';
          const a=(i%6===0?.79:.35)*(.4+.6*Math.sin(Math.PI*u));
          c.strokeStyle=color(cool?(i%5===0?metal:beam):(i%5===0?ink:metal),a);
          c.lineWidth=cool?(i%5===0?1.35:.58):(i%6===0?1.4:.63);
          c.beginPath();
          if(!pass){
            c.moveTo(-30,275+u*178);
            c.bezierCurveTo(280,345+u*180,587,515-u*310,765,275-u*108);
            c.bezierCurveTo(850,193-u*65,970,105-u*116,1080,158-u*162)
          }else if(pass===1){
            c.moveTo(-30,70+u*175);c.bezierCurveTo(95,171-u*140,164,87+u*20,309,-19-u*81);
            c.moveTo(147,551+u*80);c.bezierCurveTo(480,261+u*197,748,405-u*153,1050,201-u*135)
          }else{
            c.moveTo(-70,194+u*161);c.bezierCurveTo(184,557-u*35,484,256+u*202,760,348-u*22);
            c.bezierCurveTo(892,366-u*77,975,450-u*381,1130,18+u*88)
          }
          c.stroke()
        }
      }
      if(cool){
        for(let i=0;i<720;i++){
          c.fillStyle=color(ink,.13+.65*noise());c.beginPath();c.arc(1000*noise(),500*noise(),noise()*.83,0,Math.PI*2);c.fill()
        }
      }
    }
    c.restore();
    function lettering(str,cx,y,max,size,spacing,weight,family,tone){
      const ch=Array.from(str);if(!ch.length)return;
      c.font=weight+' '+size+'px '+family;
      const ws=ch.map(l=>c.measureText(l).width),len=ws.reduce((a,b)=>a+b,0)+spacing*(ws.length-1);
      c.save();c.translate(cx,y);let scale=Math.min(1,max/len);c.scale(scale,scale);
      let at=-len/2;c.fillStyle=tone;c.textBaseline='middle';c.shadowBlur=6;c.shadowColor=color(black,.5);
      ch.forEach((l,i)=>{c.fillText(l,at,0);at+=ws[i]+spacing});c.restore()
    }
    if(narrow){
      c.beginPath();c.moveTo(269,Y*.4);c.lineTo(269,Y*.21);c.moveTo(179,Y*.28);c.lineTo(269,Y*.21);c.lineTo(359,Y*.28);c.lineWidth=10;c.lineJoin='round';c.strokeStyle=ink;c.stroke();
      lettering('会场',270,Y*.53,398,86,19,'500',sans,ink);lettering('EVENT',270,Y*.62,362,32,12,'500',sans,ink)
    }else if(k===2||k===5){
      const word=k===2?'签到处':'展品展示';
      lettering(word,X*.49,Y*.42,X*.69,Math.min(Y*.16,140),28,'500',sans,ink);
      lettering(k===2?'WELCOME':'EXHIBITION',X*.49,Y*.62,X*.65,Math.min(Y*.06,46),24,'500',sans,metal)
    }else{
      const main=Array.from(title);
      const rows=main.length>14?[main.slice(0,Math.ceil(main.length/2)).join(''),main.slice(Math.ceil(main.length/2)).join('')]:[title];
      const cx=X*.5;
      if(pre)lettering(pre,cx,Y*(rows.length>1?.165:.28),X*.58,Math.min(X*.055,Y*.076),12,'500',sans,ink);
      for(let j=0;j<rows.length;j++)lettering(rows[j],cx,Y*(rows.length>1?.32+.15*j:.447),X*.74,Math.min(X*.102,Y*(rows.length>1?.128:.155)),cool?16:23,'500',cool?sans:serif,ink);
      c.fillStyle=metal;c.fillRect(cx-X*.034,Y*.61,X*.068,2.5)
    }
    c.fillStyle=stops(c.createLinearGradient(0,0,0,Y),[color(black,.12),color(black,0),color(black,.03),color(black,.35)]);c.fillRect(0,0,X,Y);
    for(let i=0;i<4;i++)spot((i+.5)*X/4,0,Y*.43,ink,.069*env);
    if(k===0||k===4){
      for(let i=1;i<15;i++){c.fillStyle=color(i%2?ink:black,.014);c.fillRect(i*X/15,0,.005*X,Y)}
    }
    fabric(c,X,Y,.21);return t
  }
  const pieces=new Map();
  for(const r of faces)if(r.k!==1)pieces.set(r,artwork(r));
  // Contact shadow and long, softer occlusion point away from the larger source.
  for(const r of faces){
    const a=project(r),b=project(r,r.h);
    const drop=Math.abs(a[3][1]-b[3][1]),d=Math.max(2*U,drop*.16);
    const cast=a.map(([x,y])=>[x+sun*d*.68,y+d*.32]);
    const polycast=sun>0?[a[0],a[1],cast[1],cast[2],cast[3],a[3]]:[cast[0],a[0],a[1],a[2],cast[2],cast[3]];
    shadow(polycast,d*.98,.54);shadow(a,Math.max(3*U,d*.27),.84);shadow(a,2.4*U,.84);
    if(r.k===0){
      shadow([...b.slice(0,2),a[2],a[3]],drop*.13,.72);
      for(let x of [a[0][0],a[1][0]]){
        glow(x,a[0][1]-drop*.23,drop*.29,drop,beam,cool?.83:.36);
        glow(x,a[0][1],drop*.67,drop*.31,beam,cool?.67:.43);
      }
    }
    if(r.k!==1){
      const y=a[3][1],x=a[3][0],width=a[2][0]-x;
      ctx.save();ctx.beginPath();ctx.rect(0,y,W,drop);ctx.clip();
      ctx.filter='blur('+clamp(drop*(.09-.044*sheen),1,22)+'px)';
      ctx.translate(x,y);ctx.scale(1,-1);ctx.globalAlpha=.08+.36*sheen;ctx.drawImage(pieces.get(r),0,-drop*.82,width,drop*.82);ctx.restore()
    }
  }
  function face(r){
    const a=project(r),b=project(r,r.h),height=a[3][1]-b[3][1],width=a[2][0]-a[3][0];
    const side=r.x+r.w/2>s.w/2;
    const i=side?0:1,j=side?3:2,large=r.k===0||r.k===4,desk=r.k===2||r.k===5;
    const p=b[3],q=a[2],x=p[0],y=p[1];
    if(desk||r.k===3)line(a[3],a[2],color(black,.69),3*U);
    const edge=grad(b[i],a[j],deep,black);
    if((side&&a[i][0]<a[j][0])||(!side&&a[i][0]>a[j][0])){
      poly([b[i],b[j],a[j],a[i]],edge);
      if(r.k===4&&!view.pointStudy){
        const panel=pieces.get(r),w=Math.abs(b[j][0]-b[i][0]),x0=Math.min(b[j][0],b[i][0]);
        // Perspective-correct strip projection onto the long side panel.
        const lo=side?i:j,hi=side?j:i,zLo=(a[lo][1]-b[lo][1]),zHi=(a[hi][1]-b[hi][1]);
        const inv=t=>t*zHi/mix(zLo,zHi,t);
        for(let u=Math.ceil(x0);u<Math.floor(x0+w);u++){
          const h=(u-x0)/w,v=(u+1-x0)/w,top=mix(b[lo][1],b[hi][1],h),bot=mix(a[lo][1],a[hi][1],h);
          ctx.drawImage(panel,inv(h)*panel.width,0,Math.max(.1,(inv(v)-inv(h))*panel.width),panel.height,u,top,1,bot-top)
        }
        line(b[j],a[j],color(metal,.54),U*.81)
      }
      if(desk)line(b[i],b[j],color(ink,.76),1.15*U)
    }
    if(eye>r.h){
      const top=r.k===1?grad(b[0],b[2],'#171c20','#4b5056','#343639'):grad(b[0],b[2],metal,ink,'#b8aea0');
      poly(b,top);
      if(r.k===1){
        ctx.save();ctx.clip();
        for(let v=1;v<r.w;v+=1.2)line(at(r.x+v,r.y,r.h),at(r.x+v,r.y+r.d,r.h),'#0e0e133b',.48*U);
        for(let v=1;v<r.d;v+=1.2)line(at(r.x,r.y+v,r.h),at(r.x+r.w,r.y+v,r.h),'#0e0e134a',.5*U);
        for(let v of [.1,.3,.7,.9])glow(mix(b[0][0],b[1][0],v),b[0][1],width*.14,height*2,beam,cool?.55:.26);
        fabric(ctx,W,H,.31);ctx.restore()
      }
    }
    if(r.k===1){
      poly([p,b[2],q,a[3]],grad(p,q,'#181a20','#2b2c2d','#111319','#272730','#111313'));
      line(p,b[2],color(ink,.29),.96*U);
      line([x,y+height*.82],[q[0],y+height*.82],color(beam,.8),1.2*U);
      glow(x+width*.5,q[1],width*.62,height*1.6,beam,cool?.5:.22);
      for(let v=1.2;v<r.w;v+=1.2)line(at(r.x+v,r.y+r.d,.26),at(r.x+v,r.y+r.d,0),'#07091285',U*.5)
    }else{
      if(r.k===4&&!view.pointStudy){
        poly([p,b[2],q,a[3]],grad(p,b[2],deep,black));
        line(p,a[3],color(ink,.3),U*.8)
      }else{
        ctx.drawImage(pieces.get(r),x,y,width,height);
        if(large){
          const glowX=x+(sun>0?.09:.91)*width;
          ctx.save();ctx.beginPath();ctx.rect(x,y,width,height);ctx.clip();
          glow(glowX,y+height*.39,width*.46,height*1.1,ink,.115*env);ctx.restore();
          line(p,b[2],color(ink,.28),.81*U);
          for(let pos of [.05,.24,.76,.95]){
            const u=x+pos*width,lightY=q[1]-(g.items.some(z=>z.k===1)?height*.078:2*U);
            glow(u,lightY,width*.21,height*.51,beam,cool?.62:.37);
          }
        }else{
          if(desk){
            ctx.save();ctx.beginPath();ctx.rect(x,y,width,height);ctx.clip();
            ctx.fillStyle=grad(p,b[2],color(ink,.11),color(ink,.035),color(black,.05),color(ink,.018),color(black,.21));ctx.fillRect(x,y,width,height);
            for(let pos of [.20,.80]){const seam=x+width*pos;line([seam,y],[seam,q[1]],color(black,.25),.78*U);line([seam+U,y],[seam+U,q[1]],color(ink,.23),.48*U)}
            const d=height*.028;ctx.fillStyle=grad(p,[x,y+d*2],color('#0d0605',.6),color(black,0));ctx.fillRect(x,y,width,d*2);ctx.restore();
            line([x-width*.008,y-d/2],[x+width*1.008,y-d/2],grad(p,b[2],'#f5efe6','#bdb5a9','#f0ebe5','#898780'),d)
          }
          line(p,b[2],ink,U);line(p,a[3],color(metal,.57),.7*U);
          let t=q[1]-height*(desk?.064:.039);
          ctx.fillStyle=grad([x,t],q,deep,'#111216');ctx.fillRect(x,t,width,q[1]-t);
          line([x,t],[q[0],t],metal,1.05*U);glow(x+width*.48,t,width*.74,height*.24,beam,.3);
          if(r.k===3){
            line([x-width*.045,q[1]],[x+width*1.045,q[1]],'#19181d',4*U);
            line([x-width*.045,q[1]-1.6*U],[x+width*1.045,q[1]-1.6*U],'#9e9b94',U);
            line([x+1.32*U,y],[x+1.32*U,t],color(ink,.29),1.8*U)
          }
        }
      }
    }
  }
  // Counter objects share the same camera as the carpentry. Their sizes are
  // visual cues only; omit for an empty desk or a bare-stage request.
  function accents(r){
    if(![2,5].includes(r.k)||/无摆件|不放摆件|空台|空桌|不放道具|净台/.test(s.brief))return;
    const pos=(x,y,z=0)=>at(r.x+x*r.w,r.y+y*r.d,r.h+z);
    const white='#f4eee2';
    function block(x,y,w,d,h,top,front,edge){
      const a=pos(x,y),l=pos(x,y+d),b=pos(x+w,y+d),c=pos(x+w,y);
      const A=pos(x,y,h),L=pos(x,y+d,h),B=pos(x+w,y+d,h),C=pos(x+w,y,h);
      // Use the projected top edge to anchor the front face.
      shadow([a,c,b,l],2*U,.76);
      poly([A,C,B,L],top);
      poly([L,B,b,l],grad(L,b,front,edge,front));
      if(a[0]<l[0])poly([A,L,l,a],edge);
      if(c[0]>b[0])poly([C,B,b,c],edge);
      line(L,B,color(white,.8),.47*U);
      return [L,B,b,l]
    }
    if(r.k===2){
      if(decorSheet&&!cool){
        const size=(pos(.69,.58)[1]-pos(.69,.58,.55)[1]);
        prop(warm?2:1,pos(.8,.48),size,warm?.97:.82)
      }
      // Tent card, laptop in a dark metal finish, and stacked brochures.
      const [l,b,d,a]=block(.165,.295,.145,.066,.22,'#a7a397','#353642','#1a1c1d');
      poly([pos(.158,.37,.216),pos(.32,.37,.216),pos(.326,.47,.012),pos(.15,.47,.012)],
        grad(l,d,'#928f8a','#4c4c4c','#726d64'));
      line(pos(.148,.47,.016),pos(.333,.47,.016),'#23211f',2*U);
      line(pos(.16,.47,.007),pos(.33,.47,.007),'#ddd7c7',U*.5);
      glow(mix(l[0],d[0],.5),mix(l[1],d[1],.53),(d[0]-l[0])*.13,(d[1]-l[1])*.1,white,.38);
      for(let i=0;i<2;i++){
        const v=.41+i*.115;
        const [m,n,o,p]=block(v,.54,.092,.275,.04+i*.012,white,'#e7e2d3','#756c61');
        line(m,n,metal,.5*U)
      }
      if(decorSheet&&!cool)return;
      const [m,n,o,p]=block(.77,.39,.113,.09,.178,metal,white,'#bba88c');
      poly([pos(.77,.47,.174),pos(.883,.47,.174),pos(.883,.61,.002),pos(.77,.61,.002)],grad(m,o,white,'#e0d2b6'));
      for(let i=0;i<3;i++)line(pos(.798,.57,.11-i*.024),pos(.855-i*.007,.57,.11-i*.024),color(black,i?.4:.78),U*(i?.45:.8));
    }else{
      if(decorSheet){
        const size=(pos(.5,.5)[1]-pos(.5,.5,.84)[1]);
        prop(cool?3:warm?4:0,pos(.5,.5),size,warm?.872:.95);return
      }
      // Small finish samples on a display plinth.
      for(let i=0;i<3;i++){
        const x=.1+i*.235,y=.38+(i===1?-.09:.035),h=[.28,.53,.37][i];
        const [m,n,o,p]=block(x,y,.215,.23,h,[white,metal,base][i],['#aaa4a1','#d0b28b',base][i],['#ebe4d9','#fff8e4',deep][i]);
        line(m,p,color(white,.62),U*.7);
        for(let j=0;j<17;j++){
          const t=(.5+j)/17;
          line([mix(m[0],n[0],t),m[1]],[mix(p[0],o[0],t),p[1]],color(j%2?white:black,.07),U*.64);
        }
      }
    }
  }
  function wash(r){
    if(r.k!==0)return;
    const A=project(r),F=project(r,r.h),left=F[3][0],width=F[2][0]-left;
    const top=F[3][1],h=A[3][1]-top;
    ctx.save();ctx.beginPath();ctx.rect(left,top,width,h);ctx.clip();
    for(const t of [.075,.265,.50,.735,.925]){
      const xx=left+t*width;
      glow(xx,top+h*.022,h*.31,h*.48,ink,(t===.50?.11:.19)*env);
      glow(xx,top+h*.993,h*.145,h*.42,beam,cool?.76:.61);
      glow(xx,top+h*.985,h*.15,h*.06,ink,.7);
    }
    // Slight falloff from the side away from the stronger window.
    ctx.fillStyle=grad([left,top],[left+width,top],...((sun===1)?[color(ink,.09),color(base,0),color(black,.24)]:[color(black,.24),color(base,0),color(ink,.09)]));
    ctx.fillRect(left,top,width,h);ctx.restore()
  }

  // Every chair shares its footprint with the floor plan and axonometric view.
  // The renderer only projects that list; no photo-specific truncation or reflow.
  const entities=faces.map(r=>({d:r.y+r.d,paint:()=>{face(r);wash(r);accents(r);stageStyling(r)}}));
  const seats=view.seats===false?[]:g.seats?.positions||[];
  for(const r of seats){
    const point=(u,v,z=0)=>at(r.x+u*r.w,r.y+v*r.d,z);
    const near=point(.5,1),far=point(.5,0),mid=point(.5,.5);
    const width=point(1,1)[0]-point(0,1)[0],height=near[1]-point(.5,1,.92)[1];
    const detail=width>=12&&height>=13;
    glow(mid[0]+sun*width*.18,mid[1],width*1.06,Math.max(1,(near[1]-far[1])*.91+height*.09),'#191716',.51,'multiply');
    glow(mid[0]+sun*width*.41,mid[1],width*1.24,Math.max(1,height*.13),'#30211c',.22,'multiply');
    if(chairSheet)chairImage(r,point,near,mid,width,height,true);
    else for(const u of [.11,.89])for(const v of [.12,.91]){
      const f=point(u,v);glow(f[0],f[1],width*.17,height*.025,'#130f0c',.78,'multiply')
    }
    if(chairSheet&&sheen>.31&&height>18){
      ctx.save();ctx.translate(mid[0],near[1]);ctx.scale(1,-1);ctx.globalAlpha=.058*sheen;
      ctx.drawImage(sprite(chairSheet,g.style*3),-width*.5,-height*.73,width,height*.73);ctx.restore()
    }
    entities.push({d:r.y+r.d,edge:Math.abs(near[0]-vx),paint:()=>{
      if(chairSheet){chairImage(r,point,near,mid,width,height);return}
      // Four tapered legs, kick rail and seat pan respect camera perspective.
      const metalTone=cool?'#56616c':'#735940',spec=cool?'#d8ecf8':'#f7dcb0';
      const dark=cool?'#282b32':'#352820';
      function leg(u,v,offX,offY,back){
        const a=point(u,v,.414),f=point(u+offX,v+offY);
        const w=Math.max(.65,width*.029);
        poly([[f[0]-w*.63,f[1]],[a[0]-w,a[1]],[a[0]+w,a[1]],[f[0]+w*.63,f[1]]],
          detail?grad(a,f,dark,metalTone,dark):dark);
        if(detail){
          const dx=-sun*w*.5;
          line([a[0]+dx,mix(a[1],f[1],.08)],[f[0]+dx*.68,mix(a[1],f[1],.96)],
            color(spec,back?.72:.34),Math.max(.4,w*.46));
          glow(f[0],f[1],width*.12,height*.018,'#110f12',.92,'multiply')
        }
      }
      for(const sign of [-1,1])leg(.5+.37*sign,.17,.068*sign,-.12,false);
      for(const sign of [-1,1])leg(.5+.37*sign,.83,.068*sign,.12,true);
      const left=point(.076,.9,.384),right=point(.924,.9,.384);
      line(left,right,dark,Math.max(.85,height*.044));
      if(detail)line(left,right,metalTone,height*.014);
      const top=[point(.06,.035,.47),point(.94,.035,.47),point(.975,.916,.47),point(.025,.916,.47)];
      const front=[point(.025,.916,.4),point(.975,.916,.4)];
      const i=mid[0]>vx?0:1,j=3-i;
      poly([top[i],top[j],front[i],point(i?.94:.06,.035,.4)],'#9b8a76');
      poly(top,detail?grad(top[0],top[3],'#fff3de','#d6c6ae','#99826b'):'#e0d0bc');
      poly([top[3],top[2],front[1],front[0]],detail?grad(top[3],front[0],'#f5eadb','#c4b39e','#766853'):'#bca793');
      for(const u of [.158,.842]){
        const a=point(u,.92,.415),b=point(u,.976,.62);
        line(a,b,dark,Math.max(.76,width*.048));
        if(detail)line(a,b,spec,width*.016)
      }
      // The softly radiused, piped back is lit from the brighter window.
      const origin=point(.5,1,.92),baseY=point(.5,.97,.514)[1];
      const w=width*.979,h=baseY-origin[1],x=origin[0]-w*.5,y=origin[1];
      const radius=Math.min(w*.15,h*.19);
      ctx.save();ctx.beginPath();ctx.roundRect(x,y,w,h,[radius,radius,radius*.58,radius*.58]);
      const from=[x+(sun===1?0:w),y],to=[x+(sun===1?w:0),y];
      ctx.fillStyle=detail?grad(from,to,...(cool?
        ['#a0a4ac','#f7f5ed','#e4e2dc','#d2d1ce','#b4b8c0','#788291']:
        ['#b39e87','#fff8e9','#eadfcd','#e0d1bc','#c9b79f','#93816d'])):'#e1d5c4';
      ctx.fill();ctx.strokeStyle=color(dark,.63);ctx.lineWidth=Math.max(.54,width*.017);ctx.stroke();
      if(detail){
        ctx.clip();
        ctx.fillStyle=grad([x,y],[x,baseY],color('#fffaf0',.64),color(ink,.066),color(dark,.05),color(dark,.10),color(dark,.44));
        ctx.fillRect(x,y,w,h);
        ctx.fillStyle=color('#180e15',clamp(.34-env*.29+(mid[0]/W-.5)*sun*.10,0,.27));
        ctx.fillRect(x,y,w,h);
        ctx.beginPath();ctx.roundRect(x+w*.049,y+h*.045,w*.902,h*.894,radius*.78);
        ctx.strokeStyle=color(dark,.24);ctx.lineWidth=width*.012;ctx.stroke();
        line([x+radius,y+h*.016],[x+w-radius,y+h*.016],color('#fff9e7',.92),Math.max(.7,h*.044));
      }
      ctx.restore();
    }})
  }
  for(const e of entities.sort((a,b)=>a.d-b.d||(b.edge||0)-(a.edge||0)))e.paint();
  // Copy protected architecture back from the original at native resolution.
  const dest=canvas.getContext('2d');
  dest.imageSmoothingQuality='high';dest.drawImage(frame,0,0,canvas.width,canvas.height);
  frame.width=frame.height=1;
  for(const c of [...pieces.values(),...sprites.values()])c.width=c.height=1;
  for(let m of view.masks||[]){
    if(![m.x,m.y,m.w,m.h].every(Number.isFinite)||m.w<=0||m.h<=0)continue;
    dest.save();dest.beginPath();dest.rect(Math.floor(m.x*canvas.width),Math.floor(m.y*canvas.height),Math.ceil(m.w*canvas.width)+1,Math.ceil(m.h*canvas.height)+1);
    dest.clip();dest.drawImage(img,0,0,canvas.width,canvas.height);dest.restore()
  }
  // Loading the atlas alone is not use. Only painted chairs/props populate it.
  const hasTextures=sprites.size>0;
  if(view.pointStudy){
    // A light imprint in the margin avoids a high-contrast rectangle in
    // the local difference detector. The full photograph is never passed here.
    const font=Math.max(13,Math.round(Math.max(canvas.width,canvas.height)/49));
    dest.save();dest.font='500 '+font+'px '+sans;dest.textAlign='right';
    dest.fillStyle='#424650';dest.fillText(hasTextures?'点位示意 · 含 AI 生成素材':'点位示意',canvas.width-font,canvas.height-font*.72);
    dest.restore();return canvas
  }
  const provenance=view.aiSource?'AI 生成底图':hasTextures?'含 AI 生成素材':'';
  return markImage26(canvas,provenance?provenance+' · 布置效果示意':'布置效果示意｜非现场实景')
}

// Reposition unanchored objects on a centimetre grid. The centre of projection
// and distance law must stay in sync with paintVenue26. Items are the same
// objects held by the placement pass, so plan, renderer and invoice agree.
// Calibrate depth from visible floor, not horizontal framing. The rear
// corners of the room can be outside the crop, as in a real camera.
function depthLens26(depth,bottom,horizon){
  const foreground=Math.min(4.4,Math.max(1.12,1+.96*(1-bottom)/Math.max(.01,bottom-horizon)));
  return (1-1/foreground)/depth;
}
function camera26(s){
  const view=s.view||{},wall=view.wall||[.24,.36,.76,.73];
  const [L,T,R,B]=wall,clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
  if(!Number.isFinite(L+T+R+B)||R<=L||B<=T)return null;
  const masks=(view.masks||[]).filter(m=>m&&m.w>0&&m.h>0&&[m.x,m.y,m.w,m.h].every(Number.isFinite));
  const vx=(L+R)/2,px=(R-L)/s.w,pz=(B-T)/s.z,vy=B-clamp(Number(view.eye)||1.75,.5,s.z*.78)*pz;
  const lens=depthLens26(s.h,B,vy);
  function projection(r,x){
    const q0=1/Math.max(.12,1-r.y*lens),q1=1/Math.max(.12,1-(r.y+r.d)*lens);
    const left=L+x*px-vx,right=left+r.w*px,top=B-vy-r.h*pz;
    const x0=vx+Math.min(q0*left,q1*left),x1=vx+Math.max(q0*right,q1*right);
    const y0=vy+Math.min(q0*top,q1*top),y1=vy+(B-vy)*q1;
    return {x:x0,y:y0,w:x1-x0,h:y1-y0}
  }
  function visible(p,pad){
    return p.x>=pad&&p.y>=0&&p.x+p.w<=1-pad&&p.y+p.h<=1&&
      !masks.some(m=>p.x+p.w+pad>m.x&&p.x<m.x+m.w+pad&&p.y+p.h>m.y&&p.y<m.y+m.h);
  }
  return {visible,projection}
}
function clearView26(s,a,reserved){
  const camera=camera26(s);
  if(!camera)return ['请重新校准照片中的远墙。'];
  const {visible,projection}=camera;
  function locate(r){
    const actual=projection(r,r.x);
    if(visible(actual,0))return false;
    const other=reserved.filter(o=>o!==r),start=Math.round(r.x*100),last=Math.floor((s.w-r.w-.19)*100+1e-7);
    if(r.y<.19-1e-8||r.y+r.d>s.h-.19+1e-8)return false;
    for(let i=1;i<=last;i++){
      for(let idx of [start-i,start+i]){
        if(idx<19||idx>last)continue;
        const x=idx/100;
        if(!visible(projection(r,x),.004))continue;
        if(other.some(o=>x+r.w+.19>o.x+1e-8&&o.x+o.w+.19>x+1e-8&&r.y+r.d+.19>o.y+1e-8&&o.y+o.d+.19>r.y+1e-8))continue;
        r.x=x;return true
      }
    }
    return false
  }
  // Leave visual space between the board and the sign, and keep the reception
  // at the side of the frame. Only accept physically usable floor positions.
  const fixed=a.filter(o=>o.k<2).map(o=>projection(o,o.x));
  for(const [k,targetSide,targetDepth] of [[2,.019,.768],[4,.887,.38],[3,.976,.803],[5,.264,.39]]){
    const r=a.find(o=>o.k===k);
    if(!r)continue;
    const other=reserved.filter(o=>o!==r),left=k===2||k===5;
    const clamp=x=>Math.max(.2,Math.min(s.w-r.w-.2,x));
    let best=null;
    for(let step=0;step<=32;step++){
      const y=Math.round(s.h*(.12+.024*step)*100)/100;
      if(y+r.d>s.h-.19||(k===2&&y<s.h*.57)||(k===4&&y>s.h*.56)||(k===5&&y>s.h*.55))continue;
      const obj={...r,y},end=s.w-r.w-.2;
      const side=p=>k===2?p.x:p.x+p.w;
      const s0=side(projection(obj,.2)),s1=side(projection(obj,end));
      for(let j=0;j<=70;j++){
        const x=Math.round(100*clamp(.2+(end-.2)*(targetSide+(left?1:-1)*.005*j-s0)/(s1-s0)))/100;
        if(!Number.isFinite(x)||(left?x+r.w>s.w*.48:x<s.w*.52))continue;
        const p=projection(obj,x);
        if(!visible(p,.012))continue;
        if(other.some(o=>x+r.w+.19>o.x+1e-8&&o.x+o.w+.19>x+1e-8&&y+r.d+.19>o.y+1e-8&&o.y+o.d+.19>y+1e-8))continue;
        const overlap=fixed.reduce((sum,f)=>sum+Math.max(0,Math.min(p.x+p.w,f.x+f.w)-Math.max(p.x,f.x)+.019),0);
        const score=5*Math.abs(side(p)-targetSide)+Math.abs(y/s.h-targetDepth)*.72+overlap*40
          +(k===2?Math.abs(p.w-.174)*3:k===4?Math.max(0,.078-p.w)*3:0);
        if(!best||score<best.score)best={x,y,score};
        if(!overlap)break
      }
    }
    if(best){r.x=best.x;r.y=best.y}
    fixed.push(projection(r,r.x))
  }
  // Only the free-standing elements can move here. Recheck any blocked
  // position after a neighbour moves to keep subsequent calls idempotent.
  const free=[3,2,5,4].map(k=>a.find(r=>r.k===k)).filter(Boolean);
  for(let n=0;n<free.length;n++)if(!free.reduce((m,r)=>locate(r)||m,false))break;
  const blocked=free.filter(r=>!visible(projection(r,r.x),0));
  return blocked.length?[blocked.map(r=>r.name).join('、')+'无法在当前视角完整显示，请复核保护区、拍摄范围或点位。']:[]
}
