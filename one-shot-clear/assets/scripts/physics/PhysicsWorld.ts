import {BoxCollider2D, CircleCollider2D, Contact2DType, ERigidBody2DType, Layers, Node, PhysicsSystem2D, RigidBody2D, Size, Vec2} from 'cc';
import type {GameSession,TargetState} from '../model/GameSession';
import {mechanismLayout} from './MechanismLayout';
import type {Layout,Obstacle} from './MechanismLayout';

export const FIELD_SIZE=600;
const UNIT=FIELD_SIZE/100, RADIUS=4*UNIT, BALL=2.3*UNIT;
const DT=1/60;
export const PHYSICS_VERSION='cocos-3.8.5-box2d-vertical-v1';
export type Shot={angle:number;speed:number};
/** Presentation events only. Positions are local board pixels; replay never consumes these. */
export type MechanismCue={kind:'key'|'plate'|'gate'|'support'|'split'|'land';x:number;y:number;angle?:number;id?:string};
type Ball={node:Node;body:RigidBody2D;trail:{x:number,y:number}[]};
export class PhysicsWorld {
 private root:Node;
 private physics=PhysicsSystem2D.instance;
 private targets=new Map<string,Node>();
 private targetCollider=new Map<CircleCollider2D,string>();
 private balls:Ball[]=[];
 private contacts:{id:string,ball:Ball}[]=[];
 private accumulator=0;
 private power=false;
 readonly layout:Layout;
 private barriers:{config:Obstacle,node:Node}[]=[];
 private splitTriggered=false;
 private supportTriggered=false;
 private motionTick=0;
 private impacts=new Set<string>();
 private floor?:Node;
 onMechanism?:(event:MechanismCue)=>void;
 private previousKeyHP=0;
 get supportReleased(){return this.supportTriggered;}
 constructor(parent:Node,readonly session:GameSession, private onFrame:(dt:number)=>void){
  if(!PhysicsSystem2D.PHYSICS_BOX2D&&!PhysicsSystem2D.PHYSICS_BOX2D_WASM) throw Error('请在 Cocos 工程设置中启用 Box2D 2D 物理模块');
  this.physics.enable=true;this.physics.autoSimulation=false;this.physics.fixedTimeStep=DT;this.physics.gravity=new Vec2(0,-320);
  this.layout=mechanismLayout(session.level);
  this.root=new Node('Box2D-'+session.level.id); parent.addChild(this.root);
  this.root.layer=Layers.Enum.UI_2D;
  for(const [x,y,w,h] of [[-6,300,12,624],[606,300,12,624],[300,606,624,12]])this.wall(x,y,w,h);
  this.floor=this.wall(300,-6,624,12);
  this.restoreTargets();
 }
 private body(x:number,y:number,type:ERigidBody2DType){
  const n=new Node();n.active=false;this.root.addChild(n);n.layer=Layers.Enum.UI_2D;n.setPosition(x,y,0);
  const r=n.addComponent(RigidBody2D);r.type=type;r.enabledContactListener=true;r.gravityScale=0;r.fixedRotation=true;
  return {n,r};
 }
 private wall(x:number,y:number,w:number,h:number,angle=0){
  const {n}=this.body(x,y,ERigidBody2DType.Static);
  n.angle=angle;const c=n.addComponent(BoxCollider2D);c.size=new Size(w,h);c.restitution=0.91;c.friction=0;n.active=true;return n;
 }
 private makeTarget(t:TargetState){
  const {n,r}=this.body(t.x*UNIT,t.y*UNIT,ERigidBody2DType.Static);
  const c=n.addComponent(CircleCollider2D);c.radius=RADIUS;c.restitution=0.84;c.friction=0;
  c.on(Contact2DType.BEGIN_CONTACT,(_self:CircleCollider2D,other:CircleCollider2D)=>{if(other.node===this.floor&&r.type===ERigidBody2DType.Dynamic&&Math.abs(r.linearVelocity.y)>2)this.impacts.add(t.id);});
  this.targets.set(t.id,n);this.targetCollider.set(c,t.id);n.active=true;
 }
 restoreTargets(){
  for(const n of this.targets.values()){n.active=false;n.destroy();}
  this.targets.clear();this.targetCollider.clear();
  for(const b of this.barriers){b.node.active=false;b.node.destroy();}this.barriers=[];
  const key=this.session.targets.find(t=>t.id===this.layout.key)!;
  const initial=this.session.level.targets.find(t=>t[0]===key.id)!;
  this.splitTriggered=key.hp<initial[4];this.supportTriggered=false;this.previousKeyHP=key.hp;
  this.motionTick=this.session.tick;
  for(const t of this.session.targets)if(t.hp>0)this.makeTarget(t);
  for(const config of this.layout.obstacles){
   if(config.kind==='gate'&&key.hp<initial[4])continue;
   const node=this.wall(config.x*UNIT,config.y*UNIT,config.width*UNIT,config.height*UNIT,config.angle);
   this.barriers.push({config,node});
  }
  if(key.hp===0)this.releaseSupport();
 }
 private ball(x:number,y:number,angle:number,speed:number){
  const {n,r}=this.body(x,y,ERigidBody2DType.Dynamic);
  r.bullet=true;r.linearDamping=0.48;r.allowSleep=false;
  const c=n.addComponent(CircleCollider2D);c.radius=BALL;c.restitution=0.92;c.friction=0;c.density=1;
  const ball:Ball={node:n,body:r,trail:[]};
  c.on(Contact2DType.BEGIN_CONTACT,(_self:CircleCollider2D,other:CircleCollider2D)=>{
   const id=this.targetCollider.get(other);
   if(id)this.contacts.push({id,ball});
   if(this.onMechanism){
    const plate=this.barriers.find(b=>b.config.kind==='plate'&&b.node===other.node)?.config;
    if(plate){this.onMechanism({kind:'plate',x:plate.x*UNIT,y:plate.y*UNIT,angle:plate.angle*Math.PI/180});}
   }
  });
  n.active=true;r.linearVelocity=new Vec2(Math.cos(angle)*speed,Math.sin(angle)*speed);
  this.balls.push(ball);
 }
 fire(shot:Shot){
  if(!this.session.fire())return false;
  this.power=this.session.queuedPower;this.accumulator=0;
  if(this.session.queuedSplit){
   this.ball(300-18,30,shot.angle+0.18,shot.speed);
   this.ball(300+18,30,shot.angle-0.18,shot.speed);
  }else this.ball(300,30,shot.angle,shot.speed);
  return true;
 }
 get mechanisms(){return this.barriers.filter(b=>b.node.active).map(b=>b.config);}
 get projectiles(){return this.balls.map(b=>({x:b.node.position.x,y:b.node.position.y,trail:b.trail}));}
 private releaseSupport(){
  if(this.supportTriggered||!this.layout.kinds.includes('support'))return;
  this.supportTriggered=true;
  const key=this.session.targets.find(t=>t.id===this.layout.key);
  if(this.onMechanism&&key){this.onMechanism({kind:'support',x:key.x*UNIT,y:key.y*UNIT});}
  for(const id of this.layout.fallIds){
   const body=this.targets.get(id)?.getComponent(RigidBody2D);
   if(body){body.type=ERigidBody2DType.Dynamic;body.gravityScale=1;body.linearDamping=.7;body.allowSleep=true;}
  }
 }
 private updateMechanisms(advance=true){
  const key=this.session.targets.find(t=>t.id===this.layout.key)!;
  if(this.onMechanism&&key.hp<this.previousKeyHP){this.onMechanism({kind:'key',x:key.x*UNIT,y:key.y*UNIT});}
  this.previousKeyHP=key.hp;
  const n=this.targets.get(key.id);
  if(advance&&key.hp>0&&n&&this.layout.kinds.includes('move')&&this.session.freezeUntil<=this.session.tick){
   this.motionTick++;
   const initial=this.session.level.targets.find(t=>t[0]===key.id)!;
   const delta=Math.sin(this.motionTick*2*Math.PI/(60*this.session.level.period))*this.layout.moveAmplitude;
   key.x=initial[1]+(this.layout.moveAxis==='x'?delta:0);
   key.y=initial[2]+(this.layout.moveAxis==='y'?delta:0);
   n.setPosition(key.x*UNIT,key.y*UNIT,0);
  }
  if(advance&&key.hp>0&&this.layout.kinds.includes('magnet')){
   for(const b of this.balls){
    const dx=key.x*UNIT-b.node.position.x,dy=key.y*UNIT-b.node.position.y,d=Math.hypot(dx,dy);
    if(d>1&&d<120){
     const v=b.body.linearVelocity,force=.16*(1-d/120);
     const vx=v.x+dx/d*force,vy=v.y+dy/d*force,k=Math.min(1,28/Math.max(.01,Math.hypot(vx,vy)));
     b.body.linearVelocity=new Vec2(vx*k,vy*k);
    }
   }
  }
  if(key.hp===0)this.releaseSupport();
  const initialKey=this.session.level.targets.find(t=>t[0]===key.id)!;
  if(key.hp<initialKey[4]){
   for(const b of this.barriers)if(b.config.kind==='gate'&&b.node.active){
    if(this.onMechanism){this.onMechanism({kind:'gate',x:b.config.x*UNIT,y:b.config.y*UNIT});}
    b.node.active=false;b.node.destroy();
   }
   this.barriers=this.barriers.filter(b=>b.config.kind!=='gate');
  }
 }
 private removeDead(){
  for(const t of this.session.targets)if(t.hp===0&&this.targets.has(t.id)){
   const n=this.targets.get(t.id)!;
   this.targetCollider.delete(n.getComponent(CircleCollider2D)!);
   this.targets.delete(t.id);n.active=false;n.destroy();
  }
 }
 update(dt:number){
  if(this.session.phase!=='flight'){this.accumulator=0;return;}
  this.accumulator+=Math.min(dt,0.25);
  while(this.accumulator+1e-8>=DT&&this.session.phase==='flight'){
   this.accumulator-=DT;
   this.updateMechanisms();
   this.physics.physicsWorld.syncSceneToPhysics();
   this.physics.step(DT);
   this.physics.physicsWorld.syncPhysicsToScene();
   for(const t of this.session.targets){const node=this.targets.get(t.id);if(node){t.x=node.position.x/UNIT;t.y=node.position.y/UNIT;}}
   const hitIds=new Set<string>();
   const radius=15.6*(this.power?1.25:1);
   for(const hit of this.contacts.splice(0).sort((a,b)=>a.id.localeCompare(b.id)||this.balls.indexOf(a.ball)-this.balls.indexOf(b.ball))){
    if(hitIds.has(hit.id))continue;
    hitIds.add(hit.id);
    const node=this.session.targets.find(t=>t.id===hit.id);
    this.session.damage(hit.id,1,hit.id===this.layout.key&&this.layout.kinds.includes('energy')?radius*1.5:radius);
    if(node&&hit.id===this.layout.key&&!this.splitTriggered&&this.layout.kinds.includes('split')){
     this.splitTriggered=true;
     const vx=hit.ball.body.linearVelocity.x,vy=hit.ball.body.linearVelocity.y,a=Math.atan2(vy,vx),speed=Math.min(20,Math.max(9,Math.hypot(vx,vy)));
     const x=hit.ball.node.position.x,y=hit.ball.node.position.y;
     if(this.onMechanism){this.onMechanism({kind:'split',x,y,angle:a});}
     for(const offset of [-.48,.48]){
      const angle=a+offset,px=Math.max(BALL+2,Math.min(FIELD_SIZE-BALL-2,x+Math.cos(angle)*35)),py=Math.max(BALL+2,Math.min(FIELD_SIZE-BALL-2,y+Math.sin(angle)*35));
      this.ball(px,py,angle,speed);
     }
    }
   }
   for(const id of [...this.impacts].sort()){
    if(this.onMechanism){const t=this.session.targets.find(item=>item.id===id);if(t){this.onMechanism({kind:'land',id,x:t.x*UNIT,y:t.y*UNIT});}}
    this.session.damage(id,2,radius);
   }
   this.impacts.clear();
   const moving=this.balls.some(b=>b.body.linearVelocity.length()>0.45)||Array.from(this.targets.values()).some(n=>{const body=n.getComponent(RigidBody2D);return !!body&&body.type===ERigidBody2DType.Dynamic&&body.linearVelocity.length()>.45;});
   this.session.step(moving,radius);
   this.removeDead();this.updateMechanisms(false);
   for(const b of this.balls){
    b.trail.push({x:b.node.position.x,y:b.node.position.y});if(b.trail.length>12)b.trail.shift();
   }
   this.onFrame(DT);
  }
  if(this.session.phase!=='flight')this.clearBalls();
 }
 private clearBalls(){for(const b of this.balls){b.node.active=false;b.node.destroy();}this.balls=[];this.contacts=[];this.impacts.clear();}
 destroy(){this.onMechanism=undefined;this.clearBalls();this.root.active=false;this.root.destroy();}
}
