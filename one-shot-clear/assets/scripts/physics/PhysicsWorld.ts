import {BoxCollider2D, CircleCollider2D, Contact2DType, ERigidBody2DType, Layers, Node, PhysicsSystem2D, RigidBody2D, Size, Vec2} from 'cc';
import {GameSession, TargetState} from '../model/GameSession';

export const FIELD_SIZE=600;
const UNIT=FIELD_SIZE/100, RADIUS=4*UNIT, BALL=2.3*UNIT;
const DT=1/60;
export const PHYSICS_VERSION='cocos-3.8.5-box2d-vertical-v1';
export type Shot={angle:number;speed:number};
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
 constructor(parent:Node,readonly session:GameSession, private onFrame:(dt:number)=>void){
  if(!PhysicsSystem2D.PHYSICS_BOX2D&&!PhysicsSystem2D.PHYSICS_BOX2D_WASM) throw Error('请在 Cocos 工程设置中启用 Box2D 2D 物理模块');
  this.physics.enable=true;this.physics.autoSimulation=false;this.physics.fixedTimeStep=DT;this.physics.gravity=new Vec2(0,0);
  this.root=new Node('Box2D-'+session.level.id); parent.addChild(this.root);
  this.root.layer=Layers.Enum.UI_2D;
  for(const [x,y,w,h] of [[-6,300,12,624],[606,300,12,624],[300,606,624,12],[300,-6,624,12]])this.wall(x,y,w,h);
  this.restoreTargets();
 }
 private body(x:number,y:number,type:ERigidBody2DType){
  const n=new Node();n.active=false;this.root.addChild(n);n.layer=Layers.Enum.UI_2D;n.setPosition(x,y,0);
  const r=n.addComponent(RigidBody2D);r.type=type;r.enabledContactListener=true;r.gravityScale=0;r.fixedRotation=true;
  return {n,r};
 }
 private wall(x:number,y:number,w:number,h:number){
  const {n}=this.body(x,y,ERigidBody2DType.Static);
  const c=n.addComponent(BoxCollider2D);c.size=new Size(w,h);c.restitution=0.91;c.friction=0;n.active=true;
 }
 private makeTarget(t:TargetState){
  const {n}=this.body(t.x*UNIT,t.y*UNIT,ERigidBody2DType.Static);
  const c=n.addComponent(CircleCollider2D);c.radius=RADIUS;c.restitution=0.84;c.friction=0;
  this.targets.set(t.id,n);this.targetCollider.set(c,t.id);n.active=true;
 }
 restoreTargets(){
  for(const n of this.targets.values()){n.active=false;n.destroy();}
  this.targets.clear();this.targetCollider.clear();
  for(const t of this.session.targets)if(t.hp>0)this.makeTarget(t);
 }
 private ball(x:number,y:number,angle:number,speed:number){
  const {n,r}=this.body(x,y,ERigidBody2DType.Dynamic);
  r.bullet=true;r.linearDamping=0.48;r.allowSleep=false;
  const c=n.addComponent(CircleCollider2D);c.radius=BALL;c.restitution=0.92;c.friction=0;c.density=1;
  const ball:Ball={node:n,body:r,trail:[]};
  c.on(Contact2DType.BEGIN_CONTACT,(_self:CircleCollider2D,other:CircleCollider2D)=>{
   const id=this.targetCollider.get(other);
   if(id)this.contacts.push({id,ball});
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
 get projectiles(){return this.balls.map(b=>({x:b.node.position.x,y:b.node.position.y,trail:b.trail}));}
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
   this.physics.physicsWorld.syncSceneToPhysics();
   this.physics.step(DT);
   this.physics.physicsWorld.syncPhysicsToScene();
   const hitIds=new Set<string>();
   const radius=15.6*(this.power?1.25:1);
   for(const hit of this.contacts.splice(0)){
    if(hitIds.has(hit.id))continue;
    hitIds.add(hit.id);this.session.damage(hit.id,1,radius);
   }
   const moving=this.balls.some(b=>b.body.linearVelocity.length()>0.45);
   this.session.step(moving,radius);
   this.removeDead();
   for(const b of this.balls){
    b.trail.push({x:b.node.position.x,y:b.node.position.y});if(b.trail.length>12)b.trail.shift();
   }
   this.onFrame(DT);
  }
  if(this.session.phase!=='flight')this.clearBalls();
 }
 private clearBalls(){for(const b of this.balls){b.node.active=false;b.node.destroy();}this.balls=[];this.contacts=[];}
 destroy(){this.clearBalls();this.root.active=false;this.root.destroy();}
}
