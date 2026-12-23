import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const load=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),'utf8'));
const all=[];
for(let c=1;c<=10;c++) {
 const levels=load('../assets/resources/levels/chapter-'+String(c).padStart(2,'0')+'.json');
 assert.equal(levels.length,50);
 for(const l of levels){
  assert.equal(l.id,all.length+1);
  assert.equal(l.chapter,c);
  assert.equal(l.targets.length,l.targetCount);
  assert.ok(l.status==='draft'||l.status==='verified');
  assert.ok(Number.isInteger(l.seed)&&Number.isInteger(l.ammo)&&l.ammo>0);
  const ids=new Set(l.targets.map(t=>t[0]));
  assert.equal(ids.size,l.targetCount);assert.ok(ids.has(l.key)&&ids.has(l.secondary));
  for(const a of l.targets){
   assert.ok(a[1]>=12&&a[1]<=88&&a[2]>=24&&a[2]<=88);
   assert.ok(['橙','黄','绿','紫','蓝'].includes(a[3])&&Number.isInteger(a[4])&&a[4]>0);
   for(const b of l.targets)if(a!==b)assert.ok(Math.hypot(a[1]-b[1],a[2]-b[2])>=8);
  }
  all.push(l);
 }
}
assert.equal(all.length,500);
assert.equal(all.reduce((n,l)=>n+l.targetCount,0),6250);
const audit=load('../docs/candidate-validation.json');
assert.equal(audit.corrections.length,65);
for(const c of audit.corrections)assert.deepEqual(all[c.id-1].targets.find(t=>t[0]===c.target).slice(1,3),c.after);
console.log('PASS: 500 candidate levels / 6250 targets, geometry checks, 65 recorded corrections. This does NOT certify replay solvability.');
