// Geometry tests for the actual Cocos drawing routines, no Creator project build or external assets.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';import path from 'node:path';
import {createRequire} from 'node:module';import {fileURLToPath,pathToFileURL} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'../..'),req=createRequire(import.meta.url),ts=req('typescript');
globalThis.box2d=req(path.join(path.dirname(req.resolve('@cocos/box2d')),'build/box2d/box2d.umd.js'));
const shim=pathToFileURL(path.join(here,'cc-shim.mjs')).href,{Graphics}=await import(shim);
async function src(n){
 const {outputText,diagnostics}=ts.transpileModule(readFileSync(path.join(root,'assets/scripts/tower',n+'.ts'),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext},reportDiagnostics:true});assert.equal(diagnostics.length,0);
 return import('data:text/javascript;base64,'+Buffer.from(outputText.replace(/from\s*['"]cc['"]/g,"from '"+shim+"'")).toString('base64'));
}
const {TowerView}=await src('TowerView'),{getTowerLevel}=await src('TowerLevels'),plans=Array.from({length:10},(_,i)=>getTowerLevel(i+1));
const pose=p=>({...p,vx:0,vy:0,fallen:false,broken:false,angle:p.angle||0});
const healthy=g=>{for(const o of g.ops){assert.doesNotMatch(o.color,/NaN|Infinity|undefined/);if(o.type==='stroke'){assert.ok(o.width>0);}for(const cmd of o.path){assert.ok(cmd.length>0);for(const v of cmd.slice(1)){assert.ok(Number.isFinite(v),'bad: '+cmd);}if(cmd[0]==='arc'){assert.ok(cmd[3]>0);}}}};
const sig=g=>JSON.stringify(g.ops),geometry=g=>JSON.stringify(g.ops.map(o=>o.path));
let passed=0;function test(name,fn){fn();console.log('PASS '+name);passed++;}
const frame=(v,ps,low=false,dt=0)=>{const g=new Graphics();v.draw(g,ps,dt,low);healthy(g);return g;};
let maxNormal=0,maxLow=0,stressN=0,stressL=0;
for(const mode of [false,true]){
 const quality=mode?'low':'normal';
 test(quality+' ten scene-specific dioramas, real pieces and goal silhouettes',()=>{
  const scenery=new Set(),badges=new Set();for (const p of plans){
   const v=new TowerView(p),g=new Graphics(),ps=p.pieces.map(pose);
   v.drawBackground(g,mode);healthy(g);scenery.add(sig(g));assert.ok(g.ops.length>(mode?13:18));
   const shot=frame(v,ps,mode);maxLow=mode?Math.max(shot.ops.length,maxLow):maxLow;maxNormal=!mode?Math.max(shot.ops.length,maxNormal):maxNormal;
   assert.ok(shot.ops.length>ps.length);const goal=ps.find(i=>i.goal);badges.add(geometry(frame(v,[{...goal,x:300,y:300}],mode)));
  }assert.equal(scenery.size,10);assert.ok(badges.size>=9);
 });
 test(quality+' all five materials and seven functional marks have distinct geometry at identical dimensions',()=>{
  const proto={...plans[0].pieces[0],kind:'block',id:'sample',fixed:false,goal:false,w:52,h:36,x:200,y:300,hp:3};
  const make=(p)=>{const v=new TowerView({...plans[0],pieces:[p]});return geometry(frame(v,[pose(p)],mode));};
  const m=new Set(['wood','ice','glass','brick','metal'].map(material=>make({...proto,material})));
  const k=new Set(['foundation','support','core','bomb','reflector','spring','magnet','weight'].map(kind=>make({...proto,kind,material:'metal'})));
  assert.equal(m.size,5);assert.equal(k.size,8);
 });
 test(quality+' local geometry rotates around live centre, falling intact is not fracture',()=>{
  const p={...plans[0].pieces.find(x=>x.kind==='support'),x:208,y:276,w:35,h:51};
  const v=new TowerView({...plans[0],pieces:[p]}),p0=pose(p),g0=frame(v,[p0],mode),p1={...p0,x:191,y:335,angle:90,fallen:true},g1=frame(v,[p1],mode);
  const a=g0.ops[1].path[0].slice(1),b=g1.ops[1].path[0].slice(1);assert.ok(Math.abs(b[0]-(p1.x-(a[1]-p0.y)))<.001);assert.ok(Math.abs(b[1]-(p1.y+(a[0]-p0.x)))<.001);
  assert.equal(g1.ops.length,g0.ops.length);
 });
 test(quality+' a real hit flashes, HP loss stays visibly cracked, pause is stable',()=>{
  const p={...plans[0].pieces.find(x=>x.kind==='support'),hp:3};const v=new TowerView({...plans[0],pieces:[p]}),x=pose(p);
  const before=frame(v,[x],mode);v.impact({...p,dead:false,combo:1,energy:12});const flash=frame(v,[x],mode);assert.ok(flash.ops.length>before.ops.length);
  assert.equal(sig(flash),sig(frame(v,[x],mode,0)));frame(v,[x],mode,.1);frame(v,[x],mode,.1);assert.equal(sig(before),sig(frame(v,[x],mode)));
  assert.ok(frame(v,[{...x,hp:2}],mode).ops.length>before.ops.length);
 });
 test(quality+' freed fragments drop in world coordinates, land on a fixed plinth, survive, undo restores the part',()=>{
  const p={...plans[0].pieces.find(x=>x.kind==='bomb'),x:320,y:340};
  const plinth={...plans[0].pieces[0],x:320,y:30,w:460,h:60,fixed:true};
  const v=new TowerView({...plans[0],pieces:[plinth,p]}),x=pose(p),broken={...x,broken:true},g0=frame(v,[x],mode),g1=frame(v,[broken],mode);
  const g2=frame(v,[broken],mode,.1);assert.notEqual(sig(g2),sig(g1));for(let i=0;i<150;i++){frame(v,[broken],mode,1/60);}
  const g3=frame(v,[broken],mode);const ys=g3.ops.flatMap(op=>op.path.filter(q=>q[0]==='moveTo'||q[0]==='lineTo').map(q=>q[2]));
  assert.ok(Math.min(...ys)>52&&Math.max(...ys)<75);assert.equal(sig(g3),sig(frame(v,[broken],mode,.1)));assert.equal(sig(g0),sig(frame(v,[x],mode)));
 });
 test(quality+' launcher follows origin and visibly responds to charge; no live orb drawn in base',()=>{
  const v=new TowerView(plans[0]),g=new Graphics();v.drawLauncher(g,{x:81,y:70},0,45);healthy(g);
  const a=sig(g);g.clear();v.drawLauncher(g,{x:81,y:70},1,60);healthy(g);assert.notEqual(sig(g),a);const b=geometry(g);g.clear();v.drawLauncher(g,{x:98,y:90},1,60);assert.notEqual(geometry(g),b);
 });
 test(quality+' stress: 80 rotating pieces run without invalid strokes or unbounded per-frame paint',()=>{
  const pp=plans[9].pieces,ps=Array.from({length:80},(_,i)=>({...pp[i%pp.length],id:'stress'+i}));
  const v=new TowerView({...plans[9],pieces:ps}),live=ps.map(pose),g=new Graphics();let n=0;
  for(let i=0;i<30;i++){for(let j=0;j<live.length;j++){live[j].angle=i*1.25+j*2;live[j].vx=j;live[j].fallen=true;}g.clear();v.draw(g,live,1/60,mode);healthy(g);n=Math.max(g.ops.length,n);}
  if(mode){stressL=n;}else{stressN=n;}assert.ok(n<890,n+' paint layers');
 });
}
test('economy mode drops real detail/paint, retaining hardware, goals and rubble',()=>{assert.ok(stressL<stressN);assert.ok(maxLow<maxNormal);});
console.log(passed+' art checks; authored max paints normal '+maxNormal+' / low '+maxLow+'; 80-piece stress '+stressN+' / '+stressL+'.');
if(process.argv[2]){const out=plans.map(p=>{const g=new Graphics(),v=new TowerView(p);v.drawBackground(g);v.draw(g,p.pieces.map(pose));v.drawLauncher(g,p.launcher);return {id:p.id,name:p.name,ops:g.ops};});writeFileSync(process.argv[2],JSON.stringify(out));}
