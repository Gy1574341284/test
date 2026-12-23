// Actual TS save/collection/seeded endless logic; no Creator build.
import assert from 'node:assert/strict';
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {fileURLToPath,pathToFileURL} from 'node:url';import {createRequire} from 'node:module';
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'../..'),req=createRequire(import.meta.url),ts=req('typescript');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'osc-energy-growth-'));
for(const name of ['EnergySave','EnergyTypes','EnergyWorld','EnergyLevels','EndlessRecipes']){
 const js=ts.transpileModule(fs.readFileSync(path.join(root,'assets/scripts/energy',name+'.ts'),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext}}).outputText.replace(/from\s*['"]([^'"]+)['"]/g,(m,p)=>p.startsWith('.')?"from '"+p+".mjs'":m);
 fs.writeFileSync(path.join(tmp,name+'.mjs'),js);
}
const load=name=>import(pathToFileURL(path.join(tmp,name+'.mjs')).href);
const {EnergySave,ENERGY_PROPS,FUSIONS}=await load('EnergySave'),{newEndlessRun,endlessLevel,advanceEndless,endlessSource,ENDLESS_ENERGY_CAP,transformEndlessRecipe}=await load('EndlessRecipes'),{EnergyWorld}=await load('EnergyWorld'),{ENERGY_LEVELS}=await load('EnergyLevels');
const kv=new Map(),store={getItem:k=>kv.get(k)??null,setItem:(k,v)=>kv.set(k,v)};
const legacy={version:1,unlocked:5,stars:{1:3,2:2,3:3,4:1},coins:127,shards:7,inventory:Object.fromEntries(ENERGY_PROPS.map(p=>[p,p==='magnet'?2:0])),medals:{1:true},daily:{day:'2026-12-23',wins:3,claimed:true},settings:{sound:false,vibration:true,lowQuality:false},ledger:{'old-ad':true}};
try {
 const old='one-shot-clear.energy.v1.preview';store.setItem(old,JSON.stringify(legacy));
 const s=new EnergySave(store,true);assert.ok(s.storageOK);assert.equal(s.data.unlocked,1);assert.equal(s.data.coins,127);assert.equal(s.data.inventory.magnet,2);assert.equal(s.data.legacy.unlocked,5);assert.deepEqual(s.data.legacy.stars,legacy.stars);assert.equal(s.data.settings.sound,false);
 assert.ok(!s.selectSkin('royal'));assert.ok(s.selectSkin('classic'));assert.equal(store.getItem(old),JSON.stringify(legacy));assert.ok(s.key.includes('v2'));
 const reload=new EnergySave(store,true);assert.deepEqual(reload.data,s.data);assert.equal(new EnergySave(store,false).data.coins,0);console.log('PASS migration preserves V0.9 save read-only, wallet and settings, reauthored progress starts fresh, preview separate');
 assert.deepEqual(s.discover(['red','yellow'],['thunder'],12),[]);assert.deepEqual(s.discover(['blue','green'],['vortex'],20),['sherbet']);assert.ok(s.selectSkin('sherbet'));assert.deepEqual(s.discover(['purple'],['nova','echo','rainbow'],32),['aurora']);assert.ok(s.selectSkin('aurora'));assert.deepEqual(s.discover(['purple'],FUSIONS,32),[]);
 assert.equal(Object.keys(s.data.discovered).length,5);assert.equal(Object.keys(s.data.encountered).length,5);
 assert.equal(new EnergySave(store,true).data.skin,'aurora');console.log('PASS real discoveries unlock 2/5 fusion skins once; selection persists and no phantom discoveries');
 for(let id=1;id<=10;id++){const r=s.win(id,3,true);assert.equal(r.coins,40);assert.equal(r.shards,3);}
 assert.ok(s.data.skinsOwned.includes('royal'));assert.ok(s.selectSkin('royal'));assert.equal(s.starsEarned,30);assert.equal(s.chapterClears,10);assert.equal(s.trophyCount,4);
 const repeat=s.win(1,3,true);assert.equal(repeat.coins,0);assert.equal(repeat.shards,0);assert.equal(repeat.newMedal,false);assert.ok(!repeat.newSkins.length);
 const before=s.data.coins;assert.equal(s.finishEndless('same',12,9455,39),30);assert.equal(s.finishEndless('same',99,999999,99),null);assert.equal(s.data.coins,before+30);assert.equal(s.data.endless.bestWave,12);assert.equal(s.trophyCount,5);assert.equal(s.finishEndless('lower',1,150,3),3);assert.equal(s.data.endless.bestScore,9455);assert.equal(s.data.endless.plays,2);
 assert.equal(s.adReward('old-ad','magnet'),false);console.log('PASS chapter/30-star/no-prop/combo/endless trophies, cosmetic only, bounded endless reward idempotent, imported ad ledger retained');
 const frozen=new Map(kv);const fault={getItem:k=>frozen.get(k)??null,setItem:(k,v)=>{if(k.endsWith('.backup'))frozen.set(k,v);else throw new Error('blocked');}};
 const broken=new EnergySave(fault,true),coins=broken.data.coins;assert.equal(broken.finishEndless('failure',3,250,8),null);assert.equal(broken.data.coins,coins);assert.equal(broken.storageOK,false);
 const unknown={...s.data,version:99};store.setItem(s.key,JSON.stringify(unknown));const guard=new EnergySave(store,true);assert.equal(guard.storageOK,false);assert.equal(guard.win(1,3,true),null);assert.equal(JSON.parse(store.getItem(s.key)).version,99);console.log('PASS failed writes are atomic and unknown version protected');
 // Distinct seeded sources, pose-safe mirrored variants, actual free recipes at both frame rates.
 for(const seed of [3,47,991]){const ids=Array.from({length:16},(_,i)=>endlessSource(seed,i+1));assert.ok(ids.every((id,i)=>i===0||id!==ids[i-1]));for(let wave=1;wave<=16;wave++){const l=endlessLevel(seed,wave,ENDLESS_ENERGY_CAP);assert.deepEqual(l,endlessLevel(seed,wave,ENDLESS_ENERGY_CAP));assert.ok(l.nodes.every(n=>n.x>=0&&n.x<=600&&n.y>=0&&n.y<=720));assert.ok(l.solution?.length);}}
 const signature=(seed)=>Array.from({length:10},(_,i)=>[endlessSource(seed,i+1),endlessLevel(seed,i+1,7).nodes[0].x]);assert.notDeepEqual(signature(3),signature(47));
 function execute(level,fps){const w=new EnergyWorld(level);for(const points of level.solution){assert.ok(w.commit(points),'valid authored mirrored free stroke');for(let i=0;i<1400&&w.phase==='resolving';i++)w.update(1/fps);if(w.phase==='won')break;}
  assert.equal(w.phase,'won',level.name+' '+fps);return {score:w.score,combo:w.bestCombo,poses:w.nodes.map(n=>[n.id,n.hp,Math.round(n.x*1000),Math.round(n.y*1000)])};}
 for(const source of ENERGY_LEVELS)for(let mask=0;mask<4;mask++){const level=transformEndlessRecipe(source,mask,7);assert.deepEqual(execute(level,30),execute(level,60),source.name+' mirror '+mask);}
 for(const seed of [3,47])for(let wave=1;wave<=10;wave++){const level=endlessLevel(seed,wave,7);assert.deepEqual(execute(level,30),execute(level,60));}
 const run=newEndlessRun(3);assert.equal(run.energy,7);assert.ok(advanceEndless(run,{strokes:5,score:500,bestCombo:12}));assert.equal(run.energy,6);assert.equal(run.wave,2);assert.equal(run.score,500);assert.equal(run.clears,1);assert.equal(run.combo,12);
 assert.ok(advanceEndless(run,{strokes:0,score:300,bestCombo:3}));assert.equal(run.energy,1);assert.equal(run.combo,12);run.finished=true;assert.ok(!advanceEndless(run,{strokes:4,score:22,bestCombo:2}));
 console.log('PASS all 40 recipe symmetries and 20 seeded endless layouts have real free solutions at both 30/60fps; reproducible variation, fixed budget and record accounting');
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
