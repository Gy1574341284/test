import {ENERGY_LEVELS,getEnergyLevel} from './EnergyLevels';
import type {EnergyLevel,EnergyPoint} from './EnergyTypes';
export const ENDLESS_INITIAL_ENERGY=7;
export const ENDLESS_ENERGY_CAP=7;
export interface EndlessRun {
 id:string;seed:number;wave:number;energy:number;clears:number;score:number;combo:number;finished:boolean;reward:number|null;
}
function mix(n:number){n=Math.imul(n^(n>>>16),0x45d9f3b);n=Math.imul(n^(n>>>16),0x45d9f3b);return (n^(n>>>16))>>>0;}
export function newEndlessRun(seed=(Date.now()^Math.floor(Math.random()*0xffffffff))>>>0):EndlessRun{
 return {id:Date.now().toString(36)+'-'+seed.toString(36)+'-'+Math.random().toString(36).slice(2,8),seed,wave:1,energy:ENDLESS_INITIAL_ENERGY,clears:0,score:0,combo:0,finished:false,reward:null};
}
export function endlessSource(seed:number,wave:number){
 let selected=0;
 for(let w=1;w<=Math.max(1,Math.floor(wave));w++){
  const bag=w<=2?[1,2,3,4]:w<=5?[3,4,5,6,7,8]:[4,5,6,7,8,9,10];
  let index=mix(seed+Math.imul(w,2654435761))%bag.length;
  if(bag[index]===selected)index=(index+1)%bag.length;
  selected=bag[index];
 }
 return selected;
}
/** Seeded difficulty pools + reflected/rotated verified recipes, not arbitrary unsolvable candy scatter.
 * Authored motion envelopes remain in the tray under the same reflection. */
export function endlessLevel(seed:number,wave:number,energy:number):EnergyLevel {
 const source=getEnergyLevel(endlessSource(seed,wave))||ENERGY_LEVELS[0];
 const bits=mix(seed^Math.imul(wave,0x7feb352d));return transformEndlessRecipe(source,bits&3,energy,wave);
}
export function transformEndlessRecipe(source:EnergyLevel,mask:number,energy:number,wave=1):EnergyLevel{
 const sx=mask&1?-1:1,sy=mask&2?-1:1;
 const transform=(p:EnergyPoint):EnergyPoint=>({x:sx===1?p.x:600-p.x,y:sy===1?p.y:720-p.y});
 const nodes=source.nodes.map(n=>{const p=transform(n);const move=n.move?{...n.move,phase:(n.move.phase||0)+((n.move.axis==='x'?sx:sy)===-1?Math.PI:0)}:undefined;return {...n,...p,move};});
 const walls=(source.walls||[]).map(w=>({...w,...transform(w)}));
 return {...source,id:source.id,name:source.name,subtitle:'无尽第 '+wave+' 轮 · 本轮通过返还1笔',strokes:Math.max(1,Math.min(ENDLESS_ENERGY_CAP,Math.floor(energy))),
  nodes,walls,solution:source.solution?.map(stroke=>stroke.map(transform)),
  // Direction-specific campaign text would be wrong after reflection; actual shapes are the clue.
  hint:'观察本轮核心与目标，完成目标后返还1笔能量。'};
}
export function advanceEndless(run:EndlessRun,result:{strokes:number;score:number;bestCombo:number}){
 if(run.finished)return false;
 run.clears++;run.score+=Math.max(0,Math.floor(result.score));run.combo=Math.max(run.combo,Math.max(0,Math.floor(result.bestCombo)));
 run.energy=Math.max(0,Math.min(ENDLESS_ENERGY_CAP,Math.floor(result.strokes)+1));run.wave++;return true;
}
