import type {Level,Target} from '../model/Level';
export type Material='wood'|'glass'|'ice'|'metal'|'brick';
export type PieceKind='block'|'support'|'core'|'bomb'|'reflector'|'weight'|'foundation'|'spring'|'magnet';
export type TowerPiece={id:string;x:number;y:number;w:number;h:number;material:Material;kind:PieceKind;goal:boolean;color:Target[3];hp:number;angle?:number;fixed?:boolean};
export type TowerLevel={id:number;name:string;mission:string;ammo:number;launcher:{x:number;y:number};pieces:TowerPiece[];theme:string;recommended:string;challenge?:boolean};
export type TowerPose=TowerPiece&{angle:number;fallen:boolean;broken:boolean;hp:number;vx:number;vy:number};
export type TowerImpact={id:string;x:number;y:number;color:Target[3];material:Material;kind:PieceKind;dead:boolean;energy:number;combo:number};
export function adaptTowerLevel(plan:TowerLevel,legacy:Level):Level{
 const goals=plan.pieces.filter(p=>p.goal);
 if(goals.length===0)throw new Error('结构关缺少目标');
 const targets:Target[]=goals.map(p=>[p.id,p.x/6,p.y/6,p.color,p.hp]);
 return {...legacy,ammo:plan.ammo,title:plan.name,layout:plan.name,mechanic:'物理拆塔',rule:plan.mission,challenge:!!plan.challenge,key:goals.find(p=>p.kind==='core')?.id||goals[0].id,secondary:goals[goals.length-1].id,targetCount:targets.length,targets,status:'draft'};
}
