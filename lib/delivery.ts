import {orderFacts} from './order-evidence.ts'
import {priceNote,type Match,type Prices} from './live.ts'

// Provider adapters parse legacy pages. Project their results down to product
// data at both the web API and native client boundaries. Never invent a fee.
function item(m:Match):Match {
 const {evidence:_,...rest}=m
 const row:Match={...rest,shipping:null,...orderFacts(m)}
 delete row.delivery
 if(!priceNote(row.note))delete row.note
 if(row.reason&&['배송비 미확인','기본 배송비 확인 필요','한국 배송비 확인 필요'].includes(row.reason))delete row.reason
 return row
}
export function productPrices(data:Prices):Prices {
 const {at,sources,naverIssue,packPartial,gaps}=data
 const prior=data.priorCoupang
 let reference:Match|undefined
 if(prior&&prior.provider==='굿Buy'&&prior.seller==='쿠팡'&&prior.quantity===1&&prior.reason==='이전 확인가'&&
   at-prior.checkedAt>=86400000&&at-prior.checkedAt<7*86400000){
   reference=item(prior)
   delete reference.listing
   delete reference.series
   delete reference.range
 }
 return {at,sources,naverIssue,packPartial,matches:data.matches.map(item),
   ...(data.bundles?{bundles:data.bundles.map(item)}:{}),
   ...(data.references?{references:data.references.map(item)}:{}),
   ...(gaps?{gaps}:{}),
   ...(reference?{priorCoupang:reference}:{}),
   ...(data.previous?{previous:item(data.previous)}:{})}
}
