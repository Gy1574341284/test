// 源码回放，不构建或导出工程。完整验证：node tools/browser-preview/verify-tower-replays.mjs
// 物理/关卡有意调整后可带 --write 更新实测报告，再人工审阅差异。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {levelsModule,scene,settle} from './tower-fixture.mjs';
const out=new URL('../../docs/tower-candidate-replays.json',import.meta.url);
const routes=[
 [[.17,23]], [[.17,23]], [[.1992,23],[.6823,25]], [[.1837,23]],
 [[.3277,23],[.5072,25]], [[.3138,23]], [[.17,23],[.4305,25]], [[.466,23]],
 [[.17,23],[.591,25]], [[.17,23],[.5086,25]]
];
const expectedAfter=[[0],[0],[1,0],[0],[1,0],[0],[1,0],[0],[1,0],[1,0]];
const lowFirst=[0,0,1,0,1,1,1,3,1,1];
const radToDeg=180/Math.PI,round=n=>Math.round(n*100)/100;

function run(plan,shots,fps){
  const ctx=scene(plan),{w,s}=ctx,initial=w.pieces.map(q=>({...q}));
  const after=[],sequence=[],dim=initial.filter(q=>q.goal).length,marks=new Set();
  let maxSeesaw=0,seenMoving=0;
  try{
    for(let n=0;n<fps*2;n++){w.update(1/fps);}
    assert.equal(s.phase,'ready');assert.equal(s.remaining,dim);
    assert.ok(w.pieces.every(q=>!q.broken&&!q.fallen));
    for(const [angle,speed] of shots){
      assert.equal(w.fire({angle,speed}),true);
      settle(ctx,fps,()=>{
        for(let i=0;i<w.pieces.length;i++){
          const q=w.pieces[i],r=initial[i],delta=Math.hypot(q.x-r.x,q.y-r.y);
          if(q.id==='t5-seesaw'){maxSeesaw=Math.max(maxSeesaw,Math.abs(q.angle-r.angle));}
          if(plan.id===6&&q.id.includes('-stick')&&!marks.has(q.id)&&(q.broken||Math.abs(q.angle-r.angle)>8||Math.abs(q.x-r.x)>8)){
            sequence.push({piece:q.id,tick:s.tick});marks.add(q.id);
          }
          if(!q.fixed&&delta>20){seenMoving++;}
        }
      });
      assert.notEqual(s.phase,'flight');after.push(s.remaining);
    }
    for(let f=0;w.settling&&f<fps*3;f++){w.update(1/fps);}
    assert.equal(w.settling,false);
    const shifted=w.pieces.filter((p,i)=>!p.fixed&&Math.hypot(p.x-initial[i].x,p.y-initial[i].y)>20).length;
    const debris=w.pieces.filter(p=>p.fallen||p.broken).length;
    const position=w.pieces.map(p=>({id:p.id,x:round(p.x),y:round(p.y),angle:round(p.angle),broken:p.broken,fallen:p.fallen,hp:p.hp}));
    const goalDrift=Math.max(...w.pieces.map((p,i)=>p.goal?Math.hypot(p.x-initial[i].x,p.y-initial[i].y):0));
    return {remaining:s.remaining,after,phase:s.phase,ammo:s.ammo,tick:s.tick,goalHp:s.targets.map(q=>q.hp),position,
      debris,shifted,goalDrift:round(goalDrift),sequence,maxSeesaw:round(maxSeesaw),seenMoving};
  }finally{w.destroy();}
}
const stages=[];
for(let id=1;id<=10;id++){
  const t=levelsModule.getTowerLevel(id),shots=routes[id-1],a=run(t,shots,60),b=run(t,shots,30);
  assert.deepEqual(a.after,expectedAfter[id-1],'L'+id+' 60 Hz sequence');assert.deepEqual(b.after,a.after);
  assert.equal(a.phase,'won');assert.equal(b.phase,'won');assert.equal(a.ammo,t.ammo-shots.length);
  assert.equal(a.ammo,b.ammo);assert.equal(a.tick,b.tick);assert.deepEqual(a.goalHp,b.goalHp);assert.deepEqual(a.position,b.position,'whole-scene pose after settling');
  assert.ok(a.debris>=10&&a.shifted>=5&&a.seenMoving>0,'at least five distinct physical bodies should travel, not fade in place');
  // 射向装置反方向仍让 Box2D 正常运行。可检出“只要发球就自动倒／自动给分”。
  const miss=run(t,[[Math.PI-.17,23]],60);
  assert.equal(miss.remaining,t.pieces.filter(q=>q.goal).length);assert.equal(miss.debris,0);assert.ok(miss.goalDrift<9);
  const low=run(t,[[.17,23]],60);assert.equal(low.remaining,lowFirst[id-1],'L'+id+' low-shot reference');
  const s={id,name:t.name,theme:t.theme,bodies:t.pieces.length,dynamicBodies:t.pieces.filter(q=>!q.fixed).length,
    goals:t.pieces.filter(q=>q.goal).length,standardBalls:t.ammo,
    shots:shots.map(([angle,speed])=>({angleRad:angle,angleDeg:round(angle*radToDeg),speed})),remainingAfter:a.after,
    at30:{phase:b.phase,ticks:b.tick,ammo:b.ammo},at60:{phase:a.phase,ticks:a.tick,ammo:a.ammo},
    sameAllSettledBodyPoses:true,affectedBodies:a.debris,bodiesTravellingOver20px:a.shifted,
    lowShotRemaining:low.remaining,missRemaining:miss.remaining,missMaxGoalDriftPx:miss.goalDrift};
  if(id===5){assert.ok(a.maxSeesaw>12,'seesaw must physically pivot');s.firstFlightSeesawRotationDeg=a.maxSeesaw;}
  if(id===6){
    assert.deepEqual(a.sequence.map(q=>q.piece),Array.from({length:7},(_,i)=>'t6-stick'+i));
    assert.ok(a.sequence.every((q,i)=>i===0||q.tick>a.sequence[i-1].tick));
    s.firstDisturbancePerDominoAt60=a.sequence;
  }
  stages.push(s);
  console.log('PASS',id,t.name,a.after.join(' → '),'| 30/60 Hz',a.tick,'ticks | loose/broken',a.debris);
}
const report={scope:'Standard ball only, no props / ads / revival; actual gameplay source with official @cocos/box2d 1.0.1 development adapter. Candidate replays, not Creator/WeChat device certification.',
  referenceLowShot:{angleRad:.17,speed:23},referenceMiss:{angleRad:Math.PI-.17,speed:23},stages};
if(process.argv.includes('--write')){fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');}
else if(fs.existsSync(out)){assert.deepEqual(JSON.parse(fs.readFileSync(out,'utf8')),report,'candidate report stale; rerun with --write after reviewing the change');}
