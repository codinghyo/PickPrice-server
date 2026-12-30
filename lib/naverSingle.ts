import type {Match} from './live.ts'

const verified=new Map<string,Match>()
// The last successful catalog observation can outlive a brief outage.
// Cache only validated public item rows, never a raw query or checkout.
export function priorNaver(q:string,count:number,winner?:Match,now=Date.now()){
 if(count!==1||!Number.isSafeInteger(now))return
 const key=q.normalize('NFKC').toLowerCase().replace(/\s/g,'')
 if(winner){
   if(winner.seller==='네이버쇼핑'&&winner.quantity===count&&!winner.reason&&!winner.channel&&
     winner.provider==='에누리'&&Number.isSafeInteger(winner.amount)&&winner.amount>0&&winner.checkedAt<=now&&now-winner.checkedAt<86400000){
     if(verified.size>=40)verified.delete(verified.keys().next().value!)
     verified.set(key,{...winner,reason:'이전 확인가'})
   }
   return
 }
 const last=verified.get(key)
 if(last&&last.checkedAt<=now&&now-last.checkedAt<86400000)return {...last}
 verified.delete(key)

}
