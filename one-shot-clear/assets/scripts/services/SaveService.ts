import type {Prop} from '../model/GameSession';
export interface SaveData {
 schemaVersion:1; unlockedLevel:number; starsByLevel:Record<string,number>; coins:number;
 inventory:Record<Prop,number>; settings:{sound:boolean;vibration:boolean;lowQuality:boolean};
 rewardLedger:Record<string,boolean>; cosmetics?:{selected:'classic'|'mint'|'gold';owned:string[]}; daily:{day:string;wins:number;claimed:boolean}
}
export interface Storage {getItem(k:string):string|null;setItem(k:string,v:string):void}
export const PROPS:Prop[]=['ammo','power','aim','split','freeze','undo'];
export const PRICES:Record<Prop,number>={ammo:35,power:45,aim:25,split:55,freeze:40,undo:50};
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
function day(){const d=new Date();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();}
function initial():SaveData{return {schemaVersion:1,unlockedLevel:1,starsByLevel:{},coins:0,inventory:{ammo:0,power:0,aim:0,split:0,freeze:0,undo:0},settings:{sound:true,vibration:true,lowQuality:false},rewardLedger:{},cosmetics:{selected:'classic',owned:['classic']},daily:{day:day(),wins:0,claimed:false}};}
function valid(x:any):x is SaveData {
 return !!x&&x.schemaVersion===1&&Number.isSafeInteger(x.coins)&&x.coins>=0&&Number.isInteger(x.unlockedLevel)&&x.unlockedLevel>=1&&x.unlockedLevel<=500&&x.starsByLevel&&Object.entries(x.starsByLevel).every(([k,v])=>/^\d+$/.test(k)&&+k>=1&&+k<=500&&Number.isInteger(v)&&Number(v)>=1&&Number(v)<=3)&&x.rewardLedger&&x.inventory&&PROPS.every(k=>Number.isSafeInteger(x.inventory[k])&&x.inventory[k]>=0)&&x.settings&&['sound','vibration','lowQuality'].every(k=>typeof x.settings[k]==='boolean')&&x.daily&&typeof x.daily.day==='string'&&Number.isSafeInteger(x.daily.wins)&&x.daily.wins>=0&&typeof x.daily.claimed==='boolean';
}
export class SaveService {
 private key='one-shot-clear.v1'; data=initial(); storageOK=true;
 constructor(private storage:Storage,preview=false){
  if(preview)this.key += '.preview';
  let existing=false;
  for(const k of [this.key,this.key+'.backup']){
   try{const raw=storage.getItem(k);if(!raw)continue;existing=true;const parsed=JSON.parse(raw);if(valid(parsed)){this.data=parsed;return;}}catch{existing=true;}
  }
  // 无法迁移或恢复：保留旧文件，拒绝覆盖。
  if(existing)this.storageOK=false;
 }
 transact(apply:(next:SaveData)=>boolean){
  if(!this.storageOK)return false;
  const next=clone(this.data);
  if(!apply(next)||!valid(next))return false;
  try{this.storage.setItem(this.key+'.backup',JSON.stringify(this.data));this.storage.setItem(this.key,JSON.stringify(next));}
  catch{this.storageOK=false;return false;}
  this.data=next;return true;
 }
 win(id:number,stars:number,challenge:boolean){
  let amount=0;
  const ok=this.transact(s=>{
   const previous=s.starsByLevel[id]||0;
   if(previous===0)amount=challenge?30:20;
   if(stars===3&&previous<3)amount+=10;
   s.starsByLevel[id]=Math.max(previous,stars);s.coins+=amount;
   s.unlockedLevel=Math.max(s.unlockedLevel,Math.min(id+1,500));
   if(s.daily.day!==day())s.daily={day:day(),wins:0,claimed:false};
   s.daily.wins++;return true;
  });return ok?amount:null;
 }
 buy(prop:Prop){return this.transact(s=>{if(s.coins<PRICES[prop])return false;s.coins-=PRICES[prop];s.inventory[prop]++;return true;});}
 consume(prop:Prop){return this.transact(s=>{if(s.inventory[prop]<1)return false;s.inventory[prop]--;return true;});}
 reward(requestId:string,apply:(s:SaveData)=>void){return this.transact(s=>{if(!requestId||s.rewardLedger[requestId])return false;apply(s);s.rewardLedger[requestId]=true;return true;});}
 get selectedSkin(){return this.data.cosmetics?.selected||'classic';}
  skinOwned(skin:string){return skin==='classic'||!!this.data.cosmetics?.owned.includes(skin);}
  pickSkin(skin:'classic'|'mint'|'gold'){
    const prices={classic:0,mint:100,gold:150};
    return this.transact(s=>{
      const prefs=s.cosmetics||{selected:'classic' as const,owned:['classic']};
      if(!prefs.owned.includes(skin)){if(s.coins<prices[skin])return false;s.coins-=prices[skin];prefs.owned.push(skin);}
      s.cosmetics={selected:skin,owned:prefs.owned};return true;
    });
  }
 dailyClaim(){return this.transact(s=>{if(s.daily.day!==day()||s.daily.claimed||s.daily.wins<3)return false;s.coins+=30;s.daily.claimed=true;return true;});}
 setting<K extends keyof SaveData['settings']>(key:K,val:SaveData['settings'][K]){return this.transact(s=>{s.settings[key]=val;return true;});}
}
