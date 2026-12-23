import type {Prop} from '../model/GameSession';

export type Skin='classic'|'mint'|'gold'|'festival';
export type TowerObjective='noProps'|'oneShot80';
export interface TowerWinReward {coins:number;fragments:number;unlockedSkin:boolean}
export interface SaveData {
 schemaVersion:1; unlockedLevel:number; starsByLevel:Record<string,number>; coins:number;
 inventory:Record<Prop,number>; fragments:number; towerObjectives:Record<string,true>;
 settings:{sound:boolean;vibration:boolean;lowQuality:boolean}; rewardLedger:Record<string,boolean>;
 cosmetics?:{selected:Skin;owned:string[]}; daily:{day:string;wins:number;claimed:boolean}
}
export interface Storage {getItem(k:string):string|null;setItem(k:string,v:string):void}

export const CLASSIC_PROPS:readonly Prop[]=['ammo','power','aim','split','freeze','undo'];
export const TOWER_PROPS:readonly Prop[]=['split','aim','pierce','undo','freeze','magnet','power','chain','ammo'];
export const PROPS:readonly Prop[]=[...CLASSIC_PROPS,'pierce','magnet','chain'];
export const PRICES:Record<Prop,number>={ammo:35,power:45,aim:25,split:55,freeze:40,undo:50,pierce:50,magnet:50,chain:60};
export const FRAGMENTS_PER_PROP=3;
export const OBJECTIVE_COINS:Record<TowerObjective,number>={noProps:10,oneShot80:15};
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
const own=(o:object,k:string)=>Object.prototype.hasOwnProperty.call(o,k);
const record=(v:unknown):v is Record<string,any>=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const balance=(n:unknown)=>Number.isSafeInteger(n)&&Number(n)>=0;
const levelId=(n:number)=>Number.isInteger(n)&&n>=1&&n<=500;
const starCount=(n:number)=>Number.isInteger(n)&&n>=1&&n<=3;
const objectiveKey=(id:number,kind:TowerObjective)=>String(id)+':'+kind;
function day(){const d=new Date();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();}
function initial():SaveData{
 return {schemaVersion:1,unlockedLevel:1,starsByLevel:{},coins:0,
  inventory:{ammo:0,power:0,aim:0,split:0,freeze:0,undo:0,pierce:0,magnet:0,chain:0},
  fragments:0,towerObjectives:{},settings:{sound:true,vibration:true,lowQuality:false},rewardLedger:{},
  cosmetics:{selected:'classic',owned:['classic']},daily:{day:day(),wins:0,claimed:false}};
}
/** Validate both the historic contract and the new balances before any write. */
function valid(x:any):x is SaveData {
 if(!record(x)||x.schemaVersion!==1||!balance(x.coins)||!levelId(x.unlockedLevel)||!balance(x.fragments)){return false;}
 if(!record(x.starsByLevel)||!Object.entries(x.starsByLevel).every(([k,v])=>/^[1-9]\d*$/.test(k)&&levelId(+k)&&starCount(Number(v))&&typeof v==='number')){return false;}
 if(!record(x.inventory)||!PROPS.every(k=>own(x.inventory,k)&&balance(x.inventory[k]))){return false;}
 if(!record(x.rewardLedger)||!Object.values(x.rewardLedger).every(v=>typeof v==='boolean')){return false;}
 if(!record(x.towerObjectives)||!Object.entries(x.towerObjectives).every(([k,v])=>v===true&&/^[1-9]\d*:(noProps|oneShot80)$/.test(k)&&levelId(+k.split(':')[0]))){return false;}
 if(!record(x.settings)||!['sound','vibration','lowQuality'].every(k=>typeof x.settings[k]==='boolean')){return false;}
 if(x.cosmetics!==undefined&&(!record(x.cosmetics)||!['classic','mint','gold','festival'].includes(x.cosmetics.selected)||
  !Array.isArray(x.cosmetics.owned)||!x.cosmetics.owned.every((s:unknown)=>typeof s==='string')||!x.cosmetics.owned.includes(x.cosmetics.selected))){return false;}
 return record(x.daily)&&typeof x.daily.day==='string'&&balance(x.daily.wins)&&typeof x.daily.claimed==='boolean';
}
/** Legacy profiles have exactly the original six inventory columns. Only absent extension
 * fields get defaults. A bad balance or a missing original key is never treated as a new player. */
function migrate(raw:unknown):SaveData|null{
 if(!record(raw)||raw.schemaVersion!==1||!record(raw.inventory)){return null;}
 const data={...raw,inventory:{...raw.inventory}} as Record<string,any>;
 for(const p of ['pierce','magnet','chain']){
  if(!own(data.inventory,p)){data.inventory[p]=0;}
 }
 if(!own(data,'fragments')){data.fragments=0;}
 if(!own(data,'towerObjectives')){data.towerObjectives={};}
 return valid(data)?data:null;
}
function recordWin(s:SaveData,id:number,stars:number,challenge:boolean){
 const old=s.starsByLevel[id]||0,first=old===0,three=stars===3&&old<3;
 const coins=(first?(challenge?30:20):0)+(three?10:0);
 s.starsByLevel[id]=Math.max(old,stars);s.coins+=coins;
 s.unlockedLevel=Math.max(s.unlockedLevel,Math.min(id+1,500));
 const today=day();
 if(s.daily.day!==today){s.daily={day:today,wins:0,claimed:false};}
 s.daily.wins++;
 return {coins,first,three};
}
function count80(s:SaveData){return Object.keys(s.towerObjectives).filter(k=>k.endsWith(':oneShot80')).length;}

export class SaveService {
 private key='one-shot-clear.v1'; data=initial(); storageOK=true;
 constructor(private storage:Storage,preview=false,readonly profile:'classic'|'tower'='classic'){
  if(profile==='tower'){this.key='one-shot-clear.tower.v1';}
  if(preview){this.key+='.preview';}
  let existing=false;
  for(const k of [this.key,this.key+'.backup']){
   try{
    const raw=storage.getItem(k);
    // Some Mini Game storage adapters report a missing key as the empty string.
    if(raw===null||raw===undefined||raw===''){continue;}
    existing=true;
    const parsed=JSON.parse(raw);
    // Never replace a newer/unknown primary format by replaying an older backup over it.
    if(k===this.key&&record(parsed)&&own(parsed,'schemaVersion')&&parsed.schemaVersion!==1){
     this.storageOK=false;return;
    }
    const migrated=migrate(parsed);
    if(migrated){this.data=migrated;return;}
   }catch{existing=true;}
  }
  // 无法迁移或恢复：不把新建空白档写回旧档。
  if(existing){this.storageOK=false;}
 }
 transact(apply:(next:SaveData)=>boolean){
  if(!this.storageOK){return false;}
  const next=clone(this.data);
  if(!apply(next)||!valid(next)){return false;}
  try{
   this.storage.setItem(this.key+'.backup',JSON.stringify(this.data));
   this.storage.setItem(this.key,JSON.stringify(next));
  }catch{this.storageOK=false;return false;}
  this.data=next;return true;
 }
 /** Classic coins, daily progress and star upgrade remain unchanged. */
 win(id:number,stars:number,challenge:boolean):number|null{
  if(this.profile==='tower'){return this.winTower(id,stars,challenge,{noProps:false,oneShot80:false})?.coins??null;}
  if(!levelId(id)||!starCount(stars)){return null;}
  let coins=0;
  const ok=this.transact(s=>{coins=recordWin(s,id,stars,challenge).coins;return true;});
  return ok?coins:null;
 }
 /** Settle stars, currency, objective ledger and skin in a single successful save write.
  * Achievements are per stage, not per attempt, prop or ad request. Replays can still count as daily wins. */
 winTower(id:number,stars:number,challenge:boolean,obj:{noProps:boolean;oneShot80:boolean}):TowerWinReward|null{
  if(this.profile!=='tower'||!levelId(id)||!starCount(stars)||!obj||typeof obj.noProps!=='boolean'||typeof obj.oneShot80!=='boolean'){return null;}
  const award:TowerWinReward={coins:0,fragments:0,unlockedSkin:false};
  const ok=this.transact(s=>{
   const beforeCoins=s.coins,beforeFragments=s.fragments;
   const base=recordWin(s,id,stars,challenge);
   s.fragments+=Number(base.first)+Number(base.three);
   for(const kind of ['noProps','oneShot80'] as const){
    const k=objectiveKey(id,kind);
    if(obj[kind]&&!own(s.towerObjectives,k)){
     s.towerObjectives[k]=true;s.coins+=OBJECTIVE_COINS[kind];s.fragments++;
    }
   }
   const c=s.cosmetics||{selected:'classic' as Skin,owned:['classic']};
   if(count80(s)>=3&&!c.owned.includes('festival')){
    c.owned.push('festival');s.cosmetics=c;award.unlockedSkin=true;
   }
   award.coins=s.coins-beforeCoins;award.fragments=s.fragments-beforeFragments;
   return true;
  });
  return ok?award:null;
 }
 get fragments(){return this.data.fragments;}
 get tower80Count(){return this.profile==='tower'?count80(this.data):0;}
 hasTowerObjective(id:number,kind:TowerObjective){
  return this.profile==='tower'&&own(this.data.towerObjectives,objectiveKey(id,kind));
 }
 /** A player chooses the exact item. Fragments are not a random draw. */
 redeemFragments(prop:Prop){
  if(this.profile!=='tower'||!TOWER_PROPS.includes(prop)){return false;}
  return this.transact(s=>{
   if(s.fragments<FRAGMENTS_PER_PROP){return false;}
   s.fragments-=FRAGMENTS_PER_PROP;s.inventory[prop]++;return true;
  });
 }
 buy(prop:Prop){
  if(!(this.profile==='tower'?TOWER_PROPS:CLASSIC_PROPS).includes(prop)){return false;}
  return this.transact(s=>{if(s.coins<PRICES[prop]){return false;}s.coins-=PRICES[prop];s.inventory[prop]++;return true;});
 }
 consume(prop:Prop){
  if(!(this.profile==='tower'?TOWER_PROPS:CLASSIC_PROPS).includes(prop)){return false;}
  return this.transact(s=>{if(s.inventory[prop]<1){return false;}s.inventory[prop]--;return true;});
 }
 reward(requestId:string,apply:(s:SaveData)=>void){
  return this.transact(s=>{if(!requestId||requestId==='__proto__'||own(s.rewardLedger,requestId)){return false;}
   apply(s);s.rewardLedger[requestId]=true;return true;});
 }
 get selectedSkin(){return this.data.cosmetics?.selected||'classic';}
 skinOwned(skin:string){return skin==='classic'||!!this.data.cosmetics?.owned.includes(skin);}
 hasSkin(skin:Skin){return this.skinOwned(skin);}
 pickSkin(skin:Skin){
  const prices={classic:0,mint:100,gold:150};
  if(!own(prices,skin)&&skin!=='festival'){return false;}
  return this.transact(s=>{
   const prefs=s.cosmetics||{selected:'classic' as Skin,owned:['classic']};
   if(!prefs.owned.includes(skin)){
    if(skin==='festival'||s.coins<prices[skin]){return false;}
    s.coins-=prices[skin];prefs.owned.push(skin);
   }
   s.cosmetics={selected:skin,owned:prefs.owned};return true;
  });
 }
 selectSkin(skin:Skin){return this.pickSkin(skin);}
 /** Unlike first-clear rewards, daily rewards must be explicitly claimed once. */
 claimDailyReward():{coins:number;fragments:number}|null{
  const award={coins:30,fragments:this.profile==='tower'?1:0};
  return this.transact(s=>{
   if(s.daily.day!==day()||s.daily.claimed||s.daily.wins<3){return false;}
   s.coins+=award.coins;s.fragments+=award.fragments;s.daily.claimed=true;return true;
  })?award:null;
 }
 dailyClaim(){return this.claimDailyReward()!==null;}
 setting<K extends keyof SaveData['settings']>(key:K,val:SaveData['settings'][K]){
  return this.transact(s=>{s.settings[key]=val;return true;});
 }
}
