import assert from 'node:assert/strict';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';import {createRequire} from 'node:module';
// Source-level tests only: no project export/build and no online ad service.
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'../..'),ts=createRequire(import.meta.url)('typescript');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'osc-tower-economy-'));
process.on('exit',()=>fs.rmSync(temp,{recursive:true,force:true}));
for(const p of ['model/GameSession','model/ReactionQueue','services/SaveService','services/AdService','tower/TowerLoadout']){
 const src=fs.readFileSync(path.join(root,'assets/scripts',p+'.ts'),'utf8');
 const module=ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext}}).outputText
  .replace(/from\s*['"]([^'"]+)['"]/g,(m,s)=>s.startsWith('.')?"from '"+s+".mjs'":m);
 const dst=path.join(temp,p+'.mjs');fs.mkdirSync(path.dirname(dst),{recursive:true});fs.writeFileSync(dst,module);
}
const imp=p=>import(pathToFileURL(path.join(temp,p+'.mjs')));
const {GameSession}=await imp('model/GameSession'),{SaveService,CLASSIC_PROPS,TOWER_PROPS,PROPS,PRICES}=await imp('services/SaveService');
const {TowerLoadout}=await imp('tower/TowerLoadout'),{AdService}=await imp('services/AdService');
const ck='one-shot-clear.v1',tk='one-shot-clear.tower.v1';
const freshStorage=()=>{
 const map=new Map();return {map,writes:[],fail:null,getItem(k){return map.get(k)??null;},
  setItem(k,v){this.writes.push(k);if(this.fail===k){throw Error('storage unavailable');}map.set(k,v);}};
};
const tower=(store=freshStorage(),preview=false)=>new SaveService(store,preview,'tower');
const classic=(store=freshStorage(),preview=false)=>new SaveService(store,preview);
const level={id:1,ammo:2,targets:[['a',15,30,'黄',1],['b',55,70,'蓝',1]]};
const game=(ammo=2,mode='tower')=>new GameSession({...level,ammo},mode);
const settle=s=>{for(let i=0;i<100&&s.phase==='flight';i++){s.step(false,0);}};
const legacy=(coins=87)=>({schemaVersion:1,coins,unlockedLevel:6,starsByLevel:{1:3,2:2,5:1},
 inventory:{ammo:1,power:2,aim:3,split:4,freeze:5,undo:6},
 settings:{sound:false,vibration:true,lowQuality:true},rewardLedger:{'already-granted':true},
 cosmetics:{selected:'mint',owned:['classic','mint']},daily:{day:'1990-1-1',wins:2,claimed:false}});
const shallow=(noProps=false,oneShot80=false)=>({noProps,oneShot80});
const result=(coins,fragments,unlockedSkin=false)=>({coins,fragments,unlockedSkin});
let checks=0;const test=async(name,fn)=>{await fn();console.log('PASS '+name);checks++;};

await test('legacy classic / tower / preview keys migrate read-only, independently, without losing balances/cosmetics',()=>{
 const m=freshStorage();
 [ck,tk,ck+'.preview',tk+'.preview'].forEach((key,i)=>m.map.set(key,JSON.stringify(legacy(101+i))));
 const versions=[classic(m),tower(m),classic(m,true),tower(m,true)];
 for(let i=0;i<versions.length;i++){
  const s=versions[i];assert.equal(s.storageOK,true);assert.equal(s.data.coins,101+i);assert.equal(s.fragments,0);
  assert.deepEqual(s.data.inventory,{...legacy().inventory,pierce:0,magnet:0,chain:0});assert.deepEqual(s.data.starsByLevel,legacy().starsByLevel);
  assert.equal(s.selectedSkin,'mint');assert.deepEqual(s.data.settings,legacy().settings);assert.equal(s.data.daily.wins,2);
  assert.equal(s.data.rewardLedger['already-granted'],true);
 }
 assert.equal(m.writes.length,0);
 assert(versions[1].buy('pierce'));assert.equal(versions[1].data.inventory.pierce,1);
 assert.deepEqual(m.writes,[tk+'.backup',tk]);assert.equal(tower(m).data.inventory.pierce,1);
 assert.equal(classic(m).data.coins,101);assert.equal(tower(m,true).data.coins,104);
 assert.deepEqual(tower(m).winTower(1,3,false,shallow()),result(0,0));
});
await test('missing old keys or malformed new fields are not silently repaired or overwritten',()=>{
 for(const corrupt of [s=>delete s.inventory.aim,s=>s.inventory.pierce=-2,s=>s.inventory.magnet='1',s=>s.fragments=null,
  s=>s.coins=-1,s=>s.towerObjectives={'4:oneShot80':'yes'},s=>s.starsByLevel=[]]){
  const m=freshStorage(),x=legacy();corrupt(x);const original=JSON.stringify(x);m.map.set(tk,original);const s=tower(m);
  assert.equal(s.storageOK,false);assert.equal(s.winTower(1,3,false,shallow(true,true)),null);assert.equal(m.map.get(tk),original);assert.equal(m.writes.length,0);
 }
});
await test('unknown schema is protected even if an older backup is valid; recoverable JSON corruption uses backup',()=>{
 const m=freshStorage();m.map.set(tk,JSON.stringify({...legacy(),schemaVersion:2}));m.map.set(tk+'.backup',JSON.stringify(legacy(99)));
 const locked=tower(m);assert.equal(locked.storageOK,false);assert(!locked.setting('sound',true));assert.equal(m.writes.length,0);
 m.map.set(tk,'{');const recovered=tower(m);assert(recovered.storageOK);assert.equal(recovered.data.coins,99);assert.equal(recovered.data.inventory.undo,6);
 assert(recovered.buy('chain'));assert.equal(tower(m).data.coins,39);
 const blank=new SaveService({getItem:()=>'',setItem(){}},false,'tower');assert(blank.storageOK);
});
await test('classic six and coin prices stay intact; tower gets all nine without touching classic, release or preview profiles',()=>{
 assert.deepEqual(CLASSIC_PROPS,['ammo','power','aim','split','freeze','undo']);assert.deepEqual(CLASSIC_PROPS.map(p=>PRICES[p]),[35,45,25,55,40,50]);
 assert.equal(new Set(TOWER_PROPS).size,9);assert.deepEqual([...new Set(TOWER_PROPS)].sort(),[...PROPS].sort());
 const m=freshStorage(),c=classic(m),t=tower(m);assert(c.reward('wallet',s=>s.coins+=200));assert(t.reward('wallet',s=>s.coins+=200));
 assert(!c.buy('pierce'));assert(!c.redeemFragments('split'));assert(c.buy('split'));assert(t.buy('pierce'));
 assert.equal(c.winTower(1,3,false,shallow(true,true)),null);assert.equal(c.fragments,0);assert.equal(t.data.inventory.split,0);assert.equal(classic(m,true).data.coins,0);
});
await test('first clear, star improvement and two distinct tower objectives settle exactly once, with real deltas',()=>{
 const m=freshStorage(),s=tower(m);assert.deepEqual(s.winTower(1,2,false,shallow()),result(20,1));
 assert.deepEqual(s.winTower(1,2,false,shallow()),result(0,0));
 assert.deepEqual(s.winTower(1,3,false,shallow(true)),result(20,2));assert(s.hasTowerObjective(1,'noProps'));assert(!s.hasTowerObjective(1,'oneShot80'));
 assert.deepEqual(s.winTower(1,2,false,shallow(true,true)),result(15,1));
 assert.deepEqual(tower(m).winTower(1,3,false,shallow(true,true)),result(0,0));
 assert.equal(s.data.coins,55);assert.equal(s.fragments,4);assert.equal(s.data.starsByLevel[1],3);assert.equal(s.tower80Count,1);
 assert.equal(s.winTower(0,3,false,shallow(true,true)),null);assert.equal(s.winTower(2,4,false,shallow(true,true)),null);
});
await test('festival skin cannot be purchased; three different excellent stages unlock once and do not auto-equip',()=>{
 const m=freshStorage(),s=tower(m);assert(s.reward('wallet',v=>v.coins+=1000));assert(!s.pickSkin('festival'));assert.equal(s.data.coins,1000);
 assert(s.pickSkin('gold'));assert.equal(s.selectedSkin,'gold');assert.equal(s.data.coins,850);
 for(let i=0;i<3;i++){s.winTower(1,2,false,shallow(false,true));}
 assert.equal(s.tower80Count,1);assert(!s.skinOwned('festival'));
 assert.deepEqual(s.winTower(2,3,false,shallow(true,true)),result(55,4));
 assert.deepEqual(s.winTower(3,3,true,shallow(true,true)),result(65,4,true));assert.equal(s.tower80Count,3);
 assert(s.hasSkin('festival'));assert.equal(s.selectedSkin,'gold');const coins=s.data.coins;assert(s.selectSkin('festival'));assert.equal(s.data.coins,coins);
 assert.equal(tower(m).selectedSkin,'festival');assert.equal(classic(m).skinOwned('festival'),false);
 assert.deepEqual(s.winTower(3,3,true,shallow(true,true)),result(0,0));assert.equal(s.data.cosmetics.owned.filter(k=>k==='festival').length,1);
});
await test('daily grants one fragment only for tower, once after three wins; a stale day is not claimable',()=>{
 const m=freshStorage(),t=tower(m),c=classic(m);
 assert.equal(t.claimDailyReward(),null);for(let i=1;i<=2;i++){t.winTower(i,1,false,shallow());c.win(i,1,false);}
 assert(!t.dailyClaim());t.winTower(3,1,false,shallow());c.win(3,1,false);const f=t.fragments;
 assert.deepEqual(t.claimDailyReward(),{coins:30,fragments:1});assert.deepEqual(c.claimDailyReward(),{coins:30,fragments:0});
 assert.equal(t.fragments,f+1);assert.equal(tower(m).claimDailyReward(),null);assert(!c.dailyClaim());assert.equal(c.fragments,0);
 const old=freshStorage(),x=legacy();x.daily.wins=7;old.map.set(tk,JSON.stringify(x));const migrated=tower(old);assert.equal(migrated.claimDailyReward(),null);
 migrated.winTower(6,1,false,shallow());assert.equal(migrated.data.daily.wins,1);assert(!migrated.data.daily.claimed);
});
await test('three fragments exchange for exactly the chosen item, without spending coins, random rewards, or negative balances',()=>{
 for(const p of TOWER_PROPS){
  const m=freshStorage(),s=tower(m);
  assert(!s.redeemFragments(p));s.winTower(1,3,false,shallow(true,false));const coins=s.data.coins;
  assert.equal(s.fragments,3);assert(s.redeemFragments(p));assert.equal(s.fragments,0);assert.equal(s.data.coins,coins);assert(!s.redeemFragments(p));
  for(const other of PROPS){assert.equal(s.data.inventory[other],other===p?1:0);}
  assert.equal(tower(m).data.inventory[p],1);
 }
});
await test('transaction failure is atomic: no spent fragments, objective bit, skin unlock or reward leaked',()=>{
 const m=freshStorage(),s=tower(m);s.winTower(1,3,false,shallow(true,true));s.winTower(2,3,false,shallow(true,true));
 const before=JSON.stringify(s.data);m.fail=tk;
 assert.equal(s.winTower(3,3,true,shallow(true,true)),null);assert.equal(s.storageOK,false);assert.equal(JSON.stringify(s.data),before);
 assert(!s.redeemFragments('chain'));assert.equal(s.tower80Count,2);assert(!s.skinOwned('festival'));
 assert.equal(JSON.stringify(tower(m).data),before);
});
await test('loadout selection is free, capped at two, protected against mutable getter aliases and sealed only on the first successful shot',()=>{
 const m=freshStorage(),s=tower(m),g=game(),l=new TowerLoadout('pierce',['split','split','pierce','chain']);
 assert.deepEqual(l.selected,['split','pierce']);assert(l.noProps);assert.equal(m.writes.length,0);assert(!l.toggle('aim'));
 l.selected.pop();assert.equal(l.selected.length,2);assert(l.toggle('split'));assert(l.toggle('chain'));assert.deepEqual(l.selected,['pierce','chain']);
 g.pause();assert(!g.fire());if(g.fire()){l.lock();}assert(!l.locked);g.resume();assert(g.fire());l.lock();assert(l.locked);assert(!l.toggle('pierce'));
 assert(!l.canActivate('pierce',g,s));assert.equal(l.activate('pierce',g,s),null);assert(l.noProps);
});
await test('a designated trial uses no paid inventory and only once; cannot swap a spent slot for a third pre-launch action',()=>{
 const m=freshStorage(),s=tower(m),g=game(),l=new TowerLoadout('pierce',['pierce','split']);
 s.reward('stock',d=>{d.inventory.pierce=2;d.inventory.split=2;});const before=m.writes.length;
 assert(l.canActivate('pierce',g,s));assert.equal(l.activate('pierce',g,s),'trial');assert.equal(s.data.inventory.pierce,2);assert.equal(m.writes.length,before);
 assert(g.queuedPierce);assert(l.isUsed('pierce'));assert(!l.noProps);assert.equal(l.activate('pierce',g,s),null);assert(!l.toggle('pierce'));assert(!l.toggle('magnet'));
 assert.equal(l.activate('split',g,s),'inventory');assert.equal(s.data.inventory.split,1);assert.equal(l.activate('split',g,s),null);assert.deepEqual(l.used,['pierce','split']);
 assert.equal(tower(m).data.inventory.split,1);const after=m.writes.length,retry=new TowerLoadout('pierce',['pierce']);
 assert.equal(retry.activate('pierce',game(),s),'trial');assert.equal(s.data.inventory.pierce,2);assert.equal(m.writes.length,after);
});
await test('eligibility and persistence gate spending: no undo before shot, no use while paused/in flight, unselected or empty',()=>{
 const m=freshStorage(),s=tower(m),g=game(),l=new TowerLoadout(null,['undo','chain']);
 s.reward('stock',d=>d.inventory.undo=1);const n=m.writes.length;
 assert(!l.canActivate('undo',g,s));assert.equal(l.activate('undo',g,s),null);assert.equal(l.activate('chain',g,s),null);assert.equal(l.activate('aim',g,s),null);
 g.pause();assert.equal(l.activate('undo',g,s),null);g.resume();assert(g.fire());l.lock();assert.equal(l.activate('undo',g,s),null);
 assert.equal(s.data.inventory.undo,1);assert.equal(m.writes.length,n);settle(g);m.fail=tk;
 assert.equal(l.activate('undo',g,s),null);assert.equal(s.data.inventory.undo,1);assert(!s.storageOK);assert(l.noProps);assert(g.previous);assert(!g.assisted);
});
await test('shot modifiers clear on normal/winning/losing flights and undo; pause preserves them; paid attachment never comes back',()=>{
 for(const status of ['ready','won','lost']){
  const g=game(status==='lost'?1:2);for(const p of ['pierce','magnet','chain']){assert(g.use(p));assert(!g.canUse(p));}
  assert(g.fire());g.pause();assert(g.queuedChain);g.resume();
  if(status==='won'){g.damage('a');g.damage('b');}
  settle(g);assert.equal(g.phase,status);assert.equal(g.queuedPierce,false);assert.equal(g.queuedMagnet,false);assert.equal(g.queuedChain,false);
 }
 const s=tower(),l=new TowerLoadout('undo',['undo','chain']),g=game(2);s.reward('stock',d=>d.inventory.chain=1);
 assert(g.fire());l.lock();g.damage('a');settle(g);assert.equal(l.activate('chain',g,s),'inventory');assert.equal(l.activate('undo',g,s),'trial');
 assert(!g.queuedChain);assert(!g.previous);assert.equal(g.ammo,2);assert.equal(g.remaining,2);assert.equal(s.data.inventory.chain,0);assert.deepEqual(l.used,['chain','undo']);
});
await test('revive keeps the locked loadout and spent trial/inventory, free retry alone starts a fresh attempt',()=>{
 const s=tower(),l=new TowerLoadout('magnet',['magnet','chain']),g=game(1);s.reward('stock',d=>d.inventory.chain=1);
 assert.equal(l.activate('magnet',g,s),'trial');assert(g.fire());l.lock();settle(g);assert.equal(g.phase,'lost');assert(g.revive());assert.equal(g.ammo,2);
 assert(l.locked);assert(!l.noProps);assert.equal(l.activate('magnet',g,s),null);assert(!l.toggle('magnet'));
 assert.equal(l.activate('chain',g,s),'inventory');assert.equal(s.data.inventory.chain,0);assert(!g.revive());
 const retry=new TowerLoadout('magnet',['magnet','chain']);assert(retry.noProps);assert(!retry.locked);
 assert.equal(retry.activate('magnet',game(),s),'trial');assert.equal(retry.activate('chain',game(),s),null);
});
await test('tower efficiency: tactical and one-ammo first-shot wins can get three stars; a purchased spare cannot buy a star',()=>{
 const clear=s=>{assert(s.fire());s.damage('a');s.damage('b');settle(s);assert.equal(s.phase,'won');};
 const tactical=game(1);assert(tactical.use('magnet'));clear(tactical);assert.equal(tactical.stars,3);
 const plain=game(1);clear(plain);assert.equal(plain.stars,3);
 const spare=game(3);assert(spare.use('pierce'));assert(spare.fire());settle(spare);clear(spare);assert.equal(spare.stars,3);
 const stock=game(2);assert(stock.use('ammo'));assert(stock.fire());settle(stock);clear(stock);
 assert.equal(stock.ammo,1);assert.equal(stock.stars,2);
 const corrected=game(2);assert(corrected.fire());settle(corrected);assert(corrected.use('undo'));clear(corrected);assert.equal(corrected.stars,3);
 const legacy=game(2,'classic');assert(!legacy.canUse('pierce'));assert(!legacy.use('chain'));assert(legacy.use('split'));clear(legacy);assert.equal(legacy.stars,2);
 const untouched=game(1,'classic');clear(untouched);assert.equal(untouched.stars,2);
});
await test('tower revive grants at most two stars, both rescue shots give one; undo cannot roll back across revival',()=>{
 for(const missed of [0,1]){
  const g=game(1);assert(g.fire());settle(g);assert.equal(g.phase,'lost');assert(g.revive());assert.equal(g.ammo,2);assert(!g.canUse('undo'));
  if(missed){assert(g.fire());settle(g);}
  assert(g.fire());g.damage('a');g.damage('b');settle(g);assert.equal(g.phase,'won');assert.equal(g.stars,missed?1:2);
 }
 const c=game(1,'classic');assert(c.fire());settle(c);assert(c.revive());assert.equal(c.stars,1);
});
await test('inventory from an optionally completed (mocked) video is granted once; cancel, duplicate, and an empty real unit grant nothing',async()=>{
 const m=freshStorage(),s=tower(m);let close,complete=false;
 globalThis.wx={createRewardedVideoAd:()=>({onClose(cb){close=cb;},onError(){},offClose(){},offError(){},destroy(){},show(){return Promise.resolve().then(()=>close({isEnded:complete}));}})};
 try{
  const grant=async(ad,id)=>{const x=await ad.showRewarded('prop',id);return x==='completed'&&s.reward(id,d=>d.inventory.chain++);};
  assert(!await grant(new AdService(''),'none'));const ad=new AdService('mock-unit');
  assert(!await grant(ad,'cancel'));complete=true;assert(await grant(ad,'done'));assert(!await grant(ad,'done'));
  assert(!await grant(new AdService('mock-unit'),'done'));assert.equal(s.data.inventory.chain,1);assert.equal(tower(m).data.inventory.chain,1);
 }finally{delete globalThis.wx;}
});
console.log(checks+' tower economy/loadout contracts passed');
