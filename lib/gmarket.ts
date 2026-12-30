import {equipmentBrand,equipmentMatches,equipmentModel} from './equipment.ts'
import {privateQuery,type Match} from './live.ts'

// A shopper's bookmark, NOT evidence of a listing or a current sale.
// The host refused the policy check (HTTP 403). Keep this link manual:
// no navigation, prefetch, thumbnail, price, timestamp or lookup from JS.
const provider='G마켓'
const url='https://item.gmarket.co.kr/Item?goodscode=3573697220'
const label='다이슨 V15 디텍트 컴플리트 옐로/니켈 청소기'
type LinkCard={title:string;provider:string;url:string;checkedAt:0;examinedAt:0;reason:string}

export function isGmarketLink(c:{provider:string;url:string}){
 return c.provider===provider&&c.url===url
}

export async function gmarketOptions(q:string,_read:(url:string)=>Promise<string>,_report:(source:string,e:unknown)=>void,
  card?:(c:LinkCard)=>void):Promise<Match[]>{
 if(!card||privateQuery(q)||equipmentBrand(q)!=='다이슨'||equipmentModel(q)!=='V15')return []
 const title=/\b(?:detect|complete|yellow|nickel)\b/i.test(q)?label+' (Detect Complete Yellow/Nickel)':label
 if(equipmentMatches(q,title)){
   card({provider,url,title,examinedAt:0,checkedAt:0,reason:'사용자 제공 링크 · 가격·옵션·재고 미확인'})
 }
 return []
}
