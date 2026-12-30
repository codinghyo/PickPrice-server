import {orderCost,unitBasis} from './checkout.ts'
import {lipPattern} from './special.ts'
import {accepted,matchPack,privateQuery,sellerKey,sizedQuery,type Match} from './live.ts'

const day=86400000,kst=9*3600000
const seoulDay=(at:number)=>Math.floor((at+kst)/day)
type Quote={provider?:string;checkedAt?:number;reason?:string}
const dateOnly=(provider?:string)=>provider==='바라두르'||provider==='펴늬'

// Recheck as the comparison screen ages. Prices.at is the lookup time,
// not the time the provider saw this option. Never re-date an older quote.
export function quoteExpiry({provider,checkedAt:at}:Quote){
 if(!provider)return Infinity // manual entry
 if(!at||!Number.isSafeInteger(at))return 0
 if(provider==='바라두르')return (seoulDay(at)+1)*day-kst
 if(provider==='펴늬'){
   const date=new Date(at+kst)
   return Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,1)-kst
 }
 return at+(provider==='한입'?3*3600000:day)
}
export function currentQuote(row:Quote,now=Date.now()){
 if(row.reason==='이전 확인가'||row.reason==='전날 확인가')return false
 return !row.provider||!!row.checkedAt&&row.checkedAt<=now+300000&&now<quoteExpiry(row)
}
export function summaryQuote(row:Quote,now=Date.now()){
 const {provider,checkedAt:at}=row
 const valid=at&&Number.isFinite(new Date(at+kst).getTime())
 const iso=valid?new Date(at+kst).toISOString():''
 const stamp=iso?iso.slice(5,10).replace('-','/')+(dateOnly(provider)?'':provider==='20PERCENT'?' '+iso.slice(11,13)+'시':' '+iso.slice(11,16)):''
 const status=!provider?'직접 입력':!valid?'시점 미확인':!currentQuote(row,now)?'이전 확인가 · 비교 제외':
   provider==='펴늬'?'이달 행사 정보':seoulDay(at)===seoulDay(now)?'오늘 확인가':'어제 확인 · 24시간 내'
 return {status,stamp,provider}
}

// Korean listings share one time zone. The Naver feed publishes dates only,
// encoded at Seoul midnight. Never imply the provider checked at that hour.
export function quoteStamp(at:number,provider?:string){
 const date=new Date(at)
 if(!Number.isFinite(date.getTime()))return ''
 const opts:Intl.DateTimeFormatOptions={timeZone:'Asia/Seoul',year:'numeric',month:'numeric',day:'numeric'}
 if(!dateOnly(provider))Object.assign(opts,{hour:'2-digit',...(provider!=='20PERCENT'?{minute:'2-digit'}:{}),hourCycle:'h23'})
 return date.toLocaleString('ko-KR',opts)
}
export function priceSource({provider,checkedAt}:{provider?:string;checkedAt?:number}){
 const stamp=checkedAt&&quoteStamp(checkedAt,provider)
 return (provider||'직접 입력')+(stamp?' · '+stamp+(provider?' 기준':''):provider?' · 시점 미확인':'')
}

export type Bundle=Match&{quantity:number}
export const perItem=(m:Bundle)=>unitBasis(m)
const comparisonUnit=(row:Bundle)=>orderCost(row)===undefined?Infinity:perItem(row)
function exactPack(q:string,m:Match):m is Bundle{
 return !!(m&&m.quantity&&m.quantity>=2&&typeof m.title==='string'&&typeof m.seller==='string'&&!m.channel&&
   matchPack(q,m.title)===m.quantity&&sellerKey(m.seller)&&accepted(m))
}

// A pack that expires on an open screen is only a dated reference. Pick
// the most recent valid observation here, never an old lowest unit cost.
export function expiredPack(q:string,input:Match[],now=Date.now()){
 if(privateQuery(q)||!sizedQuery(q))return
 return input.filter((m):m is Bundle=>exactPack(q,m)&&!currentQuote(m,now)&&m.checkedAt<=now&&now-m.checkedAt<7*day)
   .sort((a,b)=>b.checkedAt-a.checkedAt)[0]
}

// Compare unrounded item prices for packs separately from single items.
export function distinctPacks(q:string,input:Match[],now=Date.now()):Bundle[]{
 if(privateQuery(q)||!sizedQuery(q))return []
 const sellers=new Map<string,Bundle>()
 for(const m of input){
   if(!exactPack(q,m)||!currentQuote(m,now))continue
   const key=sellerKey(m.seller)
   const row={...m,quantity:m.quantity}
   const old=sellers.get(key)
   if(!old||comparisonUnit(row)<comparisonUnit(old)||comparisonUnit(row)===comparisonUnit(old)&&(perItem(row)<perItem(old)||perItem(row)===perItem(old)&&row.quantity<old.quantity))sellers.set(key,row)
 }
 return [...sellers.values()].sort((a,b)=>comparisonUnit(a)-comparisonUnit(b)||perItem(a)-perItem(b)||a.quantity-b.quantity)
}

export function unitCost(name:string,unitPrice:number){
 const parts=[...name.normalize('NFKC').matchAll(/(\d+(?:\.\d+)?)\s*(kg|ml|g|l|매|롤)(?![a-z])/gi)]
 if(parts.length!==1||!Number.isFinite(unitPrice)||unitPrice<=0)return null
 const unit=parts[0][2].toLowerCase()
 const n=Number(parts[0][1])*(['kg','l'].includes(unit)?1000:1)
 if(n<=0)return null
 if(lipPattern.test(name)&&(unit==='g'||unit==='ml'))return {label:'1'+unit,amount:unitPrice/n}
 const step=unit==='매'||unit==='롤'?1:100
 const label=step===1?'1'+unit:unit==='l'||unit==='ml'?'100ml':'100g'
 return {label,amount:unitPrice*step/n}
}

export type Point={day:string;amount:number}
export function priceDays(previous:unknown,amount:number,now=new Date()):Point[]{
 const key=(date:Date)=>date.toISOString().slice(0,10)
 const kst=now.getTime()+9*3600_000
 const today=key(new Date(kst)),from=key(new Date(kst-29*86400_000))
 const days=new Map<string,number>()
 if(Array.isArray(previous))for(const v of previous.slice(-30)){
    if(v&&/^\d{4}-\d\d-\d\d$/.test(v.day)&&v.day>=from&&v.day<=today&&Number.isSafeInteger(v.amount)&&v.amount>0)days.set(v.day,v.amount)
 }
 if(Number.isSafeInteger(amount)&&amount>0)days.set(today,Math.min(amount,days.get(today)??Infinity))
 return [...days].sort(([a],[b])=>a.localeCompare(b)).map(([day,amount])=>({day,amount}))
}
