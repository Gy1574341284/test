import type {Storage} from '../services/SaveService';
import type {EnergyProp,EnergyKind,EnergyFusion} from './EnergyTypes';

export const ENERGY_PROPS:readonly EnergyProp[]=['magnet','rainbow','mirror','super','freeze','pierce','ammo'];
export const ENERGY_COST:Record<EnergyProp,number>={magnet:40,rainbow:35,mirror:45,super:60,freeze:35,pierce:45,ammo:50};
export const ENERGY_PROP_LABEL:Record<EnergyProp,string>={magnet:'磁力核心',rainbow:'彩虹核心',mirror:'镜像核心',super:'超级爆芯',freeze:'时间冻结',pierce:'穿透核心',ammo:'补充能量'};
export const ENERGY_KINDS:readonly EnergyKind[]=['red','blue','yellow','green','purple','rainbow','mirror','super','ice','pierce','plain'];
export const FUSIONS:readonly EnergyFusion[]=['thunder','vortex','nova','echo','rainbow'];
export const FUSION_NAMES:Record<EnergyFusion,string>={thunder:'雷电爆破',vortex:'磁力漩涡',nova:'超级爆炸',echo:'镜像分裂',rainbow:'彩虹脉冲'};
export const FUSION_RECIPE:Record<EnergyFusion,string>={thunder:'红 + 黄',vortex:'蓝 + 绿',nova:'紫 + 红',echo:'蓝 + 紫',rainbow:'红 + 蓝 + 黄 + 绿 + 紫'};
export type EnergySkin='classic'|'sherbet'|'aurora'|'royal';
export const ENERGY_SKINS:readonly EnergySkin[]=['classic','sherbet','aurora','royal'];
export const SKIN_NAMES:Record<EnergySkin,string>={classic:'原味糖液',sherbet:'水果雪酪',aurora:'极光果冻',royal:'金箔庆典'};
const today=()=>{const d=new Date();return [d.getFullYear(),d.getMonth()+1,d.getDate()].join('-');};
const safe=(n:unknown)=>Number.isSafeInteger(n)&&Number(n)>=0;
const makeInventory=()=>Object.fromEntries(ENERGY_PROPS.map(p=>[p,0])) as Record<EnergyProp,number>;
type Legacy={version:1;unlocked:number;stars:Record<string,number>;coins:number;shards:number;inventory:Record<EnergyProp,number>;medals:Record<string,true>;daily:{day:string,wins:number,claimed:boolean};settings:{sound:boolean,vibration:boolean,lowQuality:boolean};ledger:Record<string,true>};
type Data=Omit<Legacy,'version'>&{version:2;legacy:{unlocked:number;stars:Record<string,number>}|null;discovered:Partial<Record<EnergyFusion,true>>;encountered:Partial<Record<EnergyKind,true>>;skinsOwned:EnergySkin[];skin:EnergySkin;bestCombo:number;endless:{bestScore:number;bestWave:number;bestCombo:number;plays:number}};
export interface EnergyReward{coins:number;shards:number;newMedal:boolean;newSkins?:EnergySkin[]}
const initial=():Data=>({version:2,unlocked:1,stars:{},coins:0,shards:0,inventory:makeInventory(),medals:{},daily:{day:today(),wins:0,claimed:false},settings:{sound:true,vibration:true,lowQuality:false},ledger:{},legacy:null,discovered:{},encountered:{},skinsOwned:['classic'],skin:'classic',bestCombo:0,endless:{bestScore:0,bestWave:0,bestCombo:0,plays:0}});
const obj=(x:any)=>x&&typeof x==='object'&&!Array.isArray(x);
const clone=<T>(a:T):T=>JSON.parse(JSON.stringify(a));
const idOK=(n:number)=>Number.isInteger(n)&&n>0&&n<=500;
const starsOK=(s:any)=>obj(s)&&Object.entries(s).every(([k,v])=>String(+k)===k&&idOK(+k)&&Number.isInteger(v)&&Number(v)>=1&&Number(v)<=3);
const baseOK=(d:any)=>obj(d)&&idOK(d.unlocked)&&safe(d.coins)&&safe(d.shards)&&starsOK(d.stars)&&obj(d.inventory)&&ENERGY_PROPS.every(p=>safe(d.inventory[p]))&&obj(d.medals)&&Object.entries(d.medals).every(([k,v])=>String(+k)===k&&idOK(+k)&&v===true)&&obj(d.daily)&&typeof d.daily.day==='string'&&safe(d.daily.wins)&&typeof d.daily.claimed==='boolean'&&obj(d.settings)&&['sound','vibration','lowQuality'].every(k=>typeof d.settings[k]==='boolean')&&obj(d.ledger)&&Object.values(d.ledger).every(v=>v===true);
const valid=(d:any):d is Data=>baseOK(d)&&d.version===2&&(d.legacy===null||obj(d.legacy)&&idOK(d.legacy.unlocked)&&starsOK(d.legacy.stars))&&obj(d.discovered)&&Object.entries(d.discovered).every(([k,v])=>FUSIONS.includes(k as EnergyFusion)&&v===true)&&obj(d.encountered)&&Object.entries(d.encountered).every(([k,v])=>ENERGY_KINDS.includes(k as EnergyKind)&&v===true)&&Array.isArray(d.skinsOwned)&&d.skinsOwned.every((x:any)=>ENERGY_SKINS.includes(x))&&d.skinsOwned.includes('classic')&&d.skinsOwned.includes(d.skin)&&ENERGY_SKINS.includes(d.skin)&&safe(d.bestCombo)&&obj(d.endless)&&['bestScore','bestWave','bestCombo','plays'].every(k=>safe(d.endless[k]));
function grantSkins(d:Data):EnergySkin[]{
 const out:EnergySkin[]=[];const add=(s:EnergySkin,yes:boolean)=>{if(yes&&!d.skinsOwned.includes(s)){d.skinsOwned.push(s);out.push(s);}};
 add('sherbet',Object.keys(d.discovered).length>=2);add('aurora',FUSIONS.every(f=>d.discovered[f]));add('royal',Array.from({length:10},(_,i)=>i+1).every(i=>!!d.stars[i]));return out;
}
function discoveries(d:Data,kinds:readonly EnergyKind[],fusions:readonly EnergyFusion[],combo:number){
 for(const k of kinds)if(ENERGY_KINDS.includes(k))d.encountered[k]=true;
 for(const k of fusions)if(FUSIONS.includes(k))d.discovered[k]=true;
 if(safe(combo))d.bestCombo=Math.max(d.bestCombo,combo);
}
export class EnergySave {
 readonly key:string;data=initial();storageOK=true;
 constructor(private readonly storage:Storage,preview=false){
  const suffix=preview?'.preview':'';
  this.key='one-shot-clear.energy.v2'+suffix;let seen=false;
  for(const key of [this.key,this.key+'.backup'])try{
   const raw=storage.getItem(key);if(!raw)continue;seen=true;const d=JSON.parse(raw);
   if(key===this.key&&obj(d)&&'version' in d&&d.version!==2){this.storageOK=false;return;}
   if(valid(d)){this.data=d;return;}
  }catch{seen=true;}
  if(seen){this.storageOK=false;return;}
  // V0.9 challenge layout is replaced: preserve its untouched save, carry currency, inventory and
  // settings to the new profile and show the historic star count. The reauthored campaign starts at 1.
  const legacyKey='one-shot-clear.energy.v1'+suffix;let oldSeen=false;
  for(const key of [legacyKey,legacyKey+'.backup'])try{
   const raw=storage.getItem(key);if(!raw)continue;oldSeen=true;const old=JSON.parse(raw) as Legacy;
   if(key===legacyKey&&obj(old)&&'version' in old&&old.version!==1){this.storageOK=false;return;}
   if(old.version===1&&baseOK(old)){
    this.data.coins=old.coins;this.data.shards=old.shards;this.data.inventory=clone(old.inventory);this.data.settings=clone(old.settings);this.data.daily=clone(old.daily);this.data.ledger=clone(old.ledger);this.data.legacy={unlocked:old.unlocked,stars:clone(old.stars)};return;
   }
  }catch{oldSeen=true;}
  if(oldSeen)this.storageOK=false;
 }
 private change(fn:(data:Data)=>boolean){if(!this.storageOK)return false;const next=clone(this.data);if(!fn(next)||!valid(next))return false;
  try{this.storage.setItem(this.key+'.backup',JSON.stringify(this.data));this.storage.setItem(this.key,JSON.stringify(next));}catch{this.storageOK=false;return false;}this.data=next;return true;}
 win(id:number,stars:number,noProp:boolean,kinds:readonly EnergyKind[]=[],fusions:readonly EnergyFusion[]=[],combo=0):EnergyReward|null{
  if(!idOK(id)||!Number.isInteger(stars)||stars<1||stars>3)return null;
  const r:EnergyReward={coins:0,shards:0,newMedal:false};
  return this.change(d=>{const old=d.stars[id]||0,first=old===0,three=stars===3&&old<3;
   r.coins=(first?20:0)+(three?10:0);r.shards=Number(first)+Number(three);
   if(noProp&&!d.medals[id]){d.medals[id]=true;r.coins+=10;r.shards++;r.newMedal=true;}
   d.coins+=r.coins;d.shards+=r.shards;d.stars[id]=Math.max(old,stars);d.unlocked=Math.max(d.unlocked,Math.min(id+1,500));
   if(d.daily.day!==today())d.daily={day:today(),wins:0,claimed:false};d.daily.wins++;
   discoveries(d,kinds,fusions,combo);r.newSkins=grantSkins(d);return true;
  })?r:null;
 }
 discover(kinds:readonly EnergyKind[],fusions:readonly EnergyFusion[],combo:number){
  const novel=kinds.some(k=>ENERGY_KINDS.includes(k)&&!this.data.encountered[k])||fusions.some(k=>FUSIONS.includes(k)&&!this.data.discovered[k])||(safe(combo)&&combo>this.data.bestCombo);
  if(!novel)return [] as EnergySkin[];let result:EnergySkin[]=[];
  return this.change(d=>{discoveries(d,kinds,fusions,combo);result=grantSkins(d);return true;})?result:[] as EnergySkin[];
 }
 selectSkin(s:EnergySkin){return this.change(d=>{if(!d.skinsOwned.includes(s))return false;d.skin=s;return true;});}
 get starsEarned(){return Object.values(this.data.stars).reduce((a,b)=>a+b,0);}
 get chapterClears(){return Array.from({length:10},(_,i)=>i+1).filter(i=>!!this.data.stars[i]).length;}
 get trophyCount(){return [this.chapterClears===10,this.starsEarned>=30,Object.keys(this.data.medals).length>=5,this.data.bestCombo>=30,this.data.endless.bestWave>=5].filter(Boolean).length;}
 /** One free endless run earns a bounded reward and a local personal record. No video assistance. */
 finishEndless(runId:string,clears:number,score:number,combo:number){
  if(!runId||!safe(clears)||!safe(score)||!safe(combo))return null;const reward=Math.min(30,clears*3);
  return this.change(d=>{const key='endless:'+runId;if(d.ledger[key])return false;d.ledger[key]=true;d.endless.plays++;d.endless.bestWave=Math.max(d.endless.bestWave,clears);d.endless.bestScore=Math.max(d.endless.bestScore,score);d.endless.bestCombo=Math.max(d.endless.bestCombo,combo);d.bestCombo=Math.max(d.bestCombo,combo);d.coins+=reward;grantSkins(d);return true;})?reward:null;
 }
 buy(p:EnergyProp,currency:'coins'|'shards'){return this.change(d=>{if(!ENERGY_PROPS.includes(p))return false;const price=currency==='coins'?ENERGY_COST[p]:3;if(d[currency]<price)return false;d[currency]-=price;d.inventory[p]++;return true;});}
 consume(p:EnergyProp){return this.change(d=>{if(!ENERGY_PROPS.includes(p)||d.inventory[p]<=0)return false;d.inventory[p]--;return true;});}
 adReward(id:string,p:EnergyProp){return this.change(d=>{if(!id||!ENERGY_PROPS.includes(p)||d.ledger[id])return false;d.ledger[id]=true;d.inventory[p]++;return true;});}
 adDouble(id:string,coins:number){return this.change(d=>{if(!id||!safe(coins)||coins<=0||d.ledger[id])return false;d.ledger[id]=true;d.coins+=coins;return true;});}
 get dailyWins(){return this.data.daily.day===today()?this.data.daily.wins:0;}
 get dailyClaimed(){return this.data.daily.day===today()&&this.data.daily.claimed;}
 claim(){return this.change(d=>{if(d.daily.day!==today()||d.daily.wins<3||d.daily.claimed)return false;d.daily.claimed=true;d.coins+=30;d.shards++;return true;});}
 setting(key:keyof Data['settings'],value:boolean){return this.change(d=>{if(!Object.prototype.hasOwnProperty.call(d.settings,key)||typeof value!=='boolean')return false;d.settings[key]=value;return true;});}
}
