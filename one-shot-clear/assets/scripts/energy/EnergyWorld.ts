import {ENERGY_WIDTH as W,ENERGY_HEIGHT as H} from './EnergyTypes';
import type {EnergyBody,EnergyEvent,EnergyFusion,EnergyKind,EnergyLevel,EnergyObjectiveStatus,EnergyPhase,EnergyPoint,EnergyPreview,EnergyProp,EnergyWall} from './EnergyTypes';

type Mark={node:EnergyBody;at:number;p:EnergyPoint};
type Trace=EnergyPreview&{marks:Mark[]};
type Timed={at:number;seq:number;fn:()=>void};
type Offset={x:number;y:number;fromX:number;fromY:number;toX:number;toY:number;age:number;duration:number};
const EPS=1e-6,MAX_POINTS=2048,MAX_QUEUE=768,MAX_EVENTS=512,STEP=1/60;
const spectrum:readonly EnergyKind[]=['red','blue','yellow','green','purple'];
const recipes:ReadonlyArray<readonly [EnergyKind,EnergyKind,EnergyFusion]>=
 [['red','yellow','thunder'],['blue','green','vortex'],['purple','red','nova'],['blue','purple','echo']];
const fusionReach:Record<EnergyFusion,number>={thunder:210,vortex:202,nova:210,echo:96,rainbow:940};
const fusionTint:Record<EnergyFusion,EnergyKind>={thunder:'yellow',vortex:'green',nova:'red',echo:'purple',rainbow:'rainbow'};
const propNames:readonly EnergyProp[]=['magnet','rainbow','mirror','super','freeze','pierce','ammo'];
const dist=(a:EnergyPoint,b:EnergyPoint)=>Math.hypot(a.x-b.x,a.y-b.y);
const finite=(p:EnergyPoint)=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
const inside=(p:EnergyPoint)=>p.x>=0&&p.x<=W&&p.y>=0&&p.y<=H;
const lerp=(a:EnergyPoint,b:EnergyPoint,t:number):EnergyPoint=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
const tie=(a:string,b:string)=>a<b?-1:a>b?1:0;

/** Recipes are symmetric; position, sequence and center of release still depend on the drawn direction. */
export function fusionForPair(a:EnergyKind,b:EnergyKind):EnergyFusion|undefined{
 return recipes.find(([u,v])=>(a===u&&b===v)||(a===v&&b===u))?.[2];
}
/** First intersection of the swept finger with the circular chip. Doesn't depend on touch sampling rate. */
function circleEntry(a:EnergyPoint,b:EnergyPoint,n:EnergyBody):number|null{
 const x=b.x-a.x,y=b.y-a.y,ox=a.x-n.x,oy=a.y-n.y,rr=n.radius+6;
 const c=ox*ox+oy*oy-rr*rr;
 if(c<=0){return 0;}
 const d=x*x+y*y;
 if(d<EPS){return null;}
 const dot=ox*x+oy*y,disc=dot*dot-d*c;
 if(disc<0){return null;}
 const t=(-dot-Math.sqrt(disc))/d;
 return t>=-EPS&&t<=1+EPS?clamp(t,0,1):null;
}
/** Centre-based axis-aligned dividers are solid, including their boundary. */
function wallEntry(a:EnergyPoint,b:EnergyPoint,w:EnergyWall):number|null{
 let lo=0,hi=1;
 const bounds=[[a.x,b.x-a.x,w.x-w.w/2,w.x+w.w/2],[a.y,b.y-a.y,w.y-w.h/2,w.y+w.h/2]];
 for(const [p,d,min,max] of bounds){
  if(Math.abs(d)<EPS){if(p<min||p>max){return null;}continue;}
  const e=(min-p)/d,f=(max-p)/d;
  lo=Math.max(lo,Math.min(e,f));hi=Math.min(hi,Math.max(e,f));
  if(lo>hi+EPS){return null;}
 }
 return lo;
}
function boardEnd(a:EnergyPoint,b:EnergyPoint):number{
 let t=1;
 if(b.x<0){t=Math.min(t,(0-a.x)/(b.x-a.x));}
 if(b.x>W){t=Math.min(t,(W-a.x)/(b.x-a.x));}
 if(b.y<0){t=Math.min(t,(0-a.y)/(b.y-a.y));}
 if(b.y>H){t=Math.min(t,(H-a.y)/(b.y-a.y));}
 return clamp(t,0,1);
}

/** A self-contained, fixed 60 Hz candy circuit. It consumes the actual drawn polyline.
 * No projectile, aim vector, auto-solver, storage or UI dependencies. */
export class EnergyWorld{
 readonly nodes:EnergyBody[];
 readonly walls:EnergyWall[];
 readonly totalGoals:number;
 phase:EnergyPhase='ready';
 strokes:number;combo=0;bestCombo=0;score=0;shotsUsed=0;revived=false;
 private objectiveCount=0;
 private readonly everPowered=new Set<string>();
 private readonly discoveries:EnergyFusion[]=[];
 private readonly fusionTotals:Record<EnergyFusion,number>={thunder:0,vortex:0,nova:0,echo:0,rainbow:0};
 private readonly strokeFusions=new Set<EnergyFusion>();
 private readonly strokeColors=new Set<EnergyKind>();
 private previousDirect?:EnergyBody;private lastTint?:EnergyBody;
 private readonly strokeKeys=new Set<EnergyKind>();
 private readonly portalPairs=new Map<string,EnergyBody[]>();
 private readonly usedPortals=new Set<string>();
 private readonly portalCharges=new Set<string>();
 private readonly spent=new Set<EnergyProp>();
 private readonly attachments=new Set<EnergyProp>();
 private readonly bodyHome=new Map<string,EnergyPoint>();
 private readonly offsets=new Map<string,Offset>();
 private tick=0;private motionTick=0;private freezeTicks=0;private acc=0;private serial=0;private tail=0;
 private queue:Timed[]=[];private events:EnergyEvent[]=[];
 private reserved=new Set<string>();private activated=new Set<string>();private changed=new Map<string,number>();
 private strokePath:EnergyPoint[]=[];private boost=0;private mirrored=false;
 private pending=new Set<EnergyProp>();
 constructor(readonly level:EnergyLevel){
  this.nodes=level.nodes.map(n=>{
   const hp=Math.max(1,Math.floor(n.hp??1)),body:EnergyBody={...n,radius:n.radius??(n.kind==='plain'?18:22),hp,maxHp:hp,active:true};
   this.bodyHome.set(n.id,{x:n.x,y:n.y});
   this.offsets.set(n.id,{x:0,y:0,fromX:0,fromY:0,toX:0,toY:0,age:0,duration:0});
   if(n.portal){
    if(!this.portalPairs.has(n.portal)){this.portalPairs.set(n.portal,[]);}
    this.portalPairs.get(n.portal)!.push(body);
   }
   return body;
  });
  this.walls=(level.walls||[]).map(w=>({...w}));
  this.strokes=Math.max(1,Math.floor(level.strokes));
  this.totalGoals=level.objective?Math.max(1,Math.floor(Number.isFinite(level.objective.target)?level.objective.target:1)):
   this.nodes.filter(n=>n.goal).length;
  this.placeBodies(false);
 }
 /** Each recipe is counted once per stroke; the discovery list and totals span this run (including a revive). */
 get fusionsSeen():readonly EnergyFusion[]{return this.discoveries.slice();}
 get fusionCounts():Readonly<Record<EnergyFusion,number>>{return {...this.fusionTotals};}
 private objectiveValue(){
  switch(this.level.objective?.kind){
   case 'combo':return this.bestCombo;
   case 'score':return this.score;
   case 'fusion':{
    const recipe=this.level.objective.fusion;
    return recipe?this.fusionTotals[recipe]:this.discoveries.reduce((sum,key)=>sum+this.fusionTotals[key],0);
   }
   default:return this.objectiveCount;
  }
 }
 get remaining(){return Math.max(0,this.totalGoals-this.objectiveValue());}
 get objectiveStatus():EnergyObjectiveStatus{
  const current=this.totalGoals-this.remaining;
  return {current,target:this.totalGoals,label:this.level.objective?.label||'清除目标糖印',complete:this.totalGoals>0&&current===this.totalGoals};
 }
 /** Locks open only after the key's own direct hit, never from an automatic cascade. */
 isLocked(n:{lockColor?:EnergyKind}){return !!n.lockColor&&!this.strokeKeys.has(n.lockColor);}
 get armed():readonly EnergyProp[]{return [...this.attachments];}
 get usedProps():readonly EnergyProp[]{return [...this.spent];}
 get frozen(){return this.freezeTicks>0||this.attachments.has('freeze');}
 /** Cheap, side-effect-free guard used before a synchronous inventory reservation. */
 canArm(p:EnergyProp){
  return this.phase==='ready'&&propNames.includes(p)&&!this.spent.has(p)&&this.spent.size<2;
 }
 arm(p:EnergyProp){
  if(!this.canArm(p)){return false;}
  this.spent.add(p);
  if(p==='ammo'){this.strokes++;return true;}
  this.attachments.add(p);
  return true;
 }
 /** One rescue grants one additional line, not fresh equipment. */
 revive(){
  if(this.phase!=='lost'||this.revived){return false;}
  this.revived=true;this.strokes++;this.combo=0;this.phase='ready';return true;
 }
 drainEvents(){const out=this.events;this.events=[];return out;}
 /** The returned points stop on the first forbidden separator, link cap or ink budget. */
 preview(points:readonly EnergyPoint[]):EnergyPreview{
  const {marks,...preview}=this.trace(points,this.attachments.has('pierce'),false);
  return preview;
 }
 private trace(input:readonly EnergyPoint[],hasPierce:boolean,copy:boolean):Trace{
  const result:Trace={ids:[],marks:[],length:0,valid:false,points:[],blocked:false,truncated:false,piercedWalls:[]};
  if(!input?.length||!finite(input[0])||!inside(input[0])){return result;}
  let a={...input[0]},charges=hasPierce?1:0;
  result.points.push(a);
  const seen=new Set<string>(),openWalls=new Set<string>(),guessKeys=new Set<EnergyKind>(),maxLinks=copy?3:Math.max(1,this.level.maxLinks);
  for(let i=1;i<input.length&&i<MAX_POINTS;i++){
   if(!finite(input[i])){result.truncated=true;break;}
   const raw=input[i],rawDist=dist(a,raw);
   if(rawDist<EPS){continue;}
   let limit=boardEnd(a,raw);
   limit=Math.min(limit,(this.level.maxLength-result.length)/rawDist);
   let b=lerp(a,raw,clamp(limit,0,1)),d=dist(a,b),stop=limit<1-EPS;
   if(stop){result.truncated=true;}
   if(d<EPS){break;}
   const intersects:{t:number;wall?:EnergyWall;node?:EnergyBody}[]=[];
   for(const w of this.walls){
    if(openWalls.has(w.id)){continue;}
    const t=wallEntry(a,b,w);if(t!==null){intersects.push({t,wall:w});}
   }
   for(const n of this.nodes){
    if(!n.active||seen.has(n.id)||(copy&&this.reserved.has(n.id))){continue;}
    const t=circleEntry(a,b,n);if(t!==null){intersects.push({t,node:n});}
   }
   intersects.sort((u,v)=>u.t-v.t||(u.wall?-1:0)-(v.wall?-1:0)||tie((u.wall||u.node)!.id,(v.wall||v.node)!.id));
   let cut=1;
   for(const hit of intersects){
    if(hit.wall){
     if(charges>0){charges--;openWalls.add(hit.wall.id);result.piercedWalls.push(hit.wall.id);continue;}
     cut=hit.t;result.blocked=true;stop=true;break;
    }
    const n=hit.node!;
    if(seen.size>=maxLinks){cut=hit.t;result.truncated=true;stop=true;break;}
    seen.add(n.id);result.ids.push(n.id);
    result.marks.push({node:n,at:result.length+d*hit.t,p:lerp(a,b,hit.t)});
    if(!copy&&(!n.lockColor||guessKeys.has(n.lockColor))){
     guessKeys.add(n.kind);if(n.kind==='pierce'){charges++;}
    }
   }
   if(cut<1){b=lerp(a,b,cut);d*=cut;}
   result.length+=d;
   if(d>EPS){result.points.push(b);}
   if(stop){break;}
   a=b;
  }
  if(input.length>MAX_POINTS){result.truncated=true;}
  let usable=seen.size;
  if(!copy&&result.marks.some(m=>m.node.lockColor)){
   const keys=new Set<EnergyKind>(),locked:string[]=[];
   for(const {node} of result.marks){
    if(node.lockColor&&!keys.has(node.lockColor)){locked.push(node.id);continue;}
    keys.add(node.kind);
   }
   if(locked.length){result.lockedIds=locked;usable-=locked.length;}
  }
  result.valid=usable>0&&result.length>=12-EPS&&(copy||this.phase==='ready');
  return result;
 }
 /** Invalid, cancelled or zero-length strokes spend neither ink attempts nor armed items. */
 commit(input:readonly EnergyPoint[]){
  if(this.phase!=='ready'||this.strokes<1){return false;}
  const trace=this.trace(input,this.attachments.has('pierce'),false);
  if(!trace.valid){return false;}
  this.phase='resolving';this.strokes--;this.shotsUsed++;this.combo=0;this.boost=0;this.mirrored=false;this.tail=0;
  this.strokeFusions.clear();this.strokeColors.clear();this.previousDirect=undefined;this.lastTint=undefined;
  this.strokeKeys.clear();this.usedPortals.clear();this.portalCharges.clear();
  this.reserved=new Set(trace.ids);this.activated.clear();this.changed.clear();this.strokePath=trace.points;
  this.pending=new Set(this.attachments);this.attachments.clear();
  if(this.pending.delete('freeze')){
   this.freezeTicks=Math.max(this.freezeTicks,150);this.emit({kind:'freeze',x:trace.points[0].x,y:trace.points[0].y,color:'ice',radius:106});
  }
  this.planTravel(trace);
  trace.marks.forEach((mark,index)=>{
   this.defer(1+Math.floor(mark.at/14)+index*7,()=>{
    const n=mark.node;this.reserved.delete(n.id);
    if(dist(mark.p,n)>8){this.emit({kind:'travel',x:mark.p.x,y:mark.p.y,tx:n.x,ty:n.y,id:n.id,color:n.kind});}
    this.hit(n,1,0,true);
   });
  });
  return true;
 }
 /** Keep visible bends in the actual drawn path while bounding CPU/VFX events for very dense input. */
 private planTravel(trace:Trace){
  const pts=trace.points,thin:EnergyPoint[]=[pts[0]];let last=pts[0];
  for(let i=1;i<pts.length-1;i++){
   const p=pts[i],next=pts[i+1],dx=next.x-last.x,dy=next.y-last.y;
   const cross=Math.abs((p.x-last.x)*dy-(p.y-last.y)*dx)/(Math.hypot(dx,dy)||1);
   if(dist(last,p)>=18||cross>=2){thin.push(p);last=p;}
  }
  thin.push(pts[pts.length-1]);
  let travelled=0,mark=0,lastPaint=-Infinity;
  // A dense stylus scribble may contain thousands of samples. Cosmetics must never
  // crowd the gameplay queue or steal a selected activation. Skip tiny intermediate glints.
  const spacing=trace.length/96;
  for(let i=1;i<thin.length;i++){
   const a=thin[i-1],b=thin[i],d=dist(a,b),count=Math.max(1,Math.ceil(d/35));
   for(let k=0;k<count;k++){
    const from=lerp(a,b,k/count),to=lerp(a,b,(k+1)/count),at=travelled+d*k/count;
    while(mark<trace.marks.length&&trace.marks[mark].at<=at+EPS){mark++;}
    if(at-lastPaint<spacing&&!(i===thin.length-1&&k===count-1)){continue;}
    lastPaint=at;
    const clr=trace.marks[Math.max(0,mark-1)]?.node.kind||'rainbow';
    this.defer(1+Math.floor(at/14)+mark*7,()=>this.emit({kind:'travel',x:from.x,y:from.y,tx:to.x,ty:to.y,color:clr}));
   }
   travelled+=d;
  }
 }
 private done(){return this.phase==='won'||this.phase==='lost';}
 /** Render-rate-independent simulation. A suspended view doesn't call update, hence uses no game time. */
 update(dt:number){
  if(!Number.isFinite(dt)||dt<=0||this.done()){return;}
  this.acc+=Math.min(.25,dt);
  while(this.acc+EPS>=STEP){
   this.acc=Math.max(0,this.acc-STEP);
   if(this.done()){this.acc=0;break;}
   this.tick++;
   if(!this.frozen){this.motionTick++;}
   if(this.freezeTicks>0){this.freezeTicks--;}
   this.placeBodies(true);
   if(this.phase!=='resolving'){continue;}
   while(this.queue.length&&this.queue[0].at<=this.tick){
    const task=this.queue.shift()!;task.fn();
   }
   if(this.queue.length){this.tail=0;continue;}
   if(++this.tail>=13){
    this.pending.clear();this.reserved.clear();this.strokePath=[];this.strokeKeys.clear();
    this.phase=this.totalGoals>0&&this.remaining===0?'won':this.strokes<=0?'lost':'ready';
   }
  }
 }
 private emit(e:EnergyEvent){
  if(this.events.length<MAX_EVENTS){this.events.push(e);}
  else if(e.kind==='fusion'){
   const index=this.events.findIndex(event=>event.kind==='travel'||event.kind==='spark');
   if(index>=0){this.events.splice(index,1);this.events.push(e);}
  }
 }
 private defer(delay:number,fn:()=>void){
  if(this.queue.length>=MAX_QUEUE){return;}
  const item={at:this.tick+Math.max(1,Math.round(delay)),seq:this.serial++,fn};
  // Stable ordering, including multiple core hits on the same fixed tick.
  let lo=0,hi=this.queue.length;
  while(lo<hi){const mid=(lo+hi)>>>1;if(this.queue[mid].at<=item.at){lo=mid+1;}else{hi=mid;}}
  this.queue.splice(lo,0,item);
 }
 private sees(a:EnergyPoint,b:EnergyPoint){return !this.walls.some(w=>wallEntry(a,b,w)!==null);}
 /** Physical positions, not authored start positions, are the basis of blasts and relay links. */
 private nearby(source:EnergyBody,range:number,skip?:ReadonlySet<string>){
  return this.nodes.filter(n=>n!==source&&n.active&&!this.reserved.has(n.id)&&!skip?.has(n.id)&&dist(source,n)<=range+EPS&&this.sees(source,n))
   .sort((a,b)=>dist(a,source)-dist(b,source)||tie(a.id,b.id));
 }
 /** Pending direct nodes cannot be stolen by an earlier explosion; order in the player's line is meaningful. */
 private hit(n:EnergyBody,damage:number,depth:number,direct=false){
  if(!n.active||(!direct&&this.reserved.has(n.id))||depth>5){return false;}
  if(this.isLocked(n)){
   this.emit({kind:'lock',x:n.x,y:n.y,id:n.id,color:n.lockColor,open:false,radius:n.radius});
   if(direct){this.previousDirect=undefined;this.portalCharges.delete(n.id);}
   return false;
  }
  const count=this.changed.get(n.id)||0;
  if(!direct&&count>=3){return false;}
  this.changed.set(n.id,count+1);
  if(direct&&this.portalCharges.delete(n.id)){damage++;}
  const amount=Math.min(n.hp,damage);n.hp-=amount;
  this.combo++;this.bestCombo=Math.max(this.bestCombo,this.combo);this.score+=20*amount+Math.min(12,this.combo)*5;
  this.emit({kind:'hit',x:n.x,y:n.y,color:n.kind,radius:n.radius,id:n.id});
  if(n.hp===0){
   n.active=false;
   if(n.goal){
    this.score+=70;
    const goal=this.level.objective;
    if(!goal||goal.kind==='clear'||(goal.kind==='collect'&&(!goal.color||n.kind===goal.color))
     ||(goal.kind==='rescue'&&n.kind==='ice')||(goal.kind==='layers'&&n.maxHp>1)){this.objectiveCount++;}
   }
   this.emit({kind:'clear',x:n.x,y:n.y,color:n.kind,radius:n.radius,id:n.id});
  }
  if(direct){
   if(!this.strokeKeys.has(n.kind)){
    this.strokeKeys.add(n.kind);
    for(const lock of this.nodes){
     if(lock.active&&lock.lockColor===n.kind){this.emit({kind:'lock',open:true,x:lock.x,y:lock.y,id:lock.id,color:n.kind,radius:lock.radius});}
    }
   }
   if(this.pending.delete('magnet')){this.pull(n,155,76);}
   if(this.pending.delete('rainbow')){this.bridge(n,176,1,depth);}
   if(this.pending.delete('mirror')){this.mirror(n,depth);}
   if(this.pending.delete('super')){this.burst(n,170,2,depth,'super');}
   if(this.pending.delete('pierce')){this.emit({kind:'boost',x:n.x,y:n.y,color:'pierce',id:n.id});}
  }
  if(this.activated.has(n.id)||depth>=5){return true;}
  this.activated.add(n.id);
  if(this.level.objective?.kind==='activate'&&n.goal&&(n.kind!=='plain'||n.portal)&&!this.everPowered.has(n.id)){
   this.everPowered.add(n.id);this.objectiveCount++;
  }
  if(n.portal){this.transferPortal(n,depth);}
  const boost=this.boost>0&&n.kind!=='purple'&&n.kind!=='plain';
  if(boost){this.boost--;}
  const reach=boost?1.5:1,dmg=boost?2:1;
  switch(n.kind){
   case 'red':this.burst(n,112*reach,dmg,depth,'red');break;
   case 'super':this.burst(n,170*reach,dmg+1,depth,'super');break;
   case 'blue':
    for(const other of this.nearby(n,158*reach).slice(0,2)){this.link(n,other,dmg,depth,'blue');}
    break;
   case 'yellow':this.relay(n,3,132*reach,dmg,depth,new Set([n.id]));break;
   case 'green':this.pull(n,155*reach,76*reach);break;
   case 'purple':
    this.boost=2;this.emit({kind:'boost',x:n.x,y:n.y,color:'purple',id:n.id,radius:84});break;
   case 'rainbow':this.bridge(n,176*reach,dmg,depth);break;
   case 'mirror':this.mirror(n,depth);break;
   case 'ice':
    this.freezeTicks=Math.max(this.freezeTicks,150);this.emit({kind:'freeze',x:n.x,y:n.y,color:'ice',id:n.id,radius:110});break;
   case 'pierce':this.emit({kind:'boost',x:n.x,y:n.y,color:'pierce',id:n.id,radius:52});break;
  }
  if(direct&&this.level.fusion){this.mixDirect(n);}
  return true;
 }
 /** A labelled tunnel is the one authored exception to line-of-sight. Neither end can ping-pong the circuit. */
 private transferPortal(n:EnergyBody,depth:number){
  const key=n.portal!,ends=this.portalPairs.get(key);
  if(!ends||ends.length!==2||this.usedPortals.has(key)){return;}
  const to=ends[0]===n?ends[1]:ends[0];if(!to.active){return;}
  this.usedPortals.add(key);
  this.emit({kind:'portal',x:n.x,y:n.y,tx:to.x,ty:to.y,id:to.id,color:'mirror',radius:to.radius});
  if(this.reserved.has(to.id)){this.portalCharges.add(to.id);}
  else{this.defer(4,()=>this.hit(to,1,depth+1));}
 }
 /** Only real, direct waypoints contribute recipes. Splash, echoes, portals and loose props cannot fake a blend. */
 private mixDirect(n:EnergyBody){
  const previous=this.previousDirect;this.previousDirect=n;
  if(!spectrum.includes(n.kind)){return;}
  const lastTint=this.lastTint;this.lastTint=n;
  this.strokeColors.add(n.kind);
  if(previous){const recipe=fusionForPair(previous.kind,n.kind);if(recipe){this.fuse(recipe,previous,n);}}
  if(this.strokeColors.size===spectrum.length){this.fuse('rainbow',previous||lastTint||n,n);}
 }
 private fuse(recipe:EnergyFusion,from:EnergyBody,n:EnergyBody){
  if(this.strokeFusions.has(recipe)){return;}
  this.strokeFusions.add(recipe);
  if(this.fusionTotals[recipe]++===0){this.discoveries.push(recipe);}
  const range=fusionReach[recipe],color=fusionTint[recipe];
  this.emit({kind:'fusion',fusion:recipe,x:n.x,y:n.y,tx:from.x,ty:from.y,id:n.id,color,radius:range});
  switch(recipe){
   case 'thunder':{
    // Three lightning branches each conduct a smaller discharge where the bolt actually lands.
    for(const target of this.nearby(n,range).slice(0,3)){
     this.fusionArc(n,target,range,2,0,color,()=>this.burst(target,62,1,1,'yellow',true));
    }
    break;
   }
   case 'vortex':
    // Movement takes twelve fixed ticks. Sample the gathered positions AFTER the pull settles.
    this.pull(n,range,124);
    this.defer(13,()=>this.burst(n,88,1,0,'green',true));
    break;
   case 'nova':
    this.burst(n,range,3,0,'super',true);
    break;
   case 'echo':
    this.mirror(n,0,true);
    break;
   case 'rainbow':
    // One travelling wave, not a board-clear command: covered, locked and thick chips can survive.
    for(const target of this.nearby(n,range).slice(0,80)){this.fusionArc(n,target,range,2,0,'rainbow');}
    break;
  }
 }
 /** Recheck range and separators when a moving receiver meets the delayed wave. */
 private fusionArc(n:EnergyBody,to:EnergyBody,range:number,damage:number,depth:number,color:EnergyKind,onHit?:()=>void){
  const source={x:n.x,y:n.y};this.emit({kind:'spark',x:n.x,y:n.y,tx:to.x,ty:to.y,color,id:to.id});
  this.defer(2+dist(source,to)/30,()=>{
   if(dist(source,to)<=range+EPS&&this.sees(source,to)&&this.hit(to,damage,depth+1)&&onHit){onHit();}
  });
 }
 private burst(n:EnergyBody,range:number,damage:number,depth:number,color:EnergyKind,recheck=false){
  this.emit({kind:'burst',x:n.x,y:n.y,color,radius:range,id:n.id});
  const origin={x:n.x,y:n.y};
  for(const target of this.nearby(n,range).slice(0,16)){
   this.defer(2+dist(n,target)/32,()=>{
    if(!recheck||(dist(origin,target)<=range+EPS&&this.sees(origin,target))){this.hit(target,damage,depth+1);}
   });
  }
 }
 private link(n:EnergyBody,to:EnergyBody,damage:number,depth:number,color:EnergyKind,onHit?:()=>void){
  this.emit({kind:'spark',x:n.x,y:n.y,tx:to.x,ty:to.y,color,id:to.id});
  this.defer(2+dist(n,to)/30,()=>{if(this.hit(to,damage,depth+1)&&onHit){onHit();}});
 }
 private relay(n:EnergyBody,hops:number,range:number,damage:number,depth:number,seen:Set<string>){
  if(hops<=0||depth>=5){return;}
  const next=this.nearby(n,range,seen)[0];if(!next){return;}
  seen.add(next.id);this.link(n,next,damage,depth,'yellow',()=>this.relay(next,hops-1,range,damage,depth+1,seen));
 }
 private bridge(n:EnergyBody,range:number,damage:number,depth:number){
  const kinds=new Set<EnergyKind>();
  for(const next of this.nearby(n,range)){
   if(kinds.has(next.kind)){continue;}
   kinds.add(next.kind);this.link(n,next,damage,depth,'rainbow');
   if(kinds.size>=2){break;}
  }
 }
 private mirror(n:EnergyBody,depth:number,echo=false){
  if(!echo){if(this.mirrored){return;}this.mirrored=true;}
  const trace=this.trace(this.strokePath.map(p=>({x:W-p.x,y:p.y})),false,true);
  // A mirror doesn't pick arbitrary targets: its receivers must intersect the reflected path.
  if(!trace.points.length||(echo&&!this.sees(n,trace.points[0]))){return;}
  const start=trace.points[0];this.emit({kind:'spark',x:n.x,y:n.y,tx:start.x,ty:start.y,color:'mirror',id:n.id});
  // A long scribble must not add unbounded waiting after the mirror is triggered.
  const echoDelay=(ticks:number)=>echo?Math.min(65,ticks):ticks;
  let last=start,total=0;const spacing=Math.max(12,trace.length/48);
  for(let i=1;i<trace.points.length;i++){
   const p=trace.points[i];
   if(dist(last,p)<spacing&&i+1<trace.points.length){continue;}
   const a=last,b=p;this.defer(echoDelay(2+total/25),()=>this.emit({kind:'travel',x:a.x,y:a.y,tx:b.x,ty:b.y,color:'mirror'}));
   total+=dist(a,b);last=p;
  }
  for(const mark of trace.marks){
   this.defer(echoDelay(3+mark.at/25),()=>{
    if(!this.hit(mark.node,1,depth+1)||!echo){return;}
    for(const target of this.nearby(mark.node,fusionReach.echo).slice(0,2)){
     this.fusionArc(mark.node,target,fusionReach.echo,1,depth+1,'blue');
    }
   });
  }
 }
 private pull(n:EnergyBody,range:number,reach:number){
  // A reserved core may move and subsequently discharge from its NEW location.
  const list=this.nodes.filter(p=>p!==n&&p.active&&dist(n,p)<=range&&this.sees(n,p))
   .sort((a,b)=>dist(n,a)-dist(n,b)||tie(a.id,b.id)).slice(0,9);
  for(const p of list){
   const d=dist(p,n);const step=Math.min(reach,Math.max(0,d-n.radius-p.radius-3));if(step<1){continue;}
   const o=this.offsets.get(p.id)!;
   o.fromX=o.x;o.fromY=o.y;o.toX=o.x+(n.x-p.x)*step/d;o.toY=o.y+(n.y-p.y)*step/d;o.age=0;o.duration=12;
   this.emit({kind:'pull',x:n.x,y:n.y,tx:p.x,ty:p.y,color:'green',radius:range,id:p.id});
  }
 }
 private placeBodies(advance:boolean){
  for(const n of this.nodes){
   if(!n.active){continue;}
   const home=this.bodyHome.get(n.id)!,o=this.offsets.get(n.id)!;
   if(advance&&o.age<o.duration){
    o.age++;const mix=1-(1-o.age/o.duration)*(1-o.age/o.duration);
    o.x=o.fromX+(o.toX-o.fromX)*mix;o.y=o.fromY+(o.toY-o.fromY)*mix;
   }
   const m=n.move,shift=m&&m.period>0?m.amplitude*Math.sin((this.motionTick/60/m.period)*2*Math.PI+(m.phase||0)):0;
   n.x=clamp(home.x+o.x+(m?.axis==='x'?shift:0),n.radius,W-n.radius);
   n.y=clamp(home.y+o.y+(m?.axis==='y'?shift:0),n.radius,H-n.radius);
  }
 }
}
