// End-to-end Cocos source adapter: actual default GameRoot, canvas pointers, no Creator build.
import assert from 'node:assert/strict';
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';import {createRequire} from 'node:module';
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'../..'),req=createRequire(import.meta.url),ts=req('typescript');
globalThis.box2d=req(path.join(path.dirname(req.resolve('@cocos/box2d')),'build/box2d/box2d.umd.js'));
const kv=new Map();Object.defineProperty(globalThis,'localStorage',{value:{getItem:k=>kv.get(k)??null,setItem:(k,v)=>kv.set(k,v)},configurable:true});
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'osc-energy-entry-')),shim=pathToFileURL(path.join(here,'cc-shim.mjs')).href;
function convert(dir,rel=''){for(const e of fs.readdirSync(dir,{withFileTypes:true})){if(e.isDirectory()){convert(path.join(dir,e.name),path.join(rel,e.name));continue;}if(!e.name.endsWith('.ts'))continue;
 const js=ts.transpileModule(fs.readFileSync(path.join(dir,e.name),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext,experimentalDecorators:true}}).outputText.replace(/from\s*['"]([^'"]+)['"]/g,(m,p)=>p==='cc'?"from '"+shim+"'":p.startsWith('.')?"from '"+p+".mjs'":m);
 fs.mkdirSync(path.join(tmp,rel),{recursive:true});fs.writeFileSync(path.join(tmp,rel,e.name.replace(/\.ts$/,'.mjs')),js);}}
convert(path.join(root,'assets/scripts'));
const {Node,bindInput,game,Game,resetTestPhysics}=await import(shim);
const {GameRoot}=await import(pathToFileURL(path.join(tmp,'GameRoot.mjs')).href);
const {EnergySave}=await import(pathToFileURL(path.join(tmp,'energy/EnergySave.mjs')).href);
const scene=new Node('GameRoot'),app=scene.addComponent(GameRoot),canvas=new EventTarget();
canvas.getBoundingClientRect=()=>({left:0,top:0,width:720,height:1280});canvas.setPointerCapture=()=>{};
const dispose=bindInput(canvas,scene),originalFetch=globalThis.fetch;
globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(root,String(url).slice(1)),'utf8'))});
function dispatch(type,x,y,pointerId=17,pointerType='mouse',button=0){const e=new Event(type);Object.assign(e,{pointerId,pointerType,button,clientX:x,clientY:y});canvas.dispatchEvent(e);}
const click=(x,y)=>{dispatch('pointerdown',x,y);dispatch('pointerup',x,y);};
const point=p=>[60+p.x,957-p.y];const tick=n=>{for(let i=0;i<n;i++)app.update(1/60);};
function draw(points){const a=points.map(point);dispatch('pointerdown',...a[0]);for(const p of a.slice(1))dispatch('pointermove',...p);dispatch('pointerup',...a.at(-1));}
try{
 resetTestPhysics();app.onLoad();assert.equal(app.energy.page,'home');assert.equal(app.energy.save.data.unlocked,1);assert.ok(!app.world);assert.equal(app.towerSave.data.coins,0);
 click(360,828);const s=app.energy,w=s.world;assert.equal(s.page,'play');assert.equal(w.level.id,1);assert.ok(w.totalGoals>=8);const strokes=w.strokes;
 const route=w.level.solution[0];const a=point(route[0]);dispatch('pointerdown',...a);dispatch('pointerup',...a);assert.equal(w.strokes,strokes,'tap never consumes');
 dispatch('pointerdown',...a);dispatch('pointermove',...point(route[1]));dispatch('pointercancel',...point(route[1]));assert.equal(w.strokes,strokes,'canceled pointer never consumes');
 game.emit(Game.EVENT_HIDE);assert.ok(s.paused);tick(30);assert.equal(w.strokes,strokes);click(360,605);assert.equal(s.paused,false);
 // Desktop synthetic touch/mouse and an unrelated second finger must never produce extra energy.
 const pa=route.map(point);dispatch('pointerdown',...pa[0]);dispatch('pointerdown',610,520,23,'touch');
 dispatch('pointermove',670,510,23,'touch');dispatch('pointerup',670,510,23,'touch');assert.equal(w.shotsUsed,0);
 for(const p of pa.slice(1))dispatch('pointermove',...p);dispatch('pointerup',...pa.at(-1));await Promise.resolve();assert.equal(w.strokes,strokes-1);assert.equal(w.shotsUsed,1);assert.equal(w.phase,'resolving');tick(600);assert.equal(w.phase,'won');assert.equal(w.remaining,0);assert.ok(w.bestCombo>=8);assert.equal(s.save.data.unlocked,2);assert.equal(s.save.data.stars[1],3);assert.equal(s.save.data.coins,40);assert.equal(s.save.data.shards,3);assert.equal(app.towerSave.data.coins,0);assert.equal(app.classicSave.data.coins,0);
 console.log('PASS real home → continuous pointer stroke with 3 cores → actual chain and reward; cancel/tap/pause safe; independent legacy balances');
 click(360,759);assert.equal(app.energy.level.id,2);assert.ok(!app.energy.overlay);
 app.previewLevel(3);const e=app.energy,ew=e.world;const prior=ew.strokes;click(151,1084);assert.equal(ew.strokes,prior+1);assert.equal(e.save.data.inventory.ammo,0);click(151,1084);assert.equal(ew.strokes,prior+1);assert.ok(ew.usedProps.includes('ammo'));
 console.log('PASS free trial actually adds one stroke, is spent once, and does not debit inventory');
 // Rapid press/release outside the board still releases one actual clipped line (without a move frame).
 app.previewLevel(1);const retry=app.energy.world,origin=point(retry.level.solution[0][0]);
 dispatch('pointerdown',...origin);dispatch('pointerup',...point({x:620,y:676}));await Promise.resolve();
 assert.equal(retry.shotsUsed,1);tick(600);assert.equal(retry.phase,'won');assert.equal(app.energy.save.data.coins,40);
 console.log('PASS fast up outside board is clipped and commits once; replay does not duplicate gold');
 app.previewTowerHome();assert.equal(app.energy,undefined);assert.equal(app.mode,'tower');assert.equal(app.towerSave.data.coins,0);console.log('PASS old mode entry remains available, energy save survives navigation');
 const check=new EnergySave(localStorage,true);assert.equal(check.data.unlocked,2);assert.equal(check.data.coins,40);assert.equal(check.data.shards,3);
 const reward=check.win(1,3,true);assert.deepEqual(reward,{coins:0,shards:0,newMedal:false});assert.equal(check.data.coins,40);assert.ok(check.buy('magnet','shards'));assert.equal(check.data.shards,0);assert.equal(check.data.inventory.magnet,1);assert.ok(check.consume('magnet'));assert.ok(!check.consume('magnet'));
 assert.ok(check.adReward('once','freeze'));assert.ok(!check.adReward('once','freeze'));assert.equal(check.data.inventory.freeze,1);
 const bad={...check.data,version:99};localStorage.setItem(check.key,JSON.stringify(bad));const protectedSave=new EnergySave(localStorage,true);assert.equal(protectedSave.storageOK,false);assert.equal(protectedSave.win(2,3,true),null);assert.equal(JSON.parse(localStorage.getItem(check.key)).version,99);
 console.log('PASS reward replay idempotence, selected fragment exchange, ad ledger and unknown save protection');
}finally{app.onDestroy();dispose();scene.destroy();globalThis.fetch=originalFetch;fs.rmSync(tmp,{recursive:true,force:true});}
