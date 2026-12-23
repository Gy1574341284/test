import {Color, Graphics} from 'cc';
export const COLORS:Record<string,Color>={
 '橙':new Color(255,135,75),'黄':new Color(255,211,76),'绿':new Color(71,219,167),
 '紫':new Color(164,118,245),'蓝':new Color(70,176,248)
};
interface Particle {x:number;y:number;vx:number;vy:number;life:number;max:number;size:number;color:Color;kind:number}
export class EffectPool {
 private active:Particle[]=[];private spare:Particle[]=[];
 private rng=12345;
 constructor(private low:()=>boolean){}
 private random(){this.rng=(Math.imul(this.rng,1664525)+1013904223)>>>0;return this.rng/4294967296;}
 clear(){while(this.active.length)this.spare.push(this.active.pop()!);}
 burst(x:number,y:number,color:Color,combo:number,dead:boolean){
  const count=dead?(this.low()?16:Math.min(46,24+combo*2)):7;
  for(let i=0;i<count&&this.active.length<450;i++){
   const p=this.spare.pop()||{} as Particle,a=this.random()*Math.PI*2,sp=65+this.random()*260;
   Object.assign(p,{x,y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,life:dead?.5+this.random()*.7:.25,max:0,size:3+this.random()*9,color,kind:0});p.max=p.life;this.active.push(p);
  }
  if(dead){const p=this.spare.pop()||{} as Particle;Object.assign(p,{x,y,vx:0,vy:0,life:.35,max:.35,size:1,color,kind:1});this.active.push(p);}
 }
 update(g:Graphics,dt:number){
  g.clear();
  for(let i=this.active.length-1;i>=0;i--){
   const p=this.active[i];p.life-=dt;
   if(p.life<=0){this.active.splice(i,1);this.spare.push(p);continue;}
   const k=p.life/p.max;
   const c=new Color(p.color.r,p.color.g,p.color.b,Math.round(255*k));
   if(p.kind===1){g.strokeColor=c;g.lineWidth=5*k;g.circle(p.x,p.y,24+110*(1-k));g.stroke();}
   else {p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy-=180*dt;g.fillColor=c;g.roundRect(p.x,p.y,p.size*k,p.size*k,2);g.fill();}
  }
 }
}
