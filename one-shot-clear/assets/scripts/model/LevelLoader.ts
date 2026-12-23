import {JsonAsset, resources} from 'cc';
import type {Level} from './Level';
import {checkLevel} from './Level';
export class LevelLoader {
  private chapters = new Map<number,Level[]>();
  async load(id:number, previewDraft:boolean):Promise<Level>{
    if(!Number.isInteger(id)||id<1||id>500) throw Error('关卡编号错误');
    const chapter=Math.ceil(id/50);
    if(!this.chapters.has(chapter)){
      const data = await new Promise<JsonAsset>((resolve,reject)=>resources.load('levels/chapter-'+String(chapter).padStart(2,'0'),JsonAsset,(err,asset)=>err?reject(err):resolve(asset)));
      this.chapters.set(chapter,data.json as unknown as Level[]);
    }
    const l=this.chapters.get(chapter)!.find(x=>x.id===id);
    if(!l) throw Error('关卡缺失');
    const errors=checkLevel(l);
    if(errors.length) throw Error('候选关卡待校正：'+errors.join('，'));
    if(l.status!=='verified'&&!previewDraft) throw Error('该关尚未完成求解回放验证');
    return JSON.parse(JSON.stringify(l));
  }
}
