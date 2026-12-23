import { Game, Input, game, input } from 'cc';
import type { EventMouse, EventTouch } from 'cc';

interface Point { x:number; y:number }
export interface AimShot { angle:number; speed:number }
interface Options {
    toLocal:(uiX:number, uiY:number)=>Point|undefined;
    canAim:()=>boolean;
    /** Default legacy launcher; tower levels can move it to an open launch lane. */
    origin?:Point;
    onAim:(shot:AimShot)=>void;
    onRelease:(shot:AimShot)=>void;
    onCancel:()=>void;
}
interface Gesture {
    kind:'touch'|'mouse'; id:number; start:Point; shot:AimShot; mirror:boolean; born:number;
}

/** Own one launcher gesture, not one board node. A real up outside the board is still a shot. */
export class LaunchInput {
    private active?:Gesture;
    private bound=false;
    private otherButtons=new Set<number>();

    constructor(private readonly o:Options) {}

    /** Register only after the board is ready. Do not register a competing node touch target on it. */
    bind():this {
        if (this.bound) { return this; }
        const t=Input.EventType;
        input.on(t.TOUCH_START,this.touchStart,this); input.on(t.TOUCH_MOVE,this.touchMove,this);
        input.on(t.TOUCH_END,this.touchEnd,this); input.on(t.TOUCH_CANCEL,this.touchCancel,this);
        input.on(t.MOUSE_DOWN,this.mouseDown,this); input.on(t.MOUSE_MOVE,this.mouseMove,this);
        input.on(t.MOUSE_UP,this.mouseUp,this);
        game.on(Game.EVENT_HIDE,this.cancel,this);
        this.bound=true;
        return this;
    }

    /** Pause, system interruption and scene teardown abandon the gesture without consuming ammo. */
    cancel():void {
        this.otherButtons.clear();
        if (!this.active) { return; }
        this.active=undefined;
        this.o.onCancel();
    }

    /** Detach before replacing the board or destroying the scene. */
    dispose():void {
        if (!this.bound) { return; }
        const t=Input.EventType;
        input.off(t.TOUCH_START,this.touchStart,this); input.off(t.TOUCH_MOVE,this.touchMove,this);
        input.off(t.TOUCH_END,this.touchEnd,this); input.off(t.TOUCH_CANCEL,this.touchCancel,this);
        input.off(t.MOUSE_DOWN,this.mouseDown,this); input.off(t.MOUSE_MOVE,this.mouseMove,this);
        input.off(t.MOUSE_UP,this.mouseUp,this);
        game.off(Game.EVENT_HIDE,this.cancel,this);
        this.bound=false;
        this.cancel();
    }

    private local(e:EventTouch|EventMouse):Point|undefined {
        const ui=e.getUILocation();
        const p=this.o.toLocal(ui.x,ui.y);
        return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? p : undefined;
    }

    private begin(kind:'touch'|'mouse', id:number, p:Point):void {
        if (this.active || !this.o.canAim() || p.x<0 || p.x>600 || p.y<0 || p.y>600 ||
            Math.hypot(p.x-(this.o.origin?.x??300),p.y-(this.o.origin?.y??30))>115) { return; }
        // The press must hit the launcher. All following positions may lie outside the board.
        const shot={angle:Math.PI/2,speed:20};
        this.active={kind,id,start:{x:p.x,y:p.y},shot,mirror:false,born:Date.now()};
        this.o.onAim(shot);
    }

    private sameStart(g:Gesture,p:Point):boolean {
        // Creator 3.8.5 emits synthetic touch ID 0 and the corresponding mouse down at one point.
        return Date.now()-g.born<80 && Math.hypot(g.start.x-p.x,g.start.y-p.y)<3;
    }

    private aimAt(g:Gesture,p:Point):AimShot {
        const dx=g.start.x-p.x,dy=g.start.y-p.y,length=Math.hypot(dx,dy);
        if (length<7) { return {angle:Math.PI/2,speed:20}; }
        return {angle:Math.max(.17,Math.min(Math.PI-.17,Math.atan2(Math.max(4,dy),dx))),
            speed:Math.max(13,Math.min(27,13+length*.12))};
    }

    private move(g:Gesture,p?:Point):void {
        if (!this.o.canAim()) { this.cancel(); return; }
        if (!p) { return; }
        g.shot=this.aimAt(g,p);
        this.o.onAim(g.shot);
    }

    private finish(g:Gesture,p?:Point):void {
        if (this.active!==g) { return; }
        if (!this.o.canAim()) { this.cancel(); return; }
        // Compute from the up itself: fast drags can have no intermediate move event.
        const shot=p ? this.aimAt(g,p) : g.shot;
        this.active=undefined;
        this.o.onRelease(shot);
    }

    private touchStart(e:EventTouch):void {
        const id=e.getID(),p=this.local(e);
        if (id===null || !p) { return; }
        const g=this.active;
        if (g && g.kind==='mouse' && id===0 && this.sameStart(g,p)) { g.mirror=true; return; }
        this.begin('touch',id,p);
    }

    private touchMove(e:EventTouch):void {
        const g=this.active,id=e.getID();
        if (g && ((g.kind==='touch' && id===g.id) || (g.mirror && id===0))) {
            this.move(g,this.local(e));
        }
    }

    private touchEnd(e:EventTouch):void {
        const g=this.active,id=e.getID();
        if (!g) { return; }
        if (g.kind==='touch' && id===g.id) { this.finish(g,this.local(e)); return; }
        if (g.mirror && id===0 && this.otherButtons.size===0) {
            // Normal mouse up follows synchronously. If a platform only emits the mirrored touch
            // up, finish this same gesture, never a later press or an already-cancelled shot.
            const p=this.local(e);
            Promise.resolve().then(()=>this.finish(g,p));
        }
    }

    private touchCancel(e:EventTouch):void {
        const g=this.active,id=e.getID();
        if (g && ((g.kind==='touch' && id===g.id) || (g.mirror && id===0))) { this.cancel(); }
    }

    private mouseDown(e:EventMouse):void {
        const button=e.getButton(),p=this.local(e),g=this.active;
        if (!p) { return; }
        const paired=g && g.kind==='touch' && g.id===0 && this.sameStart(g,p);
        if (button!==0) {
            if (paired) { this.cancel(); }
            this.otherButtons.add(button);
            return;
        }
        if (paired) { g.kind='mouse'; g.mirror=true; return; }
        this.begin('mouse',0,p);
    }

    private mouseMove(e:EventMouse):void {
        const g=this.active;
        if (g && g.kind==='mouse') { this.move(g,this.local(e)); }
    }

    private mouseUp(e:EventMouse):void {
        const g=this.active,button=e.getButton();
        if (button!==0) { this.otherButtons.delete(button); return; }
        if (g && g.kind==='mouse') { this.finish(g,this.local(e)); }
    }
}
