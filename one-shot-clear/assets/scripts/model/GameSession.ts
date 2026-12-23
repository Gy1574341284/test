import type {Level} from './Level';
import {ReactionQueue} from './ReactionQueue';
export type Phase='ready'|'flight'|'won'|'lost'|'paused';
export type Prop='ammo'|'power'|'aim'|'split'|'freeze'|'undo'|'pierce'|'magnet'|'chain';
export type TargetState={id:string,x:number,y:number,hp:number,color:string};
export interface Snapshot {ammo:number;targets:TargetState[];clock:number;freezeUntil:number;shots:number}
export class GameSession {
  phase:Phase='ready'; ammo:number; tick=0; shotTick=0; quiet=0; combo=0; revived=false; assisted=false;
  targets:TargetState[]; reactions=new ReactionQueue(); previous?:Snapshot;
  queuedPower=false; queuedSplit=false; extendedAim=false; freezeUntil=0;
  queuedPierce=false; queuedMagnet=false; queuedChain=false;
  private beforePause:Phase='ready';
  private shots=0;private shotsAtRevive=0;
  onHit?:(target:TargetState,dead:boolean,combo:number)=>void;
  constructor(readonly level:Level,readonly mode:'classic'|'tower'='classic'){
    this.ammo=level.ammo;
    this.targets=level.targets.map(([id,x,y,color,hp])=>({id,x,y,color,hp}));
  }
  get remaining(){return this.targets.filter(t=>t.hp>0).length}
  /** 经典档沿用原判星；拆塔按解题效率，鼓励试用道具，不按购买了几颗球加星。 */
  get stars(){
    if(this.mode==='tower'){
      if(this.revived){return this.shots-this.shotsAtRevive<=1?2:1;}
      return this.shots<=1||this.shots<this.level.ammo?3:2;
    }
    return this.revived?1:!this.assisted&&this.ammo>0?3:2;
  }
  fire(){
    if(this.phase!=='ready'||this.ammo<1)return false;
    this.previous={ammo:this.ammo,targets:this.targets.map(t=>({...t})),clock:this.tick,freezeUntil:this.freezeUntil,shots:this.shots};
    this.shots++;this.ammo--;this.shotTick=0;this.quiet=0;this.combo=0;this.phase='flight';return true;
  }
  pause(){if(this.phase==='ready'||this.phase==='flight'){this.beforePause=this.phase;this.phase='paused';}}
  resume(){if(this.phase==='paused')this.phase=this.beforePause;}
  damage(id:string,damage=1,radius=0){
    if(this.phase!=='flight')return;
    const t=this.targets.find(v=>v.id===id);
    if(!t||t.hp<=0)return;
    t.hp=Math.max(0,t.hp-damage);
    const dead=t.hp===0;
    if(dead)this.combo++;
    this.onHit?.(t,dead,this.combo);
    if(dead&&radius>0)for(const other of this.targets){
      if(other.hp>0&&other.id!==id&&Math.hypot(other.x-t.x,other.y-t.y)<=radius){
        this.reactions.push(other.id,1,this.tick+5);
      }
    }
  }
  step(moving:boolean,chainRadius:number){
    if(this.phase!=='flight')return;
    this.tick++;this.shotTick++;
    this.reactions.drain(this.tick,e=>this.damage(e.id,e.damage,chainRadius));
    this.quiet=moving||this.reactions.size?0:this.quiet+1;
    if(this.reactions.size===0&&(this.remaining===0||this.quiet>=36||this.shotTick>=480)||this.shotTick>=720){
      this.reactions.clear();
      this.phase=this.remaining===0?'won':this.ammo===0?'lost':'ready';
      this.clearShotProps();
    }
  }
  canUse(prop:Prop){
    if(this.phase!=='ready')return false;
    switch(prop){
      case 'ammo':return true;
      case 'undo':return !!this.previous;
      case 'power':return !this.queuedPower;
      case 'split':return !this.queuedSplit;
      case 'aim':return !this.extendedAim;
      case 'freeze':return this.freezeUntil<=this.tick;
      case 'pierce':return this.mode==='tower'&&!this.queuedPierce;
      case 'magnet':return this.mode==='tower'&&!this.queuedMagnet;
      case 'chain':return this.mode==='tower'&&!this.queuedChain;
      default:return false;
    }
  }
  /** 扣库存只在动作可用时执行。持久化失败不会装备、耗球或标记辅助。 */
  use(prop:Prop,reserve?:()=>boolean){
    if(!this.canUse(prop)||(reserve&&!reserve())){return false;}
    if(prop==='ammo')this.ammo++;
    if(prop==='power')this.queuedPower=true;
    if(prop==='aim')this.extendedAim=true;
    if(prop==='split')this.queuedSplit=true;
    if(prop==='freeze')this.freezeUntil=this.tick+180;
    if(prop==='pierce'){this.queuedPierce=true;}
    if(prop==='magnet'){this.queuedMagnet=true;}
    if(prop==='chain'){this.queuedChain=true;}
    if(prop==='undo'&&this.previous){
      this.ammo=this.previous.ammo;this.targets=this.previous.targets.map(t=>({...t}));
      this.shots=this.previous.shots;this.tick=this.previous.clock;this.freezeUntil=this.previous.freezeUntil;this.previous=undefined;this.reactions.clear();
      this.clearShotProps();
    }
    this.assisted=true;return true;
  }
  /** These attachments belong to one shot. Undo restores bodies/ammo but never refunds an attachment. */
  private clearShotProps(){
    this.queuedPower=false;this.queuedSplit=false;this.extendedAim=false;
    this.queuedPierce=false;this.queuedMagnet=false;this.queuedChain=false;
  }
  revive(){
    if(this.phase!=='lost'||this.revived){return false;}
    this.ammo=2;this.revived=true;this.assisted=true;this.phase='ready';
    if(this.mode==='tower'){this.shotsAtRevive=this.shots;this.previous=undefined;}
    return true;
  }
}
