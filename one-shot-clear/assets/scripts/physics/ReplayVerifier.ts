import {Node} from 'cc';
import type {Level} from '../model/Level';
import {GameSession} from '../model/GameSession';
import {PhysicsWorld, PHYSICS_VERSION} from './PhysicsWorld';
import type {Shot} from './PhysicsWorld';

export interface ReplayResult {
 levelId:number;seed:number;physicsVersion:string;fps:number;shots:Shot[];
 phase:string;remaining:number;ammo:number;hp:number[];positions:number[][];ticks:number;
}
// 在仅有一个实验台的 Creator 预览中调用。与玩家使用同一个 PhysicsWorld。
export function replay(parent:Node,level:Level,shots:Shot[],fps:30|60):ReplayResult{
 const s=new GameSession(level),w=new PhysicsWorld(parent,s,()=>{});
 try{
  for(const shot of shots){
   if(s.phase!=='ready'||!w.fire(shot))break;
   const inFlight=()=>s.phase==='flight';
   for(let f=0;f<fps*13&&inFlight();f++)w.update(1/fps);
   if(inFlight())throw Error('超出结算时间');
  }
  return {levelId:level.id,seed:level.seed,physicsVersion:PHYSICS_VERSION,fps,shots,phase:s.phase,remaining:s.remaining,ammo:s.ammo,hp:s.targets.map(t=>t.hp),positions:s.targets.map(t=>[Math.round(t.x*1000)/1000,Math.round(t.y*1000)/1000]),ticks:s.tick};
 }finally{w.destroy();}
}
export function compareReplay(parent:Node,level:Level,shots:Shot[],prepare?:()=>void){
 prepare?.();const at60=replay(parent,level,shots,60);prepare?.();const at30=replay(parent,level,shots,30);
 const state=(r:ReplayResult)=>JSON.stringify([r.phase,r.remaining,r.ammo,r.hp,r.positions,r.ticks]);
 return {at60,at30,consistent:state(at60)===state(at30),solved:at60.phase==='won'&&at30.phase==='won'};
}
