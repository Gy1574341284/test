import { Color, Graphics } from 'cc';
import type { Material, PieceKind, TowerImpact, TowerLevel, TowerPiece, TowerPose } from './TowerTypes';

// A toy maker's paint box. All sprites are tiny local-space ink, paint and foil paths.
// Art is prepared once per piece, never attached as an extra scene node or collider.
type XY = {x:number;y:number};
type InkPath = {points?:number[]; circle?:[number,number,number]; closed?:boolean};
type Paint = {color:Color;paths:InkPath[];width:number};
type Art = Paint[];
type Swatch = {rim:string;edge:string;face:string;light:string;mark:string};
type Sprite = {normal:Art;low:Art;cracks:Art;flash:Art;shadow:InkPath;initial:TowerPiece;seed:number};
type Chip = {x:number;y:number;vx:number;vy:number;spin:number;angle:number;floor:number;life:number;settled:boolean;sprite:Art};
const tones = new Map<string,Color>();
const rad=Math.PI/180, paper='#fff7db', cream='#fff0b9', plum='#482f43', flag='#df493e', gold='#ffc853';
const tokenInk:Record<TowerPiece['color'],string>={'橙':'#f77a43','黄':'#ffd45f','绿':'#45c598','紫':'#af83df','蓝':'#54afe0'};
const wood:Swatch={rim:'#795039',edge:'#b96b40',face:'#eeaa5d',light:'#ffd991',mark:'#aa653d'};
const glass:Swatch={rim:'#277f83',edge:'#48afa8',face:'#96e4d2',light:'#f4ffe8',mark:'#45a8a5'};
const ice:Swatch={rim:'#6076a4',edge:'#82a9d0',face:'#c5dfef',light:'#fff6ea',mark:'#7697c8'};
const brickPalettes:Swatch[]=[
 {rim:'#914b46',edge:'#b95a4b',face:'#ef835e',light:'#ffbe88',mark:'#a75546'},
 {rim:'#874a60',edge:'#ad586d',face:'#e98991',light:'#ffc5b7',mark:'#a15c69'},
 {rim:'#9e603b',edge:'#cc8250',face:'#f8b96b',light:'#ffdb97',mark:'#bc7a4f'}
];
const tinPalettes:Swatch[]=[
 {rim:'#325f69',edge:'#498c91',face:'#77b7b1',light:'#cbe8ca',mark:'#528b8a'},
 {rim:'#4b517b',edge:'#696d9f',face:'#9a9cc6',light:'#d7d4e7',mark:'#6c7195'},
 {rim:'#425c80',edge:'#58799b',face:'#83aac5',light:'#cadfe3',mark:'#5d819e'}
];
const keys:TowerPiece['color'][]=['橙','黄','绿','紫','蓝'];
function ink(hex:string){let c=tones.get(hex);if(!c){const s=hex.slice(1);c=new Color(parseInt(s.slice(0,2),16),parseInt(s.slice(2,4),16),parseInt(s.slice(4,6),16),s.length===8?parseInt(s.slice(6),16):255);tones.set(hex,c);}return c;}
function hash(text:string){let h=2166136261;for(let i=0;i<text.length;i++){h=Math.imul(h^text.charCodeAt(i),16777619);}return h>>>0;}
function clamp(v:number,a:number,b:number){return Math.max(a,Math.min(v,b));}
function poly(...points:number[]):InkPath{return {points,closed:true};}
function wire(...points:number[]):InkPath{return {points};}
function disk(x:number,y:number,r:number):InkPath{return {circle:[x,y,Math.max(.15,r)]};}
function fill(a:Art,c:string,...paths:InkPath[]){a.push({color:ink(c),paths,width:0});}
function pen(a:Art,c:string,w:number,...paths:InkPath[]){a.push({color:ink(c),paths,width:w});}
function rect(x:number,y:number,w:number,h:number,cut=0):InkPath{
 const c=Math.min(Math.max(0,cut),Math.abs(w)/2,Math.abs(h)/2);
 return c?poly(x+c,y,x+w-c,y,x+w,y+c,x+w,y+h-c,x+w-c,y+h,x+c,y+h,x,y+h-c,x,y+c):poly(x,y,x+w,y,x+w,y+h,x,y+h,x,y);
}
function star(x:number,y:number,r:number,arms=5,inner=.49):InkPath{
 const p:number[]=[];for(let i=0;i<arms*2;i++){const k=Math.PI/2+i*Math.PI/arms,rr=i%2?r*inner:r;p.push(x+Math.cos(k)*rr,y+Math.sin(k)*rr);}return poly(...p);
}
function ellipse(x:number,y:number,rx:number,ry:number,n=16){const p:number[]=[];for(let i=0;i<n;i++){const t=i*Math.PI*2/n;p.push(x+Math.cos(t)*rx,y+Math.sin(t)*ry);}return poly(...p);}
function beamLine(p:TowerPiece,uv:number[],close=false):InkPath{
 // v runs across a plank and u along it, irrespective of which way the carpenter fitted it.
 const horizontal=p.w>=p.h,u=Math.max(p.w,p.h)*.5,v=Math.min(p.w,p.h)*.5,pts:number[]=[];
 for(let i=0;i<uv.length;i+=2){const x=uv[i]*u,y=uv[i+1]*v;pts.push(horizontal?x:-y,horizontal?y:x);}
 return close?poly(...pts):wire(...pts);
}
function beamBolt(p:TowerPiece,u:number,v:number,r:number):InkPath{
 const h=p.w>=p.h,a=Math.max(p.w,p.h)*.5*u,b=Math.min(p.w,p.h)*.5*v;return disk(h?a:-b,h?b:a,r);
}
function pathOn(g:Graphics,p:InkPath,x:number,y:number,co:number,si:number){
 if(p.circle){const [a,b,r]=p.circle;g.circle(x+a*co-b*si,y+a*si+b*co,r);return;}
 const v=p.points!;g.moveTo(x+v[0]*co-v[1]*si,y+v[0]*si+v[1]*co);
 for(let i=2;i<v.length;i+=2){g.lineTo(x+v[i]*co-v[i+1]*si,y+v[i]*si+v[i+1]*co);}if(p.closed){g.close();}
}
function stamp(g:Graphics,art:Art,x=0,y=0,co=1,si=0){
 for(const layer of art){
  for(const p of layer.paths){pathOn(g,p,x,y,co,si);}
  if(layer.width){g.strokeColor=layer.color;g.lineWidth=layer.width;g.stroke();}else{g.fillColor=layer.color;g.fill();}
 }
}
function palette(p:TowerPiece,seed:number):Swatch{
 if(p.material==='wood'){return wood;}if(p.material==='glass'){return glass;}if(p.material==='ice'){return ice;}
 const i=keys.indexOf(p.color);return p.material==='brick'?brickPalettes[(i%3+3)%3]:tinPalettes[(i+Math.floor(seed%2))%3];
}
/** Materials read from silhouette and marks in grayscale, not just from their paint colors. */
function body(p:TowerPiece,s:Swatch,n:number,low:boolean):Art {
 const a:Art=[],w=p.w,h=p.h,l=-w*.5,b=-h*.5,r=w*.5,t=h*.5,m=Math.min(w,h),d=clamp(m*.10,1,3.2),cut=clamp(m*.17,1,6.5);
 if(p.material==='glass'&&p.kind!=='foundation'){
  // An actual translucent pane (never backed by an opaque rectangle). Eight tiny bevels
  // make an even frame without depending on the fill-rule in a particular Graphics backend.
  const outer=rect(l,b,w,h,cut),inner=rect(l+1.85,b+1.85,w-3.7,h-3.7,Math.max(.5,cut-1));
  fill(a,'#75e1cead',outer);
  const o=outer.points!,k=inner.points!,frame:InkPath[]=[];
  for(let i=0;i<8;i++){const j=(i+1)%8;frame.push(poly(o[i*2],o[i*2+1],o[2*j],o[2*j+1],k[2*j],k[2*j+1],k[i*2],k[i*2+1]));}
  fill(a,s.rim,...frame);fill(a,s.edge,poly(l+2.7,b+cut,l+cut+1,b+1.9,r-cut-1,b+1.9,r-2.1,b+cut,r-cut-2,b+d+2.2,l+cut+1,b+d+2.2));
 }else{
  fill(a,s.rim,rect(l,b,w,h,cut));
  fill(a,s.edge,rect(l+1.1,b+1.25,w-2.2,h-2.5,Math.max(1,cut-1)));
  fill(a,s.face,rect(l+1.55,b+1.3+d,w-3.1,h-3.15-d,Math.max(1,cut-1)));
 }
 if(p.kind==='foundation'){
  // Waxed plywood display rail: buried edge, endgrain stripe, counter-sunk brass screw heads.
  pen(a,s.light,1.45,wire(l+cut,t-2.7,r-cut,t-2.7));
  if(!low&&w>44){pen(a,s.mark,1.2,wire(l+6,b+4.5,r-6,b+4.5));}
  const pins=[disk(l+cut+2,0,1.8),disk(r-cut-2,0,1.8)];
  fill(a,'#826746',...pins);return a;
 }
 const baseLine=(u:number[])=>beamLine(p,u);
 if(p.material==='wood'){
  // Knots and two tapering ink strokes: broad boards look sawn, narrow props like dowels.
  const grain=n%2?.33:-.27;
  if(!low){
   pen(a,s.mark,1.25,baseLine([-.76,grain,-.48,grain+.12,-.12,grain-.07,.17,grain-.11,.43,grain+.03,.68,grain-.02]),
     baseLine([-.6,-.49,-.34,-.42,-.15,-.44]),baseLine([.37,-.44,.58,-.35,.75,-.38]));
   if(m>=24){pen(a,s.mark,1.1,beamLine(p,[-.63,.06,-.50,.16,-.36,.07,-.48,-.01,-.63,.06]));}
  } else {pen(a,s.mark,1.2,baseLine([-.68,.28,-.35,.36,.19,.23,.53,.3]));}
  pen(a,s.light,1.45,baseLine([-.78,.70,-.50,.75,.34,.69,.74,.74]));
  fill(a,'#715249',beamBolt(p,-.78,-.05,clamp(m*.065,1,2.1)),beamBolt(p,.78,.08,clamp(m*.065,1,2.1)));
 }else if(p.material==='glass'){
  // Inlaid sea-glass between teal edges, broad irregular reflections rather than generic bloom.
  fill(a,'#edffefd9',beamLine(p,[-.77,-.58,-.59,-.58,-.30,.68,-.52,.68],true));
  if(!low){fill(a,'#c8f3de',beamLine(p,[.15,-.66,.22,-.66,.53,.68,.44,.68],true));pen(a,s.mark,1.2,baseLine([-.8,-.62,.68,-.62,.8,-.44]));}
  pen(a,'#eaffed',1.45,baseLine([-.72,.70,.65,.70]));
 }else if(p.material==='ice'){
  fill(a,'#a7bddd',poly(l+3,b+d+3,l+w*.43,b+d+2,l+w*.62,b+h*.3,l+w*.37,b+h*.28));
  const u=m*.16,xx=p.w*.12,yy=p.h*.04;
  pen(a,'#f8fbf3',1.65,wire(xx-u,yy,xx+u,yy),wire(xx-u*.5,yy-u*.86,xx+u*.5,yy+u*.86),wire(xx-u*.5,yy+u*.86,xx+u*.5,yy-u*.86));
  if(!low){pen(a,s.mark,1.15,baseLine([-.8,-.08,-.56,.02,-.46,.26]),baseLine([-.56,.02,-.40,-.05]));}
  pen(a,s.light,1.55,wire(l+cut,t-2.8,l+w*.53,t-2.8,l+w*.57,t-4.0));
 }else if(p.material==='brick'){
  const seams:InkPath[]=[],rows=m>=28?2:1,cols=clamp(Math.floor(Math.max(w,h)/23),2,5);
  if(rows===2){seams.push(baseLine([-.88,.03,.88,.03]));}
  for(let i=1;i<cols;i++){const u=-.92+1.84*i/cols;seams.push(baseLine([u,.04,u,.70]));if(!low&&rows===2){seams.push(baseLine([u-.8/cols,-.59,u-.8/cols,.01]));}}
  pen(a,'#ffe0af',clamp(m*.055,1,2),...seams);
  if(!low){pen(a,s.light,1.35,baseLine([-.75,.68,-.42,.68]),baseLine([.32,.69,.68,.69]));}
 }else{
  // Pressed tin: inset crease, folded lip and paired domed rivets.
  pen(a,s.light,1.45,baseLine([-.78,.62,.74,.62]));
  if(!low){pen(a,s.mark,1.1,baseLine([-.58,-.36,-.46,-.46,.48,-.46,.60,-.34]));}
  const rr=clamp(m*.12,1.4,3.3);
  fill(a,s.rim,beamBolt(p,-.72,.01,rr),beamBolt(p,.72,.01,rr));
  fill(a,'#f8edcc',beamBolt(p,-.72,.07,rr*.54),beamBolt(p,.72,.07,rr*.54));
 }
 return a;
}
/** Inlaid marks: the cream star means objective; other shapes describe what the part does. */
function badge(p:TowerPiece,low:boolean):Art{
 const a:Art=[],w=p.w*.5,h=p.h*.5,m=Math.min(w,h),q=Math.max(2,m*.82);
 if(p.kind==='support'){
  const wrap=beamLine(p,[-.40,-.77,-.14,-.77,.28,.78,.04,.78],true);
  fill(a,'#e65a3f',wrap);
  if(!low){pen(a,cream,1.1,beamLine(p,[-.32,-.68,.08,.68]));}
 } else if(p.kind==='bomb'){
  // A striped, colorful party popper dial. The bow and lightning bolt signal a chain reaction.
  fill(a,'#ac424b',disk(0,.3,q));fill(a,'#f26855',disk(-.1,1.0,q*.77));
  fill(a,paper,poly(-q*.05,q*.87,-q*.48,-q*.02,-q*.07,-q*.03,-q*.19,-q*.79,q*.49,q*.19,q*.06,q*.18));
  if(!low){pen(a,cream,1.4,wire(-q*.9,q*.86,-q*1.05,q*1.04),wire(q*.9,q*.77,q*1.12,q*.94));}
 } else if(p.kind==='reflector'){
  // The face points the way, even on a banked board: the mark rotates with the actual reflector.
  fill(a,'#326887',beamLine(p,[-.67,-.64,.65,-.64,.77,.55,-.46,.55],true));
  pen(a,'#d0fff0',2,beamLine(p,[-.52,-.28,-.19,.29,.12,-.25,.47,.28]));
  fill(a,'#fff2b8',beamLine(p,[.52,.47,.26,.38,.50,.07],true));
 } else if(p.kind==='spring'){
  const rails=[beamLine(p,[-.72,-.59,-.72,.62]),beamLine(p,[.72,-.59,.72,.62])];
  pen(a,'#cc5e58',3,...rails);pen(a,'#fff6c9',2.35,beamLine(p,[-.67,0,-.51,-.4,-.32,.45,-.14,-.43,.05,.43,.24,-.43,.43,.43,.61,-.22,.70,0]));
 } else if(p.kind==='magnet'){
  const r=q*.76;
  pen(a,'#75446b',Math.max(2.7,q*.31),wire(-r*.66,r*.66,-r*.66,-r*.30,-r*.38,-r*.65,r*.38,-r*.65,r*.66,-r*.30,r*.66,r*.66));
  pen(a,'#f56878',Math.max(2,q*.24),wire(-r*.66,r*.66,-r*.66,-r*.27,-r*.36,-r*.58,r*.35,-r*.58,r*.66,-r*.27,r*.66,r*.66));
  pen(a,cream,Math.max(1.7,q*.26),wire(-r*.66,r*.35,-r*.66,r*.68),wire(r*.66,r*.35,r*.66,r*.68));
 } else if(p.kind==='weight'){
  fill(a,'#354e65',poly(-q*.85,-q*.57,q*.85,-q*.57,q*.6,q*.52,-q*.6,q*.52));pen(a,paper,1.65,wire(-q*.34,-q*.07,0,-q*.32,q*.34,-q*.07));
 }
 if(p.goal || p.kind==='core'){
  // Enamel shooting-star award: large on cores, corner label on special marked pieces.
  const main=p.kind==='core'||p.kind==='block',off=!main&&p.kind!=='foundation';
  const r=off?Math.max(2.7,Math.min(6,m*.34)):clamp(m*.78,3.5,15),x=off?w-r-2:0,y=off?h-r-1.4:0;
  if(main&&p.kind==='core'){
   fill(a,'#b34c4f',rect(-w*.67,-h*.64,w*1.34,h*1.28,clamp(m*.24,2,6)));
   if(!low){pen(a,'#ffe6af',1.1,wire(-w*.56,h*.48,-w*.21,h*.48),wire(w*.23,-h*.47,w*.56,-h*.47));}
  }
  fill(a,'#965436',disk(x,y-.9,r));fill(a,gold,disk(x,y,r*.92));fill(a,'#c25245',disk(x,y,r*.69));fill(a,paper,star(x,y+.3,r*.62,5,.45));
 }
 return a;
}

const sceneKeys=['parade','garden','river','bakery','post','ice','vault','arcade','clock','carnival'] as const;
type Setting=typeof sceneKeys[number];
type ScenePaint=[string,string,string,string,string,string];
// sky, backing paper, far hills, near hills, landscape detail, sunshine/foil
const sets:Record<Setting,ScenePaint>={
 parade:['#ffe6ba','#f7d39d','#efbd91','#e8ba82','#d8a07c','#ffbb55'],
 garden:['#e1eed1','#d6e7c4','#b8d5ac','#b1cfa2','#89b49a','#ffcd68'],
 river:['#dcefed','#c9e7de','#aed1ca','#aacbd0','#86b6bd','#ffce82'],
 bakery:['#ffe3ca','#f6d6c0','#edc1b4','#e7bea7','#d09d92','#ffbd70'],
 post:['#fbe2ce','#f5dac6','#e3c5af','#d9ba9f','#bd9b8a','#ffc674'],
 ice:['#e4eff5','#d8e7ef','#b7d1e1','#b5c4df','#99b4d1','#ffd190'],
 vault:['#eae8cc','#dddcc2','#c9c7ad','#c0c1aa','#a4ad9b','#efca77'],
 arcade:['#eee5f0','#e3d8ed','#cdbfda','#cabdd8','#b19dbc','#ffc184'],
 clock:['#dfe8f3','#d7e0ee','#c3cddd','#b9bfd9','#9caac7','#f9ca8d'],
 carnival:['#ffe4be','#f8d6b3','#edbaa7','#e8c09a','#d59e8c','#ffc15c']
};
function cloud(a:Art,x:number,y:number,s:number,c:string){
 fill(a,c,poly(x-22*s,y,x-20*s,y+4*s,x-12*s,y+5*s,x-9*s,y+11*s,x-3*s,y+13*s,x+2*s,y+11*s,x+5*s,y+14*s,x+12*s,y+13*s,x+16*s,y+8*s,x+17*s,y+5*s,x+25*s,y+4*s,x+28*s,y,x+23*s,y-2*s,x-17*s,y-2*s));
}
function blossomTree(a:Art,x:number,y:number,s:number,c:string,leaf:string){
 pen(a,c,2.5,wire(x,y,x+s,y+s*26),wire(x+s,y+s*13,x-6*s,y+20*s));
 fill(a,leaf,poly(x-11*s,y+17*s,x-16*s,y+23*s,x-13*s,y+29*s,x-6*s,y+32*s,x-4*s,y+40*s,x+3*s,y+44*s,x+11*s,y+39*s,x+12*s,y+31*s,x+17*s,y+27*s,x+13*s,y+21*s,x+6*s,y+17*s));}
function bunting(a:Art,y:number,low:boolean,full:boolean){
 // Two sample cords clipped to the margins; the open centre leaves the launcher trajectory legible.
 const xs=full?[12,75,144,215,286,355,425,504,588]:[12,63,118,171];
 const ys=xs.map((_,i)=>y-((full?25:12)*Math.sin(i*Math.PI/(xs.length-1))));
 pen(a,'#b88974',1.45,wire(...xs.flatMap((x,i)=>[x,ys[i]])));
 const colors=['#e88c74','#f6ba68','#a99bc7','#7cbda9'];
 for(let i=0;i<xs.length-1;i++){const x=(xs[i]+xs[i+1])/2,cy=(ys[i]+ys[i+1])/2,w=full?12:9;
  fill(a,colors[i%4],poly(x-w,cy+1,x+w,cy-1,x+2,cy-(i%2?17:13)));
  if(!low&&i%3===0){pen(a,'#ffecd0',1.0,wire(x-w*.5,cy-2,x+w*.55,cy-3));}
 }
}
function gear(a:Art,x:number,y:number,r:number,c:string,hub:string){
 const p:number[]=[];for(let i=0;i<32;i++){const t=i*Math.PI/16,rr=(i%4===0||i%4===3)?r:r*.84;p.push(x+Math.cos(t)*rr,y+Math.sin(t)*rr);}fill(a,c,poly(...p));fill(a,hub,disk(x,y,r*.42));
}
function house(a:Art,x:number,y:number,w:number,h:number,c:string,roof:string,window:string){
 fill(a,c,poly(x,y,x+w,y,x+w,y+h,x,y+h));fill(a,roof,poly(x-3,y+h,x+w*.50,y+h+w*.37,x+w+3,y+h));
 fill(a,window,rect(x+w*.32,y+h*.42,w*.14,h*.21),rect(x+w*.57,y+h*.42,w*.14,h*.21));
}
/** Distant scenery is quiet, printed on the back sheet, and never painted in target ink. */
function makeSet(plan:TowerLevel,low:boolean):Art{
 const key=sceneKeys.includes(plan.theme as Setting)?plan.theme as Setting:sceneKeys[(Math.max(1,plan.id)-1)%10],a:Art=[];
 const [sky,back,far,near,detail,sun]=sets[key],offset=(plan.id*17)%26;
 fill(a,'#94765f',rect(0,0,600,600,12));
 fill(a,sky,rect(3,3,594,594,11));
 // offset foil disc + inset cutout crescent. The upper corners could be photographed as a postcard on their own.
 const sx=key==='ice'||key==='river'?100:498,sy=500+(plan.id%3)*9;
 fill(a,sun,disk(sx,sy,32));if(!low){fill(a,'#fff3ce',disk(sx-9,sy+10,4.2),disk(sx-15,sy+3,2));}
 cloud(a,sx>300?112:440,500+offset,1.17,'#fff4dd');cloud(a,sx>300?399:183,463+offset,.73,'#fff4dd');
 if(!low){cloud(a,sx>300?49:545,385+offset,.70,back);}
 fill(a,back,poly(4,107,4,244,52,266,104,254+offset,169,223,225,234,294,266-offset,363,258,421,232,476,256,533,276,596,252,596,103));
 fill(a,far,poly(4,82,4,174,60,199-offset,132,178,193,188+offset*.4,239,173,329,151+offset,389,170,453,201,516,187,596,198,596,85));
 fill(a,near,poly(4,31,4,112,62,122,130,118,198,124,284,111,361,123,449,105,541,118,596,131,596,31));
 const y=103;
 switch(key){
  case 'parade':
   bunting(a,572,low,false);
   // Punch-and-Judy fairground canopy tucked on the distant horizon.
   fill(a,far,rect(24,y,47,32),rect(79,y,32,24));fill(a,detail,poly(16,y+32,47,y+57,78,y+32),poly(75,y+24,95,y+40,113,y+24));
   pen(a,back,2,wire(24,y+32,71,y+32),wire(85,y+23,105,y+23));
   blossomTree(a,552,y,1,detail,far);break;
  case 'garden':
   // A tiny translucent botanical shed, and cut paper stems with alternating leaves.
   pen(a,detail,2.2,wire(20,y,20,y+34,54,y+62,88,y+34,88,y),wire(20,y+34,88,y+34),wire(54,y,54,y+61),wire(32,y,32,y+45),wire(75,y,75,y+44));
   for(const [x,h] of [[503,42],[531,55],[562,38]]){
    pen(a,detail,1.9,wire(x,y-6,x+3,y+h));fill(a,far,poly(x+1,y+14,x-12,y+23,x-15,y+34,x-3,y+29,x+2,y+21),poly(x+3,y+27,x+10,y+39,x+20,y+42,x+14,y+31));}
   break;
  case 'river':
   fill(a,'#acd6d1',poly(4,83,73,103,172,99,297,110,394,93,520,98,596,112,596,57,4,57));
   pen(a,'#daeee0',2,wire(29,90,70,92,96,89),wire(436,88,471,90,517,88));
   // The painted far bridge has no dark outline, unlike the usable bridge in front.
   pen(a,detail,3,wire(10,y+18,109,y+24,150,y+28),wire(30,y+18,30,y-1),wire(92,y+24,92,y+2));
   if(!low){house(a,516,y+10,42,25,far,detail,back);}break;
  case 'bakery':
   // Patisserie awning, stitched valance and a little rolling-pin sign.
   for(let i=0;i<6;i++){const x=14+i*19;fill(a,i%2?back:'#e6aea2',poly(x,568,x+19,568,x+19,550,x+15,545,x+7,545,x,550));}
   pen(a,detail,1.5,wire(12,569,130,569));house(a,511,y,62,37,far,detail,back);
   if(!low){fill(a,'#f8e1be',ellipse(43,y+19,23,10),ellipse(78,y+15,16,8));pen(a,detail,1.3,wire(31,y+18,37,y+24),wire(41,y+20,47,y+26),wire(52,y+17,57,y+22));}break;
  case 'post':
   // Airmail envelopes and a faded red wind sock, with an intentionally lopsided seam.
   pen(a,detail,2,wire(49,y,49,y+62));fill(a,'#e9b399',poly(50,y+60,84,y+51,82,y+44,50,y+48));
   pen(a,back,3,wire(59,y+57,58,y+48),wire(71,y+54,70,y+46));
   for(const [x,dy,s] of [[488,17,1.0],[520,4,1.18],[556,21,.82]]){fill(a,back,rect(x,y+dy,32*s,20*s,2));pen(a,detail,1.1,wire(x+1,y+dy+18*s,x+15*s,y+dy+8*s,x+30*s,y+dy+18*s));}break;
  case 'ice':
   fill(a,far,poly(4,142,51,246,96,161,124,186,155,134),poly(448,137,511,230,539,179,566,201,596,152));
   fill(a,'#eef4ed',poly(33,206,51,246,68,214,57,218,51,211,45,222),poly(494,205,511,230,526,202,516,208,510,203,504,210));
   if(!low){for(const [x,h] of [[40,484],[186,555],[555,435]]){pen(a,'#faf7ed',1.8,wire(x-4,h,x+4,h),wire(x,h-4,x,h+4));}}
   break;
  case 'vault':
   // Pressed-tin wallplate: not a block or a simulated prop.
   house(a,27,y,69,44,far,detail,back);pen(a,detail,3,wire(33,y+3,88,y+3),wire(37,y+6,37,y+41),wire(83,y+6,83,y+41));
   gear(a,529,y+27,29,far,near);gear(a,563,y+12,18,detail,near);break;
  case 'arcade':
   pen(a,detail,2,wire(14,y+75,35,y+95,73,y+95,102,y+66),wire(542,y+55,562,y+74,587,y+74));
   for(const [x,h,r] of [[40,y+49,12],[66,y+65,9],[556,y+37,14]]){fill(a,far,disk(x,h,r));pen(a,back,1.7,disk(x,h,r*.59));}
   if(!low){fill(a,'#edc9b5',star(82,y+111,6,4),star(529,y+84,5,4));}break;
  case 'clock':
   fill(a,far,poly(16,y,16,y+61,47,y+86,79,y+61,79,y));fill(a,back,disk(47,y+50,15));pen(a,detail,1.8,wire(47,y+60,47,y+50,54,y+46));
   gear(a,532,y+31,28,far,near);gear(a,560,y+53,19,detail,back);break;
  case 'carnival':
   bunting(a,573,low,true);
   // Silhouettes of a carousel and a little Ferris wheel frame the final scene.
   fill(a,far,poly(14,y+39,49,y+64,86,y+39),rect(20,y,59,6,2));pen(a,detail,1.9,wire(24,y+7,24,y+38),wire(48,y+9,48,y+39),wire(74,y+7,74,y+38));
   pen(a,detail,2.2,disk(536,y+43,30),wire(516,y,536,y+42,556,y),wire(506,y+43,565,y+43),wire(536,y+14,536,y+72),wire(516,y+63,555,y+24),wire(515,y+24,556,y+63));
   fill(a,back,disk(536,y+43,5));break;
 }
 // Painted plywood cutting table: a quiet floor. No fake supports or foreground bars through the tower.
 fill(a,'#dfb77c',poly(4,56,596,56,596,10,591,4,9,4,4,10));fill(a,'#f3d59b',rect(4,13,592,42,2));
 pen(a,'#fbebba',2,wire(5,54,594,54));pen(a,'#ccab7b',1,wire(5,15,594,15));
 if(!low){
  const ticks:InkPath[]=[],grains:InkPath[]=[];
  for(let i=0;i<28;i++){const x=17+i*21;ticks.push(wire(x,17,x,i%5?20.5:23.5));}pen(a,'#c5a174',1.15,...ticks);
  for(let i=0;i<5;i++){const x=24+i*115;grains.push(wire(x,33+(i%2)*5,x+17,34+(i%2)*5,x+36,32+(i%2)*5));}pen(a,'#e7c48c',1,...grains);
 }
 // Paper registration marks in the top two corners. Subtle edge finishing, not a UI button.
 pen(a,detail,1.6,wire(13,575,13,583,21,587),wire(580,587,587,583,587,575));
 return a;
}

/** The chapter props are prizes you can identify before reading the mission. A little star seal
 * stays on each prop, so new silhouettes never change the goal language. */
function prize(p:TowerPiece,theme:string,low:boolean):Art{
 const a:Art=[],w=p.w*.5,h=p.h*.5,tone=tokenInk[p.color],m=Math.min(w,h);
 const shape=(u:number[])=>poly(...u.map((z,i)=>z*(i%2?h:w)));
 let starX=0,starY=0,starR=m*.46;
 switch(theme){
  case 'garden':{
   const cy=h*.30,rr=m*.30,petals=(r:number)=>Array.from({length:6},(_,i)=>disk(Math.cos(i*Math.PI/3)*m*.47,cy+Math.sin(i*Math.PI/3)*m*.42,r));
   fill(a,'#387c60',shape([-.15,-.40,.07,-.43,.20,.25,0,.33]),shape([-.03,-.26,-.6,-.06,-.74,.23,-.3,.15]));
   fill(a,plum,...petals(rr+1.0));fill(a,tone,...petals(rr));fill(a,gold,disk(0,cy,m*.31));fill(a,wood.rim,shape([-.68,-.28,.66,-.28,.48,-.96,-.42,-.96]));
   fill(a,'#ea8960',shape([-.60,-.36,.56,-.36,.41,-.83,-.36,-.83]));starY=-h*.56;starR=m*.22;break;}
  case 'river':{
   fill(a,plum,shape([-.93,.46,-.5,.24,-.2,.57,.17,.68,.43,.65,.54,.42,.94,.34,.54,.11,.38,-.35,-.1,-.66,-.66,-.44]));
   fill(a,tone,shape([-.83,.34,-.46,.13,-.15,.47,.17,.58,.38,.55,.47,.28,.53,.1,.32,-.26,-.11,-.54,-.57,-.35]));
   fill(a,gold,shape([.48,.40,.93,.33,.47,.19]));fill(a,plum,disk(w*.22,h*.34,m*.095));
   pen(a,wood.rim,Math.max(1.15,m*.11),wire(-w*.25,-h*.52,-w*.26,-h*.78),wire(w*.06,-h*.52,w*.06,-h*.80));
   starX=-w*.11;starY=-h*.08;starR=m*.31;break;}
  case 'bakery':{
   fill(a,plum,shape([-.96,-.75,-.74,.39,-.43,.66,.38,.64,.72,.40,.94,-.74,.61,-.92,-.64,-.92]));
   fill(a,tone,shape([-.83,-.64,-.65,.34,-.36,.53,.34,.54,.60,.32,.80,-.62,.57,-.77,-.58,-.77]));
   fill(a,'#a95a4c',shape([-.70,.29,-.48,.62,.36,.62,.65,.29,.36,.15,.20,.26,-.03,.08,-.24,.25,-.42,.15]));
   fill(a,'#f58370',disk(w*.12,h*.71,m*.20));starY=-h*.30;starR=m*.36;break;}
  case 'post':{
   fill(a,wood.rim,rect(-w*.94,-h*.83,w*1.88,h*1.68,m*.15));fill(a,'#ffedb6',rect(-w*.85,-h*.69,w*1.7,h*1.42,m*.09));
   pen(a,'#ab775d',Math.max(1.4,.12*m),wire(-w*.78,h*.55,0,-h*.06,w*.78,h*.54));
   if(!low){pen(a,'#cf886c',1.3,wire(-w*.77,-h*.56,-w*.37,-h*.20),wire(w*.77,-h*.56,w*.38,-h*.2));}
   fill(a,tone,rect(w*.22,h*.12,w*.48,h*.46,1));starX=w*.42;starY=h*.33;starR=m*.17;break;}
  case 'ice':{
   fill(a,wood.rim,rect(-w*.20,-h*.94,w*.40,h*.76,m*.16));fill(a,wood.face,rect(-w*.11,-h*.84,w*.20,h*.5,1));
   fill(a,plum,shape([-.71,-.40,-.71,.49,-.41,.84,.33,.87,.67,.59,.70,-.36,.48,-.51,-.42,-.53]));
   fill(a,tone,shape([-.59,-.29,-.59,.45,-.34,.70,.28,.74,.54,.50,.56,-.30,.37,-.39,-.34,-.40]));
   if(!low){pen(a,paper,1.4,wire(-w*.39,h*.19,-w*.39,h*.41,-w*.28,h*.52));}starY=h*.09;starR=m*.37;break;}
  case 'vault':case 'clock':{
   const rr=m*.90;fill(a,wood.rim,disk(0,-h*.04,rr));fill(a,'#edaa53',disk(0,0,rr*.94));fill(a,'#ffe6a0',disk(0,rr*.04,rr*.78));
   if(theme==='clock'){
    fill(a,paper,disk(0,rr*.05,rr*.59));pen(a,plum,Math.max(1.5,m*.14),wire(-rr*.1,rr*.43,0,rr*.04,rr*.32,-rr*.1));
    fill(a,tone,disk(0,rr*.04,rr*.12));starX=rr*.58;starY=-rr*.32;starR=m*.20;
   }else{fill(a,tone,disk(0,0,rr*.58));starR=rr*.47;}
   break;}
  case 'arcade':case 'carnival':{
   fill(a,'#9b5264',shape([-.65,-.16,-.13,-.06,-.23,-.95,-.48,-.69,-.8,-.81]),shape([.05,-.08,.56,-.13,.77,-.78,.51,-.64,.30,-.90]));
   fill(a,tone,shape([-.55,-.15,-.22,-.11,-.3,-.73,-.47,-.55,-.67,-.64]),shape([.13,-.12,.47,-.14,.63,-.63,.50,-.52,.34,-.71]));
   starY=h*.16;starR=m*.54;fill(a,'#a85d46',disk(0,starY,m*.75));fill(a,gold,disk(0,starY+.6,m*.64));break;}
  default:{
   // Real handles and a small foot make the opening tower's crown look like a prize, not another brick.
   pen(a,'#915c38',Math.max(1.4,m*.14),wire(-w*.51,h*.41,-w*.84,h*.41,-w*.76,h*.01,-w*.41,-h*.19),wire(w*.51,h*.41,w*.84,h*.41,w*.76,h*.01,w*.41,-h*.19));
   fill(a,'#a85e43',shape([-.70,.70,.70,.70,.56,.10,.24,-.28,.11,-.37,.11,-.65,.43,-.65,.51,-.87,-.51,-.87,-.44,-.65,-.12,-.65,-.12,-.37,-.26,-.27,-.56,.09]));
   fill(a,tone,shape([-.57,.59,.57,.59,.46,.11,.21,-.18,0,-.27,-.20,-.18,-.45,.11]));starY=h*.23;starR=m*.32;break;}
 }
 // The star's keyline keeps it visible on yellow and white prizes, also in thumbnails.
 fill(a,'#965841',star(starX,starY,starR+Math.min(1.3,starR*.20),5,.46));fill(a,paper,star(starX,starY+.25,starR,5,.45));
 return a;
}
const bright=['#ef7055','#f2b440','#35ae92','#5a9dd0','#a37dcc'];
const setPaint:Record<string,[string,string]>={parade:['#dc5951','#ffe2a3'],garden:['#368b71','#dbebaf'],river:['#427f9a','#bce7dd'],bakery:['#bd6f80','#ffe3bb'],post:['#be645e','#f9ddb2'],ice:['#589bab','#e5f3ed'],vault:['#547a70','#f4d393'],arcade:['#8663a2','#f7dd91'],clock:['#646f94','#ffd99a'],carnival:['#328e87','#ffd282']};
const numbers:Record<string,number[][]>={
 '0':[[1,0,4,0,5,1,5,7,4,8,1,8,0,7,0,1,1,0]],'1':[[.5,6,2.5,8,2.5,.4],[.4,0,4.5,0]],'2':[[0,6.4,1.1,8,3.9,8,5,6.8,5,5.25,0,.35,0,0,5,0]],
 '3':[[0,8,4.1,8,5,7,5,5.2,3.5,4,2.1,4],[3.5,4,5,3,5,1,4,0,0,0]],'4':[[4,0,4,8,0,3.2,0,2.6,5.5,2.6]],
 '5':[[5,8,.35,8,.35,4.5,3.8,4.5,5,3.3,5,1.2,4,0,.1,0]],'6':[[4.6,8,1.4,8,0,6.5,0,1,1,0,4,0,5,1,5,3.2,4,4.4,0,4.4]],
 '7':[[0,8,5.2,8,1,0]],'8':[[1,0,4,0,5,1,5,3,4,4.2,1,4.2,0,3,0,1,1,0],[1,4.2,0,5.1,0,7,1,8,4,8,5,7,5,5.1,4,4.2]],'9':[[.5,0,3.8,0,5,1.2,5,7,4,8,1,8,0,7,0,5.3,1,4.2,5,4.2]]
};
function printEdition(a:Art,x:number,y:number,k:number,text:string,c:string){
 const strokes:InkPath[]=[];for(const char of text){for(const line of numbers[char]||[]){strokes.push(wire(...line.map((u,i)=>i%2?y+u*k:x+u*k)));}x+=7.25*k;}pen(a,c,Math.max(1,k*1.10),...strokes);
}
/** Hand-painted features on actual model parts, never extra floating targets. */
function transfers(p:TowerPiece,theme:string,low:boolean):Art{
 const a:Art=[],w=p.w,h=p.h,l=-w*.5,b=-h*.5,r=w*.5,t=h*.5,id=p.id,sp=setPaint[theme]||setPaint.parade;
 if(p.kind==='foundation'){
  if(w>86&&h>27){
   // Every display plinth has its edition stamped into enamel: raised hardware, brass rim,
   // colored panel, a chapter number, and contrasting side stripes. The dimension is physical.
   const inset=Math.min(10,w*.07),yy=b+Math.min(8,h*.13),hh=h-2*Math.min(8,h*.13),ww=w-2*inset,ee=Math.min(6,hh*.14);
   fill(a,sp[0],rect(l+inset,yy,ww,hh,ee));pen(a,sp[1],1.2,wire(l+inset+6,yy+hh-3,r-inset-6,yy+hh-3));
   const s=clamp(hh/18,.65,1.8),bw=27*s,bh=9*s;
   fill(a,'#674b41',rect(-bw,-bh-1.2,bw*2,bh*2,3*s));fill(a,sp[1],rect(-bw+1.4*s,-bh+.15*s,bw*2-2.8*s,bh*2-2*s,2.4*s));
   fill(a,sp[0],star(-bw*.49,-.1,5.1*s,5,.48));printEdition(a,-.6*s,-3.92*s,s,String(parseInt(id.slice(1),10)||1).padStart(2,'0'),sp[0]);
   const sep=ww*.5-bw-7;if(sep>11){
    const stripes:InkPath[]=[];for(const dir of [-1,1]){const x=dir*(bw+sep*.5+2),half=clamp(sep*.30,2,22),m=Math.min(4,hh*.12);
     stripes.push(wire(x-half,-m*.85,x+half,-m*.85),wire(x-half*.67,m*.48,x+half*.67,m*.48));}pen(a,sp[1],1.5,...stripes);
   }
   if(!low&&ww>180){const px=ww*.5-7;fill(a,'#edd39f',disk(-px,0,2.4),disk(px,0,2.4));}
  }else if(h>63&&w<65){
   const ch=Math.min(4,w*.15);pen(a,sp[0],2,wire(l+ch,b+8,l+ch,t-8),wire(r-ch,b+8,r-ch,t-8));
   if(h>90){for(const y of [-h*.29,h*.29]){fill(a,sp[1],disk(0,y,Math.min(3,w*.12)));}}
  }else if(w>30&&h>18){pen(a,sp[0],2,wire(l+5,b+5,r-5,b+5));}
  return a;
 }
 if(p.kind!=='block'){return a;}
 const strip=(colors:string[],lo:number,hi:number,len:number)=>{
  const paths:InkPath[][]=colors.map(()=>[]);for(let i=0;i<len;i++){const x=l+w*.09+i*w*.82/len,ww=w*.82/len;
   paths[i%colors.length].push(poly(x,lo,x+ww-.45,lo,x+ww-.45,hi,x,hi));}
  for(let i=0;i<colors.length;i++){if(paths[i].length){fill(a,colors[i],...paths[i]);}}
 };
 if((theme==='parade'&&/rainbow-deck|awning-lintel/.test(id))||(theme==='carnival'&&/front-car|middle-car|rear-car|stage-lintel|drum-lid/.test(id))){
  // Fairground bunco fascia, a scalloped hand-sewn set of paint stripes.
  const n=clamp(Math.round(w/19),4,11),xl=w*.425,step=xl*2/n,cy=-h*.14,hh=h*.35;
  const paths:InkPath[][]=bright.map(()=>[]);for(let i=0;i<n;i++){const x=-xl+i*step;paths[i%5].push(poly(x,cy+hh,x+step,cy+hh,x+step,cy,x+step*.73,cy-hh*.43,x+step*.28,cy-hh*.43,x,cy));}
  for(let i=0;i<5;i++){if(paths[i].length){fill(a,bright[i],...paths[i]);}}pen(a,'#ffe3a5',1.35,wire(-xl,cy+hh+1,xl,cy+hh+1));
 }else if(theme==='garden'&&/first-shelf|eaves/.test(id)){
  // A stencil of repeating leaves on the shelf's front lip, outside the plants' physical faces.
  const leaves:InkPath[]=[];for(let i=0;i<6;i++){const x=-w*.32+i*w*.13;leaves.push(poly(x-h*.33,-h*.08,x-h*.12,h*.18,x+h*.15,h*.20,x+h*.05,-h*.02),poly(x+h*.04,-h*.08,x+h*.19,-h*.21,x+h*.38,-h*.21,x+h*.30,-h*.03));}
  fill(a,'#4b9a73',...leaves);pen(a,'#ffdc8c',1.15,wire(-w*.38,-h*.1,w*.4,-h*.1));
 }else if(theme==='river'&&id.includes('whole-span')){
  const arches:InkPath[]=[];for(let i=0;i<7;i++){const x=-w*.40+i*w*.115;arches.push(wire(x,-h*.2,x+w*.024,h*.18,x+w*.063,h*.18,x+w*.09,-h*.2));}pen(a,'#387e83',2.15,...arches);
 }else if(theme==='bakery'&&/icing/.test(id)){strip(['#ef8b85','#ffe3aa','#b488cc'],b+h*.35,b+h*.68,7);
 }else if(theme==='post'&&id.includes('seesaw')){
  const ps:InkPath[][]=[[],[]];for(let i=0;i<10;i++){const x=-w*.405+i*w*.089;ps[i%2].push(poly(x,-h*.24,x+w*.020,-h*.24,x+w*.051,h*.25,x+w*.030,h*.25));}
  pen(a,'#fce7b6',h*.53,wire(-w*.43,0,w*.43,0));fill(a,'#de6b57',...ps[0]);fill(a,'#4c94a9',...ps[1]);
 }else if(theme==='ice'&&/cream|stripe/.test(id)){
  const tone=tokenInk[p.color];fill(a,tone,rect(l+2,b+h*.32,w-4,h*.56,Math.min(4,h*.18)));
  if(!low&&w>16){pen(a,cream,1.5,wire(-w*.29,h*.19,-w*.10,h*.24),wire(w*.13,h*.14,w*.27,h*.20));}
 }else if(theme==='vault'&&/drawer|ticker|dial-top/.test(id)){
  const slots:InkPath[]=[];for(let i=0;i<5;i++){const x=-w*.24+i*w*.11;slots.push(wire(x,-h*.18,x+w*.022,h*.15));}pen(a,'#466b73',1.9,...slots);
 }else if(theme==='arcade'&&/prize-deck|cabinet-lintel|marquee-lintel/.test(id)){
  const n=Math.max(3,Math.floor(w/24));const rr=Math.min(3.5,h*.22);const lights:InkPath[][]=[[],[]];for(let i=0;i<n;i++){lights[i%2].push(disk(-w*.39+i*w*.78/(n-1),0,rr));}fill(a,'#f27569',...lights[0]);fill(a,'#ffe779',...lights[1]);
 }else if(theme==='clock'&&/left-slab|far-slab|relay-head/.test(id)){const cuts:InkPath[]=[];for(let i=0;i<6;i++){const x=-w*.36+i*w*.14;cuts.push(wire(x,-h*.18,x,h*(i%2?.10:.26)));}pen(a,sp[0],1.7,...cuts);}
 return a;
}
function sprite(p:TowerPiece,theme:string):Sprite{
 const seed=hash(p.id),s=palette(p,seed),w=p.w,h=p.h;
 const make=(low:boolean)=>p.kind==='core'?prize(p,theme,low):body(p,s,seed,low).concat(transfers(p,theme,low),badge(p,low));
 const cracks:Art=[],flash:Art=[];
 pen(cracks,p.material==='glass'||p.material==='ice'?'#536c89':'#864d49',Math.min(2.0,Math.max(1,Math.min(w,h)*.055)),beamLine(p,[.81,.55,.49,.35,.59,.11,.31,-.11,.42,-.34,.14,-.55]),beamLine(p,[.59,.11,.76,-.08]));
 pen(flash,'#fff6c9',2.0,wire(-w*.5+3,-h*.12,-w*.5+3,h*.5-4,-w*.5+7,h*.5-2,w*.33,h*.5-2));
 return {initial:p,seed,normal:make(false),low:make(true),shadow:p.kind==='core'?ellipse(0,0,w*.41,h*.37,8):rect(-w*.495,-h*.48,w*.99,h*.96,clamp(Math.min(w,h)*.15,1,5)),cracks,flash};
}
const shadows=ink('#62445338');
const gleam:Art=[];fill(gleam,'#fff9df',star(0,0,3.4,4,.29));

/** The four draw methods append to the caller's Graphics; no clearing, document, timers or engine singleton. */
export class TowerView{
 private readonly cache=new Map<string,Sprite>();
 private readonly stages:Art[];
 private readonly hits=new Map<string,number>();
 private readonly rubble=new Map<string,Chip[]>();
 private readonly pads:{l:number;r:number;top:number}[]=[];
 private readonly cos:number[]=[];
 private readonly sin:number[]=[];
 private time=0;
 private readonly base:Art=[];
 private readonly lever:Art=[];
 constructor(readonly plan:TowerLevel){
  this.stages=[makeSet(plan,false),makeSet(plan,true)];
  for(const p of plan.pieces){
   this.cache.set(p.id,sprite(p,plan.theme));
   if((p.kind==='foundation'||p.fixed)&&Math.abs(p.angle||0)<.05){this.pads.push({l:p.x-p.w*.5,r:p.x+p.w*.5,top:p.y+p.h*.5});}
  }
  // Crank-and-cup marble toy on two rubber feet. There is deliberately NO orb in this sprite;
  // the live orb, aim and particle art are all rendered once by the game's existing EffectPool.
  fill(this.base,'#7d6049',rect(-28,-26,53,8,3));fill(this.base,wood.light,rect(-26,-22.5,49,2,1));
  fill(this.base,'#396e71',poly(-24,-21,-21,-8,-15,-3,-8,-5,-3,-13,12,-13,20,-4,24,-6,23,-20));
  fill(this.base,'#70baaa',poly(-20,-17,-19,-9,-15,-6,-10,-9,-6,-16,13,-16,20,-8,20,-16));
  fill(this.base,'#ffcc65',disk(-15,-14,3.5),disk(15,-15,3.4));fill(this.base,plum,disk(-15,-14,1),disk(15,-15,1));
  fill(this.lever,'#a05b44',poly(-5,-17,10,-25,13,-23,3,-12));fill(this.lever,'#ff966d',disk(11,-24,4));
 }
 /** Static backdrop: call once on entry, cache whenever the quality setting changes. */
 drawBackground(g:Graphics,low=false){stamp(g,this.stages[low?1:0]);}
 /** A real contact may flash a surviving panel; this never starts a chain or changes game state. */
 impact(hit:TowerImpact){if(!hit.dead&&this.cache.has(hit.id)){this.hits.set(hit.id,this.time+.145);}}
 /** Moving/collapsed bodies all use the same position+rotation transform as their box colliders. */
 draw(g:Graphics,poses:readonly TowerPose[],dt=0,low=false){
  const step=clamp(Number.isFinite(dt)?dt:0,0,.10);
  this.time+=step;this.cos.length=this.sin.length=poses.length;
  let count=0;
  for(let i=0;i<poses.length;i++){
   const p=poses[i],a=p.angle*rad,c=Math.cos(a),s=Math.sin(a);this.cos[i]=c;this.sin[i]=s;
   if(p.broken||p.kind==='foundation'||p.x< -p.w||p.x>600+p.w||p.y< -p.h||p.y>600+p.h){continue;}
   const v=this.cache.get(p.id);if(!v){continue;}
   pathOn(g,v.shadow,p.x+2.4,p.y-3.4,c,s);count++;
  }
  if(count){g.fillColor=shadows;g.fill();}
  for(let i=0;i<poses.length;i++){
   const p=poses[i],v=this.cache.get(p.id);if(!v){continue;}
   if(p.broken){this.drawChips(g,p,v,step,low);continue;}
   // An undo can restore exactly the same id. Never leave old debris on its saved pose.
   this.rubble.delete(p.id);
   if(p.x< -p.w||p.x>600+p.w||p.y< -p.h||p.y>600+p.h){continue;}
   const co=this.cos[i],si=this.sin[i];
   stamp(g,low?v.low:v.normal,p.x,p.y,co,si);
   if(p.hp<v.initial.hp&&!p.fixed){stamp(g,v.cracks,p.x,p.y,co,si);}
   const til=this.hits.get(p.id);if(til!==undefined){if(til>this.time){stamp(g,v.flash,p.x,p.y,co,si);}else{this.hits.delete(p.id);}}
   if(!low&&p.goal&&!p.fallen&&((this.time+v.seed%21*.1)%2.4)<.36){
    const lx=-p.w*.35,ly=p.h*.40;stamp(g,gleam,p.x+lx*co-ly*si,p.y+lx*si+ly*co,co,si);
   }
  }
 }
 /** Base only; angleDeg rotates the brass release crank, not the foreground ball or charge ring. */
 drawLauncher(g:Graphics,origin:XY,charge01=0,angleDeg=45){
  const charge=clamp(Number.isFinite(charge01)?charge01:0,0,1),axis=clamp((angleDeg-45)*.26-charge*24,-48,25)*rad;
  const x=origin.x,y=origin.y;
  g.fillColor=ink('#74554130');g.roundRect(x-31,y-29,61,9,4);g.fill();
  stamp(g,this.base,x,y);stamp(g,this.lever,x,y,Math.cos(axis),Math.sin(axis));
  if(charge>.06){g.fillColor=ink('#ffcd61');g.roundRect(x-9,y-19,Math.max(2,18*charge),2.4,1.0);g.fill();}
 }
 /** Three inexpensive material chips fall onto the actual ground/static plinths. A broken body's
   * final world pose can be high in the air; leaving a frozen cracked sprite there would be wrong. */
 private drawChips(g:Graphics,p:TowerPose,sp:Sprite,step:number,low:boolean){
  let cs=this.rubble.get(p.id);
  if(!cs){
   const s=palette(p,sp.seed),m=Math.min(p.w,p.h),count=3;cs=[];
   for(let i=0;i<count;i++){
    const u=((sp.seed>>>(i*5))&31)/31,r=clamp(m*(.095+.057*u),1.65,5.1),side=i===0?-1:i===2?1:0;
    const x=clamp(p.x+side*p.w*.20,3,597),y=Math.max(r,p.y+(u-.5)*p.h*.29),vx=clamp(p.vx*.20,-50,50)+side*(13+u*24);
    const s1:Art=[];
    if(p.material==='wood'){
     fill(s1,s.rim,poly(-r*1.5,-r*.48,r*.9,-r*.47,r*1.5,r*.22,-r,r*.49));fill(s1,s.face,poly(-r*1.1,-r*.15,r*.72,-r*.18,r*1.2,r*.16,-r*.9,r*.28));
    }else if(p.material==='glass'||p.material==='ice'){
     fill(s1,s.rim,poly(-r,-r*.53,r*.90,-r*.61,r*.31,r*.93));fill(s1,s.light,poly(-r*.64,-r*.38,r*.56,-r*.40,r*.25,r*.52));
    }else{
     fill(s1,s.rim,rect(-r,-r*.60,r*2,r*1.33,r*.28));fill(s1,s.face,rect(-r*.69,-r*.25,r*1.48,r*.75,r*.16));
    }
    cs.push({x,y,vx,vy:clamp(p.vy*.11,-70,40)+15+u*17,angle:p.angle+side*25,spin:side*(86+u*97),floor:r*.65,life:0,settled:false,sprite:s1});
   }
   this.rubble.set(p.id,cs);
  }
  for(let i=0;i<cs.length;i++){
   const c=cs[i];
   if(!c.settled&&step){
    const prevY=c.y;c.life+=step;c.vy-=646*step;c.x=clamp(c.x+c.vx*step,4,596);c.y+=c.vy*step;c.angle+=c.spin*step;
    let floor=c.floor;for(const platform of this.pads){const ht=platform.top+c.floor;if(c.x>=platform.l&&c.x<=platform.r&&prevY>=ht-1&&c.y<=ht){floor=Math.max(floor,ht);}}
    if(c.y<=floor){c.y=floor;c.spin=0;c.vx=0;c.vy=0;c.settled=true;}
   }
   if(low&&i===1){continue;}
   stamp(g,c.sprite,c.x,c.y,Math.cos(c.angle*rad),Math.sin(c.angle*rad));
  }
 }
}
