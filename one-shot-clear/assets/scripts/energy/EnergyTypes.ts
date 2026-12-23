// Candy circuit coordinates are in tray space: origin bottom-left, 600 × 720.
export const ENERGY_WIDTH=600;
export const ENERGY_HEIGHT=720;

export type EnergyKind='red'|'blue'|'yellow'|'green'|'purple'|'rainbow'|'mirror'|'super'|'ice'|'pierce'|'plain';
export type EnergyProp='magnet'|'rainbow'|'mirror'|'super'|'freeze'|'pierce'|'ammo';
export type EnergyFusion='thunder'|'vortex'|'nova'|'echo'|'rainbow';
export interface EnergyObjective {
  kind:'clear'|'collect'|'rescue'|'activate'|'layers'|'combo'|'score'|'fusion';
  target:number;label:string;color?:EnergyKind;fusion?:EnergyFusion;
}
export interface EnergyObjectiveStatus {current:number;target:number;label:string;complete:boolean}
export type EnergyPhase='ready'|'resolving'|'won'|'lost';
export interface EnergyPoint {x:number;y:number}
export interface EnergyNode extends EnergyPoint {
  id:string;kind:EnergyKind;radius?:number;hp?:number;goal?:boolean;
  /** Portals work only in authored pairs. A lock needs an earlier direct color this stroke. */
  portal?:string;lockColor?:EnergyKind;
  /** Oscillation period in seconds, phase in radians. */
  move?:{axis:'x'|'y';amplitude:number;period:number;phase?:number};
}
export interface EnergyBody extends EnergyNode {
  radius:number;hp:number;maxHp:number;active:boolean;
}
export interface EnergyWall extends EnergyPoint {id:string;w:number;h:number}
export interface EnergyLevel {
  id:number;name:string;subtitle:string;theme:string;nodes:EnergyNode[];walls?:EnergyWall[];
  strokes:number;maxLinks:number;maxLength:number;hint:string;solution?:EnergyPoint[][];
  /** Optional: legacy layouts use only their marked clear condition. */
  fusion?:boolean;objective?:EnergyObjective;
}
export interface EnergyPreview {
  ids:string[];length:number;valid:boolean;points:EnergyPoint[];blocked:boolean;truncated:boolean;
  /** Ghost route used by the live renderer; source geometry is not mutated. */
  piercedWalls:string[];
  lockedIds?:string[];
}
export type EnergyEventKind='travel'|'hit'|'burst'|'pull'|'spark'|'freeze'|'boost'|'clear'|'fusion'|'lock'|'portal';
export interface EnergyEvent extends EnergyPoint {
  kind:EnergyEventKind;tx?:number;ty?:number;color?:EnergyKind;radius?:number;id?:string;
  fusion?:EnergyFusion;open?:boolean;
}
