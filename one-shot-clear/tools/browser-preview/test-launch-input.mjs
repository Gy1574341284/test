// Isolated global-input regression tests. No Creator build; use the shipped TS and Box2D in memory.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';

const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'../..'),req=createRequire(import.meta.url);
const ts=req('typescript'),shim=pathToFileURL(path.join(here,'cc-shim.mjs')).href;
globalThis.box2d=req(path.join(path.dirname(req.resolve('@cocos/box2d')),'build/box2d/box2d.umd.js'));
const {Input,input,Game,game,Node,UITransform,Vec3,bindInput,resetTestPhysics}=await import(shim);
const mods=new Map();
function scriptURL(file){
 if(mods.has(file))return mods.get(file);
 let js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext,experimentalDecorators:true}}).outputText;
 js=js.replace(/from\s*['"]([^'"]+)['"]/g,(m,p)=>p==='cc'?"from '"+shim+"'":p.startsWith('.')?"from '"+scriptURL(path.resolve(path.dirname(file),p+'.ts'))+"'":m);
 const url='data:text/javascript;base64,'+Buffer.from(js).toString('base64');mods.set(file,url);return url;
}
const load=name=>import(scriptURL(path.join(root,'assets/scripts',name+'.ts')));
const {LaunchInput}=await load('input/LaunchInput'),{GameSession}=await load('model/GameSession'),{PhysicsWorld}=await load('physics/PhysicsWorld');
const level=JSON.parse(fs.readFileSync(path.join(root,'assets/resources/levels/chapter-01.json'),'utf8'))[0];
const T=Input.EventType;
function fixture({withWorld=false,legacy=false}={}){
 const scene=new Node(),board=new Node('Board');scene.addChild(board);board.setPosition(-300,-328,0);
 const tf=board.addComponent(UITransform);tf.setContentSize(600,600);tf.setAnchorPoint(0,0);
 const btn=new Node('Prop');scene.addChild(btn);btn.setPosition(0,-461,0);btn.addComponent(UITransform).setContentSize(195,58);
 const state={ready:true,drag:null,releases:[],cancels:0,buttons:0,nodeEnd:0,nodeCancel:0};
 btn.on('start',()=>{});btn.on('end',()=>state.buttons++);
 if(legacy){board.on('start',()=>{});board.on('end',()=>state.nodeEnd++);board.on('cancel',()=>state.nodeCancel++);}
 const session=withWorld?new GameSession(level):null;
 if(withWorld)resetTestPhysics();
 const world=withWorld?new PhysicsWorld(board,session,()=>{}):null;
 const attach=()=>new LaunchInput({
  canAim:()=>state.ready&&(!session||session.phase==='ready'),toLocal:(x,y)=>tf.convertToNodeSpaceAR(new Vec3(x,y,0)),
  onAim:shot=>{state.drag=shot;},onRelease:shot=>{state.drag=null;state.releases.push(shot);if(world)assert.equal(world.fire(shot),true);},
  onCancel:()=>{state.drag=null;state.cancels++;}
 }).bind();
 const launcher=legacy?null:attach(),canvas=new EventTarget(),captured=[];
 canvas.getBoundingClientRect=()=>({left:0,top:0,width:720,height:1280});
 canvas.setPointerCapture=id=>captured.push(id);
 const stop=bindInput(canvas,scene);
 // Coordinates here are local to the 600×600 board, not the 720×1280 preview screen.
 const at=(type,id,x,y,kind='touch',button=0)=>{const e=new Event(type);Object.assign(e,{pointerId:id,pointerType:kind,button,clientX:x+60,clientY:968-y});canvas.dispatchEvent(e);};
 const raw=(type,id,x,y,button=0)=>input.emit(type,{getID:()=>id,getButton:()=>button,getUILocation:()=>({x:x-300,y:y-328})});
 return {state,session,world,launcher,captured,at,raw,attach,close:()=>{launcher?.dispose();stop();world?.destroy();scene.destroy();}};
}
let total=0;
async function test(name,fn,options){
 const f=fixture(options);
 try{await fn(f);total++;console.log('PASS '+name);}finally{f.close();}
}

await test('old board node gets CANCEL, not END, when launcher press ends over the prop row',({at,state})=>{
 at('pointerdown',1,300,30,'mouse');at('pointermove',1,300,-130,'mouse');at('pointerup',1,300,-130,'mouse');
 assert.deepEqual([state.nodeEnd,state.nodeCancel,state.buttons],[0,1,0]);
},{legacy:true});

await test('100% mouse release onto the prop row sends exactly one ball into flight',async({state,world,session,captured,at})=>{
 at('pointerdown',5,300,30,'mouse');at('pointermove',5,300,-130,'mouse');assert.equal(state.drag.speed,27);
 at('pointerup',5,300,-130,'mouse');at('lostpointercapture',5,300,-130,'mouse');await Promise.resolve();
 assert.deepEqual(captured,[5]);assert.equal(state.buttons,0);assert.equal(state.releases.length,1);assert.equal(state.drag,null);
 assert.equal(session.phase,'flight');assert.equal(session.ammo,level.ammo-1);assert.equal(world.projectiles.length,1);
 world.update(1/30);assert.ok(world.projectiles[0].y>30,'the ball actually travels');
},{withWorld:true});

await test('quick touch flick uses the final external up coordinates even with no move frame',({at,state})=>{
 at('pointerdown',0,312,39);at('pointerup',0,360,-143);assert.equal(state.releases.length,1);
 assert.equal(state.releases[0].speed,27);assert.ok(state.releases[0].angle>Math.PI/2);
});

await test('a second finger cannot steer, cancel, or finish the first touch, including ID zero',({at,state})=>{
 at('pointerdown',0,300,30);at('pointermove',0,300,-100);at('pointerdown',9,315,28);
 at('pointermove',9,460,105);at('pointercancel',9,460,105);at('pointerup',9,300,25);
 assert.equal(state.drag.speed,27);assert.equal(state.cancels,0);assert.equal(state.releases.length,0);
 at('pointerup',0,300,-105);assert.equal(state.releases.length,1);
});

await test('real cancel or lost capture clears the charge and does not spend a shot',({at,state})=>{
 at('pointerdown',7,300,30);at('pointermove',7,300,-115);at('pointercancel',7,300,-120);at('pointerup',7,300,-120);
 assert.equal(state.drag,null);assert.equal(state.releases.length,0);assert.equal(state.cancels,1);
 at('pointerdown',8,300,30);at('lostpointercapture',8,300,-80);at('pointerup',8,300,-80);
 assert.equal(state.releases.length,0);assert.equal(state.cancels,2);
});

await test('mouse-only source, tap, and captured mouse-up routed with outside coordinates use one release each',({raw,at,state})=>{
 raw(T.MOUSE_DOWN,0,300,30);raw(T.MOUSE_UP,0,300,30);assert.deepEqual(state.releases[0],{angle:Math.PI/2,speed:20});
 at('pointerdown',2,300,30,'mouse');at('pointerup',2,300,-520,'mouse');assert.equal(state.releases.length,2);assert.equal(state.releases[1].speed,27);
});

await test('mouse/touch mirror fallback tolerates missing mouse-up and late duplicate events',async({raw,state})=>{
 raw(T.TOUCH_START,0,300,30);raw(T.MOUSE_DOWN,0,300,30);raw(T.TOUCH_MOVE,0,300,-90);raw(T.TOUCH_END,0,300,-90);
 await Promise.resolve();raw(T.MOUSE_UP,0,300,-90);raw(T.TOUCH_END,0,300,-90);assert.equal(state.releases.length,1);
});

await test('a hidden game or paused scene cannot fire on return or leave a 100% ghost charge',async({at,state,raw})=>{
 at('pointerdown',1,300,30);at('pointermove',1,300,-100);game.emit(Game.EVENT_HIDE);
 assert.equal(state.drag,null);at('pointerup',1,300,-100);assert.equal(state.releases.length,0);
 raw(T.MOUSE_DOWN,0,300,30);state.ready=false;raw(T.MOUSE_UP,0,300,-141);
 assert.equal(state.drag,null);assert.equal(state.releases.length,0);state.ready=true;
 at('pointerdown',2,300,30);at('pointerup',2,300,-100);assert.equal(state.releases.length,1);
});

await test('only a press on the launcher arms; an ordinary prop tap still works',({at,state})=>{
 at('pointerdown',1,300,-133);at('pointerup',1,300,-133);assert.equal(state.buttons,1);
 for(const [x,y] of [[300,-10],[300,600],[40,30],[601,30]]){at('pointerdown',2,x,y);at('pointerup',2,300,30);}
 assert.equal(state.drag,null);assert.equal(state.releases.length,0);
});

await test('right mouse does not shoot, and its mirrored release cannot finish a held left drag',async({at,raw,state})=>{
 at('pointerdown',2,300,30,'mouse',2);at('pointerup',2,300,30,'mouse',2);assert.equal(state.releases.length,0);
 raw(T.TOUCH_START,0,300,30);raw(T.MOUSE_DOWN,0,300,30);
 raw(T.TOUCH_START,0,303,32);raw(T.MOUSE_DOWN,0,303,32,2);
 raw(T.TOUCH_END,0,301,-60);raw(T.MOUSE_UP,0,301,-60,2);await Promise.resolve();assert.equal(state.releases.length,0);
 raw(T.TOUCH_END,0,300,-140);raw(T.MOUSE_UP,0,300,-140);await Promise.resolve();assert.equal(state.releases.length,1);
});

await test('disposal/rebinding ignores an old physical up and a queued fallback from a previous scene',async({launcher,raw,attach,state})=>{
 launcher.bind();raw(T.TOUCH_START,0,300,30);raw(T.MOUSE_DOWN,0,300,30);raw(T.TOUCH_END,0,300,-140);
 launcher.dispose();const next=attach();
 try{raw(T.MOUSE_UP,0,300,-140);await Promise.resolve();assert.equal(state.releases.length,0);
  raw(T.TOUCH_START,0,300,30);raw(T.TOUCH_END,0,300,-140);assert.equal(state.releases.length,1);
 }finally{next.dispose();}
});

// Exercise the same GameRoot + level resources + HUD + gestures as the preview entry point.
const {GameRoot}=await load('GameRoot'),scene=new Node('GameRoot'),app=scene.addComponent(GameRoot);
const canvas=new EventTarget();canvas.getBoundingClientRect=()=>({left:0,top:0,width:720,height:1280});canvas.setPointerCapture=()=>{};
const dispatch=(type,x,y)=>{const e=new Event(type);Object.assign(e,{pointerId:17,pointerType:'mouse',button:0,clientX:x,clientY:y});canvas.dispatchEvent(e);};
const stop=bindInput(canvas,scene),originalFetch=globalThis.fetch;
globalThis.fetch=async url=>{
 assert.match(String(url),/^\/assets\/resources\/levels\/chapter-\d\d\.json$/);
 return {ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(root,String(url).slice(1)),'utf8'))};
};
try{
 resetTestPhysics();app.onLoad();app.previewTowerHome();
 dispatch('pointerdown',224,1162);dispatch('pointerup',224,1162); // classic mode switch, both saves remain independent
 dispatch('pointerdown',360,805);dispatch('pointerup',360,805);await new Promise(r=>setImmediate(r));
 assert.equal(app.session?.phase,'ready','home "继续挑战" actually entered the level');
 for(let i=0;i<45;i++)app.update(1/60);
 dispatch('pointerdown',360,938);dispatch('pointermove',360,1101);app.update(1/60);
 assert.match(app.hint.string,/蓄力 100%/);const before=app.session.ammo;
 dispatch('pointerup',360,1101);await Promise.resolve();app.update(1/60);
 assert.equal(app.session.phase,'flight');assert.equal(app.session.ammo,before-1);assert.equal(app.shotCount,1);
 assert.equal(app.world.projectiles.length,1);assert.ok(app.world.projectiles[0].y>30);assert.doesNotMatch(app.hint.string,/蓄力 100%/);
 console.log('PASS actual GameRoot from the home button: HUD 100% → up over prop row → one moving ball, one ammo spent');total++;
}finally{app.onDestroy();stop();scene.destroy();globalThis.fetch=originalFetch;}
console.log(total+' launch-input regression tests passed (browser adapter, not WeChat device certification).');
