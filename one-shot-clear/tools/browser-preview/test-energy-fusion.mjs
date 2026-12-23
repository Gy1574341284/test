// Replays the real fixed-step simulator. Each visual recipe must also change an actual outcome.
import assert from 'node:assert/strict';
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),ts=require('typescript'),dir=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../assets/scripts/energy'),cache=new Map();
function source(name){
 if(cache.has(name)){return cache.get(name);}
 const mod={exports:{}},js=ts.transpileModule(fs.readFileSync(path.join(dir,name+'.ts'),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
 new Function('module','exports','require',js)(mod,mod.exports,s=>s.startsWith('./')?source(s.slice(2)):require(s));cache.set(name,mod.exports);return mod.exports;
}
const {EnergyWorld,fusionForPair}=source('EnergyWorld'),P=(x,y)=>({x,y}),node=(id,kind,x,y,extra={})=>({id,kind,x,y,radius:14,...extra});
const level=(nodes,extra={})=>({id:10,name:'融合试盘',subtitle:'',theme:'',hint:'',strokes:2,maxLinks:10,maxLength:1300,fusion:true,nodes,...extra});
const wall=(x,y,w,h)=>({id:'挡板',x,y,w,h}),pointLine=(x,y)=>[P(x-12,y),P(x+12,y)],row=(y,a=74,b=286)=>[P(a,y),P(b,y)];
const get=(w,id)=>w.nodes.find(n=>n.id===id),recipes=ev=>ev.filter(e=>e.kind==='fusion').map(e=>e.fusion);
const obj=(kind,target,other={})=>({kind,target,label:'测试 '+kind,...other});
let groups=0;
function test(name,fn){fn();console.log('PASS',name);groups++;}
function stroke(w,line,fps=60){
 assert(w.commit(line),'actual geometry must accept the stroke');const ev=[...w.drainEvents()];let frames=0;
 while(w.phase==='resolving'&&frames++<fps*15){w.update(1/fps);ev.push(...w.drainEvents());}assert.notEqual(w.phase,'resolving','fixed cascade must finish within 15 simulated seconds');return ev;
}
function run(l,line,fps=60){const w=new EnergyWorld(l),ev=stroke(w,line,fps);return {w,ev};}
function snapshot(w){return {phase:w.phase,goal:w.objectiveStatus,score:w.score,best:w.bestCombo,strokes:w.strokes,seen:w.fusionsSeen,counts:w.fusionCounts,nodes:w.nodes.map(n=>[n.id,n.hp,n.x,n.y,n.active])};}

test('recipe lookup is symmetric, never invents a pair for identical, neutral or special chips',()=>{
 for(const [a,b,id] of [['red','yellow','thunder'],['blue','green','vortex'],['purple','red','nova'],['blue','purple','echo']]){assert.equal(fusionForPair(a,b),id);assert.equal(fusionForPair(b,a),id);}
 for(const pair of [['purple','purple'],['red','green'],['rainbow','red'],['ice','yellow'],['plain','blue']]){assert.equal(fusionForPair(...pair),undefined);}
});

test('thunder arises only from adjacent DIRECT colors; its second core discharges 2 HP plus a short, real contact burst',()=>{
 const l=level([node('r','red',100,180),node('y','yellow',260,180),node('chip','plain',260,360,{goal:true,hp:2}),node('side','plain',260,412,{goal:true})],{strokes:1});
 const line=row(180),on=run(l,line),off=run({...l,fusion:false},line),reverse=run(l,[...line].reverse());
 assert.equal(on.w.phase,'won');assert.equal(off.w.remaining,2);assert.equal(reverse.w.phase,'lost');assert.equal(reverse.w.remaining,2);
 assert.deepEqual(recipes(on.ev),['thunder']);assert.deepEqual(recipes(reverse.ev),['thunder']);
 const e=on.ev.find(e=>e.kind==='fusion');assert.deepEqual([e.x,e.y,e.tx,e.ty,e.radius],[260,180,100,180,210]);
 assert(on.ev.some(e=>e.kind==='spark'&&e.id==='chip'));assert(on.ev.some(e=>e.kind==='burst'&&e.x===260&&e.y===360&&e.radius===62));
 const gate=run({...l,walls:[wall(260,279,95,10)]},line);assert.equal(gate.w.remaining,2);
 const broken=run({...l,nodes:[...l.nodes,node('space','plain',180,180)]},line);assert.deepEqual(recipes(broken.ev),[]);assert.equal(broken.w.phase,'lost');
 const indirect=run(level([node('y','yellow',110,140),node('r','red',193,140),node('d','plain',550,650,{goal:true})]),pointLine(110,140));assert(indirect.ev.some(e=>e.kind==='hit'&&e.id==='r'));assert.deepEqual(recipes(indirect.ev),[]);
});

test('vortex pulls actual HP targets past the old reach; its delayed burst samples their moved positions, never across a divider',()=>{
 const l=level([node('b','blue',90,200),node('g','green',250,200),node('far','plain',250,386,{goal:true})],{strokes:1}),line=row(200,65,272);
 const on=run(l,line),off=run({...l,fusion:false},line),bound=run({...l,walls:[wall(250,290,112,12)]},line);
 assert.equal(on.w.phase,'won');assert.equal(get(on.w,'far').y,262);assert.equal(get(off.w,'far').y,386);assert.equal(off.w.phase,'lost');
 assert.equal(get(bound.w,'far').y,386);assert.equal(get(bound.w,'far').hp,1);assert.deepEqual(recipes(on.ev),['vortex']);
 const mark=on.ev.find(e=>e.kind==='clear'&&e.id==='far');assert.equal(mark.y,262);
});

test('nova is genuinely stronger than purple’s old amplifier and wall-occluded; no unconditional removal of thick targets',()=>{
 const l=level([node('p','purple',100,160),node('r','red',265,160),node('thick','plain',265,357,{goal:true,hp:3}),node('four','plain',370,330,{goal:true,hp:4})],{strokes:1}),line=row(160);
 const on=run(l,line),off=run({...l,fusion:false},line),blocked=run({...l,walls:[wall(255,260,90,10)]},line);
 assert.deepEqual(recipes(on.ev),['nova']);assert.equal(get(on.w,'thick').hp,0);assert.equal(get(on.w,'four').hp,1);assert.equal(on.w.phase,'lost');
 assert.equal(get(off.w,'thick').hp,3);assert.equal(get(blocked.w,'thick').hp,3);
});

test('echo replays the horizontally mirrored ink, splits at the actual receiver and leaves unrelated cells untouched',()=>{
 const l=level([node('b','blue',90,200),node('p','purple',180,200),node('ref','plain',465,200,{goal:true}),node('near','plain',470,267,{goal:true}),node('decoy','plain',400,345)],{strokes:1}),line=row(200,64,199);
 const on=run(l,line),off=run({...l,fusion:false},line),blocked=run({...l,walls:[wall(510,200,10,110)]},line);
 assert.deepEqual(recipes(on.ev),['echo']);assert.equal(on.w.phase,'won');assert.equal(get(on.w,'decoy').hp,1);assert.equal(off.w.remaining,2);assert.equal(blocked.w.remaining,2);
 assert(on.ev.some(e=>e.kind==='spark'&&e.id==='near'&&e.x===465&&e.y===200&&e.tx===470&&e.ty===267));
});

test('rainbow needs five different directly powered primary colors in ONE stroke; locked, covered and thick cells survive',()=>{
 const cells=['red','blue','yellow','green','purple'].map((kind,i)=>node('c'+i,kind,[60,155,250,345,535][i],150));
 cells.push(node('reachable','plain',510,600,{goal:true,hp:2}),node('deep','plain',560,650,{goal:true,hp:5}),node('hidden','plain',62,645,{goal:true}),node('locked','plain',360,640,{goal:true,lockColor:'ice'}));
 const l=level(cells,{strokes:2,walls:[wall(100,630,10,190)]}),line=row(150,37,560),a=run(l,line),b=run({...l,fusion:false},line);
 assert.deepEqual(recipes(a.ev),['rainbow']);assert.equal(get(a.w,'reachable').hp,0);assert.equal(get(a.w,'deep').hp,3);assert.equal(get(a.w,'hidden').hp,1);assert.equal(get(a.w,'locked').hp,1);assert.equal(a.w.remaining,3);
 assert.equal(get(b.w,'reachable').hp,2);assert.equal(get(b.w,'deep').hp,5);
 const wrong=run({...l,nodes:l.nodes.map(n=>n.id==='c4'?{...n,kind:'rainbow'}:n)},line);assert(!recipes(wrong.ev).includes('rainbow'));assert.equal(get(wrong.w,'reachable').hp,2);
 const split=new EnergyWorld(l);stroke(split,row(150,37,270));stroke(split,row(150,324,560));assert(!split.fusionsSeen.includes('rainbow'));assert.equal(get(split,'reachable').hp,2);
 assert.deepEqual(snapshot(run(l,line,30).w),snapshot(a.w));
});

test('one trace can order all four recipes then rainbow, while a closed lock interrupts only the neighboring pair',()=>{
 const path=row(145,31,570),colors=['yellow','red','purple','blue','green'],centers=[60,170,280,390,530];
 const chips=colors.map((kind,i)=>node('f'+i,kind,centers[i],145)),far=node('result','plain',520,590,{goal:true,hp:2});
 const on=run(level([...chips,far]),path);
 assert.deepEqual(recipes(on.ev),['thunder','nova','echo','vortex','rainbow']);assert.equal(on.w.phase,'won');
 const closed=run(level([...chips,node('deny','plain',460,145,{lockColor:'ice'}),far]),path);
 assert.deepEqual(recipes(closed.ev),['thunder','nova','echo','rainbow']);assert.equal(get(closed.w,'deny').hp,1);assert.equal(closed.w.phase,'won');
});

test('one fusion of each recipe per stroke, increments across strokes, and read-only snapshots do not mutate the world',()=>{
 const l=level(['red','yellow','red','yellow'].map((kind,i)=>node('h'+i,kind,70+130*i,100,{hp:12})),{strokes:2,objective:obj('fusion',2,{fusion:'thunder'})});
 const w=new EnergyWorld(l),line=row(100,51,490);assert.deepEqual(recipes(stroke(w,line)),['thunder']);assert.equal(w.remaining,1);assert.equal(w.phase,'ready');
 const arr=w.fusionsSeen,totals=w.fusionCounts;arr.push('nova');totals.thunder=99;assert.deepEqual(w.fusionsSeen,['thunder']);assert.equal(w.fusionCounts.thunder,1);
 assert.deepEqual(recipes(stroke(w,line)),['thunder']);assert.deepEqual(w.fusionsSeen,['thunder']);assert.equal(w.fusionCounts.thunder,2);assert.equal(w.phase,'won');
});

test('paired portal transfers one real hit through a wall; a reserved partner gets one charged direct hit, not two callbacks',()=>{
 const cells=[node('entry','plain',100,240,{portal:'A'}),node('exit','plain',490,240,{portal:'A',goal:true})],l=level(cells,{walls:[wall(300,240,18,350)],strokes:1});
 const a=run(l,pointLine(100,240)),b=run({...l,nodes:[cells[0],{...cells[1],portal:'B'}]},pointLine(100,240));
 assert.equal(a.w.phase,'won');assert.equal(b.w.phase,'lost');const ev=a.ev.filter(e=>e.kind==='portal');assert.equal(ev.length,1);assert.deepEqual([ev[0].x,ev[0].tx,ev[0].id],[100,490,'exit']);
 const duplicate=run({...l,nodes:[...cells,node('third','plain',145,500,{portal:'A'})]},pointLine(100,240));assert.equal(duplicate.w.phase,'lost');assert(!duplicate.ev.some(e=>e.kind==='portal'));
 const reserved=run(level([cells[0],{...cells[1],x:230,hp:2}],{strokes:1}),row(240,75,250));assert.equal(reserved.w.phase,'won');assert.equal(reserved.ev.filter(e=>e.kind==='hit'&&e.id==='exit').length,1);assert.equal(reserved.ev.filter(e=>e.kind==='portal').length,1);
});

test('locks accept earlier direct input only; reverse order, splash keys, and previous-stroke keys cannot open them; a locked-only swipe is free',()=>{
 const key=node('key','red',105,200),locked=node('lock','plain',265,200,{goal:true,lockColor:'red'}),l=level([key,locked],{strokes:1}),line=row(200,82,287);
 const right=run(l,line),wrong=run(l,[...line].reverse());assert.equal(right.w.phase,'won');assert.equal(wrong.w.phase,'lost');assert(right.ev.some(e=>e.kind==='lock'&&e.open===true));assert(wrong.ev.some(e=>e.kind==='lock'&&e.open===false));
 const w=new EnergyWorld(level([key,locked],{strokes:3}));assert.deepEqual(w.preview(pointLine(265,200)).lockedIds,['lock']);assert(!w.commit(pointLine(265,200)));assert.equal(w.strokes,3);
 stroke(w,pointLine(105,200));assert(w.isLocked(get(w,'lock')));assert(!w.commit(pointLine(265,200)));assert.equal(w.strokes,2);
 const chain=run(level([node('b','blue',105,170),node('r','red',220,170),node('lock','plain',320,170,{goal:true,lockColor:'red'})]),pointLine(105,170));assert(chain.ev.some(e=>e.kind==='hit'&&e.id==='r'));assert.equal(get(chain.w,'lock').hp,1);assert(!chain.ev.some(e=>e.kind==='lock'&&e.open));
});

test('collect counts only destroyed MARKED chips of the authored color; explicit and legacy clear keep their own targets',()=>{
 const cells=[node('free','red',80,140),node('wrong','green',340,510,{goal:true}),node('right','red',500,280,{goal:true})];
 const w=new EnergyWorld(level(cells,{strokes:3,objective:obj('collect',1,{color:'red'})}));stroke(w,pointLine(80,140));stroke(w,pointLine(340,510));assert.equal(w.objectiveStatus.current,0);
 stroke(w,pointLine(500,280));assert.equal(w.phase,'won');assert.deepEqual(w.objectiveStatus,{current:1,target:1,label:'测试 collect',complete:true});
 const one=run(level(cells,{strokes:1,objective:obj('clear',1)}),pointLine(340,510)),old=run(level(cells,{strokes:1}),pointLine(340,510));assert.equal(one.w.phase,'won');assert.equal(old.w.totalGoals,2);assert.equal(old.w.remaining,1);assert.equal(old.w.phase,'lost');
});

test('rescue requires a cleared ice shell, layers requires an originally multi-HP marked chip, and activate counts each switch once',()=>{
 const ice=node('ice','ice',420,480,{goal:true,hp:2}),plain=node('ordinary','plain',70,130,{goal:true}),unmarked=node('side','ice',250,170);
 const r=new EnergyWorld(level([plain,unmarked,ice],{strokes:4,objective:obj('rescue',1)}));stroke(r,pointLine(70,130));stroke(r,pointLine(250,170));stroke(r,pointLine(420,480));assert.equal(r.remaining,1);assert.equal(get(r,'ice').hp,1);stroke(r,pointLine(420,480));assert.equal(r.phase,'won');
 const layers=new EnergyWorld(level([plain,node('plate','plain',450,360,{goal:true,hp:3})],{strokes:4,objective:obj('layers',1)}));stroke(layers,pointLine(70,130));stroke(layers,pointLine(450,360));stroke(layers,pointLine(450,360));assert.equal(layers.remaining,1);stroke(layers,pointLine(450,360));assert.equal(layers.phase,'won');
 const switches=[node('a','purple',120,200,{goal:true,hp:5}),node('b','yellow',490,490,{goal:true,hp:5}),node('button','red',490,400),plain];
 const s=new EnergyWorld(level(switches,{strokes:4,objective:obj('activate',2)}));stroke(s,pointLine(70,130));assert.equal(s.remaining,2);stroke(s,pointLine(120,200));stroke(s,pointLine(120,200));assert.equal(s.remaining,1);stroke(s,pointLine(490,400));assert.equal(s.phase,'won');assert(get(s,'a').active&&get(s,'b').active);
});

test('score accumulates across strokes, combo measures one stroke rather than a running sum, explicit goals need no marked chip',()=>{
 const cells=[node('a','plain',100,260),node('b','plain',200,260),node('c','plain',300,260)];
 const score=new EnergyWorld(level(cells,{objective:obj('score',50)}));stroke(score,pointLine(100,260));assert.equal(score.remaining,25);stroke(score,pointLine(200,260));assert.equal(score.phase,'won');
 const combo=new EnergyWorld(level(cells,{objective:obj('combo',2)}));stroke(combo,pointLine(100,260));stroke(combo,pointLine(200,260));assert.equal(combo.phase,'lost');assert.equal(combo.remaining,1);
 const single=run(level(cells,{objective:obj('combo',3)}),row(260,78,324));assert.equal(single.w.phase,'won');assert.equal(single.w.bestCombo,3);
});

test('80-chip mixed cascades are finite, preserve five direct waypoints and exactly match 30 and 60 Hz',()=>{
 const kinds=['red','yellow','purple','blue','green','plain','red','ice'],cells=[];
 for(let iy=0;iy<10;iy++){for(let ix=0;ix<8;ix++){cells.push(node('x'+ix+'y'+iy,kinds[(ix+iy*3)%kinds.length],54+70*ix,58+66*iy,{goal:true,hp:2+(iy%3),radius:16}));}}
 const l=level(cells,{strokes:4,objective:obj('score',999999)}),lines=[0,9,4,7].map(iy=>row(58+66*iy,31,572));
 const play=fps=>{const w=new EnergyWorld(l),ev=[];for(const line of lines){if(w.preview(line).valid&&w.phase==='ready'){ev.push(...stroke(w,line,fps));}}return {s:snapshot(w),ev};};
 const at60=play(60),at30=play(30);assert.deepEqual(at60,at30);assert(at60.s.seen.includes('rainbow'));assert(at60.ev.length>70);
 assert(at60.ev.length<5000,'bounded interaction/event volume across all four strokes');assert(at60.s.nodes.every(n=>Number.isFinite(n[2])&&Number.isFinite(n[3])));
});
console.log(groups+' V1 fusion, mechanism, objective & 80-chip groups passed (source replays, not WeChat hardware).');
