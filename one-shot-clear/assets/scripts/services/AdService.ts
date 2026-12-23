export type RewardResult='completed'|'cancelled'|'unavailable'|'error';
export type Placement='revive'|'double'|'prop';
const wxApi=()=> (globalThis as any).wx;
export class AdService {
 private running=false;
 private seen=new Set<string>();
 constructor(private unitId:string){}
 get available(){const wx=wxApi();return !!this.unitId&&!!wx?.createRewardedVideoAd;}
 async showRewarded(_placement:Placement,requestId:string):Promise<RewardResult>{
  if(!this.available||this.running||this.seen.has(requestId))return 'unavailable';
  this.running=true;this.seen.add(requestId);
  try{
   const ad=wxApi().createRewardedVideoAd({adUnitId:this.unitId,multiton:true});
   return await new Promise<RewardResult>(resolve=>{
    let done=false;
    const finish=(value:RewardResult)=>{
     if(done)return;done=true;clearTimeout(timer);
     try{ad.offClose(close);ad.offError(error);ad.destroy?.();}catch{}
     resolve(value);
    };
    const close=(r:any)=>finish(r?.isEnded===true?'completed':'cancelled');
    const error=()=>finish('error');
    const timer=setTimeout(()=>finish('error'),180000);
    try{ad.onClose(close);ad.onError(error);Promise.resolve(ad.show()).catch(async()=>{if(done)return;try{await ad.load();if(!done)await ad.show();}catch{finish('error');}});}catch{finish('error');}
   });
  }catch{return 'error';}finally{this.running=false;}
 }
}
