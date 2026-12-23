// 独立数据校验；只在内存转译关卡表，不构建 Creator 项目。node tools/browser-preview/verify-tower-levels.mjs
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),ts=require('typescript');
const source=readFileSync(new URL('../../assets/scripts/tower/TowerLevels.ts',import.meta.url),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext}}).outputText;
const {getTowerLevel}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
assert.equal(getTowerLevel(0),undefined);assert.equal(getTowerLevel(11),undefined);assert.equal(getTowerLevel(500),undefined);
const themes=new Set(),floor=(p)=>p.y-p.h/2,ceiling=(p)=>p.y+p.h/2;
const contactWidth=(a,b)=>Math.min(a.x+a.w/2,b.x+b.w/2)-Math.max(a.x-a.w/2,b.x-b.w/2);
const levels=[];
for(let id=1;id<=10;id++){
  const t=getTowerLevel(id),goals=t.pieces.filter(p=>p.goal);
  assert.equal(t.id,id);assert.ok(t.ammo>=1&&t.ammo<=3);assert.ok(!themes.has(t.theme));themes.add(t.theme);
  assert.ok(!t.pieces.some(p=>p.goal&&p.fixed));assert.ok(goals.length>=2);assert.ok(t.pieces.length>=30);
  assert.equal(new Set(t.pieces.map(p=>p.id)).size,t.pieces.length);
  for(const p of t.pieces){
    assert.ok(p.w>=12&&p.h>=10&&p.x-p.w/2>=0&&p.x+p.w/2<=600&&floor(p)>=0&&ceiling(p)<=600,p.id+' bounds');
    assert.ok(p.hp>=1&&Number.isInteger(p.hp),p.id+' HP');
    if(floor(p)>0){assert.ok(t.pieces.some(q=>q!==p&&Math.abs(ceiling(q)-floor(p))<0.01&&contactWidth(p,q)>2),p.id+' floating');}
    for(const q of t.pieces){
      if(q===p){continue;}
      const depth=Math.min(ceiling(p),ceiling(q))-Math.max(floor(p),floor(q));
      assert.ok(depth<0.01||contactWidth(p,q)<0.01,p.id+'/'+q.id+' overlap '+contactWidth(p,q)+' x '+depth);
    }
    const dx=Math.max(Math.abs(t.launcher.x-p.x)-p.w/2,0),dy=Math.max(Math.abs(t.launcher.y-p.y)-p.h/2,0);
    assert.ok(Math.hypot(dx,dy)>13,p.id+' blocks launcher');
  }
  levels.push({id,name:t.name,pieces:t.pieces.length,dynamic:t.pieces.filter(p=>!p.fixed).length,goals:goals.length,ammo:t.ammo});
}
console.table(levels);
