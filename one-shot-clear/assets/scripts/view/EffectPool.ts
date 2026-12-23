import { Color, Graphics } from 'cc';
import type { Prop } from '../model/GameSession';

export const COLORS: Record<string,Color> = {
 '橙':new Color(255,135,75),'黄':new Color(255,211,76),'绿':new Color(71,219,167),
 '紫':new Color(164,118,245),'蓝':new Color(70,176,248)
};
export type Material = 'glass'|'brick'|'ice'|'metal';
type Pt = {x:number;y:number};
export interface FlightMarks {pierce?:boolean;magnet?:boolean;chain?:boolean}
export interface PropContactCue {prop:Prop;x:number;y:number;tx?:number;ty?:number;radius?:number}
const materials:Material[]=['glass','brick','ice','metal'];
/** Stable across a replay/restore; adjacent targets read as different materials. */
export function materialFor(levelId:number,index:number):Material {
 return materials[((Math.floor(levelId)-1)*3 + Math.floor(index)*3 + Math.floor(index/5)*2) & 3];
}
const PI=Math.PI, TAU=PI*2, W=new Color(253,255,255), CY=new Color(89,240,255),
 GOLD=new Color(255,200,69), LILAC=new Color(219,143,255), CORAL=new Color(255,108,124),
 ICE=new Color(160,229,255), SLATE=new Color(119,163,184), NAVY=new Color(16,42,67), MINT=new Color(92,255,181);
const IRIS=new Color(117,101,249),JADE=new Color(22,164,144),DENIM=new Color(65,82,147),
 RED=new Color(234,81,71),TANGERINE=new Color(240,134,47),PLUM=new Color(84,58,80),PAPER=new Color(255,244,201);
const castColor:Record<Prop,Color>={ammo:MINT,power:GOLD,aim:CY,split:LILAC,freeze:ICE,undo:CORAL,pierce:JADE,magnet:DENIM,chain:TANGERINE};
const sat=(v:number)=>Math.max(0,Math.min(1,v));
const smooth=(v:number)=>{const k=sat(v);return k*k*(3-2*k);};
const alpha=(c:Color,a:number)=>new Color(c.r,c.g,c.b,Math.round(Math.max(0,Math.min(255,a))));
function mix(c:Color,d:Color,t:number,a=255):Color {
 return new Color(Math.round(c.r+(d.r-c.r)*t),Math.round(c.g+(d.g-c.g)*t),Math.round(c.b+(d.b-c.b)*t),Math.round(Math.max(0,Math.min(255,a))));
}
function disc(g:Graphics,x:number,y:number,r:number,c:Color){if(r<.13){return;}g.fillColor=c;g.circle(x,y,r);g.fill();}
function ring(g:Graphics,x:number,y:number,r:number,c:Color,w:number){if(r<.4||w<.12){return;}g.strokeColor=c;g.lineWidth=w;g.circle(x,y,r);g.stroke();}
function line(g:Graphics,x:number,y:number,xx:number,yy:number,c:Color,w:number){
 if(w<.12){return;}g.strokeColor=c;g.lineWidth=w;g.moveTo(x,y);g.lineTo(xx,yy);g.stroke();
}
function arc(g:Graphics,x:number,y:number,rx:number,ry:number,from:number,to:number,c:Color,w:number,n=12,tilt=0){
 const ct=Math.cos(tilt),st=Math.sin(tilt);g.strokeColor=c;g.lineWidth=w;
 for(let i=0;i<=n;i++){const a=from+(to-from)*i/n,dx=Math.cos(a)*rx,dy=Math.sin(a)*ry,xx=x+dx*ct-dy*st,yy=y+dx*st+dy*ct;if(i){g.lineTo(xx,yy);}else{g.moveTo(xx,yy);}}g.stroke();
}
/** Small centered shapes, authored in local space, can spin without allocating nodes. */
function form(g:Graphics,x:number,y:number,rot:number,sx:number,sy:number,points:readonly number[],c:Color){
 const co=Math.cos(rot),si=Math.sin(rot);g.fillColor=c;
 for(let i=0;i<points.length;i+=2){const dx=points[i]*sx,dy=points[i+1]*sy,xx=x+dx*co-dy*si,yy=y+dx*si+dy*co;if(i){g.lineTo(xx,yy);}else{g.moveTo(xx,yy);}}g.close();g.fill();
}
const glassHull=[-1,-.17,-.57,-.76,.44,-.87,1,-.15,.6,.86,-.51,.84];
const starShape=[0,1,.17,.18,1,0,.17,-.18,0,-1,-.17,-.18,-1,0,-.17,.18];
const tri=[-1,-.7,.38,-.48,1,1], block=[-.8,-.58,.8,-.58,.8,.58,-.8,.58], iceShape=[-1,-.25,-.47,-.9,.6,-.72,.93,.02,.3,.89,-.6,.7],
 nut=[-.9,0,-.5,-.78,.5,-.78,.9,0,.5,.78,-.5,.78], tip=[0,1,-.55,-.5,.55,-.5], chevron=[-.9,-.72,-.28,-.72,.8,0,-.28,.72,-.9,.72,.06,0];
const nib=[1,0,-.72,.71,-.46,0,-.72,-.71],fold=[1,0,-.46,0,-.72,-.71],
 flash=[.96,.80,.11,.47,.07,.99,-.27,.46,-.84,.57,-.48,.02,-.89,-.29,-.33,-.31,-.27,-.94,.12,-.53,.62,-.74,.48,-.19,.95,-.07,.50,.19];
function star(g:Graphics,x:number,y:number,r:number,c:Color,ratio=1,rot=0){form(g,x,y,rot,r*ratio,r,starShape,c);}
function core(g:Graphics,x:number,y:number,r:number,c:Color,t:number,low:boolean){
 const glow=low?3:6;
 for(let j=0;j<glow;j++){const v=j/(glow-1);disc(g,x,y,r*(1.78-.62*v),alpha(c,7+32*v));}
 disc(g,x,y,r,mix(c,NAVY,.61));disc(g,x,y+r*.05,r*.91,mix(c,NAVY,.27));disc(g,x-.07*r,y+.11*r,r*.77,c);
 disc(g,x-.13*r,y+.18*r,r*.57,mix(c,W,.23));disc(g,x-.19*r,y+.23*r,r*.36,mix(c,W,.58));
 arc(g,x,y,r*.94,r*.94,t,t+4.7,alpha(W,207),Math.max(1.35,r*.079),low?10:16);
 if(!low){arc(g,x+r*.02,y+r*.015,r*.71,r*.48,t*.27+2.35,t*.27+4.9,alpha(W,128),1.3,9,-.43);}
 star(g,x-r*.22,y+r*.32,r*.32,W,.83,.12);
}
interface Particle extends Pt {vx:number;vy:number;age:number;ttl:number;size:number;rot:number;spin:number;bounced:boolean;kind:'spark'|'dust'|Material;color:Color}
interface Event extends Pt {kind:'hit'|'release'|'link'|'tier'|'propCue'|Prop;age:number;ttl:number;color:Color;angle:number;power:number;fromX:number;fromY:number;surface?:Material;cue?:Prop}
interface Rebound {id:string|number;at:number}

/** Board-local visual clock. It never changes the game session or the fixed physics timestep. */
export class EffectPool {
 private parts:Particle[]=[];private spare:Particle[]=[];private events:Event[]=[];private rebounds:Rebound[]=[];
 private rng=12345;private clock=0;private hitAt=-100;private hitPower=0;private count=0;private comboAt=-100;
 private lastX=0;private lastY=0;private lastDead=-100;private endAge=-1;private endPlayed=false;private endX=300;private endY=300;
 constructor(private low:()=>boolean){}
 private random(){this.rng=(Math.imul(this.rng,1664525)+1013904223)>>>0;return this.rng/4294967296;}
 clear(){
  while(this.parts.length){this.spare.push(this.parts.pop()!);}this.events.length=0;this.rebounds.length=0;
  this.clock=0;this.rng=12345;this.hitAt=this.comboAt=this.lastDead=-100;this.hitPower=this.count=0;this.endAge=-1;this.endPlayed=false;
 }
 private event(kind:Event['kind'],x:number,y:number,ttl:number,color:Color,angle=0,power=1,fromX=x,fromY=y){
  const cap=this.low()?12:24;
  if(this.events.length>=cap){const i=this.events.findIndex(e=>e.kind==='hit'||e.kind==='link');this.events.splice(i<0?0:i,1);}
  const e:Event={kind,x,y,age:0,ttl,color,angle,power,fromX,fromY};this.events.push(e);return e;
 }
 /** Reserve only a minimum signature, so a saturated chain still emits at its newest impact. */
 private room(n:number){const cap=this.low()?54:144;while(this.parts.length>cap-n){this.spare.push(this.parts.shift()!);}}
 private spawn(x:number,y:number,a:number,speed:number,size:number,ttl:number,color:Color,kind:Particle['kind']){
  if(this.parts.length>=(this.low()?54:144)){return;}
  const p=this.spare.pop()||{} as Particle;
  Object.assign(p,{x,y,bounced:false,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,rot:a,spin:(this.random()-.5)*13,age:0,ttl,size,color,kind});
  this.parts.push(p);
 }
 /** Draw AFTER the dotted aiming guide; let the hand and launcher stay clearly visible. */
 charge(g:Graphics,x:number,y:number,angle:number,power01:number,color:Color){
  const p=sat(power01),t=this.clock,low=this.low(),ph=t*(3+4*p),pulse=Math.sin(ph*2),n=low?7:15;
  const hot=mix(color,W,.22+p*.22),aura=mix(color,LILAC,.15+.46*p),flare=mix(color,GOLD,smooth((p-.4)/.6)*.90);
  disc(g,x,y+3,31+9*p+2*pulse,alpha(aura,22+15*p));
  arc(g,x,y+3,31+5*p,12+3*p,ph,ph+4.6,alpha(aura,174),2,14,.21);
  arc(g,x,y+4,28+p*3,13,-ph,-ph+2.2,alpha(W,167),2,9,-.35);
  // Inward radius decreases continuously while the azimuth winds; spawn high for a low launcher.
  for(let i=0;i<n;i++){
   const f=(i*.61803399+t*(.52+.54*p))%1,a=i*2.39996+f*1.72-ph*.23;
   const rad=13+(1-f)*(46+27*p),xx=x+Math.cos(a)*rad,yy=y+8+Math.sin(a)*rad*.48+(1-f)*11;
   const back=Math.max(0,f-.065),b=a-(f-back)*1.72,br=13+(1-back)*(46+27*p),c=i%4?hot:W;
   if(yy<3){continue;}
   line(g,x+Math.cos(b)*br,y+8+Math.sin(b)*br*.48+(1-back)*11,xx,yy,alpha(c,65+155*f),1.2+f);
   if(!low&&i%4===0){star(g,xx,yy,2.4+2*f,c);}else{disc(g,xx,yy,1+1.7*f,c);}
  }
  if(p>.26){
   const h=smooth((p-.26)/.74);
   // Contrasting twin spiral filaments contract into a hot point. They stay readable when scaled to a phone.
   for(let j=0;j<(low?1:2);j++){const q=j?flare:aura;g.strokeColor=alpha(q,38+85*h);g.lineWidth=1.4+h;
    for(let i=0;i<=16;i++){const z=i/16,theta=ph*.48+j*PI+z*4.1,rad=(55+28*h)*(1-z)+18*z;
     const xx=x+Math.cos(theta)*rad,yy=Math.max(3,y+7+Math.sin(theta)*rad*.43+(1-z)*10);
     if(i){g.lineTo(xx,yy);}else{g.moveTo(xx,yy);}}
    g.stroke();
   }
   if(p>.76){const h=smooth((p-.76)/.24),r=37+4*pulse;
    for(let j=0;j<(low?3:6);j++){const th=j*TAU/(low?3:6)+t*.69,xx=x+Math.cos(th)*r,yy=y+4+Math.sin(th)*r*.61;
     form(g,xx,yy,th-PI/2,1.8,4.8+1.2*pulse,starShape,alpha(flare,180*h));}
    line(g,x-30-14*h,y+3,x+30+14*h,y+3,alpha(flare,80*h),1.4);
   }
  }
  const r=16+4.7*p+pulse*(.8+1.6*p);core(g,x,y,r,mix(color,flare,.22*p),ph,low);
  if(p>.65){const dx=Math.cos(angle),dy=Math.sin(angle);star(g,x+dx*r*.80,y+dy*r*.80,4+4*p+.7*pulse,W,.65,angle-PI/2);}
 }
 /** Successful release only: a forward lance and outward plasma petals counter the inward charge motion. */
 release(x:number,y:number,angle:number,power01:number,color:Color){
  const p=sat(power01);this.endPlayed=false;this.lastDead=-100;this.room(this.low()?4:7);this.event('release',x,y,.43,color,angle,p);
  const n=this.low()?7:14;for(let i=0;i<n;i++){const a=angle+(.52+this.random()*.83)*(i%2?1:-1);this.spawn(x,y,a,90+p*80+this.random()*140,2+this.random()*2,.26+this.random()*.2,color,'spark');}
 }
 /** Tapered segmented ribbon follows real recorded positions, including a ricochet rather than cutting across it. */
 trail(g:Graphics,x:number,y:number,history:ReadonlyArray<Pt>,color:Color,powered=false,split=false,flags?:FlightMarks){
  const low=this.low(),n=history.length,head={x,y},last=n?history[n-1]:head;
  const right=n&&Math.hypot(last.x-x,last.y-y)<.5?n-1:n,at=(i:number):Pt=>i===right?head:history[i];
  let speed=0,samples=0;for(let i=right;i>Math.max(0,right-3);i--){const a=at(i),b=at(i-1);speed+=Math.hypot(a.x-b.x,a.y-b.y);samples++;}
  const v=sat(speed/(Math.max(1,samples)*15)),ink=powered?mix(color,GOLD,.69):split?mix(color,LILAC,.5):color;
  const start=Math.max(0,right-(low?4:6)-Math.round((low?3:6)*v)),span=Math.max(1,right-start);
  for(let i=start+1;i<=right;i++){
   const a=at(i-1),b=at(i),k=(i-start)/span,dk=(i-start-1)/span,dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
   if(d<.3||d>120){continue;}const nx=-dy/d,ny=dx/d;
   for(let layer=0;layer<(low?2:3);layer++){
    const width=(layer===0?10:layer===1?(low?2.6:5.8):2)*(powered?1.25:1)*(.5+.5*v);
    const w0=Math.max(.15,width*dk),w1=width*k;const tailColor=powered?CORAL:split?LILAC:IRIS;g.fillColor=layer===0?mix(tailColor,ink,k,38+63*k):layer===1?mix(ink,W,low?.7:.22,66+137*k):alpha(W,65+170*k);
    g.moveTo(a.x+nx*w0,a.y+ny*w0);g.lineTo(b.x+nx*w1,b.y+ny*w1);g.lineTo(b.x-nx*w1,b.y-ny*w1);g.lineTo(a.x-nx*w0,a.y-ny*w0);g.close();g.fill();
   }
   if(i<right-1&&(i-start)%3===0){disc(g,b.x,b.y,3+k*5,alpha(ink,22+27*k));if(!low&&v>.19){ring(g,b.x,b.y,4+k*4,alpha(W,30+27*k),1);}}
   if(!low&&(i-start)%3===1&&v>.20){const d=5+Math.sin(this.clock*10+i)*3,sign=i%2?1:-1;star(g,b.x+nx*d*sign,b.y+ny*d*sign,1+2.4*v,alpha(W,120+95*k));}
  }
  const r=powered?16:split?11:13;if(powered){ring(g,x,y,r+4+Math.sin(this.clock*9)*2,alpha(GOLD,180),2);}
  core(g,x,y,r,ink,this.clock*4,low);
  if(flags&&(flags.pierce||flags.magnet||flags.chain)){
   // Use the last travelled segment, never a launcher angle, so the marks turn with a ricochet.
   let a=PI/2;for(let i=right;i>Math.max(0,right-4);i--){const p=at(i),q=at(i-1),dx=p.x-q.x,dy=p.y-q.y,d=dx*dx+dy*dy;
    if(d>.25&&d<14400){a=Math.atan2(dy,dx);break;}}
   this.drawFlightMarks(g,x,y,a,r,flags);
  }
 }
 /** Printed silhouettes stay readable over pale scenery, in grayscale, and on small split balls. */
 private drawFlightMarks(g:Graphics,x:number,y:number,a:number,r:number,flags:FlightMarks){
  const t=this.clock,low=this.low(),dx=Math.cos(a),dy=Math.sin(a),nx=-dy,ny=dx;
  if(flags.pierce){
   // A mint folded-paper tip, not another circular glow. The small rear chevrons follow the real heading.
   const cx=x+dx*(r*.72+1),cy=y+dy*(r*.72+1);
   form(g,cx,cy,a,r*.99,r*.94,nib,PLUM);form(g,cx,cy,a,r*.80,r*.70,nib,JADE);
   form(g,cx,cy,a,r*.78,r*.65,fold,PAPER);
   for(let i=0;i<(low?1:2);i++){const gap=r+5+i*7+1.5*Math.sin(t*9);
    form(g,x-dx*gap,y-dy*gap,a,4.8,5.7,chevron,alpha(JADE,218-i*45));}
  }
  if(flags.magnet){
   const rr=r+3.3,turn=a+Math.sin(t*5)*.11,off=.78;
   arc(g,x,y,rr,rr,turn+off,turn+TAU-off,PLUM,5.3,low?10:16);
   arc(g,x,y,rr,rr,turn+off,turn+PI,RED,3.5,low?6:9);
   arc(g,x,y,rr,rr,turn+PI,turn+TAU-off,DENIM,3.5,low?6:9);
   for(const side of [-1,1]){const u=turn+side*off;disc(g,x+Math.cos(u)*rr,y+Math.sin(u)*rr,2.55,PAPER);}
   // Local field marks only. Longer lines are reserved for actual metal contacts from the world.
   const pulse=(t*1.30)%1;
   for(const side of [-1,1]){const u=a+side*1.65,rx=r*(1.42+.40*pulse);
    arc(g,x,y,rx,rx,u-.37,u+.37,alpha(side>0?RED:DENIM,160*(1-pulse)+22),1.65,5);}
  }
  if(flags.chain){
   // Festive braided fuse and one ticking paper spark; the wick comes from a different quadrant than the nib.
   const off=r*.74,u=r*.60,ax=x-dx*u+nx*off,ay=y-dy*u+ny*off;
   const bx=ax-dx*5+nx*3,by=ay-dy*5+ny*3,ex=bx-dx*7-nx*1.5,ey=by-dy*7-ny*1.5;
   g.strokeColor=PLUM;g.lineWidth=4;g.moveTo(ax,ay);g.lineTo(bx,by);g.lineTo(ex,ey);g.stroke();
   line(g,ax,ay,bx,by,PAPER,2);line(g,bx,by,ex,ey,TANGERINE,2);
   const rr=4.7+1.6*Math.sin(t*13),spin=t*2.2;
   form(g,ex,ey,spin,rr+1,rr+1,flash,PLUM);form(g,ex,ey,spin,rr,rr,flash,GOLD);
   disc(g,ex,ey,1.45,PAPER);if(!low){const u=a+PI+.5*Math.sin(t*10);star(g,ex+5*Math.cos(u),ey+5*Math.sin(u),1.85,RED);}
  }
 }
 /** Intact surface cues leave the central toy/readout readable. Reuse this same material for the break. */
 surface(g:Graphics,x:number,y:number,r:number,material:Material){
  if(r<5){return;}
  if(material==='glass'){
   line(g,x-r*.62,y+r*.17,x-r*.16,y+r*.62,alpha(W,187),1.8);
   line(g,x-r*.53,y+r*.06,x-r*.36,y+r*.23,alpha(W,120),1.25);
   star(g,x+r*.43,y+r*.38,r*.13,alpha(W,210),.72);
  }else if(material==='brick'){
   g.strokeColor=alpha(NAVY,155);g.lineWidth=Math.max(1,r*.061);g.moveTo(x-r*.63,y-r*.4);g.lineTo(x+r*.60,y-r*.4);g.moveTo(x+r*.2,y-r*.4);g.lineTo(x+r*.2,y-r*.65);g.stroke();
   for(const dx of [-.37,.37]){g.fillColor=alpha(W,180);g.roundRect(x+dx*r-r*.13,y+r*.48,r*.26,r*.12,r*.04);g.fill();}
  }else if(material==='ice'){
   g.strokeColor=alpha(W,170);g.lineWidth=1.35;g.moveTo(x+r*.08,y+r*.67);g.lineTo(x+r*.34,y+r*.37);g.lineTo(x+r*.22,y+r*.18);
   g.moveTo(x+r*.34,y+r*.37);g.lineTo(x+r*.61,y+r*.33);g.moveTo(x-r*.54,y-r*.18);g.lineTo(x-r*.33,y-r*.48);g.lineTo(x-r*.1,y-r*.56);g.stroke();
  }else{
   for(const dx of [-.48,.48]){for(const dy of [-.44,.44]){disc(g,x+r*dx,y+r*dy,r*.095,alpha(NAVY,220));disc(g,x+r*dx-.35,y+r*dy+.5,r*.05,alpha(W,210));}}
   line(g,x-r*.42,y-r*.25,x+r*.42,y-r*.25,alpha(SLATE,185),1.25);
  }
 }
 burst(x:number,y:number,color:Color,combo:number,dead:boolean,material:Material='glass',id?:string|number,tumble=false){
  const low=this.low(),k=dead?Math.min(1,.47+.055*combo):.24,angle=this.random()*TAU;
  this.room(dead?(low?6:12):(low?2:3));this.hitAt=this.clock;this.hitPower=Math.max(.9,k*(low?2.9:4.1));
  if(id!==undefined){const old=this.rebounds.findIndex(h=>h.id===id);if(old>=0){this.rebounds.splice(old,1);}if(this.rebounds.length>=16){this.rebounds.shift();}this.rebounds.push({id,at:this.clock});}
  if(dead&&!tumble&&combo>1&&this.clock-this.lastDead<.6&&Math.hypot(x-this.lastX,y-this.lastY)>3){
   this.event('link',x,y,.37,mix(color,combo>=7?GOLD:W,.5),angle,k,this.lastX,this.lastY);
  }
  this.event('hit',x,y,dead?.59:.28,color,angle,k).surface=dead&&!tumble?material:undefined;
  if(dead){
   this.lastX=x;this.lastY=y;this.lastDead=this.clock;this.count=combo;this.comboAt=this.clock;
   if(combo===5||combo===8||(combo>=12&&combo%4===0)){this.event('tier',x,y,.70,combo>=12?LILAC:combo>=8?GOLD:MINT,angle,k);}
   const count=tumble?0:low?5:9,base=material==='ice'?mix(color,ICE,.62):material==='metal'?mix(color,SLATE,.67):color;
   for(let i=0;i<count;i++){
    const a=angle+(i+.46*this.random())*TAU/count,speed=80+this.random()*(material==='metal'?185:155);
    this.spawn(x,y,a,speed,material==='glass'?5+this.random()*7:material==='brick'?5+this.random()*5:4+this.random()*7,.43+this.random()*.4,base,material);
   }
  }
  const n=dead?(low?6:11):(low?4:7);
  for(let i=0;i<n;i++){const a=angle+(i+this.random()*.65)*TAU/n;this.spawn(x,y,a,90+this.random()*(dead?215:130),1+this.random()*2.4,.16+this.random()*.25,i%3?mix(color,W,.58):W,'spark');}
  if(dead&&!low){for(let i=0;i<4;i++){const a=this.random()*TAU;this.spawn(x,y,a,32+this.random()*85,3+this.random()*3,.38+this.random()*.24,color,'dust');}}
 }
 recoil(id:string|number):Pt{
  const f=this.rebounds.find(e=>e.id===id);if(!f){return {x:1,y:1};}
  const t=(this.clock-f.at)/.27;if(t>=1){return {x:1,y:1};}const z=.20*Math.cos(t*PI*2.6)*(1-t)*(1-t);
  return {x:1+z,y:1-z*.8};
 }
 get shake():Pt{
  const t=this.clock-this.hitAt;if(t<0||t>=.21){return {x:0,y:0};}const e=(1-t/.21)**2*this.hitPower;
  return {x:Math.cos(t*118)*e,y:Math.sin(t*137+.7)*e*.64};
 }
 comboFrame():{text:string;scale:number;color:Color;offsetY:number}{
  const t=this.clock-this.comboAt,n=this.count;
  if(n<2||t>=1){return {text:'',scale:1,color:W,offsetY:0};}
  const c=n>=12?LILAC:n>=8?GOLD:n>=5?CORAL:MINT,decay=Math.exp(-t*8);
  const scale=1+.33*decay*Math.sin(t*30+.40)+.08*Math.max(0,(n-6)/12)*decay;
  const text=(n>=12?'极限共鸣':n>=8?'超载连锁':n>=5?'能量暴走':'COMBO')+'  ×'+n;
  return {text,scale,color:mix(c,W,.32*decay,255*(1-smooth((t-.65)/.35))),offsetY:-5*decay+6*Math.sin(t*20)*decay+10*smooth((t-.58)/.42)};
 }
 /** One distinct glyph and movement language for each successful inventory use. */
 prop(kind:Prop,x=300,y=30){
  const c=castColor[kind];if(!c){return;}this.event(kind,x,y,kind==='freeze'?1.12:kind==='aim'?.98:.84,c);
  if(kind==='power'||kind==='split'){const n=this.low()?6:12;for(let i=0;i<n;i++){this.spawn(x,y+.5,PI*i/(n-1),46+this.random()*83,2+this.random()*1.6,.25+this.random()*.24,c,'spark');}}
 }
 /** Actual world notifications only: the renderer never chooses a victim or triggers a chain itself. */
 propContact({prop,x,y,tx,ty,radius}:PropContactCue){
  if(!Number.isFinite(x)||!Number.isFinite(y)||!['pierce','magnet','chain','freeze'].includes(prop)){return;}
  const ex=Number.isFinite(tx)&&Number.isFinite(ty)?tx!:x,ey=Number.isFinite(tx)&&Number.isFinite(ty)?ty!:y;
  const a=ex===x&&ey===y?PI*.34:Math.atan2(ey-y,ex-x),c=castColor[prop];
  const cap=this.low()?3:6;
  if(this.events.filter(ev=>ev.kind==='propCue').length>=cap){
   let at=this.events.findIndex(ev=>ev.kind==='propCue'&&ev.cue===prop);
   if(at<0){at=this.events.findIndex(ev=>ev.kind==='propCue');}this.events.splice(at,1);
  }
  const range=Number.isFinite(radius)?Math.max(0,Math.min(240,radius!)):0;
  this.event('propCue',x,y,prop==='chain'?.47:prop==='magnet'?.25:.31,c,a,range,ex,ey).cue=prop;
 }
 /** Called once, at the last target's actual position; no mutation of world/simulation time. */
 finale(x:number,y:number){
  if(this.endPlayed){return;}this.endPlayed=true;this.room(this.low()?4:8);this.endAge=0;this.endX=x;this.endY=y;
  const n=this.low()?6:13;for(let i=0;i<n;i++){this.spawn(x,y,(i+.3)*TAU/n,60+this.random()*115,1.5+this.random()*2.1,.51+this.random()*.22,i%3?GOLD:W,'spark');}
 }
 private drawCast(g:Graphics,e:Event,k:number,f:number){
  const {x,y,color:c,kind}=e,low=this.low(),ease=1-(1-k)**3,op=255*Math.min(1,(1-k)*3);
  if(kind==='ammo'){
   // Three mint cells slot into a lit receiver, then the receiver lights once.
   const cy=y+32,r=26+ease*6;
   g.fillColor=alpha(c,op*.10);g.roundRect(x-26,cy-11,52,22,6);g.fill();g.strokeColor=alpha(c,op*.63);g.lineWidth=1.8;g.roundRect(x-26,cy-11,52,22,6);g.stroke();
   arc(g,x,cy,r+6,r*.52,PI,TAU,alpha(c,op*.6),2.4);
   for(let i=0;i<3;i++){
    const h=sat(k*2.4-i*.34),v=1-smooth(h),xx=x+(i-1)*(12+22*v),yy=cy+42*v+Math.sin(h*PI)*7;
    if(h>.01){g.fillColor=alpha(c,op*.8);g.roundRect(xx-4.4,yy-7.5,8.8,15,2.6);g.fill();line(g,xx-1,yy+4,xx+2,yy+4,alpha(W,op),1.5);}
   }
   if(k>.45){star(g,x,cy,10*(1-sat((k-.45)/.55)),alpha(W,op));}
  }else if(kind==='power'){
   // Amber double helix rises out of the emitter; turns become a white-hot crown.
   const height=25+53*ease;
   disc(g,x,y+height,17,alpha(c,op*.12));disc(g,x,y+height,10.5,alpha(c,op*.25));disc(g,x,y+height,6,alpha(c,op*.85));
   if(!low){for(let i=0;i<4;i++){const a=i*PI/2+k*5;star(g,x+Math.cos(a)*(13+9*(1-k)),y+height+Math.sin(a)*(13+9*(1-k)),2.6,alpha(c,op));}}
   for(let j=0;j<2;j++){g.strokeColor=alpha(j?W:c,op*(j?.78:.9));g.lineWidth=j?1.9:3;for(let i=0;i<=12;i++){const z=i/12,xx=x+Math.sin(z*TAU*1.2+k*7+j*PI)*(11+8*z)*(1-.5*k),yy=y+z*height;if(i){g.lineTo(xx,yy);}else{g.moveTo(xx,yy);}}g.stroke();}
   star(g,x,y+height,9+9*Math.sin(PI*k),alpha(W,op),.70);arc(g,x,y+9,21+31*ease,9+14*ease,0,TAU,alpha(c,op*.7),2.5,16);
  }else if(kind==='split'){
   const radius=15+68*ease;
   for(let j=-1;j<=1;j++){const a=PI/2+j*.58,dx=Math.cos(a),dy=Math.sin(a),xx=x+dx*radius,yy=y+dy*radius;
    g.strokeColor=alpha(c,op*.49);g.lineWidth=3.7;for(let i=0;i<=8;i++){const z=i/8,sx=x+dx*radius*z+j*Math.sin(z*PI)*7,sy=y+radius*z*dy;if(i){g.lineTo(sx,sy);}else{g.moveTo(sx,sy);}}g.stroke();
    if(!low){const q=.70+.15*Math.sin(k*TAU+j);star(g,x+dx*radius*q+j*Math.sin(q*PI)*7,y+dy*radius*q,3.2,alpha(W,op*.8));}disc(g,xx,yy,8,alpha(c,op*.27));ring(g,xx,yy,5.4,alpha(c,op),1.8);disc(g,xx,yy,2.5,alpha(W,op));}
  }else if(kind==='aim'){
   // Brackets lock onto the centre of a scanning ruler.
   const cy=y+63,d=15+(1-ease)*42;
   if(!low){g.strokeColor=alpha(c,op*.54);g.lineWidth=1.2;for(let i=0;i<5;i++){const yy=y+11+i*7;g.moveTo(x-3-(i%2)*2,yy);g.lineTo(x+3+(i%2)*2,yy);}g.stroke();}
   for(let i=0;i<4;i++){const a=i*PI/2,xx=x+Math.cos(a)*d,yy=cy+Math.sin(a)*d;arc(g,x,cy,d,d,a-.27,a+.27,alpha(c,op),2.7,5);line(g,xx,yy,xx+Math.cos(a)*6,yy+Math.sin(a)*6,alpha(W,op),1.6);}
   const scan=cy-26+52*((k*1.6)%1);line(g,x-23,scan,x+23,scan,alpha(c,op*.72),1);
   if(k>.37){star(g,x,cy,6+3*Math.sin(k*PI),alpha(W,op));}
  }else if(kind==='freeze'){
   const r=8+72*ease;form(g,x,y,PI/6,r*.86,r*.86,nut,alpha(c,op*.10));
   ring(g,x,y,r,alpha(c,op*.5),2);if(!low){ring(g,x,y,r*.89,alpha(W,op*.43),1.2);}
   for(let i=0;i<6;i++){const a=PI/6+i*PI/3,dx=Math.cos(a),dy=Math.sin(a);
    form(g,x+r*.82*dx,y+r*.82*dy,a-PI/2,2.9,6,iceShape,alpha(c,op*.85));line(g,x+6*dx,y+6*dy,x+r*.77*dx,y+r*.77*dy,alpha(c,op),2.5);
    for(const sign of [-1,1]){const xx=x+r*.46*dx,yy=y+r*.46*dy;line(g,xx,yy,xx+Math.cos(a+sign*.66)*r*.26,yy+Math.sin(a+sign*.66)*r*.26,alpha(W,op*.92),1.7);}}
   star(g,x,y,6*(1-k)+2,alpha(W,op));
  }else if(kind==='undo'){
   const cy=y+30,r=20+18*Math.sin(k*PI),a=TAU*(1-ease)+.55;
   if(!low){for(let j=1;j<4;j++){const th=a+.72+j*.28,rr=r+(j-2)*1.6;disc(g,x+Math.cos(th)*rr,cy+Math.sin(th)*rr,3.6-.6*j,alpha(c,op*(1-j*.2)));}arc(g,x,cy,r*.77,r*.77,a+2.5,a+5.25,alpha(c,op*.46),1.7,9);}
   arc(g,x,cy,r,r,a+.72,a+TAU-.22,alpha(c,op),3.2,19);form(g,x+Math.cos(a+.72)*r,cy+Math.sin(a+.72)*r,a+.72+PI,6,7,tip,alpha(W,op));
   for(let j=0;j<2;j++){form(g,x+(j-.5)*10,cy,PI,6,8,chevron,alpha(c,op));}
  }else if(kind==='pierce'){
   // A paper nib threads three eyelets in succession. The hole, not the whole block, lights up.
   const a=PI*.41,dx=Math.cos(a),dy=Math.sin(a),d=8+67*ease,xx=x+d*dx,yy=y+d*dy;
   for(let j=0;j<3;j++){const q=23+j*16,px=x+dx*q,py=y+dy*q,h=sat(1-Math.abs(d-q)/15),rr=8+h*4;
    arc(g,px,py,rr*.44,rr*1.28,0,TAU,alpha(PLUM,op*.75),3.5,low?8:12,a);
    arc(g,px,py,rr*.44,rr*1.28,0,TAU,alpha(h>.16?PAPER:JADE,op),1.9,low?8:12,a);
    if(!low&&h>.1){for(const side of [-1,1]){star(g,px-dy*side*(rr+4),py+dx*side*(rr+4),4*h,alpha(PAPER,op),.74,a);}}
   }
   form(g,xx,yy,a,15,10,nib,alpha(PLUM,op));form(g,xx,yy,a,12,7.8,nib,alpha(c,op));form(g,xx,yy,a,11.6,7.3,fold,alpha(PAPER,op));
   const q=Math.max(0,d-17);form(g,x+q*dx,y+q*dy,a,5,6,chevron,alpha(c,op*.93));
  }else if(kind==='magnet'){
   // A painted horseshoe with opposite poles. Stamped iron washers move inward instead of a generic radial burst.
   const cy=y+31,tilt=PI/2+.15*Math.sin(k*TAU),rr=13+4*Math.sin(k*PI),open=.58;
   arc(g,x,cy,rr,rr,tilt+open,tilt+TAU-open,alpha(PLUM,op),9.1,low?12:18);
   arc(g,x,cy,rr,rr,tilt+open,tilt+PI,alpha(RED,op),6.3,8);
   arc(g,x,cy,rr,rr,tilt+PI,tilt+TAU-open,alpha(DENIM,op),6.3,8);
   for(const side of [-1,1]){const th=tilt+side*open;disc(g,x+Math.cos(th)*rr,cy+Math.sin(th)*rr,3.65,alpha(PAPER,op));}
   for(let j=0;j<(low?2:3);j++){const v=(k*1.48+j*.31)%1,u=1-smooth(v),side=j%2?1:-1,
    px=x+side*(12+u*(j===2?39:32))+Math.sin(v*PI)*5,py=cy+12+u*(28+j*7),s=2.8+u*2;
    form(g,px,py,v*4+j,s,s,nut,alpha(PLUM,op*(.6+.4*v)));disc(g,px,py,s*.35,alpha(PAPER,op));
    if(!low){arc(g,x+side*11,cy+12,17+u*18,11+u*11,side>0?.25:PI*.59,side>0?1.28:PI*.90,
      alpha(side>0?RED:DENIM,op*(.2+.22*v)),1.5,7);}
   }
  }else if(kind==='chain'){
   // The fuse visibly travels along three little party-popper tags; only one starburst crests at a time.
   const r=1.2+ease*.1,px=[x-25*r,x,x+26*r],py=[y+23,y+48,y+69],travel=k*3.1;
   for(let j=0;j<2;j++){line(g,px[j],py[j],px[j+1],py[j+1],alpha(PLUM,op*.65),3.8);
    const u=sat(travel-j);if(u>0){line(g,px[j],py[j],px[j]+(px[j+1]-px[j])*u,py[j]+(py[j+1]-py[j])*u,alpha(TANGERINE,op),2.25);}}
   for(let j=0;j<3;j++){const z=sat(travel-j),burst=Math.sin(z*PI);
    if(burst>.04){const rr=6+15*z;
     form(g,px[j],py[j],.12*j+z*.25,rr,rr,flash,alpha(RED,op*burst));form(g,px[j],py[j],.12*j+z*.25,rr*.69,rr*.69,flash,alpha(GOLD,op*burst));}
    const s=6.2+burst*2;form(g,px[j],py[j],j*.82,s,s,nut,alpha(PLUM,op));
    form(g,px[j],py[j],j*.82,s*.72,s*.72,nut,alpha(z>0?TANGERINE:RED,op));
    if(!low||burst>.14){star(g,px[j],py[j],2.45+burst,alpha(PAPER,op));}
   }
  }
 }
 /** Localized physical response. The distance and endpoints come from the simulation, never random screen positions. */
 private drawPropCue(g:Graphics,e:Event,k:number){
  const {x,y,angle:a,fromX:tx,fromY:ty}=e,f=1-k,low=this.low(),z=1-f*f,op=235*f,dx=tx-x,dy=ty-y,d=Math.hypot(dx,dy);
  if(e.cue==='pierce'){
   const cx=x+Math.cos(a)*5*z,cy=y+Math.sin(a)*5*z,r=7+13*z;
   for(const side of [-1,1]){const th=side>0?0:PI;
    arc(g,cx,cy,r*.38,r,th+.14,th+PI-.14,alpha(PLUM,op*.76),3.4,low?6:9,a);
    arc(g,cx,cy,r*.38,r,th+.14,th+PI-.14,alpha(side>0?JADE:PAPER,op),1.9,low?6:9,a);
   }
   for(let j=0;j<(low?2:4);j++){const side=j%2?1:-1,u=a+side*(.62+Math.floor(j/2)*.72),r=10+14*z;
    line(g,cx+Math.cos(u)*r,cy+Math.sin(u)*r,cx+Math.cos(u)*(r+6*f),cy+Math.sin(u)*(r+6*f),alpha(JADE,op),2);}
  }else if(e.cue==='magnet'){
   if(d<1){ring(g,x,y,5+9*z,alpha(DENIM,op),2);return;}
   const nx=-dy/d,ny=dx/d,mag=Math.min(10,d*.12);
   for(let j=0;j<(low?1:2);j++){const s=j?-1:1;g.strokeColor=alpha(j?RED:DENIM,op*(j?.68:.82));g.lineWidth=low?1.9:1.65;
    for(let i=0;i<=8;i++){const u=i/8,h=s*Math.sin(PI*u)*mag*(.68+.32*f),xx=x+dx*u+nx*h,yy=y+dy*u+ny*h;
     if(i){g.lineTo(xx,yy);}else{g.moveTo(xx,yy);}}g.stroke();}
   const u=1-smooth(k);disc(g,x+u*dx,y+u*dy,2.9,alpha(PLUM,op));disc(g,x+u*dx,y+u*dy,1.7,alpha(PAPER,op));
  }else if(e.cue==='chain'){
   if(d>2){const u=sat(k/.44);
    line(g,x,y,x+dx*u,y+dy*u,alpha(PLUM,op*.73),3.2);line(g,x,y,x+dx*u,y+dy*u,alpha(GOLD,op),1.65);
    form(g,x+dx*u,y+dy*u,k*2,5*f+2,5*f+2,flash,alpha(TANGERINE,op));
   }
   // Ignition can arrive as a line alone. A circular wave is shown only with a real impulse radius.
   if(e.power>0){const r=e.power*z,segments=low?4:7;
    for(let j=0;j<segments;j++){const th=TAU*j/segments+.16,span=TAU/segments*.65;
     arc(g,x,y,r,r,th,th+span,alpha(PLUM,op*.42),3.6,low?6:9);
     arc(g,x,y,r,r,th,th+span,alpha(j%2?GOLD:TANGERINE,op),2.1,low?6:9);}
    if(k<.46){const rr=12*(1-k/.46)+2;form(g,x,y,k,rr,rr,flash,alpha(TANGERINE,op));star(g,x,y,rr*.65,alpha(PAPER,op));}
   }
  }else if(e.cue==='freeze'){
   const r=8+14*z;for(let j=0;j<(low?3:5);j++){const th=j*TAU/(low?3:5)+.2,u=th+.4;
    const mx=x+Math.cos(th)*r*.56,my=y+Math.sin(th)*r*.56;
    line(g,x,y,mx,my,alpha(DENIM,op*.89),2.5);
    line(g,mx,my,mx+Math.cos(u)*r*.47,my+Math.sin(u)*r*.47,alpha(ICE,op),2.1);}
  }
 }
 private drawEvent(g:Graphics,e:Event){
  const k=sat(e.age/e.ttl),f=1-k,z=1-f*f,{x,y,color:c}=e,low=this.low();
  if(e.kind==='hit'){
   const p=e.power,r=11+z*(26+39*p),o=165*f;
   if(e.surface&&k<.23){const h=k/.23,bend=Math.sin(h*PI),shape=e.surface==='brick'?block:e.surface==='metal'?nut:e.surface==='ice'?iceShape:glassHull;
    form(g,x,y,.10*bend,21+7*bend,21-9*bend,shape,mix(c,W,.26,187*(1-h)));
    line(g,x-10-5*bend,y+4,x+10+5*bend,y-3,alpha(W,153*(1-h)),2);}
   if(k<.43){const a=1-k/.43;disc(g,x,y,(12+11*p)*(1+k),alpha(c,65*a));star(g,x,y,(17+17*p)*a+1,alpha(W,177*a),1.35,e.angle);}
   ring(g,x,y,r,alpha(c,o),1.3+2.8*f);if(p>.3){for(let j=0;j<(low?2:4);j++){const a=e.angle+j*TAU/(low?2:4)+k*.54;arc(g,x,y,r*1.2,r*1.2,a,a+.55,alpha(W,o*.8),1.2+f,6);}}
  }else if(e.kind==='release'){
   const a=e.angle,dx=Math.cos(a),dy=Math.sin(a),d=(14+45*z)*(1+.4*e.power),xx=x+dx*d,yy=y+dy*d;
   arc(g,x,y,18+z*25,7+z*11,0,TAU,alpha(c,180*f),2.4,15,a-PI/2);
   form(g,(x+xx)*.5,(y+yy)*.5,a-PI/2,11*f+1,d*.65,starShape,alpha(c,195*f));form(g,(x+xx)*.5,(y+yy)*.5,a-PI/2,3.7*f+1,d*.56,starShape,alpha(W,224*f));
   for(const side of [-1,1]){const th=a+side*.27,l=d*.75;line(g,x+Math.cos(th)*14,y+Math.sin(th)*14,x+Math.cos(th)*l,y+Math.sin(th)*l,alpha(c,130*f),1.5+f);}
   star(g,xx,yy,7*f,alpha(W,235*f),.6,a-PI/2);
  }else if(e.kind==='link'){
   const dx=x-e.fromX,dy=y-e.fromY,d=Math.hypot(dx,dy)||1,nx=-dy/d,ny=dx/d;
   const lo=sat((k-.26)/.70),hi=sat(k/.42+.10);
   if(hi>lo){for(let pass=0;pass<(low?1:2);pass++){g.strokeColor=pass?alpha(W,200*f):alpha(c,(low?216:95)*f);g.lineWidth=pass?1.6:low?2.5:5;const a=e.angle;
    for(let i=0;i<=8;i++){const u=lo+(hi-lo)*i/8,b=Math.sin(u*PI)*Math.sin(u*PI*5+a)*Math.min(8,d*.08)*(1-k*.5),xx=e.fromX+dx*u+nx*b,yy=e.fromY+dy*u+ny*b;if(i){g.lineTo(xx,yy);}else{g.moveTo(xx,yy);}}g.stroke();}
    if(hi<1){star(g,e.fromX+dx*hi,e.fromY+dy*hi,5*f+1,alpha(W,180*f));}}
  }else if(e.kind==='propCue'){this.drawPropCue(g,e,k);
  }else if(e.kind==='tier'){
   const n=low?6:10,r=24+z*80;for(let j=0;j<n;j++){const a=j*TAU/n+e.angle+k*.14;form(g,x+Math.cos(a)*r,y+Math.sin(a)*r,a-PI/2,2+2*f,6+9*f,starShape,alpha(c,220*f));}
  }else{this.drawCast(g,e,k,f);}
 }
 private drawPart(g:Graphics,p:Particle,dt:number,low:boolean){
  const k=sat(p.age/p.ttl),f=1-k,fade=1-smooth((k-.30)/.70),drag=p.kind==='dust'?1-1.5*dt:1-.75*dt;
  p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=drag;
  const fall=p.kind==='spark'?68:p.kind==='dust'?-16:p.kind==='metal'?285:p.kind==='brick'?255:145;
  p.vy=p.vy*drag-fall*dt;p.rot+=p.spin*dt;
  if((p.kind==='metal'||p.kind==='brick')&&!p.bounced&&p.y<7&&p.vy<0){
   p.y=7;p.vy*=(p.kind==='metal'?-.45:-.29);p.vx*=.75;p.spin*=-.69;p.bounced=true;
  }
  if(p.x<2||p.x>598||p.y<2||p.y>598){return;}
  const {x,y,color:c,rot:a}=p,s=p.size*(1-.36*k),op=fade*239;
  if(p.kind==='spark'){
   const tail=.018+.023*f;line(g,x-p.vx*tail,y-p.vy*tail,x,y,alpha(c,op),.6+s*f);
   if(!low&&s>2){disc(g,x,y,1.15,alpha(W,op));}
  }else if(p.kind==='dust'){
   if(!low){disc(g,x,y,s*(1+k),alpha(c,op*.22));}
  }else if(p.kind==='glass'){
   form(g,x,y,a,s*.70,s*1.47,tri,mix(c,W,.23,op*.73));
   line(g,x+Math.cos(a)*s*.67-Math.sin(a)*s*1.42,y+Math.sin(a)*s*.67+Math.cos(a)*s*1.42,x-Math.cos(a)*s*.69+Math.sin(a)*s*.95,y-Math.sin(a)*s*.69-Math.cos(a)*s*.95,alpha(W,op),1.2);
  }else if(p.kind==='brick'){
   form(g,x+.55,y-1.3,a,s*1.08,s,block,mix(c,NAVY,.58,op));form(g,x,y,a,s*1.08,s,block,alpha(c,op));
   if(!low){const xx=x-Math.cos(a)*s*.21-Math.sin(a)*s*.2,yy=y-Math.sin(a)*s*.21+Math.cos(a)*s*.2;disc(g,xx,yy,s*.18,mix(c,W,.58,op));}
  }else if(p.kind==='ice'){
   form(g,x,y,a,s*.96,s*1.13,iceShape,mix(c,ICE,.45,op*.9));
   const a1=a+.43,a2=a+2.05;g.fillColor=alpha(W,op*.66);g.moveTo(x,y);g.lineTo(x+Math.cos(a1)*s*.81,y+Math.sin(a1)*s*.81);g.lineTo(x+Math.cos(a2)*s*.74,y+Math.sin(a2)*s*.74);g.close();g.fill();
  }else{
   // A punched hex nut, not just a recoloured glass shard.
   form(g,x,y,a,s,s,nut,mix(c,SLATE,.49,op));disc(g,x,y,s*.29,alpha(NAVY,op));if(!low){arc(g,x,y,s*.46,s*.46,a,a+2.4,alpha(W,op*.88),1.25,5);}
  }
 }
 private endFrame(g:Graphics){
  const t=this.endAge;if(t<0||t>1.18){return;}
  const a=this.endX,b=this.endY,low=this.low(),phase=sat(t/.98),swell=1-(1-phase)**2;
  const r=23+104*swell,n=low?6:12,fade=1-smooth((t-.53)/.59);
  if(t>.025&&t<.93){const h=sat((t-.025)/.905),rad=17+112*(1-(1-h)**2),op=145*(1-h);
   for(let j=0;j<(low?3:6);j++){const a0=j*TAU/(low?3:6)+t*.17;arc(g,a,b,rad,rad,a0,a0+.65,alpha(j%2?GOLD:CY,op),2.2+(1-h)*2.4,8);
    if(!low){arc(g,a,b,rad-3.3,rad-3.3,a0+.12,a0+.48,alpha(W,op*.74),1.2,6);}}
  }
  if(t<.44){const e=1-t/.44;disc(g,a,b,18+25*(1-e),alpha(GOLD,41*e));star(g,a,b,20*e,alpha(W,170*e),2.8);}
  for(let j=0;j<n;j++){const h=TAU*j/n+t*.22,ra=r*(.91+(j%3)*.07),dx=Math.cos(h),dy=Math.sin(h);
   if(j%2===0){arc(g,a,b,ra,ra,h+.03,h+.38,alpha(j%4?GOLD:CY,126*fade),1.35+1.4*fade,7);}
   line(g,a+dx*(ra+3),b+dy*(ra+3),a+dx*(ra+8+8*fade),b+dy*(ra+8+8*fade),alpha(W,135*fade),1.35);
  }
  // A brief local lens streak and four inset framing corners; no whole-board strobe.
  if(t<.58){const e=Math.sin(PI*t/.58);line(g,a-52*e,b,a+52*e,b,alpha(GOLD,125*e),2);}
  const z=9+(1-fade)*8;g.strokeColor=alpha(GOLD,139*fade);g.lineWidth=2;
  for(let j=0;j<4;j++){const xx=j%2?598-z:z+2,yy=j>=2?598-z:z+2,dx=j%2?-1:1,dy=j>=2?-1:1;
   g.moveTo(xx+dx*21,yy);g.lineTo(xx,yy);g.lineTo(xx,yy+dy*21);}
  g.stroke();
 }
 update(g:Graphics,dt:number){
  g.clear();const real=Number.isFinite(dt)?Math.max(0,Math.min(.12,dt)):0;this.clock+=real;
  // All slow motion is private to transient graphics. Controls, scoring, hit order and physics keep real time.
  if(this.endAge>=0){this.endAge+=real;if(this.endAge>=1.2){this.endAge=-1;}}
  const visual=real*(this.endAge>=0?.18+.82*smooth((this.endAge-.25)/.67):1),low=this.low();
  const cap=low?54:144;if(this.parts.length>cap){while(this.parts.length>cap){this.spare.push(this.parts.shift()!);}}
  const ecap=low?12:24;if(this.events.length>ecap){this.events.splice(0,this.events.length-ecap);}
  for(let i=0;i<this.events.length;){const e=this.events[i];e.age+=visual;if(e.age>=e.ttl){this.events.splice(i,1);}else{this.drawEvent(g,e);i++;}}
  for(let i=this.parts.length-1;i>=0;i--){const p=this.parts[i];p.age+=visual;if(p.age>=p.ttl){this.parts.splice(i,1);this.spare.push(p);}else{this.drawPart(g,p,visual,low);}}
  this.endFrame(g);
  while(this.rebounds.length&&this.clock-this.rebounds[0].at>=.27){this.rebounds.shift();}
 }
}
