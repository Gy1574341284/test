// End-to-end source-adapter regression. No Creator build or WeChat SDK.
import assert from 'node:assert/strict';
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';import {createRequire} from 'node:module';
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'../..'),req=createRequire(import.meta.url),ts=req('typescript');
globalThis.box2d=req(path.join(path.dirname(req.resolve('@cocos/box2d')),'build/box2d/box2d.umd.js'));
const storage=new Map();
Object.defineProperty(globalThis,'localStorage',{value:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},configurable:true});
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'osc-tower-entry-')),shim=pathToFileURL(path.join(here,'cc-shim.mjs')).href;
function convert(dir,rel=''){
 for(const ent of fs.readdirSync(dir,{withFileTypes:true})){
  if(ent.isDirectory()){convert(path.join(dir,ent.name),path.join(rel,ent.name));continue;}
  if(!ent.name.endsWith('.ts'))continue;
  const source=fs.readFileSync(path.join(dir,ent.name),'utf8');
  const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext,experimentalDecorators:true}}).outputText.replace(/from\s*['"]([^'"]+)['"]/g,(m,p)=>p==='cc'?"from '"+shim+"'":p.startsWith('.')?"from '"+p+".mjs'":m);
  fs.mkdirSync(path.join(tmp,rel),{recursive:true});fs.writeFileSync(path.join(tmp,rel,ent.name.replace(/\.ts$/,'.mjs')),js);
 }
}
convert(path.join(root,'assets/scripts'));
const {Node,bindInput,resetTestPhysics}=await import(shim),{GameRoot}=await import(pathToFileURL(path.join(tmp,'GameRoot.mjs')).href),{TowerWorld}=await import(pathToFileURL(path.join(tmp,'tower/TowerWorld.mjs')).href);
const scene=new Node('GameRoot'),app=scene.addComponent(GameRoot),canvas=new EventTarget();
canvas.getBoundingClientRect=()=>({left:0,top:0,width:720,height:1280});canvas.setPointerCapture=()=>{};
const stop=bindInput(canvas,scene),originalFetch=globalThis.fetch;
globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(root,String(url).slice(1)),'utf8'))});
const click=(x,y)=>{dispatch('pointerdown',x,y);dispatch('pointerup',x,y);};
const dispatch=(type,x,y)=>{const e=new Event(type);Object.assign(e,{pointerId:17,pointerType:'mouse',button:0,clientX:x,clientY:y});canvas.dispatchEvent(e);};
const tick=(n)=>{for(let i=0;i<n;i++)app.update(1/60);};
const wait=()=>new Promise(r=>setImmediate(r));
try{
 resetTestPhysics();app.onLoad();app.previewTowerHome();assert.equal(app.mode,'tower');assert.notEqual(app.towerSave,app.classicSave);
 app.classicSave.win(1,3,false);assert.equal(app.classicSave.data.coins,30);assert.equal(app.towerSave.data.coins,0);
 click(360,805);await wait();assert.ok(app.world instanceof TowerWorld);assert.equal(app.session.level.id,1);
 tick(180);assert.ok(app.world.ready,'first tower must be settled and ready');assert.equal(app.session.remaining,app.session.level.targetCount,'no spontaneous win or broken goals in ready');
 const plan=app.plan,origin=plan.launcher;assert.ok(plan.pieces.length>=20);const before=app.session.ammo,poses=app.world.pieces.map(p=>[p.id,p.x,p.y,p.angle]);
 // Use a recorded solution if present. Without a proof file this still checks input and physical motion.
 let shot;
 const proofPath=process.argv[2]||path.join(root,'docs/tower-candidate-replays.json');
 if(fs.existsSync(proofPath)){const report=JSON.parse(fs.readFileSync(proofPath,'utf8'));const rows=Array.isArray(report)?report:report.stages||report.rows||report.levels||report.results;const row=rows.find(r=>r.id===1||r.level===1),raw=row?.shots?.[0]||row?.solution?.[0];if(raw)shot={angle:raw.angleRad??raw.angle,speed:raw.speed};}
 if(!shot)shot={angle:.23,speed:27};
 const distance=Math.max(15,(shot.speed-13)/.12),x=60+origin.x,y=968-origin.y;
 const endX=x-Math.cos(shot.angle)*distance,endY=y+Math.sin(shot.angle)*distance;
 dispatch('pointerdown',x,y);dispatch('pointermove',endX,endY);app.update(1/60);dispatch('pointerup',endX,endY);await Promise.resolve();
 assert.equal(app.session.ammo,before-1,'one and only one projectile deducted');
 assert.equal(app.shotCount,1);
 assert.equal(app.session.phase,'flight');tick(90);
 const after=app.world.pieces;assert.ok(after.some(p=>{const prev=poses.find(a=>a[0]===p.id);return prev&&(Math.abs(p.x-prev[1])>2||Math.abs(p.y-prev[2])>2||Math.abs(p.angle-prev[3])>3||p.broken||p.fallen);}), 'real dynamic structures must move or break');
 tick(240);assert.equal(app.session.phase,'won');assert.equal(app.session.remaining,0);assert.equal(app.towerSave.data.unlockedLevel,2);assert.equal(app.towerSave.data.coins,55);assert.equal(app.towerSave.fragments,4);assert.ok(app.towerSave.hasTowerObjective(1,'noProps'));assert.ok(app.towerSave.hasTowerObjective(1,'oneShot80'));assert.equal(app.classicSave.data.coins,30);console.log('PASS tower home starts actual Box2D board, stable before shot, pointer releases once, physical collapse and reward settle; classic save unchanged');
 // Stage 2 presents the complimentary split lesson and validates the actual slot control.
 app.showHome();click(360,805);await wait();assert.equal(app.plan.id,2);assert.ok(app.loadoutOverlay);assert.deepEqual([...app.loadout.selected],['split']);
 click(360,864);assert.ok(!app.loadout.locked&&!app.overlay);
 assert.equal(app.towerSave.data.inventory.split,0);
 click(213,1120);assert.ok(app.session.queuedSplit);assert.equal(app.towerSave.data.inventory.split,0);
 assert.equal(app.loadout.used.length,1);click(213,1120);assert.equal(app.loadout.used.length,1);
 tick(60);const launch=app.plan.launcher;
 dispatch('pointerdown',60+launch.x,968-launch.y);dispatch('pointermove',60+launch.x-113,968-launch.y+37);dispatch('pointerup',60+launch.x-113,968-launch.y+37);await Promise.resolve();
 assert.equal(app.world.projectiles.length,3);assert.ok(app.loadout.locked);tick(600);assert.equal(app.session.phase,'won');assert.equal(app.session.stars,3);assert.equal(app.towerSave.data.inventory.split,0);assert.ok(app.towerSave.hasTowerObjective(2,'oneShot80'));assert.ok(!app.towerSave.hasTowerObjective(2,'noProps'));console.log('PASS stage 2 free trial loadout, one slot used, no inventory debit, actual three projectiles, 3-star win and 80% badge');
 // Switch to classic and confirm existing campaign remains available while tower state persists independently.
 app.showHome();click(224,1162);assert.equal(app.mode,'classic');assert.equal(app.save.data.unlockedLevel,2);click(360,805);await wait();tick(40);assert.equal(app.session.level.id,2);assert.ok(!(app.world instanceof TowerWorld));console.log('PASS legacy 500-level campaign and progress remain available');
}finally{app.onDestroy();stop();scene.destroy();globalThis.fetch=originalFetch;fs.rmSync(tmp,{recursive:true,force:true});}
