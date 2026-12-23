export interface Reaction {id:string; damage:number; at:number}
export class ReactionQueue {
  private pending:Reaction[]=[];
  get size(){return this.pending.length}
  push(id:string,damage:number,at:number){this.pending.push({id,damage,at});}
  drain(tick:number,apply:(event:Reaction)=>void){
    const due=this.pending.filter(e=>e.at<=tick);
    this.pending=this.pending.filter(e=>e.at>tick);
    due.forEach(apply);
  }
  clear(){this.pending=[];}
}
