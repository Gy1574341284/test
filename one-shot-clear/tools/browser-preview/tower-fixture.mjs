// Source-level headless harness. The Cocos project is not built or exported; temporary modules
// use the official @cocos/box2d dependency and the same development adapter as the browser.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
const here=path.dirname(fileURLToPath(import.meta.url)),base=path.resolve(here,'../..'),req=createRequire(import.meta.url);
const ts=req('typescript'),shim=pathToFileURL(path.join(here,'cc-shim.mjs')).href;
globalThis.box2d=req(path.join(path.dirname(req.resolve('@cocos/box2d')),'build/box2d/box2d.umd.js'));
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'osc-tower-test-'));
process.on('exit',()=>fs.rmSync(temp,{recursive:true,force:true}));
for(const p of ['model/GameSession','model/ReactionQueue','tower/TowerTypes','tower/TowerLevels','tower/TowerWorld']){
 const src=fs.readFileSync(path.join(base,'assets/scripts',p+'.ts'),'utf8');
 const js=ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext}}).outputText.replace(/from\s*['"]([^'"]+)['"]/g,(m,s)=>s==='cc'?"from '"+shim+"'":s.startsWith('.')?"from '"+s+".mjs'":m);
 const dst=path.join(temp,p+'.mjs');fs.mkdirSync(path.dirname(dst),{recursive:true});fs.writeFileSync(dst,js);
}
const imp=p=>import(pathToFileURL(path.join(temp,p+'.mjs')));
const {Node,resetTestPhysics}=await import(shim),{GameSession}=await imp('model/GameSession'),{adaptTowerLevel}=await imp('tower/TowerTypes'),{TowerWorld}=await imp('tower/TowerWorld');
export const levelsModule=await imp('tower/TowerLevels');
const legacy=JSON.parse(fs.readFileSync(path.join(base,'assets/resources/levels/chapter-01.json')));
export function scene(plan){
 resetTestPhysics();const s=new GameSession(adaptTowerLevel(plan,legacy[plan.id-1]||legacy[0]),'tower'),w=new TowerWorld(new Node('toy bench'),s,plan);
 return {s,w};
}
export function settle(ctx,fps=60,cb){
 let frames=0;
 for(;ctx.s.phase==='flight'&&frames<12*fps;frames++){ctx.w.update(1/fps);if(cb){cb(ctx,frames);}}
 return frames;
}
export function replay(plan,shots,fps=60,cb){
 const {s,w}=scene(plan);try{
  for(const shot of shots){if(!w.fire(shot)){break;}settle({s,w},fps,cb);}
  return {phase:s.phase,ammo:s.ammo,remaining:s.remaining,ticks:s.tick,
   pieces:w.pieces.map(p=>({id:p.id,x:+p.x.toFixed(2),y:+p.y.toFixed(2),angle:+p.angle.toFixed(2),hp:p.hp,broken:p.broken,fallen:p.fallen})),
   goals:s.targets.map(t=>({id:t.id,hp:t.hp}))};
 }finally{w.destroy();}
}
