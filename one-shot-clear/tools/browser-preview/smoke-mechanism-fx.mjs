// Node + official Box2D adapter. No Creator build, no device/ad certification.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'../..'),req=createRequire(import.meta.url),ts=req('typescript');
globalThis.box2d=req(path.join(path.dirname(req.resolve('@cocos/box2d')),'build/box2d/box2d.umd.js'));
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'osc-mechanism-v5-')),shim=pathToFileURL(path.join(here,'cc-shim.mjs')).href;
try{
 for(const p of ['model/GameSession','model/ReactionQueue','physics/MechanismLayout','physics/PhysicsWorld','physics/ReplayVerifier','view/MechanismFX']){
  const src=fs.readFileSync(path.join(root,'assets/scripts',p+'.ts'),'utf8');
  const out=ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext}}).outputText.replace(/from\s*['"]([^'"]+)['"]/g,(m,s)=>s==='cc'?"from '"+shim+"'":s.startsWith('.')?"from '"+s+".mjs'":m);
  const dst=path.join(temp,p+'.mjs');fs.mkdirSync(path.dirname(dst),{recursive:true});fs.writeFileSync(dst,out);
 }
 const {Node,Graphics,resetTestPhysics}=await import(shim);
 const {GameSession}=await import(pathToFileURL(path.join(temp,'model/GameSession.mjs')));
 const {PhysicsWorld}=await import(pathToFileURL(path.join(temp,'physics/PhysicsWorld.mjs')));
 const {MechanismFX}=await import(pathToFileURL(path.join(temp,'view/MechanismFX.mjs')));
 const {replay}=await import(pathToFileURL(path.join(temp,'physics/ReplayVerifier.mjs')));
 const rootNode=new Node('fx regression board'),g=new Graphics(),base={id:1,seed:29313,period:2.8,
  chapter:1,ammo:3,challenge:false,key:'key',secondary:'load',targets:[['key',50,32,'紫',1],['load',54,66,'黄',2],['spare',17,83,'绿',5]],targetCount:3};
 const cases=[];function due(name,fn){fn();cases.push(name);console.log('PASS',name);}
 function scene(config,fn){
  resetTestPhysics();const s=new GameSession(config),w=new PhysicsWorld(rootNode,s,()=>{}),m=new MechanismFX(w),observed=[],cb=w.onMechanism;
  w.onMechanism=e=>{observed.push(e.kind);cb(e);};
  const draw=(dt=1/60,low=false)=>{g.clear();m.draw(g,dt,low);};
  const tick=()=>{w.update(1/60);draw();};
  try{fn({s,w,m,draw,tick,observed});}finally{w.destroy();}
 }
 const shootKey={angle:Math.PI/2,speed:17};
 due('support: native gravity moves live load; rotating girder persists, strikes floor, and collides; rewind resets latch/wreckage',()=>{
  scene({...base,mechanic:'支撑块'},({w,s,m,draw,tick,observed})=>{
   draw();assert(m.boxes.length===4);const initial=m.boxes.map(b=>b.y);
   assert(w.fire(shootKey));const load=s.targets[1];let minLoad=load.y,maxRot=0,rotatedCore=false,held=false,landedTruss=false,contactPuffs=false;
   for(let i=0;i<560;i++){
    tick();if(observed.includes('support')){
     minLoad=Math.min(minLoad,load.y);maxRot=Math.max(maxRot,...m.boxes.map(b=>Math.abs(b.a)));
     if(m.settling){held=true;}
     if(load.hp>0&&Math.abs(m.falls.get('load').angle)>.12){rotatedCore=Math.abs(m.fallRotation(load.id))>6&&m.fallRotation('spare')===undefined;}
     if(m.boxes.some((b,j)=>j<4&&b.y<25&&initial[j]-b.y>150)){landedTruss=true;}
     if(m.puffs.some(p=>p.y<12)){contactPuffs=true;}
    }
   }
   assert.equal(observed.filter(v=>v==='support').length,1);assert(held&&!m.settling);assert(minLoad<60&&rotatedCore);
   assert(maxRot>.45&&landedTruss&&contactPuffs&&m.boxes.length>=4);
   for(const b of m.boxes){assert(Number.isFinite(b.x)&&Number.isFinite(b.a));assert(b.y>=.1&&b.x>=0&&b.x<=600);}
   assert(s.use('undo'));w.restoreTargets();m.reset();assert(!w.supportReleased);assert(!m.settling&&m.boxes.length===4&&m.boxes.every(b=>b.a===0));
  });
  scene({...base,mechanic:'支撑块'},({w,m,tick})=>{
   assert(w.fire(shootKey));for(let i=0;i<100&&!w.supportReleased;i++){tick();}assert(w.supportReleased);
   // Isolate the two *real* detached beam hulls from vertical floor contact, and collide them horizontally.
   const a=m.boxes[0],b=m.boxes[2];Object.assign(a,{x:210,y:150,a:0,vx:200,vy:0,spin:0});
   Object.assign(b,{x:260,y:150,a:0,vx:-200,vy:0,spin:0});
   for(let i=0;i<9;i++){tick();}
   assert(a.x<b.x&&a.vx<0&&b.vx>0,'detached beams must exchange impulse, not pass through one another');
  });
 });
 due('plate: real projectile contact compresses the spring and redraws a different deck footprint',()=>{
  scene({...base,mechanic:'反弹板'},({w,m,tick,observed})=>{
   const o=w.layout.obstacles[0];assert(o&&o.kind==='plate');
   assert(w.fire({angle:Math.atan2(o.y-5,o.x-50),speed:22}));
   for(let i=0;i<130&&!observed.includes('plate');i++){tick();}
   assert(observed.includes('plate')&&m.clock-m.plateAt<.04);const hit=JSON.stringify(g.ops);
   for(let i=0;i<18;i++){tick();}assert.notEqual(JSON.stringify(g.ops),hit);assert(w.mechanisms.some(o=>o.kind==='plate'));
  });
 });
 due('combined gate: collision unlocks exactly once, leaves the plate solid, animates two retracting shutters, and resets on undo',()=>{
  scene({...base,mechanic:'组合机关'},({w,m,s,draw,tick,observed})=>{
   assert(w.mechanisms.some(o=>o.kind==='gate'));draw();assert(w.fire(shootKey));
   for(let i=0;i<340&&!observed.includes('gate');i++){tick();}
   assert(observed.includes('key')&&observed.includes('gate'));assert(!w.mechanisms.some(o=>o.kind==='gate'));assert(w.mechanisms.some(o=>o.kind==='plate'));
   const a=JSON.stringify(g.ops);for(let i=0;i<6;i++){tick();}const b=JSON.stringify(g.ops);assert.notEqual(a,b);
   for(let i=0;i<560&&s.phase==='flight';i++){tick();}
   assert.equal(observed.filter(x=>x==='gate').length,1);assert(s.use('undo'));w.restoreTargets();m.reset();assert(w.mechanisms.some(o=>o.kind==='gate'));assert.equal(m.openAt,-1);
  });
 });
 due('split: actual branch collision creates three balls and two animated rays aligned to outgoing trajectories',()=>{
  scene({...base,mechanic:'分裂节点'},({w,m,tick,observed})=>{
   assert(w.fire(shootKey));for(let i=0;i<100&&!observed.includes('split');i++){tick();}
   assert(observed.includes('split'));assert.equal(w.projectiles.length,3);assert(m.clock-m.splitAt<.04);assert(Number.isFinite(m.splitAngle));
  });
 });
 due('magnet: drawing never changes attraction or replay; moving field/ribbons redraw, pause freezes its phase',()=>{
  const lvl={...base,mechanic:'磁力节点'},shot={angle:Math.atan2(43,7),speed:18};let renderedState;
  scene(lvl,({w,m,s,draw,tick})=>{
   draw();const start=JSON.stringify(g.ops);draw(.08);assert.notEqual(start,JSON.stringify(g.ops));s.pause();
   draw(.08);const frozen=JSON.stringify(g.ops),clock=m.clock;draw(.08);assert.equal(m.clock,clock);assert.equal(JSON.stringify(g.ops),frozen);s.resume();
   assert(w.fire(shot));let close=false;for(let i=0;i<800&&s.phase==='flight';i++){
    tick();const k=s.targets[0];if(w.projectiles.some(b=>k.hp>0&&Math.hypot(k.x*6-b.x,k.y*6-b.y)<120)){close=true;}
   }
   assert(close);renderedState=[s.phase,s.ammo,s.tick,s.targets.map(t=>t.hp),s.targets.map(t=>[+(t.x.toFixed(3)),+(t.y.toFixed(3))])];
  });
  resetTestPhysics();const cold=replay(rootNode,lvl,[shot],60);assert.deepEqual(renderedState,[cold.phase,cold.ammo,cold.ticks,cold.hp,cold.positions]);
 });
 due('motion: real rail position follows active key. Freezing it stops physical movement while effect time continues.',()=>{
  for(const freeze of [false,true]){scene({...base,mechanic:'移动目标'},({w,m,s,tick})=>{
   const x=s.targets[0].x,y=s.targets[0].y;assert(w.layout.moveAmplitude>0);if(freeze){assert(s.use('freeze'));}
   assert(w.fire({angle:.23,speed:15}));for(let i=0;i<12;i++){tick();}
   const d=Math.hypot(s.targets[0].x-x,s.targets[0].y-y);
   assert(freeze?d<.0005:d>.05);assert(m.clock>.15&&g.ops.length>5);
  });}
 });
 const chapter=n=>JSON.parse(fs.readFileSync(path.join(root,'assets/resources/levels/chapter-'+String(n).padStart(2,'0')+'.json')));
 due('authored real levels: all seven mechanism types draw finite paths and valid colors in both quality modes',()=>{
  const levels=[chapter(2)[0],chapter(3)[0],chapter(4)[0],chapter(5)[0],chapter(6)[0],chapter(7)[0],chapter(8)[0],chapter(9)[5],chapter(10)[49]];
  for(const l of levels){scene(l,({draw})=>{for(const low of [false,true]){
   draw(.035,low);assert(g.ops.length>5);for(const op of g.ops){
    assert(!/NaN|undefined|null/.test(op.color));for(const cmd of op.path){assert(cmd.slice(1).every(Number.isFinite));}
   }
  }});}
 });
 console.log(cases.length+' mechanism checks passed (adapter; not device).');
 // With a complete checkout: node tools/browser-preview/smoke-mechanism-fx.mjs --pinned
 // Do not solve levels again: replay the exact previously published inputs and compare stored results.
 const which=process.argv.indexOf('--pinned');
 if(which>=0){
  const arg=process.argv[which+1],reports=arg&&!arg.startsWith('--')?arg:path.join(root,'docs/replay-candidates');
  const rows=[];let seen=0,shots=0,contacts=0;
  function full(l,p,fps){
   resetTestPhysics();const s=new GameSession(l),w=new PhysicsWorld(rootNode,s,()=>{}),fx=new MechanismFX(w),listener=w.onMechanism;
   w.onMechanism=e=>{contacts++;listener(e);};
   try{
    for(const shot of p.shots){
     assert(s.phase==='ready'&&w.fire(shot),'unexpected shot phase: '+l.id);
     for(let f=0;f<fps*13&&s.phase==='flight';f++){w.update(1/fps);}
     assert.notEqual(s.phase,'flight','timeout: '+l.id);
    }
    const short={phase:s.phase,remaining:s.remaining,ammo:s.ammo,ticks:s.tick};
    assert.deepEqual(short,p['fps'+fps],'pinned result: '+l.id+' at '+fps);
    assert.equal(s.phase,'won','not cleared: '+l.id);assert.equal(s.remaining,0);
    return [short,s.targets.map(t=>t.hp),s.targets.map(t=>[+t.x.toFixed(3),+t.y.toFixed(3)])];
   }finally{w.destroy();}
  }
  for(let i=1;i<=10;i++){
   const saved=JSON.parse(fs.readFileSync(path.join(reports,'chapter-'+String(i).padStart(2,'0')+'.json'))),levels=chapter(i);
   assert.equal(saved.length,50);assert.equal(levels.length,50);
   for(let j=0;j<50;j++){
    const l=levels[j],p=saved[j];assert.equal(p.id,l.id);assert.equal(p.seed,l.seed);assert(p.consistent&&p.status==='candidate-win');
    const a=full(l,p,30),b=full(l,p,60);
    assert.deepEqual(a,b,'30 / 60 differ: '+l.id);seen++;shots+=p.shots.length;
    rows.push({id:l.id,inputs:p.shots.length,phase:a[0].phase,ammo:a[0].ammo,ticks:a[0].ticks,remaining:a[0].remaining,matchPinned:true,consistent:true});
   }
   console.log('pinned '+seen+'/500: both frame rates agree with the baseline.');
  }
  assert.equal(seen,500);assert(contacts>0);console.log('PASS all '+seen+' pinned levels, '+shots+' input shots per FPS, '+contacts+' read-only mechanism cues across both passes; adapter only.');
  const report=process.argv.indexOf('--report');
  if(report>=0&&process.argv[report+1]){fs.writeFileSync(process.argv[report+1],JSON.stringify({
   source:'docs/replay-candidates/chapter-01..10.json; existing shots reused, no solving',
   adapter:'Cocos 3.8.5 TypeScript with @cocos/box2d 1.0.1 headless browser shim; not Creator or WeChat certification',
   levels:seen,runs:seen*2,shotsPerFrameRate:shots,mechanismCues:contacts,checks:['pinned result: phase/remaining/ammo/ticks','30 vs 60 simulation: phase, remaining, ammo, ticks, hit points, positions rounded to 0.001 board units'],rows
  },null,2)+'\n');}
 }
}finally{fs.rmSync(temp,{recursive:true,force:true});}
