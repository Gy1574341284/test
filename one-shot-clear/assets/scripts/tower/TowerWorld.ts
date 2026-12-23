import {BoxCollider2D,CircleCollider2D,Contact2DType,ERigidBody2DType,Layers,Node,PhysicsSystem2D,RigidBody2D,Size,Vec2} from 'cc';
import type {GameSession} from '../model/GameSession';
import type {Shot} from '../physics/PhysicsWorld';
import type {Material,TowerImpact,TowerLevel,TowerPiece,TowerPose} from './TowerTypes';

type Point={x:number;y:number};
export type TowerShot=Shot&{style?:'standard'|'heavy'|'bounce'};
export type TowerPropCue={prop:'pierce'|'magnet'|'chain'|'freeze';x:number;y:number;tx?:number;ty?:number;radius?:number};
type Live={pose:TowerPose;spec:TowerPiece;origin:Point&{angle:number};node?:Node;body?:RigidBody2D;marked:boolean;released:boolean;lastHit:number;fuse:number;index:number;above:Live[]};
type Ball={node:Node;body:RigidBody2D;age:number;trail:Point[];index:number;incoming:Point;floorTick:number};
type Entry={pose:TowerPose;marked:boolean;released:boolean;spin:number;awake:boolean;lastHit:number;fuse:number};
type Contact={piece:Live;other?:Live;ball?:Ball;speed:number;floor?:boolean};
const DT=1/60,GRAVITY=750,BALL_GRAVITY=.22,STEPS_AFTER_WIN=84;
// All distances are board pixels. Split balls share the same three punctures / one relay.
const PIERCE_LIMIT=3,MAGNET_STEPS=72,MAGNET_RADIUS=140,LOCAL_PULSE=96,RELAY_REACH=184,MAX_BOOSTED_POPPERS=4;
const MAT:Record<Material,{density:number;friction:number;bounce:number;fracture:number}>={
 wood:{density:.86,friction:.59,bounce:.08,fracture:8.4},
 glass:{density:.70,friction:.38,bounce:.06,fracture:4.3},
 ice:{density:.68,friction:.085,bounce:.11,fracture:5.2},
 metal:{density:2.6,friction:.47,bounce:.14,fracture:13.8},
 brick:{density:1.55,friction:.74,bounce:.025,fracture:10.2}
};
const BALLS={
 standard:{radius:12,density:9.8,bounce:.42},
 heavy:{radius:14,density:16,bounce:.13},
 bounce:{radius:11.5,density:7.3,bounce:.94}
};
function bounds(p:Pick<TowerPose,'w'|'h'|'angle'>){
 const a=p.angle*Math.PI/180,c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a));
 return {x:(c*p.w+s*p.h)*.5,y:(s*p.w+c*p.h)*.5};
}
function angleDelta(a:number,b:number){return Math.abs(((a-b+540)%360+360)%360-180);}

/** Side-view wooden-toy workshop. Physics is stepped identically under 30/60 Hz rendering.
 * Board positions are local pixels, body velocities are m/s, angular velocities are rad/s.
 * Breaking removes only a struck fixture. Toppling clears an objective but keeps the body.
 */
export class TowerWorld {
 private readonly physics=PhysicsSystem2D.instance;
 private readonly root:Node;
 private readonly floor:Node;
 private readonly links=new Map<Node,Live>();
 private readonly items:Live[]=[];
 private balls:Ball[]=[];
 private contacts:Contact[]=[];
 private accumulator=0;
 private clock=0;
 private tail=0;
 private shotPower=false;
 private pierceLeft=0;
 private shotMagnet=false;
 private chainReady=false;
 private boostedCount=0;
 private readonly boostedPoppers=new Set<Live>();
 private frozen=false;
 private snapshot?:{clock:number;entries:Entry[]};
 readonly pieces:TowerPose[]=[];
 onImpact?:(event:TowerImpact)=>void;
 onPropCue?:(cue:TowerPropCue)=>void;

 constructor(parent:Node,readonly session:GameSession,readonly plan:TowerLevel){
  if(!PhysicsSystem2D.PHYSICS_BOX2D&&!PhysicsSystem2D.PHYSICS_BOX2D_WASM){throw Error('拆塔关需要开启 Box2D 2D 物理');}
  this.physics.enable=true;this.physics.autoSimulation=false;this.physics.fixedTimeStep=DT;this.physics.gravity=new Vec2(0,-GRAVITY);
  this.root=new Node('ToyWorkshop-'+plan.id);parent.addChild(this.root);this.root.layer=Layers.Enum.UI_2D;
  // Long catch floor: toppled pieces remain in the frame instead of being deleted below it.
  const ground=this.makeBody(300,-12,0,true);this.floor=ground.node;
  const fc=ground.node.addComponent(BoxCollider2D);fc.size=new Size(2000,24);fc.friction=.78;fc.restitution=.06;ground.node.active=true;
  for(const spec of plan.pieces){
   const pose={...spec,angle:spec.angle||0,broken:false,fallen:false,vx:0,vy:0};
   const item:Live={spec,pose,origin:{x:spec.x,y:spec.y,angle:pose.angle},marked:false,released:false,lastHit:-99,fuse:-1,index:this.items.length,above:[]};
   this.items.push(item);this.pieces.push(pose);this.spawnPiece(item);
  }
  // Preload only the small contact slop of genuinely touching fixtures. No scoring in setup.
  // Baselines are established after settling, so dropped or unhit artwork never grants a win.
  for(let i=0;i<22;i++){this.stepNative();}
  this.syncPoses();
  for(const item of this.items){
   const p=item.pose;item.origin={x:p.x,y:p.y,angle:p.angle};
   const b=bounds(p);
   for(const next of this.items){
    if(item===next||this.fixed(next)){continue;}
    const n=next.pose,nb=bounds(n);
    if(n.y>p.y&&Math.abs(n.y-nb.y-p.y-b.y)<5&&Math.abs(n.x-p.x)<b.x+nb.x-.75){item.above.push(next);}
   }
  }
  this.contacts=[];
 }

 get ready(){return this.session.phase==='ready'&&this.session.ammo>0;}
 get settling(){return this.tail>0||(this.session.phase==='flight'&&this.balls.length===0);}
 get projectiles(){return this.balls.map(b=>({x:b.node.position.x,y:b.node.position.y,trail:b.trail}));}
 /** True only while the effect can still act; an already spent shell has no powered trail. */
 get activeEffects(){
  const flying=this.session.phase==='flight'&&this.balls.length>0;
  return {pierce:flying&&this.pierceLeft>0,magnet:flying&&this.shotMagnet&&this.balls.some(b=>b.age<MAGNET_STEPS),
   chain:flying&&this.chainReady,freeze:this.session.phase==='flight'&&this.session.freezeUntil>this.session.tick};
 }
 /** Ballistic centers before contact; no fictitious predicted ricochets. Seconds are for the aim prop. */
 aimPath(shot:TowerShot,seconds=.65):Point[]{
  const {x,y}=this.plan.launcher,vx=Math.cos(shot.angle)*shot.speed*32,vy=Math.sin(shot.angle)*shot.speed*32,points:Point[]=[];
  for(let i=0;i<=Math.ceil(Math.min(2,seconds)*20);i++){
   const t=i/20,p={x:x+vx*t,y:y+vy*t-GRAVITY*BALL_GRAVITY*t*(t+DT)*.5};
   if(p.y<0||p.y>600||p.x<0||p.x>600){break;}points.push(p);
  }
  return points;
 }

 private fixed(i:Live){return !!i.spec.fixed||i.spec.kind==='foundation';}
 private makeBody(x:number,y:number,angle:number,fixed:boolean){
  const node=new Node();node.active=false;this.root.addChild(node);node.layer=Layers.Enum.UI_2D;
  node.setPosition(x,y,0);node.angle=angle;
  const body=node.addComponent(RigidBody2D);body.type=fixed?ERigidBody2DType.Static:ERigidBody2DType.Dynamic;
  body.enabledContactListener=true;body.fixedRotation=fixed;body.gravityScale=fixed?0:1;
  return {node,body};
 }

 private spawnPiece(i:Live){
  const p=i.pose,m=MAT[p.material],{node,body}=this.makeBody(p.x,p.y,p.angle,this.fixed(i));
  body.linearDamping=.12;body.angularDamping=.26;body.allowSleep=true;
  const c=node.addComponent(BoxCollider2D);c.size=new Size(p.w,p.h);c.density=m.density*(p.kind==='weight'?1.9:1);
  c.friction=m.friction;c.restitution=p.kind==='reflector'?.92:p.kind==='spring'?.86:m.bounce;
  c.on(Contact2DType.BEGIN_CONTACT,(_self:BoxCollider2D,other:BoxCollider2D|CircleCollider2D)=>{
   if(this.session.phase!=='flight'&&!this.tail){return;}
   const n=this.links.get(other.node);if(n&&i.index<n.index){
    this.contacts.push({piece:i,other:n,speed:this.relative(body,n.body!)});
   }else if(other.node===this.floor){
    this.contacts.push({piece:i,floor:true,speed:Math.abs(body.linearVelocity.y)});
   }
  });
  i.node=node;i.body=body;this.links.set(node,i);node.active=true;
 }

 private relative(a:RigidBody2D,b:RigidBody2D){
  const u=a.linearVelocity,v=b.linearVelocity;return Math.hypot(u.x-v.x,u.y-v.y);
 }
 private disposeNode(n:Node){n.active=false;n.destroy();}
 private removeBody(i:Live){
  if(i.node){this.links.delete(i.node);this.disposeNode(i.node);i.node=undefined;i.body=undefined;}
 }

 private spawnBall(a:number,speed:number,offset:number,style:keyof typeof BALLS){
  const b=BALLS[style],x=this.plan.launcher.x-Math.sin(a)*offset,y=Math.max(b.radius+1,this.plan.launcher.y+Math.cos(a)*offset);
  const {node,body}=this.makeBody(x,y,0,false);
  body.bullet=true;body.gravityScale=BALL_GRAVITY;body.linearDamping=0;body.angularDamping=.05;body.allowSleep=false;
  const col=node.addComponent(CircleCollider2D);col.radius=b.radius+(this.shotPower?2:0);
  col.density=b.density*(this.shotPower?1.5:1);col.friction=.26;col.restitution=b.bounce;
  const ball:Ball={node,body,age:0,trail:[],index:this.balls.length,incoming:{x:0,y:0},floorTick:-1};
  col.on(Contact2DType.BEGIN_CONTACT,(_self:CircleCollider2D,other:BoxCollider2D)=>{
   const p=this.links.get(other.node);if(p&&p.body){this.contacts.push({piece:p,ball,speed:this.relative(body,p.body)});}
   else if(this.pierceLeft>0&&other.node===this.floor){ball.floorTick=this.clock;}
  });
  node.active=true;body.linearVelocity=new Vec2(speed*Math.cos(a),speed*Math.sin(a));this.balls.push(ball);
 }

 /** Capture the actual resting wreckage, not just the original level list, for a one-shot undo. */
 fire(shot:TowerShot){
  if(!this.ready||!Number.isFinite(shot.angle)||!Number.isFinite(shot.speed)||shot.speed<=0){return false;}
  const entries:Entry[]=this.items.map(i=>({pose:{...i.pose},marked:i.marked,released:i.released,
   spin:i.body?.angularVelocity||0,awake:i.body?.isAwake()||false,lastHit:i.lastHit,fuse:i.fuse}));
  if(!this.session.fire()){return false;}
  this.snapshot={clock:this.clock,entries};this.shotPower=this.session.queuedPower;this.accumulator=0;this.tail=0;this.contacts=[];
  this.pierceLeft=this.session.queuedPierce?PIERCE_LIMIT:0;this.shotMagnet=this.session.queuedMagnet;
  this.chainReady=this.session.queuedChain;this.boostedCount=0;this.boostedPoppers.clear();
  const style=shot.style||'standard',speed=Math.max(8,Math.min(30,shot.speed));
  this.spawnBall(shot.angle,speed,0,style);
  if(this.session.queuedSplit){this.spawnBall(shot.angle-.16,speed,-28,style);this.spawnBall(shot.angle+.16,speed,28,style);}
  return true;
 }

 restoreTargets(){
  const snap=this.snapshot;if(!snap){return;}
  this.clearBalls();this.clock=snap.clock;this.accumulator=0;this.tail=0;this.frozen=false;this.contacts=[];
  this.pierceLeft=0;this.shotMagnet=false;this.chainReady=false;this.boostedCount=0;this.boostedPoppers.clear();
  for(const i of this.items){this.removeBody(i);}
  this.items.forEach((i,k)=>{
   const e=snap.entries[k];Object.assign(i.pose,e.pose);i.marked=e.marked;i.released=e.released;i.lastHit=e.lastHit;i.fuse=e.fuse;
   if(!e.pose.broken){
    this.spawnPiece(i);
    if(!this.fixed(i)&&i.body){
     i.body.linearVelocity=new Vec2(e.pose.vx,e.pose.vy);i.body.angularVelocity=e.spin;
     if(!e.awake){i.body.sleep();}
    }
   }
  });
  this.snapshot=undefined;this.syncPoses();
 }

 private syncPoses(){
  for(const i of this.items){
   const p=i.pose;if(i.node&&i.body){const n=i.node.position,v=i.body.linearVelocity;p.x=n.x;p.y=n.y;p.angle=i.node.angle;p.vx=v.x;p.vy=v.y;}
   if(p.goal){const t=this.session.targets.find(t=>t.id===p.id);if(t){t.x=p.x/6;t.y=p.y/6;}}
  }
 }
 private signal(i:Live,dead:boolean,energy:number){
  const p=i.pose;if(this.onImpact){this.onImpact({id:p.id,x:p.x,y:p.y,color:p.color,material:p.material,kind:p.kind,dead,energy,combo:this.session.combo});}
 }
 /** Notify only fixtures resting on this one. The solver, not the support graph, moves them. */
 private releaseLoad(i:Live){
  if(i.released){return;}i.released=true;
  for(const n of i.above){if(!n.pose.broken){n.marked=true;n.body?.wakeUp();}}
 }
 private markFallen(i:Live){
  const p=i.pose;if(p.fallen||p.broken){return;}p.fallen=true;this.releaseLoad(i);
  if(p.goal&&this.session.phase==='flight'){this.session.damage(p.id,p.hp,0);}
  else if(!p.goal){this.signal(i,false,Math.max(2,Math.hypot(p.vx,p.vy)));}
 }

 private injure(i:Live,amount:number,energy:number,forceBreak=false){
  const p=i.pose;if(this.fixed(i)||p.broken||amount<=0){return;}
  if(p.kind==='bomb'&&!forceBreak){this.light(i,4);return;}
  if(!forceBreak&&this.clock-i.lastHit<7){return;}i.lastHit=this.clock;
  const applied=Math.min(p.hp,amount);p.hp-=applied;
  if(p.hp<=0){p.broken=true;this.releaseLoad(i);this.removeBody(i);}
  if(p.goal&&!p.fallen&&this.session.phase==='flight'){this.session.damage(p.id,applied,0);}
  else{this.signal(i,p.broken,energy);}
 }

 /** Charge only the poppers reached physically by the relay, not every bomb in the level. */
 private light(i:Live,delay:number,boost=false){
  if(i.pose.broken||this.fixed(i)){return;}
  if(boost&&!this.boostedPoppers.has(i)&&this.boostedCount<MAX_BOOSTED_POPPERS){
   this.boostedPoppers.add(i);this.boostedCount++;
   if(i.fuse>=0){i.fuse=Math.min(i.fuse,this.clock+delay);}
  }
  if(i.fuse<0){i.marked=true;i.fuse=this.clock+delay;}
 }
 /** Only an ignited toy popper loses its own fixture; neighbors keep their HP until real impacts. */
 private pop(i:Live){
  const boosted=this.boostedPoppers.delete(i);
  const p=i.pose;i.fuse=-1;this.injure(i,p.hp,20,true);
  if(boosted){this.onPropCue?.({prop:'chain',x:p.x,y:p.y,radius:RELAY_REACH});}
  this.impulseRing(i,boosted?RELAY_REACH:135,boosted?17:13,boosted);
 }
 /** Outward impulse falls off continuously with distance and mass; no direct damage or score. */
 private impulseRing(i:Live,range:number,strength:number,boost:boolean,p:Point=i.pose){
  for(const n of this.items){
   if(n===i||n.pose.broken||this.fixed(n)||!n.body){continue;}
   const q=n.pose,dx=q.x-p.x,dy=q.y-p.y,d=Math.hypot(dx,dy);
   if(d>=range){continue;}
   const f=1-d/range,dir=d>1?dx/d:(n.index%2?1:-1),lift=d>1?dy/d:.5;
   // Mass changes how strongly the same blast accelerates wood versus heavy ballast.
   const scale=strength*f/Math.max(.75,Math.sqrt(n.body.getMass())),v=n.body.linearVelocity;
   n.marked=true;n.body.wakeUp();n.body.linearVelocity=new Vec2(v.x+dir*scale,v.y+Math.max(.18,lift+.25)*scale);
   n.body.angularVelocity+=Math.max(-5,Math.min(5,dir*scale*.50));
   if(q.kind==='bomb'&&d<range*.88){this.light(n,boost?3+Math.round(d/33):5+Math.round(d/22),boost);}
  }
 }
 /** First direct hit: connect to one nearby popper, or push nearby toys once if there is none. */
 private triggerRelay(i:Live,p:Point){
  this.chainReady=false;
  let seed:Live|undefined=i.pose.kind==='bomb'?i:undefined,dist=LOCAL_PULSE;
  if(!seed){
   for(const n of this.items){
    if(n.pose.kind!=='bomb'||n.pose.broken||this.fixed(n)){continue;}
    const d=Math.hypot(n.pose.x-p.x,n.pose.y-p.y);
    if(d<dist){seed=n;dist=d;}
   }
  }
  if(seed){
   this.light(seed,2,true);
   if(seed!==i){this.onPropCue?.({prop:'chain',x:p.x,y:p.y,tx:seed.pose.x,ty:seed.pose.y});}
  }else{
   this.onPropCue?.({prop:'chain',x:p.x,y:p.y,radius:LOCAL_PULSE});
   this.impulseRing(i,LOCAL_PULSE,13,false,p);
  }
 }
 /** Nearest point on the actual rotated box, in the same local coordinates as the toy board. */
 private contactPoint(i:Live,b:Ball):Point{
  const p=i.pose,a=p.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  const dx=b.node.position.x-p.x,dy=b.node.position.y-p.y;
  const x=Math.max(-p.w/2,Math.min(p.w/2,c*dx+s*dy)),y=Math.max(-p.h/2,Math.min(p.h/2,-s*dx+c*dy));
  return {x:p.x+c*x-s*y,y:p.y+s*x+c*y};
 }
 /** Unbraced light pieces puncture; brick, metal, mechanisms and all fixed fixtures still collide. */
 private pierceable(i:Live){
  const p=i.pose;
  return !this.fixed(i)&&(p.material==='wood'||p.material==='glass'||p.material==='ice')
   &&(p.kind==='block'||p.kind==='support'||p.kind==='core')&&p.hp<=3;
 }
 /** Freeze makes only actual ice contacts easier to fracture. */
 private fracture(i:Live){
  return MAT[i.pose.material].fracture*(this.frozen&&i.pose.material==='ice'?0.6:1);
 }
 private collisions(){
  const hits=this.contacts.splice(0).sort((a,b)=>a.piece.index-b.piece.index||(a.other?.index??-1)-(b.other?.index??-1)||(a.ball?.index??-1)-(b.ball?.index??-1));
  // If the same native step also touches a wall/floor, do not overwrite that real rebound.
  const stopped=this.pierceLeft>0?new Set(hits.filter(h=>h.ball&&!this.pierceable(h.piece)).map(h=>h.ball)):undefined;
  for(const h of hits){
   const i=h.piece,p=i.pose;if(p.broken){continue;}
   if(h.ball){
    if(!this.balls.includes(h.ball)){continue;}
    const boost=p.kind==='spring',rebound=p.kind==='reflector';
    if(boost||rebound){
     const ball=h.ball,v=ball.body.linearVelocity,l=Math.hypot(v.x,v.y);
     if(boost&&l>.1){const target=Math.max(l,18);ball.body.linearVelocity=new Vec2(v.x/l*target,Math.max(4,v.y/l*target));}
     this.signal(i,false,Math.max(4,h.speed));
    }
    if(this.fixed(i)){
     // A wrong low shot should still show where the immovable barrier stopped it.
     if(!boost&&!rebound&&h.speed>2.25&&this.clock-i.lastHit>=7){i.lastHit=this.clock;this.signal(i,false,h.speed);}
     continue;
    }i.marked=true;
    if(h.speed>=2.25){
     const b=h.ball;
     if(this.chainReady){this.triggerRelay(i,this.contactPoint(i,b));}
     if(this.pierceLeft>0&&this.pierceable(i)&&!stopped?.has(b)&&b.floorTick!==this.clock&&h.speed>=5){
      this.pierceLeft--;
      const at=this.contactPoint(i,b);
      this.injure(i,p.hp,h.speed,true);
      b.incoming.x*=.91;b.incoming.y*=.91;b.body.linearVelocity=new Vec2(b.incoming.x,b.incoming.y);
      this.onPropCue?.({prop:'pierce',...at});
      continue;
     }
     const brittle=this.frozen&&p.material==='ice'&&h.speed>=6;
     const n=this.shotPower?3:brittle||(p.material==='glass'||p.material==='ice')&&h.speed>=19?2:1;
     if(brittle){this.onPropCue?.({prop:'freeze',...this.contactPoint(i,b)});}
     this.injure(i,n,h.speed);
    }
    continue;
   }
   if(h.other){
    const j=h.other;if(j.pose.broken){continue;}
    if(h.speed>.75&&(i.marked||j.marked)){
     if(!this.fixed(i)){i.marked=true;}if(!this.fixed(j)){j.marked=true;}
     for(const n of [i,j]){
      if(this.fixed(n)){continue;}
      if(n.pose.kind==='bomb'&&h.speed>2.8){this.light(n,6);}
      else if(h.speed>this.fracture(n)){this.injure(n,1,h.speed);}
     }
    }
   }else if(h.floor&&i.marked&&h.speed>this.fracture(i)){
    this.injure(i,1,h.speed);
   }
  }
 }

 private motion(){
  let moving=false;
  for(const i of this.items){
   const p=i.pose;if(!i.body||this.fixed(i)||!i.marked){continue;}
   const drop=i.origin.y-p.y,side=Math.abs(i.origin.x-p.x),turn=angleDelta(p.angle,i.origin.angle);
   if(drop>4||side>5||turn>7){this.releaseLoad(i);}
   // Losing height, overturning, or leaving the original perch counts; a slight wobble never does.
   if(!p.fallen&&(drop>Math.max(20,Math.min(34,p.h*.46))||turn>38&&Math.hypot(side,drop)>8||side>Math.max(60,p.w*1.15))){this.markFallen(i);}
   if(Math.hypot(p.vx,p.vy)>.23||Math.abs(i.body.angularVelocity)>.31||i.fuse>=0){moving=true;}
  }
  return moving;
 }
 private fields(){
  const frozen=this.session.phase==='flight'&&this.session.freezeUntil>this.session.tick;
  if(frozen!==this.frozen){
   this.frozen=frozen;
   for(const i of this.items){if(i.body&&!this.fixed(i)){i.body.gravityScale=frozen?.34:1;i.body.linearDamping=frozen?1.1:.12;i.body.angularDamping=frozen?1.2:.26;}}
  }
  for(const i of this.items){
   if(i.pose.kind!=='magnet'||i.pose.broken||frozen){continue;}
   const q=i.pose;for(const b of this.balls){
    const p=b.node.position,dx=q.x-p.x,dy=q.y-p.y,d=Math.hypot(dx,dy);
    if(d<2||d>=142){continue;}
    const v=b.body.linearVelocity,k=.38*(1-d/142)/d;b.body.linearVelocity=new Vec2(v.x+k*dx,v.y+k*dy);
   }
  }
  if(this.shotMagnet&&this.session.phase==='flight'){this.pullMetal(frozen);}
  if(this.pierceLeft>0){for(const b of this.balls){const v=b.body.linearVelocity;b.incoming.x=v.x;b.incoming.y=v.y;}}
 }
 /** Each loose metal part feels only its nearest live shell. The field neither damages nor teleports it. */
 private pullMetal(frozen:boolean){
  const sources=this.balls.filter(b=>b.age<MAGNET_STEPS);if(!sources.length){return;}
  let cueSent=false;
  for(const i of this.items){
   const body=i.body,p=i.pose;if(!body||p.material!=='metal'||p.broken||this.fixed(i)){continue;}
   let source:Ball|undefined,d=MAGNET_RADIUS,dx=0,dy=0;
   for(const b of sources){
    const x=b.node.position.x-p.x,y=b.node.position.y-p.y,dist=Math.hypot(x,y);
    if(dist<d&&dist>2){source=b;d=dist;dx=x;dy=y;}
   }
   if(!source){continue;}
   const v=body.linearVelocity,k=1.38*(1-d/MAGNET_RADIUS)*(frozen?.33:1)/Math.max(.8,Math.sqrt(body.getMass()));
   const gain=Math.min(k,Math.max(0,12-(v.x*dx+v.y*dy)/d));
   if(gain<=0){continue;}
   i.marked=true;body.wakeUp();body.linearVelocity=new Vec2(v.x+gain*dx/d,v.y+gain*dy/d);
   if(!cueSent&&this.clock%9===0){
    cueSent=true;this.onPropCue?.({prop:'magnet',x:source.node.position.x,y:source.node.position.y,tx:p.x,ty:p.y});
   }
  }
 }
 private stepNative(){
  this.physics.physicsWorld.syncSceneToPhysics();this.physics.step(DT);this.physics.physicsWorld.syncPhysicsToScene();
 }
 private clearBalls(){
  for(const b of this.balls){this.disposeNode(b.node);}this.balls=[];this.contacts=[];
 }

 /** Settle native dynamic boxes even after the last objective, so the victory does not freeze debris mid-air. */
 update(dt:number){
  if(this.session.phase==='paused'){this.accumulator=0;return;}
  if(this.session.phase!=='flight'&&!this.tail){this.accumulator=0;return;}
  this.accumulator+=Math.min(.25,Math.max(0,dt));
  while(this.accumulator+1e-8>=DT&&(this.session.phase==='flight'||this.tail>0)){
   this.accumulator-=DT;this.clock++;this.fields();this.stepNative();this.syncPoses();this.collisions();
   for(const i of this.items){if(i.fuse>=0&&i.fuse<=this.clock&&!i.pose.broken){this.pop(i);}}
   const moving=this.motion();
   this.balls=this.balls.filter(b=>{
    const p=b.node.position;b.age++;b.trail.push({x:p.x,y:p.y});if(b.trail.length>15){b.trail.shift();}
    if(p.x< -20||p.x>620||p.y>665||p.y< -25||b.age>205||(b.age>30&&b.body.linearVelocity.length()<.72)){
     this.disposeNode(b.node);return false;
    }return true;
   });
   if(this.session.phase==='flight'){
    this.session.step(moving||this.balls.length>0||this.items.some(i=>i.fuse>=0),0);
    if(this.session.phase!=='flight'){
     this.clearBalls();
     if((this.session.phase as string)==='won'){this.tail=STEPS_AFTER_WIN;}
     // Publish exactly the same terminal pose at 30/60 Hz. Any unspent half-frame runs in the visual tail.
     return;
    }
   }else if(this.tail>0){this.tail--;}
  }
 }

 destroy(){
  this.onImpact=undefined;this.onPropCue=undefined;this.boostedPoppers.clear();this.clearBalls();for(const i of this.items){this.removeBody(i);}
  this.disposeNode(this.floor);this.disposeNode(this.root);this.tail=0;this.links.clear();
 }
}
