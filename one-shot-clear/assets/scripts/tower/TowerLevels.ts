// 十座手搭积木装置。坐标采用物理桌面的像素，b 表示脚底高度，不是中心高度。
import type {Material,PieceKind,TowerLevel,TowerPiece} from './TowerTypes';

type Ink=TowerPiece['color'];
type Layout=Omit<TowerLevel,'pieces'>;
const natural:Record<Material,Ink>={wood:'黄',glass:'绿',ice:'蓝',metal:'紫',brick:'橙'};

class Bench{
  readonly pieces:TowerPiece[]=[];
  constructor(readonly level:number){}
  /** 每个零件只有一个实体，彩边、螺丝和星标由绘图层附着，不用隐形碰撞箱。 */
  part(id:string,x:number,b:number,w:number,h:number,m:Material,k:PieceKind='block',opts:{ink?:Ink,goal?:boolean,hp?:number,fixed?:boolean,angle?:number}={}){
    this.pieces.push({id:'t'+this.level+'-'+id,x,y:b+h/2,w,h,material:m,kind:k,goal:!!opts.goal,
      color:opts.ink||natural[m],hp:opts.hp??(m==='metal'?3:m==='brick'?2:1),fixed:opts.fixed,angle:opts.angle});
    return b+h;
  }
  /** 舞台/桥墩直接落在桌面上；塔身、屋顶和奖牌不固定。 */
  plinth(id:string,x:number,w:number,h:number,m:Material='brick'){
    return this.part(id,x,0,w,h,m,'foundation',{fixed:true});
  }
  /** 小型门架，两根柱子既是画面的一部分，也承担上层的重量。 */
  frame(id:string,x:number,b:number,span:number,h:number,post:number,beamH:number,m:Material,deck:Material='wood',left:PieceKind='support',right:PieceKind='support',ink?:Ink){
    const dx=(span-post-8)/2;
    this.part(id+'-l',x-dx,b,post,h,m,left,{ink,hp:left==='bomb'?1:undefined});
    this.part(id+'-r',x+dx,b,post,h,m,right,{ink,hp:right==='bomb'?1:undefined});
    return this.part(id+'-lintel',x,b+h,span,beamH,deck);
  }
  /** 轮廓用的垛口：每个都是能被撞飞的积木。 */
  teeth(id:string,x:number,b:number,count:number,pitch:number,w:number,h:number,m:Material,ink?:Ink){
    for(let i=0;i<count;i++){this.part(id+i,x+(i-(count-1)/2)*pitch,b,w,h,m,'block',{ink});}
    return b+h;
  }
  /** 发光奖章有实体；撞碎或连同结构一起倒掉都算达成。 */
  prize(id:string,x:number,b:number,w=29,h=28,ink:Ink='黄',m:Material='glass'){
    return this.part(id,x,b,w,h,m,'core',{goal:true,hp:1,ink});
  }
  finish(meta:Layout):TowerLevel{return {...meta,pieces:this.pieces};}
}

/** 第一炮：打掉礼物塔左边的脆响开关，倾落的楼层带着奖章一起落下。 */
function parade(){
  const a=new Bench(1),x=397;
  let b=a.plinth('podium',x,258,64);
  a.part('punch',335,b,52,74,'glass','bomb',{ink:'橙',hp:1});
  a.part('heel',461,b,32,74,'ice','support');
  b=a.part('rainbow-deck',x,b+74,222,20,'wood');
  // 门洞、窗台、钟楼、女儿墙，第一眼便能从外框读出层数。
  b=a.frame('shop-window',x,b,194,53,31,18,'glass','brick');
  b=a.frame('awning',x,b,162,48,28,17,'wood','ice', 'support','support','橙');
  b=a.frame('bell-room',x,b,122,43,24,16,'glass','wood');
  const roof=b;
  b=a.frame('crown-room',x,b,79,32,17,13,'ice','brick');
  a.prize('cup',x,b,40,36,'黄');
  a.prize('left-bell',x-49,roof,20,22,'绿');a.prize('right-bell',x+49,roof,20,22,'紫');
  a.teeth('eave',x,158,3,28,22,17,'ice','蓝');
  a.teeth('sill',x,229,3,25,18,18,'brick','紫');
  a.teeth('top-window',x,294,2,24,15,18,'ice','绿');
  a.part('wing-left',291,64,21,31,'brick');a.part('wing-right',503,64,21,31,'brick');
  a.part('cap-left',291,95,25,13,'wood');a.part('cap-right',503,95,25,13,'wood');
  return a.finish({id:1,name:'彩虹开张塔',theme:'parade',ammo:2,launcher:{x:75,y:87},
    mission:'放倒塔顶的三枚星章',recommended:'先瞄一楼左边的橙色爆芯，别直接打塔尖。'});
}

/** 玻璃花房：低处有可破窗和两枚串接开关，屋脊的花盆有实际重量。 */
function greenhouse(){
  const a=new Bench(2),x=385;let b=a.plinth('planter',x,304,55);
  a.part('door-switch',265,b,34,74,'glass','bomb',{ink:'橙'});
  a.part('island',377,b,26,74,'wood','support');
  a.part('corner',500,b,23,74,'glass','support');
  a.part('bench-l',316,b,24,32,'wood');a.part('bench-r',448,b,24,32,'wood');
  a.part('seed-l',316,b+32,28,21,'ice','block',{ink:'绿'});a.part('seed-r',448,b+32,28,21,'ice','block',{ink:'绿'});
  b=a.part('first-shelf',x,b+74,285,16,'wood');
  a.part('glass-l',265,b,22,76,'glass','support');a.part('feed',372,b,34,76,'glass','bomb',{ink:'橙'});
  a.part('glass-r',504,b,22,76,'glass','support');
  a.part('crate-l',315,b,49,16,'wood');a.part('crate-r',452,b,49,16,'wood');
  a.prize('mint',315,b+16,32,31,'绿');a.prize('iris',452,b+16,32,31,'紫');
  b=a.part('eaves',x,b+76,287,16,'ice');
  // 逐级收拢的玻璃屋顶：斜屋顶轮廓不用碰撞不稳定的斜板拼成。
  for(let j=0;j<3;j++){b=a.frame('roof'+j,x,b,244-j*58,30,24,13,'glass',j===2?'wood':'ice');}
  a.part('vent',x,b,72,19,'wood');a.prize('orchid',x,b+19,33,29,'橙');
  a.teeth('pots',380,55,2,74,21,20,'brick','橙');
  a.teeth('sign',x,280,2,28,16,14,'wood','黄');
  return a.finish({id:2,name:'玻璃花房',theme:'garden',ammo:2,launcher:{x:71,y:86},
    mission:'震落花架上的三盆彩花',recommended:'对准门边橙色开关，观察冲击能否传到花架深处。'});
}

/** 有河槽的桥不是三根悬空横杆：两端落在窄墩上，整段桥板可以翻滚。 */
function cuckooBridge(){
  const a=new Bench(3),l=249,r=477,c=(l+r)/2;
  a.plinth('near-bank',l,81,61);a.plinth('far-bank',r,86,61);
  for(const [tag,x] of [['west',l],['east',r]] as const){
    let b=61;
    a.part(tag+'-sole',x,b,67,25,'brick');b+=25;
    a.part(tag+'-pier',x,b,tag==='west'?43:40,71,tag==='west'?'glass':'wood',tag==='west'?'bomb':'support',{ink:tag==='west'?'橙':'黄'});
    b=a.part(tag+'-capital',x,b+71,75,18,'wood');
    a.frame(tag+'-trestle',x,b,65,42,16,15,'ice','brick');
  }
  a.part('central-pier',c,0,50,232,'brick','foundation',{fixed:true});
  a.part('west-leaf',c-74.75,232,149,24,'wood');
  let b=a.part('east-leaf',c+74.75,232,149,24,'wood');
  for(let i=0;i<6;i++){a.part('sleeper'+i,c+(i-2.5)*47,b,45,14,'wood','block',{ink:i%2?'橙':'黄'});}
  b+=14;
  for(const [tag,x] of [['west',l],['east',r]] as const){
    let y=a.frame(tag+'-clock',x,b,64,64,17,15,'ice','wood');
    y=a.part(tag+'-hat',x,y,48,19,'brick');a.prize(tag+'-bird',x,y,33,30,tag==='west'?'黄':'蓝');
  }
  a.part('mail-l',c-32,b,28,21,'brick');a.part('mail-r',c+32,b,28,21,'brick');
  a.part('cart',c,b+21,91,17,'wood');a.prize('conductor',c,b+38,32,28,'绿');
  return a.finish({id:3,name:'布谷钟桥',theme:'river',ammo:2,launcher:{x:67,y:90},
    mission:'让两座钟亭和桥心都掉章',recommended:'近岸桥墩最脆。若远岸钟亭站住了，下一球打它的脚。'});
}

/** 交错承压的砌砖，不是碰到第一块就按脚本消掉的三角形。 */
function pyramid(){
  const a=new Bench(4),x=385,pitch=45,h=34;
  let base=a.plinth('platter',x,341,63);
  const rows:Material[]=['brick','wood','glass','wood','ice','glass','wood'];
  for(let row=0;row<7;row++){
    const n=7-row;
    for(let col=0;col<n;col++){
      const cx=x+(col-(n-1)/2)*pitch;
      const fuse=(row===1&&col===0)||(row===2&&col===1)||(row===3&&col===2);
      const goal=(row===3&&col===0)||(row===4&&col===2)||(row===6);
      a.part('r'+row+'c'+col,cx,base+row*h,44,h,goal?'glass':rows[row],goal?'core':fuse?'bomb':'block',
        {goal,ink:goal?(['绿','紫','黄'][row===3?0:row===4?1:2] as Ink):fuse?'橙':undefined,hp:goal||fuse?1:undefined});
    }
  }
  const top=base+7*h;
  a.part('icing',x,top,64,14,'ice');a.part('cherry',x,top+14,30,25,'brick','weight',{ink:'橙'});
  a.part('spoon-l',x-164,63,12,21,'wood');a.part('spoon-r',x+164,63,12,21,'wood');
  return a.finish({id:4,name:'布丁金字塔',theme:'bakery',ammo:2,launcher:{x:63,y:82},
    mission:'从层层布丁里取出三枚果冻章',recommended:'第二层左侧的橙芯能接力；硬砸底盘只会蹭掉边角。'});
}

/** 藏着一根可倾倒的跷板。中心支座承重，两端的易碎挡脚限制初始摇摆。 */
function postOffice(){
  const a=new Bench(5),x=377,rail=a.plinth('counter',x,323,54);
  a.part('pivot-foot',x,rail,71,41,'metal','foundation',{fixed:true});
  a.part('pivot',x,rail+41,30,86,'metal','foundation',{fixed:true});
  a.part('jack-l',260,rail,30,65,'wood','support');
  a.part('switch-l',260,rail+65,38,62,'glass','bomb',{ink:'橙'});
  a.part('jack-r',494,rail,28,65,'ice','support');
  a.part('shoe-r',494,rail+65,28,62,'glass','support');
  const top=a.part('seesaw',x,rail+127,309,20,'metal','block',{ink:'橙'});
  let bl=a.part('letterpress',266,top,76,20,'metal','weight'),br=top;
  a.part('inkwell',266,bl,26,36,'metal','weight');
  bl=a.frame('box-l1',266,bl,73,48,18,14,'wood','wood');
  bl=a.frame('box-l2',266,bl,61,36,15,13,'glass','brick');a.prize('air-mail',266,bl,33,29,'绿');
  a.part('scale-r',483,br,81,16,'wood');br+=16;
  br=a.frame('box-r1',483,br,78,54,21,16,'wood','wood');
  br=a.part('parcel',483,br,59,27,'wood','block');a.prize('express',483,br,37,30,'紫');
  a.teeth('letter',x,top,4,24,20,22,'wood','橙');
  a.part('sack',x,top+22,73,15,'ice');a.part('label',x,top+37,31,23,'glass','block',{ink:'黄'});
  const rack=a.plinth('outbox',566,51,179,'metal');
  let shelf=a.frame('pigeonholes',566,rack,51,64,13,14,'wood','wood');
  shelf=a.frame('top-bin',566,shelf,45,39,12,12,'ice','wood');a.prize('stamp',566,shelf,28,28,'黄');
  a.teeth('floor-mail',x-68,rail,2,27,23,19,'wood');
  a.teeth('floor-box',x+68,rail,2,27,23,19,'wood');
  return a.finish({id:5,name:'跷板邮局',theme:'post',ammo:2,challenge:true,launcher:{x:68,y:91},
    mission:'让两件快递落台，再取收件格的邮戳',recommended:'先拆跷板左边的橙色顶脚，留一球投最右边的收件格。'});
}

/** 首牌到末牌之间留真实空气，每张木牌倾倒后才碰得到下一张。 */
function iceDomino(){
  const a=new Bench(6),xs=[191,237,286,338,392,447,504],hs=[71,82,95,109,124,141,160];
  const floor=a.plinth('ice-rink',338,380,69,'ice');
  xs.forEach((cx,i)=>{
    const w=i===0?24:22+i;
    a.part('stick'+i,cx,floor,w,hs[i],i%3===0?'wood':i%3===1?'ice':'glass','support',{ink:(['黄','蓝','绿','橙','紫'] as Ink[])[i%5]});
    a.part('cream'+i,cx,floor+hs[i],w+7,23,i%2?'glass':'ice','block',{ink:(['橙','绿','紫','黄','蓝'] as Ink[])[i%5]});
    if(i===2||i===4||i===6){a.prize('cherry'+i,cx,floor+hs[i]+23,23,23,i===2?'绿':i===4?'紫':'黄');}
    else{a.part('stripe'+i,cx,floor+hs[i]+23,w,12,'wood','block',{ink:'橙'});}
  });
  a.part('terminal-foot',556,0,38,67,'brick','foundation',{fixed:true});
  let b=a.part('terminal-bell',558,67,40,62,'wood','support');
  b=a.part('terminal-cup',558,b,45,17,'brick');a.part('terminal-star',558,b,27,24,'glass');
  a.part('starter-foot',129,0,22,50,'brick','foundation',{fixed:true});
  a.part('starter-cap',129,50,23,14,'wood');
  a.part('backstop',588,0,15,54,'wood','foundation',{fixed:true});
  a.part('catch',588,54,16,15,'ice');
  return a.finish({id:6,name:'冰棒多米诺',theme:'ice',ammo:1,launcher:{x:64,y:84},
    mission:'让三支带星冰棒倒下',recommended:'打第一二支冰棒的上半截，不要打冰场底座。'});
}

/** 金属保险柜护着内层薄窗；屋面不是固定的，夹层里的玻璃抽屉可从侧面打开。 */
function vault(){
  const a=new Bench(7),x=328,base=a.plinth('safe-feet',x,192,77,'metal');
  a.part('glass-lock',258,base,35,73,'glass','bomb',{ink:'橙'});
  a.part('iron-spine',399,base,27,73,'metal','support');
  a.part('tray0',x,base,64,16,'wood');a.prize('token0',x,base+16,32,29,'绿');
  let b=a.part('drawer0',x,base+73,184,18,'metal');
  b=a.frame('door',x,b,162,67,32,16,'brick','wood');
  a.part('ticker',x,b,91,16,'wood');
  a.teeth('dial-cheeks',x,b+16,2,44,21,28,'ice');
  a.part('dial-top',x,b+44,75,17,'metal');a.prize('gold-dial',x,b+61,37,32,'黄');
  a.teeth('rivets',x,b-83,3,25,15,14,'metal','蓝');
  a.part('nose',434,0,15,124,'metal','foundation',{fixed:true});
  // 右侧是单独的机械抽屉：近端开锁不会无条件摧毁另一套承重链。
  const cashbase=a.plinth('cashbase',513,121,98,'metal');
  a.part('window',470,cashbase,25,70,'glass','support');a.part('back',553,cashbase,25,70,'metal','support');
  a.teeth('slugs',513,cashbase,2,19,14,14,'brick','黄');
  let q=a.part('shelf',513,cashbase+70,115,17,'wood');
  q=a.frame('coupon-rack',513,q,99,52,21,16,'ice','wood');
  a.prize('token1',513,q,36,30,'紫');
  a.teeth('tokens',513,q-68,2,19,16,17,'wood','橙');
  return a.finish({id:7,name:'铁皮存钱罐',theme:'vault',ammo:3,launcher:{x:68,y:98},
    mission:'打开铁柜，取出三枚纪念币',recommended:'橙色玻璃锁能开大柜；小柜独立承重，打它的浅蓝窗脚。'});
}

/** 固定反弹垫、厚挡墙和后架形成真实绕行关系；只翻架上奖品，不拆挡墙。 */
function pinTable(){
  const a=new Bench(8),base=a.plinth('rear-shelf',440,204,114);
  a.plinth('bumper-base',206,84,61,'metal');
  a.part('bank-pad',206,61,64,49,'ice','spring',{fixed:true,ink:'紫'});
  a.part('left-post',135,0,36,46,'metal','foundation',{fixed:true});
  a.part('return-pad',135,46,50,31,'metal','reflector',{fixed:true,ink:'蓝'});
  a.part('shield',305,0,26,168,'metal','foundation',{fixed:true});
  let b=base;
  a.part('lever',378,b,32,67,'glass','bomb',{ink:'橙'});a.part('tail',493,b,26,67,'wood','support');
  b=a.part('prize-deck',440,b+67,173,16,'wood');
  b=a.frame('cabinet',440,b,159,55,27,15,'glass','wood');
  const shelf=b;
  b=a.frame('balcony',440,b,112,50,21,14,'ice','brick');
  b=a.frame('marquee',440,b,73,35,16,13,'glass','wood');
  a.prize('jackpot',440,b,36,30,'黄');
  a.prize('ribbon-l',374,shelf,23,26,'绿');a.prize('ribbon-r',506,shelf,23,26,'紫');
  a.teeth('tickets',440,base,3,27,21,23,'wood','橙');
  a.teeth('pin',440,197,3,25,19,16,'brick','蓝');
  a.teeth('light',440,267,2,21,15,14,'glass','绿');
  a.part('chime',573,0,43,58,'brick','foundation',{fixed:true});
  a.part('chime-cap',573,58,40,15,'wood');
  return a.finish({id:8,name:'回形弹珠台',theme:'arcade',ammo:2,launcher:{x:76,y:90},
    mission:'把挡板后的三枚奖章弹下来',recommended:'低球会撞前台弹簧；瞄过墙顶，打奖品柜的浅绿窗脚。'});
}

/** 两只同色钟箱共用低矮的连接货台；前后箱子并非同高同质。 */
function twinClocks(){
  const a=new Bench(9),lx=267,rx=513;
  a.plinth('near-foot',lx,107,54,'wood');a.plinth('far-foot',rx,119,73,'brick');
  let l=54,r=73;
  a.part('left-chime',lx,l,56,83,'glass','bomb',{ink:'橙'});l+=83;
  l=a.part('left-slab',lx,l,106,19,'wood');
  l=a.frame('left-case',lx,l,99,69,24,16,'wood','wood');
  l=a.frame('left-face',lx,l,88,48,19,15,'glass','ice');a.prize('small-clock',lx,l,42,35,'绿');
  a.part('far-spring',rx-30,r,27,80,'ice','magnet',{ink:'紫'});
  a.part('far-sole',rx+28,r,30,80,'brick','support');r+=80;
  r=a.part('far-slab',rx,r,119,18,'wood');
  r=a.frame('right-case',rx,r,111,70,24,17,'brick','wood');
  r=a.frame('right-face',rx,r,90,55,21,17,'ice','wood');
  a.prize('big-clock',rx,r,42,31,'黄');a.part('chime-knob',rx,r+31,24,15,'brick','weight');
  a.part('divider',435,0,19,201,'metal','foundation',{fixed:true});
  a.part('relay-foot',372,0,77,62,'brick','foundation',{fixed:true});
  let m=a.part('relay-pedestal',372,62,40,83,'wood','support');
  m=a.part('relay-charge',372,m,44,54,'glass','bomb',{ink:'橙'});m=a.part('relay-head',372,m,62,15,'ice');
  a.prize('relay',372,m,31,27,'紫');
  a.teeth('left-numbers',lx,156,2,24,18,24,'ice');
  a.teeth('right-numbers',rx,171,2,28,20,22,'wood','橙');
  a.teeth('left-chimes',lx,241,2,22,17,16,'brick','黄');
  a.teeth('right-chimes',rx,258,2,22,17,16,'glass','绿');
  return a.finish({id:9,name:'双子磁钟',theme:'clock',ammo:3,launcher:{x:66,y:88},
    mission:'让两只钟和中继铃一齐报时',recommended:'先敲中间铃或近钟脚，再用剩余球处理没有翻倒的钟。'});
}

/** 终场：花车、阶梯舞台和灯塔三个不同载荷，连爆和补射都有空间。 */
function grandParade(){
  const a=new Bench(10),base=a.plinth('route',369,429,61,'wood');
  const lx=207,cx=363,rx=529;
  a.part('nose',lx,base,48,78,'glass','bomb',{ink:'橙'});
  a.part('front-car',lx,base+78,94,17,'wood');
  a.part('first-axle',cx-51,base,31,78,'glass','support');
  a.part('second-axle',cx+51,base,28,78,'wood','support');
  let b=a.part('middle-car',cx,base+78,167,17,'wood');
  a.part('tail-axle',rx-21,base,24,78,'ice','support');
  a.part('tail-spring',rx+20,base,26,78,'wood','support');
  a.part('rear-car',rx,base+78,91,17,'wood');
  // 每个分区有自己的承重链。中央高拱和两翼小车同台，不同高。
  let l=a.frame('drum',lx,b,87,62,22,16,'wood','ice');
  l=a.part('drum-lid',lx,l,68,18,'brick');a.prize('march',lx,l,33,30,'绿');
  let c=a.frame('stage',cx,b,162,65,30,18,'glass','wood','bomb','support');
  c=a.frame('stage-upper',cx,c,138,59,27,17,'wood','brick');
  const mid=c;
  c=a.frame('star-tower',cx,c,90,44,21,15,'ice','wood');
  c=a.part('crown',cx,c,64,18,'ice');a.prize('grand-cup',cx,c,39,34,'黄');
  a.prize('wing-star',cx-57,mid,22,24,'蓝');
  let r=a.frame('radio',rx,b,85,51,23,16,'ice','wood');
  r=a.frame('radio-upper',rx,r,69,48,19,15,'glass','wood','support','bomb');
  a.prize('anthem',rx,r,35,31,'紫');
  a.teeth('hitch-left',265,base,2,19,16,17,'metal','蓝');
  a.part('parade-sign',466,base,23,162,'metal','foundation',{fixed:true,ink:'蓝'});
  a.part('flag',466,base+162,28,14,'ice','block',{ink:'蓝'});
  a.teeth('speaker',cx,b,3,27,20,22,'metal','紫');
  a.teeth('band',cx,b+83,3,24,18,25,'glass','绿');
  a.teeth('lights',cx,mid,2,23,17,20,'wood','橙');
  a.teeth('radio-dials',rx,b,2,18,13,17,'glass');
  return a.finish({id:10,name:'彩车大巡游',theme:'carnival',ammo:3,challenge:true,launcher:{x:68,y:86},
    mission:'让花车三段舞台的四枚星章谢幕',recommended:'三节花车分开承重，先找能带倒两节的角度，再补灯塔。'});
}

const builders=[parade,greenhouse,cuckooBridge,pyramid,postOffice,iceDomino,vault,pinTable,twinClocks,grandParade];

/** 新拆塔模式首批十座装置；经典模式仍保留全部 500 关。 */
export function getTowerLevel(id:number):TowerLevel|undefined{
  if(!Number.isInteger(id)||id<1||id>builders.length){return undefined;}
  return builders[id-1]();
}
