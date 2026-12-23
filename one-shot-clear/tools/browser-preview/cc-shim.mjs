// Development-only adapter. The actual game uses Cocos Creator's 'cc' module.
// Physics uses the exact @cocos/box2d 1.0.1 dependency of Cocos 3.8.5.
const raw=globalThis.box2d;
if(!raw)throw Error('Box2D not loaded');
const b2=Object.fromEntries(Object.keys(raw).filter(k=>!k.includes('b2_')).map(k=>[k.replace('b2',''),raw[k]]));
export class Vec2{constructor(x=0,y=0){this.x=x;this.y=y;}length(){return Math.hypot(this.x,this.y)}}
export class Vec3 extends Vec2{constructor(x=0,y=0,z=0){super(x,y);this.z=z}}
export class Size{constructor(width=0,height=0){this.width=width;this.height=height}}
export class Color{constructor(r=255,g=255,b=255,a=255){Object.assign(this,{r,g,b,a})}css(){return 'rgba('+this.r+','+this.g+','+this.b+','+this.a/255+')'}}
export class Component{}
export const _decorator={ccclass:()=>x=>x};
export const Layers={Enum:{UI_2D:33554432}};
export const ResolutionPolicy={SHOW_ALL:3};
export const view={setDesignResolutionSize(){}};
export const sys={localStorage:globalThis.localStorage||{getItem(){return null},setItem(){}}};
function eventHub(){
 const types=new Map();
 return {
  on(type,fn,ctx){const list=types.get(type)||[];if(!list.some(x=>x.fn===fn&&x.ctx===ctx))list.push({fn,ctx});types.set(type,list);},
  off(type,fn,ctx){if(!fn){types.delete(type);return;}types.set(type,(types.get(type)||[]).filter(x=>x.fn!==fn||x.ctx!==ctx));},
  emit(type,e){for(const {fn,ctx} of [...types.get(type)||[]])fn.call(ctx,e);}
 };
}
export const Input={EventType:{TOUCH_START:'touch-start',TOUCH_MOVE:'touch-move',TOUCH_END:'touch-end',TOUCH_CANCEL:'touch-cancel',MOUSE_DOWN:'mouse-down',MOUSE_MOVE:'mouse-move',MOUSE_UP:'mouse-up'}};
export const input=eventHub();
export const Game={EVENT_HIDE:'hide'};
export const game=eventHub();
if(typeof document!=='undefined')document.addEventListener('visibilitychange',()=>{if(document.hidden)game.emit(Game.EVENT_HIDE);});
export class Node{
 static EventType={TOUCH_START:'start',TOUCH_MOVE:'move',TOUCH_END:'end',TOUCH_CANCEL:'cancel'};
 constructor(name='Node'){this.name=name;this.children=[];this.components=[];this.handlers={};this.position=new Vec3();this.scale=new Vec3(1,1,1);this._active=true;this.angle=0;this.parent=null;}
 get active(){return this._active;}
 set active(v){if(this._active===v)return;this._active=v;if(v)physics.activate(this);else physics.deactivate(this);}
 addChild(n){this.children.push(n);n.parent=this;}
 addComponent(T){const c=new T();c.node=this;this.components.push(c);return c;}
 getComponent(T){return this.components.find(c=>c instanceof T)||null;}
 setPosition(x,y,z=0){this.position=x instanceof Vec3?x:new Vec3(x,y,z);const body=this.getComponent(RigidBody2D);if(body?._body)body._body.SetTransformVec(new b2.Vec2(this.position.x/32,this.position.y/32),this.angle*Math.PI/180);}
 setScale(x,y,z){this.scale=new Vec3(x,y,z);}
 on(type,fn,ctx){(this.handlers[type]??=[]).push(e=>fn.call(ctx||this,e));}
 fire(type,e){for(const fn of this.handlers[type]||[])fn(e);}
 worldPosition(){let x=this.position.x,y=this.position.y;for(let p=this.parent;p;p=p.parent){x+=p.position.x;y+=p.position.y;}return new Vec3(x,y,0);}
 destroy(){this.active=false;for(const child of [...this.children])child.destroy();if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);this.parent=null;}
}
export class UITransform extends Component{constructor(){super();this.width=1;this.height=1;this.ax=.5;this.ay=.5;}setContentSize(w,h){this.width=w;this.height=h;}setAnchorPoint(x,y){this.ax=x;this.ay=y;}convertToNodeSpaceAR(v){const p=this.node.worldPosition();return new Vec3(v.x-p.x,v.y-p.y,0);}}
export class Graphics extends Component{
 constructor(){super();this.fillColor=new Color();this.strokeColor=new Color();this.lineWidth=1;this.path=[];this.ops=[];}
 clear(){this.path=[];this.ops=[];}
 circle(x,y,r){this.path.push(['moveTo',x+r,y],['arc',x,y,r,0,Math.PI*2]);}
 rect(...a){this.path.push(['rect',...a])}
 roundRect(...a){this.path.push(['roundRect',...a]);}
 moveTo(...a){this.path.push(['moveTo',...a]);}
 lineTo(...a){this.path.push(['lineTo',...a]);}
 close(){this.path.push(['closePath']);}
 fill(){this.ops.push({type:'fill',path:this.path,color:this.fillColor.css()});this.path=[]}
 stroke(){this.ops.push({type:'stroke',path:this.path,color:this.strokeColor.css(),width:this.lineWidth});this.path=[]}
 draw(ctx){for(const o of this.ops){ctx.beginPath();for(const [m,...v] of o.path)ctx[m](...v);if(o.type==='fill'){ctx.fillStyle=o.color;ctx.fill()}else{ctx.strokeStyle=o.color;ctx.lineWidth=o.width;ctx.stroke()}}}
}
export class Label extends Component{static Overflow={CLAMP:1};constructor(){super();this.string='';this.fontSize=26;this.color=new Color();this.lineHeight=32;}
 draw(ctx){const u=this.node.getComponent(UITransform);ctx.save();ctx.scale(1,-1);ctx.fillStyle=this.color.css();ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=(this.isBold?'700 ':'400 ')+this.fontSize+'px "Noto Sans CJK SC",sans-serif';const lines=[];for(const line of String(this.string).split('\n')){let s='';for(const ch of line){if(ctx.measureText(s+ch).width>u.width&&s){lines.push(s);s=ch;}else s+=ch;}lines.push(s);}
 const y=-(lines.length-1)*this.lineHeight/2;for(let i=0;i<lines.length;i++){if(Math.abs(y+i*this.lineHeight)<u.height/2)ctx.fillText(lines[i],0,y+i*this.lineHeight);}ctx.restore();}
}
export class UIOpacity extends Component{}
export class AudioClip{}
export class AudioSource extends Component{playOneShot(clip,vol){if(typeof Audio==='undefined'||!clip?.url)return;const a=new Audio(clip.url);a.volume=vol;a.play().catch(()=>{});}}
export class JsonAsset{}
export const resources={load(path,T,cb){
 if(T===JsonAsset){fetch('/assets/resources/'+path+'.json').then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(json=>cb(null,{json}),e=>cb(e));}
 else if(T===AudioClip)queueMicrotask(()=>cb(null,{url:'/assets/resources/'+path+'.wav'}));else cb(Error('unknown resource'));
}};
export function tween(node){let delay=0,ms=0,props=null,callback=()=>{};const chain={delay(s){delay=s*1000;return chain},to(s,p){ms=s*1000;props=p;return chain},call(f){callback=f;return chain},start(){setTimeout(()=>{const at=performance.now(),p0={...node.position},s0={...node.scale};const step=now=>{if(!node.parent)return;const k=Math.min(1,(now-at)/ms);if(props?.position)node.position=new Vec3(p0.x+(props.position.x-p0.x)*k,p0.y+(props.position.y-p0.y)*k,0);if(props?.scale)node.scale=new Vec3(s0.x+(props.scale.x-s0.x)*k,s0.y+(props.scale.y-s0.y)*k,1);if(k<1)requestAnimationFrame(step);else callback()};requestAnimationFrame(step)},delay);return chain}};return chain;}
export const ERigidBody2DType={Static:0,Kinematic:1,Dynamic:2};
export const Contact2DType={BEGIN_CONTACT:'begin'};
export class RigidBody2D extends Component{
 constructor(){super();this._type=0;this.gravityScale=0;this.fixedRotation=true;this.allowSleep=true;this.linearDamping=0;this.angularDamping=0;this.awakeOnLoad=true;this.bullet=false;this._body=null;}
 get type(){return this._type}set type(v){this._type=v;this._body?.SetType(v);}
 get linearVelocity(){const v=this._body?.GetLinearVelocity();return new Vec2(v?.x||0,v?.y||0)}
 set linearVelocity(v){this._body?.SetLinearVelocity(new b2.Vec2(v.x,v.y));}
 // Creator 3.8.5 exposes angular velocity in rad/s (Node.angle, by contrast, is degrees).
 get angularVelocity(){return this._body?.GetAngularVelocity()||0;}
 set angularVelocity(v){this._body?.SetAngularVelocity(v);}
 isAwake(){return !!this._body?.IsAwake();}
 sleep(){this._body?.SetAwake(false);}
 wakeUp(){this._body?.SetAwake(true);}
 getMass(){return this._body?.GetMass()||0;}
}
class Collider extends Component{constructor(){super();this.radius=1;this.size=new Size(1,1);this.restitution=0;this.friction=0;this.density=0;this.handlers={};}on(e,f){this.handlers[e]=f;}}
export class CircleCollider2D extends Collider{}
export class BoxCollider2D extends Collider{}
let world=new b2.World(new b2.Vec2(0,0));
const bodyNodes=new Map();
const fixtureMap=new Map();
const contact=new b2.ContactListener();
contact.BeginContact=c=>{const a=fixtureMap.get(c.GetFixtureA()),b=fixtureMap.get(c.GetFixtureB());if(a&&b){a.handlers.begin?.(a,b);b.handlers.begin?.(b,a);}};
world.SetContactListener(contact);
export function resetTestPhysics(){if(bodyNodes.size)throw Error('previous test bodies still alive');fixtureMap.clear();world=new b2.World(new b2.Vec2(0,0));world.SetContactListener(contact);}
const physics={
 enable:true,autoSimulation:false,fixedTimeStep:1/60,
 set gravity(v){world.SetGravity(new b2.Vec2(v.x/32,v.y/32));},
 physicsWorld:{
  syncSceneToPhysics(){},
  syncPhysicsToScene(){for(const [node,rb] of bodyNodes){const p=rb._body.GetPosition();node.position=new Vec3(p.x*32,p.y*32,0);node.angle=rb._body.GetAngle()*180/Math.PI;}}
 },
 activate(n){const rb=n.getComponent(RigidBody2D);if(!rb||rb._body)return;const bodyDef=new b2.BodyDef();Object.assign(bodyDef,{type:rb.type,position:new b2.Vec2(n.position.x/32,n.position.y/32),angle:n.angle*Math.PI/180,gravityScale:rb.gravityScale,fixedRotation:rb.fixedRotation,allowSleep:rb.allowSleep,linearDamping:rb.linearDamping,angularDamping:rb.angularDamping,awake:rb.awakeOnLoad,bullet:rb.bullet});
 const body=world.CreateBody(bodyDef);rb._body=body;bodyNodes.set(n,rb);
 for(const c of n.components.filter(c=>c instanceof Collider)){let shape;if(c instanceof CircleCollider2D){shape=new b2.CircleShape();shape.m_radius=c.radius/32}else{shape=new b2.PolygonShape();shape.SetAsBox(c.size.width/64,c.size.height/64);}
 const def=new b2.FixtureDef();Object.assign(def,{shape,density:c.density,friction:c.friction,restitution:c.restitution});const fixture=body.CreateFixture(def);fixtureMap.set(fixture,c);c._fixture=fixture;}
 },
 deactivate(n){const rb=bodyNodes.get(n);if(rb){for(const c of n.components.filter(c=>c instanceof Collider))fixtureMap.delete(c._fixture);world.DestroyBody(rb._body);rb._body=null;bodyNodes.delete(n);}},
 step(dt){for(const rb of bodyNodes.values()){const b=rb._body;b.SetGravityScale(rb.gravityScale);b.SetLinearDamping(rb.linearDamping);b.SetAngularDamping(rb.angularDamping);b.SetSleepingAllowed(rb.allowSleep);}world.Step(dt,10,10);}
};
export const PhysicsSystem2D={instance:physics,PHYSICS_BOX2D:true,PHYSICS_BOX2D_WASM:false};

export function drawTree(ctx,node){if(!node.active)return;ctx.save();ctx.translate(node.position.x,node.position.y);ctx.scale(node.scale.x,node.scale.y);
 for(const c of node.components)c.draw?.(ctx);for(const child of node.children)drawTree(ctx,child);ctx.restore();}
function contains(node,x,y){
 const tf=node.getComponent(UITransform);if(!tf||!node.active)return false;
 const p=node.worldPosition(),dx=x-p.x,dy=y-p.y;
 return dx>=-tf.width*tf.ax&&dx<=tf.width*(1-tf.ax)&&dy>=-tf.height*tf.ay&&dy<=tf.height*(1-tf.ay);
}
function pick(node,x,y){if(!node.active)return null;for(const child of [...node.children].reverse()){const n=pick(child,x,y);if(n)return n;}
 return node.handlers.start&&contains(node,x,y)?node:null;
}
export function bindInput(canvas,root){
 const active=new Map(),t=Input.EventType;
 const pos=e=>{const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)*720/r.width-360,y:640-(e.clientY-r.top)*1280/r.height};};
 const event=(s,p,button)=>({getID:()=>s.mouse?0:s.id,getButton:()=>button,getUILocation:()=>new Vec2(p.x,p.y),propagationStopped:false});
 function start(e){
  const p=pos(e),s={id:e.pointerId,mouse:e.pointerType==='mouse',target:pick(root,p.x,p.y),p};
  active.set(s.id,s);canvas.setPointerCapture?.(s.id);
  const ev=event(s,p,e.button);
  if(s.target){s.target.fire('start',ev);}else{input.emit(t.TOUCH_START,ev);}
  // Cocos 3.8.5 dispatches its synthetic touch (ID 0) before the original desktop mouse event.
  if(s.mouse){input.emit(t.MOUSE_DOWN,ev);}
 }
 function send(e,phase){
  const s=active.get(e.pointerId);if(!s)return;
  if(Number.isFinite(e.clientX)&&Number.isFinite(e.clientY))s.p=pos(e);
  const {p,target}=s,ev=event(s,p,e.button??0);
  if(phase!=='move')active.delete(s.id);
  if(target){
   // A UI node claims the press, and node.END is only emitted while still over that node.
   const nodePhase=phase==='end'&&!contains(target,p.x,p.y)?'cancel':phase;
   if(target.active)target.fire(nodePhase,ev);
  }else{input.emit(phase==='move'?t.TOUCH_MOVE:phase==='end'?t.TOUCH_END:t.TOUCH_CANCEL,ev);}
  if(s.mouse&&phase!=='cancel')input.emit(phase==='move'?t.MOUSE_MOVE:t.MOUSE_UP,ev);
 }
 const move=e=>send(e,'move'),up=e=>send(e,'end'),cancel=e=>send(e,'cancel');
 const abandon=()=>{for(const id of [...active.keys()])cancel({pointerId:id});};
 const events=[['pointerdown',start],['pointermove',move],['pointerup',up],['pointercancel',cancel],['lostpointercapture',cancel]];
 for(const [type,fn] of events)canvas.addEventListener(type,fn);
 globalThis.window?.addEventListener?.('blur',abandon);
 return ()=>{abandon();for(const [type,fn] of events)canvas.removeEventListener(type,fn);globalThis.window?.removeEventListener?.('blur',abandon);};
}
