// The ten workshop recipes use tray space (600 × 720, bottom-left origin).
// Every silhouette, route and target is authored. Stamps repeat icing around a particular
// landmark; no random filler, currency or ad is used when a board is constructed.
import type {EnergyKind,EnergyLevel,EnergyNode,EnergyPoint,EnergyWall} from './EnergyTypes';

const alphabet:{[key:string]:EnergyKind}={r:'red',b:'blue',y:'yellow',g:'green',v:'purple',
 a:'rainbow',m:'mirror',u:'super',i:'ice',p:'pierce','.':'plain','*':'plain'};
const pt=(x:number,y:number):EnergyPoint=>({x,y});
const wall=(id:string,x:number,y:number,w:number,h:number):EnergyWall=>({id,x,y,w,h});
function turn(cx:number,cy:number,degrees:number,x:number,y:number):EnergyPoint{
 const d=degrees*Math.PI/180;
 return pt(Math.round(cx+x*Math.cos(d)-y*Math.sin(d)),Math.round(cy+x*Math.sin(d)+y*Math.cos(d)));
}
/** Capital letters and '*' are real recipe targets; lowercase chips can support a chain. */
function chip(id:string,c:string,p:EnergyPoint,r?:number,extra:Partial<EnergyNode>={}):EnergyNode{
 const kind=alphabet[c.toLowerCase()];
 return {id,kind,...p,radius:r??(kind==='plain'?18:21),...(c==='*'||(c!=='.'&&c===c.toUpperCase())?{goal:true}:{}),...extra};
}
/** A hand-lettered arc. count includes its endpoints (except for a complete ring). */
function arc(id:string,cx:number,cy:number,angle:number,rx:number,ry:number,from:number,to:number,count:number,
 colors:string,r=20):EnergyNode[]{
 const closed=Math.abs(Math.abs(to-from)-360)<.001,step=(to-from)/(closed?count:count-1);
 return Array.from({length:count},(_,i)=>{
  const a=(from+i*step)*Math.PI/180;
  return chip(id+'-'+(i+1),colors[i%colors.length],turn(cx,cy,angle,rx*Math.cos(a),ry*Math.sin(a)),r);
 });
}
function axes(cx:number,cy:number,degrees:number,...xy:number[]):EnergyPoint[]{
 const result:EnergyPoint[]=[];
 for(let i=0;i<xy.length;i+=2){result.push(turn(cx,cy,degrees,xy[i],xy[i+1]));}
 return result;
}
/** In a two-ended mold the center channel is always clear enough for a casual thumb. */
function mold(id:string,cx:number,cy:number,d:number,left:string,right:string,ring:string):{nodes:EnergyNode[];route:EnergyPoint[]}{
 const route=axes(cx,cy,d,-61,0,61,0);
 return {nodes:[chip(id+'-left',left,route[0],29),chip(id+'-right',right,route[1],29),
  ...arc(id+'-rim',cx,cy,d,125,101,0,360,14,ring,21)],route};
}

function popcorn():EnergyLevel{
 const centers=[pt(140,208),pt(288,350),pt(440,508)];
 const nodes:EnergyNode[]=[],pair=['r','y','r'],flavors=['*B*R*','*R*B*','*Y*R*'];
 // Flat sides of the three kernels leave one wide red→yellow→red diagonal.
 const crumbs=[-62,-50,0,-57,62,-50,-33,-98,35,-98,-62,50,0,57,62,50,-33,98,35,98];
 centers.forEach((p,i)=>{
  nodes.push(chip('pop-'+(i+1),pair[i],p,31));
  axes(p.x,p.y,45,...crumbs).forEach((xy,k)=>nodes.push(chip('kernel-'+i+'-'+k,flavors[i][k%5],xy,21)));
 });
 return {id:1,name:'爆米花雷花',subtitle:'点燃三簇玉米，让糖花沿着金线炸开',theme:'popcorn-skewer',fusion:true,
  strokes:3,maxLinks:4,maxLength:547,hint:'从左下大红芯划过金黄芯，到右上红芯松手。红＋黄会绽出雷花。',
  objective:{kind:'clear',target:30,label:'爆开玉米花'},nodes,solution:[centers]};
}

function butterfly():EnergyLevel{
 const upper=mold('upper-wing',217,520,23,'b','g','B.rB.yB.rB.v.g');
 const lower=mold('lower-wing',393,203,155,'b','g','rB.vB.rB.yB..g');
 return {id:2,name:'蓝莓蝴蝶酥',subtitle:'把散在蝶翼上的蓝莓收进两只旋涡',theme:'blueberry-butterfly',fusion:true,
  strokes:4,maxLinks:3,maxLength:365,hint:'每只蝶翼都有一对大蓝芯、绿芯。先串上翼，再串下翼；只有金标蓝莓计数。',
  objective:{kind:'collect',color:'blue',target:8,label:'收集蓝莓'},nodes:[...upper.nodes,...lower.nodes],solution:[upper.route,lower.route]};
}

function crescent():EnergyLevel{
 const middle=pt(300,345),route=axes(middle.x,middle.y,-17,-82,0,54,0);
 const nodes=[chip('violet-striker','v',route[0],31),chip('nova-heart','r',route[1],31),
  ...arc('petal',300,345,-17,137,100,5,365,14,'IIrIIy..g.rI.I',21),
  ...arc('ice-shell',300,345,-17,218,167,18,164,10,'v.ri..vr.y',20),
  ...arc('snow-tail',300,345,-17,202,158,200,347,9,'r..vg.ri.',20)];
 for(const n of nodes){if(n.goal){n.hp=2;}}
 return {id:3,name:'草莓雪花灯',subtitle:'厚冰里睡着六颗糖心，一次新星敲开两层',theme:'strawberry-snowglobe',fusion:true,
  strokes:3,maxLinks:3,maxLength:382,hint:'让大紫芯先给大红芯增幅。紫＋红的新星能敲破冰壳，金标冰芯才是要救的糖心。',
  objective:{kind:'rescue',target:6,label:'救出冰芯'},nodes,solution:[route]};
}

function printing():EnergyLevel{
 const left=[pt(151,238),pt(109,368),pt(151,500)];
 const nodes:EnergyNode[]=[chip('l-ink','b',left[0],30),chip('l-echo','v',left[2],30),
  chip('switch-low','Y',pt(449,242),26),chip('switch-mid','G',pt(491,368),26),chip('switch-high','R',pt(449,499),26)];
 // Twin curled handles are outside the two stroked bands. Echo prints onto the three
 // marked press buttons on the right, not an arbitrary selection of nearby candy.
 for(const sign of [-1,1]){
  const x=(n:number)=>300+sign*n;
  const sites=[[241,163],[170,150],[105,185],[81,247],[73,315],[78,383],[70,452],[91,522],[138,569],[204,569],[248,526],[255,453],[260,379],[250,303],[246,235]];
  sites.forEach(([xx,y],i)=>nodes.push(chip((sign===1?'right':'left')+'-filigree-'+i,'ry.b.v.gyr.b.v.'[i],pt(x(xx),y),20)));
 }
 return {id:4,name:'蓝紫复写糖',subtitle:'只画左半边，听右侧三只糖铃依次响起',theme:'folded-print',fusion:true,
  strokes:3,maxLinks:3,maxLength:410,hint:'从左下蓝芯沿弧边划到左上紫芯；中段稍向左弯，对面的三个按钮才都在回声线上。',
  objective:{kind:'activate',target:3,label:'按响糖铃'},nodes,solution:[left]};
}

function wheel():EnergyLevel{
 const spokes=arc('spoke',300,357,0,116,112,-90,270,5,'rygbv',30);
 const nodes=[...spokes,chip('middle-wafer','i',pt(300,357),24),
  ...arc('prism',300,357,0,55,53,-90,270,6,'rgybv.',18),
  ...arc('inner-crown',300,357,0,178,166,-90,270,18,'v.gb.yb.r.',22),
  ...arc('outer-crown',300,357,0,243,230,-83,277,24,'v.gy.b.v.gyi',21)];
 const route=spokes.map(s=>pt(s.x,s.y));
 return {id:5,name:'五味彩虹转盘',subtitle:'沿五角花心绕一圈，把整只糖盘点亮',theme:'rainbow-carousel',fusion:true,
  strokes:3,maxLinks:5,maxLength:670,hint:'从下方红芯起笔，绕花心依次穿过黄、绿、蓝、紫。五种颜色同一笔才会下彩虹雨。',
  objective:{kind:'combo',target:46,label:'单笔连响'},nodes,solution:[route]};
}

function postbox():EnergyLevel{
 const left=mold('postbox',150,252,80,'r','y','r.g.yv.b.r..g.');
 const right=mold('receiver',459,493,96,'v','r','*R**V*Y**R**B*');
 const gates=[wall('letter-slot',300,365,16,434)];
 const outlet=right.nodes[0];outlet.portal='ribbon';outlet.kind='super';outlet.radius=28;
 left.nodes[1].portal='ribbon';
 return {id:6,name:'草莓传信局',subtitle:'赤金糖票穿过隔板，从远处的邮筒跳出来',theme:'ribbon-postbox',fusion:true,
  strokes:3,maxLinks:3,maxLength:380,hint:'先在左下把红芯连到带邮戳的黄芯。配对邮筒会把糖波送过隔板，炸开右上十四枚邮票。',
  objective:{kind:'clear',target:14,label:'盖好糖邮票'},walls:gates,nodes:[...left.nodes,...right.nodes],solution:[left.route]};
}

function scoreboard():EnergyLevel{
 const lane=axes(300,348,14,-175,0,-68,0,73,0,177,0);
 const nodes=[chip('little-fizz','v',lane[0],28),chip('berry-nozzle','r',lane[1],29),
  chip('paper-perforator','p',lane[2],26),chip('score-fountain','u',lane[3],30)];
 const a=mold('sun',162,516,-8,'b','g','r..y..v.r..b..');
 const b=mold('moon',445,171,168,'v','r','r.b..r.y..g..v');
 // A bent candy-stick shelf separates upper/lower shells. The central cutout leaves
 // the two outer plants available even after a low-scoring first attempt.
 const nodesAll=[...nodes,...a.nodes,...b.nodes];
 return {id:7,name:'跳跳糖计分赛',subtitle:'看好三座喷泉，把有限的糖墨换成高分',theme:'fountain-fair',fusion:true,
  strokes:4,maxLinks:4,maxLength:500,hint:'上方蓝绿加下方紫红能稳拿分。想一笔过？用中段糖针穿纸，接通右侧汽水大芯。',
  objective:{kind:'score',target:1850,label:'累计甜度分'},walls:[wall('sugar-tape',418,370,12,151)],
  nodes:nodesAll,solution:[a.route,b.route]};
}

function layered():EnergyLevel{
 const racks=[{p:pt(160,173),angle:18},{p:pt(435,361),angle:104},{p:pt(168,554),angle:-20}];
 const nodes:EnergyNode[]=[],solution:EnergyPoint[][]=[];
 racks.forEach(({p,angle},i)=>{
  const route=axes(p.x,p.y,angle,-48,0,53,0);
  nodes.push(chip('press-ink-'+i,'v',route[0],27),chip('press-hammer-'+i,'r',route[1],28));
  const mold=arc('slice-'+i,p.x,p.y,angle,110,76,0,360,10,'*r*.y*.r.v',20);
  mold.forEach(n=>{if(n.goal){n.hp=3;}});
  nodes.push(...mold);solution.push(route);
 });
 return {id:8,name:'三层牛轧糖',subtitle:'有限糖墨里做出三次新星，压开九片硬糖',theme:'nougat-printshop',fusion:true,
  strokes:5,maxLinks:3,maxLength:298,hint:'从左下开始，每台分别连紫→红；局部爆圈和新星会叠在一起，剥开三层糖衣。',
  objective:{kind:'fusion',fusion:'nova',target:3,label:'做出三次新星'},walls:[wall('nougat-press',301,361,17,530)],nodes,solution};
}

function winter():EnergyLevel{
 const towers=[{x:172,y:208,d:22},{x:417,y:509,d:160}],nodes:EnergyNode[]=[],solution:EnergyPoint[][]=[];
 towers.forEach((tower,i)=>{
  const {x,y,d}=tower,route=axes(x,y,d,-78,0,0,0,78,0);
  nodes.push(chip('mint-key-'+i,'g',route[0],28),chip('frost-brake-'+i,'i',route[1],25),
   chip('mint-latch-'+i,'B',route[2],28,{lockColor:'green',move:{axis:'y',amplitude:10,period:2.8,phase:i*Math.PI}}));
  nodes.push(...arc('clock-'+i,x,y,d,143,107,0,360,14,'y.r.v.b.g.ry..',20));solution.push(route);
 });
 return {id:9,name:'薄荷糖钟楼',subtitle:'看准摇摆的糖锁，先配钥匙，再上发条',theme:'frost-carousel',fusion:true,
  strokes:4,maxLinks:3,maxLength:306,hint:'每只钟都先划绿钥匙，再经过冰芯，最后接上摆动的蓝锁。倒着划，锁不会开。',
  objective:{kind:'activate',target:2,label:'打开薄荷锁'},nodes,solution};
}

function finale():EnergyLevel{
 // This is a mechanical cake, not three interchangeable copies: a five-colour sponge,
 // paired postboxes behind a vertical wafer, then a reflected cherry press.
 const rows=[
  {y:157,cores:axes(0,0,0,106,157,200,169,294,149,388,168,482,157),colors:'rygbv',take:5},
  {y:358,cores:axes(0,0,0,91,354,193,369,351,348,415,370,509,356),colors:'vruyb',take:2},
  {y:558,cores:axes(0,0,0,108,558,204,570,300,550,396,569,492,558),colors:'vrbvu',take:4}
 ];
 const nodes:EnergyNode[]=[],solution:EnergyPoint[][]=[];
 rows.forEach(({y,cores,colors,take},i)=>{
  cores.forEach((p,k)=>{
   const n=chip('ribbon-'+i+'-'+k,colors[k],p,27);
   if(i===1&&(k===1||k===2)){n.portal='icing-tunnel';}
   nodes.push(n);
  });
  const lattice=[75,139,202,267,333,400,464,526];
  for(let j=0;j<8;j++){
   const garnish=['r.bvy.gr','vgr.yb.r'];
   const a=chip('tier-'+i+'-lower-'+j,j===2?'*':garnish[0][j],pt(lattice[j],y-67+(j%3)*3),20);
   const b=chip('tier-'+i+'-upper-'+j,j===(i===2?6:4)?'*':garnish[1][j],pt(lattice[j],y+69-(j%3)*3),20);
   if(a.goal){a.hp=3;}
   if(b.goal){
    b.hp=i===0?3:2;
    if(i===1){b.lockColor='red';}if(i===2){b.lockColor='blue';}
   }
   nodes.push(a,b);
  }
  solution.push(cores.slice(0,take));
 });
 nodes.push(chip('crown-berry-left','r',pt(151,674),23),chip('crown-rainbow','a',pt(300,678),27),chip('crown-berry-right','r',pt(448,674),23));
 return {id:10,name:'彩虹千层蛋糕',subtitle:'彩虹海绵、邮筒夹心、回声糖霜：三层三种开法',theme:'kaleido-kettle',fusion:true,
  strokes:5,maxLinks:5,maxLength:540,hint:'底层划五色；夹心连左侧紫红邮筒，红钥匙开右锁；顶层依次连紫红蓝紫，用回声敲开蓝锁。',
  objective:{kind:'layers',target:6,label:'揭开蛋糕糖衣'},walls:[wall('lower-biscuit',304,255,486,14),wall('upper-biscuit',304,457,486,14),
   wall('icing-divider',297,358,12,176)],nodes,solution};
}

export const ENERGY_LEVELS:EnergyLevel[]=[popcorn(),butterfly(),crescent(),printing(),wheel(),postbox(),scoreboard(),layered(),winter(),finale()];

/** Only the authored campaign is exposed; old 500-level projectile data is never fabricated here. */
export function getEnergyLevel(id:number):EnergyLevel|undefined{
 if(!Number.isInteger(id)||id<1||id>ENERGY_LEVELS.length){return undefined;}
 return ENERGY_LEVELS[id-1];
}
/** Each par has a witnessed inventory-free recipe at both supported replay rates. */
export function energyThreeStarStrokes(id:number):number{
 const level=getEnergyLevel(id);return level?.solution?.length??0;
}
