// Sugar-press print: paper, dark food ink, cut candy and a wet ribbon of icing.
// Graphics layers sit at the board center. Simulation and touch use bottom-left (0..600,0..720).
import {Color,Graphics} from 'cc';
import type {EnergyEvent,EnergyKind,EnergyPoint} from './EnergyTypes';
import type {EnergyWorld} from './EnergyWorld';

type XY=EnergyPoint;
type Glyph={points?:number[];circle?:[number,number,number];closed?:boolean};
type Coat={color:Color;paths:Glyph[];width:number};
type Stamp=Coat[];
type FX={event:EnergyEvent;age:number;life:number;seed:number};
const W=600,H=720,HX=300,HY=360,TAU=Math.PI*2;
const ink='#352941',cream='#fff9dc',wax='#fff7eb',mint='#57d6aa',turq='#35c3d2';
const kinds:EnergyKind[]=['red','blue','yellow','green','purple','rainbow','mirror','super','ice','pierce','plain'];
const shades:Record<EnergyKind,[string,string,string]>={
 red:['#fb5958','#a12d50','#ffb081'],blue:['#329ed9','#2e5298','#95eef5'],
 yellow:['#ffd449','#b96b26','#fff3a8'],green:['#70d68e','#277966','#cbf392'],
 purple:['#b97be2','#79469f','#ffc8ee'],rainbow:['#ffab81','#a54d79','#ffeead'],
 mirror:['#6fc7cd','#326783','#d5fff2'],super:['#ff8752','#b7414f','#ffe58a'],
 ice:['#99e3ef','#4a83af','#f3fff4'],pierce:['#fd80a0','#a44174','#ffdfb6'],
 plain:['#e8a463','#925d4b','#fff0b7']
};
const ribbons=['#f3656c','#ff9654','#ffcf50','#6bd39b','#45c7d5','#8b7cdb','#d979bd'];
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
function trace(g:Graphics,p:Glyph,px:number,py:number,s:number){
 if(p.circle){const [x,y,r]=p.circle;g.circle(px+x*s,py+y*s,Math.max(.01,r*s));return;}
 const a=p.points;if(!a||a.length<2){return;}g.moveTo(px+a[0]*s,py+a[1]*s);
 for(let i=2;i<a.length;i+=2){g.lineTo(px+a[i]*s,py+a[i+1]*s);}if(p.closed){g.close();}
}
function paint(g:Graphics,stamp:Stamp,x:number,y:number,s=1){
 for(const layer of stamp){for(const p of layer.paths){trace(g,p,x,y,s);}
  if(layer.width){g.strokeColor=layer.color;g.lineWidth=Math.max(.6,s*layer.width);g.stroke();}
  else{g.fillColor=layer.color;g.fill();}}
}
function disk(g:Graphics,x:number,y:number,r:number,c:string){g.fillColor=col(c);g.circle(x,y,r);g.fill();}
function stroke(g:Graphics,c:string,width:number){g.strokeColor=col(c);g.lineWidth=width;g.stroke();}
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
 fill(a,low?ink:edge,solid);if(!low){pen(a,ink,2.6,solid);}
 // Printed shadow is physically offset down from the sugar coat without a radial gradient.
 if(solid.circle){const [x,y,r]=solid.circle;fill(a,face,d(x-0.5,y+1.4,r*.89));}
 else if(solid.points){const pts=solid.points.map((p,i)=>p*.89+(i%2?1.5:-.35));fill(a,face,f(...pts));}
 if(garnish.length){fill(a,'#4c965c',...garnish);pen(a,ink,1.5,...garnish);}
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
 return a;
}
/** The collectible itself changes with the recipe. The gold foil seal is constant across the chapter. */
function morsel(index:number,low:boolean):Stamp{
 const a:Stamp=[];let shape:Glyph,color:string,edge:string,details:Glyph[],line:Glyph[]=[];
 switch(index){
 case 0:// an uneven crown of popped corn, buttery at the base
  shape=f(-15,-8,-17,-3,-15,3,-11,6,-12,10,-8,15,-3,16,1,13,5,17,11,15,13,10,12,7,16,6,19,2,17,-4,12,-7,10,-13,3,-16,-5,-15,-11,-12);
  color='#ffe5a3';edge='#e2a053';details=[f(-11,-3,-7,0,-4,-3,-1,-1,3,-5,5,-11,0,-12,-6,-10),f(7,9,10,8,10,4,7,4)];line=[w(-12,4,-9,6,-6,5),w(1,9,2,11,5,12)];break;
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
 fill(a,color,shape);pen(a,ink,2.4,shape);
 const flats=details.filter(q=>q.closed||q.circle),wires=details.filter(q=>!q.closed&&!q.circle);
 if(flats.length){fill(a,edge,...flats);}if(wires.length){pen(a,edge,2.2,...wires);}
 if(line.length&&!low){pen(a,'#fff5d5',1.9,...line);}
 return a;
}
const goalStamp:Stamp=[];
fill(goalStamp,ink,f(-9,2,-7,8,0,11,7,7,8,1,3,-3,2,-9,-2,-7,-6,-9,-5,-3));
fill(goalStamp,'#ffce39',f(-7,2,-5,6,0,8.5,5.4,5.5,6,1,2,-2,1,-5,-2,-4,-4,-5,-3,-1));
fill(goalStamp,ink,star(-.1,2.8,4.3,4,.37));
const glyphs=[0x3f,0x06,0x5b,0x4f,0x66,0x6d,0x7d,0x07,0x7f,0x6f];
const segs=[[-3,5,3,5],[3,5,3,0],[3,0,3,-5],[-3,-5,3,-5],[-3,0,-3,-5],[-3,5,-3,0],[-3,0,3,0]];
function digit(g:Graphics,num:number,x:number,y:number,size:number,color:string){
 const str=String(Math.max(0,num|0));for(let k=0;k<str.length;k++){const bits=glyphs[+str[k]],off=(k-(str.length-1)/2)*9*size;
  for(let i=0;i<7;i++){if(bits&(1<<i)){const [x1,y1,x2,y2]=segs[i];g.moveTo(x+off+x1*size,y+y1*size);g.lineTo(x+off+x2*size,y+y2*size);}}}
 stroke(g,color,Math.max(1.5,size*2));
}
function sheet(index:number,low:boolean):Stamp{
 const a:Stamp=[],p=papers[index],film=p[1],deco=p[2],band=p[3];
 fill(a,ink,rect(-300,-360,600,720,22));fill(a,band,rect(-296,-355,592,711,19));
 fill(a,film,rect(-288,-348,576,697,14));fill(a,p[0],rect(-284,-343,568,688,10));
 // Registration marks and a short proof-strip evoke printed candy labels, not a battlefield.
 pen(a,film,2,w(-271,310,-271,331,-248,331),w(249,331,270,331,270,311),
  w(-271,-314,-271,-331,-248,-331),w(247,-331,270,-331,270,-310));
 for(let i=0;i<5;i++){fill(a,ribbons[(index+i)%ribbons.length],rect(-48+i*20,-339,17,4,1));}
 const ticks:Glyph[]=[],grain:Glyph[]=[];
 for(let i=0;i<9;i++){ticks.push(w(-286,-270+66*i,-281,-270+66*i),w(280,-270+66*i,285,-270+66*i));}
 pen(a,film,1.5,...ticks);
 if(!low){
  // Quiet halftone triangles only in margins; print never masquerades as collectible pieces.
  for(const side of [-1,1]){for(let row=0;row<4;row++){for(let j=0;j<4-row;j++){grain.push(d(side*(265-j*8),side*(322-row*8),1.4+row*.1));}}}
  fill(a,deco,...grain);const crumbs:Glyph[]=[];
  for(let i=0;i<24;i++){const x=((i*177+43+index*55)%494)-247,y=((i*i*23+i*51+index*29)%570)-285;crumbs.push(w(x,y,x+3,y+1));}
  pen(a,deco,1.1,...crumbs);
 }
 // Two-color baker's registration target, deliberately small and anchored outside the play surface.
 fill(a,ink,d(0,354,1.7));return a;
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

// Transfer ink is laid in overlapping pieces of colored ribbon. Resample by length, not input rate.
function ribbon(g:Graphics,points:readonly XY[],age:number,low:boolean,ox=0,oy=0){
 if(!points.length){return;}
 const clean:XY[]=[],a=points.filter(finite);if(!a.length){return;}
 // Preserve corners for normal gestures; bounded fallback for untrusted/synthetic high-density input.
 const stride=Math.max(1,Math.ceil((a.length-1)/240));
 for(let i=0;i<a.length;i+=stride){clean.push({x:a[i].x+ox,y:a[i].y+oy});}
 const end=a[a.length-1];if(clean[clean.length-1].x!==end.x+ox||clean[clean.length-1].y!==end.y+oy){clean.push({x:end.x+ox,y:end.y+oy});}
 if(clean.length===1){disk(g,clean[0].x,clean[0].y,5.8,ink);disk(g,clean[0].x,clean[0].y,3.7,cream);return;}
 const lines=(yy:number)=>{g.moveTo(clean[0].x,clean[0].y+yy);
  for(let i=1;i<clean.length;i++){g.lineTo(clean[i].x,clean[i].y+yy);}};
 lines(-1.1);stroke(g,ink,low?11.5:14.5);lines(0);stroke(g,'#fa7c74',low?8:10.5);
 const span=low?46:34,inkPaths: number[][]=ribbons.map(()=>[]),sparkles:XY[]=[],travel=(age*17)%span;let run=0;
 for(let i=1;i<clean.length;i++){
  const p=clean[i-1],q=clean[i],dx=q.x-p.x,dy=q.y-p.y,len=Math.hypot(dx,dy);if(len<.01){continue;}
  // Interpolated color joins, stable when a finger pauses over a core.
  let at=0;while(at<len-.001){
   const mark=Math.floor((run+at+.001)/span),next=Math.min(len,(mark+1)*span-run);
   if(next<=at+.0001){break;}const b=inkPaths[mark%ribbons.length];
   b.push(p.x+dx*at/len,p.y+dy*at/len,p.x+dx*next/len,p.y+dy*next/len);
   at=next;
  }
  if(!low&&sparkles.length<24){const j=Math.ceil((run-travel)/span)*span+travel-run;if(j>=0&&j<len){sparkles.push({x:p.x+dx*j/len,y:p.y+dy*j/len});}}
  run+=len;
 }
 for(let k=0;k<inkPaths.length;k++){const b=inkPaths[k];if(!b.length){continue;}for(let i=0;i<b.length;i+=4){g.moveTo(b[i],b[i+1]);g.lineTo(b[i+2],b[i+3]);}stroke(g,ribbons[k],low?8:10.5);}
 if(sparkles.length){g.fillColor=col(cream);for(const q of sparkles){g.circle(q.x-.5,q.y+.8,2.1);}g.fill();}
 const hand=clean[clean.length-1];disk(g,hand.x,hand.y,7,ink);disk(g,hand.x,hand.y,4.8,cream);
}
function clipX(x:number){return clamp(x,-HX+2,HX-2);}
function clipY(y:number){return clamp(y,-HY+2,HY-2);}
function mark(g:Graphics,x:number,y:number,r:number,color:string,arms=4){
 trace(g,star(0,0,r,arms),clipX(x),clipY(y),1);g.fillColor=col(color);g.fill();
}
function seed(n:string){let h=2166136261;for(let i=0;i<n.length;i++){h=Math.imul(h^n.charCodeAt(i),16777619);}return h>>>0;}
function unit(a:number){return (Math.imul(a^(a>>>16),0x45d9f3b)>>>0)/4294967296;}
function arc(g:Graphics,x:number,y:number,rx:number,ry:number,start:number,end:number,n:number){
 // Skip portions outside the print sheet; an edge explosion doesn't paint a line across the HUD.
 let penDown=false;for(let i=0;i<=n;i++){const t=start+(end-start)*i/n,xx=x+rx*Math.cos(t),yy=y+ry*Math.sin(t);
  if(xx< -HX+3||xx>HX-3||yy< -HY+3||yy>HY-3){penDown=false;continue;}
  if(!penDown){g.moveTo(xx,yy);penDown=true;}else{g.lineTo(xx,yy);}}
}
const lifetime:Record<EnergyEvent['kind'],number>={travel:.24,hit:.22,burst:.54,pull:.39,spark:.29,freeze:.60,boost:.46,clear:.69};

/** No event is inferred from proximity: only delivered simulation events may create a mark. */
export class EnergyView{
 private clock=0;
 private readonly bodies=new Map<string,Stamp>();
 private readonly sheets=new Map<string,Stamp>();
 private readonly sweets=new Map<string,Stamp>();
 private readonly fx:FX[]=[];
 private readonly hits=new Map<string,number>();
 private n=0;
 constructor(private readonly lowQuality:()=>boolean=()=>false){}
 private stamp(kind:EnergyKind,low:boolean){
  const key=kind+(low?'1':'0');let a=this.bodies.get(key);
  if(!a){a=candy(kind,low);this.bodies.set(key,a);}return a;
 }
 clear(){this.clock=0;this.fx.length=0;this.hits.clear();this.n=0;}
 /** Actual scene graph callbacks may pause; never accumulate peak FX capacity during a pause. */
 update(dt:number){
  const step=clamp(Number.isFinite(dt)?dt:0,0,.25);this.clock+=step;
  for(let i=this.fx.length-1;i>=0;i--){const item=this.fx[i];item.age+=step;if(item.age>=item.life){this.fx.splice(i,1);}}
  for(const [id,t] of this.hits){if(t<=this.clock){this.hits.delete(id);}}
 }
 emit(events:readonly EnergyEvent[]){
  const limit=this.lowQuality()?28:48;
  for(const e of events){
   if(!e||!finite(e)||!Object.prototype.hasOwnProperty.call(lifetime,e.kind)){continue;}
   if((e.tx!==undefined&&!Number.isFinite(e.tx))||(e.ty!==undefined&&!Number.isFinite(e.ty))){continue;}
   if(this.fx.length>=limit){this.fx.shift();}
   this.fx.push({event:{...e},age:0,life:lifetime[e.kind],seed:seed((e.id||e.kind)+':'+this.n++)});
   if(e.kind==='hit'&&e.id){if(this.hits.size>=limit&&!this.hits.has(e.id)){this.hits.delete(this.hits.keys().next().value as string);}
    this.hits.set(e.id,this.clock+.14);}
  }
 }
 /** Clears its own layer and translates bottom-left world geometry to the centered board. */
 draw(g:Graphics,world:EnergyWorld,path:readonly XY[]=[],previewIds:readonly string[]=[]){
  g.clear();const low=this.lowQuality(),idx=clamp((world.level.id||1)-1,0,9),key=idx+':'+low;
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
  // Cast shadows are printed as a single pass; position always tracks the actual live core.
  let shadows=0;for(const n of world.nodes){if(!n.active||!finite(n)){continue;}const rr=n.radius;
   trace(g,f(-.85,-.27,-.5,-.47,.37,-.46,.85,-.27,.46,-.05,-.4,-.02),n.x-HX+1.5,n.y-HY-rr*.7,rr);shadows++;}
  if(shadows){g.fillColor=col(papers[idx][1]);g.fill();}
  ribbon(g,path,this.clock,low,-HX,-HY);
  const foil:{x:number;y:number;s:number}[]=[];
  for(const n of world.nodes){
   if(!n.active||!finite(n)||!kinds.includes(n.kind)){continue;}
   const x=n.x-HX,y=n.y-HY,r=clamp(n.radius,5,60),left=this.hits.get(n.id);
   const squash=left&&left>this.clock?1+.13*Math.sin((left-this.clock)/.14*Math.PI):1;
   let art:Stamp;if(n.kind==='plain'&&n.goal){let sw=this.sweets.get(key);if(!sw){sw=morsel(idx,low);this.sweets.set(key,sw);}art=sw;}else{art=this.stamp(n.kind,low);}
   paint(g,art,x,y,r/20*squash);
   if(n.goal){const dx=x+r*.68,dy=y+r*.68,size=clamp(r/21,.78,1.20);
    if(low){foil.push({x:dx,y:dy,s:size});}else{paint(g,goalStamp,dx,dy,size);}}
   if(n.maxHp>1){
    const count=Math.min(n.maxHp,5),pw=clamp(r*.31,4,7),gap=1.6,span=count*pw+(count-1)*gap,h=4.4;
    g.fillColor=col(ink);g.roundRect(x-span/2-2,y-r-7,span+4,h+3,2);g.fill();
    for(let j=0;j<count;j++){g.fillColor=col(j<Math.ceil(n.hp/n.maxHp*count)?'#ffc84e':'#746776');g.rect(x-span/2+j*(pw+gap),y-r-5.5,pw,h);g.fill();}
   }
  }
  // On modest devices all foil seals share three ink passes instead of three per target.
  if(foil.length){for(const coat of goalStamp){for(const q of foil){for(const p of coat.paths){trace(g,p,q.x,q.y,q.s);}}g.fillColor=coat.color;g.fill();}}
  // Ordinal badges make trigger order readable even if the gesture crosses its own ink.
  for(let i=0;i<Math.min(24,previewIds.length);i++){const n=world.nodes.find(q=>q.id===previewIds[i]&&q.active);if(!n){continue;}
   const x=n.x-HX,y=n.y-HY,r=n.radius+5;
   for(let j=0;j<3;j++){const a=this.clock*1.3+TAU*j/3;arc(g,x,y,r,r,a,a+.96,6);}stroke(g,ink,2.8);
   const xx=clamp(x-n.radius*.8,-HX+14,HX-14),yy=clamp(y+n.radius*.74,-HY+15,HY-15),rr=i<9?10.6:12.5;
   disk(g,xx,yy,rr+1.6,ink);disk(g,xx,yy,rr,'#fff0ae');digit(g,i+1,xx,yy,1.35,ink);
  }
 }
 /** Small hero plate: a single ribbon through fruit, taffy and a gold foil goal. No launcher imagery. */
 drawIdentity(g:Graphics){
  g.clear();const lo=this.lowQuality();
  const art:Stamp=[];fill(art,'#e3bc91',rect(-144,-62,287,122,14));
  fill(art,ink,rect(-144,-58,287,123,16));fill(art,'#f6daa4',rect(-141,-55,281,117,14));
  fill(art,'#fff1cf',rect(-136,-50,271,107,12));
  for(let i=0;i<5;i++){fill(art,ribbons[i],rect(-116+i*9,43,7,4,1));}
  fill(art,'#efcb9f',star(118,32,6),d(104,41,2),star(-99,-33,4));paint(g,art,0,0);
  const p=[{x:-129,y:-16},{x:-105,y:-8},{x:-89,y:4},{x:-71,y:17},{x:-56,y:20},{x:-42,y:10},{x:-34,y:-3},{x:-17,y:-14},{x:1,y:-16},{x:22,y:-7},{x:45,y:11},{x:66,y:20},{x:86,y:18},{x:106,y:7},{x:123,y:-3}];
  ribbon(g,p,this.clock,lo);paint(g,this.stamp('red',lo),-76,15,1.03);paint(g,this.stamp('blue',lo),0,-16,.97);paint(g,this.stamp('super',lo),77,20,.92);
  paint(g,goalStamp,91,30,.77);mark(g,45,-29,5.5,'#f6a33b');mark(g,-34,32,5,'#e590a4');
 }
 drawEffects(g:Graphics){
  g.clear();const low=this.lowQuality();
  for(const item of this.fx){this.drawEvent(g,item,low);}
 }
 private drawEvent(g:Graphics,item:FX,low:boolean){
  const e=item.event,t=clamp(item.age/item.life,0,1),ease=1-(1-t)*(1-t),x=e.x-HX,y=e.y-HY,
   xx=(e.tx??e.x)-HX,yy=(e.ty??e.y)-HY,dx=xx-x,dy=yy-y,kind=e.color&&kinds.includes(e.color)?e.color:'plain',
   [face,edge,light]=shades[kind],r=clamp(Number.isFinite(e.radius)?e.radius!:20,2,440),s=item.seed,angle=unit(s)*TAU;
  if(e.kind==='travel'){
   const k=ease,toX=x+dx*k,toY=y+dy*k,from=Math.max(0,k-(low?.32:.45));
   g.moveTo(x+dx*from,y+dy*from);g.lineTo(toX,toY);stroke(g,edge,8*(1-t)+1.2);
   g.moveTo(x+dx*from,y+dy*from);g.lineTo(toX,toY);stroke(g,face,4*(1-t)+.7);
   disk(g,toX,toY,3.9*(1-t)+1,cream);return;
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
   // An interrupted hand-printed scallop, not a fullscreen flash. Radius is the simulation's blast radius.
   const rr=Math.max(1,r*(.08+.92*ease)),n=low?3:5,sw=clamp(rr*.22,2,18)*(1-t*.75);
   // Thick broken sectors resemble a screen-printed splash of jam. Only the real blast footprint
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
  // Clear: foil scraps or ice shards fall from the real destroyed node, never an unrelated target.
  const count=low?4:7,hard=kind==='ice'||kind==='mirror'||kind==='pierce',wrapped=kind==='blue';
  for(let i=0;i<count;i++){const a=angle+(i+unit(s+i*101)*.45)*TAU/count,v=28+unit(s+i*73)*45;
   const qx=x+Math.cos(a)*ease*v,qy=y+Math.sin(a)*ease*v+16*Math.sin(t*Math.PI)-t*t*35;
   if(qx< -HX+13||qx>HX-13||qy< -HY+13||qy>HY-13){continue;}
   const rot=a+t*(i%2?2.8:-2.5),c=Math.cos(rot),sn=Math.sin(rot),size=(1-t*.73)*((i%3===0?8:5.5)+unit(s+i*39)*5);
   const local=(u:number,b:number)=>[qx+size*(c*u-sn*b),qy+size*(sn*u+c*b)];
   const shape=hard?[[-.3,-.8],[1,.1],[-.25,1]]:wrapped?[[-1,-.6],[.2,-.2],[1,.6],[-.2,.4]]:[[-.8,0],[-.3,-.52],[.58,-.4],[.78,.18],[0,.60]];
   const pt=local(shape[0][0],shape[0][1]);g.moveTo(pt[0],pt[1]);for(let j=1;j<shape.length;j++){const z=local(shape[j][0],shape[j][1]);g.lineTo(z[0],z[1]);}
   g.close();g.fillColor=col(kind==='plain'?(i%3===0?'#dc7661':i%3===1?'#ffd04f':'#ffad61'):(i%3===0?edge:i%3===1?face:light));g.fill();
   if(!low&&i%3===0&&t<.62){
    // A fold across a few large shards makes a foil plane readable at phone scale.
    const p0=local(-.42,0),p1=local(.18,.30),p2=local(.38,.21);g.moveTo(p0[0],p0[1]);g.lineTo(p1[0],p1[1]);g.lineTo(p2[0],p2[1]);
    stroke(g,cream,Math.max(1.2,size*.16));
   }
  }
 }
}
