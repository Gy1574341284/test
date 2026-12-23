// Verify (or explicitly regenerate) the ten authored recipes against the real TS simulation.
// This is a source-level Node check. It does not build a Creator or WeChat package.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const ts=createRequire(import.meta.url)('typescript');
const root=fileURLToPath(new URL('../..',import.meta.url));
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'osc-energy-recipes-'));
process.on('exit',()=>fs.rmSync(dir,{recursive:true,force:true}));
for(const name of ['EnergyTypes','EnergyLevels','EnergyWorld']){
  const src=fs.readFileSync(path.join(root,'assets/scripts/energy',name+'.ts'),'utf8');
  const js=ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext}}).outputText
    .replace(/from\s*['"]\.\/(Energy\w+)['"]/g,(_m,n)=>"from './"+n+".mjs'");
  fs.writeFileSync(path.join(dir,name+'.mjs'),js);
}
const {getEnergyLevel,ENERGY_LEVELS,energyThreeStarStrokes}=await import(pathToFileURL(path.join(dir,'EnergyLevels.mjs')));
const {EnergyWorld}=await import(pathToFileURL(path.join(dir,'EnergyWorld.mjs')));
const sha=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const p=(x,y)=>({x,y}),r=n=>n.radius??(n.kind==='plain'?18:22);
const bodies=w=>w.nodes.map(n=>[n.id,+n.x.toFixed(5),+n.y.toFixed(5),n.active,n.hp]);
const stages=[];

function geometry(level){
  const {nodes,walls=[]}=level;
  assert.ok(level.nodes.length>=10&&level.nodes.length<=28,'10–28 pieces per board');
  assert.equal(new Set([...nodes,...walls].map(n=>n.id)).size,nodes.length+walls.length);
  assert.ok(nodes.some(n=>n.kind!=='plain')&&nodes.filter(n=>n.goal).length>=5);
  assert.ok(level.hint&&level.theme&&level.solution?.length&&level.solution.length<=level.strokes);
  assert.ok(level.maxLinks>=2&&level.maxLinks<=5&&level.maxLength>0);
  for(const s of level.solution){
    for(const a of s){assert.ok(Number.isFinite(a.x)&&a.x>=0&&a.x<=600&&Number.isFinite(a.y)&&a.y>=0&&a.y<=720);}
  }
  // Swept envelopes also have to be touchable: an oscillating chip cannot sit inside another chip or shelf.
  for(let i=0;i<nodes.length;i++){
    const n=nodes[i],ax=n.move?.axis==='x'?n.move.amplitude:0,ay=n.move?.axis==='y'?n.move.amplitude:0;
    assert.ok(n.x-r(n)-ax>=0&&n.x+r(n)+ax<=600&&n.y-r(n)-ay>=0&&n.y+r(n)+ay<=720,n.id+' leaves the board');
    for(const w of walls){
      const dx=Math.max(0,Math.abs(n.x-w.x)-w.w/2-ax),dy=Math.max(0,Math.abs(n.y-w.y)-w.h/2-ay);
      assert.ok(Math.hypot(dx,dy)>=r(n),level.id+': '+n.id+' intersects '+w.id);
    }
    for(const q of nodes.slice(0,i)){
      const ax2=q.move?.axis==='x'?q.move.amplitude:0,ay2=q.move?.axis==='y'?q.move.amplitude:0;
      const dx=Math.max(0,Math.abs(n.x-q.x)-ax-ax2),dy=Math.max(0,Math.abs(n.y-q.y)-ay-ay2);
      assert.ok(Math.hypot(dx,dy)>=r(n)+r(q),level.id+': '+n.id+' overlaps '+q.id);
    }
  }
}
// Sample both render rates on the same 30 Hz wall-clock boundaries before the next player input.
function run(level,strokes,fps=60,initialWait=0){
  const w=new EnergyWorld(level),out=[],events=[];
  for(let i=0;i<Math.round(initialWait*30);i++){
    for(let k=0;k<fps/30;k++){w.update(1/fps);}
  }
  for(const route of strokes){
    const points=typeof route==='function'?route(w):route;
    const preview=w.preview(points),before=w.remaining;assert.ok(w.commit(points),'valid gesture required in '+level.name);
    const ev=[];let frames30=0;
    while(w.phase==='resolving'&&frames30<900){
      for(let k=0;k<fps/30;k++){w.update(1/fps);ev.push(...w.drainEvents());}
      frames30++;
    }
    assert.notEqual(w.phase,'resolving','event queue hung in '+level.name);
    events.push(...ev);out.push({points,linked:preview.ids,pierced:preview.piercedWalls,remaining:w.remaining,
      sealsFreed:before-w.remaining,combo:w.combo,frames30,eventKinds:[...new Set(ev.map(e=>e.kind))].sort()});
  }
  assert.equal(w.usedProps.length,0);assert.equal(w.revived,false);
  return {phase:w.phase,remaining:w.remaining,score:w.score,bestCombo:w.bestCombo,shots:w.shotsUsed,
    strokesLeft:w.strokes,poseDigest:sha(bodies(w)),effectDigest:sha(events),trace:out};
}
function both(level,strokes,initialWait=0){
  const a=run(level,strokes,30,initialWait),b=run(level,strokes,60,initialWait);
  assert.deepEqual(a,b,'30/60 Hz diverged on '+level.name);return a;
}
const intro={1:'burst',2:'spark',3:'spark',4:'pull',5:'boost',6:'spark',7:'spark',8:'burst',9:'freeze',10:'boost'};
assert.equal(ENERGY_LEVELS.length,10);assert.equal(new Set(ENERGY_LEVELS.map(l=>l.theme)).size,10);
for(const bad of [-1,0,0.3,11,500,NaN]){assert.equal(getEnergyLevel(bad),undefined);assert.equal(energyThreeStarStrokes(bad),0);}
for(let id=1;id<=10;id++){
  const level=getEnergyLevel(id);assert.equal(level.id,id);geometry(level);
  const w=new EnergyWorld(level),initial=w.nodes.map(n=>n.hp);w.update(.125);
  for(let t=0;t<120;t++){w.update(1/60);}
  assert.equal(w.phase,'ready');assert.deepEqual(w.nodes.map(n=>n.hp),initial);
  assert.equal(w.commit([p(4,12),p(63,12)]),false);assert.equal(w.strokes,level.strokes);
  const sample=both(level,level.solution);assert.equal(sample.phase,'won',level.name+': pinned line incomplete');
  assert.equal(sample.remaining,0);assert.ok(sample.shots>0&&sample.shots<=level.strokes);
  assert.ok(sample.trace.some(s=>s.eventKinds.includes(intro[id])),level.name+': featured effect not exercised');
  const offset=level.solution.map(stroke=>stroke.map(n=>p(n.x+6,n.y-5)));
  assert.equal(both(level,offset).phase,'won','unreasonably brittle touch geometry at '+id);
  const seal=level.nodes.find(n=>n.goal&&n.kind==='plain');
  const miss=both(level,[[p(seal.x-12,seal.y),p(seal.x+12,seal.y)]]);
  assert.notEqual(miss.phase,'won');assert.ok(miss.remaining>0,'one random sugar-chip touch must not clear '+id);
  stages.push({id,name:level.name,nodes:level.nodes.length,goals:w.totalGoals,strokes:level.strokes,threeStarPar:energyThreeStarStrokes(id),
    blankSwipeSpent:0,offCenterLineWon:true,directChipRemaining:miss.remaining,candidate:sample});
}

const l2=getEnergyLevel(2),l4=getEnergyLevel(4),l5=getEnergyLevel(5),l7=getEnergyLevel(7),l8=getEnergyLevel(8),
      l9=getEnergyLevel(9),l10=getEnergyLevel(10);
const reversed=stroke=>[...stroke].reverse();
const butterfly=both(l2,l2.solution.map(reversed));assert.equal(butterfly.phase,'won');
const magnetReverse=both(l4,l4.solution.map(reversed));assert.equal(magnetReverse.phase,'ready');assert.equal(magnetReverse.strokesLeft,1);assert.equal(magnetReverse.remaining,6);
const boostLate=both(l5,l5.solution.map(reversed));assert.equal(boostLate.remaining,8);
const noPrint=both(l7,[[p(96,292),p(96,307),p(164,478)]]);
assert.equal(noPrint.remaining,5);assert.equal(stages[6].candidate.trace[0].linked.length,3);
const upsideDown=both(l8,[l8.solution[1],l8.solution[0]]);assert.equal(upsideDown.phase,'won');

// L9 is also playable when the user starts at a different time. Read the two *visible* frozen bead positions.
function getBeads(w){assert.ok(w.frozen,'ice should leave a window to draw the next line');return ['bead-left','bead-right'].map(id=>{
  const bead=w.nodes.find(n=>n.id===id);return p(bead.x,bead.y);
});}
const movingChecks=[0,.6,1.6,2.4].map(delay=>{
  const t=both(l9,[l9.solution[0],getBeads],delay);assert.equal(t.phase,'won','freeze lesson depends on startup timing');
  return {delay,heldBeadY:t.trace[1].points[0].y};
});
assert.ok(new Set(movingChecks.map(x=>Math.round(x.heldBeadY))).size>=3);
const finaleShort=both(l10,[l10.solution[0],[p(150,560),p(84,484)]]);
assert.equal(finaleShort.phase,'won');assert.equal(finaleShort.shots,2);assert.ok(finaleShort.trace[0].pierced.includes('paper'));
const dividerControl=new EnergyWorld(l10).preview([p(127,354),p(165,390),p(405,395)]);
assert.ok(dividerControl.blocked&&!dividerControl.piercedWalls.length&&!dividerControl.ids.includes('big-vat'));

for(const stage of stages){
  const route=stage.id===10?finaleShort:stage.candidate;
  assert.ok(Number.isInteger(stage.threeStarPar)&&stage.threeStarPar>=1&&stage.threeStarPar<=stage.strokes);
  assert.ok(route.phase==='won'&&route.shots<=stage.threeStarPar,'no unpaid 3-star sample for '+stage.name);
}
const report={format:1,board:'600x720, bottom-left origin',source:'EnergyWorld fixed-step source adapter; no inventory, ad, revive or device SDK',
  recipeCount:10,totalNodes:stages.reduce((n,l)=>n+l.nodes,0),goalSeals:stages.reduce((n,l)=>n+l.goals,0),
  renderRates:[30,60],stages,alternatives:{butterflyBackwards:butterfly.shots,magnetWrongOrderRemaining:magnetReverse.remaining,
    violetWrongOrderRemaining:boostLate.remaining,withoutMirrorRemaining:noPrint.remaining,topKilnFirst:upsideDown.shots,
    iceAtDifferentStartTimes:movingChecks,finaleEfficient:finaleShort,withoutPaperNeedleBlocked:dividerControl.blocked}};
const target=path.join(root,'docs/energy-candidate-replays.json');
if(process.argv.includes('--write')){
  fs.writeFileSync(target,JSON.stringify(report,null,2)+'\n');console.log('Updated explicitly requested record:',target);
}else{
  assert.deepEqual(report,JSON.parse(fs.readFileSync(target,'utf8')),'level or physics changed: inspect before updating the candidate record');
}
console.table(stages.map(s=>({id:s.id,name:s.name,nodes:s.nodes,goals:s.goals,shots:s.candidate.shots,threeStar:s.threeStarPar,bestCombo:s.candidate.bestCombo})));
console.log('PASS 10/10 recipes with free gestures at 30/60 Hz, full body/event digest parity, ten near-offset successes and ten partial controls.');
console.log('PASS reverse/ordering, mirror left-vs-right, kiln order, moving starts, paper barrier, 3-stroke finale + 2-stroke shortcut, every 3-star recipe feasible without props. Source adapter only.');
