import {Color, Graphics} from 'cc';
export const COLORS:Record<string,Color>={
 '橙':new Color(255,135,75),'黄':new Color(255,211,76),'绿':new Color(71,219,167),
 '紫':new Color(164,118,245),'蓝':new Color(70,176,248)
};
interface Particle {x:number;y:number;vx:number;vy:number;life:number;max:number;size:number;color:Color;kind:number;rotation?:number;spin?:number}
export class EffectPool {
 private active:Particle[]=[];private spare:Particle[]=[];
 private rng=12345;
 constructor(private low:()=>boolean){}
 private random(){this.rng=(Math.imul(this.rng,1664525)+1013904223)>>>0;return this.rng/4294967296;}
 clear(){while(this.active.length)this.spare.push(this.active.pop()!);}
 burst(x:number,y:number,color:Color,combo:number,dead:boolean){
  const count=dead?(this.low()?16:Math.min(52,30+combo*2)):7;
  for(let i=0;i<count&&this.active.length<450;i++){
   const p=this.spare.pop()||{} as Particle,a=this.random()*Math.PI*2,sp=100+this.random()*330;
   Object.assign(p,{x,y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,life:dead?.5+this.random()*.7:.25,max:0,size:4+this.random()*12,color,kind:0,rotation:a,spin:(this.random()-.5)*14});p.max=p.life;this.active.push(p);
  }
  if(dead){for(let i=0;i<(this.low()?1:3);i++){const p=this.spare.pop()||{} as Particle;Object.assign(p,{x,y,vx:0,vy:0,life:.32+i*.09,max:.32+i*.09,size:1+i,color,kind:1});this.active.push(p);}if(!this.low()&&combo>=5&&this.active.length<430){const nova=this.spare.pop()||{} as Particle;Object.assign(nova,{x,y,vx:0,vy:0,life:.48,max:.48,size:1,color,kind:3});this.active.push(nova);}const flash=this.spare.pop()||{} as Particle;Object.assign(flash,{x,y,vx:0,vy:0,life:.2,max:.2,size:1,color,kind:2});this.active.push(flash);}
 }
 update(g:Graphics,dt:number){
  g.clear();
  for(let i=this.active.length-1;i>=0;i--){
   const p=this.active[i];p.life-=dt;
   if(p.life<=0){this.active.splice(i,1);this.spare.push(p);continue;}
   const k=p.life/p.max;
   const c=new Color(p.color.r,p.color.g,p.color.b,Math.round(255*k));
   if(p.kind===1){g.strokeColor=c;g.lineWidth=(7-p.size)*k;g.circle(p.x,p.y,10+90*(1-k)*p.size*.55);g.stroke();g.strokeColor=new Color(255,255,255,Math.round(190*k));g.lineWidth=2*k;g.circle(p.x,p.y,18+100*(1-k)*p.size*.55);g.stroke();}
   else if(p.kind===2){g.fillColor=new Color(255,255,255,Math.round(210*k));g.circle(p.x,p.y,15+40*(1-k));g.fill();g.fillColor=new Color(c.r,c.g,c.b,Math.round(110*k));g.circle(p.x,p.y,32+55*(1-k));g.fill();}
   else if(p.kind===3){for(let j=0;j<12;j++){const a=j*Math.PI/6,rr=22+150*(1-k);g.strokeColor=new Color(255,223,105,Math.round(210*k));g.lineWidth=2+3*k;g.moveTo(p.x+Math.cos(a)*rr,p.y+Math.sin(a)*rr);g.lineTo(p.x+Math.cos(a)*(rr+20*k),p.y+Math.sin(a)*(rr+20*k));g.stroke();}}
   else {p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy-=180*dt;g.fillColor=c;if(this.low()){g.circle(p.x,p.y,p.size*k*.5);g.fill();}else{p.rotation=(p.rotation||0)+(p.spin||0)*dt;const a=p.rotation,rr=p.size*k;for(let j=0;j<4;j++){const t=a+j*Math.PI/2,xx=p.x+Math.cos(t)*rr,yy=p.y+Math.sin(t)*rr;if(j===0)g.moveTo(xx,yy);else g.lineTo(xx,yy);}g.close();g.fill();}if(!this.low()){g.strokeColor=new Color(255,255,255,Math.round(160*k));g.lineWidth=1.2;g.moveTo(p.x,p.y);g.lineTo(p.x-p.vx*.025,p.y-p.vy*.025);g.stroke();}}
  }
 }
}
