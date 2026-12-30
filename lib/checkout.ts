import {safeLink} from './live.ts'
import {orderFacts,type OrderEvidence} from './order-evidence.ts'

export type OrderRow={amount:number;quantity:number|null;shipping?:number|null;provider?:string;url?:string;checkedAt?:number;channel?:string;reason?:string;evidence?:OrderEvidence;asOf?:string}
// Called on the already matched SKU/quantity. Freshness must be checked by
// the caller because historical comparisons keep their original basis.
export function orderCost(row:OrderRow){
 const n=row.quantity
 if(!row.provider||!safeLink(row.url)||row.asOf||!row.checkedAt||!Number.isSafeInteger(row.checkedAt)||
    !n||!Number.isSafeInteger(n)||n<1||n>9999||!Number.isSafeInteger(row.amount)||row.amount<=0||row.amount>99999999)return
 const facts=orderFacts({...row,shipping:row.shipping??null})
 if(!('shipping' in facts)||typeof facts.shipping!=='number')return
 return row.amount+facts.shipping
}
export const unitBasis=(row:OrderRow)=>(orderCost(row)??row.amount)/(row.quantity||1)
export function purchaseOrder(a:OrderRow,b:OrderRow){
 const x=orderCost(a),y=orderCost(b)
 return x===undefined?y===undefined?0:1:y===undefined?-1:x-y
}
