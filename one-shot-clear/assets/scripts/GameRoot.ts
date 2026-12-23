import {_decorator, Component, Node, Graphics, Label, UITransform, Color, Layers, Vec3, EventTouch, sys, game, Game, view, ResolutionPolicy, tween, UIOpacity} from 'cc';
import {LevelLoader} from './model/LevelLoader';
import {LaunchInput} from './input/LaunchInput';
import {TowerWorld} from './tower/TowerWorld';
import {TowerView} from './tower/TowerView';
import {getTowerLevel} from './tower/TowerLevels';
import {adaptTowerLevel} from './tower/TowerTypes';
import type {TowerLevel,TowerPose,TowerImpact,Material as TowerMaterial} from './tower/TowerTypes';
import {GameSession} from './model/GameSession';
import type {Prop} from './model/GameSession';
import {PhysicsWorld} from './physics/PhysicsWorld';
import type {Shot} from './physics/PhysicsWorld';
import {EffectPool, COLORS, materialFor} from './view/EffectPool';
import {MechanismFX} from './view/MechanismFX';
import {VictoryFX} from './view/VictoryFX';
import {CLASSIC_PROPS, TOWER_PROPS, PRICES, SaveService} from './services/SaveService';
import {TowerLoadout} from './tower/TowerLoadout';
import {EnergyScreen} from './energy/EnergyScreen';
import {getTowerTutorial,unlockedTowerProps} from './tower/TowerTutorials';
import {AdService} from './services/AdService';
import {AudioService} from './services/AudioService';
import {DESIGN_WIDTH,DESIGN_HEIGHT,PREVIEW_DRAFTS,PREVIEW_LIMIT,REWARDED_VIDEO_AD_UNIT_ID} from './config';
const {ccclass}=_decorator;
// Warm, playful arcade palette: matte candy surfaces and solid colored accents, not neon UI.
const ink=new Color(72,45,84), sky=new Color(255,243,220), white=new Color(255,252,240), blue=new Color(31,165,197), muted=new Color(118,91,130);
const panel=new Color(255,249,234), gold=new Color(218,116,25), mint=new Color(39,141,102), deep=new Color(75,42,83);
const coral=new Color(255,142,110), banana=new Color(255,210,80), lilac=new Color(198,169,245), aqua=new Color(123,218,232), green=new Color(126,214,167);
const candy=[coral,banana,lilac,aqua,green];
const boardInk=new Color(67,52,107);
const boardThemes=[boardInk,new Color(41,103,109),new Color(55,91,141),new Color(115,66,100),new Color(66,109,84),new Color(123,86,57),new Color(54,94,128),new Color(95,68,128),new Color(111,70,65),new Color(56,83,116)];
const names:Record<Prop,string>={ammo:'加弹',power:'强化球',aim:'智能瞄准',split:'分裂球',freeze:'冻结胶囊',undo:'撤回手套',pierce:'穿透球',magnet:'磁力球',chain:'连锁核心'};
const propDescriptions:Record<Prop,string>={ammo:'增加一枚可发射能量球',power:'下一炮的冲击力与损伤更强',aim:'显示更长的弹道辅助线',split:'一次发射三枚独立物理小球',freeze:'短暂减缓结构并抑制磁场',undo:'恢复上一炮前的结构与弹药',pierce:'穿破轻材质，最多连续穿透数件',magnet:'下一球吸引附近可移动金属件',chain:'放大实际连锁冲击与爆芯联动'};
const attackProps:Prop[]=['pierce','split','magnet','chain','power'];
const supportProps:Prop[]=['ammo','aim','freeze','undo'];
const chapters=['基础实验','连锁实验','弹射实验','结构实验','精密实验','能量实验','磁力实验','联动实验','综合实验','大师实验'];
type Page='home'|'map'|'levels'|'play'|'shop'|'settings'|'book'|'daily'|'privacy';
@ccclass('GameRoot')
export class GameRoot extends Component {
 private screen:Node=null!;
 private energy?:EnergyScreen;
 private page:Page='home';
 private save!:SaveService;private classicSave!:SaveService;private towerSave!:SaveService;private mode:'tower'|'classic'='tower';
 private loader=new LevelLoader();private ad=new AdService(REWARDED_VIDEO_AD_UNIT_ID);
 private audio!:AudioService;private effects!:EffectPool;
 private session?:GameSession;private world?:PhysicsWorld|TowerWorld;private table?:Node;private plan?:TowerLevel;private towerView?:TowerView;
 private targets?:Graphics;private trails?:Graphics;private fx?:Graphics;private aim?:Graphics;private grid?:Graphics;private mechFX?:MechanismFX;
 private loadout?:TowerLoadout;private loadoutOverlay=false;private loadoutStatus?:Label;private slotLabels:Label[]=[];private equipLabel?:Label;private shopPage=0;
 private rewardFragments=0;private rewardSkin=false;private badgeText='';
 private flightFlags={pierce:false,magnet:false,chain:false};
 private towerCleared=new Set<string>();private towerShotCombo=0;private lastShotAngle=Math.PI/2;private flightPower=false;private flightSplit=false;private shellStyle:'standard'|'heavy'|'bounce'='standard';private styleLabels=new Map<string,Label>();
 private hud?:Label;private combo?:Label;private overlay?:Node;
 private drag?:Shot;private launcher?:LaunchInput;
 private generation=0;private adSeq=0;private activeAd=false;private resolved=false;private winCoins:number|null=null;private doubled=false;
 private endDelay=0;private displayPhase='';private chapter=1;private introAge=0;private propLabels=new Map<Prop,Label>();
 private victory!:VictoryFX;private coinLabel?:Label;private coinFx?:Graphics;private celebration?:Graphics;private modalTitle?:Label;private rewardOrigins:{x:number;y:number}[]=[];
 private hint?:Label;private mission?:Label;private stats?:Label;private meter?:Graphics;private bestCombo=0;private shotCount=0;private score=0;
 onLoad(){
  view.setDesignResolutionSize(DESIGN_WIDTH,DESIGN_HEIGHT,ResolutionPolicy.SHOW_ALL);
  this.classicSave=new SaveService(sys.localStorage,PREVIEW_DRAFTS);
  this.towerSave=new SaveService(sys.localStorage,PREVIEW_DRAFTS,'tower');
  this.save=this.towerSave;
  this.audio=new AudioService(this.node,()=>this.save.data.settings.sound);
  this.effects=new EffectPool(()=>this.save.data.settings.lowQuality);
  this.victory=new VictoryFX(()=>this.save.data.settings.lowQuality);
  game.on(Game.EVENT_HIDE,this.onHide,this);
  this.openEnergy();
 }
 private leaveEnergy(){this.energy?.dispose();this.energy=undefined;}
 private openEnergy(id?:number){
  this.leaveEnergy();this.shell('home','','');this.screen.active=false;
  this.energy=new EnergyScreen(this.node,mode=>{this.leaveEnergy();this.setMode(mode);this.showHome();});
  if(id!==undefined)this.energy.start(id);else this.energy.showHome();
 }
 public previewTowerHome(){if(PREVIEW_DRAFTS){this.leaveEnergy();this.setMode('tower');this.showHome();}}
 onDestroy(){this.leaveEnergy();this.launcher?.dispose();game.off(Game.EVENT_HIDE,this.onHide,this);this.world?.destroy();}
 private onHide(){if(this.energy){this.energy.hide();return;}this.launcher?.cancel();if(this.loadoutOverlay&&this.session?.phase==='ready')return;if(this.session?.phase==='flight'||this.session?.phase==='ready'){this.session.pause();this.drag=undefined;this.showPause();}}
 private make(parent:Node,name:string,x=0,y=0,w=1,h=1){
  const n=new Node(name);parent.addChild(n);n.layer=Layers.Enum.UI_2D;n.setPosition(x,y,0);
  n.addComponent(UITransform).setContentSize(w,h);return n;
 }
 private graphic(parent:Node,name:string,x=0,y=0,w=1,h=1){return this.make(parent,name,x,y,w,h).addComponent(Graphics);}
 private box(parent:Node,x:number,y:number,w:number,h:number,fill:Color,r=24){
  const g=this.graphic(parent,'Panel',x,y,w,h);
  g.fillColor=new Color(117,73,104,53);g.roundRect(-w/2-1,-h/2-8,w+2,h+2,r+1);g.fill();
  g.fillColor=new Color(Math.round(fill.r*.82),Math.round(fill.g*.77),Math.round(fill.b*.83));g.roundRect(-w/2,-h/2-5,w,h,r);g.fill();
  g.fillColor=fill;g.roundRect(-w/2,-h/2,w,h,r);g.fill();
  g.strokeColor=new Color(89,55,105,175);g.lineWidth=2;g.roundRect(-w/2+1,-h/2+1,w-2,h-2,r);g.stroke();
  g.fillColor=new Color(255,255,255,110);g.roundRect(-w/2+r*.82,h/2-11,Math.max(8,w*.38),5,3);g.fill();
  return g;
 }
 private label(parent:Node,text:string,x:number,y:number,size=28,color=ink,w=650,h=70){
  const n=this.make(parent,'Text',x,y,w,h);const l=n.addComponent(Label);
  l.string=text;l.fontSize=size;l.lineHeight=size+8;l.color=color;l.isBold=true;
  l.overflow=Label.Overflow.CLAMP;l.enableWrapText=true;return l;
 }
 private btn(parent:Node,title:string,x:number,y:number,w:number,h:number,call:()=>void,enabled=true,primary=false){
  const colors:Record<string,Color>={'加弹':banana,'强化球':coral,'智能瞄准':aqua,'分裂球':lilac,'冻结胶囊':green,'撤回手套':new Color(255,174,194),'穿透球':aqua,'磁力球':lilac,'连锁核心':coral};
  const word=title.split(' ')[0];
  let fill=colors[word]||(['章节地图','返回地图'].includes(title)?lilac:title.includes('商店')?banana:title.includes('任务')?green:title==='图鉴'?aqua:title==='设置'?new Color(255,188,209):panel);
  if(primary)fill=coral;if(!enabled)fill=new Color(216,209,221);
  const g=this.box(parent,x,y,w,h,fill,18);
  const l=this.label(g.node,title,0,0,Math.min(29,h*.43),enabled?ink:muted,w-12,h-6);
  if(enabled){g.node.on(Node.EventType.TOUCH_START,(e:EventTouch)=>{e.propagationStopped=true;g.node.setScale(.97,.97,1);});
   g.node.on(Node.EventType.TOUCH_CANCEL,()=>g.node.setScale(1,1,1));
   g.node.on(Node.EventType.TOUCH_END,(e:EventTouch)=>{e.propagationStopped=true;g.node.setScale(1,1,1);call();});}
  return l;
 }
 private shell(page:Page,title:string,subtitle=''){
  this.launcher?.dispose();this.launcher=undefined;this.generation++;this.activeAd=false;this.drag=undefined;this.world?.destroy();this.world=undefined;this.session=undefined;this.mechFX=undefined;this.plan=undefined;this.towerView=undefined;this.loadout=undefined;this.loadoutOverlay=false;this.loadoutStatus=undefined;this.slotLabels=[];this.equipLabel=undefined;this.grid=undefined;this.effects.clear();this.victory.clear();this.coinFx=undefined;this.celebration=undefined;this.coinLabel=undefined;this.rewardOrigins=[];
  if(this.screen){this.screen.active=false;this.screen.destroy();}
  this.page=page;this.overlay=undefined;this.screen=this.make(this.node,page,0,0,720,1280);
  this.drawBackground(this.screen);
  this.label(this.screen,title,0,485,50);
  if(subtitle)this.label(this.screen,subtitle,0,418,22,muted,660,64);
  this.hint=this.label(this.screen,PREVIEW_DRAFTS?'开发预览 · 候选关卡待验收':'',0,-568,20,muted);
 }
 private drawBackground(parent:Node){
  const g=this.graphic(parent,'Paper confetti background');g.fillColor=sky;g.rect(-360,-640,720,1280);g.fill();
  // Large, deliberately flat cut-paper shapes outside the content panel.
  g.fillColor=new Color(212,233,255);g.roundRect(-410,160,405,570,114);g.fill();
  g.fillColor=new Color(255,193,208);g.circle(352,493,236);g.fill();
  g.fillColor=new Color(199,239,200);g.circle(-350,-450,237);g.fill();
  g.fillColor=new Color(255,220,131);g.circle(331,-580,230);g.fill();
  for(let i=0;i<26;i++){
   const x=-344+(i*113)%686,y=-601+(i*197)%1190,c=candy[i%candy.length];
   g.fillColor=new Color(c.r,c.g,c.b,135);
   if(i%3===0)g.circle(x,y,4+i%3);else if(i%3===1)g.roundRect(x,y,13,5,3);else{g.moveTo(x,y+9);g.lineTo(x+9,y);g.lineTo(x,y-9);g.lineTo(x-9,y);g.close();}g.fill();
  }
  g.fillColor=new Color(255,251,240,218);g.roundRect(-338,-575,676,1119,42);g.fill();
  g.strokeColor=new Color(139,101,149,90);g.lineWidth=2;g.roundRect(-338,-575,676,1119,42);g.stroke();
  // Five-color trim appears in a controlled strip, rather than everywhere at once.
  for(let i=0;i<5;i++){g.fillColor=candy[i];g.roundRect(-300+i*123,534,108,8,4);g.fill();}
 }
 private setMode(mode:'tower'|'classic'){this.mode=mode;this.save=mode==='tower'?this.towerSave:this.classicSave;}
 private get modeLimit(){return this.mode==='tower'?10:(PREVIEW_DRAFTS?PREVIEW_LIMIT:500);}
 private towerPropUnlocked(p:Prop){return unlockedTowerProps(Math.max(this.save.data.unlockedLevel,this.plan?.id||1)).includes(p);}
 private trialForCurrent(){return this.plan?getTowerTutorial(this.plan.id):undefined;}
 private get launchOrigin(){return this.plan?.launcher||{x:300,y:30};}
 private towerHint(second=false){const parts=this.plan?.recommended.split(/[。；，]/).map(x=>x.trim()).filter(Boolean)||[];return (second?parts[1]||parts[0]:parts[0])||'拖拽蓄力 · 松手撞向结构';}
 private get towerWorld(){return this.world instanceof TowerWorld?this.world:undefined;}
 private get classicWorld(){return this.world instanceof PhysicsWorld?this.world:undefined;}
 private materialFx(m:TowerMaterial){return m==='wood'||m==='brick'?'brick':m;}
 private homeButton(){this.btn(this.screen,'返回首页',0,-490,300,66,()=>this.showHome());}
 private showHome(){
  this.shell('home','一炮全清',this.mode==='tower'?'物理拆塔 · 10关全新挑战':'经典弹射 · 彩色潮玩500关');
  if(this.mode==='tower'){const first=getTowerLevel(Math.min(this.save.data.unlockedLevel,10))||getTowerLevel(1);if(first){const bg=this.graphic(this.screen,'Structure miniature',-168,42);bg.node.setScale(.56,.56,1);const thumbnail=new TowerView(first);thumbnail.drawBackground(bg,true);thumbnail.draw(bg,first.pieces.map(p=>({...p,angle:p.angle||0,fallen:false,broken:false,vx:0,vy:0})),0,true);thumbnail.drawLauncher(bg,first.launcher,0,90);}}else{
  const g=this.graphic(this.screen,'Toy',0,210);
  for(let i=4;i>=0;i--){g.strokeColor=new Color(candy[i].r,candy[i].g,candy[i].b,130);g.lineWidth=10;g.circle(0,0,130+i*12);g.stroke();}
  for(let i=0;i<18;i++){const a=i*Math.PI/9;g.strokeColor=candy[i%candy.length];g.lineWidth=3;g.moveTo(Math.cos(a)*166,Math.sin(a)*145);g.lineTo(Math.cos(a)*183,Math.sin(a)*159);g.stroke();}
  for(let i=0;i<6;i++){
   const a=i*Math.PI/3;const x=Math.cos(a)*125,y=Math.sin(a)*105;
   this.drawToy(g,x,y,50,Object.values(COLORS)[i%5],1,i%3);
  }
  this.drawOrb(g,0,0,44,blue);}
  this.label(this.screen,this.mode==='tower'?'命中弱点 · 眼看高塔崩塌':'一击触发 · 全屏连锁',0,-14,26,gold);
  this.label(this.screen,'● 金币 '+this.save.data.coins+(this.mode==='tower'?'    ◆ 星片 '+this.save.fragments:''),0,-78,26,gold,600,65);
  const id=Math.min(this.save.data.unlockedLevel,this.modeLimit);
  this.btn(this.screen,(this.mode==='tower'?'开始拆塔':'继续挑战')+' · 第 '+id+' 关',0,-165,470,86,()=>void this.startLevel(id),true,true);
  this.btn(this.screen,this.mode==='tower'?'拆塔工坊 · 10关':'章节地图',0,-272,470,72,()=>this.showMap());
  this.btn(this.screen,'道具商店',-125,-365,230,65,()=>this.showShop());
  this.btn(this.screen,'每日任务',125,-365,230,65,()=>this.showDaily());
  this.btn(this.screen,'图鉴',-125,-450,230,65,()=>this.showBook());
  this.btn(this.screen,'设置',125,-450,230,65,()=>this.showSettings());
  this.btn(this.screen,this.mode==='tower'?'切换经典弹射':'切换物理拆塔',-136,-522,259,52,()=>{this.setMode(this.mode==='tower'?'classic':'tower');this.showHome();});
  this.btn(this.screen,'返回一笔引爆',136,-522,259,52,()=>this.openEnergy());
 }
 private showMap(){
  if(this.mode==='tower'){this.showTowerLevels();return;}
  this.shell('map','章节地图','十座实验室 · 500 关候选');
  chapters.forEach((name,i)=>{
   const enabled=(i*50+1)<=this.save.data.unlockedLevel&&(!PREVIEW_DRAFTS||(i*50+1)<=PREVIEW_LIMIT);
   this.btn(this.screen,(i+1)+' · '+name+(enabled?'':' 🔒'),i%2===0?-152:152,315-Math.floor(i/2)*148,280,108,()=>this.showLevels(i+1),enabled);
  });this.homeButton();
 }
 private showTowerLevels(){
  this.shell('levels','拆塔工坊','10个真实动态结构 · 金标是通关目标');
  for(let i=0;i<10;i++){const plan=getTowerLevel(i+1);if(!plan)continue;
   const x=i%2===0?-155:155,y=340-Math.floor(i/2)*155,stars=this.save.data.starsByLevel[i+1]||0,enabled=i+1<=this.save.data.unlockedLevel;
   const card=this.box(this.screen,x,y,294,130,enabled?candy[i%candy.length]:new Color(218,209,225),20);
   const mini=this.graphic(card.node,'Miniature',-136,-45,1,1);mini.node.setScale(.145,.145,1);
   const view=new TowerView(plan);view.drawBackground(mini,true);view.draw(mini,plan.pieces.map(p=>({...p,angle:p.angle||0,fallen:false,broken:false,vx:0,vy:0})),0,true);
   this.label(card.node,(i+1)+' · '+plan.name,51,23,22,ink,175,57);
   this.label(card.node,enabled?'★'.repeat(stars)+'☆'.repeat(3-stars):'未解锁',52,-31,19,muted,175,35);
   if(enabled){card.node.on(Node.EventType.TOUCH_START,(e:EventTouch)=>{e.propagationStopped=true;card.node.setScale(.97,.97,1);});card.node.on(Node.EventType.TOUCH_CANCEL,()=>card.node.setScale(1,1,1));card.node.on(Node.EventType.TOUCH_END,(e:EventTouch)=>{e.propagationStopped=true;card.node.setScale(1,1,1);void this.startLevel(i+1);});}
  }
  this.homeButton();
 }
 private showLevels(chapter:number){
  this.chapter=chapter;this.shell('levels',chapters[chapter-1],'选择关卡 · ⭐ 为本机最好成绩');
  for(let i=0;i<50;i++){
   const id=(chapter-1)*50+i+1,stars=this.save.data.starsByLevel[id]||0;
   const enabled=id<=this.save.data.unlockedLevel&&(!PREVIEW_DRAFTS||id<=PREVIEW_LIMIT);
   this.btn(this.screen,id+(stars?' ★'+stars:''),-276+(i%5)*138,350-Math.floor(i/5)*79,125,64,()=>void this.startLevel(id),enabled);
  }
  this.btn(this.screen,'返回地图',0,-490,270,64,()=>this.showMap());
 }
 private showShop(page=this.shopPage){
  this.shopPage=page;
  this.shell('shop','道具商店','金币 '+this.save.data.coins+(this.mode==='tower'?' · 星片 '+this.save.fragments:''));
  if(this.mode==='tower'){
   this.btn(this.screen,(page===0?'✓ ':'')+'攻击道具',-210,365,196,53,()=>this.showShop(0));
   this.btn(this.screen,(page===1?'✓ ':'')+'辅助道具',0,365,196,53,()=>this.showShop(1));
   this.btn(this.screen,'能量球外观',210,365,196,53,()=>this.showSkins());
   const props=page===0?attackProps:supportProps;
   props.forEach((p,i)=>{
    const y=280-i*142,unlocked=this.towerPropUnlocked(p);
    this.box(this.screen,0,y-13,652,128,panel,20);
    this.label(this.screen,names[p]+'  ·  '+this.save.data.inventory[p]+' 个',-142,y+25,24,ink,336,42);
    this.label(this.screen,propDescriptions[p],-140,y-22,19,muted,334,58);
    const unlockAt=Array.from({length:10},(_,j)=>j+1).find(stage=>unlockedTowerProps(stage).includes(p))||1;
    this.btn(this.screen,unlocked?PRICES[p]+' 金币':'第 '+unlockAt+' 关解锁',180,y+30,238,42,()=>{
     if(this.save.buy(p))this.showShop(page);else this.hint!.string='金币不足或存档不可写';
    },unlocked&&this.save.data.coins>=PRICES[p]);
    this.btn(this.screen,'3 星片兑换',180,y-18,238,42,()=>{if(this.save.redeemFragments(p))this.showShop(page);else this.hint!.string='还需要星片';},unlocked&&this.save.fragments>=3);
    if(this.ad.available&&unlocked)this.btn(this.screen,'自愿视频领1个',180,y-57,238,33,()=>void this.propReward(p));
   });
  }else{
   this.btn(this.screen,'能量球外观',0,365,250,50,()=>this.showSkins());
   CLASSIC_PROPS.forEach((p,i)=>{
    this.label(this.screen,names[p]+' · 库存 '+this.save.data.inventory[p],-122,310-i*122,26,ink,340);
    this.btn(this.screen,PRICES[p]+' 金币',172,310-i*122,220,58,()=>{
     if(this.save.buy(p))this.showShop();else this.hint!.string='金币不足或存档不可写';
    },this.save.data.coins>=PRICES[p]);
    if(this.ad.available)this.btn(this.screen,'自愿看视频领 1 个',172,270-i*122,218,37,()=>void this.propReward(p));
   });
  }
  this.homeButton();
 }
 private get ballColor(){
  if(this.mode==='tower'){
   const s=this.session,live=this.towerWorld?.activeEffects||this.flightFlags;
   if((live.chain&&s?.phase==='flight')||(s?.phase==='ready'&&s.queuedChain))return COLORS['橙'];
   if((live.magnet&&s?.phase==='flight')||(s?.phase==='ready'&&s.queuedMagnet))return COLORS['紫'];
   if((live.pierce&&s?.phase==='flight')||(s?.phase==='ready'&&s.queuedPierce))return COLORS['绿'];
   if(this.shellStyle==='heavy')return COLORS['黄'];if(this.shellStyle==='bounce')return COLORS['紫'];
   if(this.save.selectedSkin==='festival')return Object.values(COLORS)[Math.floor(this.introAge*6)%5];
  }
  return this.save.selectedSkin==='mint'?COLORS['绿']:this.save.selectedSkin==='gold'?COLORS['黄']:blue;
 }
 private showSkins(){
  this.shell('shop','能量球外观','外观仅用于装饰 · 不改变物理规则');
  const items=this.mode==='tower'?(['classic','mint','gold','festival'] as const):(['classic','mint','gold'] as const);
  const g=this.graphic(this.screen,'Skins');
  items.forEach((skin,i)=>{
   const x=this.mode==='tower'?(i%2===0?-154:154):-210+i*210,y=this.mode==='tower'?285-Math.floor(i/2)*285:230;
   if(skin==='festival'){for(let j=4;j>=0;j--){g.strokeColor=Object.values(COLORS)[j];g.lineWidth=7;g.circle(x,y,31+j*7);g.stroke();}this.drawOrb(g,x,y,27,blue);}
   else this.drawOrb(g,x,y,48,skin==='classic'?blue:skin==='mint'?COLORS['绿']:COLORS['黄']);
   const selected=this.save.selectedSkin===skin,owned=this.save.skinOwned(skin);
   this.label(this.screen,({classic:'清透蓝',mint:'薄荷绿',gold:'琥珀金',festival:'彩虹庆典球'} as const)[skin],x,y-74,24,ink,225,44);
   const text=selected?'使用中':owned?'选择':skin==='festival'?'3枚倒塌勋章':(skin==='mint'?100:150)+' 金币';
   this.btn(this.screen,text,x,y-126,218,54,()=>{if(this.save.pickSkin(skin))this.showSkins();else this.hint!.string='金币不足或尚未解锁';},!selected&&(skin!=='festival'||owned));
  });
  if(this.mode==='tower')this.label(this.screen,'80%拆塔勋章 '+Math.min(3,this.save.tower80Count)+' / 3',0,-336,25,gold,600,46);
  this.btn(this.screen,'返回道具商店',0,-414,350,52,()=>this.showShop());this.homeButton();
 }
 private async propReward(prop:Prop){
  if(this.activeAd||this.mode==='tower'&&!this.towerPropUnlocked(prop))return;
  const ticket=this.generation;this.activeAd=true;
  const requestId=Date.now()+'-'+ticket+'-'+(++this.adSeq)+'-prop-'+prop;
  const result=await this.ad.showRewarded('prop',requestId);
  if(ticket!==this.generation||this.page!=='shop')return;
  this.activeAd=false;
  if(result==='completed'&&this.save.reward(requestId,s=>{s.inventory[prop]++;}))this.showShop();
  else if(this.hint)this.hint.string='视频未完整观看、暂不可用或存档失败';
 }
 private showDaily(){
  this.shell('daily','每日挑战',this.mode==='tower'?'完成三次挑战 · 30金币＋1星片':'完成三次挑战，领取 30 金币');
  const d=this.save.data.daily;const now=new Date();const today=now.getFullYear()+'-'+(now.getMonth()+1)+'-'+now.getDate();
  const wins=d.day===today?d.wins:0;
  this.label(this.screen,'今日完成 '+Math.min(wins,3)+' / 3',0,160,46);
  this.btn(this.screen,d.day===today&&d.claimed?'今日已领取':'领取奖励',0,20,350,82,()=>{if(this.save.dailyClaim())this.showDaily();},wins>=3&&!d.claimed,true);this.homeButton();
 }
 private showBook(){
  this.shell('book','实验图鉴','玻璃 · 积木 · 冰晶 · 金属');
  const g=this.graphic(this.screen,'Collection');
  (['glass','brick','ice','metal'] as const).forEach((material,i)=>{const x=i%2===0?-150:150,y=220-Math.floor(i/2)*190;this.drawToy(g,x,y,48,Object.values(COLORS)[i],1,[2,0,1,3][i]);this.effects.surface(g,x,y,48,material);this.label(this.screen,(['玻璃碎片','积木碎块','冰晶崩解','金属零件'] as const)[i],x,y-80,23,ink,250);});
  this.label(this.screen,this.mode==='tower'?'推倒或破坏所有金标结构目标。\n识别承重梁、玻璃、重物和能量机关。':'清空全部目标才算获胜。\n能量冲击可触发连锁；障碍不计入目标。',0,-220,27,ink,620,160);this.homeButton();
 }
 private showSettings(){
  this.shell('settings','设置');
  const settings=this.save.data.settings;
  (['sound','vibration','lowQuality'] as const).forEach((key,i)=>this.btn(this.screen,({sound:'音效',vibration:'震动',lowQuality:'低画质'}[key])+'：'+(settings[key]?'开启':'关闭'),0,280-i*105,420,76,()=>{if(this.save.setting(key,!settings[key]))this.showSettings();},true));
  this.btn(this.screen,'隐私说明',0,-110,420,76,()=>this.showPrivacy());this.homeButton();
 }
 private showPrivacy(){
  this.shell('privacy','隐私说明');
  this.label(this.screen,'当前源码预览仅在设备本地保存关卡、金币、设置与道具记录。\n没有登录、排行榜或个人信息上传。\n广告位为空时不会请求广告。将来接入真实微信广告后，应按平台要求完善并发布实际隐私政策。',0,80,28,ink,630,420);
  this.btn(this.screen,'返回设置',0,-490,300,66,()=>this.showSettings());
 }
 public previewLevel(id:number){if(PREVIEW_DRAFTS&&Number.isInteger(id)&&id>=1&&id<=PREVIEW_LIMIT){if(id<=10){this.openEnergy(id);}else this.previewClassicLevel(id);}}
 public previewTowerLevel(id:number){if(PREVIEW_DRAFTS&&Number.isInteger(id)&&id>=1&&id<=10){this.leaveEnergy();this.setMode('tower');void this.startLevel(id);}}
 public previewClassicLevel(id:number){if(PREVIEW_DRAFTS&&Number.isInteger(id)&&id>=1&&id<=PREVIEW_LIMIT){this.leaveEnergy();this.setMode('classic');void this.startLevel(id);}}
 private async startLevel(id:number){
  this.shell('play','加载第 '+id+' 关');
  const ticket=this.generation;
  try{
   if(PREVIEW_DRAFTS&&id>PREVIEW_LIMIT)throw Error('当前开发预览超出配置上限');
   const original=await this.loader.load(id,PREVIEW_DRAFTS);
   if(ticket!==this.generation)return;
   if(this.mode==='tower'){this.plan=getTowerLevel(id);if(!this.plan)throw Error('拆塔关卡不存在');this.towerView=new TowerView(this.plan);}
   const level=this.plan?adaptTowerLevel(this.plan,original):original;
   // 非正式候选仍由 LevelLoader 和预览上限控制。
   this.session=new GameSession(level,this.plan?'tower':'classic');const tutorial=this.trialForCurrent();if(this.plan){this.loadout=new TowerLoadout(tutorial?.prop||null,tutorial?[tutorial.prop]:[]);}this.rewardFragments=0;this.rewardSkin=false;this.badgeText='';this.flightFlags={pierce:false,magnet:false,chain:false};this.bestCombo=0;this.shotCount=0;this.score=0;this.towerCleared.clear();this.towerShotCombo=0;this.lastShotAngle=Math.PI/2;this.flightPower=false;this.flightSplit=false;this.shellStyle='standard';this.styleLabels.clear();this.resolved=false;this.winCoins=null;this.doubled=false;this.endDelay=0;this.displayPhase='ready';this.introAge=0;this.propLabels.clear();
   this.screen.active=false;this.screen.destroy();this.screen=this.make(this.node,'Game',0,0,720,1280);
   this.drawBackground(this.screen);
   const chapterTone=candy[(level.chapter)%candy.length],matColor=boardThemes[(level.chapter-1)%boardThemes.length];
   this.box(this.screen,0,480,662,110,new Color(Math.round(chapterTone.r*.68+255*.32),Math.round(chapterTone.g*.68+255*.32),Math.round(chapterTone.b*.68+239*.32)),28);
   this.label(this.screen,this.plan?'拆塔工坊 · 目标破坏':'第 '+String(level.chapter).padStart(2,'0')+' 章 · '+chapters[level.chapter-1],-210,516,18,blue,230,35);
   this.hud=this.label(this.screen,'',-90,478,34,ink,465,58);
   this.coinLabel=this.label(this.screen,'● '+this.save.data.coins,143,516,22,gold,195,34);
   this.btn(this.screen,'Ⅱ',279,480,76,76,()=>{this.session?.pause();if(this.session?.phase==='paused')this.showPause();});
   this.mission=this.label(this.screen,'',0,396,27,gold,650,60);
   this.stats=this.label(this.screen,'',0,342,20,muted,650,46);
   this.meter=this.graphic(this.screen,'Progress meter',0,314);
   this.box(this.screen,0,-28,668,674,candy[(level.chapter+1)%candy.length],40);
   this.box(this.screen,0,-28,644,648,new Color(255,225,161),35);
   const rim=this.graphic(this.screen,'Colorful toy tray trim',0,-28);
   for(let i=0;i<5;i++){rim.fillColor=candy[i];rim.roundRect(-281+i*116,306,103,8,4);rim.fill();rim.fillColor=candy[(i+2)%5];rim.roundRect(-281+i*116,-314,103,8,4);rim.fill();}
   this.table=this.make(this.screen,'Physics board',-300,-328,600,600);
   this.table.getComponent(UITransform)!.setAnchorPoint(0,0);
   const grid=this.grid=this.graphic(this.table,'Grid');
   if(this.towerView){this.towerView.drawBackground(grid,this.save.data.settings.lowQuality);}else{
   grid.fillColor=matColor;grid.roundRect(0,0,600,600,18);grid.fill();
   for(let i=0;i<12;i++){const k=i/12;grid.fillColor=new Color(matColor.r+Math.round(20*k),matColor.g+Math.round(19*k),matColor.b+Math.round(22*k));grid.rect(2,i*50+2,596,50);grid.fill();}
   // Soft dotted toy mat: the play area stays contrasting enough for the energy particles.
   for(let j=0;j<12;j++)for(let i=0;i<12;i++){grid.fillColor=new Color(255,245,226,18);grid.circle(25+i*50,25+j*50,2);grid.fill();}
   grid.strokeColor=new Color(Math.round(matColor.r*.62),Math.round(matColor.g*.62),Math.round(matColor.b*.68));grid.lineWidth=4;grid.roundRect(1,1,598,598,18);grid.stroke();
   for(const [i,x,y] of [[0,15,15],[1,585,15],[2,15,585],[3,585,585]]){grid.fillColor=candy[i];grid.circle(x,y,6);grid.fill();grid.fillColor=white;grid.circle(x-1,y+1,2);grid.fill();}
   grid.fillColor=new Color(45,35,78);grid.roundRect(244,5,112,50,25);grid.fill();
   grid.strokeColor=new Color(255,212,101);grid.lineWidth=3;grid.roundRect(244,5,112,50,25);grid.stroke();
   for(let i=0;i<3;i++){grid.fillColor=candy[i];grid.circle(252+i*8,15,2.3);grid.fill();}}
   this.targets=this.graphic(this.table,'Targets'); this.aim=this.graphic(this.table,'Aim');this.trails=this.graphic(this.table,'Trails');this.fx=this.graphic(this.table,'Effects');
   this.combo=this.label(this.table,'',300,this.plan?548:180,43,gold,580,88);
   if(this.plan){const tower=new TowerWorld(this.table,this.session,this.plan);this.world=tower;tower.onImpact=e=>this.towerImpact(e);tower.onPropCue=e=>this.effects.propContact(e);}else{const classic=new PhysicsWorld(this.table,this.session,()=>{});this.world=classic;this.mechFX=new MechanismFX(classic);}
   const board=this.table.getComponent(UITransform)!;
   this.launcher=new LaunchInput({
    toLocal:(x,y)=>board.convertToNodeSpaceAR(new Vec3(x,y,0)),
    origin:this.launchOrigin,
    canAim:()=>this.session?.phase==='ready'&&!this.overlay&&this.introAge>=.45&&(!this.towerWorld||this.towerWorld.ready),
    onAim:shot=>{this.drag=shot;},
    onRelease:shot=>{this.drag=undefined;this.launchShot(shot);},
    onCancel:()=>{this.drag=undefined;if(this.hint)this.hint.string=this.plan?this.towerHint():'拖拽蓄力 · 松手发射 · 连锁清空';}
   }).bind();
   this.hint=this.label(this.screen,this.plan?this.towerHint():'拖拽蓄力 · 松手发射 · 连锁清空',0,this.plan?-376:-388,23,ink,670,47);
   if(this.plan&&level.id>=4){
    (['standard','heavy','bounce'] as const).forEach((style,i)=>{const available=style!=='bounce'||level.id>=7;const title=style==='standard'?'标准球':style==='heavy'?'重锤球':'反弹球';
     this.styleLabels.set(style,this.btn(this.screen,(style===this.shellStyle?'✓ ':'')+title,i*190-190,-420,180,43,()=>this.chooseStyle(style),available));
    });
   }
   if(this.plan){
    for(let i=0;i<2;i++)this.slotLabels.push(this.btn(this.screen,'装备槽 '+(i+1),i===0?-147:147,-480,278,69,()=>this.tapSlot(i)));
    this.equipLabel=this.btn(this.screen,'调整装备 · 最多携带2件',0,-551,560,52,()=>{if(this.loadout?.locked){this.hint!.string='本局装备已确认，可使用剩余装备';}else this.showLoadout();});
    this.refreshSlots();
   }else CLASSIC_PROPS.forEach((p,i)=>this.propLabels.set(p,this.btn(this.screen,names[p]+' '+this.save.data.inventory[p],-210+(i%3)*210,-461-Math.floor(i/3)*68,195,58,()=>this.useProp(p))));
   if(PREVIEW_DRAFTS)this.label(this.screen,'开发预览 · 尚未完成微信真机验收',0,-604,18,muted);
   this.coinFx=this.graphic(this.screen,'Reward flight layer');
   this.session.onHit=(t,dead,combo)=>{
    const pose=this.towerWorld?.pieces.find(p=>p.id===t.id);
    if(pose){this.towerImpact({id:pose.id,x:t.x*6,y:t.y*6,color:pose.color,material:pose.material,kind:pose.kind,dead:dead&&pose.broken,energy:dead?1:.5,combo});}
    else this.effects.burst(t.x*6,t.y*6,COLORS[t.color],combo,dead,materialFor(this.session!.level.id,this.session!.targets.indexOf(t)),t.id);
    if(dead){this.rewardOrigins.push({x:t.x*6-300,y:t.y*6-328});if(this.rewardOrigins.length>32)this.rewardOrigins.shift();this.bestCombo=Math.max(this.bestCombo,combo);if(this.session!.remaining===0)this.effects.finale(t.x*6,t.y*6);}
    if(!pose)this.audio.impact(dead,combo);
    if(dead&&this.save.data.settings.vibration&&combo%3===0){try{(globalThis as any).wx?.vibrateShort?.({type:'light'});}catch{}}
   };
   if(this.plan&&(tutorial||TOWER_PROPS.some(p=>this.towerPropUnlocked(p)&&this.save.data.inventory[p]>0)))this.showLoadout();
  }catch(e){
   if(ticket!==this.generation)return;
   this.label(this.screen,String((e as Error).message),0,30,26,ink,630,200);
   this.btn(this.screen,'返回',0,-210,260,72,()=>this.showHome());
  }
 }
 private refreshSlots(){
  if(!this.loadout)return;
  for(let i=0;i<this.slotLabels.length;i++){const prop=this.loadout.selected[i],used=prop&&this.loadout.isUsed(prop);this.slotLabels[i].string=!prop?'装备槽 '+(i+1)+' · 空':used?names[prop]+' · 已使用':names[prop]+(this.loadout.trial===prop?' · 免费': ' ×'+this.save.data.inventory[prop]);}
  if(this.equipLabel)this.equipLabel.string=this.loadout.locked?'本局装备已确认 · '+this.loadout.used.length+'/2 已用':'调整装备 · 最多携带2件';
 }
 private tapSlot(index:number){
  if(!this.loadout)return;const p=this.loadout.selected[index];
  if(!p){if(!this.loadout.locked)this.showLoadout();else this.hint!.string='本局此装备槽为空';return;}this.useProp(p);
 }
 private showLoadout(){
  const loadout=this.loadout;if(!loadout||loadout.locked||this.session?.phase!=='ready')return;
  this.launcher?.cancel();
  const tutorial=this.trialForCurrent();
  const m=this.modal('选择本局装备','');
  if(tutorial){this.label(m,'免费教学 · '+tutorial.title,0,180,25,gold,550,42);this.label(m,tutorial.hint,0,141,18,muted,565,40);}
  else this.label(m,'最多携带2件 · 每件本局可用1次',0,166,24,muted,565,48);
  this.loadoutOverlay=true;
  TOWER_PROPS.forEach((p,i)=>{
   const trial=loadout.trial===p,selected=loadout.isSelected(p),used=loadout.isUsed(p);
   const available=trial||this.towerPropUnlocked(p)&&this.save.data.inventory[p]>0;
   const label=(selected?'✓ ':'')+names[p]+'\n'+(used?'本局已用':trial?'免费试用':this.towerPropUnlocked(p)?'库存 '+this.save.data.inventory[p]:'未解锁');
   this.btn(m,label,(i%3-1)*190,91-Math.floor(i/3)*89,176,73,()=>{
    if(!loadout.toggle(p)){if(this.loadoutStatus)this.loadoutStatus.string='最多选2件 · 请先取消一件';return;}
    this.showLoadout();this.refreshSlots();
   },!used&&(available||selected),selected);
  });
  this.loadoutStatus=this.label(m,'已选 '+loadout.selected.length+'/2 件'+(tutorial?' · 试用不扣库存':''),0,-163,23,muted,560,45);
  this.btn(m,'装备完成 · 开始挑战',0,-224,465,71,()=>{this.closeModal();this.refreshSlots();if(tutorial&&loadout.isSelected(tutorial.prop)&&!loadout.isUsed(tutorial.prop)&&this.hint)this.hint.string=tutorial.prop==='undo'?'先发一炮，停稳后点撤回手套':'点「'+names[tutorial.prop]+'」免费试用，再发射';},true,true);
  if(loadout.noProps)this.btn(m,'不带道具 · 免费挑战',0,-286,440,45,()=>{for(const p of [...loadout.selected])loadout.toggle(p);this.closeModal();this.refreshSlots();},true);
 }
 private chooseStyle(style:'standard'|'heavy'|'bounce'){
  const s=this.session;if(!this.plan||s?.phase!=='ready'||s.level.id<4||style==='bounce'&&s.level.id<7||!this.towerWorld?.ready)return;
  this.launcher?.cancel();this.shellStyle=style;
  const names={standard:'标准球',heavy:'重锤球',bounce:'反弹球'};
  for(const [id,label] of this.styleLabels)label.string=(id===style?'✓ ':'')+names[id as keyof typeof names];
  this.hint!.string=style==='heavy'?'重锤球 · 更有冲击力':style==='bounce'?'反弹球 · 反弹更灵活':'标准球 · 平衡冲击和弹射';
 }
 private towerImpact(e:TowerImpact){
  const p=this.towerWorld?.pieces.find(p=>p.id===e.id);
  const cleared=!!p&&!p.fixed&&(p.fallen||p.broken)&&!this.towerCleared.has(p.id);
  if(cleared){this.towerCleared.add(e.id);this.bestCombo=Math.max(this.bestCombo,++this.towerShotCombo);}
  this.towerView?.impact(e);
  this.effects.burst(e.x,e.y,COLORS[e.color],this.towerShotCombo,e.dead||cleared,this.materialFx(e.material),e.id,cleared&&!e.dead);
  this.audio.impact(e.dead||cleared,this.towerShotCombo);
 }
 private useProp(prop:Prop){
  const s=this.session;if(!s||!s.canUse(prop)){if(this.hint)this.hint.string='待发射状态才能使用该道具';return;}
  if(prop==='freeze'&&!this.towerWorld&&!this.classicWorld?.layout.kinds.includes('move')){this.hint!.string='本关没有移动机关，无需冻结';return;}
  this.launcher?.cancel();let activated=false;
  if(this.plan){if(!this.loadout?.canActivate(prop,s,this.save)){this.hint!.string='未携带、已使用或时机不合适';return;}activated=!!this.loadout.activate(prop,s,this.save);this.refreshSlots();}
  else {if(!CLASSIC_PROPS.includes(prop)||!this.save.consume(prop)){this.hint!.string='暂无该道具，可在首页商店购买';return;}activated=s.use(prop);}
  if(activated){this.audio.play('prop');if(prop==='undo'){this.world?.restoreTargets();this.mechFX?.reset();this.effects.clear();this.rewardOrigins=[];this.towerCleared=new Set(this.towerWorld?.pieces.filter(p=>(p.fallen||p.broken)&&!p.fixed).map(p=>p.id)||[]);this.towerShotCombo=0;}
   const key=s.targets.find(t=>t.id===s.level.key);const o=this.launchOrigin;this.effects.prop(prop,prop==='freeze'&&key?key.x*6:o.x,prop==='freeze'&&key?key.y*6:o.y);this.hint!.string=names[prop]+' 已使用 · 剩余 '+this.save.data.inventory[prop];if(!this.plan&&this.propLabels.has(prop))this.propLabels.get(prop)!.string=names[prop]+' '+this.save.data.inventory[prop];this.refreshSlots();}
 }
 private launchShot(shot:Shot){
  const s=this.session;if(!s||!this.world||s.phase!=='ready')return;const power=s.queuedPower,split=s.queuedSplit;const flags={pierce:s.queuedPierce,magnet:s.queuedMagnet,chain:s.queuedChain};
  if(this.world instanceof TowerWorld?this.world.fire({...shot,style:this.shellStyle}):this.world.fire(shot)){this.flightPower=power;this.flightSplit=split;this.flightFlags=flags;if(this.loadout){this.loadout.lock();this.refreshSlots();}this.towerShotCombo=0;this.lastShotAngle=shot.angle;this.shotCount++;const o=this.launchOrigin;this.effects.release(o.x,o.y,shot.angle,(shot.speed-13)/14,this.ballColor);this.audio.play('launch');this.hint!.string=this.plan?'撞击中 · 看结构自然倒塌！':'弹射中 · 让连锁飞一会儿！';}
 }
 private drawOrb(g:Graphics,x:number,y:number,r:number,color:Color){
  g.fillColor=new Color(color.r,color.g,color.b,50);g.circle(x,y,r*1.52);g.fill();
  g.fillColor=new Color(color.r,color.g,color.b,100);g.circle(x,y,r*1.22);g.fill();
  g.fillColor=new Color(5,25,55);g.circle(x,y-3,r*1.04);g.fill();
  g.fillColor=color;g.circle(x,y,r);g.fill();
  g.fillColor=new Color(255,255,255,170);g.circle(x-r*.25,y+r*.32,r*.31);g.fill();
  g.strokeColor=new Color(255,255,255,200);g.lineWidth=2;g.circle(x,y,r*.90);g.stroke();
 }
 private drawToy(g:Graphics,x:number,y:number,r:number,color:Color,hp:number,variant=0,sx=1,sy=1,rotation=0){
  if(r<2)return;
  const tint=(k:number,a=255)=>new Color(Math.min(255,Math.round(color.r*k)),Math.min(255,Math.round(color.g*k)),Math.min(255,Math.round(color.b*k)),a);
  const rad=rotation*Math.PI/180,c=Math.cos(rad),sn=Math.sin(rad);
  const point=(u:number,v:number)=>[x+(u*sx*c-v*sy*sn)*r,y+(u*sx*sn+v*sy*c)*r];
  const path=(verts:number[][],dx=0,dy=0,k=1)=>{
   verts.forEach(([u,v],i)=>{const [px,py]=point(u*k+dx,v*k+dy);i?g.lineTo(px,py):g.moveTo(px,py);});g.close();
  };
  const ring=(n:number,ang=0)=>Array.from({length:n},(_,i)=>[Math.cos(ang+i*Math.PI*2/n),Math.sin(ang+i*Math.PI*2/n)]);
  const shape=variant===2?[[0,1],[.88,.40],[.95,-.23],[.48,-.78],[0,-1],[-.48,-.78],[-.95,-.23],[-.88,.40]]:
   variant===1?ring(12,Math.PI/12):variant===3?ring(6,Math.PI/6):[[-.64,1],[.64,1],[1,.64],[1,-.64],[.64,-1],[-.64,-1],[-1,-.64],[-1,.64]];
  // Layered 2.5D beveled core: high specular edge, dark extruded side and saturated translucent body.
  g.fillColor=new Color(255,245,216,20);g.circle(x,y,r*1.18);g.fill();
  g.fillColor=new Color(31,18,60,150);path(shape,.12,-.23,1.04);g.fill();
  g.fillColor=tint(.46);path(shape,0,-.15);g.fill();
  g.fillColor=tint(.78);path(shape);g.fill();
  g.fillColor=color;path(shape,0,.08,.86);g.fill();
  g.fillColor=new Color(Math.round(color.r*.70+255*.30),Math.round(color.g*.70+255*.30),Math.round(color.b*.70+255*.30));path(shape,-.04,.13,.54);g.fill();
  g.fillColor=new Color(255,255,255,90);path([[-.71,.52],[-.44,.76],[.48,.76],[.18,.45],[-.24,.31]],0,.02);g.fill();
  g.fillColor=tint(.45,125);path([[-.72,-.45],[-.51,-.72],[.51,-.72],[.75,-.45],[.31,-.27],[-.29,-.32]],0,-.03);g.fill();
  g.strokeColor=new Color(255,248,226,165);g.lineWidth=Math.max(1,r*.065);path(shape,0,.03,.96);g.stroke();
  g.strokeColor=tint(.58,145);g.lineWidth=1.25;path(shape,0,.03,.70);g.stroke();
  // Facet glints make materials read at phone screen size.
  const [gx,gy]=point(-.43,.48);g.fillColor=new Color(255,255,255,230);g.circle(gx,gy,r*.105);g.fill();
  const [hx,hy]=point(.51,-.36);g.fillColor=tint(1.35,165);g.circle(hx,hy,r*.065);g.fill();
  if(hp>1){g.strokeColor=new Color(85,53,15);g.lineWidth=6;g.circle(x,y,r*.79);g.stroke();g.strokeColor=banana;g.lineWidth=3;g.circle(x,y,r*.79);g.stroke();
   for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;g.fillColor=banana;g.circle(x+Math.cos(a)*r*.79,y+Math.sin(a)*r*.79,r*.10);g.fill();}
   g.fillColor=deep;g.circle(x,y,r*.26);g.fill();g.fillColor=banana;g.circle(x,y,r*.115);g.fill();
  }
 }
 update(dt:number){
  if(this.energy){this.energy.update(dt);return;}
  const s=this.session;if(!s||!this.world||!this.targets||!this.trails||!this.aim||!this.fx)return;
  if(s.phase!=='paused')this.introAge+=Math.min(.05,dt);this.world.update(dt);
  this.hud!.string='第 '+String(s.level.id).padStart(3,'0')+' 关  /  '+s.level.layout;
  this.mission!.string=(s.level.challenge?'◆ 挑战试炼  ·  ':'')+(this.plan?this.plan.mission:'清空 '+s.level.targetCount+' 个核心')+' / '+s.ammo+' 球';
  const down=this.towerWorld?.pieces.filter(p=>(p.fallen||p.broken)&&!p.fixed).length;
  this.score=(s.level.targetCount-s.remaining)*100+this.bestCombo*25+(down||0)*35;
  this.stats!.string=(this.plan?'目标 ':'清除 ')+(s.level.targetCount-s.remaining)+'/'+s.level.targetCount+(down===undefined?'   ·   最高连击 '+this.bestCombo:'   ·   倒塌/破坏 '+down+' 块')+'   ·   '+this.score+' PTS';
  const m=this.meter!;m.clear();m.fillColor=new Color(222,211,232);m.roundRect(-300,-7,600,14,7);m.fill();
  const progress=(s.level.targetCount-s.remaining)/s.level.targetCount;if(progress>0){m.fillColor=green;m.roundRect(-300,-7,600*progress,14,7);m.fill();}
  const visualDt=s.phase==='paused'?0:Math.min(.08,dt);
  this.effects.update(this.fx,visualDt);
  const combo=this.effects.comboFrame();
  this.combo!.string=combo.text;this.combo!.color=this.plan?new Color(Math.round(combo.color.r*.52),Math.round(combo.color.g*.50),Math.round(combo.color.b*.56),combo.color.a):combo.color;this.combo!.node.setScale(combo.scale,combo.scale,1);this.combo!.node.setPosition(300,(this.plan?548:180)+combo.offsetY,0);
  if(s.phase==='ready'&&!this.drag&&this.shotCount>0)this.hint!.string='剩 '+s.ammo+' 球 · '+(this.plan?this.towerHint(true):'寻找下一处连锁核心');
  this.targets.clear();
  if(this.towerView&&this.towerWorld){this.towerView.draw(this.targets,this.towerWorld.pieces,visualDt,this.save.data.settings.lowQuality);}else{
  this.mechFX?.draw(this.targets,visualDt,this.save.data.settings.lowQuality);
  s.targets.forEach((t,i)=>{
   if(t.hp<=0)return;
   const age=this.introAge-i*.025;if(age<=0)return;
   const k=Math.min(1,age/.30),overshoot=1+Math.sin(Math.PI*k)*.19,r=24*Math.min(1,k*2)*overshoot;
   const rotation=this.mechFX?.fallRotation(t.id)??0;
   const material=materialFor(s.level.id,i),shape=material==='glass'?2:material==='brick'?0:material==='ice'?1:3;
   const recoil=this.effects.recoil(t.id);
   this.drawToy(this.targets!,t.x*6,t.y*6,r,COLORS[t.color],t.hp,shape,recoil.x,recoil.y,rotation);
   if(Math.abs(rotation)<2)this.effects.surface(this.targets!,t.x*6,t.y*6,r,material);
  });}
  this.aim.clear();const o=this.launchOrigin;
  const tutorial=this.trialForCurrent();
  if(tutorial&&this.towerWorld&&this.loadout?.isSelected(tutorial.prop)&&this.shotCount===0&&s.phase==='ready'&&!this.overlay){
   const pulse=1+Math.sin(this.introAge*5)*.04;
   for(const id of tutorial.targetIds){const p=this.towerWorld.pieces.find(q=>q.id===id&&!q.broken);if(!p)continue;const rx=(p.w*.5+7)*pulse,ry=(p.h*.5+7)*pulse;this.aim.strokeColor=new Color(183,67,65,195);this.aim.lineWidth=3;
    for(const sign of [-1,1]){this.aim.moveTo(p.x+sign*rx,p.y+ry*.4);this.aim.lineTo(p.x+sign*rx,p.y+ry);this.aim.lineTo(p.x+sign*rx*.4,p.y+ry);this.aim.moveTo(p.x+sign*rx,p.y-ry*.4);this.aim.lineTo(p.x+sign*rx,p.y-ry);this.aim.lineTo(p.x+sign*rx*.4,p.y-ry);}this.aim.stroke();}
  }
  if(this.towerView)this.towerView.drawLauncher(this.aim,o,this.drag?(this.drag.speed-13)/14:0,(this.drag?.angle??this.lastShotAngle)*180/Math.PI);
  if(s.phase==='ready'){
   if(!this.drag)this.drawOrb(this.aim,o.x,o.y,19,this.ballColor);
   if(this.drag){
    if(this.towerWorld){
     const path=this.towerWorld.aimPath({...this.drag,style:this.shellStyle},s.extendedAim?1.1:.65);
     for(let i=0;i<path.length;i+=2){const p=path[i];this.aim.fillColor=new Color(255,250,220,Math.max(70,245-i*5));this.aim.circle(p.x,p.y,Math.max(2.5,6-i*.09));this.aim.fill();}
    }else{
     const count=s.extendedAim?24:11;let x=o.x,y=o.y,dx=Math.cos(this.drag.angle)*20,dy=Math.sin(this.drag.angle)*20;
     for(let i=1;i<=count;i++){x+=dx;y+=dy;if(x<14||x>586){dx=-dx;x=Math.max(14,Math.min(586,x));}if(y>586){dy=-dy;y=586;}if(y<14)break;this.aim.fillColor=new Color(118,248,245,Math.max(40,245-i*8));this.aim.circle(x,y,Math.max(2.5,5-i*.10));this.aim.fill();}
    }
    const gaugeX=this.plan?(o.x<300?o.x+36:o.x-148):110;const gaugeY=this.plan?Math.max(8,o.y-26):12;this.aim.fillColor=new Color(42,31,78);this.aim.roundRect(gaugeX,gaugeY,112,15,7);this.aim.fill();this.aim.fillColor=banana;this.aim.roundRect(gaugeX,gaugeY,Math.max(4,(this.drag.speed-13)/14*112),15,7);this.aim.fill();
    this.effects.charge(this.aim,o.x,o.y,this.drag.angle,(this.drag.speed-13)/14,this.ballColor);
    this.hint!.string='方向辅助 · 蓄力 '+Math.round((this.drag.speed-13)/14*100)+'%';
   }
  }
  this.trails.clear();for(const b of this.world.projectiles)this.effects.trail(this.trails,b.x,b.y,b.trail,this.ballColor,this.flightPower,this.flightSplit,this.plan?this.towerWorld?.activeEffects||this.flightFlags:undefined);
  const shake=this.effects.shake;
  // Only presentation layers move; never the table, input coordinates, or Box2D bodies.
  for(const g of [this.grid,this.targets,this.aim,this.trails,this.fx])g?.node.setPosition(shake.x,shake.y,0);
  if(s.phase==='won'||s.phase==='lost'){
   if(this.displayPhase!==s.phase){
    this.displayPhase=s.phase;this.endDelay=s.phase==='won'?1.75:.36;
    if(s.phase==='won'&&!this.plan)this.prepareWin();
    if(s.phase==='won'&&this.plan)this.endDelay=0;
   }
   if(s.phase==='won'&&this.plan&&!this.resolved&&!this.towerWorld?.settling){this.prepareWin();this.endDelay=1.60;}
   if(s.phase==='won'&&this.resolved&&this.coinFx&&this.coinLabel){
    const reward=this.victory.updateCoins(this.coinFx,dt);
    this.coinLabel.string='● '+reward.balance;if(reward.arrived)this.audio.coin();
   }
   if(this.celebration&&this.overlay){
    const f=this.victory.updateCelebration(this.celebration,dt);
    if(f.star)this.audio.star(f.star);
    this.modalTitle?.node.setScale(f.titleScale,f.titleScale,1);
   }
   this.endDelay-=dt;if(this.endDelay<=0&&!this.overlay&&!this.mechFX?.settling&&!this.towerWorld?.settling&&(s.phase!=='won'||this.resolved))this.showResult();
  }else this.displayPhase=s.phase;
 }
 private modal(title:string,subtitle:string){
  if(this.overlay){this.overlay.active=false;this.overlay.destroy();}
  this.celebration=undefined;this.overlay=this.make(this.screen,'Modal',0,0,720,1280);
  const shade=this.graphic(this.overlay,'Shade',0,0,720,1280);
  shade.fillColor=new Color(58,32,82,145);shade.rect(-360,-640,720,1280);shade.fill();
  this.overlay.on(Node.EventType.TOUCH_START,(e:EventTouch)=>{e.propagationStopped=true;});
  this.box(this.overlay,0,0,610,650,white,45);
  const confetti=this.graphic(this.overlay,'Decorative card top strip');for(let i=0;i<5;i++){confetti.fillColor=candy[i];confetti.roundRect(-251+i*103,302,92,8,4);confetti.fill();}
  this.modalTitle=this.label(this.overlay,title,0,245,46);
  if(subtitle)this.label(this.overlay,subtitle,0,155,28,muted,540,110);
  return this.overlay;
 }
 private closeModal(){this.overlay?.destroy();this.overlay=undefined;this.celebration=undefined;this.modalTitle=undefined;this.loadoutOverlay=false;this.loadoutStatus=undefined;}
 private showPause(){
  this.launcher?.cancel();if(!this.session||this.overlay)return;
  const m=this.modal('暂停实验','休息一下，进度保持');
  this.btn(m,'继续',0,45,360,80,()=>{this.closeModal();this.session?.resume();},true,true);
  this.btn(m,'重新开始',0,-55,360,70,()=>void this.startLevel(this.session!.level.id));
  this.btn(m,'返回首页',0,-150,360,70,()=>this.showHome());
 }
 private prepareWin(){
  const s=this.session;if(!s||this.resolved||s.phase!=='won')return;
  this.resolved=true;
  const before=this.save.data.coins;
  if(this.plan&&this.towerWorld){
   const bodies=this.towerWorld.pieces.filter(p=>!p.fixed&&p.kind!=='foundation');
   const destroyed=bodies.filter(p=>p.fallen||p.broken).length;
   const noProps=!s.assisted&&!s.revived&&(this.loadout?.noProps??true);
   const oneShot80=this.shotCount===1&&!s.revived&&destroyed>=Math.ceil(bodies.length*.8);
   this.badgeText=[noProps?'零道具勋章':'',oneShot80?'80%倒塌勋章':''].filter(Boolean).join(' · ');
   const reward=this.save.winTower(s.level.id,s.stars,s.level.challenge,{noProps,oneShot80});
   this.winCoins=reward?.coins??null;this.rewardFragments=reward?.fragments??0;this.rewardSkin=!!reward?.unlockedSkin;
  }else this.winCoins=this.save.win(s.level.id,s.stars,s.level.challenge);
  this.victory.beginCoins(this.rewardOrigins,before,this.winCoins??0,{x:143,y:516});
  this.hint!.string='清场成功 · 正在结算奖励';
 }
 private showResult(){
  const s=this.session;if(!s)return;
  if(s.phase==='won'){
   this.prepareWin();
   const m=this.modal(this.shotCount===1?'一炮全清！':'清场成功','');
   this.celebration=this.graphic(m,'星光与两侧彩带');
   this.victory.beginCelebration(s.stars);
   this.audio.play('win',.48);
   const reward=this.winCoins===null?'存档写入失败':'金币 +'+(this.doubled?this.winCoins*2:this.winCoins);
   this.label(m,reward+(this.plan?'  ·  星片 +'+this.rewardFragments:' · '+this.score+' PTS'),0,78,27,gold,550,55);
   if(this.plan){this.label(m,'连击 ×'+this.bestCombo+'  /  '+this.shotCount+' 炮  ·  '+this.score+' PTS',0,27,22,mint,550,36);this.label(m,this.rewardSkin?'彩虹庆典球已解锁！':this.badgeText,0,-6,19,gold,550,35);}
   else this.label(m,'最高连击 ×'+this.bestCombo+'  /  发射 '+this.shotCount+' 次',0,22,24,mint,550,42);
   const next=s.level.id+1;
   this.btn(m,next>this.modeLimit?'完成挑战 · 回关卡': '下一关',0,this.plan?-66:-49,420,73,()=>{if(next>this.modeLimit)this.showMap();else void this.startLevel(next);},this.winCoins!==null,true);
   this.btn(m,'重新挑战',0,this.plan?-145:-137,420,60,()=>void this.startLevel(s.level.id));
   if(this.ad.available&&this.winCoins&&this.winCoins>0&&!this.doubled)this.btn(m,'自愿观看视频 · 金币翻倍',0,-211,480,60,()=>void this.reward('double'));
   this.btn(m,'回首页',0,-278,300,56,()=>this.showHome());
  }else if(s.phase==='lost'){
   const m=this.modal('差一点成功','还有 '+s.remaining+' 个目标未清除');
   this.btn(m,'免费重试',0,38,420,80,()=>void this.startLevel(s.level.id),true,true);
   if(this.ad.available&&!s.revived)this.btn(m,'自愿观看视频 · 加 2 枚球',0,-63,470,70,()=>void this.reward('revive'));
   this.btn(m,'回首页',0,-180,300,66,()=>this.showHome());
  }
 }
 private async reward(kind:'revive'|'double'){
  const s=this.session;if(!s||this.activeAd)return;
  const ticket=this.generation;this.activeAd=true;
  const requestId=Date.now()+'-'+ticket+'-'+(++this.adSeq)+'-'+kind;
  const result=await this.ad.showRewarded(kind,requestId);
  if(ticket!==this.generation||s!==this.session)return;
  this.activeAd=false;
  if(result==='completed'){
   if(kind==='revive'&&s.phase==='lost'&&!s.revived&&this.save.reward(requestId,()=>{})){
    s.revive();this.closeModal();this.resolved=false;return;
   }
   if(kind==='double'&&s.phase==='won'&&!this.doubled&&this.winCoins!==null&&this.winCoins>0&&this.save.reward(requestId,v=>{v.coins+=this.winCoins!;})){this.doubled=true;this.victory.beginCoins(this.rewardOrigins,this.save.data.coins-this.winCoins!,this.winCoins!,{x:143,y:516});}
  }
  this.closeModal();this.showResult();
  if(result!=='completed'&&this.overlay)this.label(this.overlay,'视频未完整观看或暂不可用',0,-285,21,muted,520,35);
 }
}
