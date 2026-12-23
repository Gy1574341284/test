// npm deps: @cocos/box2d 1.0.1 and TypeScript; no engine build, device, game account or ads needed.
import assert from 'node:assert/strict';
import {scene,levelsModule,settle,replay} from './tower-fixture.mjs';
const {getTowerLevel}=levelsModule,cases=[];
const part=(id,x,b,w,h,kind='block',goal=false,hp=1,material='wood',fixed=false)=>({
 id,x,y:b+h/2,w,h,kind,material,goal,hp,color:'黄',fixed
});
const far=part('far',555,0,20,20,'core',true,10,'metal');
const plan=(pieces,extra={})=>({id:1,name:'物理试台',mission:'击落目标',launcher:{x:65,y:64},ammo:3,theme:'toy',recommended:'',pieces,...extra});
const miss={angle:2.95,speed:25},low={angle:.17,speed:25};
const shots=()=>plan([part('pad1',220,0,86,45,'foundation',false,9,'wood',true),part('g1',220,45,32,40,'core',true,1,'ice'),
 part('pad2',448,0,75,227,'foundation',false,9,'wood',true),part('g2',448,227,33,29,'core',true,1,'glass')]);
function test(name,fn){fn();cases.push(name);console.log('PASS',name);}
function use(level,fn){const ctx=scene(level);try{return fn(ctx);}finally{ctx.w.destroy();}}
function frames(w,n){for(let i=0;i<n;i++){w.update(1/60);}}
const read=p=>[p.id,p.x,p.y,p.angle,p.vx,p.vy,p.hp,p.fallen,p.broken];
const near=(a,b,tol=.01)=>Math.abs(a-b)<=tol;

test('ten different structures remain intact at rest and do not score after an off-target shot',()=>{
 for(let id=1;id<=10;id++){
  use(getTowerLevel(id),({s,w})=>{
   const arr=w.pieces.map(read),before=s.remaining;frames(w,90);
   assert.deepEqual(w.pieces.map(read),arr);assert(w.ready);assert(w.fire(miss));
   settle({s,w});assert.equal(s.remaining,before);assert.equal(s.combo,0);assert.equal(s.reactions.size,0);
   for(const p of w.pieces.filter(p=>p.goal)){
    const start=arr.find(q=>q[0]===p.id);assert(Math.hypot(p.x-start[1],p.y-start[2])<12,'isolated untouched goal wandered: '+p.id);
   }
  });
 }
});

test('planning and input: actual authored muzzle, ballistic aim aid, fail-safe invalid input, pause freezes all motion',()=>{
 use(shots(),({s,w})=>{
  const shot={angle:.48,speed:20},origin=w.plan.launcher,long=w.aimPath(shot,1.2),short=w.aimPath(shot,.3);
  assert(!w.fire({angle:NaN,speed:15}));assert(!w.fire({angle:.3,speed:-1}));assert.equal(s.ammo,3);
  assert(s.use('aim'));assert(long.length>short.length);assert.deepEqual(short[0],origin);assert(w.fire(shot));
  assert(near(w.projectiles[0].x,origin.x)&&near(w.projectiles[0].y,origin.y));assert(!w.fire(shot));
  frames(w,6);const b=w.projectiles[0];assert(near(short[2].x,b.x,.12)&&near(short[2].y,b.y,.12));
  s.pause();const key=[s.tick,b.x,b.y,...w.pieces.map(p=>p.angle)];frames(w,15);
  assert.deepEqual([s.tick,w.projectiles[0].x,w.projectiles[0].y,...w.pieces.map(p=>p.angle)],key);
  s.resume();frames(w,2);assert(w.projectiles[0].x>b.x);assert.equal(s.ammo,2);
 });
});

test('one targeted popper removes its fixture; real load topples, rotates and keeps falling through the victory beat',()=>{
 use(getTowerLevel(1),({s,w})=>{
  const start=new Map(w.pieces.map(p=>[p.id,read(p)])),events=[],goals=[];
  w.onImpact=e=>events.push({...e,at:s.tick});
  s.onHit=(t,dead)=>{
   const p=w.pieces.find(p=>p.id===t.id);assert(p);assert(near(t.x*6,p.x)&&near(t.y*6,p.y));
   if(dead){assert(p.fallen||p.broken,'goal pose must already describe why it scored');goals.push(t.id);}
  };
  assert(w.fire(low));settle({s,w});assert.equal(s.phase,'won');assert.equal(w.settling,true);
  assert(events.some(e=>e.kind==='bomb'&&e.dead));assert.equal(new Set(goals).size,goals.length);assert.equal(goals.length,3);
  assert.equal(s.reactions.size,0);assert(w.pieces.some(p=>p.goal&&p.fallen&&!p.broken));
  const points=w.pieces.map(read);frames(w,100);assert(!w.settling);
  assert(w.pieces.some((p,j)=>!p.broken&&p.fallen&&Math.abs(p.angle-start.get(p.id)[3])>20&&Math.hypot(p.x-points[j][1],p.y-points[j][2])>16));
  assert(w.pieces.filter(p=>!p.broken).every(p=>Number.isFinite(p.x)&&Number.isFinite(p.angle)));
 });
});

test('same authored shot is reproducible at 30 and 60 Hz, including terminal intact/broken poses',()=>{
 const a=replay(getTowerLevel(1),[low],30),b=replay(getTowerLevel(1),[low],60);
 assert.deepEqual(a,b);assert.equal(a.phase,'won');
});

test('separate toy piles do not take proximity damage; missed shots can lose, revive or replay without a reward SDK',()=>{
 const l=shots();use(l,({s,w})=>{
  assert(w.fire(low));settle({s,w});assert.equal(s.phase,'ready');assert.equal(s.remaining,1);
  assert.deepEqual(s.targets.map(t=>t.hp),[0,1]);assert(!w.pieces.find(p=>p.id==='g2').fallen);
  assert(w.fire(miss));settle({s,w});assert(w.fire(miss));settle({s,w});
  assert.equal(s.phase,'lost');assert.equal(s.remaining,1);assert.equal(s.ammo,0);assert(!w.fire(low));assert(s.revive());
  assert.equal(s.ammo,2);assert(!s.revive());assert(w.ready);
 });
 use(l,({s,w})=>{assert.equal(s.phase,'ready');assert.equal(s.ammo,3);assert(w.pieces.every(p=>!p.broken&&!p.fallen));});
});

test('undo restores the last actual wreckage, hit points, intact angle and velocity, not just the initial plan',()=>{
 const l=plan([far,part('mov',237,0,52,122,'weight',false,8,'metal')],{ammo:4});
 use(l,({s,w})=>{
  assert(w.fire({angle:.19,speed:23}));settle({s,w});assert.equal(s.phase,'ready');
  const seen=w.pieces.find(p=>p.id==='mov');assert(seen.fallen&&!seen.broken&&Math.abs(seen.angle)>50);
  const saved=w.pieces.map(p=>[...read(p)]),targets=s.targets.map(t=>({...t})),tick=s.tick,ammo=s.ammo;
  assert(w.fire(miss));settle({s,w});assert(s.use('undo'));w.restoreTargets();
  assert.equal(tick,s.tick);assert.equal(ammo,s.ammo);assert.deepEqual(s.targets,targets);
  for(let j=0;j<saved.length;j++){
   const now=read(w.pieces[j]),old=saved[j];assert.deepEqual(now.slice(6),old.slice(6));
   for(let k=1;k<=5;k++){assert(near(now[k],old[k],1e-5),'pose '+saved[j][0]+': '+k);}
  }
  assert(!s.use('undo'));assert(w.fire(miss));
 });
 use(shots(),({s,w})=>{
  w.fire(low);settle({s,w});assert(w.pieces.find(p=>p.id==='g1').broken);w.fire(miss);settle({s,w});
  assert(s.use('undo'));w.restoreTargets();assert(w.pieces.find(p=>p.id==='g1').broken);assert.equal(s.remaining,1);
 });
});

test('heavy ball transfers more momentum to a real weight and bouncy ball rebounds farther from a real wall',()=>{
 const lightWall=plan([far,part('wall',235,0,18,170,'foundation',false,9,'wood',true)]),weight=plan([far,part('mov',237,0,52,122,'weight',false,8,'metal')]);
 const measured=(l,style,kind)=>use(l,({w})=>{assert(w.fire({angle:.19,speed:23,style}));frames(w,26);
  return kind==='ball'?w.projectiles[0].x:w.pieces.find(p=>p.id==='mov').x;});
 const a=measured(lightWall,'standard','ball'),b=measured(lightWall,'heavy','ball'),c=measured(lightWall,'bounce','ball');
 assert(c+30<a&&a+15<b);assert(measured(weight,'heavy','piece')>measured(weight,'standard','piece')+6);
});

test('power causes genuine fracture, split creates three independent fixtures, and an extra round really is playable',()=>{
 const l=plan([far,part('arm',237,0,30,170,'support',false,3,'metal')]);
 for(const power of [false,true]){
  use(l,({s,w})=>{if(power){assert(s.use('power'));}w.fire({angle:.19,speed:23});frames(w,24);
   const p=w.pieces.find(p=>p.id==='arm');assert.equal(p.broken,power);assert.equal(p.hp,power?0:2);});
 }
 use(l,({s,w})=>{assert(s.use('split'));assert(s.use('ammo'));assert.equal(s.ammo,4);
  assert(w.fire({angle:.47,speed:23}));assert.equal(w.projectiles.length,3);frames(w,7);
  assert.equal(new Set(w.projectiles.map(p=>Math.round(p.y))).size,3);assert.equal(s.ammo,3);});
});

test('magnet bends a nearby shot; freeze disables that pull; a spring and a reflector change a contact rather than merely playing an effect',()=>{
 const shot={angle:.21,speed:20};
 const field=(k,freeze=false)=>use(plan([far,part('field',215,128,24,24,k,false,4,'metal',true)]),({s,w})=>{
  if(freeze){assert(s.use('freeze'));}w.fire(shot);frames(w,26);return w.projectiles[0].y;
 });
 const absent=field('block'),active=field('magnet'),frozen=field('magnet',true);
 assert(active>absent+12);assert(near(absent,frozen));
 const bounce=(kind)=>use(plan([far,part('pad',235,0,18,170,kind,false,99,'metal',true)]),({w})=>{
  const e=[];w.onImpact=v=>e.push(v.kind);w.fire({angle:.19,speed:14});frames(w,35);
  const p=w.projectiles[0];return {x:p.x,y:p.y,e};
 });
 const ref=bounce('reflector'),spr=bounce('spring'),wall=bounce('foundation');
 assert(wall.e.includes('foundation'));assert(ref.e.includes('reflector')&&ref.x<wall.x-18);assert(spr.e.includes('spring')&&spr.y>ref.y+7);
});

test('two contacting poppers ignite in sequence; unrelated targets outside the blast stay live',()=>{
 const l=plan([far,part('a',220,0,32,90,'bomb',false,1,'glass'),part('b',307,0,32,90,'bomb',false,1,'glass'),
  part('outside',480,0,24,60,'weight',false,8,'metal')]);use(l,({s,w})=>{
   const pops=[];w.onImpact=e=>{if(e.kind==='bomb'&&e.dead){pops.push([e.id,s.tick]);}};
   w.fire({angle:.17,speed:23});settle({s,w});assert.deepEqual(pops.map(a=>a[0]),['a','b']);assert(pops[1][1]>pops[0][1]);
   assert.equal(s.remaining,1);assert.equal(w.pieces.find(p=>p.id==='far').hp,10);
  });
});
console.log(cases.length+' tower physics groups passed (official Box2D JS adapter, not a device certification).');
