import {accepted,matchPack,privateQuery,sizedQuery,type Match} from './live.ts'
import {currentQuote,perItem,type Bundle} from './value.ts'

// This return value retains the restriction and is rejected by accepted().
// Confirm evidence twice, including when a cached response is displayed.
export function conditionalPack(q:string,rows:Match[],now=Date.now()){
 if(!ramenUnit(q))return
 return rows.filter((m):m is Bundle=>m.channel==='regional'&&m.seller==='쿠팡'&&m.provider==='굿Buy'&&
   m.reason==='로켓프레시 · 구매 조건 확인 필요'&&!!m.quantity&&m.quantity>=2&&
   matchPack(q,m.title)===m.quantity&&currentQuote(m,now)&&
   !!accepted({...m,channel:undefined,reason:undefined}))
   .sort((a,b)=>perItem(a)-perItem(b)||a.quantity-b.quantity)[0]
}

// This is only a display preference. Every offer must independently pass
// the exact product, count, source and freshness checks in distinctPacks.
export function ramenUnit(q:string){
 if(privateQuery(q)||!sizedQuery(q)||matchPack(q,q+' 2개')!==2)return
 const text=q.normalize('NFKC').toLowerCase().replace(/\s/g,'')
 if(!/\d(?:g|그램|kg)(?![a-z])/.test(text)||/스프|분말|소스|토핑|후레이크|조리기|냄비|과자|스낵과자|라면땅|라면맛|컵밥|볶음밥|떡볶이|용기만|라면사리용/.test(text))return
 if(!/라면|라멘|불닭볶음면|짜파게티|너구리|안성탕면|왕뚜껑|사발면|사리곰탕면|진짬뽕|스낵면|비빔면|짜왕|배홍동|짜슐랭|ram[ye]un|ramen/.test(text))return
 return /컵|용기|사발|왕뚜껑|범벅|cup|bowl/.test(text)?'컵':'봉'
}

// The difference is informational, never a price that can be paid or saved.
// Compare before rounding so a fractional difference cannot yield a false tie.
export function packDifference(store:number,amount:number,quantity:number){
 if(![store,amount,quantity].every(n=>Number.isSafeInteger(n)&&n>0)||quantity<2||quantity>9999||
    !Number.isSafeInteger(store*quantity))return
 const gap=store*quantity-amount
 if(!gap)return '매장과 단가 동일'
 const diff=Math.abs(gap)/quantity
 return (gap>0?'묶음이 ':'매장이 ')+(diff<1?'1원 미만':'약 '+Math.round(diff).toLocaleString('ko-KR')+'원')+' 저렴'
}
