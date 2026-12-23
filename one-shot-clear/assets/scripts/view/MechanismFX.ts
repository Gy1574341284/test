import {Color, Graphics} from 'cc';
import type {TargetState} from '../model/GameSession';
import type {Kind, Obstacle} from '../physics/MechanismLayout';
import type {MechanismCue, PhysicsWorld} from '../physics/PhysicsWorld';

type P={x:number;y:number};
type Box=P&{hx:number;hy:number;a:number;vx:number;vy:number;spin:number;im:number;ii:number;
 type:'beam'|'shoe'|'shell';color:Color};
type Fall={sx:number;sy:number;lastY:number;angle:number;spin:number;alive:boolean;landed:boolean};
const U=6,TAU=2*Math.PI,W=600;
const ink=new Color(12,29,49), navy=new Color(31,59,81), slate=new Color(69,110,138), steel=new Color(140,190,205),
 ice=new Color(182,252,255),teal=new Color(56,223,226),aqua=new Color(73,177,229),amber=new Color(255,180,72),
 honey=new Color(255,233,141),purple=new Color(182,119,251),rose=new Color(255,127,174);
const pigment:Record<string,Color>={'橙':new Color(255,137,79),'黄':new Color(255,211,76),'绿':new Color(70,219,168),'蓝':aqua,'紫':purple};
const clamp=(x:number,l=0,h=1)=>Math.max(l,Math.min(h,x));
const fade=(c:Color,a:number)=>new Color(c.r,c.g,c.b,Math.round(clamp(a,0,255)));
const shade=(c:Color,f:number)=>new Color(Math.round(c.r*f),Math.round(c.g*f),Math.round(c.b*f));
const pt=(x:number,y:number):P=>({x,y});
function local(cx:number,cy:number,a:number,x:number,y:number){const c=Math.cos(a),s=Math.sin(a);return pt(cx+c*x-s*y,cy+s*x+c*y);}
function poly(g:Graphics,p:P[],c:Color){
 if(!p.length){return;}g.fillColor=c;g.moveTo(p[0].x,p[0].y);for(let i=1;i<p.length;i++){g.lineTo(p[i].x,p[i].y);}g.close();g.fill();
}
function path(g:Graphics,p:P[],c:Color,w:number){
 if(p.length<2||w<=0){return;}g.strokeColor=c;g.lineWidth=w;g.moveTo(p[0].x,p[0].y);for(let i=1;i<p.length;i++){g.lineTo(p[i].x,p[i].y);}g.stroke();
}
function dot(g:Graphics,p:P,r:number,c:Color){g.fillColor=c;g.circle(p.x,p.y,r);g.fill();}
function rib(g:Graphics,x:number,y:number,angle:number,hx:number,hy:number,c:Color,bevel=2){
 const b=Math.min(bevel,hx*.45,hy*.45);
 poly(g,[[-hx+b,-hy],[hx-b,-hy],[hx,-hy+b],[hx,hy-b],[hx-b,hy],[-hx+b,hy],[-hx,hy-b],[-hx,-hy+b]].map(q=>local(x,y,angle,q[0],q[1])),c);
}
function arc(g:Graphics,c:P,r:number,a:number,len:number,color:Color,w:number,steps=10,field=false){
 let pts:P[]=[];for(let i=0;i<=steps;i++){const t=a+len*i/steps,p=pt(c.x+r*Math.cos(t),c.y+r*Math.sin(t));
  if(field&&(p.x<3||p.x>597||p.y<3||p.y>597)){path(g,pts,color,w);pts=[];}else{pts.push(p);}}
 path(g,pts,color,w);
}
function wheel(g:Graphics,c:P,r:number,a:number,active:Color,low:boolean){
 const teeth=low?6:8,verts:P[]=[];
 for(let i=0;i<teeth;i++){for(let j=0;j<4;j++){const t=a+TAU*(i+(j+.15)/4)/teeth,d=r*(j===0||j===3?.77:1);verts.push(pt(c.x+Math.cos(t)*d,c.y+Math.sin(t)*d));}}
 poly(g,verts,ink);dot(g,c,r*.68,active);dot(g,c,r*.43,navy);
 path(g,[local(c.x,c.y,a,-r*.40,0),local(c.x,c.y,a,r*.40,0)],ice,1.7);
}
function body(x:number,y:number,hx:number,hy:number,type:Box['type'],color:Color):Box{
 const im=110/(4*hx*hy);return {x,y,hx,hy,a:0,vx:0,vy:0,spin:0,im,ii:3*im/(hx*hx+hy*hy),type,color};
}
/** Fixed-step OBB hulls exist only for loosened metalwork. No fixtures are added to the gameplay Box2D world. */
function facePoint(b:Box,n:P){
 const c=Math.cos(b.a),s=Math.sin(b.a),du=n.x*c+n.y*s,dv=-n.x*s+n.y*c;
 const su=Math.abs(du)<.09?0:Math.sign(du)*b.hx,sv=Math.abs(dv)<.09?0:Math.sign(dv)*b.hy;
 return pt(b.x+c*su-s*sv,b.y+s*su+c*sv);
}
function impulse(b:Box,jx:number,jy:number,p:P){b.vx+=jx*b.im;b.vy+=jy*b.im;b.spin+=((p.x-b.x)*jy-(p.y-b.y)*jx)*b.ii;}
function contactVelocity(b:Box,p:P){return pt(b.vx-b.spin*(p.y-b.y),b.vy+b.spin*(p.x-b.x));}
function effective(b:Box,n:P,p:P){const arm=(p.x-b.x)*n.y-(p.y-b.y)*n.x;return b.im+arm*arm*b.ii;}
function boundary(b:Box,n:P,limit:number){
 const p=facePoint(b,pt(-n.x,-n.y)),d=limit-p.x*n.x-p.y*n.y;
 if(d<=0){return false;}b.x+=n.x*d;b.y+=n.y*d;p.x+=n.x*d;p.y+=n.y*d;
 const v=contactVelocity(b,p),vn=v.x*n.x+v.y*n.y;if(vn>=0){return false;}
 const j=-(1+(vn< -42?.29:.01))*vn/effective(b,n,p);
 impulse(b,n.x*j,n.y*j,p);
 const t=pt(n.y,-n.x),v2=contactVelocity(b,p),jt=clamp(-(v2.x*t.x+v2.y*t.y)/effective(b,t,p),-.45*j,.45*j);
 impulse(b,t.x*jt,t.y*jt,p);return vn< -75;
}
function collide(a:Box,b:Box){
 // Scalar separating-axis checks avoid allocating per-axis vectors for every debris pair.
 const ca=Math.cos(a.a),sa=Math.sin(a.a),cb=Math.cos(b.a),sb=Math.sin(b.a),cs=Math.abs(ca*cb+sa*sb),sn=Math.abs(ca*sb-sa*cb);
 const dx=b.x-a.x,dy=b.y-a.y,saX=dx*ca+dy*sa,daX=a.hx+b.hx*cs+b.hy*sn-Math.abs(saX);if(daX<=0){return false;}
 const saY=-dx*sa+dy*ca,daY=a.hy+b.hx*sn+b.hy*cs-Math.abs(saY);if(daY<=0){return false;}
 const sbX=dx*cb+dy*sb,dbX=b.hx+a.hx*cs+a.hy*sn-Math.abs(sbX);if(dbX<=0){return false;}
 const sbY=-dx*sb+dy*cb,dbY=b.hy+a.hx*sn+a.hy*cs-Math.abs(sbY);if(dbY<=0){return false;}
 const overlap=Math.min(daX,daY,dbX,dbY);let nx:number,ny:number,dot:number;
 if(overlap===daX){nx=ca;ny=sa;dot=saX;}else if(overlap===daY){nx=-sa;ny=ca;dot=saY;}
 else if(overlap===dbX){nx=cb;ny=sb;dot=sbX;}else{nx=-sb;ny=cb;dot=sbY;}
 const n=dot>=0?pt(nx,ny):pt(-nx,-ny);
 const sum=a.im+b.im,c=Math.max(0,overlap-.05)*.74/sum;a.x-=n.x*c*a.im;a.y-=n.y*c*a.im;b.x+=n.x*c*b.im;b.y+=n.y*c*b.im;
 const f=facePoint(a,n),h=facePoint(b,pt(-n.x,-n.y)),p=pt((f.x+h.x)/2,(f.y+h.y)/2);
 const u=contactVelocity(a,p),v=contactVelocity(b,p),rel=(v.x-u.x)*n.x+(v.y-u.y)*n.y;if(rel>=0){return false;}
 const j=-(1+(rel< -48?.19:.015))*rel/(effective(a,n,p)+effective(b,n,p));
 impulse(a,-n.x*j,-n.y*j,p);impulse(b,n.x*j,n.y*j,p);
 const t=pt(n.y,-n.x),ua=contactVelocity(a,p),ub=contactVelocity(b,p);
 const jt=clamp(-((ub.x-ua.x)*t.x+(ub.y-ua.y)*t.y)/(effective(a,t,p)+effective(b,t,p)),-.4*j,.4*j);
 impulse(a,-t.x*jt,-t.y*jt,p);impulse(b,t.x*jt,t.y*jt,p);return rel< -68;
}
/** Contact against a surviving, stationary gameplay core; presentation never writes back an impulse. */
function coreContact(b:Box,cx:number,cy:number){
 const dx=cx-b.x,dy=cy-b.y,rr=21,c=Math.cos(b.a),s=Math.sin(b.a);
 if(Math.abs(dx)>b.hx+b.hy+rr||Math.abs(dy)>b.hx+b.hy+rr){return;}
 const x=dx*c+dy*s,y=-dx*s+dy*c,px=clamp(x,-b.hx,b.hx),py=clamp(y,-b.hy,b.hy);
 let ex=px-x,ey=py-y,d=Math.hypot(ex,ey),depth=rr-d;
 if(depth<=0){return;}
 if(d<.001){
  const left=b.hx-Math.abs(x),top=b.hy-Math.abs(y);
  if(left<top){ex=x<=0?1:-1;ey=0;depth=rr+left;}else{ex=0;ey=y<=0?1:-1;depth=rr+top;}
  d=1;
 }
 const n=pt((ex*c-ey*s)/d,(ex*s+ey*c)/d);
 b.x+=n.x*depth*.82;b.y+=n.y*depth*.82;
 const p=pt(cx+rr*n.x,cy+rr*n.y),v=contactVelocity(b,p),vn=v.x*n.x+v.y*n.y;
 if(vn<0){const j=-1.14*vn/effective(b,n,p);impulse(b,j*n.x,j*n.y,p);}
}

export class MechanismFX{
 private clock=0;
 private collapse=-1;private openAt=-1;private keyAt=-20;private plateAt=-20;private splitAt=-20;
 private splitAngle=0;private splitAtPos:P=pt(0,0);
 private boxes:Box[]=[];private walls:{gate:boolean;hull:Box}[]=[];private falls=new Map<string,Fall>();
 private fixed=0;
 private puffs:{x:number;y:number;age:number;l:number}[]=[];
 private traced=new Map<string,TargetState>();
 private key0:P;private originalKeyHP:number;private mount:P;private reach:number;
 constructor(private world:PhysicsWorld){
  const l=world.session.level,src=l.targets.find(t=>t[0]===world.layout.key)!;
  this.key0=pt(src[1]*U,src[2]*U);this.originalKeyHP=src[4];
  const upper=l.targets.filter(t=>world.layout.fallIds.includes(t[0]));
  const near=upper.slice().sort((a,b)=>Math.hypot(a[1]-src[1],a[2]-src[2])-Math.hypot(b[1]-src[1],b[2]-src[2]))[0];
  // Some authored levels use a remote release latch. The truss must live UNDER the load, not beside the latch.
  const tier=near?upper.filter(t=>Math.abs(t[2]-near[2])<2&&Math.abs(t[1]-near[1])<=16):[];
  const xs=tier.map(t=>t[1]*U),lo=xs.length?Math.min(...xs):this.key0.x,hi=xs.length?Math.max(...xs):this.key0.x;
  this.reach=clamp((hi-lo)/2+23,34,83);
  this.mount=pt(clamp((lo+hi)/2,this.reach+5,W-this.reach-5),near?near[2]*U-29:this.key0.y+28);
  this.walls=world.layout.obstacles.map(o=>{
   const hull=body(o.x*U,o.y*U,o.width*U/2,o.height*U/2,'beam',steel);
   hull.a=o.angle*Math.PI/180;hull.im=0;hull.ii=0;return {gate:o.kind==='gate',hull};
  });
  this.reset();world.onMechanism=e=>this.receive(e);
 }
 /** Reset after undo; cached target objects are not reused across GameSession.restore. */
 reset(){
  this.clock=0;this.fixed=0;this.boxes=[];this.falls.clear();this.puffs=[];this.traced.clear();
  for(const t of this.world.session.targets){this.traced.set(t.id,t);}
  const key=this.traced.get(this.world.layout.key)!;
  this.collapse=-1;this.openAt=key.hp<this.originalKeyHP?-4:-1;this.keyAt=this.plateAt=this.splitAt=-20;
  this.world.layout.fallIds.forEach((id,i)=>{const t=this.traced.get(id);if(t){this.falls.set(id,{sx:t.x*U,sy:t.y*U,lastY:t.y*U,angle:0,spin:0,alive:t.hp>0,landed:false});}});
  if(this.world.layout.kinds.includes('support')){
   if(this.world.supportReleased){this.collapse=4;}else{this.makeMount();}
  }
 }
 get settling(){return this.collapse>=0&&this.collapse<1.55;}
 /** Cocos angle in degrees. GameRoot can rotate its normal material mesh without swapping out its skin. */
 fallRotation(id:string):number|undefined{
  const f=this.falls.get(id);return this.collapse>=0&&f&&this.traced.get(id)?.hp?f.angle*180/Math.PI:undefined;
 }
 private makeMount(){
  const {x,y}=this.mount,r=this.reach;
  for(const side of [-1,1]){
   this.boxes.push(body(x+side*r*.49,y+1,r*.50,6,'beam',side<0?steel:aqua));
   this.boxes.push(body(x+side*r*.60,y-15,9,10,'shoe',slate));
  }
 }
 private release(){
  if(this.collapse>=0){return;}this.collapse=0;
  this.boxes.forEach((b,i)=>{const dir=b.x<this.mount.x?-1:1;
   b.vx=dir*(17+3*i);b.vy=i%2?-11:9;b.spin=dir*(.55+(i%2)*.63);});
  this.falls.forEach((f,id)=>{const t=this.traced.get(id)!;f.spin=(t.x*U<this.mount.x?-1:1)*1.65;});
 }
 private receive(e:MechanismCue){
  switch(e.kind){
   case 'support':this.release();break;
   case 'gate':this.openAt=this.clock;break;
   case 'plate':this.plateAt=this.clock;break;
   case 'key':this.keyAt=this.clock;break;
   case 'split':this.splitAt=this.clock;this.splitAtPos=pt(e.x,e.y);this.splitAngle=e.angle||0;break;
   case 'land':{
    const f=e.id&&this.falls.get(e.id);if(f){f.landed=true;f.spin*=-.37;}
    this.puff(e.x,Math.max(3,e.y-22),28);break;
   }
  }
 }
 private puff(x:number,y:number,l:number){if(this.puffs.length<14){this.puffs.push({x,y,age:0,l});}}
 private update(dt:number){
  const step=clamp(dt,0,.09);this.clock+=step;this.puffs.forEach(p=>p.age+=step);this.puffs=this.puffs.filter(p=>p.age<.34);
  if(this.collapse<0){for(const [id,f] of this.falls){f.alive=this.traced.get(id)!.hp>0;}return;}
  this.collapse+=step;
  for(const [id,f] of this.falls){
   const t=this.traced.get(id)!;
   if(t.hp>0){
    const d=Math.abs(t.y*U-f.lastY);
    if(this.world.session.phase==='flight'&&step>0){
     f.angle+=f.spin*step*(.20+clamp(d/(step*130))*.80);
     f.spin*=Math.exp(-step*(f.landed?2.2:.17));
    }
    f.lastY=t.y*U;
   }else if(f.alive&&this.collapse<3){
    // A destroyed load leaves two body-colored panels, not a disappearing support stack.
    // Spawn from the *last Box2D position*, then let the panels tip, collide and settle independently.
    for(const side of [-1,1]){
     if(this.boxes.length>=12){break;}
     const b=body(t.x*U+side*8,t.y*U+1,9,13,'shell',pigment[t.color]||steel);
     b.a=f.angle+side*.12;b.spin=f.spin+side*1.6;b.vx=side*27;b.vy=f.landed?45:-28;this.boxes.push(b);
    }
   }
   f.alive=t.hp>0;
  }
  // Bodies remain where they came to rest; stop the presentation solver after four seconds.
  if(this.collapse>=4||!this.boxes.length){return;}this.fixed+=step;
  const h=1/90;
  while(this.fixed+1e-8>=h){
   this.fixed-=h;
   for(const b of this.boxes){b.vy-=710*h;b.vx*=Math.exp(-h*.19);b.spin*=Math.exp(-h*.24);b.x+=b.vx*h;b.y+=b.vy*h;b.a+=b.spin*h;}
   for(let pass=0;pass<3;pass++){
    for(const b of this.boxes){
     for(const w of this.walls){const other=w.hull;if((!w.gate||this.openAt===-1)&&Math.abs(b.x-other.x)<b.hx+b.hy+other.hx+other.hy&&Math.abs(b.y-other.y)<b.hx+b.hy+other.hx+other.hy){collide(b,other);}}
     for(const t of this.traced.values()){if(t.hp>0&&!this.falls.has(t.id)){coreContact(b,t.x*U,t.y*U);}}
     const span=b.hx+b.hy+3;if(b.x<span){boundary(b,pt(1,0),3);}if(b.x>W-span){boundary(b,pt(-1,0),-597);}
     if(b.y<span&&boundary(b,pt(0,1),3)&&pass===0&&this.puffs.length<8){this.puff(b.x,5,16);}}
    for(let i=0;i<this.boxes.length;i++){for(let j=i+1;j<this.boxes.length;j++){const a=this.boxes[i],b=this.boxes[j];
     if(Math.abs(a.x-b.x)>a.hx+a.hy+b.hx+b.hy||Math.abs(a.y-b.y)>a.hx+a.hy+b.hx+b.hy){continue;}
     if(collide(a,b)&&pass===0&&this.puffs.length<6){this.puff((a.x+b.x)/2,(a.y+b.y)/2,12);}
    }}
   }
  }
 }
 private drawBox(g:Graphics,b:Box,low:boolean){
  const {x,y,a,hx,hy,color:c}=b,p=(u:number,v:number)=>local(x,y,a,u,v),face=p(0,1.8);
  rib(g,x+1.3,y-2.5,a,hx+1.3,hy+1.3,ink);
  rib(g,x,y,a,hx,hy,shade(c,.59));
  rib(g,face.x,face.y,a,hx-.9,hy-.8,c);
  if(b.type==='beam'){
   path(g,[p(-hx+3,hy-1),p(hx-3,hy-1)],ice,1.8);
   if(!low){for(let d=-hx+7;d<hx-4;d+=12){path(g,[p(d-3,-hy+2),p(d+1,hy-2)],shade(c,.56),3);}}
   for(const s of [-1,1]){dot(g,p(s*(hx-4),0),2.4,ink);dot(g,p(s*(hx-4),.5),1.3,honey);}
  }else if(b.type==='shoe'){
   rib(g,x,y,a,hx*.63,hy*.72,navy);
   path(g,[p(-hx*.45,0),p(0,hy*.4),p(hx*.45,0)],amber,2.1);
   dot(g,p(0,-hy*.4),1.5,ice);
  }else{
   path(g,[p(-hx+2,-hy+3),p(hx*.1,-hy*.12),p(-hx*.18,hy*.2),p(hx*.55,hy-2)],shade(c,.5),2.4);
   dot(g,p(-hx*.39,hy*.53),1.8,ice);
  }
 }
 private plate(g:Graphics,o:Obstacle,low:boolean){
  const x=o.x*U,y=o.y*U,r=o.width*U/2,h=o.height*U/2,a=o.angle*Math.PI/180;
  const age=this.clock-this.plateAt;
  const compression=age<.48?Math.exp(-age*7.5)*Math.cos(age*24):0;
  const lift=2.2-4.8*compression,p=(dx:number,dy:number)=>local(x,y,a,dx,dy);
  const base=p(0,-h-5);rib(g,base.x,base.y,a,r-3,3.7,ink);rib(g,base.x,base.y,a,r-6,2.2,slate);
  for(const s of [-1,1]){
   const at=s*r*.52,length=h+7+lift,wire:P[]=[];
   for(let i=0;i<=8;i++){wire.push(p(at+(i===0||i===8?0:i%2===0?-4:4),-h-4+length*i/8));}
   path(g,wire,navy,4);path(g,wire,compression>.2?honey:teal,1.8);
  }
  const deck=p(0,lift+2);
  rib(g,deck.x,deck.y,a,r,h*.58,navy);
  const top=p(0,lift+3.3);rib(g,top.x,top.y,a,r-2,h*.41,compression>.24?honey:teal);
  for(const s of [-1,1]){const c=p(s*(r-6),lift+1);wheel(g,c,5.9,s*(this.clock*.35+compression*1.3),steel,low);}
  if(!low){for(const d of [-6,4]){path(g,[p(d-3,lift+1.5),p(d,lift+4),p(d+3,lift+1.5)],ice,1.35);}}
  if(age<.29){for(const d of [-.65,0,.65]){const t=age/.29;path(g,[p(d*r,9+t*8),p(d*r+d*3,13+t*21)],fade(honey,175*(1-t)),1.8);}}
 }
 private gate(g:Graphics,o:Obstacle,low:boolean){
  const x=o.x*U,y=o.y*U,r=o.width*U/2,h=o.height*U/2;
  const age=this.openAt===-1?-1:this.openAt===-4?10:this.clock-this.openAt;
  const t=age<0?0:clamp(age/.52),open=t*t*(3-2*t),frame=age<0?slate:teal;
  path(g,[pt(x-r-5,y-h-4),pt(x+r+5,y-h-4)],fade(slate,95),1.8);
  for(const s of [-1,1]){
   const outer=x+s*(r-.8),inner=x+s*open*(r-4),w=Math.abs(outer-inner)/2,cx=(outer+inner)/2;
   if(w>1.65){
    rib(g,cx,y,0,w,h,ink,3);rib(g,cx,y+1.2,0,w-.75,h-1.7,slate,2);
    path(g,[pt(inner+s*.75,y+h-1.5),pt(outer-s*2,y+h-1.5)],steel,1.5);
    if(w>5){const cy=y+.5,cap=Math.min(5,w-1);
     path(g,[pt(cx+s*cap,cy+4),pt(cx,cy),pt(cx+s*cap,cy-4)],age<0?amber:honey,2);}
   }
   rib(g,x+s*(r+1),y-1,0,3.9,h+3,ink);wheel(g,pt(x+s*(r+3),y),8.3,s*(this.clock*.20+open*3.3),frame,low);
  }
  if(age<0){const glow=.5+.5*Math.sin(this.clock*2.4);dot(g,pt(x,y+1),2.6,fade(amber,125+95*glow));}
  else if(age<.52){for(const s of [-1,1]){const c=pt(x+s*(r+2),y);arc(g,c,8+23*t,Math.PI*t+s,.9,fade(teal,190*(1-t)),2);}}
 }
 private signal(g:Graphics,src:P,dst:P,low:boolean,active:boolean,gate=false){
  const dx=dst.x-src.x,dy=dst.y-src.y,len=Math.hypot(dx,dy);if(len<40){return;}
  const ux=dx/len,uy=dy/len,nx=-uy,ny=ux;const along=(t:number)=>{
   const bend=Math.sin(t*Math.PI)*Math.min(14,len*.10);
   return pt(src.x+dx*t+nx*bend,src.y+dy*t+ny*bend);
  };
  const col=gate?teal:amber,K=low?7:13;
  for(let i=0;i<K;i++){const t=.08+.82*i/K;path(g,[along(t),along(t+.54/K)],fade(col,gate?45:57),1.4);}
  if(!active){return;}
  const age=this.clock-this.keyAt,flash=age<.78,pulses=low?1:2;
  for(let i=0;i<pulses;i++){
   const phase=flash?clamp((age-i*.11)/.48):(.15*this.clock+i/pulses)%1;
   if(phase<=0||phase>=1){continue;}const q=along(.08+phase*.84),p=along(clamp(.08+phase*.84-(flash?.055:.026)));
   path(g,[p,q],fade(col,flash?225:126),flash?4:2);dot(g,q,flash?2.6:1.8,flash?honey:col);
  }
 }
 private rail(g:Graphics,key:P,low:boolean){
  const l=this.world.layout,amp=l.moveAmplitude*U;if(amp<1){return;}
  const src=this.key0,dx=l.moveAxis==='x'?1:0,dy=1-dx,p=(u:number,v:number)=>pt(src.x+u*dx-v*dy,src.y+u*dy+v*dx);
  const frozen=this.world.session.freezeUntil>this.world.session.tick,c=frozen?ice:aqua;
  const left=p(-amp-20,-5),right=p(amp+20,-5);path(g,[left,right],ink,9);path(g,[left,right],slate,4);
  if(!low){for(let d=-amp-14;d<=amp+15;d+=10){path(g,[p(d,-8),p(d,-2)],navy,2);}}
  for(const s of [-1,1]){wheel(g,p(s*(amp+19),-5),7,s*(frozen?0:this.clock*1.7),c,low);}
  path(g,[pt(key.x-dx*18+dy*6,key.y-dy*18-dx*6),pt(key.x+dx*18+dy*6,key.y+dy*18-dx*6)],c,5);
 }
 private magnet(g:Graphics,c:P,low:boolean){
  const balls=this.world.projectiles;
  const pulling=balls.some(b=>Math.hypot(b.x-c.x,b.y-c.y)<120);
  const sp=1.0,clock=this.clock;
  for(let i=0;i<(low?2:3);i++){
   const p=(clock*.38*sp+i/(low?2:3))%1,r=33+82*(1-p);
   const col=fade(i%2?rose:purple,(pulling?115:62)*Math.sin(Math.PI*p)+10);
   arc(g,c,r,clock*.34+i*2,1.48,col,pulling?2.4:1.45,10,true);
   arc(g,c,r,clock*.34+i*2+Math.PI,1.48,col,pulling?2.4:1.45,10,true);
  }
  if(!low){for(let i=0;i<5;i++){const p=(clock*.34+i*.217)%1,a=i*2.40+.83*p,r=108-76*p;
   const q=pt(c.x+Math.cos(a)*r,c.y+Math.sin(a)*r);
   if(q.x>3&&q.x<597&&q.y>3&&q.y<597){dot(g,q,1.4,fade(purple,65+80*Math.sin(Math.PI*p)));}}}
  for(const b of balls){const dx=b.x-c.x,dy=b.y-c.y,d=Math.hypot(dx,dy);if(d<26||d>=120){continue;}
   const t=(clock*2.7)%1,r=30+(d-30)*(1-t),nx=-dy/d,ny=dx/d;
   const q=pt(c.x+dx*r/d+5*nx*Math.sin(t*Math.PI),c.y+dy*r/d+5*ny*Math.sin(t*Math.PI));
   path(g,[pt(q.x+dx*5/d,q.y+dy*5/d),q],ice,2.4);dot(g,q,1.8,purple);
  }
 }
 private badges(g:Graphics,c:P,kinds:Kind[],low:boolean){
  const highlight=this.clock-this.keyAt<.5,angle=this.clock*.52,identity:Partial<Record<Kind,Color>>={energy:amber,split:rose,gate:teal,support:steel,move:aqua,magnet:purple,plate:teal};
  const sigs:Kind[]=kinds.filter(k=>k!=='plate');if(!sigs.length){sigs.push('plate');}
  for(let i=0;i<sigs.length;i++){
   const m=sigs[i],col=identity[m]||ice,a=angle+TAU*i/sigs.length;
   arc(g,c,29,a,Math.min(2.15,TAU/sigs.length*.68),fade(col,highlight?243:174),highlight?3:2.2,7);
   const b=pt(c.x+29*Math.cos(a+.05),c.y+29*Math.sin(a+.05));dot(g,b,highlight?3:2.2,col);
  }
  // Color is not the sole identifier: each socket carries its own stamped symbol.
  for(let i=0;i<Math.min(sigs.length,low?1:2);i++){
   const m=sigs[i],col=identity[m]||ice,b=pt(c.x+(i===0?24:-24),c.y+24),p=(x:number,y:number)=>pt(b.x+x,b.y+y);
   dot(g,b,6.8,ink);dot(g,b,5.6,shade(col,.45));
   if(m==='energy'){path(g,[p(1.8,3.6),p(-1.8,.5),p(1.4,.5),p(-1.5,-3.3)],honey,1.7);}
   else if(m==='magnet'){path(g,[p(-2.3,2.7),p(-2.3,-.5),p(-1.2,-2),p(1.2,-2),p(2.3,-.5),p(2.3,2.7)],ice,1.65);}
   else if(m==='split'){path(g,[p(0,-3),p(0,0),p(-2.7,2.7)],col,1.65);path(g,[p(0,0),p(2.7,2.7)],ice,1.65);}
   else if(m==='support'){path(g,[p(-3,2),p(3,2)],ice,1.65);path(g,[p(0,2),p(0,-2),p(-2.6,-2)],col,1.6);}
   else if(m==='gate'){dot(g,p(-1.7,1),1.5,honey);path(g,[p(-1,.3),p(2.6,-2.2),p(3,-1)],ice,1.35);}
   else if(m==='plate'){path(g,[p(-3,-2.5),p(-1,2.5),p(1,-2.5),p(3,2.5)],ice,1.45);}
   else{path(g,[p(-3,0),p(3,0),p(1,2)],ice,1.6);}
  }
  if(highlight&&!low){const p=(this.clock-this.keyAt)/.5;arc(g,c,31+31*p,angle,TAU,fade(ice,180*(1-p)),2,16);}
 }
 /** Draw on the target layer before cores. Geometry and time are presentation-only. */
 draw(g:Graphics,dt:number,low=false){
  const w=this.world,l=w.layout;if(!l.kinds.length){return;}
  this.update(w.session.phase==='paused'?0:dt);
  const k=this.traced.get(l.key)!,target=this.traced.get(l.secondary),c=pt(k.x*U,k.y*U),age=this.clock-this.keyAt;
  if(l.kinds.includes('energy')&&target&&(k.hp>0||age<.78)){
   this.signal(g,c,pt(target.x*U,target.y*U),low,true);
  }
  if(l.kinds.includes('move')&&k.hp>0){this.rail(g,c,low);}
  if(l.kinds.includes('magnet')&&k.hp>0){this.magnet(g,c,low);}
  if(l.kinds.includes('support')&&this.collapse<0){
   if(Math.hypot(c.x-this.mount.x,c.y-this.mount.y)>48){this.signal(g,c,this.mount,low,true,true);}
   const cap=low?1:3;let n=0;
   for(const [id] of this.falls){const t=this.traced.get(id)!;if(t.hp<=0||t.y*U<=this.mount.y+12||n++>=cap){continue;}
    const dx=clamp(t.x*U-this.mount.x,-this.reach+5,this.reach-5);const from=pt(this.mount.x+dx,this.mount.y+7),to=pt(t.x*U,t.y*U-22);
    const len=Math.hypot(to.x-from.x,to.y-from.y),ticks=Math.min(16,Math.max(2,Math.ceil(len/14)));
    for(let i=0;i<ticks;i++){const s=i/ticks,e=Math.min(1,(i+.48)/ticks);
     path(g,[pt(from.x+(to.x-from.x)*s,from.y+(to.y-from.y)*s),pt(from.x+(to.x-from.x)*e,from.y+(to.y-from.y)*e)],fade(steel,85),1.3);}
   }
  }
  for(const b of this.boxes){this.drawBox(g,b,low);}
  for(const o of l.obstacles){
   if(o.kind==='plate'){this.plate(g,o,low);}else{
    if(this.openAt===-1||age<.8){this.signal(g,c,pt(o.x*U,o.y*U),low,true,true);}
    this.gate(g,o,low);
   }
  }
  if(k.hp>0){this.badges(g,c,l.kinds,low);}
  if(l.kinds.includes('split')&&k.hp>0){
   for(const s of [-1,1]){
    const d=26+2*Math.sin(this.clock*3),q=pt(c.x+s*d,c.y+15);
    path(g,[pt(q.x-s*4,q.y-4),q,pt(q.x+s*.5,q.y-4)],rose,2);
   }
  }
  const splitAge=this.clock-this.splitAt;
  if(splitAge<.46){
   for(const d of [-.48,.48]){
    const a=this.splitAngle+d,t=splitAge/.46,r=13+t*65,c=this.splitAtPos;
    const q=local(c.x,c.y,a,r,0),tail=local(c.x,c.y,a,r-12*(1-t),0);
    path(g,[tail,q],fade(rose,235*(1-t)),3);arc(g,q,2+9*t,a-.7,1.4,fade(ice,200*(1-t)),2,5);
   }
  }
  for(const p of this.puffs){
   const t=p.age/.34;for(const s of [-1,1]){
    const a=pt(p.x+s*(3+p.l*t*.62),p.y+2+Math.sin(t*Math.PI)*5);
    path(g,[a,pt(a.x+s*(2+p.l*.34*(1-t)),a.y+3*(1-t))],fade(honey,200*(1-t)),2);
   }
  }
 }
}
