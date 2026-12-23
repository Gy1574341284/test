import type {Level,Target} from '../model/Level';
export type Kind='energy'|'plate'|'support'|'move'|'split'|'magnet'|'gate';
export interface Obstacle {kind:'plate'|'gate';x:number;y:number;width:number;height:number;angle:number}
export interface Layout {kinds:Kind[];key:string;secondary:string;obstacles:Obstacle[];moveAmplitude:number;moveAxis:'x'|'y';fallIds:string[]}
const map:Record<string,Kind[]>={'普通目标':[],'能量节点':['energy'],'反弹板':['plate'],'支撑块':['support'],'移动目标':['move'],'分裂节点':['split'],'磁力节点':['magnet'],'开关门':['gate'],'组合机关':['energy','plate','gate'],'综合结构':['energy','support','split','magnet']};
const chapters=Object.keys(map);
function pointRectDistance(t:Target,o:Obstacle){
 const rad=o.angle*Math.PI/180,dx=t[1]-o.x,dy=t[2]-o.y;
 const x=Math.cos(rad)*dx+Math.sin(rad)*dy,y=-Math.sin(rad)*dx+Math.cos(rad)*dy;
 return Math.hypot(Math.max(0,Math.abs(x)-o.width/2),Math.max(0,Math.abs(y)-o.height/2));
}
// 确定性配位，优先选择关键节点下方空隙；不移动规格书目标。
export function mechanismLayout(l:Level):Layout{
 const kinds=Array.from(new Set([...(map[l.mechanic]||[]),...(l.challenge&&l.chapter>1?map[chapters[l.chapter-2]]||[]:[])]));
 const key=l.targets.find(t=>t[0]===l.key)!;
 const obstacles:Obstacle[]=[];
 for(const kind of kinds.filter((k):k is 'plate'|'gate'=>k==='plate'||k==='gate')){
  const width=kind==='plate'?12:10,height=kind==='plate'?2.4:4,angle=kind==='plate'?(l.seed%2?35:-35):0;
  const candidates:Obstacle[]=[];
  for(let y=19;y<=86;y+=2)for(let x=14;x<=86;x+=2){
   const o={kind,x,y,width,height,angle};
   if(l.targets.some(t=>pointRectDistance(t,o)<6))continue;
   if(obstacles.some(p=>Math.hypot(p.x-x,p.y-y)<(p.width+width)/2+4))continue;
   candidates.push(o);
  }
  // 对直接发射路径的遮挡赋予较大代价，避免薄板把孤立目标永久屏蔽。
  const rank=(o:Obstacle)=>{
   let blocked=0;
   for(const t of l.targets){
    const dx=t[1]-50,dy=t[2]-5,den=dx*dx+dy*dy;
    const projection=((o.x-50)*dx+(o.y-5)*dy)/den;
    if(projection<=0||projection>=1)continue;
    const q:[string,number,number,Target[3],number]=['ray',50+projection*dx,5+projection*dy,t[3],1];
    if(pointRectDistance(q,o)<2.5)blocked+=t[0]===l.key?5:1;
   }
   return Math.hypot(o.x-key[1],o.y-key[2]+12)+blocked*20;
  };
  candidates.sort((a,b)=>rank(a)-rank(b)||a.y-b.y||a.x-b.x);
  if(candidates[0])obstacles.push(candidates[0]);else throw Error('无合法机关位置：'+l.id+' '+kind);
 }
 let amplitude=0,moveAxis:'x'|'y'='x';
 if(kinds.includes('move')){
  for(const axis of ['x','y'] as const){
   let candidate=0;
   for(let a=1;a<=8;a++){
    const x=key[1],y=key[2],dx=axis==='x'?a:0,dy=axis==='y'?a:0;
    if(x-dx<12||x+dx>88||y-dy<24||y+dy>88||l.targets.some(t=>t!==key&&Math.hypot(Math.max(0,Math.abs(t[1]-x)-dx),Math.max(0,Math.abs(t[2]-y)-dy))<8.2))break;
    if(obstacles.some(o=>Array.from({length:2*a+1},(_,i)=>i-a).some(offset=>pointRectDistance([key[0],x+(axis==='x'?offset:0),y+(axis==='y'?offset:0),key[3],key[4]],o)<5)))break;
    candidate=a;
   }
   if(candidate>amplitude){amplitude=candidate;moveAxis=axis;}
  }
 }
 const fallIds=l.targets.filter(t=>t[0]!==key[0]&&t[2]>key[2]&&Math.abs(t[1]-key[1])<18).map(t=>t[0]);
 if(kinds.includes('support')&&!fallIds.length){
  const alternative=l.targets.filter(t=>t[0]!==key[0]).sort((a,b)=>b[2]-a[2]||Math.abs(a[1]-key[1])-Math.abs(b[1]-key[1]))[0];
  if(alternative)fallIds.push(alternative[0]);
 }
 return {kinds,key:l.key,secondary:l.secondary,obstacles,moveAmplitude:amplitude,moveAxis,fallIds};
}
