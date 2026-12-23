// Tests the production Graphics routines and real EnergyWorld; no engine build, asset generation or WeChat SDK.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';import path from 'node:path';import {fileURLToPath,pathToFileURL} from 'node:url';import {createRequire} from 'node:module';
const here=path.dirname(fileURLToPath(import.meta.url)),src=path.resolve(here,'../../assets/scripts/energy'),req=createRequire(import.meta.url),ts=req('typescript');
globalThis.box2d=req(path.join(path.dirname(req.resolve('@cocos/box2d')),'build/box2d/box2d.umd.js'));
const shim=pathToFileURL(path.join(here,'cc-shim.mjs')).href,{Graphics}=await import(shim);
const loadFile=(name,deps={})=>{
 const res=ts.transpileModule(readFileSync(path.join(src,name+'.ts'),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext},reportDiagnostics:true});
 assert.equal(res.diagnostics.length,0);
 const js=res.outputText.replace(/from\s*['"]([^'"]+)['"]/g,(all,k)=>"from '"+(k==='cc'?shim:deps[k]||k)+"'");
 return 'data:text/javascript;base64,'+Buffer.from(js).toString('base64');
};
const {EnergyView}=await import(loadFile('EnergyView')),{ENERGY_LEVELS}=await import(loadFile('EnergyLevels'));
const {EnergyWorld}=await import(loadFile('EnergyWorld',{'./EnergyTypes':loadFile('EnergyTypes')}));
const kinds=['red','blue','yellow','green','purple','rainbow','mirror','super','ice','pierce','plain'];
function sane(g){for(const o of g.ops){assert.doesNotMatch(o.color,/NaN|undefined|Infinity/);
 if(o.type==='stroke')assert.ok(Number.isFinite(o.width)&&o.width>0);
 for(const c of o.path){for(const value of c.slice(1))assert.ok(Number.isFinite(value),'bad coordinate '+JSON.stringify(c));if(c[0]==='arc')assert.ok(c[3]>0);}}}
const test=(name,fn)=>{fn();pass++;console.log('PASS '+name);};let pass=0;
const geom=g=>JSON.stringify(g.ops.map(o=>o.path)),snap=g=>JSON.stringify(g.ops);
const tray=(nodes=[],walls=[])=>({id:1,theme:'popcorn-skewer',name:'test',hint:'',subtitle:'',nodes,walls,strokes:2,maxLinks:5,maxLength:730});
function board(v,world,path=[],ids=[]){const g=new Graphics();v.draw(g,world,path,ids);sane(g);return g;}
function fx(v,events,dt=.11){const g=new Graphics();v.clear();v.emit(events);v.update(dt);v.drawEffects(g);sane(g);return g;}
const sizes=[],densePaints=[],densePath=[],stormPaint=[],denseRoute=[];
const skins=['classic','sherbet','aurora','royal'],fusions=['thunder','vortex','nova','echo','rainbow'];
const pathCount=g=>g.ops.reduce((sum,o)=>sum+o.path.length,0);
const bounds=o=>{const xy=o.path.filter(p=>p.length>=3);return [Math.max(...xy.map(p=>p[1]))-Math.min(...xy.map(p=>p[1])),Math.max(...xy.map(p=>p[2]))-Math.min(...xy.map(p=>p[2]))];};

for(const low of [false,true]){
 const tag=low?'low':'normal',v=new EnergyView(()=>low),empty=new EnergyWorld(tray()),base=board(v,empty);
 test(tag+' each of eleven real energy kinds has its own silhouette/ink, not merely its own color',()=>{
  const all=new Set();for(const kind of kinds){
   const w=new EnergyWorld(tray([{id:'c',kind,x:300,y:360,radius:23}]));
   const g=board(v,w);all.add(JSON.stringify(g.ops.slice(base.ops.length).map(o=>o.path)));
  }assert.equal(all.size,kinds.length);
 });
 test(tag+' all ten recipes change the collectible silhouette, gold objective seal and HP bars remain readable',()=>{
  const all=new Set();let max=0;
  for(const level of ENERGY_LEVELS){const g=board(v,new EnergyWorld(level));max=Math.max(max,g.ops.length);
   const test={...tray(),id:level.id,theme:level.theme},base=board(v,new EnergyWorld(test));
   const world=new EnergyWorld({...test,nodes:[{id:'g',kind:'plain',x:300,y:360,radius:19,goal:true,hp:2}]});
   const target=board(v,world);all.add(JSON.stringify(target.ops.slice(base.ops.length).map(o=>o.path)));
   world.nodes[0].hp=1;assert.notEqual(snap(board(v,world)),snap(target),'one HP lost');
   world.nodes[0].active=false;assert.equal(snap(board(v,world)),snap(base),'no ghost objective');
  }assert.equal(all.size,10);sizes.push(max);
 });
 test(tag+' draw actual clipped path, identify its direction and ordinal badges; invalid finite input cannot poison Graphics',()=>{
  const level=tray([{id:'a',kind:'green',x:100,y:180},{id:'b',kind:'red',x:222,y:188},{id:'c',kind:'yellow',x:490,y:188}],
   [{id:'wall',x:340,y:188,w:15,h:130}]),w=new EnergyWorld(level);
  const pre=w.preview([{x:100,y:180},{x:225,y:188},{x:490,y:188}]);
  assert.ok(pre.blocked);assert.deepEqual(pre.ids,['a','b']);assert.ok(pre.points.at(-1).x<350);
  const g=board(v,w,pre.points,pre.ids),neutral=board(v,w,pre.points,[]);
  assert.notEqual(geom(g),geom(neutral));assert.notEqual(geom(g),geom(board(v,w,pre.points,[...pre.ids].reverse())));
  const wash=new Set(g.ops.map(o=>o.color));assert.ok(wash.size>16);
  assert.doesNotThrow(()=>board(v,w,[...pre.points,{x:NaN,y:1}],pre.ids));
 });
 test(tag+' real spark and magnetic tethers touch both exact mapped endpoints; travel head advances to correct target',()=>{
  const raw={x:121,y:213,tx:391,ty:226,color:'green'};
  for(const kind of ['pull','spark']){const g=fx(v,[{...raw,kind}]);
   assert.ok(g.ops.some(o=>o.path.some(p=>p[0]==='moveTo'&&p[1]===-179&&p[2]===-147)
    &&o.path.some(p=>p[0]==='lineTo'&&p[1]===91&&p[2]===-134)));}
  const early=fx(v,[{...raw,kind:'travel'}],.015),later=fx(v,[{...raw,kind:'travel'}],.20);
  const head=g=>g.ops.flatMap(o=>o.path).find(p=>p[0]==='arc')[1];assert.ok(head(early)<head(later));assert.ok(head(later)<=91);
 });
 test(tag+' eight event families have different geometry; blast scales to the real radius and no effect outlives its event',()=>{
  const events=['travel','hit','burst','pull','spark','freeze','boost','clear'],shapes=new Set();for(const kind of events)shapes.add(geom(fx(v,[{kind,x:300,y:360,tx:370,ty:400,radius:40,color:'red'}])));
  assert.equal(shapes.size,8);
  const far=(r)=>Math.max(...fx(v,[{kind:'burst',x:300,y:360,radius:r,color:'red'}],.23).ops.flatMap(o=>o.path).filter(cmd=>cmd.length>=3).map(cmd=>Math.hypot(cmd[1],cmd[2])));
  assert.ok(Math.abs(far(150)/far(60)-2.5)<.01);
  const glaze=fx(v,[{kind:'burst',x:300,y:360,radius:120,color:'red'}],.06);
  assert.ok(glaze.ops.some(o=>o.type==='fill'&&o.path.filter(c=>c[0]==='closePath').length>=3&&/,0\./.test(o.color)),'broad translucent broken wave');
  assert.ok(glaze.ops.some(o=>o.type==='fill'&&o.path.some(c=>c[0]==='closePath')&&o.path.length<25),'local flash');
  const edge=fx(v,[{kind:'burst',x:4,y:6,radius:100,color:'super'}],.14);
  assert.ok(edge.ops.flatMap(o=>o.path).every(p=>p.length<3||Math.abs(p[1])<=300&&Math.abs(p[2])<=360),'no overflow out of the board');
  for(let k=0;k<120;k++)v.update(1/60);const g=new Graphics();v.drawEffects(g);assert.equal(g.ops.length,0);
 });
 test(tag+' a real route from energy engine creates contact/fan-out VFX and the board removes exactly spent nodes',()=>{
  const w=new EnergyWorld(ENERGY_LEVELS[0]),before=board(v,w);assert.ok(w.commit(ENERGY_LEVELS[0].solution[0]));let hit=0,clear=0,burst=0,drawn=0;
  const layer=new Graphics();for(let i=0;i<900&&w.phase==='resolving';i++){w.update(1/60);const q=w.drainEvents();for(const e of q){if(e.kind==='hit')hit++;if(e.kind==='clear')clear++;if(e.kind==='burst')burst++;}
   v.emit(q);v.update(1/60);v.drawEffects(layer);sane(layer);drawn+=layer.ops.length;}
  assert.ok(hit>3&&clear>3&&burst>0&&drawn>20);assert.equal(w.phase,'won');assert.ok(board(v,w).ops.length<before.ops.length);
 });
 test(tag+' thousand-event stress remains bounded, pause holds geometry and clear removes all active marks',()=>{
  const events=Array.from({length:1000},(_,i)=>({kind:['clear','spark','pull'][i%3],x:50+i%455,y:73+i%589,tx:163,ty:235,id:'n'+i,color:kinds[i%kinds.length]}));
  const g=fx(v,[...events,{kind:'hit',x:NaN,y:9}]);stormPaint.push(g.ops.length);assert.ok(g.ops.length>10&&g.ops.length<250);
  const before=geom(g);v.update(0);v.drawEffects(g);assert.equal(geom(g),before);
  v.clear();v.drawEffects(g);assert.equal(g.ops.length,0);
 });
 test(tag+' actual contact squashes width and height in opposite directions, settles, and does not move the physics body',()=>{
  v.clear();const w=new EnergyWorld(tray([{id:'jelly',kind:'red',x:310,y:371,radius:22}])),empty=board(v,new EnergyWorld(tray()));
  const base=board(v,w),idx=empty.ops.length+(low?1:2),before=bounds(base.ops[idx]),stationary=[w.nodes[0].x,w.nodes[0].y,w.nodes[0].radius];
  assert.ok(base.ops.some(o=>o.color.includes(',0.')&&o.type==='fill'),'actual translucent coat or specular');
  v.emit([{kind:'hit',id:'jelly',x:310,y:371,radius:22,color:'red'}]);v.update(.047);
  const after=bounds(board(v,w).ops[idx]);assert.ok(after[0]>before[0]+1&&after[1]<before[1]-1);
  assert.deepEqual([w.nodes[0].x,w.nodes[0].y,w.nodes[0].radius],stationary);
  v.update(.25);assert.equal(snap(board(v,w)),snap(base));v.clear();
 });
 test(tag+' four equipped skins alter the real gesture AND travelling syrup; collection preview cannot equip itself',()=>{
  const path=[{x:35,y:60},{x:188,y:100},{x:260,y:160},{x:270,y:300}],routes=new Set(),heads=new Set(),swatches=new Set();
  const world=new EnergyWorld(tray());for(const skin of skins){
   v.setSkin(skin);const layer=board(v,world,path);routes.add(snap(layer));
   heads.add(snap(fx(v,[{kind:'travel',x:80,y:131,tx:300,ty:200,color:'red'}],.09)));
   const sample=new Graphics();v.drawSkinSample(sample,skin);sane(sample);swatches.add(snap(sample));
  }assert.equal(routes.size,4);assert.equal(heads.size,4);assert.equal(swatches.size,4);
  const last=snap(board(v,world,path));v.drawSkinSample(new Graphics(),'sherbet');v.setSkin('invalid');assert.equal(snap(board(v,world,path)),last);
  v.setSkin('classic');v.clear();
 });
 test(tag+' five fusions have five real shapes, time evolution, source-sized footprint and matched compendium signatures',()=>{
  const bodyShapes=new Set(),icons=new Set();for(const fusion of fusions){
   const e={kind:'fusion',fusion,x:300,y:360,tx:242,ty:382,radius:88};
   const early=fx(v,[e],.07),late=fx(v,[e],.32);assert.ok(early.ops.length>1&&late.ops.length>1);
   assert.notEqual(geom(early),geom(late));bodyShapes.add(geom(late));
   v.clear();const icon=new Graphics();v.drawFusionSample(icon,fusion,29);sane(icon);icons.add(geom(icon));
   assert.equal(fx(v,[]).ops.length,0,'no reaction just because two cores are adjacent');
   const clipped=fx(v,[{...e,x:2,y:2,tx:35,ty:24,radius:220}],.12);assert.ok(clipped.ops.flatMap(o=>o.path).every(p=>p.length<3||Math.abs(p[1])<=300&&Math.abs(p[2])<=360));
  }assert.equal(bodyShapes.size,5);assert.equal(icons.size,5);
  const small=fx(v,[{kind:'fusion',fusion:'thunder',x:300,y:360,radius:25}],.17),
   big=fx(v,[{kind:'fusion',fusion:'thunder',x:300,y:360,radius:75}],.17);
  assert.ok(Math.abs(bounds(big.ops[0])[0]/bounds(small.ops[0])[0]-3)<.02);
 });
 test(tag+' 5/10/20/30 all have a distinct, local combo signature; off-threshold values cannot manufacture rewards',()=>{
  const sig=new Set();for(const tier of [5,10,20,30]){v.clear();v.milestone(tier,381,339);v.update(.12);
   const g=new Graphics();v.drawEffects(g);sane(g);assert.ok(g.ops.length>0);sig.add(geom(g));
   for(const cmd of g.ops.flatMap(o=>o.path)){if(cmd.length<3){continue;}assert.ok(Math.abs(cmd[1]-81)<100&&Math.abs(cmd[2]+21)<100,'local to the real contact');}
  }assert.equal(sig.size,4);v.clear();for(const n of [0,4,9,19,29,31,NaN])v.milestone(n,100,300);
  const g=new Graphics();v.drawEffects(g);assert.equal(g.ops.length,0);
 });
 test(tag+' gate pairing, keyhole and true opened/blocked events are legible; a pause does not make disabled nodes reappear',()=>{
  const w=new EnergyWorld(tray([{id:'in',kind:'blue',portal:'plum',x:120,y:200},{id:'out',kind:'purple',portal:'plum',x:420,y:541},{id:'lock',kind:'plain',lockColor:'red',goal:true,x:300,y:340}]));
  const body=w.nodes.find(b=>b.id==='lock'),locked=board(v,w);assert.ok(w.isLocked(body));const key=body.lockColor;delete body.lockColor;
  const open=board(v,w);assert.notEqual(geom(locked),geom(open));body.lockColor=key;w.nodes[0].portal=undefined;w.nodes[1].portal=undefined;
  assert.notEqual(geom(locked),geom(board(v,w)));
  const e={kind:'lock',x:300,y:340,radius:22,color:'red'};assert.notEqual(geom(fx(v,[e])),geom(fx(v,[{...e,open:true}])));
  const gate=fx(v,[{kind:'portal',x:120,y:200,tx:420,ty:541,color:'mirror',radius:24}]);
  assert.ok(gate.ops.length>=2);assert.notEqual(geom(gate),geom(fx(v,[{kind:'spark',x:120,y:200,tx:420,ty:541}])));
  v.clear();w.nodes.forEach(n=>n.active=false);assert.equal(snap(board(v,w)),snap(board(v,new EnergyWorld(tray()))));
 });
 test(tag+' verified 80-node crowded tray: every node back in the right place, bounded paints and an unchanged idle frame costs zero redraws',()=>{
  const nodes=Array.from({length:80},(_,i)=>({id:'k'+i,kind:kinds[i%kinds.length],x:39+(i%10)*58,y:39+Math.floor(i/10)*87,radius:15+i%3,goal:i%4===0,hp:i%14===1?2:1}));
  const w=new EnergyWorld(tray(nodes)),g=board(v,w),paths=pathCount(g);densePaints.push(g.ops.length);densePath.push(paths);
  assert.equal(w.nodes.filter(n=>n.active).length,80);assert.ok(g.ops.length<(low?240:380),'actual paints: '+g.ops.length);
  assert.ok(paths<(low?35000:80000),'actual path ops: '+paths);
  const circle=n=>g.ops.some(o=>o.path.some(p=>p.length>=3&&Math.abs(p[1]-(n.x-300))<n.radius+4&&Math.abs(p[2]-(n.y-360))<n.radius+6));
  assert.ok(w.nodes.every(circle));
  const before=g.ops;v.update(1/60);v.draw(g,w);assert.equal(g.ops,before,'same Graphics geometry retained at idle');
  w.nodes[0].x+=3;v.draw(g,w);assert.notEqual(g.ops,before,'actual moved body invalidates');
  const path=Array.from({length:540},(_,i)=>({x:50+i*.86,y:350+180*Math.sin(i*.03)})),route=board(v,w,path,nodes.slice(0,8).map(q=>q.id));
  denseRoute.push(route.ops.length);assert.ok(pathCount(route)-paths<6500);
  const all=new Set();for(const k of kinds){v.drawCoreSample(g,k,1.7);sane(g);all.add(geom(g));}assert.equal(all.size,11);
  v.clear();
 });
 test(tag+' hand-illustrated identity fits its home plate, independent of box/play layers',()=>{
  const g=new Graphics();v.drawIdentity(g);sane(g);assert.ok(g.ops.length>22);
  assert.ok(g.ops.flatMap(o=>o.path).every(p=>p[0]==='closePath'||Math.abs(p[1])<151&&Math.abs(p[2])<77));
 });
}
test('low detail reduces peak board paint operations while retaining every rule-bearing shape',()=>assert.ok(sizes[1]<sizes[0]));
test('lower-detail 80-node tray reduces both paints and total path work',()=>{assert.ok(densePaints[1]<densePaints[0]);assert.ok(densePath[1]<densePath[0]*.78);});
console.log(pass+' energy view checks passed. Normal/low: peak authored tray '+sizes.join('/')+' paints; 80-node fixture '+densePaints.join('/')+' paints ('+densePath.join('/')+' path ops); same tray + 540-point gesture + 8 badges '+denseRoute.join('/')+' paints; 1,000-event storm '+stormPaint.join('/')+' paints. Source adapter, not device FPS.');
