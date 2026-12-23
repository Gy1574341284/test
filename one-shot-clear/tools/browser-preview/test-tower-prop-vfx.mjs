// Authored teaching targets + render contracts for the three tool heads and the *actual* world cues.
// Source-only: exercise the same Cocos Graphics calls as GameRoot without a Creator build or a WeChat login.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'../..'),req=createRequire(import.meta.url);
const ts=req('typescript'),shim=pathToFileURL(path.join(here,'cc-shim.mjs')).href;
globalThis.box2d=req(path.join(path.dirname(req.resolve('@cocos/box2d')),'build/box2d/box2d.umd.js'));
async function source(file){
 const src=fs.readFileSync(path.join(root,'assets/scripts',file+'.ts'),'utf8');
 const {diagnostics,outputText}=ts.transpileModule(src,{reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext}});
 assert.equal(diagnostics.length,0);
 const js=outputText.replace(/from ['"]cc['"]/g,"from '"+shim+"'");
 return import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
}
const {EffectPool,COLORS}=await source('view/EffectPool'),{Graphics}=await import(shim);
const {getTowerTutorial,unlockedTowerProps}=await source('tower/TowerTutorials'),{getTowerLevel}=await source('tower/TowerLevels');
const order=['split','aim','pierce','undo','freeze','magnet','power','chain','ammo'],advanced=['pierce','magnet','chain'];
const signature=g=>JSON.stringify(g.ops),paths=ops=>JSON.stringify(ops.map(o=>o.path));
const isDark=o=>{const [,r,g,b]=o.color.match(/^rgba\((\d+),(\d+),(\d+),/);return .213*r+.715*g+.072*b<120;};
const points=g=>g.ops.flatMap(o=>o.path.filter(p=>p[0]==='moveTo'||p[0]==='lineTo').map(p=>p.slice(1,3)));
function healthy(g){for(const op of g.ops){assert.doesNotMatch(op.color,/NaN|Infinity|undefined/);if(op.type==='stroke'){assert.ok(op.width>0);}
 for(const p of op.path){for(const n of p.slice(1)){assert.ok(Number.isFinite(n),'non-finite point');}}}}
let tests=0;
function test(name,body){body();console.log('PASS',name);tests++;}
test('stage 1 needs no prop; nine trials unlock exactly once, in order, against real authored fixtures',()=>{
 for(const invalid of [0,1,-1,2.5,11,NaN,Infinity]){assert.equal(getTowerTutorial(invalid),undefined);}
 assert.deepEqual(unlockedTowerProps(1),[]);assert.deepEqual(unlockedTowerProps(NaN),[]);assert.deepEqual(unlockedTowerProps(99),order);
 const prompts=new Set();
 for(let stage=2;stage<=10;stage++){
  const t=getTowerTutorial(stage),level=getTowerLevel(stage),map=new Map(level.pieces.map(p=>[p.id,p]));
  assert.equal(t.stage,stage);assert.equal(t.prop,order[stage-2]);assert.deepEqual(unlockedTowerProps(stage),order.slice(0,stage-1));
  assert.ok(t.hint.length>=8&&t.hint.length<=36,'loadout hint must fit the phone');
  assert.ok(t.title.length>=3&&t.title.length<=12);assert.ok(t.objective.length>=12);
  assert.ok(t.targetIds.length>=1);for(const id of t.targetIds){assert.ok(map.has(id),level.name+': '+id);}
  const targets=t.targetIds.map(id=>map.get(id));
  for(const id of t.avoidIds||[]){assert.ok(map.has(id)&&!t.targetIds.includes(id),'avoid markers must not appear among highlighted targets');}
  assert.ok(targets.every(p=>!p.fixed),'never light up an immovable obstacle as the place to hit');
  if(t.prop==='pierce'){assert.ok(targets.some(p=>!p.fixed&&p.kind==='block'&&['wood','glass','ice'].includes(p.material)));}
  if(t.prop==='freeze'){assert.ok(targets.some(p=>!p.fixed&&p.material==='ice'));}
  if(t.prop==='magnet'){assert.ok(targets.some(p=>!p.fixed&&p.material==='metal'));assert.ok(t.avoidIds.some(id=>map.get(id).fixed));}
  if(t.prop==='chain'){assert.ok(targets.filter(p=>p.kind==='bomb').length>=2);}
  if(t.prop==='undo'){assert.ok(level.ammo>=2,'a missed opening shot must leave a usable ready phase');}
  prompts.add(t.objective);
 }
 assert.equal(prompts.size,9);
 const list=unlockedTowerProps(4);list.pop();assert.equal(unlockedTowerProps(4).length,3);
});
for(const low of [false,true]){
 const mode=low?'low':'normal',fx=()=>new EffectPool(()=>low),paper=COLORS['绿'];
 test(mode+': all nine casts remain distinct without color; advanced silhouettes include dark ink on pastel',()=>{
  const shapes=new Set();
  for(const kind of order){const f=fx(),g=new Graphics();f.prop(kind,152,173);f.update(g,.08);healthy(g);
   const start=paths(g.ops);assert.ok(g.ops.length>=2);
   if(advanced.includes(kind)){assert.ok(g.ops.some(isDark));assert.ok(g.ops.length<=60);}
   f.update(g,.11);healthy(g);assert.notEqual(paths(g.ops),start);shapes.add(start);
   for(let i=0;i<80;i++){f.update(g,1/60);}assert.equal(g.ops.length,0);
  }
  assert.equal(shapes.size,9);
 });
 test(mode+': flight attachments follow the last real segment; any two or three remain readable together',()=>{
  const f=fx(),g=new Graphics(),head={x:270,y:265};
  const pathAt=dir=>Array.from({length:8},(_,i)=>({x:head.x+(i-7)*14*dir,y:head.y+(i-7)*4}));
  function fly(flags,dir=1,powered=false,split=false){
   g.clear();f.trail(g,head.x,head.y,pathAt(dir),paper,powered,split,flags);healthy(g);return g.ops.slice();
  }
  const standard=fly(),normalCount=standard.length;
  assert.equal(paths(fly({pierce:false,magnet:false,chain:false})),paths(standard));
  const signatures=new Set(),sizes=[];
  for(const k of advanced){
   const mark={[k]:true},s=fly(mark).slice(normalCount);
   assert.ok(s.some(isDark));assert.ok(s.length>=3&&s.length<=25);
   const reversedCount=fly({},-1).length;
   assert.notEqual(paths(s),paths(fly(mark,-1).slice(reversedCount)));
   signatures.add(paths(s));sizes.push(s.length);
   g.clear();f.trail(g,head.x,head.y,[],paper,false,true,mark);healthy(g);
  }
  assert.equal(signatures.size,3);
  for(let mask=1;mask<8;mask++){const keys=advanced.filter((_,i)=>mask&(1<<i)),flags=Object.fromEntries(keys.map(k=>[k,true]));
   const active=fly(flags,1,true,true);assert.equal(active.length,fly({},1,true,true).length+sizes.reduce((n,s,i)=>n+((mask&(1<<i))?s:0),0));
  }
  const flags={pierce:true,magnet:true,chain:true};const before=paths(fly(flags));
  f.update(g,1/24);const after=paths(fly(flags));assert.notEqual(before,after);f.update(g,0);assert.equal(paths(fly(flags)),after);
 });
 test(mode+': magnetic field line joins the two true absolute endpoints rather than nearby scenery',()=>{
  const f=fx(),g=new Graphics();f.update(g,.05);assert.equal(g.ops.length,0);
  f.propContact({prop:'magnet',x:145,y:96,tx:230,ty:128});f.update(g,.06);healthy(g);
  const is=(p,k,x,y)=>p[0]===k&&Math.abs(p[1]-x)<.001&&Math.abs(p[2]-y)<.001;
  assert.ok(g.ops.some(o=>o.path.length>=5&&is(o.path[0],'moveTo',145,96)&&is(o.path.at(-1),'lineTo',230,128)));
  const a=signature(g);f.update(g,0);assert.equal(signature(g),a);
  for(let i=0;i<20;i++){f.update(g,1/60);}assert.equal(g.ops.length,0);
 });
 test(mode+': real impulse diameter changes with the physical radius; ignition-only cue has no phantom blast',()=>{
  const center={x:231,y:174};
  function mark(r){const f=fx(),g=new Graphics();f.propContact({prop:'chain',...center,radius:r});f.update(g,.11);f.update(g,.11);healthy(g);
   return Math.max(...points(g).map(([x,y])=>Math.hypot(x-center.x,y-center.y)));}
  assert.ok(mark(96)<96);assert.ok(mark(184)>mark(96)*1.86);
  const f=fx(),g=new Graphics();f.propContact({prop:'chain',...center,tx:264,ty:183});f.update(g,.07);healthy(g);
  assert.ok(points(g).every(([x,y])=>Math.hypot(x-center.x,y-center.y)<45));
 });
 test(mode+': puncture and ice crack differ; invalid coordinates ignored and concurrent tethers stay bounded',()=>{
  const f=fx(),g=new Graphics();f.propContact({prop:'pierce',x:NaN,y:9});f.propContact({prop:'ammo',x:4,y:9});f.update(g,.04);assert.equal(g.ops.length,0);
  const shapes=new Set();for(const prop of ['pierce','freeze']){f.clear();f.propContact({prop,x:145,y:180,tx:164,ty:194});f.update(g,.055);healthy(g);shapes.add(paths(g.ops));}
  assert.equal(shapes.size,2);
  for(let i=0;i<80;i++){f.propContact({prop:'magnet',x:102,y:116,tx:108+i,ty:163});}
  f.update(g,.04);healthy(g);assert.ok(f.events.filter(e=>e.kind==='propCue').length<=(low?3:6));f.clear();f.update(g,0);assert.equal(g.ops.length,0);
 });
}
console.log(tests+' prop teaching / graphics contracts passed; source adapter, not WeChat device verification.');
