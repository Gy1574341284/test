import {Node,resetTestPhysics} from '/cc-shim.mjs';
import {checkLevel} from '/runtime/model/Level.mjs';
import {mechanismLayout} from '/runtime/physics/MechanismLayout.mjs';
import {compareReplay} from '/runtime/physics/ReplayVerifier.mjs';
const $=id=>document.getElementById(id),canvas=$('board'),ctx=canvas.getContext('2d'),palette={'橙':'#ff874b','黄':'#ffd34c','绿':'#47dba7','紫':'#a476f5','蓝':'#46b0f8'};
let level=null,selected=null,drag=false;
const px=t=>[t[1]*6,600-t[2]*6];
function select(id){selected=level.targets.find(t=>t[0]===id);$('target').value=id;$('x').value=selected[1];$('y').value=selected[2];$('hp').value=selected[4];$('color').value=selected[3];draw();}
function update(){
 if(!level)return;level.status='draft';
 const errors=checkLevel(level);let details='';
 try{const m=mechanismLayout(level);details=' · 机关 '+m.kinds.join('/')+' · '+m.obstacles.length+' 个障碍';}catch(e){errors.push(String(e));}
 $('validation').textContent=(errors.length?'布局问题：'+errors.join('，'):'布局边界、重叠与引用检查通过')+details;
 $('replay').disabled=errors.length>0;draw();
}
function draw(){
 ctx.clearRect(0,0,600,600);ctx.fillStyle='#f5fcff';ctx.fillRect(0,0,600,600);ctx.strokeStyle='#ddecf5';
 for(let i=0;i<=600;i+=60){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i,600);ctx.moveTo(0,i);ctx.lineTo(600,i);ctx.stroke();}
 if(!level)return;
 try{for(const o of mechanismLayout(level).obstacles){ctx.save();ctx.translate(o.x*6,600-o.y*6);ctx.rotate(-o.angle*Math.PI/180);ctx.fillStyle='#5888ae';ctx.fillRect(-o.width*3,-o.height*3,o.width*6,o.height*6);ctx.restore();}}catch{}
 for(const t of level.targets){const [x,y]=px(t);ctx.fillStyle=palette[t[3]];ctx.beginPath();ctx.roundRect(x-24,y-24,48,48,11);ctx.fill();ctx.lineWidth=t===selected?4:2;ctx.strokeStyle=t===selected?'#1d4364':'#fff';ctx.stroke();ctx.fillStyle='#123752';ctx.font='bold 15px sans-serif';ctx.textAlign='center';ctx.fillText(t[0]+' · '+t[4],x,y+5);}
 ctx.fillStyle='#258bd2';ctx.beginPath();ctx.arc(300,570,14,0,2*Math.PI);ctx.fill();
}
async function load(id){
 if(!Number.isInteger(id)||id<1||id>500)return;
 try{const c=Math.ceil(id/50),data=await fetch('/assets/resources/levels/chapter-'+String(c).padStart(2,'0')+'.json').then(r=>r.json());level=data.find(l=>l.id===id);$('title').textContent='第 '+id+' 关：'+level.title;$('ammo').value=level.ammo;$('target').replaceChildren(...level.targets.map(t=>{const o=document.createElement('option');o.value=t[0];o.textContent=t[0];return o;}));select(level.key);update();$('log').textContent='待检查';}
 catch(e){$('log').textContent=String(e);}
}
$('load').onclick=()=>load(Number($('id').value));$('target').onchange=e=>select(e.target.value);
$('ammo').onchange=()=>{if(level){const n=Number($('ammo').value);if(Number.isInteger(n)&&n>=1&&n<=20)level.ammo=n;update();}};
$('apply').onclick=()=>{if(!selected)return;selected[1]=Number($('x').value);selected[2]=Number($('y').value);selected[4]=Math.max(1,Math.min(9,Math.round(Number($('hp').value))));selected[3]=$('color').value;update();};
function pos(e){const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)*600/r.width,(e.clientY-r.top)*600/r.height];}
canvas.onpointerdown=e=>{if(!level)return;const [x,y]=pos(e);let t=level.targets.find(t=>Math.hypot(x-px(t)[0],y-px(t)[1])<=25);if(t){select(t[0]);drag=true;canvas.setPointerCapture(e.pointerId);}};
canvas.onpointermove=e=>{if(!drag||!selected)return;const [x,y]=pos(e);selected[1]=Math.max(12,Math.min(88,Math.round(x/6)));selected[2]=Math.max(24,Math.min(88,Math.round((600-y)/6)));$('x').value=selected[1];$('y').value=selected[2];update();};
canvas.onpointerup=canvas.onpointercancel=()=>{drag=false;};
$('export').onclick=()=>{if(!level)return;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(level,null,2)],{type:'application/json'}));a.download='level-'+level.id+'-draft.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500);};
$('replay').onclick=()=>{try{const shots=JSON.parse($('shots').value).map(s=>({angle:Number(s.angle)*Math.PI/180,speed:Number(s.speed)}));if(shots.length>level.ammo||shots.some(s=>!Number.isFinite(s.angle)||s.angle<.17||s.angle>Math.PI-.17||s.speed<13||s.speed>27))throw Error('角度/速度或弹药数量不符合发射规则');
 const result=compareReplay(new Node('Replay'),level,shots,resetTestPhysics);
 $('log').textContent=JSON.stringify({环境:'Box2D 测试适配层；不是 Creator 认证',目标剩余60:result.at60.remaining,目标剩余30:result.at30.remaining,双帧率一致:result.consistent,无广告道具通关:result.solved,回放:result.at60.shots},null,2);
 }catch(e){$('log').textContent=String(e);}};
load(1);
