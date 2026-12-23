import {Game,Input,game,input} from 'cc';
import type {EventMouse,EventTouch} from 'cc';
import type {EnergyPoint} from './EnergyTypes';

interface Options {
 local:(x:number,y:number)=>EnergyPoint|undefined;
 canDraw:()=>boolean;
 change:(points:readonly EnergyPoint[])=>void;
 done:(points:readonly EnergyPoint[])=>void;
}
interface Gesture {kind:'touch'|'mouse';id:number;born:number;start:EnergyPoint;points:EnergyPoint[];mirror:boolean}
const inside=(p:EnergyPoint)=>p.x>=0&&p.x<=600&&p.y>=0&&p.y<=720;
const distance=(a:EnergyPoint,b:EnergyPoint)=>Math.hypot(a.x-b.x,a.y-b.y);
/** A single global gesture. The mouse and the Creator synthetic touch event are deduplicated.
 * Pointer-up outside the board completes the last inside segment; cancel never spends a stroke. */
export class EnergyInput {
 private active?:Gesture; private bound=false;private otherButtons=new Set<number>();
 constructor(private readonly o:Options){}
 bind(){
  if(this.bound)return this;
  const t=Input.EventType;input.on(t.TOUCH_START,this.touchStart,this);input.on(t.TOUCH_MOVE,this.touchMove,this);
  input.on(t.TOUCH_END,this.touchEnd,this);input.on(t.TOUCH_CANCEL,this.touchCancel,this);
  input.on(t.MOUSE_DOWN,this.mouseDown,this);input.on(t.MOUSE_MOVE,this.mouseMove,this);input.on(t.MOUSE_UP,this.mouseUp,this);
  game.on(Game.EVENT_HIDE,this.cancel,this);this.bound=true;return this;
 }
 cancel(){this.otherButtons.clear();if(this.active){this.active=undefined;this.o.change([]);}}
 dispose(){
  if(!this.bound)return;const t=Input.EventType;
  input.off(t.TOUCH_START,this.touchStart,this);input.off(t.TOUCH_MOVE,this.touchMove,this);
  input.off(t.TOUCH_END,this.touchEnd,this);input.off(t.TOUCH_CANCEL,this.touchCancel,this);
  input.off(t.MOUSE_DOWN,this.mouseDown,this);input.off(t.MOUSE_MOVE,this.mouseMove,this);input.off(t.MOUSE_UP,this.mouseUp,this);
  game.off(Game.EVENT_HIDE,this.cancel,this);this.bound=false;this.cancel();
 }
 private point(e:EventTouch|EventMouse){const u=e.getUILocation(),p=this.o.local(u.x,u.y);return p&&Number.isFinite(p.x)&&Number.isFinite(p.y)?p:undefined;}
 private begin(kind:'touch'|'mouse',id:number,p:EnergyPoint){if(this.active||!this.o.canDraw()||!inside(p))return;
  this.active={kind,id,born:Date.now(),start:p,points:[p],mirror:false};this.o.change([p]);}
 private paired(g:Gesture,p:EnergyPoint){return Date.now()-g.born<100&&distance(g.start,p)<3;}
 private append(g:Gesture,p:EnergyPoint|undefined,force=false){
  if(!this.o.canDraw()){this.cancel();return;}if(!p)return;
  const last=g.points[g.points.length-1];
  if(!inside(p)){
   // Liang-style first intersection with the edge: never teleport the stroke along the border.
   const dx=p.x-last.x,dy=p.y-last.y;let t=1;
   if(dx>0)t=Math.min(t,(600-last.x)/dx);if(dx<0)t=Math.min(t,(0-last.x)/dx);
   if(dy>0)t=Math.min(t,(720-last.y)/dy);if(dy<0)t=Math.min(t,(0-last.y)/dy);
   p={x:Math.max(0,Math.min(600,last.x+dx*t)),y:Math.max(0,Math.min(720,last.y+dy*t))};
  }
  if(distance(last,p)<(force?.01:2.2)||g.points.length>=512)return;g.points.push(p);this.o.change([...g.points]);
 }
 private finish(g:Gesture,p?:EnergyPoint){if(this.active!==g)return;if(!this.o.canDraw()){this.cancel();return;}
  this.append(g,p,true);this.active=undefined;this.o.change([]);this.o.done([...g.points]);}
 private touchStart(e:EventTouch){const id=e.getID(),p=this.point(e);if(id===null||!p)return;
  const g=this.active;if(g&&g.kind==='mouse'&&id===0&&this.paired(g,p)){g.mirror=true;return;}this.begin('touch',id,p);}
 private touchMove(e:EventTouch){const g=this.active,id=e.getID();if(g&&((g.kind==='touch'&&id===g.id)||(g.mirror&&id===0)))this.append(g,this.point(e));}
 private touchEnd(e:EventTouch){const g=this.active,id=e.getID();if(!g)return;
  if(g.kind==='touch'&&id===g.id){this.finish(g,this.point(e));return;}
  if(g.mirror&&id===0&&this.otherButtons.size===0){const p=this.point(e);Promise.resolve().then(()=>this.finish(g,p));}}
 private touchCancel(e:EventTouch){const g=this.active,id=e.getID();if(g&&((g.kind==='touch'&&id===g.id)||(g.mirror&&id===0)))this.cancel();}
 private mouseDown(e:EventMouse){const p=this.point(e),g=this.active,button=e.getButton();if(!p)return;
  if(button!==0){if(g&&g.kind==='touch'&&g.id===0&&this.paired(g,p))this.cancel();this.otherButtons.add(button);return;}
  if(g&&g.kind==='touch'&&g.id===0&&this.paired(g,p)){g.kind='mouse';g.mirror=true;return;}this.begin('mouse',0,p);}
 private mouseMove(e:EventMouse){const g=this.active;if(g?.kind==='mouse')this.append(g,this.point(e));}
 private mouseUp(e:EventMouse){if(e.getButton()!==0){this.otherButtons.delete(e.getButton());return;}const g=this.active;if(g?.kind==='mouse')this.finish(g,this.point(e));}
}
