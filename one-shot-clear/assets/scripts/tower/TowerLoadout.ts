import type {GameSession,Prop} from '../model/GameSession';
import {TOWER_PROPS} from '../services/SaveService';
import type {SaveService} from '../services/SaveService';

export type PropSource='trial'|'inventory';
/** Per-attempt, never serialized: one highlighted free trial, two active slots.
 * The caller locks on the first successful fire (never on UI touch/cancel).
 * A revive keeps this same object. Only a new attempt gets a fresh pair of slots. */
export class TowerLoadout{
 private readonly slots:Prop[]=[];
 private readonly spent=new Set<Prop>();
 private sealed=false;
 constructor(readonly trial:Prop|null=null,initial:readonly Prop[]=[]){
  for(const p of initial){
   if(this.slots.length<2&&TOWER_PROPS.includes(p)&&!this.slots.includes(p)){this.slots.push(p);}
  }
 }
 get locked(){return this.sealed;}
 get selected():readonly Prop[]{return [...this.slots];}
 get used():readonly Prop[]{return [...this.spent];}
 get noProps(){return this.spent.size===0;}
 isSelected(p:Prop){return this.slots.includes(p);}
 isUsed(p:Prop){return this.spent.has(p);}
 /** A spent slot cannot be unequipped before firing to obtain a third use. */
 toggle(p:Prop){
  if(this.sealed||this.spent.has(p)||!TOWER_PROPS.includes(p)){return false;}
  const i=this.slots.indexOf(p);
  if(i>=0){this.slots.splice(i,1);return true;}
  if(this.slots.length>=2){return false;}
  this.slots.push(p);return true;
 }
 lock(){this.sealed=true;}
 private source(p:Prop,save:SaveService):PropSource|null{
  if(save.profile!=='tower'||!this.isSelected(p)||this.isUsed(p)){return null;}
  if(p===this.trial){return 'trial';}
  return save.storageOK&&save.data.inventory[p]>0?'inventory':null;
 }
 canActivate(p:Prop,session:GameSession,save:SaveService){return session.mode==='tower'&&!!this.source(p,save)&&session.canUse(p);}
 /** Inventory reservation is synchronous and happens inside the session eligibility gate:
  * a cancelled/blocked action consumes neither inventory nor the slot. A trial costs no save write. */
 activate(p:Prop,session:GameSession,save:SaveService):PropSource|null{
  const source=this.source(p,save);
  if(session.mode!=='tower'||!source||!session.use(p,source==='inventory'?()=>save.consume(p):undefined)){return null;}
  this.spent.add(p);return source;
 }
}
