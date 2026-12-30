import {privateQuery,requested,matchPack,type Match} from './live.ts'

// These are item pages, not saved prices. A page with an option picker is
// suitable for sending the shopper to the right page, never for quoting a SKU.
type Listing={id:string;kind:'single'|'option'}
const key=(s:string)=>s.normalize('NFKC').replace(/\s/g,'').toLowerCase()
const pages=new Map<string,Listing>()
function add(id:string,kind:Listing['kind'],...names:string[]){
 for(const name of names)pages.set(key(name),{id,kind})
}
add('A000000007837','single','버츠비 비즈왁스 립밤 4.25g','버츠비 비즈왁스 립밤 위드 비타민 E & 페퍼민트 4.25g')
add('A000000007834','single','버츠비 석류 립밤 4.25g')
add('A000000253408','single','유리아쥬 스틱레브르 4g','유리아쥬 스틱레브르 오리지널 4g')
add('A000000013148','single','카멕스 클래식 립밤 스틱 4.25g','카멕스 모이스처라이징 립밤 클래식 스틱 4.25g')
add('A000000146604','single','멘소래담 메디케이티드 립밤 3.5g')
add('A000000160513','single','토리든 솔리드인 세라마이드 립 에센스 11ml')
add('A000000004629','single','니베아 립케어 더마 SOS 케어 4.8g')
add('A000000161779','option','닥터브로너스 베이비 마일드 립밤 4g','닥터브로너스 베이비 마일드 오가닉 립밤 4g')
add('A000000213221','option','라네즈 립 글로이 밤 베리 10g','라네즈 립 글로이 밤 10g')
add('A000000004623','option','니베아 립케어 에센셜 케어 4.8g','니베아 립케어 모이스춰 케어 4.8g','니베아 립케어 모이스처 케어 4.8g')
add('A000000004372','option',...['체리','스트로베리','피치'].map(n=>'니베아 립케어 '+n+' 샤인 4.8g'))
add('A000000117900','option','바세린 립테라피 스틱 오리지널 4.8g','바세린 립테라피 스틱 로지립스 4.8g')
add('A000000215141','option','바세린 립테라피 오리지널 7g','바세린 립테라피 로지립스 7g')

const detail='https://www.oliveyoung.co.kr/store/goods/getGoodsDetail.do?goodsNo='
function lookup(q:string){
 const order=requested(q)
 return order.count===1?pages.get(key(order.name)):undefined
}
export function oliveKind(q:string){return lookup(q)?.kind??'search'}
export function oliveLink(q:string){
 if(privateQuery(q))return ''
 const item=lookup(q)
 if(item)return detail+item.id
 const {name,count}=requested(q)
 return 'https://m.oliveyoung.co.kr/m/mtn/search/result?query='+encodeURIComponent(name+' '+count+'개')
}

type Field=Record<string,unknown>
const field=(x:unknown):x is Field=>!!x&&typeof x==='object'&&!Array.isArray(x)
function won(n:unknown){
 return (typeof n==='number'||typeof n==='string')&&/^(0|[1-9]\d{0,7})$/.test(String(n))?Number(n):null
}
function fee(d:unknown){
 if(!field(d)||d['@type']!=='OfferShippingDetails'||Object.keys(d).some(k=>!['@type','shippingDestination','shippingRate'].includes(k)))return null
 const region=d.shippingDestination,rate=d.shippingRate
 if(!field(region)||region['@type']!=='DefinedRegion'||region.addressCountry!=='KR'||Object.keys(region).length!==2||
    !field(rate)||rate['@type']!=='MonetaryAmount'||rate.currency!=='KRW'||Object.keys(rate).length!==3)return null
 return won(rate.value)
}
function products(html:string){
 const out:Field[]=[]
 for(const m of html.matchAll(/<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
  try{
   const data=JSON.parse(m[1])
   for(const p of [data].flatMap(v=>v?.['@graph']??v))if(field(p)&&p['@type']==='Product')out.push(p)
  }catch{continue}
 }
 return out
}

export async function olive(q:string,text:(url:string)=>Promise<string>,partial:()=>void,count:number):Promise<Match[]>{
 const item=lookup(q)
 if(count!==1||item?.kind!=='single'||privateQuery(q))return []
 const url=detail+item.id
 const list=products(await text(url))
 if(list.length!==1){partial();return []}
 const p=list[0],o=p.offers
 if((p.sku??p.productID)!==item.id||p.productID!==undefined&&p.productID!==item.id||
   typeof p.name!=='string'||lookup(p.name)?.id!==item.id||matchPack(requested(p.name).name,p.name)!==1||
   p.isVariantOf||p.hasVariant||!field(o)||o['@type']!=='Offer'||
   [p.url,o.url].some(v=>v!==undefined&&v!==url)||o.availability!=='https://schema.org/InStock'||o.priceCurrency!=='KRW'||
   o.priceSpecification||o.eligibleQuantity||o.eligibleCustomerType||o.validForMemberTier||o.eligibleTransactionVolume||o.validFrom||o.validThrough||
   o.itemCondition&&o.itemCondition!=='https://schema.org/NewCondition'||
   o.seller!==undefined&&(!field(o.seller)||o.seller.name!=='올리브영'))return []
 const now=Date.now()
 if(o.priceValidUntil!==undefined&&!(typeof o.priceValidUntil==='string'&&Date.parse(o.priceValidUntil)>now))return []
 const amount=won(o.price),shipping=fee(o.shippingDetails)
 if(!amount)return []
 return [{seller:'올리브영',provider:'올리브영',title:p.name,amount,shipping,quantity:1,url,checkedAt:now}]
}
