// Source-only Cocos Graphics contract checks. Run from any directory; no Creator build or publish step.
import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {fileURLToPath,pathToFileURL} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'../..');
const req=createRequire(import.meta.url),ts=req('typescript'),urls=p=>pathToFileURL(p).href;
const shim=urls(path.join(root,'tools/browser-preview/cc-shim.mjs'));
globalThis.box2d=req(path.join(path.dirname(req.resolve('@cocos/box2d')),'build/box2d/box2d.umd.js'));
const src=fs.readFileSync(path.join(root,'assets/scripts/view/EffectPool.ts'),'utf8');
const result=ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext},reportDiagnostics:true});
assert.equal(result.diagnostics?.length,0);
const {EffectPool,COLORS,materialFor}=await import('data:text/javascript;base64,'+Buffer.from(result.outputText.replace(/from ['"]cc['"]/g,"from '"+shim+"'")).toString('base64'));
const {Graphics}=await import(shim);const col=COLORS['蓝'];let cases=0;
function test(label,fn){fn();console.log('PASS '+label);cases++;}
function opsHealthy(g){for(const op of g.ops){assert.ok(!/NaN|undefined|Infinity/.test(op.color));for(const path of op.path){for(const v of path.slice(1)){assert.ok(Number.isFinite(v),'invalid '+path);}}if(op.type==='stroke'){assert.ok(op.width>0);}}}
const sig=g=>JSON.stringify(g.ops), geometry=g=>JSON.stringify(g.ops.map(o=>o.path));
for(const low of [false,true]){
 const mode=low?'low':'normal',newFx=()=>new EffectPool(()=>low);
 test(mode+' accumulating charge pulse/particles, zero dt holds pose',()=>{
  const f=newFx(),g=new Graphics();f.charge(g,300,30,1.25,.25,col);const weak=sig(g);g.clear();f.charge(g,300,30,1.25,1,col);const strong=sig(g);assert.notEqual(weak,strong);assert.ok(g.ops.length>18);opsHealthy(g);
  f.update(g,1/30);g.clear();f.charge(g,300,30,1.25,1,col);assert.notEqual(sig(g),strong);const frozen=sig(g);
  f.update(g,0);g.clear();f.charge(g,300,30,1.25,1,col);assert.equal(sig(g),frozen);
 });
 test(mode+' emission is directional; ribbon length depends on actual speed and supports both skins',()=>{
  const f=newFx(),g=new Graphics();f.release(300,30,.77,1,col);f.update(g,1/30);assert.ok(g.ops.length>8);opsHealthy(g);
  const trails=(v,p,s)=>{const t=Array.from({length:12},(_,i)=>({x:36+i*v,y:130+(i<6?i:12-i)*v*.5}));g.clear();f.trail(g,t[11].x,t[11].y,t,col,p,s);opsHealthy(g);return [g.ops.length,sig(g)];};
  const slow=trails(1,false,false),fast=trails(18,false,false);assert.ok(fast[0]>slow[0]);assert.notEqual(fast[1],trails(18,true,false)[1]);assert.notEqual(fast[1],trails(18,false,true)[1]);
  g.clear();f.trail(g,300,30,[],col);opsHealthy(g);
 });
 test(mode+' four intact and breaking materials have distinct silhouettes, dust fades, rotation advances',()=>{
  const mat=['glass','brick','ice','metal'],a=new Set(),b=new Set();for(const m of mat){const f=newFx(),g=new Graphics();f.surface(g,300,250,24,m);opsHealthy(g);a.add(geometry(g));
   f.burst(300,250,col,2,true,m,'T');f.update(g,1/30);opsHealthy(g);b.add(geometry(g));assert.ok(f.parts.filter(p=>p.kind===m).length>=5);
   const p=f.parts.find(p=>p.kind===m),r=p.rot;f.update(g,1/30);assert.notEqual(p.rot,r);for(let i=0;i<70;i++){f.update(g,1/60);}assert.equal(g.ops.length,0);}
  assert.equal(a.size,4);assert.equal(b.size,4);assert.equal(new Set([0,1,2,3].map(i=>materialFor(1,i))).size,4);
 });
 test(mode+' hit/recoil/shake decay; chain links previous target, COMBO and tier effects escalate',()=>{
  const f=newFx(),g=new Graphics();f.burst(85,230,col,0,false,'metal','T');assert.notEqual(f.recoil('T').x,1);assert.ok(Math.abs(f.shake.x)>0);
  for(let i=0;i<18;i++){f.update(g,1/60);}assert.equal(f.recoil('T').x,1);assert.deepEqual(f.shake,{x:0,y:0});
  f.release(300,30,Math.PI/2,1,col);f.burst(100,210,col,1,true,'glass','A');f.update(g,1/30);f.burst(160,255,col,5,true,'ice','B');
  const l=f.events.find(e=>e.kind==='link');assert.deepEqual([l.fromX,l.fromY,l.x,l.y],[100,210,160,255]);assert.ok(f.events.some(e=>e.kind==='tier'));assert.ok(f.comboFrame().text.includes('×5'));const scale=f.comboFrame().scale;
  f.update(g,1/60);assert.notEqual(f.comboFrame().scale,scale);f.burst(190,270,col,12,true,'brick','C');assert.match(f.comboFrame().text,/极限共鸣/);
  for(let i=0;i<70;i++){f.update(g,1/60);}assert.equal(f.comboFrame().text,'');
 });
 test(mode+' six prop activations have different animated glyphs at two times',()=>{
  const sets=[new Set(),new Set()];for(const p of ['ammo','power','aim','split','freeze','undo']){const f=newFx(),g=new Graphics();f.prop(p,300,240);
   const sample=dt=>{f.update(g,dt);assert.ok(g.ops.length>=2);opsHealthy(g);return geometry(g);};
   const a=sample(.1);sets[0].add(a);const b=sample(.1);sets[1].add(b);assert.notEqual(a,b);}
  assert.equal(sets[0].size,6);assert.equal(sets[1].size,6);
 });
 test(mode+' finale stretches visual time, pause freezes all geometry, clears after ~2 s',()=>{
  const f=newFx(),g=new Graphics();f.burst(227,334,col,5,true,'glass','T');f.finale(227,334);f.update(g,.1);
  assert.ok(f.events[0].age<.03);const age=f.endAge;f.finale(20,30);assert.equal(f.endAge,age);assert.equal(f.endX,227);const op=sig(g);f.update(g,0);assert.equal(sig(g),op);opsHealthy(g);for(let i=0;i<125;i++){f.update(g,1/60);}assert.equal(g.ops.length,0);
 });
 test(mode+' thousand-event stress enforces all ceilings, no invalid paths, clear removes stale visual state',()=>{
  const f=newFx(),g=new Graphics();for(let i=1;i<=1000;i++){f.burst(60+i%400,75+i%300,col,i,true,materialFor(1,i),'S'+i);if(i%11===0){f.prop('freeze',220,240);}}
  assert.ok(f.parts.length<=(low?54:144));assert.ok(f.events.length<=(low?12:24));assert.ok(f.rebounds.length<=16);assert.ok(f.parts.some(p=>p.x===260&&p.y===175),'newest impact keeps reserved debris');f.update(g,1/60);opsHealthy(g);
  console.log('   maximum-load draw ops '+g.ops.length+'; particles '+f.parts.length+'; event slots '+f.events.length);
  f.clear();f.update(g,0);assert.equal(g.ops.length,0);assert.equal(f.comboFrame().text,'');
 });
}
console.log(cases+' visual contracts passed (Cocos Graphics source adapter; not device verification).');
