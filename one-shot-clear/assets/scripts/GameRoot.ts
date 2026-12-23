import {_decorator, Component, Node, Graphics, Label, UITransform, Color, Layers, Vec3, EventTouch, sys, game, Game, view, ResolutionPolicy, tween, UIOpacity} from 'cc';
import {LevelLoader} from './model/LevelLoader';
import {GameSession} from './model/GameSession';
import type {Prop} from './model/GameSession';
import {PhysicsWorld} from './physics/PhysicsWorld';
import type {Shot} from './physics/PhysicsWorld';
import {EffectPool, COLORS} from './view/EffectPool';
import {PROPS, PRICES, SaveService} from './services/SaveService';
import {AdService} from './services/AdService';
import {AudioService} from './services/AudioService';
import {DESIGN_WIDTH,DESIGN_HEIGHT,PREVIEW_DRAFTS,PREVIEW_LIMIT,REWARDED_VIDEO_AD_UNIT_ID} from './config';
const {ccclass}=_decorator;
const ink=new Color(241,250,255), sky=new Color(14,28,58), white=new Color(255,255,255), blue=new Color(38,206,237), muted=new Color(162,203,230);
const panel=new Color(30,54,90), gold=new Color(255,205,85), mint=new Color(103,247,181), deep=new Color(12,25,49);
const names:Record<Prop,string>={ammo:'加弹',power:'强化球',aim:'长瞄准',split:'分裂球',freeze:'冻结',undo:'撤回'};
const chapters=['基础实验','连锁实验','弹射实验','结构实验','精密实验','能量实验','磁力实验','联动实验','综合实验','大师实验'];
type Page='home'|'map'|'levels'|'play'|'shop'|'settings'|'book'|'daily'|'privacy';
@ccclass('GameRoot')
export class GameRoot extends Component {
 private screen:Node=null!;
 private page:Page='home';
 private save!:SaveService;private loader=new LevelLoader();private ad=new AdService(REWARDED_VIDEO_AD_UNIT_ID);
 private audio!:AudioService;private effects!:EffectPool;
 private session?:GameSession;private world?:PhysicsWorld;private table?:Node;
 private targets?:Graphics;private trails?:Graphics;private fx?:Graphics;private aim?:Graphics;
 private hud?:Label;private combo?:Label;private overlay?:Node;
 private drag?:{angle:number;speed:number};private dragId=-1;
 private generation=0;private adSeq=0;private activeAd=false;private resolved=false;private winCoins:number|null=null;private doubled=false;
 private endDelay=0;private displayPhase='';private chapter=1;private introAge=0;private propLabels=new Map<Prop,Label>();
 private hint?:Label;private mission?:Label;private stats?:Label;private meter?:Graphics;private pulse?:Graphics;private comboAge=0;private bestCombo=0;private shotCount=0;private impactAge=0;private impactPower=0;private score=0;
 onLoad(){
  view.setDesignResolutionSize(DESIGN_WIDTH,DESIGN_HEIGHT,ResolutionPolicy.SHOW_ALL);
  this.save=new SaveService(sys.localStorage,PREVIEW_DRAFTS);
  this.audio=new AudioService(this.node,()=>this.save.data.settings.sound);
  this.effects=new EffectPool(()=>this.save.data.settings.lowQuality);
  game.on(Game.EVENT_HIDE,this.onHide,this);
  this.showHome();
 }
 onDestroy(){game.off(Game.EVENT_HIDE,this.onHide,this);this.world?.destroy();}
 private onHide(){if(this.session?.phase==='flight'||this.session?.phase==='ready'){this.session.pause();this.drag=undefined;this.dragId=-1;this.showPause();}}
 private make(parent:Node,name:string,x=0,y=0,w=1,h=1){
  const n=new Node(name);parent.addChild(n);n.layer=Layers.Enum.UI_2D;n.setPosition(x,y,0);
  n.addComponent(UITransform).setContentSize(w,h);return n;
 }
 private graphic(parent:Node,name:string,x=0,y=0,w=1,h=1){return this.make(parent,name,x,y,w,h).addComponent(Graphics);}
 private box(parent:Node,x:number,y:number,w:number,h:number,fill:Color,r=24){
  const g=this.graphic(parent,'Panel',x,y,w,h);
  g.fillColor=new Color(4,10,26,145);g.roundRect(-w/2-2,-h/2-9,w+4,h+4,r+3);g.fill();
  g.fillColor=fill;g.roundRect(-w/2,-h/2,w,h,r);g.fill();
  g.strokeColor=new Color(133,220,255,65);g.lineWidth=2;g.roundRect(-w/2+1,-h/2+1,w-2,h-2,r);g.stroke();
  return g;
 }
 private label(parent:Node,text:string,x:number,y:number,size=28,color=ink,w=650,h=70){
  const n=this.make(parent,'Text',x,y,w,h);const l=n.addComponent(Label);
  l.string=text;l.fontSize=size;l.lineHeight=size+8;l.color=color;l.isBold=true;
  l.overflow=Label.Overflow.CLAMP;l.enableWrapText=true;return l;
 }
 private btn(parent:Node,title:string,x:number,y:number,w:number,h:number,call:()=>void,enabled=true,primary=false){
  const g=this.box(parent,x,y,w,h,enabled?(primary?new Color(21,183,211):panel):new Color(36,51,74),18);
  const l=this.label(g.node,title,0,0,Math.min(29,h*.43),enabled&&primary?deep:(enabled?ink:muted),w-12,h-6);
  if(enabled){g.node.on(Node.EventType.TOUCH_START,(e:EventTouch)=>{e.propagationStopped=true;g.node.setScale(.97,.97,1);});
   g.node.on(Node.EventType.TOUCH_CANCEL,()=>g.node.setScale(1,1,1));
   g.node.on(Node.EventType.TOUCH_END,(e:EventTouch)=>{e.propagationStopped=true;g.node.setScale(1,1,1);call();});}
  return l;
 }
 private shell(page:Page,title:string,subtitle=''){
  this.generation++;this.activeAd=false;this.dragId=-1;this.drag=undefined;this.world?.destroy();this.world=undefined;this.session=undefined;this.effects.clear();
  if(this.screen){this.screen.active=false;this.screen.destroy();}
  this.page=page;this.overlay=undefined;this.screen=this.make(this.node,page,0,0,720,1280);
  this.drawBackground(this.screen);
  this.label(this.screen,title,0,485,50);
  if(subtitle)this.label(this.screen,subtitle,0,418,22,muted,660,64);
  this.hint=this.label(this.screen,PREVIEW_DRAFTS?'开发预览 · 候选关卡未通关认证':'',0,-568,20,muted);
 }
 private drawBackground(parent:Node){
  const g=this.graphic(parent,'Lab background');g.fillColor=sky;g.rect(-360,-640,720,1280);g.fill();
  for(let i=0;i<32;i++){const t=i/32;g.fillColor=new Color(10+Math.floor(13*t),23+Math.floor(36*t),48+Math.floor(51*t));g.rect(-360,-640+i*40,720,41);g.fill();}
  g.fillColor=new Color(43,132,174,22);g.circle(300,400,310);g.fill();g.circle(-310,-380,270);g.fill();
  g.strokeColor=new Color(94,186,233,28);g.lineWidth=2;
  for(let i=-12;i<18;i++){const x=i*74;g.moveTo(x,-640);g.lineTo(x+750,640);}g.stroke();
  g.fillColor=new Color(10,27,53,170);g.roundRect(-337,-575,674,1120,44);g.fill();
  g.strokeColor=new Color(61,161,222,100);g.lineWidth=2;g.roundRect(-337,-575,674,1120,44);g.stroke();
  for(let i=0;i<18;i++){const x=-330+(i*137)%660,y=-565+(i*217)%1100;g.fillColor=new Color(128,219,255,90);g.circle(x,y,2+i%3);g.fill();}
 }
 private homeButton(){this.btn(this.screen,'返回首页',0,-490,300,66,()=>this.showHome());}
 private showHome(){
  this.shell('home','一炮全清','C H A I N   B L A S T   ·   潮玩爆破实验室');
  const g=this.graphic(this.screen,'Toy',0,130);
  for(let i=5;i>0;i--){g.strokeColor=new Color(65,208,244,30+i*7);g.lineWidth=i*3;g.circle(0,0,130+i*20);g.stroke();}
  for(let i=0;i<18;i++){const a=i*Math.PI/9;g.strokeColor=new Color(255,216,100,140);g.lineWidth=3;g.moveTo(Math.cos(a)*195,Math.sin(a)*150);g.lineTo(Math.cos(a)*218,Math.sin(a)*171);g.stroke();}
  for(let i=0;i<6;i++){
   const a=i*Math.PI/3;const x=Math.cos(a)*125,y=Math.sin(a)*105;
   this.drawToy(g,x,y,50,Object.values(COLORS)[i%5],1,i%3);
  }
  this.drawOrb(g,0,0,44,blue);
  this.label(this.screen,'一击触发 · 全屏连锁',0,-10,26,gold);
  this.label(this.screen,'●  金币 '+this.save.data.coins,0,-78,27,gold);
  const id=Math.min(this.save.data.unlockedLevel,PREVIEW_DRAFTS?PREVIEW_LIMIT:500);
  this.btn(this.screen,'继续挑战 · 第 '+id+' 关',0,-165,470,86,()=>void this.startLevel(id),true,true);
  this.btn(this.screen,'章节地图',0,-272,470,72,()=>this.showMap());
  this.btn(this.screen,'道具商店',-125,-365,230,65,()=>this.showShop());
  this.btn(this.screen,'每日任务',125,-365,230,65,()=>this.showDaily());
  this.btn(this.screen,'图鉴',-125,-450,230,65,()=>this.showBook());
  this.btn(this.screen,'设置',125,-450,230,65,()=>this.showSettings());
 }
 private showMap(){
  this.shell('map','章节地图','十座实验室 · 500 关候选');
  chapters.forEach((name,i)=>{
   const enabled=(i*50+1)<=this.save.data.unlockedLevel&&(!PREVIEW_DRAFTS||(i*50+1)<=PREVIEW_LIMIT);
   this.btn(this.screen,(i+1)+' · '+name+(enabled?'':' 🔒'),i%2===0?-152:152,315-Math.floor(i/2)*148,280,108,()=>this.showLevels(i+1),enabled);
  });this.homeButton();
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
 private showShop(){
  this.shell('shop','道具商店','余额：'+this.save.data.coins+' 金币');
  this.btn(this.screen,'能量球外观',0,365,250,50,()=>this.showSkins());
  PROPS.forEach((p,i)=>{
   this.label(this.screen,names[p]+' · 库存 '+this.save.data.inventory[p],-122,310-i*122,26,ink,340);
   this.btn(this.screen,PRICES[p]+' 金币',172,310-i*122,220,58,()=>{
    if(this.save.buy(p))this.showShop();else this.hint!.string='金币不足或存档不可写';
   },this.save.data.coins>=PRICES[p]);
   if(this.ad.available)this.btn(this.screen,'自愿看视频领 1 个',172,270-i*122,218,37,()=>void this.propReward(p));
  });this.homeButton();
 }
 private get ballColor(){return this.save.selectedSkin==='mint'?COLORS['绿']:this.save.selectedSkin==='gold'?COLORS['黄']:blue;}
 private showSkins(){
  this.shell('shop','能量球外观','仅改变外观，不改变碰撞和冲击力');
  const g=this.graphic(this.screen,'Skins');
  (['classic','mint','gold'] as const).forEach((skin,i)=>{
   const x=-210+i*210;this.drawToy(g,x,230,54,skin==='classic'?blue:skin==='mint'?COLORS['绿']:COLORS['黄'],1);
   const selected=this.save.selectedSkin===skin,owned=this.save.skinOwned(skin);
   this.label(this.screen,({classic:'清透蓝',mint:'薄荷绿',gold:'琥珀金'}[skin]),x,135,24,ink,190);
   this.btn(this.screen,selected?'使用中':owned?'选择':(skin==='mint'?100:150)+' 金币',x,60,190,62,()=>{if(this.save.pickSkin(skin))this.showSkins();else this.hint!.string='金币不足或存档不可写';},!selected);
  });
  this.btn(this.screen,'返回道具商店',0,-150,350,70,()=>this.showShop());this.homeButton();
 }
 private async propReward(prop:Prop){
  if(this.activeAd)return;
  const ticket=this.generation;this.activeAd=true;
  const requestId=Date.now()+'-'+ticket+'-'+(++this.adSeq)+'-prop-'+prop;
  const result=await this.ad.showRewarded('prop',requestId);
  if(ticket!==this.generation||this.page!=='shop')return;
  this.activeAd=false;
  if(result==='completed'&&this.save.reward(requestId,s=>{s.inventory[prop]++;}))this.showShop();
  else if(this.hint)this.hint.string='视频未完整观看、暂不可用或存档失败';
 }
 private showDaily(){
  this.shell('daily','每日挑战','完成三次挑战，领取 30 金币');
  const d=this.save.data.daily;const now=new Date();const today=now.getFullYear()+'-'+(now.getMonth()+1)+'-'+now.getDate();
  const wins=d.day===today?d.wins:0;
  this.label(this.screen,'今日完成 '+Math.min(wins,3)+' / 3',0,160,46);
  this.btn(this.screen,d.day===today&&d.claimed?'今日已领取':'领取奖励',0,20,350,82,()=>{if(this.save.dailyClaim())this.showDaily();},wins>=3&&!d.claimed,true);this.homeButton();
 }
 private showBook(){
  this.shell('book','实验图鉴','颜色仅用于视觉区分 · 不需要匹配');
  const g=this.graphic(this.screen,'Collection');
  Object.entries(COLORS).forEach(([name,color],i)=>{this.drawToy(g,-220+(i%3)*220,230-Math.floor(i/3)*175,47,color,1);this.label(this.screen,name+'色目标',-220+(i%3)*220,155-Math.floor(i/3)*175,23,ink,190);});
  this.label(this.screen,'清空全部目标才算获胜。\n能量冲击可触发连锁；障碍不计入目标。',0,-220,27,ink,620,160);this.homeButton();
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
 public previewLevel(id:number){if(PREVIEW_DRAFTS&&Number.isInteger(id)&&id>=1&&id<=PREVIEW_LIMIT)void this.startLevel(id);}
 private async startLevel(id:number){
  this.shell('play','加载第 '+id+' 关');
  const ticket=this.generation;
  try{
   if(PREVIEW_DRAFTS&&id>PREVIEW_LIMIT)throw Error('当前开发预览超出配置上限');
   const level=await this.loader.load(id,PREVIEW_DRAFTS);
   if(ticket!==this.generation)return;
   // 非正式候选仍由 LevelLoader 和预览上限控制。
   this.session=new GameSession(level);this.comboAge=0;this.bestCombo=0;this.shotCount=0;this.score=0;this.impactAge=0;this.impactPower=0;this.resolved=false;this.winCoins=null;this.doubled=false;this.endDelay=0;this.displayPhase='ready';this.introAge=0;this.propLabels.clear();
   this.screen.active=false;this.screen.destroy();this.screen=this.make(this.node,'Game',0,0,720,1280);
   this.drawBackground(this.screen);
   this.box(this.screen,0,480,662,110,panel,28);
   this.label(this.screen,'LAB '+String(level.chapter).padStart(2,'0')+'  /  '+chapters[level.chapter-1],-210,516,18,blue,230,35);
   this.hud=this.label(this.screen,'',-90,478,34,ink,465,58);
   this.btn(this.screen,'Ⅱ',279,480,76,76,()=>{this.session?.pause();if(this.session?.phase==='paused')this.showPause();});
   this.mission=this.label(this.screen,'',0,396,27,gold,650,60);
   this.stats=this.label(this.screen,'',0,342,20,muted,650,46);
   this.meter=this.graphic(this.screen,'Progress meter',0,305);
   this.box(this.screen,0,-28,668,674,new Color(20,77,118),40);
   this.box(this.screen,0,-28,644,648,new Color(43,135,172),35);
   this.table=this.make(this.screen,'Physics board',-300,-328,600,600);
   this.table.getComponent(UITransform)!.setAnchorPoint(0,0);
   const grid=this.graphic(this.table,'Grid');
   grid.fillColor=new Color(13,32,58);grid.roundRect(0,0,600,600,18);grid.fill();
   for(let i=0;i<12;i++){grid.fillColor=new Color(25,70,106,12+i*2);grid.rect(0,i*50,600,50);grid.fill();}
   grid.strokeColor=new Color(85,170,210,39);grid.lineWidth=1.4;
   for(let i=1;i<12;i++){grid.moveTo(i*50,0);grid.lineTo(i*50,600);grid.moveTo(0,i*50);grid.lineTo(600,i*50);}grid.stroke();
   grid.strokeColor=new Color(87,218,246,175);grid.lineWidth=3;grid.roundRect(1,1,598,598,18);grid.stroke();
   for(const [x,y] of [[15,15],[585,15],[15,585],[585,585]]){grid.fillColor=new Color(112,231,252);grid.circle(x,y,4);grid.fill();}
   grid.fillColor=new Color(25,68,105);grid.roundRect(245,6,110,50,24);grid.fill();
   grid.strokeColor=new Color(99,219,255,160);grid.lineWidth=3;grid.roundRect(245,6,110,50,24);grid.stroke();
   this.targets=this.graphic(this.table,'Targets'); this.aim=this.graphic(this.table,'Aim');this.trails=this.graphic(this.table,'Trails');this.fx=this.graphic(this.table,'Effects');this.pulse=this.graphic(this.table,'Flash');
   this.combo=this.label(this.table,'',300,180,43,gold,580,88);
   this.world=new PhysicsWorld(this.table,this.session,()=>{});
   this.table.on(Node.EventType.TOUCH_START,this.touchStart,this);this.table.on(Node.EventType.TOUCH_MOVE,this.touchMove,this);this.table.on(Node.EventType.TOUCH_END,this.touchEnd,this);this.table.on(Node.EventType.TOUCH_CANCEL,()=>{this.drag=undefined;this.dragId=-1;});
   this.hint=this.label(this.screen,'拖拽蓄力 · 松手发射 · 连锁清空',0,-388,24,ink,670,45);
   PROPS.forEach((p,i)=>this.propLabels.set(p,this.btn(this.screen,names[p]+' '+this.save.data.inventory[p],-210+(i%3)*210,-461-Math.floor(i/3)*70,195,58,()=>this.useProp(p))));
   if(PREVIEW_DRAFTS)this.label(this.screen,'开发预览 · 尚未完成微信真机验收',0,-604,18,muted);
   this.session.onHit=(t,dead,combo)=>{
    this.effects.burst(t.x*6,t.y*6,COLORS[t.color],combo,dead);
    if(dead){this.bestCombo=Math.max(this.bestCombo,combo);this.comboAge=.95;this.impactAge=.25;this.impactPower=Math.min(1,.22+combo*.12);}
    else{this.impactAge=.14;this.impactPower=.2;}
    this.audio.play(dead?'burst':'hit');
    if(dead&&this.save.data.settings.vibration&&combo%3===0){try{(globalThis as any).wx?.vibrateShort?.({type:'light'});}catch{}}
   };
  }catch(e){
   if(ticket!==this.generation)return;
   this.label(this.screen,String((e as Error).message),0,30,26,ink,630,200);
   this.btn(this.screen,'返回',0,-210,260,72,()=>this.showHome());
  }
 }
 private useProp(prop:Prop){
  const s=this.session;if(!s||!s.canUse(prop)){if(this.hint)this.hint.string='待发射状态才能使用该道具';return;}
  if(prop==='freeze'&&!this.world?.layout.kinds.includes('move')){this.hint!.string='本关没有移动机关，无需冻结';return;}
  if(!this.save.consume(prop)){this.hint!.string='暂无该道具，可在首页商店购买';return;}
  if(s.use(prop)){if(prop==='undo')this.world?.restoreTargets();this.hint!.string=names[prop]+' 已使用 · 剩余 '+this.save.data.inventory[prop];this.propLabels.get(prop)!.string=names[prop]+' '+this.save.data.inventory[prop];}
 }
 private local(e:EventTouch){const p=e.getUILocation();return this.table!.getComponent(UITransform)!.convertToNodeSpaceAR(new Vec3(p.x,p.y,0));}
 private touchStart(e:EventTouch){
  if(this.session?.phase!=='ready'||this.dragId!==-1||this.introAge<.45)return;const p=this.local(e);
  if(Math.hypot(p.x-300,p.y-30)>115)return;
  this.dragId=e.getID();this.drag={angle:Math.PI/2,speed:20};
 }
 private touchMove(e:EventTouch){
  if(e.getID()!==this.dragId||!this.drag)return;
  const p=this.local(e),dx=300-p.x,dy=30-p.y;
  const norm=Math.hypot(dx,dy);if(norm<7)return;
  // 向下拖拽蓄力；方向只允许指向实验台内部。
  const angle=Math.max(.17,Math.min(Math.PI-.17,Math.atan2(Math.max(4,dy),dx)));
  this.drag={angle,speed:Math.max(13,Math.min(27,13+norm*.12))};
 }
 private touchEnd(e:EventTouch){
  if(e.getID()!==this.dragId)return;const shot=this.drag;this.drag=undefined;this.dragId=-1;
  if(shot&&this.world?.fire(shot)){this.shotCount++;this.audio.play('launch');this.hint!.string='弹射中 · 让连锁飞一会儿！';}
 }
 private drawOrb(g:Graphics,x:number,y:number,r:number,color:Color){
  g.fillColor=new Color(color.r,color.g,color.b,50);g.circle(x,y,r*1.52);g.fill();
  g.fillColor=new Color(color.r,color.g,color.b,100);g.circle(x,y,r*1.22);g.fill();
  g.fillColor=new Color(5,25,55);g.circle(x,y-3,r*1.04);g.fill();
  g.fillColor=color;g.circle(x,y,r);g.fill();
  g.fillColor=new Color(255,255,255,170);g.circle(x-r*.25,y+r*.32,r*.31);g.fill();
  g.strokeColor=new Color(255,255,255,200);g.lineWidth=2;g.circle(x,y,r*.90);g.stroke();
 }
 private drawToy(g:Graphics,x:number,y:number,r:number,color:Color,hp:number,variant=0){
  if(r<2)return;
  const tint=(k:number)=>new Color(Math.min(255,Math.round(color.r*k)),Math.min(255,Math.round(color.g*k)),Math.min(255,Math.round(color.b*k)));
  const shape=(dx:number,dy:number,rr:number)=>{if(variant===1)g.circle(x+dx,y+dy,rr);else if(variant===2){g.moveTo(x+dx,y+dy+rr);g.lineTo(x+dx+rr,y+dy);g.lineTo(x+dx,y+dy-rr);g.lineTo(x+dx-rr,y+dy);g.close();}else g.roundRect(x+dx-rr,y+dy-rr,rr*2,rr*2,rr*.40);};
  g.fillColor=new Color(color.r,color.g,color.b,32);g.circle(x,y,r*1.30);g.fill();
  g.fillColor=new Color(0,7,22,150);shape(3,-6,r);g.fill();
  g.fillColor=tint(.42);shape(0,-3,r);g.fill();
  g.fillColor=tint(.76);shape(0,0,r);g.fill();
  g.fillColor=color;shape(0,3,r*.90);g.fill();
  g.fillColor=new Color(255,255,255,45);g.roundRect(x-r*.60,y+r*.1,r*1.20,r*.53,r*.2);g.fill();
  g.fillColor=new Color(255,255,255,210);g.roundRect(x-r*.45,y+r*.49,r*.72,r*.15,r*.08);g.fill();
  g.fillColor=new Color(255,255,255,150);g.circle(x+r*.40,y+r*.40,r*.09);g.fill();
  g.strokeColor=new Color(255,255,255,130);g.lineWidth=1.7;shape(0,3,r*.88);g.stroke();
  // Face-like recessed toy details, armored cores carry a gold double-ring.
  g.fillColor=new Color(7,26,50,160);g.circle(x-r*.24,y-r*.02,r*.095);g.fill();g.circle(x+r*.24,y-r*.02,r*.095);g.fill();
  g.strokeColor=new Color(9,30,55,130);g.lineWidth=2;g.moveTo(x-r*.16,y-r*.30);g.lineTo(x+r*.16,y-r*.30);g.stroke();
  if(hp>1){g.strokeColor=gold;g.lineWidth=3;g.circle(x,y,r*.82);g.stroke();g.fillColor=deep;g.circle(x,y-r*.10,r*.27);g.fill();g.fillColor=gold;g.circle(x,y-r*.10,r*.11);g.fill();}
 }
 update(dt:number){
  const s=this.session;if(!s||!this.world||!this.targets||!this.trails||!this.aim||!this.fx)return;
  this.introAge+=Math.min(.05,dt);this.world.update(dt);
  this.hud!.string='第 '+String(s.level.id).padStart(3,'0')+' 关  /  '+s.level.layout;
  this.mission!.string=(s.level.challenge?'◆ 挑战试炼  ·  ':'')+'清空 '+s.level.targetCount+' 个核心  /  '+s.ammo+' 枚弹药';
  this.score=(s.level.targetCount-s.remaining)*100+this.bestCombo*25;
  this.stats!.string='清除 '+(s.level.targetCount-s.remaining)+'/'+s.level.targetCount+'   ·   最高连击 '+this.bestCombo+'   ·   '+this.score+' PTS';
  const m=this.meter!;m.clear();m.fillColor=new Color(32,65,103);m.roundRect(-300,-7,600,14,7);m.fill();
  const progress=(s.level.targetCount-s.remaining)/s.level.targetCount;if(progress>0){m.fillColor=mint;m.roundRect(-300,-7,600*progress,14,7);m.fill();}
  this.comboAge=Math.max(0,this.comboAge-dt);this.impactAge=Math.max(0,this.impactAge-dt);
  this.combo!.string=this.comboAge&&s.combo>=2?(s.combo>=12?'全屏崩裂':s.combo>=7?'超级连锁':'连锁爆破')+'  ×'+s.combo:'';
  this.combo!.color=s.combo>=7?gold:mint;const bounce=1+Math.min(.23,this.comboAge*.25);this.combo!.node.setScale(bounce,bounce,1);
  if(s.phase==='ready'&&!this.drag&&this.shotCount>0)this.hint!.string='剩 '+s.ammo+' 枚弹药 · 寻找下一处连锁核心';
  this.targets.clear();
  for(const obstacle of this.world.mechanisms){
   const x=obstacle.x*6,y=obstacle.y*6,w=obstacle.width*3,h=obstacle.height*3,a=obstacle.angle*Math.PI/180;
   const coords=[[-w,-h],[w,-h],[w,h],[-w,h]].map(([dx,dy])=>[x+dx*Math.cos(a)-dy*Math.sin(a),y+dx*Math.sin(a)+dy*Math.cos(a)]);
   this.targets.fillColor=obstacle.kind==='plate'?new Color(60,119,178):new Color(103,151,189);
   coords.forEach(([px,py],i)=>{if(i===0)this.targets!.moveTo(px,py);else this.targets!.lineTo(px,py);});this.targets.close();this.targets.fill();
  }
  s.targets.forEach((t,i)=>{if(t.hp<=0)return;
   const age=this.introAge-i*.025; if(age<=0)return;
   const k=Math.min(1,age/.30), overshoot=1+Math.sin(Math.PI*k)*.19;
   this.drawToy(this.targets!,t.x*6,t.y*6,24*Math.min(1,k*2)*overshoot,COLORS[t.color],t.hp,i%3);
   if(t.id===this.world!.layout.key&&this.world!.layout.kinds.length){
    this.targets!.strokeColor=white;this.targets!.lineWidth=4;this.targets!.circle(t.x*6,t.y*6,30);this.targets!.stroke();
    if(this.world!.layout.kinds.includes('magnet')){this.targets!.strokeColor=new Color(86,155,223,90);this.targets!.lineWidth=2;this.targets!.circle(t.x*6,t.y*6,120);this.targets!.stroke();}
   }
  });
  this.aim.clear();
  if(s.phase==='ready'){
   this.drawOrb(this.aim,300,30,19,this.ballColor);
   if(this.drag){
    const count=s.extendedAim?24:11;let x=300,y=30,dx=Math.cos(this.drag.angle)*20,dy=Math.sin(this.drag.angle)*20;
    for(let i=1;i<=count;i++){x+=dx;y+=dy;if(x<14||x>586){dx=-dx;x=Math.max(14,Math.min(586,x));}if(y>586){dy=-dy;y=586;}if(y<14)break;this.aim.fillColor=new Color(118,248,245,Math.max(40,245-i*8));this.aim.circle(x,y,Math.max(2.5,5-i*.10));this.aim.fill();}
    this.aim.fillColor=new Color(20,52,83);this.aim.roundRect(110,12,112,15,7);this.aim.fill();this.aim.fillColor=gold;this.aim.roundRect(110,12,Math.max(4,(this.drag.speed-13)/14*112),15,7);this.aim.fill();
    this.hint!.string='方向辅助 · 蓄力 '+Math.round((this.drag.speed-13)/14*100)+'%';
   }
  }
  this.trails.clear();for(const b of this.world.projectiles){
   b.trail.forEach((p,i)=>{this.trails!.fillColor=new Color(43,141,212,Math.round(140*i/12));this.trails!.circle(p.x,p.y,3+i*.7);this.trails!.fill();});
   this.drawOrb(this.trails,b.x,b.y,14,this.ballColor);
  }
  this.effects.update(this.fx,s.phase==='won'?dt*.65:dt);
  this.pulse?.clear();if(this.impactAge>0&&this.pulse){const a=Math.round(80*this.impactAge/.25*this.impactPower);this.pulse.fillColor=new Color(255,238,173,a);this.pulse.roundRect(0,0,600,600,18);this.pulse.fill();}
  if(s.phase==='won'||s.phase==='lost'){
   if(this.displayPhase!==s.phase){this.displayPhase=s.phase;this.endDelay=s.phase==='won'?.65:.25;}
   this.endDelay-=dt;if(this.endDelay<=0&&!this.overlay)this.showResult();
  }else this.displayPhase=s.phase;
 }
 private modal(title:string,subtitle:string){
  if(this.overlay){this.overlay.active=false;this.overlay.destroy();}
  this.overlay=this.make(this.screen,'Modal',0,0,720,1280);
  const shade=this.graphic(this.overlay,'Shade',0,0,720,1280);
  shade.fillColor=new Color(24,52,75,150);shade.rect(-360,-640,720,1280);shade.fill();
  this.overlay.on(Node.EventType.TOUCH_START,(e:EventTouch)=>{e.propagationStopped=true;});
  this.box(this.overlay,0,0,610,650,panel,45);
  this.label(this.overlay,title,0,245,46);
  this.label(this.overlay,subtitle,0,155,28,muted,540,110);
  return this.overlay;
 }
 private closeModal(){this.overlay?.destroy();this.overlay=undefined;}
 private showPause(){
  if(!this.session||this.overlay)return;
  const m=this.modal('暂停实验','休息一下，进度保持');
  this.btn(m,'继续',0,45,360,80,()=>{this.closeModal();this.session?.resume();},true,true);
  this.btn(m,'重新开始',0,-55,360,70,()=>void this.startLevel(this.session!.level.id));
  this.btn(m,'返回首页',0,-150,360,70,()=>this.showHome());
 }
 private showResult(){
  const s=this.session;if(!s)return;
  if(s.phase==='won'){
   if(!this.resolved){this.resolved=true;this.winCoins=this.save.win(s.level.id,s.stars,s.level.challenge);this.audio.play('win');}
   const m=this.modal(this.shotCount===1?'一炮全清！':'清场成功',(this.winCoins===null?'存档写入失败':'金币 +'+this.winCoins)+'  ·  '+this.score+' PTS');
   this.label(m,'最高连击 ×'+this.bestCombo+'  /  发射 '+this.shotCount+' 次',0,99,24,mint,550,48);
   this.label(m,'★'.repeat(s.stars)+'☆'.repeat(3-s.stars),0,205,36,new Color(244,174,41),500,50);
   if(!this.doubled&&this.winCoins&&this.winCoins>0){for(let i=0;i<8;i++){
    const coin=this.graphic(m,'Coin',-140+i*40,255);
    coin.fillColor=new Color(255,198,62);coin.circle(0,0,14);coin.fill();
    coin.strokeColor=white;coin.lineWidth=3;coin.circle(0,0,9);coin.stroke();
    tween(coin.node).delay(i*.035).to(.38,{position:new Vec3(0,158,0),scale:new Vec3(.2,.2,1)},{easing:'quadIn'}).call(()=>coin.node.destroy()).start();
   }}
   const next=s.level.id+1;
   this.btn(m,'下一关',0,40,420,80,()=>void this.startLevel(next),this.winCoins!==null&&next<=500&&(!PREVIEW_DRAFTS||next<=PREVIEW_LIMIT),true);
   this.btn(m,'重新挑战',0,-56,420,65,()=>void this.startLevel(s.level.id));
   if(this.ad.available&&this.winCoins&&this.winCoins>0&&!this.doubled)this.btn(m,'自愿观看视频 · 金币翻倍',0,-142,480,65,()=>void this.reward('double'));
   this.btn(m,'回首页',0,-232,300,60,()=>this.showHome());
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
   if(kind==='double'&&s.phase==='won'&&!this.doubled&&this.winCoins!==null&&this.winCoins>0&&this.save.reward(requestId,v=>{v.coins+=this.winCoins!;})){this.doubled=true;}
  }
  this.closeModal();this.showResult();
  if(result!=='completed'&&this.overlay)this.label(this.overlay,'视频未完整观看或暂不可用',0,-285,21,muted,520,35);
 }
}
