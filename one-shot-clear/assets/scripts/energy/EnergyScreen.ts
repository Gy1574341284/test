import {Node,Graphics,UITransform,Label,Color,Layers,Vec3,EventTouch,sys} from 'cc';
import {EnergyWorld} from './EnergyWorld';
import {EnergyView} from './EnergyView';
import {getEnergyLevel,ENERGY_LEVELS,energyThreeStarStrokes} from './EnergyLevels';
import type {EnergyLevel,EnergyPoint,EnergyProp} from './EnergyTypes';
import {EnergyInput} from './EnergyInput';
import {EnergySave,ENERGY_PROPS,ENERGY_COST,ENERGY_PROP_LABEL,type EnergyReward} from './EnergySave';
import {AudioService} from '../services/AudioService';
import {AdService} from '../services/AdService';
import {VictoryFX} from '../view/VictoryFX';
import {PREVIEW_DRAFTS,REWARDED_VIDEO_AD_UNIT_ID} from '../config';
const INK=new Color(38,34,64),MUTED=new Color(96,78,104),PAPER=new Color(255,250,231),CREAM=new Color(255,255,247),
 RED=new Color(255,111,93),YELLOW=new Color(255,215,70),BLUE=new Color(103,218,244),MINT=new Color(94,221,160),PURPLE=new Color(181,142,255),PINK=new Color(255,145,192),
 GOLD=new Color(170,103,16),DARK=new Color(47,43,73),WHITE=new Color(255,255,255);
const palette=[RED,YELLOW,BLUE,MINT,PURPLE,PINK];
const trialStages:Record<number,EnergyProp>={3:'ammo',4:'magnet',5:'super',6:'rainbow',7:'mirror',8:'pierce',9:'freeze'};
const propIntro:Record<EnergyProp,string>={magnet:'牵引临近核心聚拢，改变下一笔的传播路线。',rainbow:'下一笔可跨越颜色，联系孤立节点。',mirror:'下一笔复制能量向邻近未连接核心。',super:'下一笔扩大真实爆破范围。',freeze:'冻结移动零件，给你稳稳划线的时间。',pierce:'下一笔穿过一面隔离板。',ammo:'本次额外增加一笔能量。'};
const propUnlock=(p:EnergyProp)=>Number(Object.keys(trialStages).find(k=>trialStages[+k]===p)||999);
const cl=(x:number)=>Math.max(0,Math.min(1,x));
type Page='home'|'play'|'map'|'shop'|'settings'|'daily'|'book';
export class EnergyScreen{
 readonly save:EnergySave; readonly audio:AudioService; readonly art:EnergyView; readonly victory:VictoryFX;
 readonly ad=new AdService(REWARDED_VIDEO_AD_UNIT_ID);
 world?:EnergyWorld;level?:EnergyLevel;page:Page='home';root:Node;
 private pageNode?:Node;private board?:Graphics;private boardFx?:Graphics;private guide?:Graphics;private resultFx?:Graphics;private coinFx?:Graphics;private coinLabel?:Label;private title?:Label;
 private status?:Label;private mission?:Label;private combo?:Label;private comboPopup?:Label;private comboAge=99;private comboMilestone=0;private meter?:Graphics;private strokeLabel?:Label;private goalLabel?:Label;
 private input?:EnergyInput;private trace:readonly EnergyPoint[]=[];private overlay?:Node;private paused=false;private generation=0;private disposed=false;private busy=false;private adSeq=0;
 private resultAge=-1;private award?:EnergyReward|null;private stars=0;private coinRolling=false;private doubled=false;private elapsed=0;private coinOrigins:EnergyPoint[]=[];
 private propLabels=new Map<EnergyProp,Label>();
 constructor(private parent:Node,private openLegacy:(mode:'tower'|'classic')=>void){
  this.save=new EnergySave(sys.localStorage,PREVIEW_DRAFTS);
  this.root=this.node(parent,'EnergyMode',0,0,720,1280);
  this.audio=new AudioService(this.root,()=>this.save.data.settings.sound);
  this.art=new EnergyView(()=>this.save.data.settings.lowQuality);this.victory=new VictoryFX(()=>this.save.data.settings.lowQuality);
 }
 dispose(){if(this.disposed)return;this.disposed=true;this.generation++;this.input?.dispose();this.art.clear();this.victory.clear();this.root.active=false;this.root.destroy();}
 hide(){this.input?.cancel();if(this.page==='play'&&!this.busy&&!this.overlay&&this.world&&['ready','resolving'].includes(this.world.phase))this.pause();}
 private node(p:Node,name:string,x=0,y=0,w=1,h=1){const n=new Node(name);p.addChild(n);n.layer=Layers.Enum.UI_2D;n.setPosition(x,y,0);n.addComponent(UITransform).setContentSize(w,h);return n;}
 private graphic(p:Node,name:string,x=0,y=0,w=1,h=1){return this.node(p,name,x,y,w,h).addComponent(Graphics);}
 private text(p:Node,s:string,x:number,y:number,size=27,color=INK,w=650,h=66){const l=this.node(p,'Text',x,y,w,h).addComponent(Label);l.string=s;l.fontSize=size;l.lineHeight=size+5;l.isBold=true;l.color=color;l.overflow=Label.Overflow.CLAMP;l.enableWrapText=true;return l;}
 private rect(p:Node,x:number,y:number,w:number,h:number,color:Color,r=25,edge=true){
  const g=this.graphic(p,'Card',x,y,w,h);if(edge){g.fillColor=new Color(69,54,92,65);g.roundRect(-w/2+2,-h/2-6,w,h,r);g.fill();}
  g.fillColor=color;g.roundRect(-w/2,-h/2,w,h,r);g.fill();
  if(edge){g.strokeColor=INK;g.lineWidth=2;g.roundRect(-w/2,-h/2,w,h,r);g.stroke();}return g;
 }
 private button(p:Node,s:string,x:number,y:number,w:number,h:number,call:()=>void,color=CREAM,enabled=true,size=27){
  const g=this.rect(p,x,y,w,h,enabled?color:new Color(224,218,221),Math.min(22,h/2));const l=this.text(g.node,s,0,0,Math.min(size,h*.45),enabled?INK:MUTED,w-12,h-4);
  if(enabled){g.node.on(Node.EventType.TOUCH_START,(e:EventTouch)=>{e.propagationStopped=true;g.node.setScale(.96,.96,1);});g.node.on(Node.EventType.TOUCH_CANCEL,()=>g.node.setScale(1,1,1));g.node.on(Node.EventType.TOUCH_END,(e:EventTouch)=>{e.propagationStopped=true;g.node.setScale(1,1,1);call();});}return l;
 }
 private surface(page:Page){
  this.input?.dispose();this.input=undefined;this.generation++;this.paused=false;this.busy=false;this.trace=[];this.overlay=undefined;this.art.clear();this.victory.clear();this.world=undefined;this.level=undefined;this.resultAge=-1;this.award=undefined;this.coinRolling=false;this.doubled=false;this.elapsed=0;this.coinOrigins=[];this.comboAge=99;this.comboMilestone=0;this.comboPopup=undefined;this.propLabels.clear();this.board=undefined;this.boardFx=undefined;this.guide=undefined;this.coinFx=undefined;this.resultFx=undefined;this.coinLabel=undefined;this.title=undefined;
  // Preserve the mode root and its AudioSource, destroy only page content.
  const old=this.pageNode;if(old){old.active=false;old.destroy();}
  this.page=page;const p=this.pageNode=this.node(this.root,'EnergyPage',0,0,720,1280);
  const g=this.graphic(p,'Print paper');g.fillColor=PAPER;g.rect(-360,-640,720,1280);g.fill();
  g.fillColor=YELLOW;g.circle(-350,550,176);g.fill();g.fillColor=BLUE;g.circle(368,-584,174);g.fill();
  for(let i=0;i<23;i++){g.fillColor=new Color(182,91,114,36);g.circle(-335+(i*113)%670,-600+(i*193)%1210,3+i%3);g.fill();}
  this.text(p,'一炮全清  /  一笔引爆',0,-596,19,MUTED,570,38);
  return p;
 }
 private heading(p:Node,s:string,sub:string){this.text(p,s,0,478,48,INK);this.text(p,sub,0,411,23,MUTED,650,56);}
 private balance(p:Node,y=554){this.rect(p,201,y,238,51,CREAM,25);this.text(p,'● '+this.save.data.coins+'  ◆ '+this.save.data.shards,201,y,25,GOLD,222,48);}
 showHome(){
  const p=this.surface('home');this.text(p,'糖果工坊   /   CHAPTER 01',-100,552,19,MUTED,420,40);this.balance(p);
  this.text(p,'一炮全清',0,438,64,INK,680,90);
  this.rect(p,0,336,418,65,YELLOW,27);this.text(p,'一 笔 引 爆',0,337,39,INK,405,59);
  const hero=this.graphic(p,'Liquid candy identity',0,105);hero.node.setScale(1.8,1.8,1);this.art.drawIdentity(hero);
  this.text(p,'画出能量路径，连锁从指尖开始',0,-97,29,INK,650,65);
  const id=Math.min(this.save.data.unlocked,ENERGY_LEVELS.length);
  this.button(p,'开始连锁  ·  第 '+id+' 关',0,-188,555,92,()=>this.start(id),RED,true,34);
  this.button(p,'工坊地图 · '+ENERGY_LEVELS.length+'关',0,-292,555,72,()=>this.map(),YELLOW,true,29);
  this.button(p,'道具工坊',-143,-379,270,65,()=>this.shop(),MINT);this.button(p,'每日挑战',143,-379,270,65,()=>this.daily(),BLUE);
  this.button(p,'能量图鉴',-143,-457,270,62,()=>this.book(),PURPLE);this.button(p,'设置',143,-457,270,62,()=>this.settings(),PINK);
  this.button(p,'历史玩法 · 拆塔 / 弹射',0,-534,520,48,()=>this.openLegacy('tower'),CREAM,true,22);
 }
 map(){const p=this.surface('map');this.heading(p,'糖果工坊','第一章 · 每关都会发生不同的连锁');this.balance(p);
  ENERGY_LEVELS.forEach((l,i)=>{const x=(i%2?1:-1)*145,y=306-Math.floor(i/2)*145,unlocked=l.id<=this.save.data.unlocked,star=this.save.data.stars[l.id]||0;
   this.button(p,(String(l.id).padStart(2,'0')+'  '+l.name+'\n'+(unlocked?(star?'★'.repeat(star)+'☆'.repeat(3-star):'待挑战'):'尚未解锁')),x,y,269,122,()=>this.start(l.id),palette[i%palette.length],unlocked,27);
  });this.button(p,'返回首页',0,-478,300,70,()=>this.showHome());
 }
 book(){const p=this.surface('book');this.heading(p,'认识核心','先看形状，再判断能量如何传递');
  const entries=[['红 · 爆破','震开四周目标'],['蓝 · 分流','接力两条近邻路线'],['黄 · 导电','逐级传递附近电流'],['绿 · 磁力','移动并聚拢邻近核心'],['紫 · 增幅','改变后续连锁强度'],['彩虹 / 镜像 / 超级','跨色、复制路线、扩展爆破'],['冰冻 / 穿透','冻结移动、跨越隔板']];
  entries.forEach(([a,b],i)=>{this.rect(p,0,322-i*110,606,91,i<5?palette[i]:CREAM,16);this.text(p,a,-135,322-i*110,26,INK,300,60);this.text(p,b,151,322-i*110,22,INK,290,60);});
  this.button(p,'返回首页',0,-492,300,68,()=>this.showHome());
 }
 settings(){const p=this.surface('settings');this.heading(p,'设置','声音、触感与画面由你决定');
  for(const [i,k] of (['sound','vibration','lowQuality'] as const).entries())this.button(p,({sound:'音效',vibration:'震动',lowQuality:'低画质'}[k])+'：'+(this.save.data.settings[k]?'开启':'关闭'),0,268-i*105,476,80,()=>{this.save.setting(k,!this.save.data.settings[k]);this.settings();},palette[i]);
  this.text(p,'游戏仅保存本机的关卡与道具记录。\n无真实广告位时不请求广告。',0,-162,24,MUTED,610,150);
  this.button(p,'返回首页',0,-492,300,68,()=>this.showHome());
 }
 daily(){const p=this.surface('daily');this.heading(p,'每日挑战','今天成功完成三次挑战');
  this.text(p,'★  '+Math.min(3,this.save.dailyWins)+' / 3',0,180,70,INK,620,130);
  this.text(p,'奖励：30金币 + 1星片',0,28,34,GOLD);
  this.button(p,this.save.dailyClaimed?'今日已领取':'领取奖励',0,-139,440,84,()=>{if(this.save.claim())this.daily();},YELLOW,this.save.dailyWins>=3&&!this.save.dailyClaimed);
  this.button(p,'返回首页',0,-492,300,68,()=>this.showHome());
 }
 shop(){const p=this.surface('shop');this.heading(p,'道具工坊','每局最多使用两件，所有关卡可免费挑战');this.balance(p);
  ENERGY_PROPS.forEach((prop,i)=>{const y=325-i*116,unlocked=this.save.data.unlocked>=propUnlock(prop);
   this.rect(p,0,y,638,103,CREAM,18);this.text(p,ENERGY_PROP_LABEL[prop]+' · '+this.save.data.inventory[prop],-157,y+23,22,INK,300,45);
   this.text(p,unlocked?'任选金币/星片兑换':'第 '+propUnlock(prop)+' 关解锁',-157,y-23,19,MUTED,300,44);
   this.button(p,ENERGY_COST[prop]+'金币',47,y,122,54,()=>{if(this.save.buy(prop,'coins'))this.shop();},YELLOW,unlocked&&this.save.data.coins>=ENERGY_COST[prop],21);
   this.button(p,'3星片',188,y,116,54,()=>{if(this.save.buy(prop,'shards'))this.shop();},BLUE,unlocked&&this.save.data.shards>=3,21);
   if(this.ad.available&&unlocked)this.button(p,'视频',286,y,62,54,()=>void this.rewardProp(prop),MINT,!this.busy,18);
  });
  this.button(p,'返回首页',0,-531,300,54,()=>this.showHome());
 }
 private async rewardProp(prop:EnergyProp){if(this.busy||!this.ad.available)return;const gen=this.generation,id='energy-prop-'+Date.now()+'-'+(++this.adSeq);this.busy=true;
  const res=await this.ad.showRewarded('prop',id);if(this.disposed||gen!==this.generation)return;this.busy=false;
  if(res==='completed')this.save.adReward(id,prop);this.shop();
 }
 start(id:number){const level=getEnergyLevel(id);if(!level){this.map();return;}const p=this.surface('play');this.level=level;this.world=new EnergyWorld(level);
  this.text(p,'第 '+String(id).padStart(2,'0')+' 关  /  '+level.name,-76,554,30,INK,510,58);
  this.button(p,'Ⅱ',292,553,66,56,()=>this.pause(),CREAM,true,29);
  this.goalLabel=this.text(p,'',-177,495,27,INK,307,54);this.strokeLabel=this.text(p,'',114,495,27,INK,265,54);
  this.rect(p,237,429,142,46,CREAM,18);this.coinLabel=this.text(p,'● '+this.save.data.coins,237,429,23,GOLD,132,44);
  this.combo=this.text(p,'',-63,429,24,GOLD,420,46);
  this.meter=this.graphic(p,'Goals meter',-7,463);
  this.board=this.graphic(p,'Energy board',0,43,600,720);this.guide=this.graphic(p,'Optional first stroke hint',0,43);this.boardFx=this.graphic(p,'Energy effects',0,43);this.comboPopup=this.text(p,'',0,354,42,GOLD,560,69);
  this.mission=this.text(p,level.subtitle+' · 三星'+energyThreeStarStrokes(id)+'笔',0,-337,21,INK,661,48);
  this.status=this.text(p,'',0,-385,22,MUTED,665,58);
  const trial=trialStages[id];const unlocked=ENERGY_PROPS.filter(q=>propUnlock(q)<=Math.max(id,this.save.data.unlocked)&&q!==trial&&this.save.data.inventory[q]>0);
  const shown=[...(trial?[trial]:[]),...unlocked];
  if(shown.length){shown.forEach((q,i)=>{const x=(i%3-1)*209,y=-444-Math.floor(i/3)*52;
   const l=this.button(p,ENERGY_PROP_LABEL[q]+(q===trial?' · 免费':' '+this.save.data.inventory[q]),x,y,205,46,()=>this.useProp(q),q===trial?YELLOW:CREAM,true,18);this.propLabels.set(q,l);});
   if(shown.length<=6)this.text(p,'最多使用2件 · 试用不扣库存',0,-560,18,MUTED,630,36);
  }else{this.rect(p,0,-470,612,94,CREAM,20);this.text(p,'手指划线 · 核心接力 · 松手连爆',0,-470,24,INK,590,70);}
  this.coinFx=this.graphic(p,'Coin reward');
  this.input=new EnergyInput({local:(uiX,uiY)=>{const b=this.board?.node.getComponent(UITransform);if(!b)return undefined;const v=b.convertToNodeSpaceAR(new Vec3(uiX,uiY,0));return {x:v.x+300,y:v.y+360};},
   canDraw:()=>!!this.world&&this.world.phase==='ready'&&!this.paused&&!this.overlay&&!this.busy,
   change:pts=>{this.trace=pts;if(!pts.length&&this.world?.phase==='ready'&&this.status&&this.level)this.status.string=this.world.shotsUsed?'观察剩余核心，再画下一笔':this.level.hint;},
   done:pts=>{const w=this.world;if(!w)return;if(w.commit(pts)){this.comboMilestone=0;this.comboAge=99;this.audio.play('launch');this.status!.string='能量释放！看它如何接力…';}else this.status!.string='路径没有激活核心 · 不扣能量，重新画';}
  }).bind();
  this.refresh();this.draw();
 }
 private useProp(q:EnergyProp){const w=this.world,l=this.level;if(!w||!l||this.overlay||this.paused||this.busy)return;if(!w.canArm(q)){this.status!.string='本局最多使用2件；同一道具仅一次';return;}
  const trial=trialStages[l.id]===q;if(!trial&&!this.save.consume(q)){this.status!.string='库存不足或存档无法写入';return;}
  if(w.arm(q)){this.audio.play('prop');this.input?.cancel();this.status!.string=propIntro[q];this.refreshPropLabels();}
 }
 private refreshPropLabels(){const w=this.world,l=this.level;if(!w||!l)return;for(const [q,label] of this.propLabels)label.string=ENERGY_PROP_LABEL[q]+(w.usedProps.includes(q)?' · 已用':trialStages[l.id]===q?' · 免费':' · '+this.save.data.inventory[q]);}
 private refresh(){
  const w=this.world;if(!w)return;this.goalLabel!.string='金标 '+(w.totalGoals-w.remaining)+' / '+w.totalGoals;this.strokeLabel!.string='剩 '+w.strokes+' 笔 · '+w.level.maxLinks+'芯/笔';
  this.combo!.string=w.combo>1?'COMBO ×'+w.combo+'    '+w.score+' PTS':w.score+' PTS';
  this.meter!.clear();this.meter!.fillColor=new Color(223,215,213);this.meter!.roundRect(-278,-5,556,10,5);this.meter!.fill();
  if(w.totalGoals>w.remaining){this.meter!.fillColor=MINT;this.meter!.roundRect(-278,-5,556*cl((w.totalGoals-w.remaining)/w.totalGoals),10,5);this.meter!.fill();}
  if(this.trace.length){const preview=w.preview([...this.trace]);this.status!.string=(preview.blocked?'隔板阻挡  ·  ':'')+'连接 '+preview.ids.length+'/'+w.level.maxLinks+' · 能量 '+Math.round(preview.length)+'/'+w.level.maxLength+(preview.truncated?' · 已达上限':'');}
  else if(w.phase==='ready'&&w.shotsUsed===0&&this.status!.string==='')this.status!.string=this.level!.hint;
  else if(w.phase==='ready'&&this.status!.string.includes('能量释放'))this.status!.string='观察留下的核心，再画下一笔';
 }
 private draw(){
  const w=this.world;if(!w||!this.board||!this.boardFx)return;
  const preview=this.trace.length?w.preview([...this.trace]):undefined;
  this.art.draw(this.board,w,preview?.points||[],preview?.ids||[]);
  this.art.drawEffects(this.boardFx);
  if(this.guide){this.guide.clear();const start=this.level?.id===1&&w.shotsUsed===0&&!this.trace.length&&!this.overlay&&w.phase==='ready';
   if(start){const points=this.level?.solution?.[0]?.slice(0,3)||[];const g=this.guide;
    for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],dist=Math.hypot(b.x-a.x,b.y-a.y);
     for(let t=12;t<dist-12;t+=18){const f=t/dist;g.fillColor=new Color(42,40,79,90);g.circle(a.x+(b.x-a.x)*f-300,a.y+(b.y-a.y)*f-360,3.8);g.fill();}}
    if(points.length){const a=points[0];g.strokeColor=new Color(255,255,255,245);g.lineWidth=4;g.circle(a.x-300,a.y-360,cl(this.elapsed%1.5/1.5)*23+28);g.stroke();}
   }
  }
 }
 private modal(s:string){if(this.overlay){this.overlay.active=false;this.overlay.destroy();}const p=this.pageNode!;
  const m=this.node(p,'Energy modal',0,0,720,1280);const shade=this.graphic(m,'Shade');shade.fillColor=new Color(35,30,61,163);shade.rect(-360,-640,720,1280);shade.fill();
  this.rect(m,0,0,607,685,CREAM,42);this.title=this.text(m,s,0,259,41,INK,550,78);this.overlay=m;return m;
 }
 private closeModal(){if(this.overlay){this.overlay.active=false;this.overlay.destroy();this.overlay=undefined;}}
 private pause(){if(!this.world||!['ready','resolving'].includes(this.world.phase)||this.overlay)return;this.input?.cancel();this.paused=true;const m=this.modal('休息一会儿');
  this.text(m,'连锁状态已保留',0,146,26,MUTED);
  this.button(m,'继续',0,35,415,80,()=>{this.paused=false;this.closeModal();},MINT,true,31);
  this.button(m,'重新挑战',0,-67,415,72,()=>this.start(this.level!.id),YELLOW);
  this.button(m,'返回首页',0,-171,415,72,()=>this.showHome());
 }
 private settle(){
  const w=this.world,l=this.level;if(!w||!l||w.phase!=='won'||this.award!==undefined)return;
  this.stars=w.revived?1:w.shotsUsed<=energyThreeStarStrokes(l.id)?3:2;
  const before=this.save.data.coins;this.award=this.save.win(l.id,this.stars,!w.usedProps.length&&!w.revived);
  if(this.award&&this.award.coins>0){this.victory.beginCoins(this.coinOrigins,before,this.award.coins,{x:237,y:429});this.coinRolling=true;}
  this.audio.play('win',.72);
 }
 private result(){
  const w=this.world,l=this.level;if(!w||!l||this.overlay)return;const won=w.phase==='won';const m=this.modal(won?(w.shotsUsed===1?'一笔全清！':'连锁成功！'):'还差一点，别急');
  if(won){this.resultFx=this.graphic(m,'Victory sparkles');this.victory.beginCelebration(this.stars);
   this.text(m,'COMBO ×'+w.bestCombo+'   /   '+w.shotsUsed+' 笔   /   '+w.score+' PTS',0,55,23,INK,572,50);
   this.text(m,this.award?'金币 +'+this.award.coins+'  ·  星片 +'+this.award.shards:'存档写入失败，奖励未保存',0,5,29,GOLD,560,60);
   this.text(m,this.award?.newMedal?'无道具勋章已获得':'',0,-42,20,MUTED,550,40);
   this.button(m,l.id<ENERGY_LEVELS.length?'下一关':'完成首章 · 回地图',0,-119,440,73,()=>l.id<ENERGY_LEVELS.length?this.start(l.id+1):this.map(),RED,!!this.award,30);
   this.button(m,'重新挑战',0,-201,440,57,()=>this.start(l.id),YELLOW);
   if(this.ad.available&&this.award&&this.award.coins>0)this.button(m,'自愿观看视频 · 金币翻倍',0,-260,440,48,()=>void this.doubleReward(),BLUE,true,22);
  }else{
   this.text(m,'还剩 '+w.remaining+' 个目标 · 尝试改变能量顺序',0,148,25,MUTED,572,85);
   this.button(m,'免费重试',0,36,440,86,()=>this.start(l.id),RED,true,32);
   if(this.ad.available&&!w.revived)this.button(m,'自愿观看视频 · 补1笔续关',0,-69,440,68,()=>void this.revive(),BLUE);
  }
  this.button(m,'回首页',0,-310,388,49,()=>this.showHome(),CREAM,true,23);
 }
 private async revive(){const w=this.world;if(!w||!this.ad.available||this.busy||w.revived||w.phase!=='lost')return;const gen=this.generation,id='energy-revive-'+Date.now()+'-'+(++this.adSeq);this.busy=true;
  const res=await this.ad.showRewarded('revive',id);if(this.disposed||gen!==this.generation||w!==this.world)return;this.busy=false;
  if(res==='completed'&&w.revive()){this.closeModal();this.resultAge=-1;this.status!.string='获得1笔能量 · 继续挑战';}
 }
 private async doubleReward(){const award=this.award;if(this.busy||this.doubled||!award||!this.ad.available)return;const gen=this.generation,id='energy-double-'+Date.now()+'-'+(++this.adSeq);this.busy=true;
  const res=await this.ad.showRewarded('double',id);if(this.disposed||gen!==this.generation)return;this.busy=false;
  if(res==='completed'&&this.save.adDouble(id,award.coins)){this.doubled=true;this.title!.string='奖励翻倍成功！';if(this.coinLabel)this.coinLabel.string='● '+this.save.data.coins;}
 }
 update(dt:number){if(this.disposed||this.page!=='play'||!this.world)return;const w=this.world;dt=Math.max(0,Math.min(dt,.10));if(!this.paused&&!this.busy){this.elapsed+=dt;w.update(dt);}
  const events=w.drainEvents();if(events.length){this.art.emit(events);for(const e of events){if(e.kind==='hit')this.audio.impact(false,w.combo);if(e.kind==='clear'){this.audio.impact(true,w.combo);this.coinOrigins.push({x:e.x-300,y:e.y-317});if(this.coinOrigins.length>64)this.coinOrigins.shift();if(this.save.data.settings.vibration&&w.combo%4===0)try{(globalThis as any).wx?.vibrateShort?.({type:'light'});}catch{}}}}
  const vdt=this.paused||this.busy?0:dt;
  if(w.phase==='resolving'&&w.combo>=4&&Math.floor(w.combo/4)>this.comboMilestone){
   this.comboMilestone=Math.floor(w.combo/4);this.comboAge=0;
   if(this.comboPopup){this.comboPopup.string=w.combo>=16?'满屏连锁 ×'+w.combo:w.combo>=8?'超级接力 ×'+w.combo:'连锁 ×'+w.combo;this.comboPopup.color=w.combo>=16?new Color(177,59,128):w.combo>=8?new Color(179,81,12):new Color(43,137,127);}
  }
  this.comboAge+=vdt;
  if(this.comboPopup){if(this.comboAge>=.7)this.comboPopup.string='';else{const f=cl(this.comboAge/.7),scale=1+Math.sin(f*Math.PI)*.16;this.comboPopup.node.setScale(scale,scale,1);this.comboPopup.node.setPosition(0,350+Math.sin(f*Math.PI)*16,0);}}
  this.art.update(w.remaining===0&&w.phase==='resolving'?vdt*.58:vdt);this.refresh();this.draw();
  if(w.phase==='won'||w.phase==='lost'){if(this.resultAge<0){this.resultAge=0;if(w.phase==='won')this.settle();}
   this.resultAge+=dt;if(this.resultAge>(w.phase==='won'?1.35:.6))this.result();
  }
  if(this.coinFx&&this.coinLabel&&this.coinRolling){const f=this.victory.updateCoins(this.coinFx,dt);this.coinLabel.string='● '+f.balance;if(f.arrived)this.audio.coin();if(f.finished)this.coinRolling=false;}
  if(this.resultFx&&this.overlay){const f=this.victory.updateCelebration(this.resultFx,dt);if(f.star)this.audio.star(f.star);if(this.title)this.title.node.setScale(f.titleScale,f.titleScale,1);}
 }
}
