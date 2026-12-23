// Fixed-step campaign evidence. Transpiles three source files in a temporary directory;
// does not build/export Creator or WeChat, change a read-only verify, or require live ads.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const ts=createRequire(import.meta.url)('typescript');
const root=fileURLToPath(new URL('../..',import.meta.url));
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'osc-energy-fusion-'));
process.on('exit',()=>fs.rmSync(dir,{recursive:true,force:true}));
for(const name of ['EnergyTypes','EnergyLevels','EnergyWorld']){
 const src=fs.readFileSync(path.join(root,'assets/scripts/energy',name+'.ts'),'utf8');
 const js=ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext}}).outputText
  .replace(/from\s*['"]\.\/(Energy\w+)['"]/g,(_m,n)=>"from './"+n+".mjs'");
 fs.writeFileSync(path.join(dir,name+'.mjs'),js);
}
const {getEnergyLevel,ENERGY_LEVELS,energyThreeStarStrokes}=await import(pathToFileURL(path.join(dir,'EnergyLevels.mjs')));
const {EnergyWorld}=await import(pathToFileURL(path.join(dir,'EnergyWorld.mjs')));
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const p=(x,y)=>({x,y}),tapOn=n=>[p(n.x-12,n.y),p(n.x+12,n.y)];
const pos=b=>[b.id,+b.x.toFixed(5),+b.y.toFixed(5),b.active,b.hp];
const picture=n=>n.radius??(n.kind==='plain'?18:22);
const off=(routes,dx=6,dy=-5)=>routes.map(s=>s.map(a=>p(a.x+dx,a.y+dy)));
const evidence=[],inspect=process.argv.includes('--inspect');

function geometry(level){
 const {nodes,walls=[]}=level,issues=[],problem=(v,m)=>{if(!v){issues.push(m);}};
 const [min,max]=level.id===5||level.id===10?[50,80]:[25,45];
 problem(level.fusion&&nodes.length>=min&&nodes.length<=max,'outside density '+min+'–'+max);
 problem(new Set([...nodes,...walls].map(b=>b.id)).size===nodes.length+walls.length,'repeated ID');
 problem(!!level.objective&&!!level.hint&&!!level.theme&&level.solution.length>0,'missing teachable route');
 problem(level.solution.length<level.strokes,'no error margin');
 for(let i=0;i<nodes.length;i++){
  const n=nodes[i],r=picture(n),ax=n.move?.axis==='x'?n.move.amplitude:0,ay=n.move?.axis==='y'?n.move.amplitude:0;
  problem(r>=18&&r<=34,n.id+' radius '+r);
  problem(n.x-r-ax>=0&&n.x+r+ax<=600&&n.y-r-ay>=0&&n.y+r+ay<=720,n.id+' leaves tray');
  for(const w of walls){
   const dx=Math.max(0,Math.abs(n.x-w.x)-w.w/2-ax),dy=Math.max(0,Math.abs(n.y-w.y)-w.h/2-ay);
   problem(Math.hypot(dx,dy)>=r,n.id+' crosses '+w.id);
  }
  for(const q of nodes.slice(0,i)){
   const qx=q.move?.axis==='x'?q.move.amplitude:0,qy=q.move?.axis==='y'?q.move.amplitude:0;
   const dx=Math.max(0,Math.abs(n.x-q.x)-ax-qx),dy=Math.max(0,Math.abs(n.y-q.y)-ay-qy),gap=Math.hypot(dx,dy)-r-picture(q);
   problem(gap>=-.01,n.id+' overlaps '+q.id+' by '+(-gap).toFixed(1));
  }
 }
 for(const s of level.solution){for(const a of s){problem(Number.isFinite(a.x)&&a.x>=0&&a.x<=600&&Number.isFinite(a.y)&&a.y>=0&&a.y<=720,'outside solution');}}
 return issues;
}
/** Always sample on the same 30 Hz boundary before handing control to a subsequent stroke. */
function run(level,strokes,fps=60,initialWait=0){
 const w=new EnergyWorld(level),out=[],events=[],totals={};
 function consume(ev){for(const e of ev){totals[e.kind]=(totals[e.kind]||0)+1;}}
 for(let i=0;i<Math.round(initialWait*30);i++){for(let k=0;k<fps/30;k++){w.update(1/fps);}}
 for(const stroke of strokes){
  if(w.phase==='won'||w.phase==='lost'){break;}
  const route=typeof stroke==='function'?stroke(w):stroke,preview=w.preview(route),before=w.objectiveStatus.current;
  const success=w.commit(route);if(!success){out.push({invalid:true,points:route});continue;}
  let frames30=0;const local=[];
  while(w.phase==='resolving'&&frames30<900){
   for(let k=0;k<fps/30;k++){w.update(1/fps);local.push(...w.drainEvents());}frames30++;
  }
  assert.notEqual(w.phase,'resolving','stuck on '+level.name);
  events.push(...local);consume(local);
  out.push({points:route,linked:preview.ids,shownLocked:preview.lockedIds||[],pierced:preview.piercedWalls,
   blocked:preview.blocked,objectiveBefore:before,objectiveAfter:w.objectiveStatus.current,combo:w.combo,
   fusions:local.filter(e=>e.kind==='fusion').map(e=>e.fusion),
   activatedPortals:local.filter(e=>e.kind==='portal').map(e=>e.id),framesAt30Hz:frames30});
 }
 assert.deepEqual(w.usedProps,[]);assert.equal(w.revived,false);
 return {phase:w.phase,remaining:w.remaining,objective:w.objectiveStatus,shots:w.shotsUsed,score:w.score,
  activeChips:w.nodes.filter(b=>b.active).length,liveGoals:w.nodes.filter(b=>b.active&&b.goal).map(b=>b.id),...(inspect?{live:w.nodes.filter(b=>b.active).map(b=>[b.id,b.hp])}:{}),bestCombo:w.bestCombo,strokesLeft:w.strokes,fusions:[...w.fusionsSeen],eventCounts:totals,bodyHash:hash(w.nodes.map(pos)),
  eventHash:hash(events),trace:out};
}
function both(level,routes,wait=0){
 const a=run(level,routes,30,wait);
 assert.deepEqual(a,run(level,routes,60,wait),'30/60 source simulation mismatch at '+level.id);return a;
}
const featured=['thunder','vortex','nova','echo','rainbow','thunder','vortex','nova',null,'rainbow'];
const mechanisms={6:'portal',7:'burst',8:'burst',9:'lock',10:'fusion'};
assert.equal(ENERGY_LEVELS.length,10);assert.equal(new Set(ENERGY_LEVELS.map(l=>l.theme)).size,10);
for(const bad of [-1,0,.5,11,500,NaN]){assert.equal(getEnergyLevel(bad),undefined);assert.equal(energyThreeStarStrokes(bad),0);}
for(const level of ENERGY_LEVELS){
 const issues=geometry(level),sample=both(level,level.solution),near=both(level,off(level.solution));
 if(inspect){
  console.log('L'+level.id,level.nodes.length,JSON.stringify(issues),sample.phase,sample.remaining,'near',near.phase,near.remaining,'combo',sample.bestCombo,'score',sample.score,JSON.stringify(sample.trace.map(t=>[t.linked,t.combo,t.fusions,t.objectiveAfter,t.activatedPortals])));
  if(sample.remaining){console.log("remaining marked",sample.liveGoals);}
  continue;
 }
 assert.equal(issues.length,0,level.id+': '+issues.join('; '));assert.equal(level,getEnergyLevel(level.id));
 assert.equal(sample.phase,'won','unpaid candidate failed on '+level.id);assert.ok(sample.objective.complete);
 assert.equal(sample.remaining,0);assert.equal(sample.shots,level.solution.length,'authored redundant route '+level.id);
 assert.ok(sample.shots<=energyThreeStarStrokes(level.id)&&sample.shots<level.strokes);
 assert.equal(near.phase,'won','thumb offset misses at '+level.id);assert.equal(near.shots,sample.shots);
 if(featured[level.id-1]){assert.ok(sample.fusions.includes(featured[level.id-1]),'featured fusion missed '+level.id);}
 if(mechanisms[level.id]){assert.ok(sample.eventCounts[mechanisms[level.id]]>0,'missing '+mechanisms[level.id]);}
 const world=new EnergyWorld(level),before=world.nodes.map(n=>n.hp);
 for(let t=0;t<120;t++){world.update(1/60);}
 assert.deepEqual(world.nodes.map(n=>n.hp),before);assert.equal(world.phase,'ready');
 assert.equal(world.commit([p(4,8),p(61,8)]),false);assert.equal(world.strokes,level.strokes);
 // Deliberately graze one chip at its visible centre. No recipe should be a free win.
 const single=level.nodes.find(n=>n.kind==='plain')||level.nodes.find(n=>n.kind==='purple');
 const miss=both(level,[tapOn(single)]);assert.ok(miss.shots===1&&miss.phase==='ready'&&miss.remaining>0,'neutral swipe unexpectedly wins '+level.id);
 evidence.push({id:level.id,name:level.name,theme:level.theme,objective:level.objective,nodes:level.nodes.length,
  markedNodes:level.nodes.filter(n=>n.goal).length,stockStrokes:level.strokes,freeThreeStarPar:energyThreeStarStrokes(level.id),
  blankCostsZero:true,offsetRoute:{dx:6,dy:-5,won:true},singleChipControl:{chip:single.id,remaining:miss.remaining},candidate:sample});
}
if(inspect){process.exit(0);}
const l=id=>getEnergyLevel(id),first=evidence[0].candidate;
assert.ok(first.shots===1&&first.bestCombo>=20&&first.trace[0].linked.length===3);
assert.equal(new Set(ENERGY_LEVELS.map(a=>a.objective.kind)).size,8);
assert.ok(evidence[9].candidate.shots>=3&&evidence[9].candidate.trace.every(s=>s.objectiveAfter>s.objectiveBefore));
const controls={};
// The tutorial line succeeds in reverse too. First-use guidance is helpful, not a frame-perfect trick.
const opposite=both(l(1),[[...l(1).solution[0]].reverse()]);assert.equal(opposite.phase,'won');
controls.popcornReverse=opposite.trace[0].linked;
// An ordinary key can open the clocks, whereas a real wrong-order stroke cannot power its own lock.
const clocks=l(9),wrong=both(clocks,clocks.solution.map(route=>[...route].reverse()));
assert.ok(wrong.remaining>0&&wrong.phase!=='won'&&wrong.trace.every(s=>s.shownLocked.length===1));
controls.clockWrongOrder={remaining:wrong.remaining,rejected:wrong.trace.map(s=>s.shownLocked)};
controls.clockStartTimes=[0,.5,1.2,2.1].map(delay=>{const trial=both(clocks,clocks.solution,delay);assert.equal(trial.phase,'won');return {delay,shots:trial.shots};});
// Taking just four colors cannot discover rainbow; each of the ten real boards also has a valid, non-winning single-chip control above.
const prism=l(5),four=both(prism,[prism.solution[0].slice(0,4)]);assert.ok(!four.fusions.includes('rainbow')&&four.phase==='ready'&&four.remaining>0);
controls.prismFourColors={fusions:four.fusions,remaining:four.remaining,combo:four.bestCombo};
// Counterfactual postal route proves it is the paired mailbox, not a radius crossing the wall, that delivers the stamps.
const noMail={...l(6),nodes:l(6).nodes.map(n=>({...n,portal:undefined}))},stranded=both(noMail,noMail.solution);
assert.ok(stranded.remaining>0&&!stranded.eventCounts.portal);controls.unpairedPostboxRemaining=stranded.remaining;
// Optional upper-first cake route is also genuinely playable; all three tiers participate.
const cake=l(10),upsideDown=both(cake,[...cake.solution].reverse());assert.equal(upsideDown.phase,'won');assert.equal(upsideDown.shots,3);
controls.cakeTopFirst={shots:upsideDown.shots,objectiveByStroke:upsideDown.trace.map(t=>t.objectiveAfter)};
// A dexterous player can beat the ordinary two-stroke score order with a real needle route.
const race=l(7),nozzles=['little-fizz','berry-nozzle','paper-perforator','score-fountain'].map(id=>race.nodes.find(n=>n.id===id)).map(n=>p(n.x,n.y));
const shortcut=both(race,[nozzles]);
assert.equal(shortcut.phase,'won');assert.equal(shortcut.shots,1);assert.ok(shortcut.trace[0].pierced.includes('sugar-tape'));
const noHole=new EnergyWorld({...race,nodes:race.nodes.filter(n=>n.id!=='paper-perforator')}).preview(nozzles);
assert.ok(noHole.blocked&&!noHole.ids.includes('score-fountain'));
controls.fountainShortcut={score:shortcut.score,linked:shortcut.trace[0].linked,pierced:shortcut.trace[0].pierced,keylessRouteBlocked:true};
// The folded print's middle receiver sits off the straight chord: a bent and a straight gesture are different.
const print=l(4),bends=print.solution[0],straight=both(print,[[bends[0],bends[bends.length-1]]]);
assert.ok(straight.remaining>0&&straight.phase==='ready');controls.unbentEchoRemaining=straight.remaining;
const boss=evidence[9].candidate;
assert.ok(boss.trace[0].fusions.includes('rainbow')&&boss.trace[1].activatedPortals.includes('ribbon-1-2')&&boss.trace[2].fusions.includes('echo'));
assert.deepEqual(boss.trace.map(s=>s.objectiveAfter),[2,4,6]);assert.ok(evidence[7].candidate.liveGoals.length===0);
const noIcing={...cake,nodes:cake.nodes.map(n=>({...n,portal:undefined}))};
const brokenMiddle=both(noIcing,cake.solution);assert.ok(brokenMiddle.phase!=='won'&&brokenMiddle.remaining>0);
controls.bossWithoutIcingTunnel={remaining:brokenMiddle.remaining,surviving:brokenMiddle.liveGoals};
function reflected(level,flipX,flipY){
 const transform=a=>({...a,x:flipX?600-a.x:a.x,y:flipY?720-a.y:a.y});
 return {...level,nodes:level.nodes.map(n=>{
  const q=transform(n);
  if(q.move&&((flipX&&q.move.axis==='x')||(flipY&&q.move.axis==='y'))){
   q.move={...q.move,phase:(q.move.phase||0)+Math.PI};
  }
  return q;
 }),walls:(level.walls||[]).map(transform),solution:level.solution.map(s=>s.map(transform))};
}
// A mirrored tray is suitable for remixes even with moving locks: prove the route,
// don't assume a symmetric illustration implies symmetric physics.
controls.mirrorRoutes=ENERGY_LEVELS.map(level=>({id:level.id,transformations:[[false,false],[true,false],[false,true],[true,true]].map(([flipX,flipY])=>{
 const shape=reflected(level,flipX,flipY),attempt=both(shape,shape.solution);
 assert.equal(attempt.phase,'won','mirror '+level.id+' '+flipX+' '+flipY);
 return {flipX,flipY,shots:attempt.shots};
})}));
// No inventory, ad, revive, random solver, automatic target selection or skipped score thresholds.
const report={format:2,board:'600x720; bottom-left origin',source:'EnergyWorld fixed-step TS simulation; no Creator/device/ad certification',
 renderRates:[30,60],recipeCount:10,totalNodes:evidence.reduce((n,e)=>n+e.nodes,0),stages:evidence,controls};
const target=path.join(root,'docs/energy-candidate-replays.json');
if(process.argv.includes('--write')){fs.writeFileSync(target,JSON.stringify(report,null,2)+'\n');console.log('Wrote candidate evidence:',target);}
else{assert.deepEqual(report,JSON.parse(fs.readFileSync(target,'utf8')),'curated evidence changed; inspect the routes before regeneration');}
console.table(evidence.map(e=>({id:e.id,name:e.name,chips:e.nodes,mission:e.objective.kind,goal:e.objective.target,freeShots:e.candidate.shots,combo:e.candidate.bestCombo})));
console.log('PASS: 10 actual free three-star routes at 30/60 Hz with matching body/event traces; 10 thumb-offset wins, 10 no-win chip controls, 40 mirror layouts, all 5 fusions, 8 objectives and portal/lock/echo/ink counterfactuals. Source adapter only.');
