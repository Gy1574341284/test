import {_decorator, Component, Node, Graphics, Label, UITransform, Color, Layers, Vec3, EventTouch, sys, game, Game, view, ResolutionPolicy, tween, UIOpacity} from 'cc';
import {LevelLoader} from './model/LevelLoader';
import {LaunchInput} from './input/LaunchInput';
import {GameSession} from './model/GameSession';
import type {Prop} from './model/GameSession';
import {PhysicsWorld} from './physics/PhysicsWorld';
import type {Shot} from './physics/PhysicsWorld';
import {EffectPool, COLORS, materialFor} from './view/EffectPool';
import {MechanismFX} from './view/MechanismFX';
import {VictoryFX} from './view/VictoryFX';
import {PROPS, PRICES, SaveService} from './services/SaveService';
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
 private targets?:Graphics;private trails?:Graphics;private fx?:Graphics;private aim?:Graphics;private grid?:Graphics;private mechFX?:MechanismFX;
 private flightPower=false;private flightSplit=false;
 private hud?:Label;private combo?:Label;private overlay?:Node;
 private drag?:Shot;private launcher?:LaunchInput;
 private generation=0;private adSeq=0;private activeAd=false;private resolved=false;private winCoins:number|null=null;private doubled=false;
 private endDelay=0;private displayPhase='';private chapter=1;private introAge=0;private propLabels=new Map<Prop,Label>();
 private victory!:VictoryFX;private coinLabel?:Label;private coinFx?:Graphics;private celebration?:Graphics;private modalTitle?:Label;private rewardOrigins:{x:number;y:number}[]=[];
 private hint?:Label;private mission?:Label;private stats?:Label;private meter?:Graphics;private bestCombo=0;private shotCount=0;private score=0;
 onLoad(){
  view.setDesignResolutionSize(DESIGN_WIDTH,DESIGN_HEIGHT,ResolutionPolicy.SHOW_ALL);
  this.save=new SaveService(sys.localStorage,PREVIEW_DRAFTS);
  this.audio=new AudioService(this.node,()=>this.save.data.settings.sound);
  this.effects=new EffectPool(()=>this.save.data.settings.lowQuality);
  this.victory=new VictoryFX(()=>this.save.data.settings.lowQuality);
  game.on(Game.EVENT_HIDE,this.onHide,this);
  this.showHome();
 }
 onDestroy(){this.launcher?.dispose();game.off(Game.EVENT_HIDE,this.onHide,this);this.world?.destroy();}
 private onHide(){this.launcher?.cancel();if(this.session?.phase==='flight'||this.session?.phase==='ready'){this.session.pause();this.drag=undefined;this.showPause();}}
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
  const colors:Record<string,Color>={'加弹':banana,'强化球':coral,'长瞄准':aqua,'分裂球':lilac,'冻结':green,'撤回':new Color(255,174,194)};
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
  this.launcher?.dispose();this.launcher=undefined;this.generation++;this.activeAd=false;this.drag=undefined;this.world?.destroy();this.world=undefined;this.session=undefined;this.mechFX=undefined;this.grid=undefined;this.effects.clear();this.victory.clear();this.coinFx=undefined;this.celebration=undefined;this.coinLabel=undefined;this.rewardOrigins=[];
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
 private homeButton(){this.btn(this.screen,'返回首页',0,-490,300,66,()=>this.showHome());}
 private showHome(){
  this.shell('home','一炮全清','弹弹乐 · 彩色潮玩工坊');
  const g=this.graphic(this.screen,'Toy',0,210);
  for(let i=4;i>=0;i--){g.strokeColor=new Color(candy[i].r,candy[i].g,candy[i].b,130);g.lineWidth=10;g.circle(0,0,130+i*12);g.stroke();}
  for(let i=0;i<18;i++){const a=i*Math.PI/9;g.strokeColor=candy[i%candy.length];g.lineWidth=3;g.moveTo(Math.cos(a)*166,Math.sin(a)*145);g.lineTo(Math.cos(a)*183,Math.sin(a)*159);g.stroke();}
  for(let i=0;i<6;i++){
   const a=i*Math.PI/3;const x=Math.cos(a)*125,y=Math.sin(a)*105;
   this.drawToy(g,x,y,50,Object.values(COLORS)[i%5],1,i%3);
  }
  this.drawOrb(g,0,0,44,blue);
  this.label(this.screen,'一击触发 · 全屏连锁',0,-14,26,gold);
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
  this.shell('book','实验图鉴','玻璃 · 积木 · 冰晶 · 金属');
  const g=this.graphic(this.screen,'Collection');
  (['glass','brick','ice','metal'] as const).forEach((material,i)=>{const x=i%2===0?-150:150,y=220-Math.floor(i/2)*190;this.drawToy(g,x,y,48,Object.values(COLORS)[i],1,[2,0,1,3][i]);this.effects.surface(g,x,y,48,material);this.label(this.screen,(['玻璃碎片','积木碎块','冰晶崩解','金属零件'] as const)[i],x,y-80,23,ink,250);});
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
   this.session=new GameSession(level);this.bestCombo=0;this.shotCount=0;this.score=0;this.flightPower=false;this.flightSplit=false;this.resolved=false;this.winCoins=null;this.doubled=false;this.endDelay=0;this.displayPhase='ready';this.introAge=0;this.propLabels.clear();
   this.screen.active=false;this.screen.destroy();this.screen=this.make(this.node,'Game',0,0,720,1280);
   this.drawBackground(this.screen);
   const chapterTone=candy[(level.chapter)%candy.length],matColor=boardThemes[(level.chapter-1)%boardThemes.length];
   this.box(this.screen,0,480,662,110,new Color(Math.round(chapterTone.r*.68+255*.32),Math.round(chapterTone.g*.68+255*.32),Math.round(chapterTone.b*.68+239*.32)),28);
   this.label(this.screen,'第 '+String(level.chapter).padStart(2,'0')+' 章 · '+chapters[level.chapter-1],-210,516,18,blue,230,35);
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
   grid.fillColor=matColor;grid.roundRect(0,0,600,600,18);grid.fill();
   for(let i=0;i<12;i++){const k=i/12;grid.fillColor=new Color(matColor.r+Math.round(20*k),matColor.g+Math.round(19*k),matColor.b+Math.round(22*k));grid.rect(2,i*50+2,596,50);grid.fill();}
   // Soft dotted toy mat: the play area stays contrasting enough for the energy particles.
   for(let j=0;j<12;j++)for(let i=0;i<12;i++){grid.fillColor=new Color(255,245,226,18);grid.circle(25+i*50,25+j*50,2);grid.fill();}
   grid.strokeColor=new Color(Math.round(matColor.r*.62),Math.round(matColor.g*.62),Math.round(matColor.b*.68));grid.lineWidth=4;grid.roundRect(1,1,598,598,18);grid.stroke();
   for(const [i,x,y] of [[0,15,15],[1,585,15],[2,15,585],[3,585,585]]){grid.fillColor=candy[i];grid.circle(x,y,6);grid.fill();grid.fillColor=white;grid.circle(x-1,y+1,2);grid.fill();}
   grid.fillColor=new Color(45,35,78);grid.roundRect(244,5,112,50,25);grid.fill();
   grid.strokeColor=new Color(255,212,101);grid.lineWidth=3;grid.roundRect(244,5,112,50,25);grid.stroke();
   for(let i=0;i<3;i++){grid.fillColor=candy[i];grid.circle(252+i*8,15,2.3);grid.fill();}
   this.targets=this.graphic(this.table,'Targets'); this.aim=this.graphic(this.table,'Aim');this.trails=this.graphic(this.table,'Trails');this.fx=this.graphic(this.table,'Effects');
   this.combo=this.label(this.table,'',300,180,43,gold,580,88);
   this.world=new PhysicsWorld(this.table,this.session,()=>{});this.mechFX=new MechanismFX(this.world);
   const board=this.table.getComponent(UITransform)!;
   this.launcher=new LaunchInput({
    toLocal:(x,y)=>board.convertToNodeSpaceAR(new Vec3(x,y,0)),
    canAim:()=>this.session?.phase==='ready'&&!this.overlay&&this.introAge>=.45,
    onAim:shot=>{this.drag=shot;},
    onRelease:shot=>{this.drag=undefined;this.launchShot(shot);},
    onCancel:()=>{this.drag=undefined;if(this.hint)this.hint.string='拖拽蓄力 · 松手发射 · 连锁清空';}
   }).bind();
   this.hint=this.label(this.screen,'拖拽蓄力 · 松手发射 · 连锁清空',0,-388,24,ink,670,45);
   PROPS.forEach((p,i)=>this.propLabels.set(p,this.btn(this.screen,names[p]+' '+this.save.data.inventory[p],-210+(i%3)*210,-461-Math.floor(i/3)*70,195,58,()=>this.useProp(p))));
   if(PREVIEW_DRAFTS)this.label(this.screen,'开发预览 · 尚未完成微信真机验收',0,-604,18,muted);
   this.coinFx=this.graphic(this.screen,'Reward flight layer');
   this.session.onHit=(t,dead,combo)=>{
    this.effects.burst(t.x*6,t.y*6,COLORS[t.color],combo,dead,materialFor(this.session!.level.id,this.session!.targets.indexOf(t)),t.id);
    if(dead){this.rewardOrigins.push({x:t.x*6-300,y:t.y*6-328});if(this.rewardOrigins.length>32)this.rewardOrigins.shift();this.bestCombo=Math.max(this.bestCombo,combo);if(this.session!.remaining===0)this.effects.finale(t.x*6,t.y*6);}
    this.audio.impact(dead,combo);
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
  this.launcher?.cancel();if(!this.save.consume(prop)){this.hint!.string='暂无该道具，可在首页商店购买';return;}
  if(s.use(prop)){this.audio.play('prop');if(prop==='undo'){this.world?.restoreTargets();this.mechFX?.reset();this.effects.clear();this.rewardOrigins=[];}
   const key=s.targets.find(t=>t.id===this.world?.layout.key);this.effects.prop(prop,prop==='freeze'&&key?key.x*6:300,prop==='freeze'&&key?key.y*6:30);this.hint!.string=names[prop]+' 已使用 · 剩余 '+this.save.data.inventory[prop];this.propLabels.get(prop)!.string=names[prop]+' '+this.save.data.inventory[prop];}
 }
 private launchShot(shot:Shot){
  const s=this.session;if(!s||!this.world||s.phase!=='ready')return;const power=s.queuedPower,split=s.queuedSplit;
  if(this.world.fire(shot)){this.flightPower=power;this.flightSplit=split;this.shotCount++;this.effects.release(300,30,shot.angle,(shot.speed-13)/14,this.ballColor);this.audio.play('launch');this.hint!.string='弹射中 · 让连锁飞一会儿！';}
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
  const s=this.session;if(!s||!this.world||!this.targets||!this.trails||!this.aim||!this.fx)return;
  if(s.phase!=='paused')this.introAge+=Math.min(.05,dt);this.world.update(dt);
  this.hud!.string='第 '+String(s.level.id).padStart(3,'0')+' 关  /  '+s.level.layout;
  this.mission!.string=(s.level.challenge?'◆ 挑战试炼  ·  ':'')+'清空 '+s.level.targetCount+' 个核心  /  '+s.ammo+' 枚弹药';
  this.score=(s.level.targetCount-s.remaining)*100+this.bestCombo*25;
  this.stats!.string='清除 '+(s.level.targetCount-s.remaining)+'/'+s.level.targetCount+'   ·   最高连击 '+this.bestCombo+'   ·   '+this.score+' PTS';
  const m=this.meter!;m.clear();m.fillColor=new Color(222,211,232);m.roundRect(-300,-7,600,14,7);m.fill();
  const progress=(s.level.targetCount-s.remaining)/s.level.targetCount;if(progress>0){m.fillColor=green;m.roundRect(-300,-7,600*progress,14,7);m.fill();}
  const visualDt=s.phase==='paused'?0:Math.min(.08,dt);
  this.effects.update(this.fx,visualDt);
  const combo=this.effects.comboFrame();
  this.combo!.string=combo.text;this.combo!.color=combo.color;this.combo!.node.setScale(combo.scale,combo.scale,1);this.combo!.node.setPosition(300,180+combo.offsetY,0);
  if(s.phase==='ready'&&!this.drag&&this.shotCount>0)this.hint!.string='剩 '+s.ammo+' 枚弹药 · 寻找下一处连锁核心';
  this.targets.clear();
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
  });
  this.aim.clear();
  if(s.phase==='ready'){
   if(!this.drag)this.drawOrb(this.aim,300,30,19,this.ballColor);
   if(this.drag){
    const count=s.extendedAim?24:11;let x=300,y=30,dx=Math.cos(this.drag.angle)*20,dy=Math.sin(this.drag.angle)*20;
    for(let i=1;i<=count;i++){x+=dx;y+=dy;if(x<14||x>586){dx=-dx;x=Math.max(14,Math.min(586,x));}if(y>586){dy=-dy;y=586;}if(y<14)break;this.aim.fillColor=new Color(118,248,245,Math.max(40,245-i*8));this.aim.circle(x,y,Math.max(2.5,5-i*.10));this.aim.fill();}
    this.aim.fillColor=new Color(42,31,78);this.aim.roundRect(110,12,112,15,7);this.aim.fill();this.aim.fillColor=banana;this.aim.roundRect(110,12,Math.max(4,(this.drag.speed-13)/14*112),15,7);this.aim.fill();
    this.effects.charge(this.aim,300,30,this.drag.angle,(this.drag.speed-13)/14,this.ballColor);
    this.hint!.string='方向辅助 · 蓄力 '+Math.round((this.drag.speed-13)/14*100)+'%';
   }
  }
  this.trails.clear();for(const b of this.world.projectiles)this.effects.trail(this.trails,b.x,b.y,b.trail,this.ballColor,this.flightPower,this.flightSplit);
  const shake=this.effects.shake;
  // Only presentation layers move; never the table, input coordinates, or Box2D bodies.
  for(const g of [this.grid,this.targets,this.aim,this.trails,this.fx])g?.node.setPosition(shake.x,shake.y,0);
  if(s.phase==='won'||s.phase==='lost'){
   if(this.displayPhase!==s.phase){
    this.displayPhase=s.phase;this.endDelay=s.phase==='won'?1.75:.36;
    if(s.phase==='won')this.prepareWin();
   }
   if(s.phase==='won'&&this.coinFx&&this.coinLabel){
    const reward=this.victory.updateCoins(this.coinFx,dt);
    this.coinLabel.string='● '+reward.balance;if(reward.arrived)this.audio.coin();
   }
   if(this.celebration&&this.overlay){
    const f=this.victory.updateCelebration(this.celebration,dt);
    if(f.star)this.audio.star(f.star);
    this.modalTitle?.node.setScale(f.titleScale,f.titleScale,1);
   }
   this.endDelay-=dt;if(this.endDelay<=0&&!this.overlay&&!this.mechFX?.settling)this.showResult();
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
 private closeModal(){this.overlay?.destroy();this.overlay=undefined;this.celebration=undefined;this.modalTitle=undefined;}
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
  this.winCoins=this.save.win(s.level.id,s.stars,s.level.challenge);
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
   this.label(m,reward+' · '+this.score+' PTS',0,78,29,gold,550,55);
   this.label(m,'最高连击 ×'+this.bestCombo+'  /  发射 '+this.shotCount+' 次',0,22,24,mint,550,42);
   const next=s.level.id+1;
   this.btn(m,'下一关',0,-49,420,80,()=>void this.startLevel(next),this.winCoins!==null&&next<=500&&(!PREVIEW_DRAFTS||next<=PREVIEW_LIMIT),true);
   this.btn(m,'重新挑战',0,-137,420,63,()=>void this.startLevel(s.level.id));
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
