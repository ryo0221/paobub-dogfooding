import * as K from '../../.paobub/cad/kit.mjs';
import {writeFileSync} from 'node:fs';

const dir='cad/airframe-model';
const components=[], joints=[], forms=['飛行','格納','引き渡し'].map(name=>({name,pose:{}}));
function component(id,name,...shapes){components.push({id,name,shapes});}
function joint(id,name,parent,child,type,at,axis,poses){
  joints.push({id,name,type,parent,child,at:at.map(v=>v/1000),axis});
  forms.forEach(({pose},i)=>pose[id]=poses[i]);
}
function save(){
  // 形は mm、関節原点は m。吊索の各節で座標の丸め幅をそろえる。
  const rounded=JSON.parse(JSON.stringify(components,(k,v)=>typeof v==='number'?+v.toFixed(6):v));
  const axes=joints.map(j=>({...j,at:j.at.map(v=>+v.toFixed(9))}));
  writeFileSync(dir+'/model.json',JSON.stringify({dir,components:rounded,joints:axes,forms}));
}

// 機体の寸法は脚底基準の mm。地面は引き渡し時のケース底。
const links=32, length=21, base=links*length-28, rad=Math.PI/180;
const white='#F5F9FF', flame='#FF610C', amber='#FF9925',
      ink='#142339', rubber='#101924', steel='#516983', carbon='#293F56',
      silver='#8FA9C0', lime='#DDFB17', lemon='#FFF029', teal='#18E2DF', light='#D4FFFF';
const z0=z=>(base+z)/1000;
function fixed(id,name,shapes,parent='hull'){
  component(id,name,...shapes);
  joint('fix-'+id,name+' 固定座',parent,id,'slider',[0,0,base],'z',[0,0,0]);
  joints.at(-1).limits={distance:[0,0]};
}
function pivot(id,name,parent,child,at,axis,values){
  joint(id,name,parent,child,'revolute',[at[0],at[1],at[2]+base],axis,values);
}
const block=(id,c,x,y,z,w,l,h)=>K.box(id,c,[(x-w/2)/1000,(y-l/2)/1000,z0(z)],[(x+w/2)/1000,(y+l/2)/1000,z0(z+h)]);
const Z=(id,c,secs)=>K.lz(id,c,secs.map(([z,x,y,a,b=a,n=2,r=0])=>({z:z0(z),x:x/1000,y:y/1000,a:a/1000,b:b/1000,n,r})));
const Y=(id,c,secs)=>K.ly(id,c,secs.map(([y,x,z,a,b=a,n=2,r=0])=>({y:y/1000,x:x/1000,z:z0(z),a:a/1000,b:b/1000,n,r})));
const oval=(id,c,x,y,z,h,a,b=a,n=2)=>Z(id,c,[[z,x,y,a,b,n],[z+h,x,y,a,b,n]]);
const disc=(id,c,x0,x1,y,z,r)=>K.disc(id,c,x0/1000,x1/1000,y/1000,z0(z),r/1000);
const xy=(id,color,pts,z,h)=>({id,color,plane:'xy',pts,span:[z+base,z+h+base]});
const xz=(id,color,pts,y,t)=>({id,color,plane:'xz',pts:pts.map(([x,z])=>[x,z+base]),span:[y,y+t]});
function skin(z,w,F,B,n){
  return {z:z.map(z0),w:w.map(v=>v/1000),F:F.map(v=>v/1000),B:B.map(v=>v/1000),
    nf:z.map(()=>n),nb:z.map(()=>n+.35)};
}
// 外皮の超楕円を正面座標から逆算し、板の投影幅を高さごとに指定する。
function frontTrim(id,color,L,cx,cz,width,height,r,lift,thickness,sections=13){
  const N=13;
  const surface=(z,x,h)=>{
    const f=values=>K.cr(L.z,values,z),w=f(L.w),F=f(L.F),B=f(L.B),n=f(L.nf);
    const y=(F+B)/2-(B-F)/2*(1-(Math.abs(x)/1000/w)**n)**(1/n);
    return [x/1000,y-h];
  };
  const section=t=>{
    const d=Math.max(0,r-height*Math.min(t,1-t));
    // surfPlate は最後の点間隔の45%ずつ両端を延ばして側縁を丸める。
    const a=(width/2-r+Math.sqrt(r*r-d*d))/(1+.9/(N-1));
    return [cx-a,cx+a];
  };
  return K.surfPlate(id,color,'xy',z0(cz-height/2),z0(cz+height/2),
    surface,section,lift/1000,thickness/1000,1,sections,N);
}
// 板の四隅に同じ半径を持たせる。座標は各面の平面内の mm。
function plaque(w,lo,hi,r){
  return [[w-r,lo+r],[w-r,hi-r],[-w+r,hi-r],[-w+r,lo+r]].flatMap(([x,z],i)=>
    Array.from({length:6},(_,k)=>{
      const a=(i-1+k/5)*Math.PI/2;
      return [x+r*Math.cos(a),z+r*Math.sin(a)];
    }));
}
// 正面と側面の角丸長方形に共通の高さで水平断面を取る。
function roundedSkin(lo,hi,w,l,r,n,count){
  const z=Array.from({length:count},(_,i)=>lo+(hi-lo)*i/(count-1));
  const inset=z.map(h=>r-Math.sqrt(r*r-Math.max(0,r-Math.min(h-lo,hi-h))**2));
  return skin(z,inset.map(d=>w/2-d),inset.map(d=>d-l/2),inset.map(d=>l/2-d),n);
}
// 取付面を越えないよう、角の円弧を等角に割って断面間を直線で結ぶ。
function roundedSections(x,y,lo,hi,a,b,r,n=2){
  const intervals=12;
  const lower=Array.from({length:intervals+1},(_,i)=>{
    const t=i*Math.PI/(2*intervals),d=r*(1-Math.sin(t));
    return [lo+r*(1-Math.cos(t)),x,y,a-d,b-d,n];
  });
  const upper=lower.slice().reverse().map(([z,...section])=>[lo+hi-z,...section]);
  // 上下の円弧が中央で接するときは、共通の断面を一度だけ使う。
  if(hi-lo===2*r) upper.shift();
  return [...lower,...upper];
}
function roundedBody(id,color,...params){
  return {...Z(id,color,roundedSections(...params)),ruled:true};
}
// 押し出した板を正面または側面から丸める。円弧の両端は板の外へ延ばす。
function roundCorners(plate,plane,span,mid,half,r){
  const [lo,hi]=plate.span;
  plate.cuts=[-1,1].flatMap(u=>[-1,1].map(v=>{
    const x=mid+u*(half-r),z=v<0?lo+r:hi-r;
    const arc=Array.from({length:9},(_,i)=>[x+u*r*Math.cos(i*Math.PI/16),z+v*r*Math.sin(i*Math.PI/16)]);
    return {plane,span,pts:[...arc,[x,z+v*(r+2)],[x+u*(r+2),z+v*(r+2)],[x+u*(r+2),z]]};
  }));
  return plate;
}
const deck=roundedSkin(224,300,236,418,37,2.35,9);
// 側面の分割線。前後の端は機体の中心からの距離で定め、外皮をまたぐ厚みを持たせる。
function lowerTrim(s){
  const section=values=>1000*K.cr(deck.z,values,z0(241));
  const w=section(deck.w),fore=section(deck.F),aft=section(deck.B);
  const edge=Array.from({length:49},(_,i)=>{
    const y=-167+314*i/48, n=y<0?2.35:2.7;
    return [s*w*(1-(y/(y<0?fore:aft))**n)**(1/n),y];
  });
  return xy('chin'+s,carbon,[...edge.map(([x,y])=>[x+2*s,y]),
    ...edge.reverse().map(([x,y])=>[x-2*s,y])],240.15,1.7);
}
// 前照灯の背面に沿う濃紺の帯。左右の端にも厚みを残し、上下に押し出す。
const visorEdge=[[0,-212],[20,-210.8],[35,-207],[50,-200],[64,-189],
  [76,-175],[86,-159],[89,-152],[89,-142],[76,-158],[50,-181],[20,-190],[0,-191]];
const visor=xy('visor',ink,[...visorEdge,...visorEdge.slice(1,-1).reverse().map(([x,y])=>[-x,y])],246,34);
const hull=[K.lines('keel',white,deck,1,deck.z.length),
  roundCorners(visor,'xz',[-220,-130],0,89,16),
  K.plate('tail',flame,deck,z0(240),z0(286),t=>[59-9*t,121+9*t],-.001,.005),
  oval('battery-bed',ink,0,0,300,4,75,135,3.5),
  Y('eye-housing',ink,[[-218,0,263,17,16],[-210,0,263,20,16],[-196,0,263,21,16]]),
  Y('optic',silver,[[-226,0,263,14],[-222,0,263,15],[-217,0,263,16]]),
  Y('glass','#117686',[[-230,0,263,11],[-228,0,263,12.8],[-225,0,263,13]]),
  Y('highlight',light,[[-231,-3,267,2,1.6],[-229,-3,267,3,2.2]])];
for(const s of [-1,1]){
  const side=[-150,-133,-110,-75,-38,0,38,75,110,135,152,166].map(y=>{
    const n=y<0?2.35:2.7;
    return [s*(4+118*(1-(Math.abs(y)/209)**n)**(1/n)),y];
  });
  const panel=xy('swoop'+s,flame,[...side,...side.slice().reverse().map(([x,y])=>[x-20*s,y])],246,40);
  hull.push(roundCorners(panel,'yz',[-132,132],8,158,19),
    lowerTrim(s),
    frontTrim('daylight'+s,light,deck,s*49,263,52,9,3,3,5,9),
    K.plate('tail-light'+s,lemon,deck,z0(256),z0(268),t=>[64+4*t,81+2*t],.003,.006,s));
  for(const d of [-1,1]){
    const x=s*152,y=d*96,tag=(d<0?'f':'b')+(s>0?'l':'r');
    hull.push(xy('spar-'+tag,carbon,[[63,48],[147,71],[168,87],[161,113],[73,124]].map(([a,b])=>[s*a,d*b]),261,21),
      oval('bearing-'+tag,ink,x,y,260,22,26),
      oval('lock-'+tag,flame,x,y,256,4,14));
  }
}
component('hull','流線形の胴体・肩・前照灯・監視カメラ',...hull);
const cover=roundedSkin(304,374,140,284,27,4.2,21);
const battery=[roundedBody('pack',white,0,0,304,374,70,142,27,4.2),
  {...frontTrim('orange-spine',flame,cover,0,340,78,62,18,-2,4,29),ruled:true},
  roundedBody('lid',flame,0,0,374,380,35,107.5,3,3.4),
  oval('display',ink,0,41,380,1.8,16,43,3.8)];
for(let i=0;i<5;i++)battery.push(oval('bar'+i,teal,0,14*i+13,381.8,.8,8.8,4,3.8));
for(const s of [-1,1]){
  const panel=(id,color,x1,x2,pts)=>({id:id+s,color,plane:'yz',pts:pts.map(([y,z])=>[y,z+base]),
    span:[s*x1,s*x2].sort((a,b)=>a-b)});
  battery.push(panel('grip',ink,53,72,plaque(89,313.5,338.5,8)),
    panel('catch',flame,72,75,plaque(22.5,320,332,3).map(([q,z])=>[q-42,z])));
  for(let k=0;k<4;k++)battery.push(panel('vent'+k,silver,72,73,
    [[-2,320],[2,320],[10,332],[6,332]].map(([y,z])=>[y+15*k,z])));
}
battery.push(xy('shield',white,[[-23,-71],[0,-84],[23,-71],[23,-46],[15,-31],[0,-22],[-15,-31],[-23,-46]],380,1.5),
  xy('bolt',flame,[[1,-75],[-15,-49],[-3,-49],[-8,-32],[14,-59],[2,-59],[11,-75]],381.5,1));
fixed('battery','上面着脱式電池・残量灯',battery);

for(const s of [-1,1]){
 const x=183*s;
 const gear=[{...Y('ski',ink,[[-206,x,33,6,6],[-180,x,15,11,9],
   [180,x,15,11,9],[206,x,33,6,6]]),ruled:true}];
 for(const d of [-1,1]){
   const n=d>0?'aft':'fore';
   const strut=(z,a,b=a)=>[z,s*(183-73*(z-17)/204),d*(144-54*(z-17)/204),a,b];
   // 斜めの中心線に直交する幅を正面・側面とも19 mmにする。
   const boot=z=>strut(z,9.5*Math.hypot(1,73/204),9.5*Math.hypot(1,54/204));
   gear.push(roundedBody(n+'-pad',rubber,x,d*144,0,12,13,29,5,3.1),
     Z(n+'-leg',white,[strut(53,10),strut(221,10)]),
     roundedBody(n+'-sleeve',carbon,110*s,90*d,205,221,15.5,23,6,3),
     Z(n+'-boot',flame,[boot(17),boot(53)]));
   components[0].shapes.push(Z(n+'-socket'+s,carbon,[[221,110*s,d*90,16,25],[241,99*s,d*84,19,28],[260,91*s,d*82,20,30]]));
 }
 fixed(s>0?'leg-l':'leg-r',(s>0?'左':'右')+'脚・スキッド',gear);
}

// 腕の角形管の断面 24 × 28 × 1.5。軸間 230、展開時は横軸から 48 度。
for(const s of [-1,1])for(const d of [-1,1]){
  const x=s*152,y=d*96,tag=(d<0?'f':'b')+(s>0?'l':'r'),side=(s>0?'左':'右')+(d<0?'前':'後');
  const u=s*Math.cos(48*rad),v=d*Math.sin(48*rad),L=230;
  const X=x+L*u,Ym=y+L*v;
  const uv=(l,w)=>[x+l*u-w*v,y+l*v+w*u];
  const bar=(id,c,l0,l1,w0,w1,z,h)=>xy(id,c,[uv(l0,w0),uv(l1,w0),uv(l1,w1),uv(l0,w1)],z,h);
  const arm=[oval('collar',silver,x,y,282,4,25),
    roundedBody('knuckle',flame,x,y,286,317,23,23,5),
    oval('cap',ink,x,y,317,4,20),oval('pin',silver,x,y,321,4,9),
    bar('top',white,0,L,-12,12,313.5,1.5),bar('bottom',carbon,0,L,-12,12,287,1.5),
    bar('web-a',white,0,L,-12,-10.5,288.5,25),bar('web-b',white,0,L,10.5,12,288.5,25),
    bar('root',flame,12,23,-13,13,286,31),bar('lock',ink,23,26,-12.5,12.5,286,30),
    bar('conduit',ink,26,200,-3.8,3.8,315,1),
    bar('seat',carbon,199,L,-13,13,286,30),
    roundedBody('nacelle',flame,X,Ym,274,322,32,32,15),
    oval('mount',ink,X,Ym,319,3,24),oval('bezel',ink,X,Ym,273,2,17),
    roundedBody('lamp',d<0?teal:amber,X,Ym,261,273,22,22,6)];
  component('arm-'+tag,side+' 折り畳み腕・軸受・識別灯',...arm);
  const angle=s*d*42;
  pivot('fold-'+tag,side+' ヒンジ','hull','arm-'+tag,[x,y,286],'z',[0,angle,0]);
  joints.at(-1).limits={angle:[Math.min(0,angle),Math.max(0,angle)]};
  const motor=[oval('foot',silver,X,Ym,322,4,24),
    oval('core',ink,X,Ym,326,22,27.8),oval('copper','#E6843F',X,Ym,330,3,28),
    roundedBody('bell',carbon,X,Ym,347,356,24.5,24.5,4),
    oval('boss',silver,X,Ym,356,7,10),oval('stud',ink,X,Ym,363,4,7)];
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    motor.push(oval('slot'+i,silver,X+27.3*Math.cos(a),Ym+27.3*Math.sin(a),336,9,1));
  }
  fixed('motor-'+tag,side+' ブラシレスモーター',motor,'arm-'+tag);
  const blades=[oval('hub',ink,X,Ym,367,18,17),
    roundedBody('cap',flame,X,Ym,384,392,11.5,11.5,4)];
  for(const t of [-1,1]){
    // ねじりと後退角を持つ二枚翼。対角の二基ずつで反転。
    const wing=(id,c,secs)=>Y(id+t,c,secs.map(([r,a,b,w,k])=>[Ym+t*r,X+t*w*s*d,375,a,b,2.25,t*s*d*k]).sort((a,b)=>a[0]-b[0]));
    // 最小停止角24°でも翼弦が翼端の投影を越えないよう、最後の1.8 mmは厚みを保って平面で絞る。
    const radius=228.6, capLength=1.8, halfTip=.75, join=radius-capLength;
    const taper=r=>(radius-r)*halfTip/capLength;
    const start=[196,14,2.5,0,8],stripe=[radius*.88,taper(radius*.88),2.4,0,7];
    blades.push(wing('blade',carbon,[[8,8,4,0,0],[26,10,4,1,20],[49,16,3.6,6,23],
      [85,21,3.3,10,17],[130,19,3,7,12],[166,16,2.7,1,9],start]),
      wing('stripe',white,[start,stripe]),
      {...wing('tip',flame,[stripe,[215,taper(215),1.8,0,6],[224,taper(224),1.1,0,5],
        [join,halfTip,.65,0,4]]),ruled:true},
      xy('edge'+t,flame,[[X-t*halfTip,Ym+t*join],[X+t*halfTip,Ym+t*join],
        [X,Ym+t*radius]],374.35,1.3));
  }
  component('rotor-'+tag,side+' 18インチ二枚翼',...blades);
  const phase=d<0?-s*57:s*66;
  pivot('spin-'+tag,side+' 主軸','motor-'+tag,'rotor-'+tag,[X,Ym,367],'z',[phase,-50-angle,phase]);
}

// 吊具はふたの中心、握りは背面。
const gripY=137, gripZ=124;
// 本体・合わせ目・ふたを共通の輪郭から分け、合わせ目の上端でも半径17 mmの丸みを保つ。
const caseSections=roundedSections(0,0,32,136,108,81,17);
const wallStart=47.9;
for(const z of [wallStart,115.5,120.5]){
  const d=17-Math.sqrt(17**2-Math.max(0,49-z,z-119)**2);
  caseSections.push([z,0,0,108-d,81-d]);
}
caseSections.sort((a,b)=>a[0]-b[0]);
// 水平断面は角だけを丸め、表示板の両端まで平らな面を残す。
function caseBand(id,color,lo,hi){
  const loft=caseSections.filter(([z])=>lo<=z&&z<=hi).map(([z,,,w,l])=>{
    const quarter=[[w,0],[w,l*.45],[w,l-19],[w,l-10],[w-3,l-3],
      [w-10,l],[w-19,l],[w*.45,l],[0,l]];
    const half=[...quarter,...quarter.slice(1,-1).reverse().map(([x,y])=>[-x,y])];
    const pts=[...half,...half.map(([x,y])=>[-x,-y])];
    return {plane:'xy',w:base+z,pts};
  });
  return {id,color,loft,ruled:true};
}
const shell=xy('shell',lime,plaque(108,-81,81,10),wallStart,115.5-wallStart);
// 表示板と同じ輪郭で座を切る。板の面から外形までの0.75 mmに文字と稲妻を収める。
shell.cuts=[];
function plaqueSeat(panel,side){
  const b=Math.max(...panel.span.map(v=>v*side));
  shell.cuts.push({plane:panel.plane,pts:panel.pts,
    span:[b-.5,b+5].map(v=>v*side).sort((x,y)=>x-y)});
  return panel;
}
const cargo=[caseBand('base',lime,32,wallStart),shell,
  caseBand('seam',ink,115.5,120.5),
  caseBand('lid',lemon,120.5,136),
  oval('keeper',silver,0,0,136,4,22),
  plaqueSeat(xz('face',lemon,plaque(89,48,106,7),-80.25,7.25),-1),
  plaqueSeat(xz('rear',lemon,plaque(76,48.5,79.5,7),72,8.25),1),
  disc('grip',flame,-64,64,gripY,gripZ,11)];
for(const s of [-1,1]){
  cargo.push(Y('handle'+s,ink,[[75,s*64,91,8,9.06],[gripY,s*64,gripZ,8,9.06]]),
    K.disc('end'+s,flame,.055,.073,gripY/1000,z0(gripZ),.012,s),
    K.disc('insert'+s,ink,.073,.074,gripY/1000,z0(gripZ),.006,s),
    ...[38,45].map(a=>K.disc('rib'+s+'-'+a,ink,a/1000,(a+2)/1000,gripY/1000,z0(gripZ),.0115,s)),
    block('catch'+s,ink,65*s,-78,105,20,7,21),block('tab'+s,flame,65*s,-81.5,105,18,1,20),
    oval('foot'+s,rubber,68*s,0,28,6,15.5,59,4));
}
// ハート内で稲妻の周りに地色を残す。箱底を原点に四面の字形を配置。
function label(project,side=false){
  const x0=side?-44:-58;
  const lobe=Array.from({length:11},(_,i)=>{
    const t=i/10,u=1-t;
    return [-17*u**3-75*u*u*t-27*u*t*t,51*u**3+198*u*u*t+219*u*t*t+62*t**3];
  });
  const heart=[[0,29],...lobe,...lobe.slice(0,-1).reverse().map(([x,z])=>[-x,z])];
  const icon=(id,c,pts)=>cargo.push(project(id,c,pts.map(([u,v])=>[u+x0,v+28])));
  icon('heart',ink,heart);
  icon('flash',white,[[.6,60],[-8.8,48.5],[1,48.5],[-3.5,40],[-.7,38.4],[7,51.5],[-3,51.5],[3.4,60]]);
  const glyph=(id,poly,c=ink)=>cargo.push(project(id,c,poly.map(([x,z])=>
    [(side?-18:-27)+(x+29)*(side?.60:.74),62+(z-55)*(side?.60:.74)])));
  glyph('A',[[-29,55],[-16,96],[-5,96],[8,55],[-2,55],[-5,63],[-17,63],[-19,55]]);
  glyph('counter',[[-14.8,71],[-11,84],[-7,71]],lemon);
  glyph('E',[[12,55],[12,96],[42,96],[42,87],[22,87],[22,80],[39,80],[39,71],[22,71],[22,64],[42,64],[42,55]]);
  const curve=(x,r,h)=>Array.from({length:15},(_,i)=>{
    const a=Math.PI*(i/14-.5);return [x+r*Math.cos(a),75.5+h*Math.sin(a)];
  });
  glyph('D',[[48,55],...curve(61,20,20.5),[48,96]]);
  glyph('hole',[[58,64],...curve(61,10,11.5),[58,87]],lemon);
}
label((id,c,pts)=>xz('front-'+id,c,pts,c===ink?-80.65:-81,.5));
label((id,c,pts)=>xz('rear-'+id,c,pts.map(([x,z])=>[-.8*x,64+.65*(z-77)]),c===ink?80.15:80.5,.5));
for(const s of [-1,1]){
  cargo.push(plaqueSeat({id:'wall'+s,color:lemon,plane:'yz',pts:plaque(69,48,106,7).map(([y,z])=>[y,z+base]),
    span:[s*100,s*107.25].sort((a,b)=>a-b)},s));
  label((id,color,pts)=>{
    const face=color===ink?107.65:108;
    return {id:'side'+s+id,color,plane:'yz',pts:pts.map(([u,v])=>[s*u,base+v]),
      span:[s*(face-.5),s*face].sort((a,b)=>a-b)};
  },true);
}
component('box','箱入りAED・片手用グリップ',...cargo);
// 1節の実長21 mmを、巻き胴の軸方向と円周の弦に分解する。
// 繰り出し時に端末が首を振り、台車が軸方向の送りを相殺する。
const travel=18.95, zc=191, pivotZ=171, leadLength=20;
// 送り量は全節の巻き幅と首振り端末の横移動の合計。
const step=travel/(links+leadLength/length), tilt=Math.asin(step/length), pitch=length*Math.cos(tilt);
const leadY=-leadLength*Math.sin(tilt), leadZ=pivotZ+leadLength*Math.cos(tilt);
const stroke=links*length/1000;
joint('lower','吊り下ろし','hull','box','slider',[0,0,base+zc],'-z',[0,0,stroke]);
joints.at(-1).limits={distance:[0,stroke]};
fixed('coupler','着地解除式カプラー',[
  oval('face',ink,0,0,140,8,21),oval('orange',flame,0,0,148,6,18),
  Z('crown',steel,[[154,0,0,15],[163,0,0,5]]),
  oval('ferrule',ink,0,0,163,6,4)
],'box');
component('swivel','吊索の首振り端末',disc('axis',silver,-3,3,0,pivotZ,2),
  Z('lead',ink,[[pivotZ,0,0,1.65],[leadZ,0,leadY,1.65]]));
pivot('align','端末の傾き','coupler','swivel',[0,0,pivotZ],'x',[0,0,-tilt/rad]);

// 軸高を固定し、端末の傾きで下がる分だけ巻き始めを回す。4周後の端止めも同じ高さ。
const R=pitch/(2*Math.sin(Math.PI/8)), startAngle=Math.asin((leadZ-zc)/R);
const drum=-R*Math.cos(startAngle);
const roll=(id,c,y0,y1,r)=>Y(id,c,[[y0,drum,zc,r,r],[y1,drum,zc,r,r]]);
fixed('winch','巻き上げ機・案内レール・吊り受け',[
 block('plate',ink,0,0,222,144,130,2),
 block('rail',steel,drum,0,221.8,25,96,.2),
 roundedBody('socket',white,39,0,147,221,17,28,10,3),
 oval('lock',flame,39,0,221,1,7,18,3),oval('finder',ink,39,0,144,3,9,12,3),
 oval('range',teal,39,0,142,2,8),
 ...[-1,1].flatMap(s=>[-1,1].flatMap(d=>[
   oval('rest'+s+'-'+d,rubber,s*59,d*52,136,10,9),
   oval('guide'+s+'-'+d,silver,s*59,d*52,144,78,6)]))]);
component('carriage','巻き胴の送り台・駆動部',
 block('bracket-a',carbon,drum,-32,180.8,23,8,41),block('bracket-b',carbon,drum,13,180.8,23,8,41),
 roll('axle-a',silver,-44,-25,6),roll('axle-b',silver,6,24,6),roll('drive',flame,-62,-36,21),roll('cap',ink,-67,-62,14),
 roll('bearing',silver,16,23,12));
joint('feed','吊点に合わせる前後送り','winch','carriage','slider',[drum,0,base+221.8],'y',[0,0,travel/1000]);
joints.at(-1).limits={distance:[0,travel/1000]};
// 端止めの下縁を面取りし、繰り出した索の傾きに逃げを持たせる。
const stopY=-travel-1.65;
component('drum','巻き胴',roll('drum',steel,-22,3,23.55),
  roll('end-a',flame,-25,-22,28),roll('end-b',flame,3,6,28),
  Y('anchor',silver,[[-25,0,leadZ,3],[stopY-.5,0,leadZ,3]]),
  {id:'clamp',color:silver,plane:'yz',span:[-1.5,1.5],
    pts:[[-.5,-2],[-.25,-2],[0,.15],[0,2],[-.5,2]].map(([y,z])=>[stopY+y,base+leadZ+z])});
pivot('reel','繰り出し軸','carriage','drum',[drum,0,zc],'y',[0,0,1440]);
for(let i=0;i<links;i++){
  const y=leadY-step*(i+.5),theta=startAngle+i*Math.PI/4;
  const x=drum+R*Math.cos(theta),z=zc+R*Math.sin(theta);
  const a=theta+Math.PI/8;
  const id='line-'+(i+1);
  // 軸線上で隣の節と接続し、巻き角45°の内側だけを面取りする。
  const profile=[[0,0],[.7,-1.65],[pitch-.7,-1.65],[pitch,0],
    [pitch,1.65],[0,1.65]].map(([l,b])=>
      [x-l*Math.sin(a)+b*Math.cos(a),z+l*Math.cos(a)+b*Math.sin(a)]);
  // 弦の長く見える面で両側を斜めに削り、隣の節と中心をつなげる。
  const rope=xz('rope',flame,profile,y-2.3,4.6);
  const k=Math.abs(Math.sin(a))>Math.abs(Math.cos(a))?0:1;
  const a0=rope.pts[0][k],a1=rope.pts[3][k];
  const side=(t,b)=>{const q=a0+t*(a1-a0),v=y+step*(.5-t)+b;return k?[v,q]:[q,v];};
  rope.cuts=[-1,1].map(s=>({
    plane:k?'yz':'xy',span:k?[-60,10]:[base+150,base+230],
    pts:[side(-.2,1.65*s),side(1.2,1.65*s),side(1.2,4*s),side(-.2,4*s)]
  }));
  component(id,'吊索 '+(i+1),rope);
  pivot('bend-'+i,'巻き角 '+(i+1),i===0?'swivel':'line-'+i,id,[x,y,z],'y',[0,0,i===0?a/rad:45]);
}
save();
