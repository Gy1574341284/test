// Replays the real TS circuit in memory. No project export, browser UI mocks, random puzzle solver or WeChat SDK.
import assert from 'node:assert/strict';
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createRequire} from 'node:module';
const rq=createRequire(import.meta.url),ts=rq('typescript'),src=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../assets/scripts/energy');
const modules=new Map();
function load(name){
 if(modules.has(name)){return modules.get(name);}
 const m={exports:{}},js=ts.transpileModule(fs.readFileSync(path.join(src,name+'.ts'),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
 new Function('module','exports','require',js)(m,m.exports,s=>s.startsWith('./')?load(s.slice(2)):rq(s));
 modules.set(name,m.exports);return m.exports;
}
const {EnergyWorld}=load('EnergyWorld'),pass=[];
function test(name,fn){fn();pass.push(name);console.log('PASS',name);}
const p=(x,y)=>({x,y});
const n=(id,kind,x,y,goal=false,hp=1,extra={})=>({id,kind,x,y,goal,hp,...extra});
const spare=()=>n('remote','plain',560,675,true,4);
const level=(nodes,extra={})=>({id:1,name:'糖果电路试盘',subtitle:'',theme:'candy',hint:'',strokes:2,maxLinks:7,maxLength:1050,nodes,...extra});
const body=(w,id)=>w.nodes.find(n=>n.id===id);
const short=(x,y)=>[p(x-18,y),p(x+18,y)];
function finish(w,fps=60){const events=[...w.drainEvents()];let f=0;while(w.phase==='resolving'&&f++<fps*18){w.update(1/fps);events.push(...w.drainEvents());}assert.notEqual(w.phase,'resolving','finite event queue');return events;}
function run(l,stroke,props=[],fps=60){const w=new EnergyWorld(l);for(const v of props){assert(w.arm(v));}assert(w.commit(stroke));return {w,ev:finish(w,fps)};}
const barrier=(id,x,y,w=20,h=145)=>({id,x,y,w,h});

test('swept geometry gives the same ordered hits for sparse and dense fingers; taps, misses and outside starts cost nothing',()=>{
 const l=level([n('a','plain',100,120),n('b','plain',210,120),n('c','plain',330,120,true)]),w=new EnergyWorld(l);
 const sparse=[p(40,120),p(375,120)],dense=Array.from({length:68},(_,i)=>p(40+5*i,120));
 assert.deepEqual(w.preview(sparse).ids,['a','b','c']);assert.deepEqual(w.preview(dense).ids,w.preview(sparse).ids);
 for(const stroke of [[p(100,120)],[p(100,120),p(104,121)],short(30,295),[p(-3,120),p(200,120)],[]]){
  assert(!w.commit(stroke));assert.equal(w.strokes,2);
 }
 const snap=JSON.stringify(l);assert(w.commit(sparse));assert(!w.commit(sparse));assert.equal(w.strokes,1);
 const ev=finish(w);assert.equal(w.phase,'won');assert.deepEqual(ev.filter(e=>e.kind==='hit').map(e=>e.id),['a','b','c']);
 assert.equal(JSON.stringify(l),snap,'source plan must not be mutated');
});
test('ink clips on board/length/link limits and keeps bends; drawing a diagonal chord does not secretly select a corner',()=>{
 const l=level([n('a','plain',60,80),n('bend','plain',60,230),n('b','plain',240,230,true),n('between','plain',150,155)],{maxLinks:2,maxLength:700}),w=new EnergyWorld(l);
 const corner=w.preview([p(50,60),p(60,230),p(250,230)]),chord=w.preview([p(50,60),p(250,230)]);
 assert.deepEqual(corner.ids,['a','bend']);assert(corner.truncated);assert.deepEqual(chord.ids,['a','between']);
 const clipped=new EnergyWorld({...l,maxLength:70}).preview([p(50,80),p(590,80)]);assert.equal(clipped.length,70);assert.deepEqual(clipped.points.at(-1),p(120,80));
 const bound=w.preview([p(550,400),p(650,500),p(100,400)]);assert.deepEqual(bound.points.at(-1),p(600,450));assert(bound.truncated);
});
test('dividers block both the finger and secondary links; direct pierce must be acquired before the separator',()=>{
 const walls=[barrier('gate',190,240),barrier('gate2',354,240)],a=[p(55,240),p(490,240)];
 const cells=k=>[n('key',k,115,240),n('first','plain',245,240,true),n('last','plain',422,240,true)];
 const closed=new EnergyWorld(level(cells('blue'),{walls}));const out=closed.preview(a);
 assert.deepEqual(out.ids,['key']);assert(out.blocked);assert.equal(out.points.at(-1).x,180);assert(closed.commit(a));finish(closed);assert.equal(closed.remaining,2);
 const open=new EnergyWorld(level(cells('pierce'),{walls}));const pic=open.preview(a);assert.deepEqual(pic.ids,['key','first']);assert.deepEqual(pic.piercedWalls,['gate']);assert(pic.blocked);assert(open.commit(a));finish(open);assert.equal(open.remaining,1);
 const active=run(level(cells('red'),{walls}),a,['pierce']).w;assert.equal(body(active,'first').hp,0);assert.equal(body(active,'last').hp,1);
 const sides=level([n('blast','super',150,240),n('hidden','plain',220,240,true),spare()],{walls});assert.equal(body(run(sides,short(150,240)).w,'hidden').hp,1);
});
test('purple before red reaches and breaks distant two-layer goal; reversing the exact same line loses',()=>{
 const l=level([n('rose','purple',155,200),n('pepper','red',245,200),n('prize','plain',245,345,true,2)],{strokes:1});
 const path=[p(135,200),p(265,200)],f=run(l,path),r=run(l,[...path].reverse());
 assert.equal(f.w.phase,'won');assert.equal(r.w.phase,'lost');assert.equal(body(r.w,'prize').hp,2);
 assert.equal(f.ev.find(e=>e.kind==='burst')?.radius,168);assert.equal(r.ev.find(e=>e.kind==='burst')?.radius,112);
});
test('blue splits toward two actual nearby receivers; yellow can bridge three short gaps but no fourth or distant goal',()=>{
 const blue=level([n('fork','blue',220,240),n('A','plain',220,295,true),n('B','plain',270,285,true),n('C','plain',280,315,true),spare()]);
 const split=run(blue,short(220,240));assert.deepEqual(split.ev.filter(e=>e.kind==='spark').map(e=>e.id),['A','B']);assert.equal(body(split.w,'C').hp,1);
 const relay=level([n('relay','yellow',90,120),...[1,2,3,4].map(i=>n('r'+i,'plain',90+i*110,120,true)),spare()]);
 const e=run(relay,short(90,120));assert.deepEqual(e.ev.filter(v=>v.kind==='spark').map(v=>v.id),['r1','r2','r3']);assert.equal(body(e.w,'r4').hp,1);assert.equal(body(e.w,'remote').hp,4);
});
test('green really moves chips into a later red burst; reversed order leaves a live chip, no fictional position-only FX',()=>{
 const l=level([n('net','green',240,250),n('pop','red',310,250),n('bean','plain',175,325,true)],{strokes:1});
 const path=[p(223,250),p(330,250)],a=run(l,path),b=run(l,[...path].reverse());
 assert.equal(a.w.phase,'won');assert.equal(b.w.phase,'lost');assert(body(a.w,'bean').x>200);assert(body(b.w,'bean').x>200);
 assert(a.ev.some(e=>e.kind==='pull'&&e.id==='bean'&&e.tx===175&&e.ty===325));
});
test('rainbow links two distinct chip families; super impact has larger reach and twice the damage',()=>{
 const l=level([n('start','plain',230,230),n('a','plain',230,285,true,2),n('b','plain',272,280,true,2),n('c','ice',230,315),spare()]);
 const a=run(l,short(230,230),['rainbow']);
 assert.deepEqual(a.ev.filter(e=>e.kind==='spark'&&e.color==='rainbow').map(e=>e.id),['a','c']);assert.equal(body(a.w,'a').hp,1);assert.equal(body(a.w,'b').hp,2);
 const far=level([n('anchor','plain',160,210),n('t','plain',160,360,true,2)]);assert.equal(run(far,short(160,210),['super']).w.phase,'won');
});
test('mirror copies the bent path, not nearest goals: only actual reflected intersections hit and mirrored dividers clip it',()=>{
 const path=[p(80,100),p(100,210),p(185,210)],l=level([n('m','mirror',105,210),n('ref','plain',465,210,true),n('miss','plain',468,135,true),spare()]);
 const a=run(l,path);assert.equal(body(a.w,'ref').hp,0);assert.equal(body(a.w,'miss').hp,1);assert(a.ev.some(e=>e.kind==='travel'&&e.color==='mirror'&&e.tx!==undefined));
 const block=run({...l,walls:[barrier('mirrorGate',506,160,45,16)]},path);assert.equal(body(block.w,'ref').hp,1);
 const external=run({...l,nodes:[{...l.nodes[0],kind:'plain'},...l.nodes.slice(1)]},path,['mirror']);assert.equal(body(external.w,'ref').hp,0);
});
test('armed freeze holds the real moving candy during long aiming and invalid strokes, then expires after fixed time',()=>{
 const l=level([n('button','plain',80,100),n('moving','plain',280,380,true,2,{move:{axis:'x',amplitude:40,period:1.8}}),spare()]);
 const w=new EnergyWorld(l);for(let i=0;i<9;i++){w.update(1/60);}const start=body(w,'moving').x;assert.notEqual(start,280);
 assert(w.arm('freeze'));for(let i=0;i<150;i++){w.update(1/60);}assert.equal(body(w,'moving').x,start);
 assert(!w.commit(short(50,600)));assert.deepEqual(w.armed,['freeze']);assert(w.commit(short(80,100)));assert.deepEqual(w.armed,[]);
 for(let i=0;i<150;i++){w.update(1/60);}assert.equal(body(w,'moving').x,start);w.update(1/60);assert.notEqual(body(w,'moving').x,start);
});
test('one-shot attachments do not leak, ammo grants an immediate stroke, two slots and revive cannot be farmed',()=>{
 const l=level([n('a','plain',90,120),n('b','plain',270,330),n('remain','plain',550,600,true,3)],{strokes:1});
 const w=new EnergyWorld(l);assert(w.canArm('ammo'));assert(w.arm('ammo'));assert.equal(w.strokes,2);assert(!w.canArm('ammo'));
 assert(w.arm('super'));assert(!w.canArm('rainbow'));assert.deepEqual(w.usedProps,['ammo','super']);
 assert(w.commit(short(90,120)));assert(!w.arm('magnet'));assert(finish(w).some(e=>e.kind==='burst'));
 assert(w.commit(short(270,330)));assert(!finish(w).some(e=>e.kind==='burst'));assert.equal(w.phase,'lost');
 assert(w.revive());assert.equal(w.strokes,1);assert(!w.arm('ammo'));assert(!w.revive());assert(w.commit(short(550,600)));finish(w);assert.equal(w.phase,'lost');assert(!w.revive());
});
test('bounded cascades, distinct pulse order and full rounded state match exactly across 30/60 FPS',()=>{
 const cells=[n('amp','purple',80,250),n('trigger','blue',230,250),n('red','red',225,345),
  n('relay','yellow',330,315),n('net','green',390,350),n('freeze','ice',320,414),
  ...Array.from({length:9},(_,i)=>n('chip'+i,'plain',220+(i%3)*71,445+Math.floor(i/3)*54,true,1)),spare()];
 const l=level(cells),path=[p(67,250),p(243,250)];
 const snapshot=fps=>{const r=run(l,path,['mirror','magnet'],fps);return {phase:r.w.phase,score:r.w.score,total:r.w.remaining,hits:r.w.combo,ev:r.ev,nodes:r.w.nodes.map(v=>[v.id,v.x,v.y,v.hp,v.active])};};
 assert.deepEqual(snapshot(30),snapshot(60));assert(snapshot(60).ev.length<512);
});
test('small screens receive 6 tray units of touch tolerance, and 1,400 subpixel bends cannot starve genuine core hits',()=>{
 const l=level([n('mouth','plain',70,200),n('prize','plain',465,200,true)],{maxLength:7500});
 const broad=new EnergyWorld(l);assert.deepEqual(broad.preview([p(42,223),p(105,223)]).ids,['mouth']);
 assert.deepEqual(broad.preview([p(42,225),p(105,225)]).ids,[]);
 const scribble=Array.from({length:1400},(_,i)=>p(65+.29*i,200+(i%2?2.2:-2.2)));
 const trial=run(l,scribble);assert.equal(trial.w.phase,'won');
 assert.deepEqual(trial.ev.filter(e=>e.kind==='hit').map(e=>e.id),['mouth','prize']);
 assert(trial.ev.filter(e=>e.kind==='travel').length<110,'bounded visuals must not displace gameplay tasks');
});
console.log(pass.length+' energy-world groups passed (actual source; not a device or SDK certification).');
