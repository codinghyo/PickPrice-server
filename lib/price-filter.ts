import {currentQuote} from './value.ts'
import type {Deal} from './deal-mode.ts'

export type Interval={min?:number;max?:number}
export type PriceRange={bands:number[];custom?:Interval}
export const unrestricted:PriceRange={bands:[]}
export const hasRange=(r:PriceRange)=>r.bands.length>0||r.custom!==undefined
// Endpoints are inclusive. Use a union, never concatenate overlapping results.
export const priceBands:readonly Interval[]=[
 {max:50000},{min:50000,max:100000},{min:100000,max:150000},{min:150001},
 {max:5000},{min:5000,max:10000},{min:10000,max:30000},{min:30000,max:50000}
]
export function parseBounds(lower:string,upper:string):PriceRange|'invalid'|'reverse'{
 const parse=(s:string)=>{
   const value=s.normalize('NFKC').trim()
   if(!value)return undefined
   if(!/^(?:\d{1,10}|\d{1,3}(?:,\d{3}){1,3})$/.test(value))return NaN
   const amount=Number(value.replaceAll(',',''))
   return amount<=9999999999?amount:NaN
 }
 const min=parse(lower),max=parse(upper)
 if(Number.isNaN(min)||Number.isNaN(max))return 'invalid'
 if(min===undefined&&max===undefined)return unrestricted
 if(min!==undefined&&max!==undefined&&min>max)return 'reverse'
 return {bands:[],custom:{min,max}}
}
export function containsPrice(range:PriceRange,amount:number){
 if(!Number.isSafeInteger(amount)||amount<=0)return false
 const within=(b:Interval)=>!!b&&amount>=(b.min??0)&&amount<=(b.max??Infinity)
 return range.custom?within(range.custom):!range.bands.length||range.bands.some(i=>within(priceBands[i]))
}
// Only discoveryOffers-validated records enter this step. Never borrow a
// previous quote, a manual price, or a prorated unit cost for a filter.
export function eligiblePrice(d:Deal,now:number){
 return !!d.seller&&!!d.provider&&!!d.url&&Number.isSafeInteger(d.checkedAt)&&d.checkedAt>0&&
   Number.isSafeInteger(d.amount)&&d.amount>0&&Number.isSafeInteger(d.quantity)&&d.quantity>0&&currentQuote(d,now)
}
export function lowestOrder(deals:readonly Deal[],now:number){
 let best:Deal|undefined
 for(const deal of deals)if(eligiblePrice(deal,now)&&(!best||deal.amount<best.amount||
   deal.amount===best.amount&&deal.checkedAt>best.checkedAt))best=deal
 return best
}
export function pricePartition<T extends {deals:readonly Deal[]}>(items:T[],range:PriceRange,now:number){
 const priced:T[]=[],unknown:T[]=[]
 for(const item of items){
   const quote=lowestOrder(item.deals,now)
   if(!quote)unknown.push(item)
   else if(containsPrice(range,quote.amount))priced.push(item)
 }
 return {priced,unknown}
}
