import type {Storage} from '../services/SaveService';
import type {EnergyProp} from './EnergyTypes';

export const ENERGY_PROPS:readonly EnergyProp[]=['magnet','rainbow','mirror','super','freeze','pierce','ammo'];
export const ENERGY_COST:Record<EnergyProp,number>={magnet:40,rainbow:35,mirror:45,super:60,freeze:35,pierce:45,ammo:50};
export const ENERGY_PROP_LABEL:Record<EnergyProp,string>={magnet:'磁力核心',rainbow:'彩虹核心',mirror:'镜像核心',super:'超级爆芯',freeze:'时间冻结',pierce:'穿透核心',ammo:'补充能量'};
const today=()=>{const d=new Date();return [d.getFullYear(),d.getMonth()+1,d.getDate()].join('-');};
const safe=(n:unknown)=>Number.isSafeInteger(n)&&Number(n)>=0;
const makeInventory=()=>Object.fromEntries(ENERGY_PROPS.map(p=>[p,0])) as Record<EnergyProp,number>;
type Data={version:1;unlocked:number;stars:Record<string,number>;coins:number;shards:number;inventory:Record<EnergyProp,number>;medals:Record<string,true>;daily:{day:string,wins:number,claimed:boolean};settings:{sound:boolean,vibration:boolean,lowQuality:boolean};ledger:Record<string,true>};
export interface EnergyReward{coins:number;shards:number;newMedal:boolean}
const initial=():Data=>({version:1,unlocked:1,stars:{},coins:0,shards:0,inventory:makeInventory(),medals:{},daily:{day:today(),wins:0,claimed:false},settings:{sound:true,vibration:true,lowQuality:false},ledger:{}});
const obj=(x:any)=>x&&typeof x==='object'&&!Array.isArray(x);
const clone=<T>(a:T):T=>JSON.parse(JSON.stringify(a));
const idOK=(n:number)=>Number.isInteger(n)&&n>0&&n<=500;
const valid=(d:any):d is Data=>obj(d)&&d.version===1&&idOK(d.unlocked)&&safe(d.coins)&&safe(d.shards)&&obj(d.stars)&&Object.entries(d.stars).every(([k,v])=>String(+k)===k&&idOK(+k)&&Number.isInteger(v)&&Number(v)>=1&&Number(v)<=3)&&obj(d.inventory)&&ENERGY_PROPS.every(p=>safe(d.inventory[p]))&&obj(d.medals)&&Object.entries(d.medals).every(([k,v])=>String(+k)===k&&idOK(+k)&&v===true)&&obj(d.daily)&&typeof d.daily.day==='string'&&safe(d.daily.wins)&&typeof d.daily.claimed==='boolean'&&obj(d.settings)&&['sound','vibration','lowQuality'].every(k=>typeof d.settings[k]==='boolean')&&obj(d.ledger)&&Object.values(d.ledger).every(v=>v===true);
export class EnergySave {
 readonly key:string;data=initial();storageOK=true;
 constructor(private readonly storage:Storage,preview=false){
  this.key='one-shot-clear.energy.v1'+(preview?'.preview':'');let seen=false;
  for(const key of [this.key,this.key+'.backup'])try{
   const raw=storage.getItem(key);if(!raw)continue;seen=true;const d=JSON.parse(raw);
   if(key===this.key&&obj(d)&&'version' in d&&d.version!==1){this.storageOK=false;return;}
   if(valid(d)){this.data=d;return;}
  }catch{seen=true;}
  if(seen)this.storageOK=false;
 }
 private change(fn:(data:Data)=>boolean){if(!this.storageOK)return false;const next=clone(this.data);if(!fn(next)||!valid(next))return false;
  try{this.storage.setItem(this.key+'.backup',JSON.stringify(this.data));this.storage.setItem(this.key,JSON.stringify(next));}catch{this.storageOK=false;return false;}this.data=next;return true;}
 win(id:number,stars:number,noProp:boolean):EnergyReward|null{
  if(!idOK(id)||!Number.isInteger(stars)||stars<1||stars>3)return null;
  const r:EnergyReward={coins:0,shards:0,newMedal:false};
  return this.change(d=>{const old=d.stars[id]||0,first=old===0,three=stars===3&&old<3;
   r.coins=(first?20:0)+(three?10:0);r.shards=Number(first)+Number(three);
   if(noProp&&!d.medals[id]){d.medals[id]=true;r.coins+=10;r.shards++;r.newMedal=true;}
   d.coins+=r.coins;d.shards+=r.shards;d.stars[id]=Math.max(old,stars);d.unlocked=Math.max(d.unlocked,Math.min(id+1,500));
   if(d.daily.day!==today())d.daily={day:today(),wins:0,claimed:false};d.daily.wins++;return true;
  })?r:null;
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
