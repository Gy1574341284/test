// 以正式项目的 GameSession/PhysicsWorld/ReplayVerifier 与同版本 Box2D 运行独立测试适配层。
// 不进行 Creator 构建；输出仅供候选解法联调，不能把关卡 status 改成 verified。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'../..'),req=createRequire(import.meta.url),ts=req('typescript');
globalThis.box2d=req(path.join(path.dirname(req.resolve('@cocos/box2d')),'build/box2d/box2d.umd.js'));
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'osc-preview-test-'));
const shimURL=pathToFileURL(path.join(here,'cc-shim.mjs')).href;
function compile(dir,rel=''){
 for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
  if(entry.isDirectory()){compile(path.join(dir,entry.name),path.join(rel,entry.name));continue;}
  if(!entry.name.endsWith('.ts'))continue;
  const source=fs.readFileSync(path.join(dir,entry.name),'utf8');
  const out=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext,experimentalDecorators:true}}).outputText.replace(/from\s*['"]([^'"]+)['"]/g,(m,p)=>p==='cc'?"from '"+shimURL+"'":p.startsWith('.')?"from '"+p+".mjs'":m);
  fs.mkdirSync(path.join(temp,rel),{recursive:true});fs.writeFileSync(path.join(temp,rel,entry.name.replace(/\.ts$/,'.mjs')),out);
 }
}
compile(path.join(root,'assets/scripts'));
const {Node,resetTestPhysics}=await import(shimURL);
const {replay,compareReplay}=await import(pathToFileURL(path.join(temp,'physics/ReplayVerifier.mjs')).href);
const {mechanismLayout}=await import(pathToFileURL(path.join(temp,'physics/MechanismLayout.mjs')).href);
const all=[];for(let i=1;i<=10;i++)all.push(...JSON.parse(fs.readFileSync(path.join(root,'assets/resources/levels/chapter-'+String(i).padStart(2,'0')+'.json'),'utf8')));
const start=Number(process.argv[2]||1),end=Number(process.argv[3]||10),out=process.argv[4]||path.join(os.tmpdir(),'osc-candidate-replays.json');
const parent=new Node('headless replay');
function run(level,shots,fps){resetTestPhysics();return replay(parent,level,shots,fps);}
function aim(x,y){return Math.max(.17,Math.min(Math.PI-.17,Math.atan2(y-5,x-50)))}
function hpTotal(state){return state.hp.reduce((n,h)=>n+h,0)}
function solve(level){
 let shots=[],state=run(level,shots,60);
 for(let n=0;n<level.ammo&&state.phase==='ready';n++){
  const live=state.positions.map(([x,y],i)=>({i,x,y,hp:state.hp[i]})).filter(t=>t.hp>0);
  const priority=t=>live.filter(q=>Math.hypot(q.x-t.x,q.y-t.y)<=16).length*10+(level.targets[t.i][0]===level.key?3:0)-t.y*.02;
  live.sort((a,b)=>priority(b)-priority(a)||a.i-b.i);
  let best=null,chosen,seen=new Set();
  const test=(angle,speed)=>{
   const sig=Math.round(angle*1000)+'/'+speed;if(seen.has(sig))return;seen.add(sig);
   const trial={angle,speed},r=run(level,[...shots,trial],60);
   if(!best||r.remaining<best.remaining||(r.remaining===best.remaining&&hpTotal(r)<hpTotal(best))||(r.remaining===best.remaining&&hpTotal(r)===hpTotal(best)&&r.ticks<best.ticks)){best=r;chosen=trial;}
  };
  for(const t of live.slice(0,10)){
   for(const speed of [20,26]){test(aim(t.x,t.y),speed);if(best?.phase==='won')break;}
   if(best?.phase==='won')break;
  }
  if(!best||hpTotal(best)>=hpTotal(state)){
   for(const t of live.slice(0,7))for(const x of [-t.x,200-t.x,t.x-5,t.x+5]){test(aim(x,t.y),24);if(best?.phase==='won')break;}
   for(let degrees=12;degrees<=168&&best?.phase!=='won';degrees+=6)for(const speed of [14,20,27])test(degrees*Math.PI/180,speed);
  }
  if(!chosen)break;shots.push(chosen);state=best;
 }
 const compared=compareReplay(parent,level,shots,resetTestPhysics);
 return {id:level.id,source:'Box2D 1.0.1 preview adapter; not Cocos editor certification',status:compared.solved&&compared.consistent?'candidate-win':'needs-review',...compared};
}
const output=[];
for(const l of all.slice(start-1,end)){
 try{const layout=mechanismLayout(l);const r=solve(l);output.push({...r,layout});console.log(l.id,r.status,r.at60.remaining,r.at30.remaining,r.consistent,r.at60.shots.length);}
 catch(e){output.push({id:l.id,status:'error',error:String(e)});console.error(l.id,String(e));}
 if(output.length%10===0)fs.writeFileSync(out,JSON.stringify(output));
}
fs.writeFileSync(out,JSON.stringify(output));console.log('result',output.filter(x=>x.status==='candidate-win').length,'/',output.length,out);
fs.rmSync(temp,{recursive:true,force:true});
