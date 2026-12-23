// Sugar-glass atelier: molded translucent sweets, one upper-left window light, matte enamel beneath.
// Graphics layers sit at the board center. Simulation and touch use bottom-left (0..600,0..720).
import {Color,Graphics} from 'cc';
import type {EnergyEvent,EnergyKind,EnergyPoint,EnergyFusion} from './EnergyTypes';
import type {EnergyWorld} from './EnergyWorld';

type XY=EnergyPoint;
type Glyph={points?:number[];circle?:[number,number,number];round?:[number,number,number,number,number];closed?:boolean};
type Pose={x:number;y:number;s:number;sy:number};
type MoldBox={x0:number;x1:number;y0:number;y1:number};
type Fusion=EnergyFusion;
export type EnergyLineSkin='classic'|'sherbet'|'aurora'|'royal';
type CandyEvent=EnergyEvent;
type Coat={color:Color;paths:Glyph[];width:number};
type Stamp=Coat[];
type FX={event:CandyEvent;age:number;life:number;seed:number};
type Accent={tier:number;x:number;y:number;age:number};
const W=600,H=720,HX=300,HY=360,TAU=Math.PI*2;
const ink='#44334f',cream='#fff9dc',milk='#fffcf3',mint='#57d6aa';
const kinds:EnergyKind[]=['red','blue','yellow','green','purple','rainbow','mirror','super','ice','pierce','plain'];
const shades:Record<EnergyKind,[string,string,string]>={
 red:['#fb5958','#a12d50','#ffb081'],blue:['#329ed9','#2e5298','#95eef5'],
 yellow:['#ffd449','#b96b26','#fff3a8'],green:['#70d68e','#277966','#cbf392'],
 purple:['#b97be2','#79469f','#ffc8ee'],rainbow:['#ffab81','#a54d79','#ffeead'],
 mirror:['#6fc7cd','#326783','#d5fff2'],super:['#ff8752','#b7414f','#ffe58a'],
 ice:['#99e3ef','#4a83af','#f3fff4'],pierce:['#fd80a0','#a44174','#ffdfb6'],
 plain:['#e8a463','#925d4b','#fff0b7']
};
const ribbons=['#fa4e76','#ff9250','#ffd449','#6cdb91','#2ad5d6','#578de6','#c571df'];
// Skins are a colored and patterned syrup, not alternate meanings for a red or blue core.
const lineSkins:Record<EnergyLineSkin,{colors:string[];rim:string;shine:string;period:number}>={
 classic:{colors:ribbons,rim:'#a95078',shine:'#fff7db',period:34},
 sherbet:{colors:['#ff9bab','#ffb57e','#ffe885','#8ae3bc','#91e0ef','#cfb4f6'],rim:'#bd718f',shine:'#fffaf2',period:26},
 aurora:{colors:['#32edce','#24d3ee','#56a9ff','#9874ef','#dd90ff'],rim:'#38629c',shine:'#d9fffd',period:42},
 royal:{colors:['#ffd561','#ffba56','#d188d6','#ae7af1','#b598ff'],rim:'#865484',shine:'#fff4c3',period:31}
};
// Deliberately subdued parchment and frame colors leave real interactable cores unmistakable.
const papers=[
 ['#fff4d9','#eabf90','#e8cfa6','#df725e'],['#fff2e6','#efc29e','#e9c8b2','#4fadb0'],
 ['#eef6db','#c6d7b1','#cddcb6','#e6a048'],['#ffecdd','#e9c1a2','#eed1b2','#bc7695'],
 ['#f1e7f3','#cdb9cf','#decbdb','#77afa8'],['#e8f5ed','#bad9d4','#c4e0d6','#679cc8'],
 ['#fff2d4','#e5cba0','#e6d4ad','#bb8899'],['#e5f5f2','#b4d8cd','#c6ded8','#769bb4'],
 ['#fff0e9','#e2bfc4','#ebcfd1','#b97883'],['#fff7d8','#e5cf9d','#e9d9b3','#df8862']
];
const shadesCache=new Map<string,Color>();
function col(s:string){
 let c=shadesCache.get(s);if(!c){const n=parseInt(s.slice(1),16);c=new Color((n>>>16)&255,(n>>>8)&255,n&255,255);shadesCache.set(s,c);}return c;
}
const clamp=(n:number,a:number,b:number)=>Math.min(b,Math.max(a,n));
const translucent=new Map<string,Color>();
function glaze(s:string,opacity:number){
 const a=clamp(Math.round(opacity*15),0,15),key=s+':'+a;let c=translucent.get(key);
 if(!c){const b=col(s);c=new Color(b.r,b.g,b.b,a*17);translucent.set(key,c);}return c;
}
const finite=(p:XY)=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
const f=(...points:number[]):Glyph=>({points,closed:true});
const rounded=(x:number,y:number,width:number,height:number,r:number):Glyph=>({round:[x,y,width,height,r]});
/** Fixed small ellipses are pre-traced on artwork creation; no gradient, texture or shader dependency. */
function oval(x:number,y:number,rx:number,ry:number,angle=0,n=14):Glyph{
 const points:number[]=[],co=Math.cos(angle),si=Math.sin(angle);
 for(let i=0;i<n;i++){const t=TAU*i/n,u=Math.cos(t)*rx,v=Math.sin(t)*ry;points.push(x+u*co-v*si,y+u*si+v*co);}return f(...points);
}
/** Gentle curve through silhouette corners; mark engravings keep their original hard edges. */
function soften(p:Glyph,amount=.17):Glyph{
 if(!p.points||!p.closed||p.points.length>60){return p;}const q=p.points,sz=q.length,points:number[]=[];
 for(let i=0;i<sz;i+=2){const a=(i-2+sz)%sz,b=(i+2)%sz;
  const x=q[i],y=q[i+1],ax=x+(q[a]-x)*amount,ay=y+(q[a+1]-y)*amount,bx=x+(q[b]-x)*amount,by=y+(q[b+1]-y)*amount;
  points.push(ax,ay,(ax+2*x+bx)*.25,(ay+2*y+by)*.25,bx,by);}return f(...points);
}
function cast(p:Glyph,sx:number,sy:number,x:number,y:number):Glyph{
 if(p.points){return {...p,points:p.points.map((v,i)=>v*(i%2?sy:sx)+(i%2?y:x))};}
 if(p.circle){const [cx,cy,r]=p.circle;return oval(cx*sx+x,cy*sy+y,r*sx,r*sy);}return p;
}
function tone(hex:string,other:string,frac:number):string{
 const a=col(hex),b=col(other);return '#'+[a.r+(b.r-a.r)*frac,a.g+(b.g-a.g)*frac,a.b+(b.b-a.b)*frac].map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
}
const w=(...points:number[]):Glyph=>({points});
const d=(x:number,y:number,r:number):Glyph=>({circle:[x,y,r]});
function rect(x:number,y:number,dx:number,dy:number,cut:number){
 const c=Math.max(0,Math.min(cut,dx*.5,dy*.5));
 return f(x+c,y,x+dx-c,y,x+dx,y+c,x+dx,y+dy-c,x+dx-c,y+dy,x+c,y+dy,x,y+dy-c,x,y+c);
}
function star(x:number,y:number,r:number,n=4,inner=.48):Glyph{
 const p:number[]=[];for(let i=0;i<n*2;i++){const a=Math.PI*.5+i*Math.PI/n,rr=i%2?r*inner:r;p.push(x+Math.cos(a)*rr,y+Math.sin(a)*rr);}return f(...p);
}
function fill(a:Stamp,c:string,...paths:Glyph[]){a.push({color:col(c),paths,width:0});}
function pen(a:Stamp,c:string,width:number,...paths:Glyph[]){a.push({color:col(c),paths,width});}
function film(a:Stamp,c:string,alpha:number,...paths:Glyph[]){a.push({color:glaze(c,alpha),paths,width:0});}
function trace(g:Graphics,p:Glyph,px:number,py:number,s:number,sy=s){
 if(p.round){const [x,y,width,height,r]=p.round;g.roundRect(px+x*s,py+y*sy,width*s,height*sy,r*Math.min(s,sy));return;}
 if(p.circle){const [x,y,r]=p.circle;
  if(Math.abs(s-sy)<.001){g.circle(px+x*s,py+y*sy,Math.max(.01,r*s));}
  else{for(let i=0;i<14;i++){const u=TAU*i/14,xx=px+(x+r*Math.cos(u))*s,yy=py+(y+r*Math.sin(u))*sy;
   if(i){g.lineTo(xx,yy);}else{g.moveTo(xx,yy);}}g.close();}return;}
 const a=p.points;if(!a||a.length<2){return;}g.moveTo(px+a[0]*s,py+a[1]*sy);
 for(let i=2;i<a.length;i+=2){g.lineTo(px+a[i]*s,py+a[i+1]*sy);}if(p.closed){g.close();}
}
function coat(g:Graphics,layer:Coat,s:number){
 if(layer.width){g.strokeColor=layer.color;g.lineWidth=Math.max(.6,s*layer.width);g.stroke();}
 else{g.fillColor=layer.color;g.fill();}
}
function paint(g:Graphics,stamp:Stamp,x:number,y:number,s=1,sy=s){
 for(const layer of stamp){for(const p of layer.paths){trace(g,p,x,y,s,sy);}coat(g,layer,s);}
}
/** Pool identical molds by radius on dense trays: one fill per coat rather than per candy. */
function paintBatch(g:Graphics,stamp:Stamp,poses:Pose[]){
 const first=poses[0],bySize=new Map<number,Pose[]>();
 if(poses.some(q=>Math.abs(q.s-first.s)>.035)){for(const q of poses){const sc=Math.round(q.s*25)/25;let band=bySize.get(sc);
  if(!band){band=[];bySize.set(sc,band);}band.push(q);}}
 for(const layer of stamp){
  if(layer.width&&bySize.size){for(const [sc,b] of bySize){
   for(const q of b){for(const p of layer.paths){trace(g,p,q.x,q.y,q.s,q.sy);}}coat(g,layer,sc);
  }}else{for(const q of poses){for(const p of layer.paths){trace(g,p,q.x,q.y,q.s,q.sy);}}coat(g,layer,first.s);}
 }
}
/** A mold's actual painted extent is computed once, including its thin ink strokes. */
const moldBounds=new WeakMap<Stamp,MoldBox>();
function moldBox(stamp:Stamp):MoldBox{
 let b=moldBounds.get(stamp);if(b){return b;}
 b={x0:Infinity,x1:-Infinity,y0:Infinity,y1:-Infinity};
 for(const layer of stamp){const slack=layer.width*.55+.15,extend=(x:number,y:number)=>{
  b!.x0=Math.min(b!.x0,x-slack);b!.x1=Math.max(b!.x1,x+slack);b!.y0=Math.min(b!.y0,y-slack);b!.y1=Math.max(b!.y1,y+slack);};
  for(const p of layer.paths){if(p.points){for(let i=0;i<p.points.length;i+=2){extend(p.points[i],p.points[i+1]);}}
   if(p.circle){const [x,y,r]=p.circle;extend(x-r,y-r);extend(x+r,y+r);}
   if(p.round){const [x,y,w,h]=p.round;extend(x,y);extend(x+w,y+h);}}
 }moldBounds.set(stamp,b);return b;
}
function disk(g:Graphics,x:number,y:number,r:number,c:string){g.fillColor=col(c);g.circle(x,y,r);g.fill();}
function stroke(g:Graphics,c:string,width:number){g.strokeColor=col(c);g.lineWidth=width;g.stroke();}
/** An opaque colored foot, back wall, molded meniscus and offset inner body simulate sugar depth. */
function jelly(a:Stamp,shape:Glyph,c:string,b:string,l:string,low:boolean){
 const solid=soften(shape,low?.19:.29),foot=tone(b,ink,.18);
 fill(a,foot,cast(solid,1.00,.974,.35,-1.65));
 // A short, restrained color ramp, placed off-axis. Unlike stacked dark outlines there is
 // no equal-width band around the top: shadow pools at the foot, sugar thins at the shoulder.
 const count=low?3:7;
 for(let j=0;j<count;j++){const t=j/(count-1),q=t*t*(3-2*t);
  const clr=t<.74?tone(b,c,.30+.70*Math.min(1,t/.74)):tone(c,l,(t-.74)*1.17);
  fill(a,clr,cast(solid,1-.24*q,.99-.38*q,-1.25*q,.15+3.95*q));
 }
 if(!low){
  // A pale caustic follows the inside of the lower/right wall of this actual mold. It is
  // deliberately broken near the corners so glass, wrapper and horseshoe retain their forms.
  const points=(solid.points||oval(0,1,17,17,0,22).points!),paths:Glyph[]=[];let line:number[]=[];
  const flush=()=>{if(line.length>=4){paths.push(w(...line));}line=[];};
  for(let i=0;i<points.length;i+=2){const xx=points[i],yy=points[i+1];
   if(xx*.66-yy*.78>10.7&&yy<2.5){line.push(xx*.88-.15,yy*.84+.35);}else{flush();}}
  flush();if(paths.length){a.push({color:glaze(l,.53),paths,width:1.55});}
 }
}
/** Window glint, a second faint edge, and tiny trapped air give gloss without a shiny UI border.
 * Reflections are individually positioned to sit INSIDE the cavity of each mold. */
function optical(a:Stamp,x:number,y:number,bx:number,by:number,light:string,low:boolean,rx=4.35){
 if(!low){film(a,'#fff6ed',.32,oval(x+.4,y-.7,rx+1.35,2.55,.54));}
 film(a,milk,.94,oval(x,y,rx,1.48,.54),d(x+rx+1.7,y+1.95,.95));
 if(!low){
  // A rimmed air bead has an actually transparent center: the body color shows through.
  const bubbles=[oval(bx,by,2.02,1.78,.1),oval(bx-3.6,by-2.9,.86,.77)];
  a.push({color:glaze(light,.80),paths:bubbles,width:.88});
  film(a,milk,.96,d(bx-.65,by+.57,.66),d(bx-3.8,by-2.6,.43));
 }
}
// Master shapes are drawn at radius 20. Every kind has a different silhouette AND a different central mark.
function candy(kind:EnergyKind,low:boolean):Stamp{
 const a:Stamp=[],[face,edge,light]=shades[kind];
 let solid:Glyph,garnish:Glyph[]=[];
 switch(kind){
 case 'red': // A strawberry sugar-drop with a carved crown and a scalloped shoulder.
  solid=f(-18,3,-17,10,-12,15,-7,16,-3,14,4,16,11,15,17,10,18,4,15,-4,9,-11,0,-17,-7,-14,-15,-5);
  garnish=[f(-9,14,-10,19,-3,17,0,22,3,16,12,18,8,12,0,10,-6,11)];break;
 case 'blue': // Saltwater taffy in a twisted wrapper.
  solid=f(-10,8,-19,15,-21,10,-20,3,-22,-3,-18,-9,-11,-5,-9,-11,-2,-15,6,-14,11,-7,18,-12,21,-8,20,-2,22,5,19,10,12,6,9,12,2,15,-5,14);break;
 case 'yellow':solid=f(-17,-5,-18,1,-13,8,-6,13,7,16,14,17,16,11,18,6,15,-3,8,-10,-3,-14,-12,-15,-14,-10);break;
 case 'green': // A real open horseshoe, not a green disk with a letter inside.
  solid=f(-18,12,-15,17,-7,17,-6,13,-7,0,-6,-5,-2,-8,3,-8,7,-4,8,2,7,13,9,17,17,17,20,12,19,-1,17,-8,13,-14,7,-18,-2,-18,-10,-16,-16,-10,-18,-3);break;
 case 'purple':{
  const p:number[]=[];for(let i=0;i<40;i++){const t=TAU*i/40,r=16+2.6*Math.cos(t*5);p.push(Math.cos(t)*r,Math.sin(t)*r);}solid=f(...p);break;}
 case 'rainbow': // Round lolly with a striped wooden stick; only the disk is a contact core.
  fill(a,ink,f(-4,-9,3,-9,0,-24,-3,-26,-6,-24));fill(a,'#e9b583',f(-2,-10,1,-10,-1,-22,-3,-23));solid=d(0,1,17);break;
 case 'mirror':solid=f(-20,-9,-14,14,-8,18,10,17,19,9,14,-14,8,-18,-10,-17);break;
 case 'super':solid=star(0,0,20,7,.70);break;
 case 'ice':solid=f(-17,-7,-16,8,-7,16,8,18,17,10,18,-4,9,-15,-6,-17);break;
 case 'pierce':solid=f(-19,-12,-14,1,-6,10,11,15,19,14,16,3,4,-10,-12,-17);break;
 default: // A tiny bitten nougat wafer with a foil tab on the upper left.
  solid=f(-17,-10,-16,11,-11,16,5,17,8,12,13,11,17,12,17,-10,12,-16,-10,-17);break;
 }
 jelly(a,solid,face,edge,light,low);
 if(kind==='blue'){ // The loose wrapper is thin; the syrup-filled lozenge has its own rounded shoulder.
  fill(a,edge,oval(.1,-.3,11.7,14.0,-.26));fill(a,face,oval(-.5,1.2,10.1,12.0,-.26));
  if(!low){film(a,light,.30,oval(-1.1,4,8.8,7.3,-.19));}
 }
 if(garnish.length){fill(a,'#338762',...garnish);fill(a,'#81c976',f(-8,17,-2,15,0,20,1,15,6,16,1,12,-3,13));}
 switch(kind){
 case 'red':
  fill(a,cream,f(-1,8,1.8,4,1,1,-1,0,-3.2,3),f(-9,3,-6,0,-7,-3,-9,-2,-10,1),f(7,4,9,2,7,-2,5,-2,5,1));
  if(!low){pen(a,light,1.8,w(-13,7,-12,10,-9,11),w(1,-8,4,-6));}break;
 case 'blue':
  pen(a,edge,1.8,w(-18,7,-12,3,-18,1),w(18,-6,12,-3,17,1));
  pen(a,cream,3,w(-5,-8,-2,-4,0,0,-2,5,-4,7),w(0,0,6,3,8,6));break;
 case 'yellow':
  fill(a,ink,f(3,12,-9,0,-1,-1,-4,-11,10,3,2,2));if(!low){pen(a,light,1.8,w(-12,6,-8,10,-4,11));}break;
 case 'green':
  fill(a,cream,f(-16,8,-8,8,-8,13,-15,14),f(9,8,17,8,17,13,10,14));
  if(!low){pen(a,light,1.7,w(-14,4,-13,-3,-9,-8,-6,-10));}break;
 case 'purple':
  fill(a,cream,f(-9,-5,0,2,9,-5,8,0,0,7,-8,1),f(-6,5,0,10,6,5,5,10,0,14,-5,10));break;
 case 'rainbow':
  pen(a,'#e36382',3.5,w(-11,-2,-9,4,-4,9,2,10,9,7,12,3));pen(a,'#ffce4a',3.5,w(-9,-5,-7,1,-3,5,3,6,8,3));
  pen(a,'#26a8a4',3.6,w(-7,-7,-5,-2,-1,1,3,1,6,-1));fill(a,cream,star(8,-6,4));break;
 case 'mirror':
  fill(a,cream,f(-13,-9,-10,10,-2,13,-5,-10),f(-1,-11,2,-6,7,-4,6,-10));
  pen(a,edge,2,w(-2,-12,3,7,10,12));break;
 case 'super':
  fill(a,cream,star(0,0,12,5,.35));fill(a,edge,d(0,0,2.6));break;
 case 'ice':
  fill(a,light,f(-13,7,-7,13,5,14,0,9,-9,5));
  pen(a,edge,2.3,w(5,13,-1,5,2,1,-4,-2,-5,-13),w(2,1,8,-1));break;
 case 'pierce':
  fill(a,cream,f(-11,-6,0,5,-2,7,11,9,7,-3,5,0,-6,-10));if(!low){pen(a,edge,1.4,w(-11,1,-5,7));}break;
 case 'plain':
  fill(a,light,f(-13,8,-11,12,2,13,5,9,11,7,12,3,3,5,-5,3,-10,5));fill(a,edge,d(-8,-3,1.6),d(0,-5,1.6),d(8,-2,1.6));
  if(!low){pen(a,cream,1.5,w(-13,-8,-5,-11,8,-9));}break;
 }
 // Keep the nameable silhouettes and engravings; tune the highlights around each mark, not over it.
 const optics:Record<EnergyKind,number[]>={
  red:[-9,9,8,-4,3.8],blue:[-5,9,5,-7,3.2],yellow:[-8,8,7,-4,4],green:[-13,1,12,-5,2.2],
  purple:[-8,8,8,-5,3.7],rainbow:[-9,10,7,-8,3.3],mirror:[-9,13,8,-8,3.3],super:[-7,9,7,-5,2.7],
  ice:[-9,10,8,-7,2.8],pierce:[-3,9,7,-2,3.5],plain:[-8,11,7,-5,3.4]};
 const q=optics[kind];optical(a,q[0],q[1],q[2],q[3],light,low,q[4]);
 return a;
}
/** The collectible itself changes with the recipe. The gold foil seal is constant across the chapter. */
function morsel(index:number,low:boolean):Stamp{
 const a:Stamp=[];let shape:Glyph,color:string,edge:string,details:Glyph[],line:Glyph[]=[];
 switch(index){
 case 0:// an uneven crown of popped corn, buttery at the base
  shape=f(-15,-8,-17,-3,-15,3,-11,6,-12,10,-8,15,-3,16,1,13,5,17,11,15,13,10,12,7,16,6,19,2,17,-4,12,-7,10,-13,3,-16,-5,-15,-11,-12);
  color='#ffcf7a';edge='#c18048';details=[w(-11,0,-8,2,-5,1,-3,-2),w(1,-9,5,-7,6,-4),w(7,8,8,6,10,5)];line=[w(-12,4,-9,6,-6,5),w(1,9,2,11,5,12)];break;
 case 1:// two rolled blueberry pastry lobes
  shape=f(-1,-16,-10,-11,-17,-3,-18,7,-14,13,-8,16,-3,15,0,10,5,15,12,15,17,10,18,3,13,-6,6,-12);color='#e8a278';edge='#9e5877';
  details=[w(-2,-5,-10,0,-12,7,-8,10,-5,7,-6,4),w(2,-5,10,1,12,6,9,10,6,9,5,6)];break;
 case 2:// honey pot with a tiny screw lid
  shape=f(-13,-11,-14,4,-10,9,-9,14,9,14,10,9,14,4,13,-12,9,-16,-9,-16);color='#f6be5c';edge='#ae6a38';
  details=[f(-9,8,-8,13,8,13,9,8),f(-9,-1,-6,3,7,3,10,-1,8,-6,-7,-6)];break;
 case 3:// spearmint leaf molded as a sugar tablet
  shape=f(-15,-11,-16,-4,-12,7,-5,12,12,16,15,13,15,5,10,-6,1,-13,-8,-15);color='#b8de97';edge='#528872';
  details=[w(-11,-10,8,10),w(-3,-2,-4,5),w(2,3,8,4)];break;
 case 4:// pressed shortbread, scalloped corners
  shape=f(-14,-10,-16,-4,-14,2,-16,8,-11,13,-4,12,2,15,7,12,12,13,16,8,14,2,16,-5,13,-11,5,-12,-1,-15,-8,-12);
  color='#d4a9ce';edge='#986c97';details=[star(0,1,7.7,5,.52),d(-8,-6,1.4),d(8,-4,1.4)];break;
 case 5:// three-color cream soda, tiny cup seen from the side
  shape=f(-12,10,-14,13,-11,16,11,16,14,13,12,9,8,-15,-7,-16);color='#f3ba9e';edge='#c66d86';
  details=[f(-9,2,-5,4,3,3,9,5,8,-2,-7,-6),f(-10,11,10,11,10,13,-10,13)];break;
 case 6:// foil ticket with two punched notches
  shape=f(-17,-8,-17,-4,-13,0,-17,4,-17,9,-13,12,13,12,17,8,17,3,13,0,17,-4,17,-9,13,-12,-13,-12);color='#c2decd';edge='#688f8f';details=[f(-9,-4,-5,4,0,-4),f(2,-4,6,4,10,-4)];break;
 case 7:// kiln brick filled with marmalade
  shape=f(-17,-6,-14,9,-9,13,12,14,17,8,15,-8,10,-13,-11,-14);color='#f1a885';edge='#b66351';
  details=[w(-12,4,-6,1,1,5,9,3,13,5),w(-11,-1,-6,-4,1,0,8,-2)];break;
 case 8:// dual-tone frosted agate
  shape=d(0,0,16);color='#b1e2e9';edge='#6796b2';details=[w(-12,-4,-8,4,-2,6,5,4,10,8),w(-8,-9,-2,-4,5,-4,10,0)];break;
 default:// folded paper pinwheel on the final platter
  shape=f(-16,4,-11,13,-1,17,5,11,11,14,17,5,13,-5,7,-5,3,-14,-7,-16,-13,-8,-9,-2);color='#f4bb91';edge='#c86b80';
  details=[f(0,0,-11,8,-4,12),f(0,0,10,10,13,5),f(0,0,7,-8,1,-12),f(0,0,-10,-8,-8,-3)];break;
 }
 jelly(a,shape,color,edge,tone(color,milk,.68),low);
 if(index===0&&!low){
  film(a,'#fff5ce',.70,oval(-5,6,6.2,5.5,.38),oval(5,7,4.4,5.1,-.12),oval(9,-1.5,3.8,4.7,-.27));
  film(a,'#fff9e8',.67,oval(-5.9,7.2,3.3,2.1,.52),oval(4,9.3,2.4,1.35,.46));
 }
 const flats=details.filter(q=>q.closed||q.circle),wires=details.filter(q=>!q.closed&&!q.circle);
 if(flats.length){fill(a,edge,...flats);}if(wires.length){if(index===0){a.push({color:glaze(edge,.75),width:1.55,paths:wires});}else{pen(a,edge,2.2,...wires);}}
 if(line.length&&!low){pen(a,'#fff5d5',1.9,...line);}
 const lens=[[-7,9,11,0],[-10,10,9,0],[-9,3,8,-7],[-7,6,7,2],[-5,9,8,-3],
  [-6,7,5,-6],[-9,7,10,-4],[-7,9,8,-5],[-8,9,9,-4],[-6,10,8,0]][index];
 optical(a,lens[0],lens[1],lens[2],lens[3],tone(color,milk,.62),low,3.6);
 return a;
}
// Extruded foil star/ribbon, on the upper right of EVERY actual objective.
const goalStamp:Stamp=[];
fill(goalStamp,'#80523e',f(-6,2,-4,5,1,5,4,2,5,-6,1,-4,-2,-8,-3,-4,-7,-5),star(.25,2.8,9,5,.56));
fill(goalStamp,'#f8ad2e',star(0,4.4,8.7,5,.53));
fill(goalStamp,'#ffe678',star(0,5.2,6.7,5,.52));
fill(goalStamp,'#a76c32',star(.2,4.7,3.1,4,.44));
fill(goalStamp,'#fff6ba',f(-5,7.1,-2.8,7.4,-.2,11,-.7,7.4,-3.6,6.1));
const glyphs=[0x3f,0x06,0x5b,0x4f,0x66,0x6d,0x7d,0x07,0x7f,0x6f];
const segs=[[-3,5,3,5],[3,5,3,0],[3,0,3,-5],[-3,-5,3,-5],[-3,0,-3,-5],[-3,5,-3,0],[-3,0,3,0]];
function digit(g:Graphics,num:number,x:number,y:number,size:number,color:string){
 const str=String(Math.max(0,num|0));for(let k=0;k<str.length;k++){const bits=glyphs[+str[k]],off=(k-(str.length-1)/2)*9*size;
  for(let i=0;i<7;i++){if(bits&(1<<i)){const [x1,y1,x2,y2]=segs[i];g.moveTo(x+off+x1*size,y+y1*size);g.lineTo(x+off+x2*size,y+y2*size);}}}
 stroke(g,color,Math.max(1.5,size*2));
}
function sheet(index:number,low:boolean):Stamp{
 const a:Stamp=[],p=papers[index],rim=p[3],bowl=tone(p[0],'#e5eeeb',.31),lip=tone(rim,'#fbf8df',.52);
 // Rolled enamel: bottom cast, outside bright lip, recessed dark shoulder and one matte pouring bed.
 fill(a,tone(rim,'#504555',.48),rounded(-300,-360,600,720,30));
 fill(a,rim,rounded(-298,-356,596,715,29));
 fill(a,lip,rounded(-294,-348,588,704,26));
 fill(a,tone(p[1],rim,.32),rounded(-287,-341,574,691,22));
 fill(a,tone(p[1],bowl,.56),rounded(-282,-336,564,682,20));
 fill(a,bowl,rounded(-279,-331,558,676,18));
 // Molded highlights belong to the ceramic rim, never inside an interactive hit area.
 pen(a,tone(lip,milk,.79),2.2,w(-269,351,-93,351),w(-290,317,-290,230));
 pen(a,tone(rim,'#705e68',.37),2.3,w(292,-243,292,-320),w(228,-350,264,-350));
 const feet:Glyph[]=[],holes:Glyph[]=[];
 for(const side of [-1,1]){for(const up of [-1,1]){const x=side*280,y=up>0?338:-335;
  feet.push(d(x,y,3.4));holes.push(w(x-1.3,y-1.1,x+1.3,y+1.1));}}
 fill(a,tone(rim,'#766a79',.38),...feet);pen(a,lip,1.15,...holes);
 // A discreet three-leaf maker's touchmark is pressed into the lower lip.
 const markColor=tone(lip,rim,.38);
 fill(a,markColor,oval(-7,-341,4.2,1.5,-.35),oval(0,-340,3.7,1.6,0),oval(7,-341,4.2,1.5,.35));
 if(!low){
  // Faint porcelain grain only in the outer margin; no pseudo-cores or distracting full-board grid.
  const segments:Glyph[]=[],dim=tone(bowl,p[1],.32);
  for(let i=0;i<13;i++){const y=-261+i*45;segments.push(w(-274,y,-271,y+1.3),w(271,y+6.5,274,y+8));}
  pen(a,dim,1.35,...segments);
  pen(a,tone(bowl,milk,.7),2.2,w(-261,333,-243,336,-211,336),w(211,-323,241,-323,258,-320));
 }
 return a;
}

function ridge(g:Graphics,x:number,y:number,wid:number,hei:number,low:boolean){
 if(!(wid>0&&hei>0)){return;}
 const x0=x-wid/2,y0=y-hei/2,base=Math.min(5,wid*.15,hei*.15);
 const layers:Stamp=[];fill(layers,ink,rect(x0,y0,wid,hei,base));
 const iw=Math.max(.1,wid-4),ih=Math.max(.1,hei-4);
 fill(layers,'#9b6875',rect(x0+2,y0+2,iw,ih,base*.65));
 fill(layers,'#c48d8c',rect(x0+2,y0+Math.min(5,hei*.15),iw,Math.max(.1,hei-7),base*.65));paint(g,layers,0,0);
 // Wafer’s transverse seams map to its true wall dimensions. No fake openings.
 const long=wid>=hei?wid:hei,n=clamp(Math.floor(long/(low?37:24)),1,18);
 for(let i=1;i<=n;i++){const t=(i-.5)/n;
  if(wid>=hei){const xx=x0+clamp(t*wid,2,wid-2);g.moveTo(xx-2,y0+4);g.lineTo(xx+2,y0+hei-4);}
  else {const yy=y0+clamp(t*hei,2,hei-2);g.moveTo(x0+4,yy+2);g.lineTo(x0+wid-4,yy-2);}}
 stroke(g,'#f3c9a1',2.2);
}

// A rounded tube of liquid with a colored body, continuous upper glint and moving sugar pearls.
// Shade by accumulated length rather than pointer frequency; skins change both the pour and moving head.
function ribbon(g:Graphics,points:readonly XY[],age:number,low:boolean,skin:EnergyLineSkin,ox=0,oy=0){
 if(!points.length){return;}
 const clean:XY[]=[],a=points.filter(finite);if(!a.length){return;}
 const style=lineSkins[skin],palette=style.colors,stride=Math.max(1,Math.ceil((a.length-1)/210));
 for(let i=0;i<a.length;i+=stride){clean.push({x:a[i].x+ox,y:a[i].y+oy});}
 const end=a[a.length-1];if(clean[clean.length-1].x!==end.x+ox||clean[clean.length-1].y!==end.y+oy){clean.push({x:end.x+ox,y:end.y+oy});}
 if(clean.length===1){disk(g,clean[0].x,clean[0].y,6.6,style.rim);disk(g,clean[0].x,clean[0].y+.6,4.9,palette[0]);disk(g,clean[0].x-1.5,clean[0].y+2,1.4,style.shine);return;}
 const lines=(yy:number)=>{g.moveTo(clean[0].x,clean[0].y+yy);
  for(let i=1;i<clean.length;i++){g.lineTo(clean[i].x,clean[i].y+yy);}};
 if(!low){lines(-2.2);g.strokeColor=glaze(style.rim,.28);g.lineWidth=16.5;g.stroke();}
 lines(-.9);stroke(g,style.rim,low?12.0:13.8);lines(0);stroke(g,palette[0],low?9:10.5);
 const span=style.period*(low?1.23:1),inkPaths:number[][]=palette.map(()=>[]),sparkles:XY[]=[],travel=(age*38)%span;let run=0,pieces=0;
 for(let i=1;i<clean.length;i++){
  const p=clean[i-1],q=clean[i],dx=q.x-p.x,dy=q.y-p.y,len=Math.hypot(dx,dy);if(len<.01){continue;}
  let at=0;while(at<len-.001&&pieces<440){
   const mark=Math.floor((run+at+.001)/span),next=Math.min(len,(mark+1)*span-run);
   if(next<=at+.0001){break;}const b=inkPaths[mark%palette.length];
   b.push(p.x+dx*at/len,p.y+dy*at/len,p.x+dx*next/len,p.y+dy*next/len);at=next;pieces++;
  }
  for(let j=Math.ceil((run-travel)/span)*span+travel-run;j>=0&&j<len&&sparkles.length<(low?9:22);j+=span){
   sparkles.push({x:p.x+dx*j/len,y:p.y+dy*j/len});}
  run+=len;
 }
 for(let k=0;k<inkPaths.length;k++){const b=inkPaths[k];if(!b.length){continue;}for(let i=0;i<b.length;i+=4){g.moveTo(b[i],b[i+1]);g.lineTo(b[i+2],b[i+3]);}stroke(g,palette[k],low?9:10.5);}
 // Deliberately do not use straight-line from the origin for the sheen: it follows every corner.
 lines(2.0);g.strokeColor=glaze(style.shine,low?.49:.67);g.lineWidth=low?1.3:2.15;g.stroke();
 if(sparkles.length){g.fillColor=glaze(style.shine,.9);for(const q of sparkles){
  if(skin==='royal'){trace(g,star(0,0,3.6,4,.35),q.x,q.y,1);}
  else if(skin==='aurora'){g.moveTo(q.x-2,q.y);g.lineTo(q.x+.4,q.y+3.1);g.lineTo(q.x+2.8,q.y+2.0);g.lineTo(q.x,q.y-.7);g.close();}
  else{g.circle(q.x-.9,q.y+1.1,skin==='sherbet'?2.4:1.9);if(skin==='sherbet'){g.circle(q.x+3.5,q.y-.6,.9);}}
 }g.fill();}
 const hand=clean[clean.length-1];disk(g,hand.x,hand.y,7.4,style.rim);disk(g,hand.x,hand.y+.55,5.65,palette[Math.floor(run/span)%palette.length]);disk(g,hand.x-1.7,hand.y+2.1,1.9,style.shine);
}
function clipX(x:number){return clamp(x,-HX+2,HX-2);}
function clipY(y:number){return clamp(y,-HY+2,HY-2);}
function mark(g:Graphics,x:number,y:number,r:number,color:string,arms=4){
 if(x-r< -HX||x+r>HX||y-r< -HY||y+r>HY||r<=.03){return;}
 trace(g,star(0,0,r,arms),x,y,1);g.fillColor=col(color);g.fill();
}
function segment(g:Graphics,x:number,y:number,xx:number,yy:number){
 g.moveTo(clipX(x),clipY(y));g.lineTo(clipX(xx),clipY(yy));
}
function seed(n:string){let h=2166136261;for(let i=0;i<n.length;i++){h=Math.imul(h^n.charCodeAt(i),16777619);}return h>>>0;}
function unit(a:number){return (Math.imul(a^(a>>>16),0x45d9f3b)>>>0)/4294967296;}
function arc(g:Graphics,x:number,y:number,rx:number,ry:number,start:number,end:number,n:number){
 // Skip portions outside the print sheet; an edge explosion doesn't paint a line across the HUD.
 let penDown=false;for(let i=0;i<=n;i++){const t=start+(end-start)*i/n,xx=x+rx*Math.cos(t),yy=y+ry*Math.sin(t);
  if(xx< -HX+3||xx>HX-3||yy< -HY+3||yy>HY-3){penDown=false;continue;}
  if(!penDown){g.moveTo(xx,yy);penDown=true;}else{g.lineTo(xx,yy);}}
}
const lifetime:Record<CandyEvent['kind'],number>={travel:.24,hit:.22,burst:.54,pull:.39,spark:.29,freeze:.60,boost:.46,clear:.69,fusion:.77,portal:.48,lock:.39};
const levelsOfCombo=[5,10,20,30];
const outerShadow=oval(0,0,1,.37,0,14),innerShadow=oval(0,0,.75,.24,0,12);

/** No event is inferred from proximity: only delivered simulation events may create a mark. */
export class EnergyView{
 private clock=0;
 private readonly bodies=new Map<string,Stamp>();
 private readonly sheets=new Map<string,Stamp>();
 private readonly sweets=new Map<string,Stamp>();
 private readonly fx:FX[]=[];
 private readonly hits=new Map<string,number>();
 private readonly accents:Accent[]=[];
 private skin:EnergyLineSkin='classic';
 private readonly identityPlate:Stamp[]=[];
 private cachedLayer?:Graphics;
 private cachedWorld?:EnergyWorld;
 private cacheState:number[]=[];
 private cacheLow=false;private cacheSkin:EnergyLineSkin='classic';
 /** Graphics retains geometry on an untouched, idle tray. Compare live values so an external restart,
  * moving core, lock, wall edit or changed HP can't leave an old image on screen. */
 private reusable(g:Graphics,w:EnergyWorld,low:boolean,path:readonly XY[],ids:readonly string[]){
  if(path.length||ids.length||this.hits.size){this.cachedLayer=undefined;return false;}
  let same=this.cachedLayer===g&&this.cachedWorld===w&&this.cacheLow===low&&this.cacheSkin===this.skin,i=0;
  const a=this.cacheState,note=(value:number)=>{if(a[i]!==value){same=false;a[i]=value;}i++;};
  note(w.level.id);note(w.nodes.length);note(w.walls.length);let gates=false;
  for(const n of w.nodes){note(n.active?1:0);if(!n.active){continue;}
   note(n.x);note(n.y);note(n.radius);note(kinds.indexOf(n.kind));note(n.goal?1:0);note(n.hp);note(n.maxHp);
   if(n.lockColor){note(w.isLocked(n)?1:0);}if(n.portal){gates=true;}
  }
  for(const b of w.walls){note(b.x);note(b.y);note(b.w);note(b.h);}
  if(gates){note(Math.floor(this.clock*(low?12:24)));}
  if(a.length!==i){a.length=i;same=false;}
  this.cachedLayer=g;this.cachedWorld=w;this.cacheLow=low;this.cacheSkin=this.skin;return same;
 }
 /** Skin affects visuals only and survives clearing a board; progress and unlocks are the caller's. */
 setSkin(skin:EnergyLineSkin){if(Object.prototype.hasOwnProperty.call(lineSkins,skin)){this.skin=skin;}}
 /** Only a genuine threshold crossing from the simulation creates a local tier accent. */
 milestone(combo:number,x:number,y:number){
  if(!levelsOfCombo.includes(combo)||!Number.isFinite(x)||!Number.isFinite(y)){return;}
  if(this.accents.length>=3){this.accents.shift();}this.accents.push({tier:combo,x:x-HX,y:y-HY,age:0});
 }
 private n=0;
 constructor(private readonly lowQuality:()=>boolean=()=>false){}
 private stamp(kind:EnergyKind,low:boolean){
  const key=kind+(low?'1':'0');let a=this.bodies.get(key);
  if(!a){a=candy(kind,low);this.bodies.set(key,a);}return a;
 }
 clear(){this.clock=0;this.fx.length=0;this.hits.clear();this.cachedLayer=undefined;this.cachedWorld=undefined;this.cacheState.length=0;this.accents.length=0;this.n=0;}
 /** Actual scene graph callbacks may pause; never accumulate peak FX capacity during a pause. */
 update(dt:number){
  const step=clamp(Number.isFinite(dt)?dt:0,0,.25);this.clock+=step;
  for(let i=this.fx.length-1;i>=0;i--){const item=this.fx[i];item.age+=step;if(item.age>=item.life){this.fx.splice(i,1);}}
  for(let i=this.accents.length-1;i>=0;i--){this.accents[i].age+=step;if(this.accents[i].age>=.64){this.accents.splice(i,1);}}
  for(const [id,t] of this.hits){if(t<=this.clock){this.hits.delete(id);}}
 }
 emit(events:readonly CandyEvent[]){
  const limit=this.lowQuality()?28:48;
  for(const e of events){
   if(!e||!finite(e)||!Object.prototype.hasOwnProperty.call(lifetime,e.kind)){continue;}
   if((e.tx!==undefined&&!Number.isFinite(e.tx))||(e.ty!==undefined&&!Number.isFinite(e.ty))){continue;}
   const signature=e.kind==='fusion'||e.kind==='portal'||(e.kind==='lock'&&e.open);
   if(e.kind==='fusion'){const same=this.fx.filter(z=>z.event.kind==='fusion');
    if(same.length>=5){this.fx.splice(this.fx.indexOf(same[0]),1);}}
   if(this.fx.length>=limit){
    // Prefer the previous ordinary event rather than hiding a named fusion under a 30+ chain.
    const expend=this.fx.findIndex(z=>z.event.kind!=='fusion'&&z.event.kind!=='portal'&&!(z.event.kind==='lock'&&z.event.open));
    if(expend>=0){this.fx.splice(expend,1);}else if(!signature){continue;}else{this.fx.shift();}
   }
   this.fx.push({event:{...e},age:0,life:lifetime[e.kind],seed:seed((e.id||e.kind)+':'+this.n++)});
   if(e.kind==='hit'&&e.id){if(this.hits.size>=limit&&!this.hits.has(e.id)){this.hits.delete(this.hits.keys().next().value as string);}
    this.hits.set(e.id,this.clock+.245);}
  }
 }
 /** Clears its own layer and translates bottom-left world geometry to the centered board. */
 draw(g:Graphics,world:EnergyWorld,path:readonly XY[]=[],previewIds:readonly string[]=[]){
  const low=this.lowQuality();if(this.reusable(g,world,low,path,previewIds)){return;}
  g.clear();const idx=clamp((world.level.id||1)-1,0,9),key=idx+':'+low;
  let paper=this.sheets.get(key);if(!paper){paper=sheet(idx,low);this.sheets.set(key,paper);}paint(g,paper,0,0);
  for(const wall of world.walls){ridge(g,wall.x-HX,wall.y-HY,wall.w,wall.h,low);}
  // The notches show a moving mold's actual rail, not a second copy of the candy.
  for(const n of world.nodes){if(!n.active||!n.move){continue;}
   const base=world.level.nodes.find(q=>q.id===n.id);if(!base){continue;}
   const x=base.x-HX,y=base.y-HY,amp=Math.abs(n.move.amplitude),dx=n.move.axis==='x'?amp:0,dy=n.move.axis==='y'?amp:0;
   g.moveTo(x-dx,y-dy);g.lineTo(x+dx,y+dy);stroke(g,papers[idx][1],3.5);
   for(const s of [-1,1]){const xx=x+s*dx,yy=y+s*dy;g.moveTo(xx-(dy?4:0),yy-(dx?4:0));g.lineTo(xx+(dy?4:0),yy+(dx?4:0));}
   stroke(g,'#a28e88',2);
  }
  // A broad, nearly transparent contact shadow plus a small saturated occlusion under the foot.
  // Drawn before the syrup and swept in two passes regardless of tray population.
  const active=world.nodes.filter(n=>n.active&&finite(n)&&kinds.includes(n.kind));
  for(const n of active){const r=clamp(n.radius,5,60);trace(g,outerShadow,n.x-HX+r*.12,n.y-HY-r*.64,r*.94);}
  if(active.length){g.fillColor=glaze('#67536b',.18);g.fill();}
  if(!low&&active.length){for(const n of active){const r=clamp(n.radius,5,60);trace(g,innerShadow,n.x-HX+r*.05,n.y-HY-r*.73,r);}g.fillColor=glaze('#665165',.20);g.fill();}
  for(const n of active){if(!n.portal){continue;}
   const x=n.x-HX,y=n.y-HY,r=clamp(n.radius,5,60),color=['#4d8bc0','#9582d2','#479e9c','#cc7b9e'][seed(n.portal)%4];
   for(let i=0;i<3;i++){const a=TAU*i/3+this.clock*.72;arc(g,x,y,r+4.2,r*.90+4,a,a+1.65,low?7:10);}stroke(g,color,3);
   // Two notches form a doorway icon, so a portal is not mistaken for a preview-order halo.
   const k=r*.70;segment(g,x-k-3,y-r-3,x-k-3,y-r+2);segment(g,x-k-3,y-r+2,x-k+2,y-r+2);stroke(g,color,2.4);
  }
  ribbon(g,path,this.clock,low,this.skin,-HX,-HY);
  // Batch non-overlapping molds on crowded trays, but preserve strict painter order at a real overlap.
  const bands:Map<Stamp,Pose[]>[]=[],boxes:(MoldBox&{band:number})[]=[];
  const foil:Pose[]=[];
  for(const n of active){
   const x=n.x-HX,y=n.y-HY,r=clamp(n.radius,5,60),left=this.hits.get(n.id);
   const t=left===undefined?1:clamp(1-(left-this.clock)/.245,0,1);
   // Compress, rebound once, settle. Feet stay planted and active hit-testing remains unscaled.
   const pinch=t<1?.19*Math.sin(t*TAU*1.14)*Math.pow(1-t,1.42):0,sx=r/20*(1+pinch),sy=r/20*(1-pinch*.90);
   let art:Stamp;if(n.kind==='plain'&&n.goal){let sw=this.sweets.get(key);if(!sw){sw=morsel(idx,low);this.sweets.set(key,sw);}art=sw;}else{art=this.stamp(n.kind,low);}
   const yFoot=y+(sy-r/20)*12,pose={x,y:yFoot,s:sx,sy};
   if(active.length>=12){
    const b=moldBox(art),x0=x+b.x0*sx,x1=x+b.x1*sx,y0=yFoot+b.y0*sy,y1=yFoot+b.y1*sy;
    let depth=0;for(const q of boxes){if(x0<q.x1&&x1>q.x0&&y0<q.y1&&y1>q.y0){depth=Math.max(depth,q.band+1);}}
    const bins=bands[depth]||(bands[depth]=new Map<Stamp,Pose[]>());let group=bins.get(art);if(!group){group=[];bins.set(art,group);}
    group.push(pose);boxes.push({x0,x1,y0,y1,band:depth});
   }else{paint(g,art,x,yFoot,sx,sy);}
   if(n.goal){const sz=clamp(r/21,.66,1.20);foil.push({x:x+r*.67,y:y+r*.56,s:sz,sy:sz});}
  }
  for(const band of bands){for(const [art,poses] of band){paintBatch(g,art,poses);}}
  if(foil.length){paintBatch(g,goalStamp,foil);}
  for(const n of active){const x=n.x-HX,y=n.y-HY,r=clamp(n.radius,5,60);
   if(n.lockColor&&world.isLocked(n)){
    const color=shades[n.lockColor]?.[0]||'#ed9b97',xx=x-r*.58,yy=y-r*.47,sc=clamp(r/20,.7,1.15);
    arc(g,xx,yy+2.6*sc,4*sc,5*sc,0,Math.PI,10);stroke(g,ink,2.8*sc);
    g.fillColor=col(ink);g.roundRect(xx-6.5*sc,yy-5.8*sc,13*sc,9.5*sc,2*sc);g.fill();
    g.fillColor=col(color);g.roundRect(xx-5.3*sc,yy-4.7*sc,10.6*sc,7.2*sc,1.8*sc);g.fill();
    disk(g,xx,yy+.2*sc,1.45*sc,ink);segment(g,xx,yy+.1*sc,xx,yy-2.4*sc);stroke(g,ink,1.3*sc);
   }
   if(n.maxHp>1){
    const count=Math.min(n.maxHp,5),pw=clamp(r*.31,4,7),gap=1.6,span=count*pw+(count-1)*gap,h=4.4;
    g.fillColor=col(ink);g.roundRect(x-span/2-2,y-r-7,span+4,h+3,2.1);g.fill();
    for(let j=0;j<count;j++){g.fillColor=col(j<Math.ceil(n.hp/n.maxHp*count)?'#ffcd62':'#756b80');g.roundRect(x-span/2+j*(pw+gap),y-r-5.5,pw,h,1.1);g.fill();}
   }
  }
  // Ordinal badges make trigger order readable even if the gesture crosses its own ink.
  for(let i=0;i<Math.min(24,previewIds.length);i++){const n=world.nodes.find(q=>q.id===previewIds[i]&&q.active);if(!n){continue;}
   const x=n.x-HX,y=n.y-HY,r=n.radius+5;
   for(let j=0;j<3;j++){const a=this.clock*1.3+TAU*j/3;arc(g,x,y,r,r,a,a+.96,6);}stroke(g,ink,2.8);
   const xx=clamp(x-n.radius*.8,-HX+14,HX-14),yy=clamp(y+n.radius*.74,-HY+15,HY-15),rr=i<9?10.6:12.5;
   disk(g,xx,yy,rr+1.6,ink);disk(g,xx,yy,rr,'#fff0ae');digit(g,i+1,xx,yy,1.35,ink);
  }
 }
 /** Miniature serving tray on the home screen: the actual three cores are threaded with liquid syrup. */
 drawIdentity(g:Graphics){
  g.clear();const lo=this.lowQuality(),ix=lo?1:0;let art=this.identityPlate[ix];
  if(!art){art=[];fill(art,'#cfb4b2',rounded(-144,-63,288,122,26));
   fill(art,'#6b979a',rounded(-144,-58,288,123,25));fill(art,'#a6d2cd',rounded(-141,-54,282,117,23));
   fill(art,'#e6f2e4',rounded(-136,-49,272,109,20));fill(art,'#91b4b2',rounded(-130,-43,260,98,16));
   fill(art,'#fbefdf',rounded(-127,-39,254,91,14));pen(art,'#fff9ea',2.1,w(-108,59,-46,59),w(107,-46,117,-44,124,-39));
   for(const side of [-1,1]){fill(art,'#80abaa',rounded(side>0?132:-139,-6,7,21,3));}
   fill(art,'#e7d6ca',oval(-74,-2,18,5,.08),oval(2,-23,16.3,4),oval(78,5,17,5,-.10));
   this.identityPlate[ix]=art;
  }paint(g,art,0,0);
  const p=[{x:-123,y:-16},{x:-114,y:-10},{x:-101,y:0},{x:-88,y:12},{x:-74,y:18},{x:-63,y:16},{x:-50,y:7},{x:-36,y:-7},{x:-21,y:-15},{x:-5,y:-16},{x:7,y:-15},{x:24,y:-10},{x:37,y:0},{x:51,y:11},{x:65,y:18},{x:77,y:20},{x:94,y:16},{x:108,y:6},{x:122,y:-4}];
  ribbon(g,p,this.clock,lo,this.skin);paint(g,this.stamp('red',lo),-76,15,1.15);paint(g,this.stamp('blue',lo),0,-11,1.08);paint(g,this.stamp('super',lo),77,20,1.08);
  paint(g,goalStamp,92,31,.82);mark(g,44,-23,5.4,'#e9b663');mark(g,-34,31,4.5,'#d997a9');
 }
 drawEffects(g:Graphics){
  g.clear();const low=this.lowQuality();
  for(const item of this.fx){this.drawEvent(g,item,low||(this.fx.length>31&&item.event.kind!=='fusion'));}
  for(const a of this.accents){this.drawAccent(g,a,low);}
 }
 /** Live previews for the collection, not alternate static illustrations. */
 drawSkinSample(g:Graphics,skin:EnergyLineSkin){
  g.clear();if(!Object.prototype.hasOwnProperty.call(lineSkins,skin)){return;}
  ribbon(g,[{x:-117,y:-13},{x:-103,y:-9},{x:-85,y:1},{x:-69,y:11},{x:-54,y:14},{x:-38,y:12},
   {x:-24,y:4},{x:-9,y:-6},{x:6,y:-11},{x:23,y:-10},{x:42,y:-4},{x:62,y:7},{x:80,y:13},{x:98,y:12},{x:113,y:6}],this.clock,this.lowQuality(),skin);
 }
 drawCoreSample(g:Graphics,kind:EnergyKind,scale=1){
  g.clear();if(!kinds.includes(kind)){return;}const sc=clamp(scale,.5,3);
  trace(g,innerShadow,sc*2,-sc*13,sc*18);g.fillColor=glaze('#665165',.20);g.fill();
  paint(g,this.stamp(kind,this.lowQuality()),0,0,sc);
 }
 drawFusionSample(g:Graphics,fusion:Fusion,radius=30){
  g.clear();const echo=fusion==='echo',r=clamp(radius,15,60);
  this.drawFusion(g,{kind:'fusion',fusion,x:HX+(echo?r*.34:0),y:HY,tx:HX-(echo?r*.45:0),ty:HY-2,radius:r},.45,.12,this.lowQuality());
 }
 /** Small localized signatures; the screen owns the accessible text and sound for these tiers. */
 private drawAccent(g:Graphics,a:Accent,low:boolean){
  const tier=levelsOfCombo.indexOf(a.tier),t=clamp(a.age/.64,0,1),pop=Math.sin(Math.PI*Math.min(1,t*1.9)),r=(16+8*tier)+(14+6*tier)*(1-(1-t)*(1-t)),n=[3,5,7,9][tier]-(low&&tier>0?1:0);
  for(let j=0;j<n;j++){const angle=TAU*(j+.17)/n+t*.3,xx=a.x+Math.cos(angle)*r,yy=a.y+Math.sin(angle)*r*1.04;
   if(tier===0){segment(g,xx,yy,xx+Math.cos(angle)*5*(1-t),yy+Math.sin(angle)*5*(1-t));}
   else{mark(g,xx,yy,(tier+2.6)*(1-t*.83)+pop*2,tier<2?'#eda150':ribbons[j%ribbons.length],tier<2?4:5);}
  }if(tier===0){stroke(g,'#d98250',2.3*(1-t)+.45);}
  if(tier>=2){for(let i=0;i<(low?3:5);i++){const an=TAU*i/(low?3:5)+.2;arc(g,a.x,a.y,r*.82,r*.84,an,an+.53+tier*.08,7);}g.strokeColor=glaze('#ebaf49',.87*(1-t));g.lineWidth=2.1+(1-t)*tier;g.stroke();}
  if(tier===3){for(let i=0;i<3;i++){const an=Math.PI*.16+i*.99;arc(g,a.x,a.y,r*1.16,r*1.16,an,an+.79,8);}g.strokeColor=glaze('#b67bd5',.77*(1-t));g.lineWidth=3.4;g.stroke();}
 }
 /** Fusion marks communicate what actually fired. They never award hits, query nearby pieces or
  * alter simulation time. Geography is clipped to the tray; the echo alone draws its real partner. */
 private drawFusion(g:Graphics,e:CandyEvent,t:number,angle:number,low:boolean){
  const x=e.x-HX,y=e.y-HY,xx=(e.tx??e.x)-HX,yy=(e.ty??e.y)-HY,ease=1-(1-t)*(1-t),dec=1-t;
  // The animated field is allowed to occupy less than the mechanic's range, never more.
  const extent=clamp(Number.isFinite(e.radius)?e.radius!:65,5,435),r=Math.min(extent,112)*(.14+.86*ease);
  const alpha=(c:string,w:number,opacity=.9)=>{g.lineWidth=w;g.strokeColor=glaze(c,Math.max(0,opacity*(1-t*.8)));g.stroke();};
  if(e.fusion==='thunder'){
   // Three or five forked lightning branches: a wide amber rim with a hot enamel-white filament.
   const branches=low?3:5,bolts=()=>{
    for(let j=0;j<branches;j++){const b=angle+TAU*j/branches,co=Math.cos(b),sn=Math.sin(b);
     const at=(d:number,k:number)=>[clipX(x+r*(co*d-sn*k)),clipY(y+r*(sn*d+co*k))];
     let p=at(.06,0);g.moveTo(p[0],p[1]);
     for(const [d,k] of [[.27,-.10],[.41,.08],[.55,-.04],[.72,.10],[1,-.01]]){p=at(d,k);g.lineTo(p[0],p[1]);}
     p=at(.41,.08);g.moveTo(p[0],p[1]);p=at(.52,.25);g.lineTo(p[0],p[1]);p=at(.68,.26);g.lineTo(p[0],p[1]);}
   };bolts();alpha('#f69a39',4.6*dec+1.8);bolts();alpha('#fff7bb',2.0*dec+.8,1);
   mark(g,x,y,Math.min(13,r*.29)*dec+.2,'#fff184',6);return;
  }
  if(e.fusion==='vortex'){
   // Each mint ribbon winds into the center. Radius changes along the spiral, unlike a generic ring.
   const arms=3,n=low?13:21;
   for(let j=0;j<arms;j++){const a=j*TAU/arms+angle+t*2.0;
    for(let k=0;k<=n;k++){const u=k/n,q=a+u*3.55,rr=r*(1-u*.91);
     const px=clipX(x+Math.cos(q)*rr),py=clipY(y+Math.sin(q)*rr*.87);
     if(k===0){g.moveTo(px,py);}else{g.lineTo(px,py);}}
    alpha(['#31998a','#53d8b3','#8bdb8d'][j],4.8*dec+1.5);
    mark(g,x+Math.cos(a)*r,y+Math.sin(a)*r*.87,2.1+dec*2.9,j%2?'#c3ffcc':'#cffcf0');
   }return;
  }
  if(e.fusion==='nova'){
   // An elongated apricot burst with separate faceted lozenges and one bright center.
   const count=low?6:8;
   for(let j=0;j<count;j++){const q=angle+TAU*j/count,co=Math.cos(q),sn=Math.sin(q),len=r*(j%2?.72:1),w=Math.min(10,len*.22)*(1-t*.70);
    const px=(u:number,v:number)=>clipX(x+co*len*u-sn*w*v),py=(u:number,v:number)=>clipY(y+sn*len*u+co*w*v);
    g.moveTo(px(.20,0),py(.20,0));g.lineTo(px(.56,-1),py(.56,-1));g.lineTo(px(1,0),py(1,0));g.lineTo(px(.61,1),py(.61,1));g.close();
    g.fillColor=glaze(j%2?'#ff9265':'#ffbf69',.87*(1-t*.77));g.fill();
    if(!low||j%2===0){segment(g,px(.53,-.32),py(.53,-.32),px(.87,0),py(.87,0));}
    if(!low||j%2===0){alpha('#fff2b9',2*dec+.7);}
   }mark(g,x,y,Math.min(15,r*.3)*(1-t*.7),'#fff1b1',7);return;
  }
  if(e.fusion==='echo'){
   // Twin reflected outlines at the actual origin and receiving core; two short scallops travel back.
   const pair=[[x,y],[xx,yy]],same=Math.hypot(x-xx,y-yy)<2;
   for(let j=0;j<(same?1:2);j++){const [u,v]=pair[j],rr=r*(j?.45:.74),shift=angle+j*Math.PI;
    for(let k=0;k<3;k++){const a=shift+k*TAU/3;arc(g,u,v,rr,.84*rr,a,a+1.54,low?7:10);}
    alpha(j?'#65a5bd':'#b07ac8',4.1*dec+1.2);
   }
   if(!same){const n=low?2:3;for(let j=0;j<n;j++){const u=(j+ease)/n,px=xx+(x-xx)*u,py=yy+(y-yy)*u;
    mark(g,px,py,(3+dec*3)*(j%2?.62:1),j%2?'#d3b8ed':'#8edbd6');}}
   return;
  }
  if(e.fusion==='rainbow'){
   // Prismatic fan plus a tiny polished center prism, not the same multi-color path as aiming.
   const colors=['#fc6a87','#ffab55','#f8d758','#49c4b7','#9375db'],spin=angle*.2;
   for(let j=0;j<5;j++){const rr=r*(.52+j*.105);
    arc(g,x,y,rr,rr*.84,Math.PI*.10+spin,Math.PI*.93+spin,low?12:19);
    alpha(colors[4-j],Math.max(1.2,Math.min(7,rr*.12))*(1-t*.4),.96);
    if(!low&&j%2===0){mark(g,x+rr*Math.cos(spin),y+rr*Math.sin(spin)*.84,2+3*dec,colors[j]);}
   }
   const p=Math.min(13,r*.36);
   g.moveTo(clipX(x-p),clipY(y));g.lineTo(clipX(x),clipY(y+p));g.lineTo(clipX(x+p),clipY(y));g.lineTo(clipX(x),clipY(y-p));g.close();g.fillColor=glaze('#cf9ef3',.92*(1-t*.6));g.fill();
   segment(g,x-p*.64,y,x,y+p*.68);segment(g,x,y+p*.68,x+p*.53,y+p*.16);alpha('#fff9db',2.3);return;
  }
 }
 private drawEvent(g:Graphics,item:FX,low:boolean){
  const e=item.event,t=clamp(item.age/item.life,0,1),ease=1-(1-t)*(1-t),x=e.x-HX,y=e.y-HY,
   xx=(e.tx??e.x)-HX,yy=(e.ty??e.y)-HY,dx=xx-x,dy=yy-y,kind=e.color&&kinds.includes(e.color)?e.color:'plain',
   [face,edge,light]=shades[kind],r=clamp(Number.isFinite(e.radius)?e.radius!:20,2,440),s=item.seed,angle=unit(s)*TAU;
  if(e.kind==='fusion'){this.drawFusion(g,e,t,angle,low);return;}
  if(e.kind==='portal'){
   const rr=Math.min(37,r)*(.24+.76*ease);
   for(let j=0;j<2;j++){const u=j?xx:x,v=j?yy:y,scl=j?.60+.40*ease:1.08-.28*ease;
    for(let k=0;k<3;k++){const a=k*TAU/3+t*(j?2:-2);arc(g,u,v,scl*rr,scl*rr*.82,a,a+1.49,low?7:11);}
    g.strokeColor=glaze(j?'#60c3cb':'#8e8cce',.86*(1-t));g.lineWidth=3.6*(1-t)+1;g.stroke();
   }const k=ease;mark(g,x+dx*k,y+dy*k,4.8*(1-t)+.9,'#d6fff8');return;
  }
  if(e.kind==='lock'){
   const u=clamp(r*.45,8,15),jig=e.open?0:Math.sin(t*Math.PI*4)*2.8*(1-t);
   const px=x+jig,v=y+t*(e.open?13:3);
   arc(g,px+(e.open?u*.41*ease:0),v+u*.18+(e.open?u*.55*ease:0),u*.54,u*.66,0,Math.PI,low?7:11);
   segment(g,px-u*.56,v+u*.18,px-u*.56,v-u*.66);segment(g,px-u*.56,v-u*.66,px+u*.56,v-u*.66);segment(g,px+u*.56,v-u*.66,px+u*.56,v+u*.18);
   g.strokeColor=glaze(edge,.95*(1-t*.72));g.lineWidth=3.6;g.stroke();
   if(e.open){mark(g,px+u,v+u,u*.38*(1-t)+.7,light);}return;
  }
  if(e.kind==='travel'){
   const style=lineSkins[this.skin],syrup=style.colors[Math.floor(t*5+unit(s)*3)%style.colors.length];
   const k=ease,toX=x+dx*k,toY=y+dy*k,from=Math.max(0,k-(low?.32:.45));
   g.moveTo(x+dx*from,y+dy*from);g.lineTo(toX,toY);stroke(g,style.rim,8*(1-t)+1.2);
   g.moveTo(x+dx*from,y+dy*from);g.lineTo(toX,toY);stroke(g,syrup,5.1*(1-t)+.8);
   disk(g,toX,toY,3.9*(1-t)+1,style.shine);
   if(!low){const u=from+(k-from)*.52;disk(g,x+dx*u,y+dy*u,1.8*(1-t)+.4,light);}
   return;
  }
  if(e.kind==='spark'){
   const n=low?4:7,len=Math.max(1,Math.hypot(dx,dy)),nx=-dy/len,ny=dx/len;
   const bolt=()=>{g.moveTo(x,y);for(let i=1;i<n;i++){const k=i/n,off=(i%2?1:-1)*Math.sin(k*Math.PI)*(low?4:9)*(1-t);
    g.lineTo(x+dx*k+nx*off,y+dy*k+ny*off);}g.lineTo(xx,yy);};
   bolt();stroke(g,edge,5.5*(1-t)+.8);bolt();stroke(g,cream,2.7*(1-t)+.55);return;
  }
  if(e.kind==='pull'){
   const len=Math.max(1,Math.hypot(dx,dy)),nx=-dy/len,ny=dx/len;
   for(const side of [-1,1]){g.moveTo(x,y);for(let i=1;i<8;i++){const k=i/8,off=Math.sin(Math.PI*k)*side*(low?4:8)*Math.sin(Math.PI*(1-t));
    g.lineTo(x+dx*k+nx*off,y+dy*k+ny*off);}g.lineTo(xx,yy);}
   stroke(g,edge,2.7*(1-t)+.8);const k=1-ease;disk(g,x+dx*k,y+dy*k,2.8*(1-t)+1.1,mint);return;
  }
  if(e.kind==='burst'){
   // A broken meniscus at the leading edge of the jam, never a fullscreen flash. Radius is the simulation's blast radius.
   const rr=Math.max(1,r*(.08+.92*ease)),n=low?3:5,sw=clamp(rr*.22,2,18)*(1-t*.75);
   // Thick broken sectors resemble spreading treacle. Only the real blast footprint
   // is filled: the center and large gaps stay transparent, so underlying candy remains readable.
   // Batch all sectors in a single transparent coat; bound density even on simultaneous blasts.
   for(let i=0;i<n;i++){
    const a=angle+i*TAU/n,span=TAU/n*(i%2?.79:.91),res=low?9:13;
    for(let j=0;j<=res;j++){const q=j/res,phi=a+span*q,rad=rr-(1-Math.sin(Math.PI*q))*.055*rr;
     const px=clipX(x+Math.cos(phi)*rad),py=clipY(y+Math.sin(phi)*rad);if(j===0){g.moveTo(px,py);}else{g.lineTo(px,py);}}
    for(let j=res;j>=0;j--){const q=j/res,phi=a+span*q,rad=rr-(1-Math.sin(Math.PI*q))*.055*rr-sw*(.38+.62*Math.sin(Math.PI*q));
     g.lineTo(clipX(x+Math.cos(phi)*Math.max(0,rad)),clipY(y+Math.sin(phi)*Math.max(0,rad)));}g.close();
   }
   g.fillColor=glaze(face,(this.fx.length>22?.54:.85)*(1-t*.72));g.fill();
   for(let i=0;i<n;i++){const a=angle+i*TAU/n;arc(g,x,y,rr,rr,a,a+TAU/n*.82,low?9:15);}
   stroke(g,edge,4.7*(1-t)+.8);
   if(!low){for(let i=0;i<n;i++){const a=angle+i*TAU/n;arc(g,x,y,rr*.96,rr*.96,a+.15,a+TAU/n*.57,9);}stroke(g,light,3.8*(1-t)+.6);}
   if(t<.42){
    const flash=Math.min(r*.28,27)*(1-t/.42);
    if(flash>1&&x-flash>=-HX&&x+flash<=HX&&y-flash>=-HY&&y+flash<=HY){
     trace(g,star(0,0,flash,7,.53),x,y,1);g.fillColor=glaze(light,.80*(1-t/.42));g.fill();
     if(!low&&flash>5){trace(g,star(0,0,flash*.63,5,.40),x,y,1);g.fillColor=col(cream);g.fill();}
    }
   }
   return;
  }
  if(e.kind==='freeze'){
   const rr=Math.min(66,r)*(.42+ease*.58),arms=6;for(let i=0;i<arms;i++){const a=i*TAU/arms+Math.PI/6,c=Math.cos(a),sn=Math.sin(a);
    g.moveTo(clipX(x+c*rr*.33),clipY(y+sn*rr*.33));g.lineTo(clipX(x+c*rr),clipY(y+sn*rr));
    if(!low){for(const side of [-1,1]){g.moveTo(clipX(x+c*rr*.64),clipY(y+sn*rr*.64));
     g.lineTo(clipX(x+c*rr*.73-side*sn*rr*.18),clipY(y+sn*rr*.73+side*c*rr*.18));}}}
   stroke(g,'#368da5',3.4*(1-t)+.65);return;
  }
  if(e.kind==='boost'){
   const dy1=ease*19,rx=8+9*ease;for(let i=0;i<2;i++){const h=i*8;
    g.moveTo(clipX(x-rx),clipY(y+dy1+h));g.lineTo(clipX(x),clipY(y+dy1+rx*.65+h));g.lineTo(clipX(x+rx),clipY(y+dy1+h));}
   stroke(g,edge,4.5*(1-t)+.9);if(!low){mark(g,x+rx+3,y+dy1+4,4*(1-t)+.5,light);}return;
  }
  if(e.kind==='hit'){
   const cnt=low?4:7;for(let i=0;i<cnt;i++){const a=angle+i*TAU/cnt,base=r*(.66+t*.33),tip=base+3+(1-t)*7;
    g.moveTo(clipX(x+Math.cos(a)*base),clipY(y+Math.sin(a)*base));g.lineTo(clipX(x+Math.cos(a)*tip),clipY(y+Math.sin(a)*tip));}
   stroke(g,edge,3.2*(1-t)+.7);return;
  }
  // Clear: glistening chunks of the actual candy or stained-glass shards fall from the real destroyed node, never an unrelated target.
  const count=low?4:7,hard=kind==='ice'||kind==='mirror'||kind==='pierce',wrapped=kind==='blue';
  for(let i=0;i<count;i++){const a=angle+(i+unit(s+i*101)*.45)*TAU/count,v=32+unit(s+i*73)*47;
   const qx=x+Math.cos(a)*ease*v,qy=y+Math.sin(a)*ease*v+16*Math.sin(t*Math.PI)-t*t*35;
   if(qx< -HX+13||qx>HX-13||qy< -HY+13||qy>HY-13){continue;}
   const rot=a+t*(i%2?2.8:-2.5),c=Math.cos(rot),sn=Math.sin(rot),size=(1-t*.73)*((i%3===0?10.5:6.6)+unit(s+i*39)*5);
   const local=(u:number,b:number)=>[qx+size*(c*u-sn*b),qy+size*(sn*u+c*b)];
   const shape=hard?[[-.3,-.8],[1,.1],[-.25,1]]:wrapped?[[-1,-.6],[.2,-.2],[1,.6],[-.2,.4]]:[[-.8,0],[-.3,-.52],[.58,-.4],[.78,.18],[0,.60]];
   const pt=local(shape[0][0],shape[0][1]);g.moveTo(pt[0],pt[1]);for(let j=1;j<shape.length;j++){const z=local(shape[j][0],shape[j][1]);g.lineTo(z[0],z[1]);}
   g.close();g.fillColor=col(kind==='plain'?(i%3===0?'#dc7661':i%3===1?'#ffd04f':'#ffad61'):(i%3===0?edge:i%3===1?face:light));g.fill();
   if(!low&&i%3===0&&t<.62){
    // A fold across a few large shards makes a foil plane readable at phone scale.
    const p0=local(-.42,0),p1=local(.18,.30),p2=local(.38,.21);g.moveTo(p0[0],p0[1]);g.lineTo(p1[0],p1[1]);g.lineTo(p2[0],p2[1]);
    stroke(g,cream,Math.max(1.2,size*.16));
   }
   if(i%4===1&&t<.67&&(!low||i===1)){
    mark(g,qx+size*.32,qy+size*.56,size*(.35+.22*Math.sin(t*TAU)),milk);
   }
  }
 }
}
