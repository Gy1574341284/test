import assert from 'node:assert/strict';
import fs from 'node:fs';
// Executes project logic in a temporary Node ESM test environment; does not build.
import os from 'node:os';import path from 'node:path';import {fileURLToPath,pathToFileURL} from 'node:url';import {createRequire} from 'node:module';
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'../..'),req=createRequire(import.meta.url),ts=req('typescript');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'osc-core-test-'));
for(const p of ['model/Level','model/ReactionQueue','model/GameSession','services/SaveService','services/AdService']){
 const src=fs.readFileSync(path.join(root,'assets/scripts',p+'.ts'),'utf8');
 const output=ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext}}).outputText.replace(/from\s*['"]([^'"]+)['"]/g,(m,v)=>v.startsWith('.')?"from '"+v+".mjs'":m);
 const out=path.join(temp,p+'.mjs');fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,output);
}
const {GameSession}=await import(pathToFileURL(path.join(temp,'model/GameSession.mjs')).href);
const {SaveService}=await import(pathToFileURL(path.join(temp,'services/SaveService.mjs')).href);
const {AdService}=await import(pathToFileURL(path.join(temp,'services/AdService.mjs')).href);
let n=0;async function t(name,test){await test();console.log('PASS '+name);n++;}
const level={id:1,ammo:3,targetCount:5,targets:[['T01',15,30,'橙',1],['T02',29,30,'黄',1],['T03',43,30,'绿',1],['T04',57,30,'紫',1],['T05',71,30,'蓝',1]]};
await t('normal reaction resolves only after the queued steps',()=>{const s=new GameSession(level);assert.equal(s.ammo,3);assert.ok(s.fire());s.damage('T03',1,15.6);assert.equal(s.remaining,4);assert.equal(s.phase,'flight');for(let i=0;i<25;i++)s.step(false,15.6);assert.equal(s.remaining,0);assert.equal(s.phase,'won');assert.equal(s.stars,3);});
await t('pause and resume freeze logical tick',()=>{const s=new GameSession(level);s.fire();s.step(true,15.6);s.pause();const tick=s.tick;s.step(true,15.6);assert.equal(s.tick,tick);s.resume();s.step(true,15.6);assert.equal(s.tick,tick+1);});
await t('last ball loses only after quiet then one revival',()=>{const s=new GameSession({...level,ammo:1});s.fire();for(let i=0;i<35;i++)s.step(false,15.6);assert.equal(s.phase,'flight');s.step(false,15.6);assert.equal(s.phase,'lost');assert.ok(s.revive());assert.equal(s.ammo,2);assert.equal(s.stars,1);assert.equal(s.revive(),false);});
await t('undo restores pre-shot state',()=>{const s=new GameSession(level);s.fire();s.damage('T01',1,0);for(let i=0;i<36;i++)s.step(false,0);assert.equal(s.phase,'ready');assert.equal(s.remaining,4);assert.ok(s.use('undo'));assert.equal(s.remaining,5);assert.equal(s.ammo,3);assert.equal(s.canUse('undo'),false);});
await t('first reward, improvement and replay idempotence',()=>{const m=new Map;const storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};let s=new SaveService(storage,true);assert.equal(s.win(1,2,false),20);assert.equal(s.win(1,3,false),10);assert.equal(s.win(1,3,false),0);assert.equal(s.data.coins,30);assert.ok(s.reward('id',d=>d.coins+=20));assert.equal(s.reward('id',d=>d.coins+=20),false);assert.equal(new SaveService(storage,true).data.coins,50);assert.equal(new SaveService(storage,false).data.coins,0);});
await t('failed write does not mutate ledger',()=>{const s=new SaveService({getItem:()=>null,setItem:()=>{throw Error('blocked')}});assert.equal(s.win(1,3,false),null);assert.equal(s.data.coins,0);assert.equal(s.data.unlockedLevel,1);});
await t('ad requires configured unit; completed close only',async()=>{let close;globalThis.wx={createRewardedVideoAd:()=>({onClose:fn=>close=fn,onError(){},offClose(){},offError(){},destroy(){},show(){return Promise.resolve().then(()=>close({isEnded:true}));}})};assert.equal(await new AdService('').showRewarded('revive','x'),'unavailable');const ad=new AdService('test');assert.equal(await ad.showRewarded('revive','x'),'completed');assert.equal(await ad.showRewarded('revive','x'),'unavailable');globalThis.wx.createRewardedVideoAd=()=>({onClose:fn=>close=fn,onError(){},offClose(){},offError(){},show(){return Promise.resolve().then(()=>close({isEnded:false}));}});assert.equal(await ad.showRewarded('revive','y'),'cancelled');delete globalThis.wx;});
await t('unmigratable save never overwritten',()=>{let writes=0;const s=new SaveService({getItem:()=>'{"schemaVersion":42}',setItem:()=>writes++});assert.equal(s.storageOK,false);assert.equal(s.win(1,3,false),null);assert.equal(writes,0);});
await t('cosmetic purchase and selection do not charge twice',()=>{const m=new Map;const save=new SaveService({getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)});save.reward('seed',s=>s.coins=150);assert.ok(save.pickSkin('mint'));assert.equal(save.data.coins,50);assert.ok(save.pickSkin('classic'));assert.ok(save.pickSkin('mint'));assert.equal(save.data.coins,50);assert.equal(save.selectedSkin,'mint');});
console.log(n+' tests passed');fs.rmSync(temp,{recursive:true,force:true});
