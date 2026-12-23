import type {Level} from './Level';
import {ReactionQueue} from './ReactionQueue';
export type Phase='ready'|'flight'|'won'|'lost'|'paused';
export type Prop='ammo'|'power'|'aim'|'split'|'freeze'|'undo';
export type TargetState={id:string,x:number,y:number,hp:number,color:string};
export interface Snapshot {ammo:number;targets:TargetState[];clock:number;freezeUntil:number}
export class GameSession {
  phase:Phase='ready'; ammo:number; tick=0; shotTick=0; quiet=0; combo=0; revived=false; assisted=false;
  targets:TargetState[]; reactions=new ReactionQueue(); previous?:Snapshot;
  queuedPower=false; queuedSplit=false; extendedAim=false; freezeUntil=0;
  private beforePause:Phase='ready';
  onHit?:(target:TargetState,dead:boolean,combo:number)=>void;
  constructor(readonly level:Level){
    this.ammo=level.ammo;
    this.targets=level.targets.map(([id,x,y,color,hp])=>({id,x,y,color,hp}));
  }
  get remaining(){return this.targets.filter(t=>t.hp>0).length}
  get stars(){return this.revived?1:!this.assisted&&this.ammo>0?3:2}
  fire(){
    if(this.phase!=='ready'||this.ammo<1)return false;
    this.previous={ammo:this.ammo,targets:this.targets.map(t=>({...t})),clock:this.tick,freezeUntil:this.freezeUntil};
    this.ammo--;this.shotTick=0;this.quiet=0;this.combo=0;this.phase='flight';return true;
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
      this.queuedPower=false;this.queuedSplit=false;this.extendedAim=false;
    }
  }
  canUse(prop:Prop){
    if(this.phase!=='ready')return false;
    switch(prop){case 'undo': return !!this.previous;case 'power':return !this.queuedPower;case 'split':return !this.queuedSplit;case 'aim':return !this.extendedAim;case 'freeze':return this.freezeUntil<=this.tick;default:return true;}
  }
  use(prop:Prop){
    if(!this.canUse(prop))return false;
    if(prop==='ammo')this.ammo++;
    if(prop==='power')this.queuedPower=true;
    if(prop==='aim')this.extendedAim=true;
    if(prop==='split')this.queuedSplit=true;
    if(prop==='freeze')this.freezeUntil=this.tick+180;
    if(prop==='undo'&&this.previous){
      this.ammo=this.previous.ammo;this.targets=this.previous.targets.map(t=>({...t}));
      this.tick=this.previous.clock;this.freezeUntil=this.previous.freezeUntil;this.previous=undefined;this.reactions.clear();
      this.queuedPower=false;this.queuedSplit=false;this.extendedAim=false;
    }
    this.assisted=true;return true;
  }
  revive(){if(this.phase!=='lost'||this.revived)return false;this.ammo=2;this.revived=true;this.assisted=true;this.phase='ready';return true;}
}
