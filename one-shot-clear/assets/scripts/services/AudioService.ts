import {AudioClip, AudioSource, Node, resources} from 'cc';
type Fx='launch'|'hit'|'burst'|'win';
export class AudioService {
 private clips = new Map<Fx,AudioClip>(); private source:AudioSource;
 constructor(node:Node,private enabled:()=>boolean){this.source=node.addComponent(AudioSource);for(const name of ['launch','hit','burst','win'] as Fx[])resources.load('audio/'+name,AudioClip,(err,asset)=>{if(!err)this.clips.set(name,asset);});}
 play(name:Fx,volume=0.55){const clip=this.clips.get(name);if(this.enabled()&&clip)this.source.playOneShot(clip,volume);}
}
