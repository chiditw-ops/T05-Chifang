'use strict';
const stock=[['主背景','绷布软膜',168],['舞台','模块地台',165],['签到台','木作饰面',360],['导视牌','双面板',210],['打卡墙','写真背板',108],['展示台','覆膜展台',280]];
const themes=[['113E36','247264','F0D595','松石与香槟'],['152964','3459BA','A6F2FF','海蓝与冰川'],['752925','BA4731','FFD79E','陶土与杏金']];
function blank26(){return {...defaults26(),title:'',w:'',h:'',z:'',n:'',brief:'',theme:'auto',prices:stock.map(x=>x[2]),tax:6}}
const round=v=>Math.round((v+1e-9)*100)/100,coin=v=>'¥'+(v/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});

const seatSettings26={seatSpacing:'wide',rowPitch:1.5,chairGap:.32,aisleWidth:2};
const seatBudget26={rounds:1,chairSource:'own',chairPrice:0};
const defaults26=()=>({entry:'auto',obstacle:'auto',choices:stock.map(()=> 'auto'),comment:'',bounds:[0,0,1,1],seatMode:'auto',seatCount:0,...seatSettings26,...seatBudget26});
function attached26(s){
 const copies=copies26.get(s);
 return {plan:s.plan,photo:copies?.photo||s.photo,after:copies?.marked&&s.shot===copies.local?copies.marked:s.shot}
}
function wishes26(s){
 const brief=s.brief.replace(/\s/g,''),chunks=brief.split(/[，。；！,;!。\n]/);
 const wants=[/主背景|背板|背景墙|背景板/,/舞台|地台|台子/,/签到|接待台|登记/,/导视|指引牌|指示牌/,/打卡|合影|拍照墙/,/展示|展台|展品|展览|展会|市集|产品|展销|展位|展陈/];
 const no=/(?:不(?:要|需(?:要)?|用|设(?:置)?|含|搭(?:建)?|做|安排|放(?:置)?|设立)|取消|去掉|删除|移除|省去|免设|无需|无(?!障碍)|排除|禁止|避免)/;
 const positive=/^(?:但|改为|只要|只需|保留|另(?:设|加)|并设|并加|需要|要|增加|设置|搭建|布置|安排|配备|安装)/;
 const only=chunks.find(t=>/^(?:仅(?:设|保留|要|有|需)?|只要|只设|只保留|只需)/.test(t));
 const flags=wants.map((re,i)=>{
  const override=s.choices?.[i];
  if(override&&override!=='auto')return override==='yes';
  let include=only?false:i!==5;
  for(let segment of chunks){
   let neg=false;
   for(let t of segment.split(/(?:、|和|及|与|或|以及|同时|并且|(?=但|改为|保留|另设|增加))/)){
    if(positive.test(t))neg=false;
    const idx=t.search(re);if(idx<0){if(no.test(t))neg=true;continue}
    const before=t.slice(0,idx),after=t.slice(idx+t.match(re)[0].length);
    if(no.test(before)||/^(?:取消|删除|不要|免设|不设|去掉|不用|无需)/.test(after))neg=true;
    if(only&&!re.test(only)&&!neg)continue;
    include=!neg
   }
  }
  return include
 });
 const entry=s.entry&&s.entry!=='auto'?s.entry:/入口.{0,4}(左|西)|[左西]侧.{0,4}入口/.test(brief)?'left':/入口.{0,4}(右|东)|[右东]侧.{0,4}入口/.test(brief)?'right':'bottom';
 const blocks=[],mode=s.obstacle||'auto';
 if(mode==='manual'){
  const [x,y,w,d]=s.bounds;
  if(x+w>s.w+1e-8||y+d>s.h+1e-8)throw Error('禁布区超出场地范围，请核对左上角坐标和尺寸。');
  blocks.push({x,y,w,d,name:'手动禁布区'})
 }
 if(mode==='center'||mode==='auto'&&/(中央|中间|中心|正中).{0,5}(柱|立柱|承重柱)|(柱|立柱).{0,5}(中央|中间|中心|正中)/.test(brief)&&!/(?:无|没有|不设).{0,3}柱/.test(brief))blocks.push({x:round((s.w-1)/2),y:round((s.h-1)/2),w:1,d:1,name:'中央立柱预留'});
 // Bottom-plan restrictions are mandatory and independent of any additional manual exclusion.
 if(s.plan)planRegions26(s.red).forEach(([left,top,right,bottom],i)=>{
  const x=Math.floor(left*s.w*100+1e-8)/100,y=Math.floor(top*s.h*100+1e-8)/100;
  blocks.push({x,y,w:round(Math.ceil(right*s.w*100-1e-8)/100-x),d:round(Math.ceil(bottom*s.h*100-1e-8)/100-y),name:'底图红色标记 '+(i+1)})
 });
 if(s.photo&&s.view){
  for(const rect of reserves26(s))blocks.push(rect)
 }
 return {flags,entry,blocks}
}
function overlaps26(a,b,gap=0){return a.x+a.w+gap>b.x+1e-8&&b.x+b.w+gap>a.x+1e-8&&a.y+a.d+gap>b.y+1e-8&&b.y+b.d+gap>a.y+1e-8}
// A stand-up reception may still request a small seated section. An explicit
// number or the UI override takes precedence over the event category.
function requested26(s){
 if(s.seatMode==='none')return 0;
 if(s.seatMode==='fixed')return s.seatCount;
 const text=s.brief.normalize('NFKC').replace(/\s/g,'');
 const negative=/(?:不(?:要|需(?:要)?|用|设(?:置)?|安排|提供|摆(?:放)?|排|放|配|留|加|布置)|无(?:需)?|撤掉|取消|去掉|移除|不设立)(?:任何|所有|全部|观众|来宾|固定|现场|摆放|安排|设置|提供|预留|设|排)?(?:座(?:椅|位|席)?|席位|椅子?|坐席|凳子?)|(?:座椅|座位|椅子|坐席|席位)(?:为?零|不要|不设|取消|全部撤掉|无需安排)/;
 if(negative.test(text))return 0;
 const count=text.match(/(\d{1,5})(?:个|只|把|张|位)?(?:座位|座椅|席位|坐席|椅子|座席|席(?!位以外)|座(?!楼|大厦))/)||text.match(/(?:座位|座椅|坐席|席位|座席)(?:数量|数|共|为|需要|安排|设置|留|[:=]){0,3}(\d{1,5})(?!\d)/);
 if(count)return +count[1];
 if(/座位|入座|就座|落座|坐席|排座|座椅|椅子|坐下|席位|座席|观众席|不要站|不站立/.test(text))return s.n;
 return /站立|站席|立席|全站|站票|站式|酒会|仅走动/.test(text)?0:s.n
}
function seatPlan26(s,items,blocks,door,entry){
 const totalSeats=requested26(s),positions=[];
 if(!Number.isInteger(totalSeats)||totalSeats<0||totalSeats>5000)throw Error('座位数应在 1 至 5000 之间。如不需要座椅，请选「仅站席」。');
 const target=Math.ceil(totalSeats/(s.rounds??1));
 if(!target)return {positions,target,rows:0,left:0,right:0};
 const camera=s.photo&&s.view?camera26(s):null;
 const avoid=[...items,...blocks,door];
 // A clear floor footprint can still be hidden behind the check-in desk
 // or sign in the photograph. Keep the projected chairs clear of both.
 const foreground=camera?items.filter(r=>r.k===2||r.k===3).map(r=>camera.projection(r,r.x)):[];
 function hiddenByCamera(chair){
  if(!camera)return false;
  const p=camera.projection(chair,chair.x);
  if(!camera.visible(p,.001))return true;
  return foreground.some(m=>p.x+p.w+.016>m.x&&p.x<m.x+m.w+.016&&p.y+p.h>m.y-.008&&p.y<m.y+m.h+.008);
 }
 // Keep an aisle centred on the bottom entrance, or a lateral access
 // passage at a side entrance. Reserve a transverse gap in long rows.
 const center=s.w/2;
 if(entry!=='bottom')avoid.push({x:entry==='left'?0:center,y:round(door.y+.4),w:center,d:1.2});
 const start=Math.max(.1,...items.filter(r=>r.k<=1).map(r=>r.y+r.d))+1.3;
 const end=s.h-1.65-.52,depth=round(end-start);
 const mode=s.seatSpacing||'wide';
 const custom=mode==='manual';
 const [pitch,gap,aisle]=custom?[s.rowPitch,s.chairGap,s.aisleWidth]:mode==='standard'?[1.2,.18,1.8]:[1.5,.32,2];
 if(![pitch,gap,aisle].every(Number.isFinite)||pitch<1||pitch>3||gap<.08||gap>1.2||aisle<1.2||aisle>4)throw Error('请核对座椅的排距、椅间净距和中间过道宽度。');
 const empty={positions,target,rows:0,left:0,right:0};
 if(depth<0)return empty;
 // Lay out a grid over the usable depth, not from the stage until the
 // headcount is reached. A transverse passage separates long sections.
 function candidate(aim,clearance,full=false){
  const cross=n=>Math.floor(Math.max(0,n-1)/10)*1.05;
  const maxRows=full?Math.max(1,Math.ceil(depth/aim)+1):Math.max(1,Math.floor(target/4));
  let count=1;
  while(count<maxRows&&count*aim+cross(count+1)<=depth+1e-7)count++;
  if(!custom&&count<maxRows&&(depth-cross(count+1))/count>=Math.max(1.04,aim*.91))count++;
  const actual=custom||count===1?aim:Math.min(aim*1.28,(depth-cross(count))/(count-1));
  const y0=start+Math.max(0,depth-actual*(count-1)-cross(count))*(count===1?.34:.5);
  const rows=[],balanced=[],contiguous=[],connected=[];
  for(let i=0;i<count;i++){
   const y=round(y0+actual*i+cross(i+1)),row=[],pairs=[],section=[],banks=[],blocked=new Set();
   let continuous=true;
   for(let j=0;;j++){
    const offset=aisle/2+(.52+clearance)*j+1.05*Math.floor(j/11);
    if(offset+.52>center-.9+1e-8)break;
    const before=row.length;
    for(const side of [-1,1]){
     const x=round(center+(side===1?offset:-offset-.52));
     const chair={x,y,w:.52,d:.52,h:.92};
     if(avoid.some(o=>overlaps26(o,chair,o.k===2?.55:.24))||hiddenByCamera(chair)){
      blocked.add(side);continue;
     }
     if(!blocked.has(side))banks.push(chair);
     row.push(chair);
    }
    if(row.length-before===2){
     pairs.push(...row.slice(-2));
     if(continuous)section.push(...row.slice(-2));
    }else continuous=false;
   }
   if(row.length)rows.push(row);
   if(pairs.length)balanced.push(pairs);
   if(section.length)contiguous.push(section);
   if(banks.length)connected.push(banks);
  }
  return {groups:[contiguous,connected,balanced,rows],actual,clearance}
 }
 // Try a small range of comfortable pitches before abandoning symmetry.
 // An operator's explicit dimensions are never tightened to force a fit.
 const trials=custom?[[pitch,gap]]:mode==='standard'?[[pitch,gap],[1.1,.15]]:[[pitch,gap],[1.42,.32],[1.34,.32],[1.34,.30],[1.30,.26]];
 let chosen=null;
 for(const trial of trials){
  const {groups,actual,clearance}=candidate(...trial);
  for(const [rank,rows] of groups.entries()){
   const total=Math.min(target,rows.reduce((n,r)=>n+r.length,0));
   // Prefer uniform banks when the headcount divides evenly. Equal-length
   // rows avoid isolated seats at either end of the room.
   const uniform=!!rows.length&&total===target&&target%(2*rows.length)===0&&rows.every(row=>row.length>=target/rows.length);
   if(!chosen||total>chosen.total||total===chosen.total&&(rank<chosen.rank||rank===chosen.rank&&uniform&&!chosen.uniform))chosen={rows,actual,clearance,total,rank,uniform};
  }
  if(chosen.rank===0&&chosen.total===target&&chosen.uniform)break;
 }
 // A partly blocked hall may need narrower banks and more rows than the
 // aesthetic four-seats-per-row heuristic allows. Check full depth first.
 if(chosen.total<target)for(const trial of trials){
  const {groups,actual,clearance}=candidate(...trial,true);
  for(const [rank,rows] of groups.entries()){
   const total=Math.min(target,rows.reduce((n,r)=>n+r.length,0));
   if(total>chosen.total||total===chosen.total&&rank<chosen.rank)chosen={rows,actual,clearance,total,rank}
  }
  if(chosen.total===target&&chosen.rank===0)break
 }
 const {rows,actual,clearance,total}=chosen;
 if(!total)return empty;
 // Allocate one pair to each successive row before widening the rows.
 // This keeps both end rows populated even with an odd headcount.
 const amounts=rows.map(()=>0);
 let remain=total;
 while(remain>0){
  for(let i=0;i<rows.length&&remain;i++){
   const add=Math.min(2,remain,rows[i].length-amounts[i]);
   amounts[i]+=add;remain-=add;
  }
 }
 for(let i=0;i<rows.length;i++)positions.push(...rows[i].slice(0,amounts[i]));
 const left=positions.filter(r=>r.x<center).length;
 return {positions,target,rows:amounts.filter(Boolean).length,left,right:positions.length-left,pitch:round(actual),gap:clearance,aisle}
}
function spacingText26(q){
 return q.positions.length?[q.rows>1?'排距约 '+q.pitch+' m':'','椅间净距 '+q.gap+' m','中央过道 '+q.aisle+' m'].filter(Boolean).join(' · '):''
}
function seatText26({target,positions,rows,left,right}){
 if(target===0)return '仅站席，未排座椅';
 const n=positions.length;
 return '实排 '+n+' 席 / 需求 '+target+' 席'+(n?'　共 '+rows+' 排，左区 '+left+' 席、右区 '+right+' 席':'')
}
function seatInstruction26(seats){
 return seats.target?'按图摆放面向场地前方的成排座椅，保留中央通道。'+seatText26(seats)+'。'+spacingText26(seats)+'。按实排数呈现，勿额外增加。':'仅安排站席，不放座椅。'
}
// Count overlapping manual, photo and plan exclusions only once.
function excludedArea26(blocks){
 const xs=[...new Set(blocks.flatMap(r=>[r.x,r.x+r.w]))].sort((a,b)=>a-b);
 let occupied=0;
 for(let i=1;i<xs.length;i++){
  const x=xs[i-1],width=xs[i]-x;
  const active=blocks.filter(r=>r.x<=x&&r.x+r.w>x).sort((a,b)=>a.y-b.y);
  let bottom=0;
  for(const r of active){
   const end=r.y+r.d;
   occupied+=width*Math.max(0,end-Math.max(bottom,r.y));
   bottom=Math.max(bottom,end)
  }
 }
 return round(occupied)
}
function place26(s,group,reserved){
 // 列举矩形边缘及禁布区外沿，优先保留原位置，背景与舞台整体移动。
 const x=group[0].x,y=group[0].y,w=group[0].w,d=round(group.reduce((n,r)=>n+r.d,0));
 const xs=new Set([x,.2,round(s.w-w-.2)]),ys=new Set([y,.2,round(s.h-d-.2)]);
 for(const r of reserved){xs.add(round(r.x-w-.2));xs.add(round(r.x+r.w+.2));ys.add(round(r.y-d-.2));ys.add(round(r.y+r.d+.2))}
 let best=null;
 for(const X of xs)for(const Y of ys){
  if(X<.19||Y<.19||X+w>s.w-.19||Y+d>s.h-.19||reserved.some(o=>overlaps26({x:X,y:Y,w,d},o,.19)))continue;
  const cost=(X-x)**2+(Y-y)**2*(group[0].k<=1?3:1);
  if(!best||cost<best.cost)best={X,Y,cost}
 }
 if(!best)return false;
 for(const row of group){row.x=best.X;row.y=round(row.y-y+best.Y);reserved.push(row)}
 return true
}
function generate(s){
 let {w,h,z,brief}=s;
 const style=s.theme==='auto'?(/科技|数字|未来|蓝色/i.test(brief)?1:/暖|市集|节日|红色|庆典/.test(brief)?2:0):+s.theme;
 const {flags,entry,blocks}=wishes26(s),exhibition=flags[5],warnings=[];
 const sw=Math.floor(Math.min(12,w*.54)*10+1e-8)/10,sd=Math.min(4,Math.floor(h*.22*10+1e-8)/10),sh=round(Math.min(z-.45,sw*.48,4.5));
 const door=entry==='bottom'?{x:round(w/2-1),y:h-1.3,w:2,d:1.3}:{x:entry==='left'?0:w-1.3,y:round(h*.79-1),w:1.3,d:2};
 const x=round((w-sw)/2),a=[],reserved=[...blocks,door];
 const conflict=blocks.find(r=>overlaps26(r,door));
 if(conflict)throw Error('入口与禁布区相交（'+conflict.name+'）。请核对底图和禁布范围，或在「点位、入口与避让」调整主入口。');
 const structural=brief.replace(/(?:没有|无|不设|已移除|取消)(?:任何|固定|额外|中央|可移动|明显|的)*(?:立柱|承重柱|隔断|障碍物)/g,'');
 if(/立柱|承重柱|隔断|障碍物/.test(structural)&&!blocks.length&&s.obstacle!=='none')warnings.push('需求提到障碍物，请在「点位、入口与避让」指定禁布区。现场复核确认无额外障碍时，可选「不额外添加」。');
 if(/入口.{0,4}(北|上)|[北上]侧.{0,4}入口/.test(brief)&&s.entry==='auto')warnings.push('请将上侧入口的底图旋转 180° 后再核对点位。');
 function put(k,X,Y,W,D,H){
  if(!flags[k])return;
  const [name,material]=stock[k],area=k===1||k===0||k===4;
  const qty=area?round(k===1?W*D:k===4?D*H:W*H):1;
  a.push({k,name,material,x:round(X),y:round(Y),w:W,d:D,h:H,qty,unit:area?'㎡':'件',cents:Math.round(Math.round(qty*100)*Math.round(s.prices[k]*100)/100)})
 }
 put(0,x,.5,sw,.2,sh);put(1,x,flags[0]?.7:.5,sw,sd,.3);
 put(2,.5,h-2,Math.min(2.4,round(w*.22)),.65,1);
 put(3,w-1.3,h-1.7,.65,.4,1.8);
 put(4,w-1,h*.5,.25,Math.min(4,round(h*.26)),2.3);
 put(5,.5,h*.5,1.2,.8,1);
 const groups=[a.filter(r=>r.k<2),...a.filter(r=>r.k>=2).map(r=>[r])].filter(g=>g.length);
 for(const group of groups)if(!place26(s,group,reserved))throw Error(group.map(r=>r.name).join('与')+'没有可用空间，请缩小禁布区或取消该点位。');
 if(s.photo&&s.view)warnings.push(...clearView26(s,a,reserved));
 const rounds=s.rounds??1;
 if(!Number.isInteger(rounds)||rounds<1||rounds>s.n)throw Error('轮换场次必须为正整数，且不能多于总人数。');
 if(!['own','rent'].includes(s.chairSource??'own'))throw Error('请核对座椅来源。');
 const occupied=excludedArea26(blocks),capacity=Math.max(0,Math.floor(((w-3)*(h-(flags[1]?sd:0)-3)-occupied)/1.5));
 const seats=seatPlan26(s,a,blocks,door,entry);
 const count=seats.positions.length,rented=s.chairSource==='rent'&&seats.target>0;
 const unit=rented?Math.round(s.chairPrice*100):0;
 if(rented&&(!Number.isFinite(unit)||unit<1||unit>99999900||Math.abs(unit-s.chairPrice*100)>1e-6))throw Error('请填写每把座椅的未税租金，最多两位小数。');
 const rental={count,unit,cents:unit*count,rented};
 const net=a.reduce((n,r)=>n+r.cents,rental.cents),tax=Math.round(net*Math.round(s.tax*100)/10000);
 const peak=Math.ceil(s.n/rounds);
 return {style,exhibition,items:a,net,tax,total:net+tax,area:round(w*h),crowded:peak>capacity,capacity,entry,blocks,warnings,door,seats,rounds,peak,rental}
}

function floor26(s,g){
 const scale=Math.min(596/s.w,406/s.h),W=s.w*scale,H=s.h*scale,x=(720-W)/2,y=46,files=attached26(s);
 const dim=r=>'x="'+round(r.x*scale)+'" y="'+round(r.y*scale)+'" width="'+round(r.w*scale)+'" height="'+round(r.d*scale)+'"';
 const out=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 510" role="img" aria-label="场地比例点位图"><defs><pattern id="grid" width="'+scale+'" height="'+scale+'" patternUnits="userSpaceOnUse"><path d="M0 '+scale+' V0 H'+scale+'" stroke="#dce0ea" fill="none"/></pattern><pattern id="hatched" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 8L8 0" stroke="#c94632" stroke-width="2"/></pattern></defs><rect width="720" height="510" fill="#f4f5fa"/><g transform="translate('+x+' '+y+')">'];
 out.push('<rect width="'+W+'" height="'+H+'" fill="white"/><rect width="'+W+'" height="'+H+'" fill="url(#grid)" stroke="#3a3958" stroke-width="2"/>');
 if(files.plan&&s.plan&&!s.planSample)out.push('<image href="'+esc(files.plan)+'" width="'+W+'" height="'+H+'" preserveAspectRatio="none" opacity=".42"/>');
 const door=g.door,dx=(door.x+door.w/2)*scale,dy=(door.y+door.d/2)*scale;
 out.push('<g text-anchor="middle" font-size="18" font-weight="600" fill="#282443"><text x="'+W/2+'" y="-17">'+s.w+' m</text><text transform="translate(-18 '+H/2+') rotate(-90)">'+s.h+' m</text><text x="'+(g.entry==='bottom'?dx:g.entry==='left'?-32:W+32)+'" y="'+(g.entry==='bottom'?H+34:dy+5)+'">'+(g.entry==='bottom'?'↑ 入口':g.entry==='left'?'入口→':'←入口')+'</text></g>');
 const [dark,accent]=themes[g.style];
 if(g.seats.positions.length){
  const h=scale*.52;
  out.push('<defs><g id="seatPlanSymbol"><rect width="'+h+'" height="'+h+'" rx="'+h*.17+'" stroke="#'+dark+'" fill="#f8f6ed" stroke-width="'+h*.09+'"/><rect y="'+h*.67+'" width="'+h+'" height="'+h*.33+'" rx="'+h*.09+'" fill="#'+accent+'"/></g></defs>');
  for(const r of g.seats.positions)out.push('<use class="seat26" href="#seatPlanSymbol" x="'+round(r.x*scale)+'" y="'+round(r.y*scale)+'"/>');
 }
 for(let b of g.blocks)out.push('<rect '+dim(b)+' fill="#f4ac9640" stroke="#b43c24"/><rect '+dim(b)+' fill="url(#hatched)"/>');
 const labels=[];
 for(let [i,r] of g.items.entries()){
  const cx=(r.x+r.w/2)*scale,cy=(r.y+r.d/2)*scale;
  let lx=cx,ly=cy;
  if(r.k===0||r.k===1){lx+=(r.k===0?-1:1)*Math.min(18,r.w*scale*.22);ly+=r.k===0?-8:8}
  if(r.k>=2&&W<140){lx=cx<W/2?-21:W+21;ly=cy}
  for(let n=0;n<12&&labels.some(([a,b])=>Math.hypot(a-lx,b-ly)<31);n++)ly+=cy>H/2?-30:30;
  labels.push([lx,ly]);
  out.push('<rect '+dim(r)+' fill="#'+themes[g.style][r.k%2]+'" opacity="'+(files.plan&&s.plan&&!s.planSample?'.6':'.95')+'" stroke="#192438"/><path d="M'+cx+' '+cy+'L'+lx+' '+ly+'" stroke="#282443"/><circle cx="'+lx+'" cy="'+ly+'" r="13" fill="#ddfa98" stroke="#1a3530" stroke-width="1.6"/><text x="'+lx+'" y="'+(ly+6)+'" text-anchor="middle" font-size="17" font-weight="700">'+(i+1)+'</text>')
 }
 return out.join('')+'</g></svg>'
}
function front26(s,g){
 const [a,b,c]=themes[g.style],title=esc(s.title),label=g.exhibition?'EXHIBITION':'OPENING';
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 485" role="img" aria-label="舞台效果图示意">
 <defs><linearGradient id="deck" x2="0" y2="1"><stop stop-color="#1c2428"/><stop offset=".36" stop-color="#415158"/><stop offset="1" stop-color="#24363a"/></linearGradient>
 <linearGradient id="floor" x2="0" y2="1"><stop stop-color="#475359"/><stop offset="1" stop-color="#101c24"/></linearGradient>
 <radialGradient id="spot"><stop stop-color="#fffbdc" stop-opacity=".9"/><stop offset=".28" stop-color="#${c}" stop-opacity=".26"/><stop offset="1" stop-color="#${c}" stop-opacity="0"/></radialGradient>
 <linearGradient id="curtain"><stop stop-color="#152024"/><stop offset=".4" stop-color="#344247"/><stop offset="1" stop-color="#101a23"/></linearGradient>
 <pattern id="panels" width="17" height="20" patternUnits="userSpaceOnUse"><rect width="17" height="20" fill="url(#curtain)"/></pattern>
 <linearGradient id="wall" x2="0" y2="1"><stop stop-color="#121b20"/><stop offset="1" stop-color="#53625c"/></linearGradient><linearGradient id="screen" x2=".95" y2=".45"><stop stop-color="#${a}"/><stop offset="1" stop-color="#${b}"/></linearGradient><linearGradient id="light" x2=".25" y2="1"><stop stop-color="#fff" stop-opacity=".36"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><clipPath id="clip"><rect x="175" y="88" width="610" height="238"/></clipPath></defs>
 <rect width="960" height="485" fill="url(#wall)"/><path d="M0 0H960L820 66H140Z" fill="#0e191a"/>
 <path d="M0 411L140 305H820L960 411V485H0Z" fill="url(#floor)"/><path d="M0 0L140 66V305L0 411ZM960 0L820 66V305L960 411Z" fill="url(#panels)"/>
 ${[0,1,2,3,4,5,6].map(i=>'<path d="M'+(170+i*103)+' 300L'+(i*220-180)+' 485" stroke="#ffffff25"/>').join('')}
 <path d="M0 8L138 72H822L960 8" fill="none" stroke="#${c}" opacity=".65" stroke-width="2"/>
 <rect x="162" y="77" width="636" height="264" rx="4" fill="#0b1318"/>
 <path d="M164 307V79H796V307" fill="none" stroke="#${c}" opacity=".45" stroke-width="2"/>
 <ellipse cx="480" cy="428" rx="440" ry="25" fill="#080e12" opacity=".75"/>
 <path d="M166 315H794L900 396H60Z" fill="url(#deck)"/><path d="M60 396H900V424H60Z" fill="#${a}"/><path d="M60 397H900" stroke="#${c}" stroke-width="3"/>
 <path d="M175 327L105 395H854L785 327Z" fill="url(#screen)" opacity=".46"/>
 <path d="M172 329H788" stroke="#${c}" stroke-width="2" opacity=".76"/>
 ${[121,297,663,839].map(v=>'<ellipse cx="'+v+'" cy="379" rx="72" ry="11" fill="url(#spot)" opacity=".58"/>').join('')}
 <g clip-path="url(#clip)"><rect x="175" y="88" width="610" height="238" fill="url(#screen)"/>${Array.from({length:24},(_,i)=>'<ellipse cx="'+(757+i*2)+'" cy="'+(280+i*5)+'" rx="'+(91+i*7)+'" ry="'+(159+i*3)+'" transform="rotate(31 750 280)" fill="none" stroke="#'+c+'" stroke-width="'+(i%5===0?2:.65)+'" opacity=".66"/>').join('')}
 <text x="220" y="155" font-size="13" letter-spacing="5" fill="#${c}">${label}　 /　2026</text><text x="220" y="220" font-size="${Math.min(31,Math.floor(462/s.title.length))}" fill="white" font-weight="700">${title}</text><path d="M220 248h87" stroke="#${c}" stroke-width="3"/></g>
 ${[146,322,638,814].map(v=>'<ellipse cx="'+v+'" cy="49" rx="14" ry="4" fill="#fff6ce"/><path d="M'+v+' 50l-106 332h212Z" fill="url(#light)"/>').join('')}
 ${[146,322,638,814].map(v=>'<ellipse cx="'+v+'" cy="49" rx="58" ry="26" fill="url(#spot)" opacity=".82"/>').join('')}
 <path d="M357 414H603L616 428H344Z" fill="#526267"/><path d="M344 428H616V438H344Z" fill="#17252c"/>
 <path d="M344 438H616L632 454H328Z" fill="#405156"/><path d="M328 454H632V465H328Z" fill="#122027"/>
 <path d="M344 429H616M328 455H632" stroke="#${c}" stroke-width="1.5"/>
 ${[105,855].map(v=>'<path d="M'+(v-21)+' 379h42l-6 -21h-29Z" fill="#101820"/><rect x="'+(v-21)+'" y="379" width="42" height="8" rx="2" fill="#071117"/><path d="M'+(v-14)+' 361h28" stroke="#728289" />').join('')}
 <path d="M194 446H273M686 446H765" stroke="#${c}" opacity=".2"/><rect x="783" y="433" width="162" height="36" rx="6" fill="#0e1b19"/><text x="864" y="457" fill="white" text-anchor="middle" font-size="16">舞台效果示意</text></svg>`
}
function handoff(s){
 const g=generate(s);
 const lines=g.items.map((r,i)=>[String(i+1).padStart(2,'0')+' '+r.name,r.material+(r.unit==='件'?'（件）':'（㎡）'),String(r.unit==='件'?1:r.k===4?r.d:r.w),String(r.unit==='件'?1:r.k===1?r.d:r.h),'1',String(s.prices[r.k])]);
 if(g.rental.cents)lines.push([String(lines.length+1).padStart(2,'0')+' 座椅','座椅租赁（件）','1','1',String(g.rental.count),(g.rental.unit/100).toFixed(2)]);
 return {format:'CF-1',title:s.title,sourceRev:s.sourceRev,tax:String(s.tax),cents:String(g.total),lines,printItems:printItems26(g)};
}
function printItems26(g){
 return g.items.flatMap((r,i)=>[0,3,4].includes(r.k)?[{
  id:'P'+String(i+1).padStart(2,'0'),name:r.name,w:Math.round((r.k===4?r.d:r.w)*1000),h:Math.round(r.h*1000),
  bleed:3,material:r.material,qty:r.k===3?2:1
 }]:[])
}
function seatIssue26(g){
 const issues=[];
 if(g.crowded)issues.push('单场 '+g.peak+' 人，超过舒适度估算 '+(g.peak-g.capacity)+' 人');
 if(g.seats.target>g.seats.positions.length)issues.push('单场缺 '+(g.seats.target-g.seats.positions.length)+' 席');
 return issues.join('，')
}
function block26(g){
 const issue=seatIssue26(g);
 if(issue)return issue+'。请更换排座或分场后再交接。';
 if(!g.items.length)return '请至少保留一个布置点位。';
 if(g.warnings.length)return '请先解决场地及遮挡提示后再交接。';
 return ''
}
function roundText26(s,g){
 if(g.rounds===1)return '单场 '+s.n+' 人';
 const n=Math.floor(s.n/g.rounds),extra=s.n%g.rounds;
 return '共 '+s.n+' 人，分 '+g.rounds+' 场，'+(extra?'前 '+extra+' 场各 '+(n+1)+' 人，其余每场 '+n+' 人':'每场 '+n+' 人')+'。逐场清场后再入场'
}
function chairText26(g){
 return !g.seats.target?'按站席规划，未计座椅。':g.rental.rented?'座椅按实排 '+g.rental.count+' 把计租，同场地同租期轮换复用，仅计一次。':'座椅由场地自备，不计入报价。'
}
// Per-venue trial layouts retain every planned obstruction and the calibrated camera.
// Fewer visitors per round can change the chair grid. Validate each candidate anew.
function options26(s,g){
 if(!g.capacity)return [];
 const choices=[],total=requested26(s);
 const modes=total?[...new Set([s.seatSpacing,'standard','wide'])]:[s.seatSpacing];
 for(const mode of modes){
  let rounds=Math.max(1,Math.ceil(s.n/g.capacity));
  const draft={...s,seatSpacing:mode};
  if(mode!=='manual')Object.assign(draft,seatSettings26,{seatSpacing:mode});
  for(let i=0;i<9&&rounds<=s.n;i++){
   const next={...draft,rounds},test=generate(next),fitted=test.seats.positions.length;
   if(!seatIssue26(test)){
    if(mode!==s.seatSpacing||rounds!==g.rounds)choices.push({next,g:test});
    break
   }
   if(!fitted)break;
   rounds=Math.max(rounds+1,Math.ceil(total/fitted))
  }
 }
 if(!seatIssue26(g)&&g.rounds===1&&s.n>=2&&total>1){
  const next={...s,rounds:2},test=generate(next);
  if(!seatIssue26(test))choices.push({next,g:test})
 }
 return choices.sort((a,b)=>a.g.rounds-b.g.rounds||b.g.seats.gap-a.g.seats.gap).slice(0,3)
}
function stamp26(s,stored,g){
 // Compare material fields directly. Large image strings need no second encoded copy.
 const same=stored&&/^[A-Za-z0-9_-]{1,80}$/.test(stored.sourceRev||'')&&
  ['title','brief','comment','w','h','z','n','theme','tax','entry','obstacle','seatMode','seatCount',
   'seatSpacing','rowPitch','chairGap','aisleWidth','rounds','chairSource','chairPrice','plan','photo','shot','edited',
   'bounds','choices','prices','red','view'].every(k=>stored[k]===s[k]||
    (typeof s[k]==='object'&&JSON.stringify(stored[k])===JSON.stringify(s[k])));
 const summary={requested:g.seats.target,placed:g.seats.positions.length,capacity:g.capacity,
  shortage:g.seats.target-g.seats.positions.length,net:g.net,total:g.total,batches:g.rounds,points:g.items.length,
  visitors:s.n,peak:g.peak,excess:Math.max(0,g.peak-g.capacity),pointNames:g.items.map(r=>r.name),
  scope:g.items.map(r=>({name:r.name,x:r.x,y:r.y,w:r.w,d:r.d,h:r.h,m:r.material})),
  rental:g.rental.cents,chairs:g.rental.count,unit:g.rental.unit};
 s.sourceRev=same?stored.sourceRev:'CF26_'+crypto.randomUUID().replaceAll('-','');
 s.planSummary=summary;
 return !same||JSON.stringify(summary)!==JSON.stringify(stored.planSummary)
}
function miniPlan26(s,g){
 const path=(list,color)=>'<path fill="'+color+'" d="'+list.map(({x,y,w,d})=>'M'+x+' '+y+'h'+w+'v'+d+'h-'+w+'z').join('')+'"/>';
 const label='排座示意 · '+g.rounds+' 场，单场 '+g.seats.positions.length+' 把椅子';
 return '<svg viewBox="0 0 '+s.w+' '+s.h+'" role="img" aria-label="'+label+'">'+
  '<rect width="'+s.w+'" height="'+s.h+'" fill="#fff" stroke="#bcb6cf" stroke-width=".15"/>'+
  path(g.blocks,'#da6851')+path(g.items,'#553b99')+path(g.seats.positions,'#19785b')+path([g.door],'#e5a720')+
  '</svg><figcaption>排座示意</figcaption>'
}
function geometry26(s,candidates){
 const venue=[s.w,s.h,s.z].join('×')+' 米，预计 '+s.n+' 人。';
 const options=candidates.map(({g},i)=>{
  const q=g.seats;
  return String.fromCharCode(65+i)+' 案：'+g.rounds+' 场，单场最高 '+g.peak+' 人，实排 '+q.positions.length+' 席，'+(q.target?spacingText26(q):'仅站席')+'，禁布区 '+g.blocks.length+' 处，入口在'+({left:'左侧',right:'右侧',bottom:'下侧'}[g.entry])
 }).join('\n');
 return '从已计算的备选布局中推荐一个编号，按轮换次数、主通道和座椅间距解释取舍，提示一项现场复核内容。不要变更数值、估价或声称满足安全规范。限 150 字。\n'+venue+'\n'+options
}
function axon26(s,g){
 const [a,b,c]=themes[g.style],V=Math.min(774/(s.w+.55*s.h),345/(s.w*.24+s.h*.55+5));
 const left=470-V*(s.w-.55*s.h)/2,top=275-V*(s.w*.24+s.h*.55-4)/2;
 const path=(x,y,z)=>[round(left+V*(x-.55*y)),round(top+V*(x*.24+y*.55-z))];
 const face=(list,fill,alpha=1)=>`<path d="M${list.map(t=>path(...t).join(' ')).join('L')}Z" fill="${fill}" opacity="${alpha}" stroke="#ffffff30" stroke-width=".7"/>`;
 const tile=(x,y,w,d,z,color)=>face([[x,y,z],[x+w,y,z],[x+w,y+d,z],[x,y+d,z]],color);
 const box=(x,y,w,d,h,color,side,lid)=>face([[x,y,0],[x,y+d,0],[x,y+d,h],[x,y,h]],side)+face([[x,y+d,0],[x+w,y+d,0],[x+w,y+d,h],[x,y+d,h]],color)+tile(x,y,w,d,h,lid);
 const shapes=[`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 510" role="img" aria-label="按当前场地尺寸绘制的轴测效果示意"><defs><radialGradient id="room"><stop stop-color="#${b}"/><stop offset="1" stop-color="#111525"/></radialGradient><linearGradient id="platform" x1="0" y1="0" x2="1" y2=".55"><stop stop-color="#${a}"/><stop offset=".94" stop-color="#${b}"/></linearGradient><linearGradient id="tile"><stop stop-color="#eff0f4"/><stop offset="1" stop-color="#bdc4d2"/></linearGradient></defs><rect width="960" height="510" fill="url(#room)"/><text x="32" y="42" fill="#${c}" letter-spacing="3" font-weight="bold" font-size="15">AXONOMETRIC　/　${s.w} × ${s.h} × ${s.z} M</text>`];
 shapes.push(tile(0,.35,s.w,s.h,-.15,'#07091f66'),tile(0,0,s.w,s.h,-.16,'#6e7a88'),tile(0,0,s.w,s.h,0,'url(#tile)'));
 for(let j=1;j<s.h;j++)shapes.push(tile(0,j,s.w,.024,0,'#9cabc44d'));
 for(let j=1;j<s.w;j++)shapes.push(tile(j,0,.024,s.h,0,'#9cabc44d'));
 for(let r of g.blocks)shapes.push(tile(r.x,r.y,r.w,r.d,.01,'#db645b99'));
 shapes.push(tile(g.door.x,g.door.y,g.door.w,g.door.d,.01,'#'+c));
 if(g.seats.positions.length){
  // One chair in local metre coordinates, reused at the exact point of each
  // floor-plan marker. The sloped seat back faces the rear of the room.
  shapes.push('<defs><g id="seatAxonSymbol" transform="translate('+(-round(left))+' '+(-round(top))+')">',
   tile(-.035,.06,.56,.52,0,'#25303e33'),
   ...[.04,.44].flatMap(x=>[.06,.44].map(y=>box(x,y,.032,.035,.42,'#785335','#4f4d51','#ecd7ae'))),
   face([[0,.52,.4],[.52,.52,.4],[.52,.52,.48],[0,.52,.48]],'#8b6d52'),
   face([[0,0,.4],[0,.52,.4],[0,.52,.48],[0,0,.48]],'#a48c77'),
   tile(0,0,.52,.52,.48,'#fff8e5'),
   face([[0,.47,.48],[.52,.47,.48],[.52,.52,.89],[0,.52,.89]],'#'+b),
   face([[0,.47,.48],[0,.52,.89],[0,.45,.92],[0,.41,.48]],'#'+a),
   tile(0,.45,.52,.07,.92,'#'+c),'</g></defs>');
 }
 const entities=[...g.items,...g.seats.positions].sort((u,v)=>(u.y+u.d+.436*(u.x+u.w))-(v.y+v.d+.436*(v.x+v.w)));
 for(const r of entities){
  if(r.k===undefined){
   const [X,Y]=path(r.x,r.y,0);
   shapes.push('<use class="seat3d26" href="#seatAxonSymbol" x="'+X+'" y="'+Y+'"/>');
   continue;
  }

  let {x,y,w,d,h,k}=r;
  shapes.push(tile(x-.12,y+.09,w+.09,d,.001,'#13233733'),box(x,y,w,d,h,'url(#platform)','#'+a,k===1?'#505a69':'#'+c));
  if(k===0){
   let [X,Y]=path(x+.45,y+d,h*.51);
   const font=round(Math.min(.53,(w-1)/s.title.length)*V);
   shapes.push(`<text x="${X}" y="${Y}" transform="rotate(13.5 ${X} ${Y})" fill="white" font-weight="700" font-size="${font}">${esc(s.title)}</text>`);
   for(let j=0;j<14;j++)shapes.push(face([[x+w-.2-j*.11,y+d,h*.92],[x+w-.18-j*.11,y+d,h*.92],[x+w-.08-j*.045,y+d,h*.13],[x+w-.10-j*.045,y+d,h*.13]],'#'+c,.75))
  }
  if(k===2||k===5)shapes.push(tile(x+.1,y+.05,w-.2,d-.1,h+.01,'#faf8e6'))
  }
 return shapes.join('')+'<rect x="637" y="461" width="302" height="35" rx="6" fill="#111827" opacity=".95"/><text x="788" y="479" dominant-baseline="middle" fill="white" text-anchor="middle" font-size="17">布置效果示意｜非现场实景</text></svg>'
}
function scene26(s,g){
 const files=attached26(s);
 if(!files.after)return axon26(s,g);
 const label='布置效果示意｜非现场实景 · '+(s.shot?(s.edited?'AI 生成（精修）':s.view?.aiSource?'AI 生成底图合成':'原图透视合成'):'方案示意图');
 return '<figure class="after26 '+(s.shot?'live26':'preset26')+'"><img src="'+esc(files.after)+'" alt="'+label+'"><figcaption>'+label+'</figcaption></figure>'
}
function render26(s){
 let g=generate(s),files=attached26(s);
 const seats=g.seats,n=seats.positions.length,deficit=seats.target-n;
 const seating=seatText26(seats),hold=block26(g);
 const sourcePlan=!!(files.plan&&(!s.plan||s.planSample));
 const used=k=>g.items.find(r=>r.k===k),entry={left:'左侧',right:'右侧',bottom:'下侧中央'}[g.entry];
 const route=[entry+'入口',used(2)?.name,used(5)?.name,used(1)?'舞台区':used(0)?'主背景':'活动区',used(4)?.name,'离场'].filter(Boolean);
 const style=`<style>
 .appendix26{display:none}@media screen{.scene .hero b.seatCount26{color:#d4ff9c}.scene .hero b.seatCount26.few{color:#ffda97}}@media print{.scene .hero b.seatCount26{color:#251f42}}@media print{.appendix26{display:block;break-inside:avoid;border-top:1px solid #ddd;margin-top:10mm;padding-top:4mm}.appendix26 svg{display:block;width:100%;max-height:87mm;margin:4mm 0}.appendix26 h3{font-size:14px}}.after26{position:relative;margin:14px 0 0;overflow:hidden;border-radius:12px}.after26 img{width:100%;height:auto}.after26.live26 figcaption{bottom:auto;top:10px}.after26 figcaption{position:absolute;right:12px;bottom:12px;background:#151329de;color:white;padding:5px 12px;font-size:13px;border-radius:6px}.scene .photo26{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);align-items:center;gap:15px}.scene .photo26 .photo{max-height:145px}.scene .review26{background:#fff0dc;color:#853d17;padding:10px;border-radius:8px}.scene .legend div{padding:10px}.scene .legend small{display:block}.scene .legend b{color:#40316c}#layout>*+*{margin-top:10px}#choices select{padding:7px}#out .scene p{white-space:pre-wrap}
 @media screen and (max-width:780px){#bill26 table,#bill26 tbody{display:block;white-space:normal}#bill26 thead{display:none}#bill26 tr{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);padding:9px 12px;border-radius:11px;background:#f6f5fa;margin:0 0 8px;gap:2px 12px}#bill26 td{border:0;padding:3px 0;line-height:1.5;font-size:13px;overflow-wrap:anywhere}#bill26 td:nth-child(3){grid-column:1/-1}#bill26 td:first-child,#bill26 td:last-child{font-weight:bold;color:#4d2cab}#bill26 td:nth-child(2),#bill26 td:nth-child(5),#bill26 td:last-child{text-align:right}#bill26 td:nth-child(n+3):before{display:block;content:attr(data-unit);font-weight:400;font-size:11px;color:#665c80}.scene .photo26{display:block}.scene .photo26 .photo{margin:0 0 9px;max-height:190px}.scene .legend{grid-template-columns:repeat(2,minmax(0,1fr))}.scene .legend div{padding:8px}.scene .legend small{font-size:11px}.scene .hero.line{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.scene .hero.line b{font-size:clamp(16px,4.9vw,24px)}.scene .after26 figcaption{position:static;background:#211b38;color:white;border-radius:0;text-align:center;padding:6px 8px;font-size:11px}}
 @media print{.scene .after26 img{max-height:99mm;object-fit:contain}.scene .photo26 .photo{max-height:30mm}.scene .route26{font-size:11px}.scene .after26{background:#161822}.scene .extra26{display:none!important}.scene .legend{grid-template-columns:repeat(3,minmax(0,1fr))}.scene .legend small{font-size:10px}#map26>svg{max-height:130mm}#out #map26>svg{max-height:130mm}.scene .photo26{break-inside:avoid}.scene{break-after:page;break-inside:auto}.scene:last-of-type{break-after:auto}}
 </style>`;
 return `${style}<section class="card scene"><div class="line"><h2>${esc(s.title)}</h2><span class="badge">${themes[g.style][3]}</span></div>
 <div class="hero line"><div><small>含税预算</small><b>${coin(g.total)}</b></div><div><small>场地面积</small><b>${g.area} ㎡</b></div><div><small>布置点位</small><b>${g.items.length} 处</b></div><div><small>单场实排 / 需求</small><b class="seatCount26${deficit?' few':''}">${seats.target?n+' / '+seats.target+' 席':'仅站席'}</b></div></div>
 ${hold?'<p class="bad review26 seatDeficit26" role="alert"><b>草案 · 暂停交接</b>　'+esc(hold)+'</p>':''}
 <p class="note run26">${roundText26(s,g)}　·　${chairText26(g)}</p>
 ${scene26(s,g)}<p class="note">${s.shot?(s.edited?'AI 精修图，建筑、座位和文字须与原照及点位图复核。':'按输入尺寸投影到场地原图。灯光和台面摆件仅示意，未计入报价。'):'按输入尺寸绘制的空间示意，未使用现场照片。'}实际位置及尺寸以点位图和物料表为准。</p>
 ${files.after||used(0)&&used(1)?`<details class="extra26 noPrint"><summary>${files.after?'展开等比例空间示意':'查看舞台正面氛围示意'}</summary>${files.after?axon26(s,g):front26(s,g)}</details>`:''}
 <h3>01　空间策略 · ${s.n} 人</h3><p>需求　${esc(s.brief)}</p>
 <p>以${entry}为来宾入口。${used(2)?'优先安排接待登记，预留排队缓冲。':''}${used(0)?'主背景宽 '+used(0).w+' m，承担活动视觉识别。':''}${used(1)?'地台进深 '+used(1).d+' m，预留台前空间。':'采用平地动线。'}${used(5)?'设置产品或作品展示，按展品体量复核台面。':''}${used(4)?'活动结束后利用打卡墙分流合影。':''}${used(3)?'导视牌指明下一站。':''}</p>
 <div class="route26"><b>座位安排</b>　${seating}<br><b>来宾路线</b>　${route.join(' → ')}<br><b>执行建议</b>　${g.rounds>1?'按轮换场次分发入场时间，前场清场后再开放后场。':s.n>80?'入场请分批引导，按现场条件核对通道。':'入口与活动区分开安排引导人员。'}${/直播|视频|拍摄/.test(s.brief)?'另行复核后排机位、收音与供电。':''}${/轮椅|无障碍/.test(s.brief)?'优先现场确认无障碍通行路线与观礼位置。':''}施工前复核疏散、承载及净高。</div>
 ${g.crowded?'<p class="bad review26">单场人数超过舒适度粗估值（'+g.capacity+' 人），建议分批入场或扩大场地。此估算不可用作核定容量。</p>':''}
 ${s.comment?'<p><b>设计说明</b>　'+esc(s.comment)+'</p>':''}
 ${[...g.warnings,...(g.items.length?[]:['未选中可计价物料，请核对需求和点位选择。'])].map(t=>'<p class="bad review26">'+t+'</p>').join('')}
 </section>
 <section class="card scene" id="map26"><h2>02　点位图</h2><p class="note">净宽 × 进深 × 高　${s.w} × ${s.h} × ${s.z} m · 以左上角为原点，向右及向下为正</p>
 <p class="seatSummary26"><b>${seating}</b>${n?'　每把椅子 0.52 × 0.52 m<br>'+spacingText26(seats):''}</p>
 ${floor26(s,g)}
 ${sourcePlan?'<details class="extra26 noPrint"><summary>查看原始底图</summary><p class="note">原底图上的图标仅供比较，实际座位以上方点位图为准。</p><svg role="img" aria-label="原始场地平面图" style="max-height:75vh;margin:auto" viewBox="0 0 720 510"><image width="720" height="510" href="'+esc(files.plan)+'"/></svg></details>':''}
 <div class="legend">${g.items.map((r,i)=>`<div><b>${i+1}　${r.name}</b><small>左上 (${r.x}, ${r.y}) m</small><small>占地 ${r.w} × ${r.d} m</small></div>`).join('')}</div>
 ${g.blocks.map(r=>`<p class="note review26">斜线区域为${r.name}，左上 (${r.x}, ${r.y}) m，宽深 ${r.w} × ${r.d} m。请按现场复核边界及绕行路线。</p>`).join('')}
 <div class="photo26"${files.photo?'':' style="display:block"'}>${files.photo?'<img class="photo" alt="'+(s.view?.aiSource?'AI 生成底图':'现场参考')+'" src="'+esc(files.photo)+'">':''}<p class="note">${files.photo?(s.view?.aiSource?'AI 生成底图，仅供对照。':'场地原图供对照。'):''}${files.plan&&!sourcePlan?'底图按净尺寸铺满，请核对比例和入口，以叠加的座椅符号为准。':'图中网格为 1 m × 1 m。'}${chairText26(g)}施工前请按实际边界、设备和障碍物复核。</p></div></section>
 <section class="card scene" id="bill26"><h2>03　物料清单与报价</h2><p class="note">${hold?'草案 · 不可作正式交接。 ':''}${roundText26(s,g)}。${chairText26(g)}</p><div class="scroll"><table><thead><tr><th>点位</th><th>材质</th><th>宽 × 深 × 高 m</th><th>数量</th><th>计费量</th><th>单价</th><th>金额</th></tr></thead><tbody>${g.items.map((r,i)=>`<tr><td>${i+1} ${r.name}</td><td>${r.material}</td><td data-unit="宽 × 深 × 高（m）">${r.w} × ${r.d} × ${r.h}</td><td data-unit="数量">1 件</td><td data-unit="计费量">${r.qty} ${r.unit}</td><td data-unit="单价">${coin(Math.round(s.prices[r.k]*100))}</td><td data-unit="金额">${coin(r.cents)}</td></tr>`).join('')}${g.rental.cents?`<tr><td>${g.items.length+1} 座椅</td><td>座椅租赁</td><td data-unit="宽 × 深 × 高（m）">0.52 × 0.52 × 0.92</td><td data-unit="数量">${n} 把</td><td data-unit="计费量">${n} 件</td><td data-unit="单价">${coin(g.rental.unit)}</td><td data-unit="金额">${coin(g.rental.cents)}</td></tr>`:''}</tbody></table></div>
 <p class="note">主背景按宽 × 高、舞台按宽 × 深、打卡墙按深 × 高计费，面积保留两位小数。其余按件计价。费用未含场租、人工、运输和设备。</p>
 <p class="metrics">未税 ${coin(g.net)}　税额 ${s.tax}%　${coin(g.tax)}<br>含税合计　${coin(g.total)}</p><div class="appendix26"><h3>空间与点位对照 · 示意</h3>${axon26(s,g).replace(/(id="|href="#|url\(#)(room|platform|tile|seatAxonSymbol)/g,"$1print-$2")}<p class="note">以点位图及本页规格为准。进场前请复测尺寸，确认出入口、设备及现场障碍物。</p></div></section>`
}
function export26(s,css){
 return '<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(s.title)+'</title><style>'+css+'</style><main class="wrap">'+render26(s)+'</main></html>'
}
function valid26(s){
 const str=(v,n)=>typeof v==='string'&&v.trim().length>0&&v.length<=n;
 const num=(n,lo,hi,p=100)=>Number.isFinite(n)&&n>=lo&&n<=hi&&Math.abs(n*p-Math.round(n*p))<1e-6;
 if(!s||!str(s.title,34)||!str(s.brief,240)||!num(s.w,8,60,10)||!num(s.h,10,60,10)||!num(s.z,3,20,10)||!num(s.n,1,5000,1)||!num(s.tax,0,100)||!['auto','0','1','2'].includes(s.theme))return false;
 if(!Array.isArray(s.prices)||s.prices.length!==6||!s.prices.every(p=>num(p,.01,999999)))return false;
 if(!Array.isArray(s.choices)||s.choices.length!==6||s.choices.some(t=>!['auto','yes','no'].includes(t)))return false;
 if(!['wide','standard','manual'].includes(s.seatSpacing)||!num(s.rowPitch,1,3)||!num(s.chairGap,.08,1.2)||!num(s.aisleWidth,1.2,4))return false;
 if(!['auto','fixed','none'].includes(s.seatMode)||!num(s.seatCount,s.seatMode==='fixed'?1:0,5000,1))return false;
 if(!num(s.chairPrice??0,0,999999))return false;
 if(!['auto','left','right','bottom'].includes(s.entry)||!['auto','manual','center','none'].includes(s.obstacle))return false;
 if(!Array.isArray(s.bounds)||s.bounds.length!==4||!s.bounds.every((t,i)=>num(t,i<2?0:.1,60)))return false;
 if(typeof s.comment!=='string'||s.comment.length>300)return false;
 // Bundled plans are PNG. Reusing a demo photo also carries its plan,
 // which must pass validation before redraw can reach the renderer.
 if([s.photo,s.plan].some(t=>t!==undefined&&(typeof t!=='string'||t.length>4500000||!/^data:image\/(?:jpeg|png);base64,[a-zA-Z0-9+/]+=*$/.test(t))))return false;
 try{if(planRegions26(s.red).length&&!s.plan)return false}catch{return false}
 try{generate(s);return true}catch{return false}
}
function planRegions26(red){
 if(red===undefined)return [];
 // Accept the legacy single rectangle as well as the current list.
 const list=Array.isArray(red)&&typeof red[0]==='number'?[red]:red;
 if(!Array.isArray(list)||list.length>48||!list.every(r=>Array.isArray(r)&&r.length===4&&r.every(v=>Number.isFinite(v)&&v>=0&&v<=1)&&r[0]<r[2]&&r[1]<r[3]))throw Error('底图禁布区数据无效，请重新选择底图。');
 return list
}
function mark26(c){
 const {width:w,height:h}=c,data=c.getContext('2d').getImageData(0,0,w,h).data;
 const mask=new Uint8Array(w*h),queue=new Uint32Array(w*h),list=[];
 for(let i=0;i<mask.length;i++){
  const p=i*4;
  mask[i]=data[p]>=205&&data[p+1]<93&&data[p+2]<93&&data[p+3]>=128?1:0
 }
 // Disconnected areas must never share a bounding box. Flood-fill by four-neighbour adjacency.
 let specks=0;
 for(let start=0;start<mask.length;start++){
  if(!mask[start])continue;
  let x1=w,y1=h,x2=0,y2=0,count=1;
  queue[0]=start;mask[start]=0;
  function take(j){if(mask[j]){mask[j]=0;queue[count++]=j}}
  for(let cursor=0;cursor<count;cursor++){
   const i=queue[cursor],x=i%w,y=Math.floor(i/w);
   x1=Math.min(x1,x);x2=Math.max(x2,x);y1=Math.min(y1,y);y2=Math.max(y2,y);
   if(x)take(i-1);if(x<w-1)take(i+1);if(y)take(i-w);if(y<h-1)take(i+w)
  }
  if(count<=6){specks+=count;continue}
  const dx=x2+1-x1,dy=y2+1-y1;
  if(dx<3||dy<3||count<dx*dy*.93)throw Error('底图中发现无法判定的红色图形，约在左 '+Math.round(100*x1/w)+'%、上 '+Math.round(100*y1/h)+'%。请用分离的纯红实心矩形标注禁布区，并清除红色文字、外框或线条。');
  if(list.length>=48)throw Error('底图超过 48 处红色禁布区，请分区规划或合并相邻禁布范围。');
  list.push([x1/w,y1/h,(x2+1)/w,(y2+1)/h])
 }
 if(specks>Math.max(48,w*h*.0001))throw Error('底图红色碎点过多，请清理底图并将禁布区改成清晰的红色实心矩形。');
 return list
}
async function init26(){
 const key='cfT05-pro-26',fields=['title','w','h','z','n','brief','theme','tax','entry','obstacle','comment'],box=['bx','by','bw','bd'];
 let stored=cfDB.enabled?null:load(key,null);
 if(stored&&typeof stored==='object'&&!('seatSpacing' in stored))Object.assign(stored,seatSettings26);
 if(stored&&typeof stored==='object'&&!('seatMode' in stored)){stored.seatMode='auto';stored.seatCount=0}
 let current=blank26(),dirty=true,busy=false,rev=0,savedRev='',aiCompare;
 function ready26(ok){
  for (const id of ['print','download','send27','send28','send29','pass','sitePass']){
   if($(id))$(id).disabled=!ok
  }
  document.querySelectorAll('#direct button').forEach(b=>b.disabled=!ok)
 }
 let clearPlan=false,mode='keep',calibrating=false,restore=()=>{};
 $('actions').innerHTML='<button id="print">打印 / PDF</button><button id="download" class="primary">导出提案</button>';
 $('choices').innerHTML=stock.map(([name],i)=>'<label>'+name+'<select id="include'+i+'"><option value="auto">自动</option><option value="yes">保留</option><option value="no">取消</option></select></label>').join('');
 $('prices').innerHTML=stock.map(([name],i)=>'<label>'+name+' ¥/'+([0,1,4].includes(i)?'㎡':'件')+'<input type="number" required id="p'+i+'" min="0.01" step="0.01" max="999999"></label>').join('')+'<label>税率 %<input id="tax" type="number" min="0" max="100" step="0.01" required></label>';
 function bounds(){
  const manual=$('obstacle').value==='manual';
  $('bounds').hidden=!manual;
  box.forEach(k=>{$(k).required=manual;$(k).disabled=!manual})
 }
 $('obstacle').onchange=bounds;
 // The automatic value is a placeholder. Typing a number opts into the
 // fixed override; clearing it returns to the live headcount.
 const seatMode=$('seatMode'),seatCount=$('seatCount');
 function readSeats(){
  return {seatMode:seatMode.value,seatCount:seatMode.value==='fixed'?seatCount.valueAsNumber:0,brief:$('brief').value,n:+$('n').value}
 }
 const seatDims=['rowPitch','chairGap','aisleWidth'];
 function spacingHint26(){
  const mode=$('seatSpacing').value,none=seatMode.value==='none',manual=mode==='manual'&&!none;
  $('seatSpace26').hidden=none;$('seatMetrics26').hidden=!manual;
  for(const k of seatDims){$(k).required=manual;$(k).disabled=!manual}
  $('seatPitch26').textContent=manual?'若排不下，系统会显示缺口并保留指定间距。':mode==='wide'?'按场地纵深分排，预留 2 m 中间过道。':'排距约 1.2 m，预留 1.8 m 中间过道。'
 }
 $('seatSpacing').oninput=spacingHint26;
 function seatHint(){
  spacingHint26();
  const {seatMode:mode,...other}=readSeats(),target=requested26({...other,seatMode:mode});
  const count=Math.max(1,+$('rounds').value),people=+$('n').value;
  $('chairSource').disabled=target===0;
  const rent=target!==0&&$('chairSource').value==='rent';
  $('rentField26').hidden=!rent;$('chairPrice').disabled=!rent;$('chairPrice').required=rent;
  $('roundHint26').textContent=(count>1&&people>0?'单场最多 '+Math.ceil(people/count)+' 人，目标 '+Math.ceil((target||0)/count)+' 席。':'')+(rent?'同场地轮换复用，按实排把数计一次租金。':target===0&&people>0?'仅站席，无需租椅。多场须分时入场。':'场地自备免租。多场须分时入场。');
  seatCount.disabled=mode==='none';seatCount.required=mode==='fixed';
  seatCount.placeholder=mode==='none'?'0 席':mode==='fixed'?'输入席数':target?target+' 席':'跟随人数';
  $('seatHint').textContent=mode==='none'?'仅预留活动空间，不布置座椅。':
    mode==='fixed'?'按全程指定席数均分场次，向上取整。':
    !$('n').value?'填写人数后自动排座，或单独指定席数。':target===0?'需求为站席。要加座椅，请选「指定排座」。':
    '默认每人一席，按需求文字调整。可直接输入席数。'
 }
 seatMode.oninput=()=>{
  seatCount.value=seatMode.value==='fixed'?$('n').value:'';
  seatHint()
 };
 seatCount.oninput=()=>{seatMode.value=seatCount.value?'fixed':'auto';seatHint()};
 $('rounds').oninput=seatHint;$('chairSource').oninput=seatHint;
 $('n').addEventListener('input',seatHint);$('brief').addEventListener('input',seatHint);
 window.seatBrief26=()=>{
  if(!dirty&&!busy)return seatInstruction26(generate(current).seats);
  const target=Math.ceil(requested26(readSeats())/Math.max(1,+$('rounds').value));
  return Number.isInteger(target)&&target>0?'朝前布置 '+target+' 把座椅，保留中央通道。':target===0?'仅站席，不放置座椅。':'请先核实座位数。'
 };

 function notify(msg,err=false){
  $('msg').textContent=msg;$('msg').dataset.error=err?'yes':'no';
  $('screen26').textContent=msg;$('screen26').hidden=!msg
 }
 function change(photo=false){
  aiCompare?.abort();rev++;dirty=true;ready26(false);$('out').classList.add('obsolete');
  if(photo){
   if(mode!=='recalibrate'){mode='upload';clearPlan=true}
   $('out').classList.add('unrelated');$('usePhoto').hidden=true;
   if(clearPlan)$('assets').querySelector('summary').textContent='平面图与禁布区'+($('plan').files.length?' · 待导入':'');
  }
  if(!photo&&!$('empty26').hidden){notify('');return}
  notify(photo?'核对实测尺寸，再点击「按照片生成方案」。':'修改尚未生成，请先更新方案与报价。');
 }
 const studio=photoStudio26(change,()=>$('form').requestSubmit(),()=>{
  mode='keep';clearPlan=false;
  $('out').classList.remove('unrelated');thumb();change();notify('已撤销换图，保留表单修改。请重新生成。')
 });
 function thumb(){
  const files=attached26(current),custom=!!current.photo,size=mode==='size';
  $('current26').replaceChildren();
  $('usePhoto').hidden=size||!files.photo;
  $('usePhoto').textContent='重新校正照片';
  if(files.photo&&!size){
   const im=new Image();im.src=files.photo;im.alt='场地原图';
   $('current26').append(im,document.createTextNode((current.view.aiSource?'AI 生成底图':'场地照片')+' · 已应用 '+current.view.masks.length+' 处保护'))
  }else $('current26').textContent='仅按尺寸绘制示意，未使用场地照片';
  $('assets').querySelector('summary').textContent='平面图与禁布区'+(files.plan&&!clearPlan?' · 已识别 '+planRegions26(current.red).length+' 处红区':'')
 }
 function compare(){
  const files=attached26(current),fig=$('out').querySelector('figure.after26');
  restore=()=>{};
  if(!fig||!files.after||!files.photo)return;
  const tools=document.createElement('div');tools.className='noPrint';tools.id='compare26';
  const group=document.createElement('div');group.className='buttons';tools.append(group);
  function action(label,id,callback,parent=group){
   const b=document.createElement('button');b.type='button';b.id=id;b.textContent=label;
   b.onclick=()=>{if(!dirty&&!busy)callback(b)};parent.append(b);return b
  }
  const photo=fig.querySelector('img'),label=fig.querySelector('figcaption'),title=label.textContent;
  const sw=action('对比原图','toggle26',()=>{
   if(fig.classList.contains('is-original'))restore();
   else{photo.src=files.photo;photo.alt=label.textContent=current.view?.aiSource?'AI 生成 · 场地底图':'场地原图';sw.textContent='返回布置效果';fig.classList.add('is-original')}
  });
  restore=()=>{if(fig.classList.contains('is-original')){photo.src=files.after;photo.alt=label.textContent=title;sw.textContent='对比原图';fig.classList.remove('is-original')}};
  action('下载效果 JPG','open26',()=>studio.preview(files.after));
  if(current.shot){
   if(current.edited)action('恢复本机合成','reset26',()=>{current.shot=current.local;delete current.local;current.edited=false;draw26('已恢复本机合成。')});
   else action('AI 精修','enhance26',()=>{
    const token=rev;studio.refine(current,jpg=>{if(rev!==token||dirty)return;current.local=current.shot;current.shot=jpg;current.edited=true;draw26('已采用 AI 精修图，请复核图中文字。')})
   },tools)
  }
  fig.after(tools)
 }
 function offer26(g){
  aiCompare?.abort();
  const token=rev,s=current,choices=options26(s,g);
  if(!choices.length&&!seatIssue26(g))return;
  const panel=document.createElement('details');panel.className='layoutCompare26 noPrint';
  panel.open=!!seatIssue26(g);
  const title=document.createElement('summary');
  title.textContent=choices.length?'比较排座与分场方案 · '+choices.length+' 个可选布局':'当前位置无法满足容量或席数';
  panel.append(title);
  $('out').querySelector('.run26').after(panel);
  function add(tag,txt,root=panel,cls=''){
   const el=document.createElement(tag);el.textContent=txt;el.className=cls;
   if(tag==='button')el.type='button';root.append(el);return el
  }
  if(!choices.length){
   add('p','现有入口、障碍或可用面积限制了排座。请核对实测尺寸与照片校准，调整点位、人数或更换场地。',panel,'note');return
  }
  add('p','按同一场地、同一租期重排，保留入口和禁布区。差额对比当前含税估算，分场增加的人工与场租另计。',panel,'note');
  const stack=add('div','',panel,'options26');
  const label={wide:'宽松排座',standard:'标准排座',manual:'自定间距'};
  choices.forEach(({next,g:test},i)=>{
   const id=String.fromCharCode(65+i),q=test.seats,diff=test.total-g.total;
   const row=add('section','',stack,'variant26'),head=add('div','',row,'variantMain26');
   const preview=add('figure','',head,'variantPreview26');preview.innerHTML=miniPlan26(next,test);
   const left=add('div','',head);
   add('strong',id+' · '+(q.target?label[next.seatSpacing]:'站席轮换')+'　'+test.rounds+' 场',left);
   add('div','每场至多 '+test.peak+' 人　'+(q.target?'实排 '+q.positions.length+' 席':'全站席'),left);
   if(q.target)add('small',spacingText26(q),left);
   const price=add('div','',row,'variantCost26');
   add('strong',coin(test.total),price);
   add('small',diff?(diff<0?'节省 ':'增加 ')+coin(Math.abs(diff)):'总价不变',price);
   const use=add('button','采用 '+id,row);
   use.onclick=()=>{
    if(dirty||busy||token!==rev)return;
    $('rounds').value=next.rounds;$('seatSpacing').value=next.seatSpacing;seatHint();
    change();$('form').requestSubmit()
   }
  });
  add('small','紫色为物料，绿色为座椅，橙色为入口，红色为禁布区。按面积估算舒适度，场地核定容量及通行条件需另行复核。');
  if(!cfDB.enabled)return;
  const command=add('div','',panel,'decide26'),ask=add('button','AI 比较并推荐',command);
  add('small','仅发送场地尺寸、人数、席位、过道、入口方位、禁布区数量及分场数据。',command);
  const answer=add('p','',panel,'answer26');answer.hidden=true;answer.setAttribute('role','status');
  ask.onclick=async()=>{
   if(dirty||busy||rev!==token||ask.disabled)return;
   ask.disabled=true;
   try{if(await window.cfDB?.checkExternal?.()===false)return}
   catch{answer.hidden=false;answer.textContent='未能核对项目隐私设置，已暂停请求。';return}
   finally{ask.disabled=false}
   if(dirty||busy||rev!==token)return;
   const prompt=geometry26(s,choices);
   if(!confirm('是否将以下布局数据发至已配置的 AI 服务？可能消耗模型额度。不会附加项目名、照片、需求原文或价格。\n\n'+prompt))return;
   ask.disabled=true;answer.hidden=false;answer.textContent='正在比较现场条件与分场安排…';
   const ctl=aiCompare=new AbortController();
   const timer=setTimeout(()=>ctl.abort(),95000);
   try{
    const res=await fetch('/saig',{method:'POST',headers:{'Content-Type':'application/json','X-SAIG':'local'},
     body:JSON.stringify({id:26,kind:'text',text:prompt}),signal:ctl.signal});
    const data=await res.json();
    if(!res.ok||!String(data.text||'').trim())throw Error(data.error||'AI 未返回建议');
    if(rev===token)answer.textContent='AI 建议 · 采用前请核对实际布局\n'+data.text
   }catch(e){
    if(rev===token)answer.textContent=(e.name==='AbortError'?'比较超时':e.message)+'。可直接按上方实算结果选择。'
   }finally{clearTimeout(timer);ask.disabled=false}
  }
 }
 function draw26(note='',restoring=false){
  studio.cancel();$('empty26').hidden=true;ready26(true);dirty=false;rev++;mode='keep';clearPlan=false;
  $('plan').value='';$('out').classList.remove('obsolete','unrelated');notify('');
  for(const [k,v] of Object.entries(seatBudget26))current[k]??=v;
  const computed=generate(current),hold=block26(computed);
  const mustSave=stamp26(current,stored,computed);
  if(restoring&&!mustSave&&!cfDB.dirty)savedRev=current.sourceRev;
  const gate=()=>{
   if(dirty||busy)throw Error('请先更新提案，再交给其他工具。');
   if(hold)throw Error(hold);
   if(cfDB.enabled&&(savedRev!==current.sourceRev||cfDB.dirty))throw Error('请等待方案保存成功再交接。');
   return computed
  };
  window.briefData=()=>{gate();return handoff(current)};
  window.printData26=()=>{
   const items=printItems26(gate());
   if(!items.length)throw Error('本次方案没有主背景、打卡墙或导视牌，请先添加可印制点位。');
   return {title:current.title,sourceRev:current.sourceRev,items}
  };
  window.siteData=async()=>{
   window.briefData();
   const version=rev,s=current,g=generate(s);
   const pics=await pointRefs26(s,g);
   if(dirty||busy||current!==s||version!==rev)throw Error('提案已变化，请重新生成施工交接单。');
   if(!Array.isArray(pics)||pics.length!==g.items.length)throw Error('点位参考图生成不完整，已暂停交接。');
   return {format:'CF-SITE-1',title:s.title,sourceRev:s.sourceRev,points:g.items.map((it,i)=>({name:it.name,ref:pics[i]}))}
  };
  fields.forEach(k=>$(k).value=current[k]);current.prices.forEach((v,i)=>$('p'+i).value=v);
  for(const k of Object.keys(seatSettings26))$(k).value=current[k];
  $('rounds').value=current.rounds;$('chairSource').value=current.chairSource;$('chairPrice').value=current.chairPrice||'';
  seatMode.value=current.seatMode;seatCount.value=current.seatMode==='fixed'?current.seatCount:'';seatHint();
  box.forEach((k,i)=>$(k).value=current.bounds[i]);bounds();current.choices.forEach((v,i)=>$('include'+i).value=v);
  $('out').innerHTML=render26(current);thumb();compare();offer26(computed);
  $('print').textContent=hold?'打印草案':'打印 / PDF';
  $('download').textContent=hold?'导出草案':'导出提案';
  for(const id of ['send27','send28','send29','pass','sitePass']){
   const b=$(id);if(b){b.dataset.normalTitle??=b.title;b.disabled=!!hold;b.title=hold||b.dataset.normalTitle}
  }
  const updated=rev;
  drawingTools26(current,()=>!busy&&!dirty&&updated===rev);
  let state='仅保留在当前页面，请及时导出。';
  if(cfDB.enabled){
   const {original,...snapshot}=current;
   stored=structuredClone(snapshot);$('erase26').hidden=false;
   state='正在保存本机方案…';
   if(restoring&&!mustSave&&!cfDB.dirty)state='已恢复本机方案。';
   else cfDB.save(snapshot).then(()=>{savedRev=snapshot.sourceRev;if(updated===rev)$('msg').textContent=note+'方案已保存至本机项目库。'}).catch(e=>{if(updated===rev)notify(e.message,true)})
  }else if(current.photo||current.plan){}
  else if(persist(key,current)){stored=structuredClone(current);state='尺寸方案已保存在本机。'}$('resume26').hidden=true;
  $('msg').textContent=note+state
 }
 function discard(obj){for(const field of ['plan','planSample','photo','demo','red','shot','edited','view','local','original','labelVersion'])delete obj[field]}
 $('usePhoto').onclick=()=>{
   const src=current.photo;if(!src)return;
  mode='recalibrate';studio.inspect(src,current);mode='keep'
 };
 $('forget').onclick=()=>{
  if(!studio.within()&&!current.photo&&!current.plan){$('title').focus();return}
  if(!confirm('移除场地照片与底图，仅保留尺寸和表单信息？'))return;
  studio.cancel();mode='size';clearPlan=true;$('plan').value='';
  thumb();change();$('out').classList.add('unrelated');$('form').requestSubmit()
 };
 $('clearPlan').onclick=()=>{
  clearPlan=true;$('plan').value='';$('assets').querySelector('summary').textContent='平面图与禁布区 · 待清除';
  change()
 };
 $('plan').onchange=()=>{change();$('assets').querySelector('summary').textContent='平面图与禁布区 · 待导入'};
 $('form').oninput=()=>change();
 $('form').addEventListener('invalid',ev=>{const panel=ev.target.closest('details');if(panel)panel.open=true},true);
 $('form').onsubmit=async e=>{
  e.preventDefault();if(busy)return;
  let next={...current},note='';
  next.rounds=$('rounds').valueAsNumber;
  next.chairSource=$('chairSource').disabled?'own':$('chairSource').value;
  next.chairPrice=next.chairSource==='rent'?$('chairPrice').valueAsNumber:0;
  for(let k of fields)next[k]=$(k).type==='number'?+$(k).value:$(k).value.trim();
  next.seatSpacing=$('seatSpacing').value;
  for(const k of seatDims)next[k]=next.seatSpacing==='manual'&&!$(k).disabled?$(k).valueAsNumber:seatSettings26[k];
  next.seatMode=seatMode.value;next.seatCount=readSeats().seatCount;
  if(!next.title||!next.brief)return alert('请填写活动名称及需求。');
  next.prices=stock.map((_,i)=>+$('p'+i).value);
  next.choices=stock.map((_,i)=>$('include'+i).value);
  next.bounds=next.obstacle==='manual'?box.map(k=>+$(k).value):[0,0,1,1];
  const diff=['w','h','z'].some(k=>next[k]!==current[k]),file=$('plan').files[0];
  const token=rev;
  busy=true;dirty=true;notify('正在校验点位与计算报价…');
  try{
   await studio.ready();if(rev!==token)return;
   let pending=studio.selected();
   const prev=attached26(current);
   if(mode==='size')discard(next);
   if(pending){
    if(mode==='upload')discard(next);
    delete next.demo;Object.assign(next,pending);
    if(mode!=='upload'&&!clearPlan&&!file&&prev.plan){next.plan=prev.plan;next.planSample=!!current.planSample}
   }else if(diff&&(next.photo||next.plan)&&!confirm('尺寸已调整。确认仍是同一场地并继续使用当前图片？')){
     notify('请更换场地照片或选择仅用尺寸规划。');return
   }
   if(clearPlan||(!file&&['w','h'].some(k=>current[k]!==next[k]))){if(next.plan)note='底图已清除。';delete next.plan;delete next.red;delete next.planSample}
   if(file){
    const canvas=await imageFrom(file,2800);if(token!==rev)return;
    next.planSample=false;
    next.plan=canvas.toDataURL('image/jpeg',.94);
    if(next.plan.length>4450000)next.plan=canvas.toDataURL('image/jpeg',.78);
    next.red=mark26(canvas);
    if(Math.abs(canvas.width/canvas.height/(next.w/next.h)-1)>.08&&!confirm('底图长宽比与净尺寸差异超过 8%，继续将按输入尺寸拉伸铺底。确定继续？')){notify('请修正场地尺寸或底图。');return}
   }
   if(token!==rev)return;
   const g=generate(next);
   if(!valid26(next))throw Error('请检查场地、价格和图片输入。');
   if(next.photo){
    if(!pose26(next))throw Error('请先校正场地照片。');
    if(!g.items.length&&!g.seats.positions.length)throw Error('没有可显示的物料或座椅，请保留一个点位或指定排座。');
    const unchanged=!file&&!pending&&!clearPlan&&['title','brief','theme','n','rounds','seatMode','seatCount',...Object.keys(seatSettings26),'entry','obstacle','w','h','z','choices','bounds'].every(k=>JSON.stringify(next[k])===JSON.stringify(current[k]));
    if(!unchanged||!next.shot){
     notify('正在按场地原图合成灯光、材质与阴影…');delete next.local;
     await studio.create(next,g);if(token!==rev)return;
    }
    note+=next.edited?'已保留精修图。':'已完成照片合成。'
   }
   if(next.plan)note+='底图识别 '+planRegions26(next.red).length+' 处红色禁布区。请核对数量和范围。';
   await prepareImages26(next);if(token!==rev)return;
   current=next;draw26(note);$('out').scrollIntoView({block:'start'})
  }catch(err){if(token!==rev)return;const msg=err.name==='EncodingError'?'图片损坏或格式不支持，请更换图片。':err.message;notify(msg,true);alert(msg)}finally{busy=false}
 };
 function reset26(){
  aiCompare?.abort();rev++;studio.cancel();current=blank26();mode='keep';clearPlan=false;dirty=true;
  $('form').reset();$('out').replaceChildren();$('out').classList.remove('obsolete','unrelated');
  $('empty26').hidden=false;$('current26').replaceChildren();$('usePhoto').hidden=true;
  $('assets').querySelector('summary').textContent='平面图与禁布区';
  $('msg').textContent='';notify('');ready26(false);
  $('resume26').hidden=!valid26(stored);$('erase26').hidden=!stored||!cfDB.enabled;
  stock.forEach((x,i)=>$('p'+i).value=x[2]);$('tax').value=6;
  seatDims.forEach(k=>$(k).value=seatSettings26[k]);
  box.forEach((k,i)=>$(k).value=current.bounds[i]);bounds();seatHint();
  window.printData26=window.briefData=window.siteData=()=>{throw Error('请先生成方案。')};
  window.scrollTo(0,0)
 }
 $('new26').onclick=()=>{if(!busy&&confirm('新建方案会清空本页内容，请先导出需要保留的资料。'))reset26()};
 async function reopen26(){
  const next=structuredClone(stored),token=rev;busy=true;
  try{
   await prepareImages26(next);if(token!==rev)return;
   current=next;draw26('',true);window.scrollTo(0,0)
  }catch(e){notify('未能恢复图片标识，请重新打开项目。'+e.message,true)}
  finally{busy=false}
 }
 $('resume26').onclick=()=>{if(!busy&&confirm('恢复上次方案并替换本页内容？'))return reopen26()};
 $('erase26').onclick=async()=>{
  if(busy||!confirm('清除当前方案与本机项目库中的场地图和提案？此操作不可撤销。'))return;
  busy=true;
  try{await cfDB.save(null);stored=null;reset26()}catch(e){notify(e.message,true)}finally{busy=false}
 };
 window.addEventListener('beforeprint',()=>{if(!document.body.classList.contains('cfHDPrinting'))restore()});
 $('print').onclick=()=>{if(dirty||busy)return alert('请先更新提案。');restore();window.print()};
 $('download').onclick=()=>{
  if(dirty||busy)return alert('请先更新提案。');
  const css=Array.from(document.styleSheets).filter(sheet=>!sheet.ownerNode?.hasAttribute('data-cf-appearance')&&!$('out').contains(sheet.ownerNode)).flatMap(sheet=>{try{return Array.from(sheet.cssRules,x=>x.cssText)}catch{return []}}).join('\n');
  saveFile(block26(generate(current))?'活动布置草案.html':'活动布置提案.html',export26(current,css),'text/html')
 };
 if(cfDB.enabled)stored=await cfDB.ready;
 reset26();if(cfDB.enabled&&valid26(stored)){await reopen26()}else {
   const name=await cfDB.projectName?.();
   if(name&&name!=='首个项目'&&!$('title').value)$('title').value=name.slice(0,34);
   queueMicrotask(()=>ready26(false))
 }
}
if(typeof document!=='undefined')init26();

