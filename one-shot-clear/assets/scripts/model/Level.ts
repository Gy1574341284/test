export type Target = [string, number, number, '橙'|'黄'|'绿'|'紫'|'蓝', number];
export interface Level {
  id:number; chapter:number; seed:number; ammo:number; targetCount:number;
  title:string; layout:string; mechanic:string; rule:string; challenge:boolean;
  key:string; secondary:string; period:number; targets:Target[]; status:'draft'|'verified';
}
export function checkLevel(l:Level): string[] {
  const errors:string[]=[];
  if(l.targetCount!==l.targets.length) errors.push('target count');
  const ids=new Set<string>();
  for(const [id,x,y,,hp] of l.targets) {
    if(ids.has(id)) errors.push(id+' duplicate');
    ids.add(id);
    if(!Number.isFinite(x)||!Number.isFinite(y)||x<12||x>88||y<24||y>88) errors.push(id+' out of zone');
    if(!Number.isInteger(hp)||hp<1) errors.push(id+' invalid HP');
  }
  if(!ids.has(l.key)||!ids.has(l.secondary)) errors.push('missing key node');
  for(let i=0;i<l.targets.length;i++)for(let j=i+1;j<l.targets.length;j++){
    const a=l.targets[i], b=l.targets[j];
    if(Math.hypot(a[1]-b[1],a[2]-b[2])<8) errors.push(a[0]+'/'+b[0]+' overlap');
  }
  return errors;
}
