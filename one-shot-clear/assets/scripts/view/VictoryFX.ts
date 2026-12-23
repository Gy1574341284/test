import {Color, Graphics} from 'cc';
type Point={x:number;y:number};
type Coin={from:Point;to:Point;delay:number;duration:number;spin:number;landed:boolean};
type Ribbon={x:number;y:number;vx:number;vy:number;spin:number;angle:number;size:number;life:number;max:number;color:Color};
const GOLD=new Color(255,202,64),CREAM=new Color(255,248,190);
const COLORS=[new Color(255,100,118),new Color(76,224,255),new Color(255,207,67),new Color(110,255,174),new Color(188,129,255)];
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const ease=(t:number)=>1-Math.pow(1-clamp(t),3);
const pop=(v:number)=>{const t=clamp(v)-1;return 1+2.70158*t*t*t+1.70158*t*t;};
function alpha(c:Color,a:number){return new Color(c.r,c.g,c.b,Math.round(clamp(a)*255));}
function poly(g:Graphics,pts:Point[]){pts.forEach((p,i)=>i?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y));g.close();}
function starPath(x:number,y:number,r:number,ratio=.48){
 return Array.from({length:10},(_,i)=>{const a=Math.PI/2+i*Math.PI/5,s=i%2?r*ratio:r;return {x:x+Math.cos(a)*s,y:y+Math.sin(a)*s};});
}
function ellipse(g:Graphics,x:number,y:number,w:number,h:number){
 poly(g,Array.from({length:18},(_,i)=>({x:x+w*Math.cos(i*Math.PI/9),y:y+h*Math.sin(i*Math.PI/9)})));
}
function spark(g:Graphics,x:number,y:number,r:number,c:Color,opacity:number){
 g.fillColor=alpha(c,opacity);
 poly(g,[{x,y:y+r},{x:x+r*.2,y:y+r*.18},{x:x+r,y},{x:x+r*.2,y:y-r*.18},{x,y:y-r},{x:x-r*.2,y:y-r*.18},{x:x-r,y},{x:x-r*.2,y:y+r*.18}]);g.fill();
}
/** Cosmetic-only, bounded celebration. Never changes the save ledger or physics. */
export class VictoryFX {
 private coins:Coin[]=[];private coinAge=0;private before=0;private amount=0;private lastLanded=0;
 private ribbons:Ribbon[]=[];private age=-1;private stars=0;private lastStar=0;
 private seed=426173;
 constructor(private low:()=>boolean){}
 private random(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296;}
 clear(){this.coins=[];this.before=0;this.amount=0;this.coinAge=0;this.lastLanded=0;this.ribbons=[];this.age=-1;this.stars=0;this.lastStar=0;}
 beginCoins(origins:Point[],before:number,amount:number,to:Point){
  this.before=before;this.amount=Math.max(0,amount);this.coins=[];this.coinAge=0;this.lastLanded=0;
  if(this.amount<=0)return;
  const n=this.low()?6:Math.min(16,Math.max(8,Math.ceil(amount/2)));
  const starts=origins.length?origins:[{x:0,y:0}];
  for(let i=0;i<n;i++){const from=starts[(starts.length-n+i+starts.length*20)%starts.length];this.coins.push({from,to,delay:i*.034,duration:.72+this.random()*.28,spin:this.random()*Math.PI*2,landed:false});}
 }
 updateCoins(g:Graphics,dt:number){
  g.clear();this.coinAge+=Math.max(0,dt);let landed=0;
  for(const c of this.coins){
   const p=(this.coinAge-c.delay)/c.duration;
   if(p>=1){landed++;c.landed=true;continue;}if(p<0)continue;
   const t=ease(p),u=1-t,cx=(c.from.x+c.to.x)*.50+Math.sin(c.spin)*118,cy=Math.max(c.from.y,c.to.y)+85+Math.cos(c.spin)*40;
   const x=u*u*c.from.x+2*u*t*cx+t*t*c.to.x,y=u*u*c.from.y+2*u*t*cy+t*t*c.to.y;
   const r=12+4*Math.sin(Math.PI*p),w=r*(.28+.72*Math.abs(Math.cos(c.spin+p*10)));
   if(!this.low()){g.fillColor=alpha(GOLD,.12);g.circle(x,y,r*2.6);g.fill();spark(g,x-18*Math.sin(c.spin),y-15,7,CREAM,1-p);}
   g.fillColor=new Color(108,63,12);ellipse(g,x+2,y-3,w,r);g.fill();
   g.fillColor=GOLD;ellipse(g,x,y,w,r);g.fill();
   g.strokeColor=CREAM;g.lineWidth=2;ellipse(g,x,y,w*.72,r*.71);g.stroke();
   g.fillColor=new Color(173,107,20);g.roundRect(x-w*.16,y-r*.53,Math.max(1,w*.28),r*1.06,2);g.fill();
   spark(g,x-w*.24,y+r*.52,5,CREAM,.9);
  }
  const n=this.coins.length,ratio=n?landed/n:1;const arrival=landed>this.lastLanded;
  this.lastLanded=landed;
  if(arrival||n&&landed===n&&this.coinAge<1.6){const glow=clamp(1-(this.coinAge-1.05)/.6);if(glow>0){g.strokeColor=alpha(CREAM,glow*.55);g.lineWidth=2;g.circle(this.coins[0].to.x,this.coins[0].to.y,16+(1-glow)*28);g.stroke();}}
  return {balance:this.before+Math.round(this.amount*ratio),arrived:arrival,finished:landed===n};
 }
 beginCelebration(stars:number){
  this.stars=Math.max(0,Math.min(3,stars));this.age=0;this.lastStar=0;this.ribbons=[];
  if(this.stars===3){
   const n=this.low()?22:64;
   for(let i=0;i<n;i++){const side=i%2?1:-1,life=1.4+this.random()*.8;this.ribbons.push({x:side*290,y:-20+this.random()*80,vx:-side*(90+this.random()*320),vy:150+this.random()*390,spin:(this.random()-.5)*15,angle:this.random()*6.28,size:4+this.random()*8,life,max:life,color:COLORS[i%COLORS.length]});}
  }
 }
 updateCelebration(g:Graphics,dt:number){
  g.clear();if(this.age<0)return {star:0,titleScale:1,complete:true};
  this.age+=Math.max(0,dt);const age=this.age;
  let lit=0;
  for(let i=0;i<3;i++){
   const x=(i-1)*116,y=173+(i===1?11:0),start=.23+i*.24,t=(age-start)/.36,earned=i<this.stars&&t>=0;
   const r=(i===1?54:45)*(earned?Math.max(.12,pop(t)):1);
   if(earned){
    lit++;const halo=clamp(1-t*.48);
    if(!this.low()){
     for(let j=0;j<3;j++){g.fillColor=alpha(GOLD,(.13-j*.028)*halo);g.circle(x,y,r*(1.18+j*.34));g.fill();}
     if(t<2){for(let j=0;j<9;j++){const a=j*Math.PI*2/9,rr=r*(1.05+Math.max(0,t)*.42);spark(g,x+Math.cos(a)*rr,y+Math.sin(a)*rr,4+4*halo,CREAM,halo);}}
    }
    g.fillColor=new Color(116,67,15);poly(g,starPath(x,y-6,r));g.fill();
    g.fillColor=GOLD;poly(g,starPath(x,y,r));g.fill();
    g.fillColor=CREAM;poly(g,starPath(x-2,y+3,r*.65));g.fill();
    g.strokeColor=new Color(255,242,166);g.lineWidth=2;poly(g,starPath(x,y,r));g.stroke();
   }else{g.fillColor=new Color(24,44,72);poly(g,starPath(x,y,r));g.fill();g.strokeColor=new Color(86,127,154);g.lineWidth=3;poly(g,starPath(x,y,r));g.stroke();}
  }
  for(const p of this.ribbons){if(p.life<=0)continue;p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy-=380*dt;p.vx*=Math.pow(.56,dt);p.angle+=p.spin*dt;
   const k=clamp(p.life/.45),c=Math.cos(p.angle),s=Math.sin(p.angle),w=p.size,h=p.size*.42;
   g.fillColor=alpha(p.color,k);poly(g,[[-w,-h],[w,-h],[w,h],[-w,h]].map(([x,y])=>({x:p.x+x*c-y*s,y:p.y+x*s+y*c})));g.fill();}
  const newly=lit>this.lastStar?lit:0;this.lastStar=lit;
  return {star:newly,titleScale:Math.max(.2,pop(age/.42)),complete:age>2.3};
 }
}
