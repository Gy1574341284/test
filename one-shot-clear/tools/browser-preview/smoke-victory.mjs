import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'../..'),req=createRequire(import.meta.url),ts=req('typescript');
globalThis.box2d=req(path.join(path.dirname(req.resolve('@cocos/box2d')),'build/box2d/box2d.umd.js'));
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'osc-victory-')),shim=pathToFileURL(path.join(here,'cc-shim.mjs')).href;
try{
 const compiled=ts.transpileModule(fs.readFileSync(path.join(root,'assets/scripts/view/VictoryFX.ts'),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext}}).outputText.replace(/from\s*['"]cc['"]/g,"from '"+shim+"'");
 const f=path.join(tmp,'VictoryFX.mjs');fs.writeFileSync(f,compiled);
 const {VictoryFX}=await import(pathToFileURL(f).href),{Graphics}=await import(shim);
 for(const low of [false,true]){
  const fx=new VictoryFX(()=>low),g=new Graphics();
  fx.beginCoins([{x:30,y:-10},{x:80,y:200}],70,30,{x:143,y:516});
  let old=70,arrivals=0,frames=0;
  for(let j=0;j<130;j++){const s=fx.updateCoins(g,1/60);assert.ok(s.balance>=old);assert.ok(s.balance<=100);old=s.balance;if(s.arrived)arrivals++;if(g.ops.length)frames++;}
  assert.equal(old,100);assert.ok(arrivals>=3);assert.ok(frames>20);
  fx.beginCelebration(3);let stars=[];
  for(let j=0;j<155;j++){const s=fx.updateCelebration(g,1/60);if(s.star)stars.push(s.star);assert.ok(Number.isFinite(s.titleScale));}
  assert.deepEqual(stars,[1,2,3]);
  fx.beginCoins([],100,0,{x:0,y:0});assert.equal(fx.updateCoins(g,0).balance,100);assert.equal(g.ops.length,0);
  fx.beginCelebration(2);stars=[];for(let j=0;j<120;j++){const s=fx.updateCelebration(g,1/60);if(s.star)stars.push(s.star);}assert.deepEqual(stars,[1,2]);
  fx.clear();assert.equal(fx.updateCelebration(g,1/60).complete,true);
  console.log('PASS',low?'low quality reward':'normal quality reward', 'monotonic exact balance; 3/2 earned stars sequential; zero reward no coin; cleanup');
 }
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
