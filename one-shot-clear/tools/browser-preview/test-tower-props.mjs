// Actual TowerWorld and GameSession; @cocos/box2d, not hand-animated target removals.
// Run: node tools/browser-preview/test-tower-props.mjs (no build, shop or advertising SDK).
import assert from 'node:assert/strict';
import {scene,settle,levelsModule} from './tower-fixture.mjs';

const cases=[];
const part=(id,x,b,w,h,material='wood',hp=3,kind='block',fixed=false,goal=false)=>({
 id,x,y:b+h/2,w,h,material,hp,kind,fixed,goal,color:'黄'
});
// A remote, independently supported goal makes any automatic win or proximity damage observable.
const plan=(pieces,launcher={x:65,y:64})=>({
 id:1,name:'道具物理试台',mission:'不许自动清场',ammo:3,theme:'toy',recommended:'',launcher,
 pieces:[...pieces,part('far-foot',555,0,65,366,'brick',8,'foundation',true),
  part('far',555,366,26,26,'brick',7,'core',false,true)]
});
const guarded=part('stop',193,0,12,155,'metal',90,'foundation',true);
const shelf=part('shelf',210,0,155,34,'brick',90,'foundation',true);
const chip=part('chip',194,34,22,20,'metal',9);
const pierceShot={angle:.17,speed:15},magnetShot={angle:.32,speed:17},relayShot={angle:.12,speed:16};
const lightRow=plan(['wood','glass','ice','wood'].map((m,i)=>part('p'+i,150+i*51,0,16,134,m)));
const magnetRack=plan([shelf,chip,part('wood',166,34,18,20,'wood',7)]);
const pair=plan([part('A',165,0,26,116,'glass',1,'bomb'),part('stop',236,0,18,155,'metal',8,'foundation',true),
 part('B',317,0,26,116,'glass',1,'bomb')]);
const loose=plan([part('hit',157,0,20,110,'glass',1),guarded,part('bench',232,0,60,54,'brick',99,'foundation',true),
 part('receiver',219,54,17,18,'wood',5)]);
const ice=plan([part('ice',150,0,20,120,'ice',2)]);
const piece=(w,id)=>w.pieces.find(p=>p.id===id);
const read=p=>[p.id,p.x,p.y,p.angle,p.vx,p.vy,p.hp,p.broken,p.fallen];
function test(name,fn){fn();cases.push(name);console.log('PASS',name);}
function run(l,props,shot,fn){
 const {s,w}=scene(l),ev=[],hits=[];w.onPropCue=e=>ev.push({...e,t:s.shotTick});w.onImpact=e=>hits.push({...e,t:s.shotTick});
 try{
  for(const p of props){assert(s.use(p),'unavailable prop '+p);}
  assert(w.fire(shot));return fn({s,w,ev,hits});
 }finally{w.destroy();}
}
function step(w,n,fps=60){for(let i=0;i<n;i++){w.update(1/fps);}}
function intact(s,w){
 const p=piece(w,'far');assert(!p.broken&&!p.fallen);assert.equal(p.hp,7);assert.equal(s.remaining,1);
 assert.equal(s.targets[0].hp,7);assert.equal(s.reactions.size,0);
}

test('three true punctures through wood, glass and ice retain forward momentum; fourth contact is ordinary',()=>{
 const sample=props=>run(lightRow,props,pierceShot,({s,w,ev})=>{
  step(w,31);
  const x=w.projectiles[0].x,first=w.pieces.slice(0,4).map(p=>p.broken);
  assert(!w.activeEffects.pierce);step(w,11);intact(s,w);
  return {x,first,fourth:piece(w,'p3').hp,cues:ev.filter(e=>e.prop==='pierce')};
 });
 const regular=sample([]),powered=sample(['pierce']);
 assert.deepEqual(powered.first,[true,true,true,false]);assert.deepEqual(regular.first,[false,false,false,false]);
 assert(powered.x>regular.x+30);assert.equal(powered.fourth,2);assert.equal(powered.cues.length,3);
 assert(powered.cues.every((e,i)=>i===0||e.x>powered.cues[i-1].x+25&&e.t>powered.cues[i-1].t));
 run(lightRow,['split','pierce'],pierceShot,({s,w,ev})=>{
  assert.equal(w.projectiles.length,3);step(w,42);assert.equal(ev.filter(e=>e.prop==='pierce').length,3);intact(s,w);
 });
});

test('fixed wood and live metal do not consume a puncture or let the shell pass through them',()=>{
 const guard=(kind,m,fixed)=>plan([part('outer',145,0,17,130,'glass',3),
  part('guard',217,0,46,150,m,9,kind,fixed),part('inner',341,0,22,137,'ice',3)]);
 for(const [kind,m,fixed] of [['foundation','wood',true],['weight','metal',false],['weight','brick',false]]){
  run(guard(kind,m,fixed),['pierce'],pierceShot,({s,w,ev})=>{
   step(w,26);assert(piece(w,'outer').broken);assert(!piece(w,'guard').broken);assert(!piece(w,'inner').broken);
   assert.equal(piece(w,'inner').hp,3);assert.equal(ev.filter(e=>e.prop==='pierce').length,1);
   assert(w.projectiles[0].x<piece(w,'guard').x);assert(w.activeEffects.pierce);intact(s,w);
  });
 }
});

test('a passing magnet moves only metal directly: the pulled chip actually shoves a wooden neighbor',()=>{
 const observed=(l,props)=>run(l,props,magnetShot,({s,w,ev})=>{
  step(w,45);intact(s,w);
  return {wood:piece(w,'wood').x,metal:piece(w,'chip')?.x,hp:piece(w,'chip')?.hp,foundation:read(piece(w,'shelf')),links:ev.filter(e=>e.prop==='magnet')};
 });
 const ordinary=observed(magnetRack,[]),pull=observed(magnetRack,['magnet']),chilled=observed(magnetRack,['magnet','freeze']);
 assert(pull.metal<ordinary.metal-6);assert(pull.wood<ordinary.wood-9);assert.equal(pull.hp,9);
 assert.deepEqual(ordinary.foundation,pull.foundation);assert(chilled.wood>pull.wood+6);
 assert(pull.links.length>0);assert(pull.links.every((e,i)=>Number.isFinite(e.tx)&&Number.isFinite(e.ty)&&(!i||e.t-pull.links[i-1].t>=9)));
 const woodAlone=plan([shelf,part('wood',166,34,18,20,'wood',7)]);
 assert.equal(observed(woodAlone,[]).wood,observed(woodAlone,['magnet']).wood);
 assert.equal(observed(woodAlone,['magnet']).links.length,0);
});

test('magnetic field expires after 72 active physics steps, freezes while paused and never survives the next shot',()=>{
 const l=plan([part('high',140,0,40,156,'brick',8,'foundation',true),part('pin',140,156,18,21,'metal',6)]);
 const shot={angle:1.52,speed:9};
 run(l,['magnet'],shot,({s,w,ev})=>{
  step(w,32);assert(w.activeEffects.magnet);const pos=read(piece(w,'pin')),t=s.tick;s.pause();step(w,60);
  assert.deepEqual(read(piece(w,'pin')),pos);assert.equal(s.tick,t);s.resume();
  step(w,39);assert(w.activeEffects.magnet);step(w,1);assert(!w.activeEffects.magnet);const n=ev.length;
  step(w,22);assert.equal(w.projectiles.length,1);assert.equal(ev.length,n);assert(n>1);
  settle({s,w});assert.equal(s.phase,'ready');intact(s,w);assert(w.fire(shot));assert(!w.activeEffects.magnet);
 });
});

test('charged poppers ignite sooner and bridge a gap that an ordinary radial impulse cannot ignite',()=>{
 const sparks=props=>run(pair,props,relayShot,({s,w,ev,hits})=>{
  step(w,70);intact(s,w);
  return {pops:hits.filter(e=>e.kind==='bomb'&&e.dead),boosts:ev.filter(e=>e.radius===184)};
 });
 const normal=sparks([]),boost=sparks(['chain']);
 assert.deepEqual(normal.pops.map(e=>e.id),['A']);assert.deepEqual(boost.pops.map(e=>e.id),['A','B']);
 assert(boost.pops[0].t<normal.pops[0].t);assert(boost.pops[1].t>boost.pops[0].t);assert.equal(boost.boosts.length,2);
 const row=plan(Array.from({length:7},(_,i)=>part('relay'+i,150+63*i,0,24,106,'glass',1,'bomb')));
 run(row,['chain'],relayShot,({s,w,ev,hits})=>{
  step(w,90);intact(s,w);assert.equal(ev.filter(e=>e.radius===184).length,4);
  assert(hits.filter(e=>e.kind==='bomb'&&e.dead).length>4,'uncharged downstream poppers still work normally');
 });
});

test('first contact without a nearby popper emits one local physical impulse, not radial damage',()=>{
 const pulse=props=>run(loose,props,relayShot,({s,w,ev})=>{
  step(w,40);intact(s,w);const q=piece(w,'receiver');assert.equal(q.hp,5);assert(!q.broken);
  return {x:q.x,cues:ev.filter(e=>e.prop==='chain')};
 });
 const normal=pulse([]),charged=pulse(['chain']);assert(charged.x>normal.x+8);
 assert.equal(charged.cues.length,1);assert.equal(charged.cues[0].radius,96);assert.equal(normal.cues.length,0);
 const link=plan([part('hit',157,0,20,110,'glass',1),guarded,part('near-bomb',223,0,22,80,'glass',1,'bomb')]);
 run(link,['chain'],relayShot,({s,w,ev})=>{
  step(w,40);intact(s,w);assert(piece(w,'near-bomb').broken);
  const cues=ev.filter(e=>e.prop==='chain');assert.equal(cues.length,2);assert(Number.isFinite(cues[0].tx));
  assert(cues[0].t<cues[1].t);assert.equal(cues[1].radius,184);assert(!cues.some(e=>e.radius===96));
 });
 run(loose,['chain'],{angle:Math.PI-.15,speed:20},({s,w,ev})=>{
  settle({s,w});intact(s,w);assert.equal(ev.length,0);assert.equal(piece(w,'hit').hp,1);
 });
});

test('freeze lowers actual ice resistance without weakening wood, grants no score on activation, and expires',()=>{
 const shot={angle:.16,speed:13};
 const first=(material,props)=>run(plan([part('test',150,0,20,120,material,2)]),props,shot,({s,w,ev})=>{
  step(w,12);intact(s,w);return {hp:piece(w,'test').hp,cues:ev.filter(e=>e.prop==='freeze').length};
 });
 assert.deepEqual(first('ice',[]),{hp:1,cues:0});assert.deepEqual(first('ice',['freeze']),{hp:0,cues:1});
 assert.deepEqual(first('wood',['freeze']),first('wood',[]));
 run(ice,['freeze'],{angle:1.54,speed:13},({s,w,ev})=>{
  step(w,179);assert(w.activeEffects.freeze);step(w,1);assert(!w.activeEffects.freeze);
  intact(s,w);assert.equal(piece(w,'ice').hp,2);assert.equal(ev.length,0);
 });
});

test('undo restores the real unbroken row; recasting without a prop does not retain piercing',()=>{
 const {s,w}=scene(lightRow),initial=w.pieces.map(read),ev=[];w.onPropCue=e=>ev.push(e);
 try{
  assert(s.use('pierce'));assert(w.fire(pierceShot));settle({s,w});assert.equal(s.phase,'ready');assert(piece(w,'p0').broken);
  assert(s.use('undo'));w.restoreTargets();assert.equal(s.ammo,3);assert.equal(s.tick,0);assert(!s.queuedPierce);
  w.pieces.map(read).forEach((p,i)=>{for(let j=1;j<6;j++){assert(Math.abs(p[j]-initial[i][j])<.0001);}assert.deepEqual(p.slice(6),initial[i].slice(6));});
  ev.length=0;assert(w.fire(pierceShot));step(w,23);assert(!piece(w,'p0').broken);assert.equal(ev.length,0);intact(s,w);
 }finally{w.destroy();}
});

test('30/60 Hz yield identical physical cues, HP, ammo and final poses, including on the authored tutorials',()=>{
 const cases=[[lightRow,'pierce',pierceShot],[magnetRack,'magnet',magnetShot],[pair,'chain',relayShot],[loose,'chain',relayShot],
  [ice,'freeze',{angle:.16,speed:13}],
  ...[[4,'pierce',.38],[6,'freeze',.3138],[7,'magnet',.34],[9,'chain',.17]].map(([i,p,a])=>[levelsModule.getTowerLevel(i),p,{angle:a,speed:23}])];
 for(const [l,p,shot] of cases){
  const single=fps=>run(l,[p],shot,({s,w,ev})=>{
   settle({s,w},fps);for(let f=0;w.settling&&f<fps*3;f++){w.update(1/fps);}
   assert(ev.some(e=>e.prop===p),'authored trial must produce a real '+p+' cue in '+l.name);
   return {phase:s.phase,tick:s.tick,ammo:s.ammo,hp:s.targets.map(t=>t.hp),poses:w.pieces.map(read),events:ev};
  });
  assert.deepEqual(single(30),single(60),l.name+' / '+p);
 }
});
console.log(cases.length+' enhanced tower prop groups passed (official Box2D development adapter; not a WeChat device run).');
