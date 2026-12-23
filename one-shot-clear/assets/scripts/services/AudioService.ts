import {AudioClip, AudioSource, Node, resources} from 'cc';
type Fx='launch'|'hit'|'burst'|'chain2'|'chain3'|'win'|'coin'|'star1'|'star2'|'star3'|'prop';
const NAMES:Fx[]=['launch','hit','burst','chain2','chain3','win','coin','star1','star2','star3','prop'];
export class AudioService {
 private clips = new Map<Fx,AudioClip>(); private source:AudioSource;
 private lastImpact=-1000;private lastCoin=-1000;
 constructor(node:Node,private enabled:()=>boolean){this.source=node.addComponent(AudioSource);for(const name of NAMES)resources.load('audio/'+name,AudioClip,(err,asset)=>{if(!err)this.clips.set(name,asset);});}
 play(name:Fx,volume=0.55){const clip=this.clips.get(name);if(this.enabled()&&clip)this.source.playOneShot(clip,Math.max(0,Math.min(1,volume)));}
 /** Coalesce sounds when many cores break on exactly the same physics tick. */
 impact(dead:boolean,combo:number){
  const now=Date.now();if(now-this.lastImpact<35)return;this.lastImpact=now;
  const name:Fx=!dead?'hit':combo>=9?'chain3':combo>=4?'chain2':'burst';
  this.play(name,dead?.43+Math.min(combo,12)*.026:.42);
 }
 coin(){const now=Date.now();if(now-this.lastCoin<55)return;this.lastCoin=now;this.play('coin',.45);}
 star(index:number){if(index>=1&&index<=3)this.play(('star'+index) as Fx,.58);}
}
