import type {Price} from './shop'
import {domesticShipping,orderFacts,statedFee,type OrderEvidence} from './order-evidence.ts'

export type Match={
 evidence?:OrderEvidence
 listing?:string;series?:{t:number;p:number}[];range?:{low:number;average:number;high?:number;period?:string}
 seller:string;title:string;amount:number;shipping:number|null;quantity:number|null
 delivery?:'rocket'|'fresh';channel?:'store'|'survey'|'regional';url:string;provider:string;checkedAt:number;reason?:string;note?:string
}
export type SourceState={name:string;state:'ok'|'empty'|'error'|'partial'|'limit'|'restricted';count:number}
export type PrimaryShop='쿠팡'|'네이버쇼핑'
export type GapCode='missing'|'quantity'|'bundle'|'variant'|'stale'|'unverified'|'soldout'|'restricted'|'blocked'|'limit'|'unavailable'
export type PriceGaps=Partial<Record<PrimaryShop,{source:string;code:GapCode}[]>>
export type Prices={naverIssue?:import('./naver.ts').NaverIssue;previous?:Match;priorCoupang?:Match;gaps?:PriceGaps;matches:Match[];bundles?:Match[];packPartial?:boolean;references?:Match[];sources:SourceState[];at:number}
const valid=(n:unknown,lo:number,hi:number):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=lo&&n<=hi
export function safeLink(url:unknown){
 if(typeof url!=='string'||url.length>2500)return ''
 try{
  const u=new URL(url)
  return u.protocol==='https:'&&!u.username&&!u.password&&u.hostname.includes('.')?u.href:''
 }catch{return ''}
}
export function priceNote(note?:string){
 return note&&!/배송|택배|운임|착불|우송|와우|로켓|shipping|delivery/i.test(note)?note:undefined
}
export function accepted(m:Match):Price|null{
 // Older catalogues can provide a reliable merchandise amount and explicitly
 // mark postage as unknown. A missing quantity or any other issue still blocks it.
 if(m.channel==='survey'||m.channel==='regional'||m.reason&&!['배송비 미확인','기본 배송비 확인 필요','한국 배송비 확인 필요'].includes(m.reason)||
    !valid(m.amount,1,99999999)||!valid(m.quantity,1,9999)||
    !m.seller||!m.provider||!m.title||!safeLink(m.url)||!valid(m.checkedAt,1,Number.MAX_SAFE_INTEGER))return null
 return {seller:m.seller,amount:m.amount,quantity:m.quantity,url:m.url,
  checkedAt:m.checkedAt,provider:m.provider,title:m.title,note:priceNote(m.note),...(m.channel?{channel:m.channel}:{}),...orderFacts(m)}
}
export const freshOnly=(rows:Price[])=>rows.filter(o=>!o.asOf&&!o.provider)

// A trailing order count can be supplied by the shopper. Without it the
// requested order is one, but a listing must prove its own count separately.
export function requested(raw:string){
 const name=raw.normalize('NFKC').trim().replace(/\s+/g,' ')
 const one=name.match(/\s+(?:한\s*(?:봉지|봉|개|팩|병|캔|통|포)|낱개|단품)$/)
 if(one?.index)return {name:name.slice(0,one.index),count:1}
 const tail=name.match(/(?:[×*x]\s*([1-9]\d{0,3})\s*(?:개입|개|입|봉지|봉|팩|병|캔|통|포)?|([1-9]\d{0,3})\s*(?:개입|개|입|봉지|봉|팩|병|캔|통|포))$/i)
 if(!tail||!tail.index)return {name,count:1}
 const before=name.slice(0,tail.index).trim().replace(/[,·]$/,'').trim()
 if(!before||/\d/.test(name[tail.index-1])&&/^\d/.test(tail[0])||
    /[.+×*~/-]$|세트|혼합|증정|기획|\d\s*(?:개입|개|입|봉지|봉|팩|병|캔|통|포)\s*$/i.test(before)||
    (/^x/i.test(tail[0])&&/[a-z]$/i.test(name[tail.index-1])&&!/\d(?:kg|mg|ml|g|l|cc)$/i.test(before)))return {name,count:1}
 return {name:before,count:Number(tail[1]||tail[2])}
}

// Several feeds can point to the same checkout. The merchant, rather than
// the feed, title or individual product URL, owns the result row.
export function sellerKey(name:string){
 const id=name.normalize('NFKC').toLowerCase().trim()
   .replace(/^https?:\/\/(?:www\.)?/,'').replace(/^www\./,'')
   .replace(/[^a-z0-9가-힣]/g,'')
 if(/쿠팡|coupang|^(?:20percent|체리쿡)$/.test(id))return '쿠팡'
 if(/텐바이텐|10x10/.test(id))return '텐바이텐'
 if(/네이버쇼핑|navershopping|shoppingnaver|스마트스토어|smartstore|^네이버$/.test(id))return '네이버쇼핑'
 if(/^(?:지마켓|g마켓|gmarket|gmarketcokr)$/.test(id))return 'G마켓'
 if(/^(?:옥션|auction|auctioncokr)$/.test(id))return '옥션'
 if(/^(?:씨유|cu|cu편의점)$/.test(id))return 'CU'
 if(/^(?:gs25|지에스25)$/.test(id))return 'GS25'
 if(/^(?:세븐일레븐|7eleven)$/.test(id))return '세븐일레븐'
 if(/^(?:이마트24|emart24)$/.test(id))return '이마트24'
 if(/11번가|11st/.test(id))return '11번가'
 if(/아마존|amazon/.test(id))return '아마존'
 if(/테무|temu/.test(id))return '테무'
 return id
}

// The whole normalized identity must agree, including the variant, not just
// a word in the name. Strip a single clearly expressed pack count only.
function tokenize(raw:string){
 const s=raw.normalize('NFKC').toLowerCase().replace(/\[박스\]|^캔음료\s*|[\[\]()]/g,'')
   .replace(/(\d)\s+(ml|g|kg|l)\b/g,'$1$2')
   .replace(/(\d)\s*(리터|그램)/g,(_,n,u)=>n+(u==='리터'?'l':'g'))
   .replace(/[·,]/g,' ').trim()
   .replace(/(?:^|\s)(?:낱개|단품|한\s*봉(?:지)?)$/,' 1개')
 const sizes=[...s.matchAll(/(\d+(?:\.\d+)?)\s*(ml|kg|g|l|mg|cc|매|장|롤)(?![a-wyz])/g)]
 const packs=[...s.matchAll(/(?:[×*x]\s*)?(\d{1,4})\s*(?:개입|개|입|봉지|봉|팩|병|캔|통|포)(?![가-힣])|[×*x]\s*(\d{1,4})(?![\da-z가-힣])/g)]
 const tail=packs[0]
 const pack=tail?Number(tail[1]||tail[2]):null
 const identity=(packs.length===1?s.replace(tail[0],''):s).replace(/[\s·]/g,'')
 return {identity,pack,hasSize:sizes.length===1&&Number(sizes[0][1])>0,
   unclear:pack===0||packs.length>1||sizes.length>1||(pack===1&&/\[박스\]/.test(raw))||
     /세트|랜덤|혼합|기획|증정|선택|옵션|샘플|리퍼|중고|해외|직구|[+~]|쿠폰|회원|이상\s*구매|박스|묶음|상자/.test(s)}
}
export function matchPack(q:string,title:string){
 const a=tokenize(q), b=tokenize(title)
 if(a.identity!==b.identity||b.unclear||a.unclear||!b.pack||a.pack&&a.pack!==b.pack)return null
 const name=a.identity.replace(/[\d.]+(ml|kg|g|l|cc|mg|매|장|롤)/g,'')
 if(!a.hasSize||!b.hasSize||name.length<2||/^(라면|생수|물티슈|세탁세제|주방세제|탄산수|두유|샴푸|화장지|컵라면|치약|즉석밥)$/.test(name))return null
 return b.pack
}
export function sizedQuery(q:string){
 const term=tokenize(q)
 return term.hasSize&&!term.unclear&&term.pack===null
}
// A model/SKU and a full option name can identify a manufactured object
// without a weight. Count is independent: the listing must state it.
export function modelQuery(raw:string){
 const q=raw.normalize('NFKC').trim()
 if(privateQuery(q)||q.length>89||/[^\sa-zA-Z가-힣0-9./,%()_-]|(?:\d[ -]?){8}|개입|세트|묶음|한정판|옵션|랜덤|샘플|증정|선택|리퍼|중고|해외|직구|박스|고객|배송|거래|주문|금액|회원|이메일|연락처|일련번호|결제|우편번호|아파트|병원|진료|처방|성명|통장/.test(q))return false
 const a=tokenize(q)
 if(a.unclear||a.pack||a.hasSize)return false
 const parts=q.split(/\s+/)
 const model=parts.some(w=>/^(?=.{3,26}$)(?=.*[a-z])(?=.*\d)[a-z0-9-]+$/i.test(w)&&!/^\d+(?:ml|kg|g|mg|cc|l|gb|tb|mb|cm|mm|hz|mah|w|v|oz|pcs?)$/i.test(w))
 const option=parts.length>=3&&a.identity.length>=8&&/(?:화이트|블랙|핑크|레드|블루|그레이|옐로우|실버|골드|베이지|브라운|그린|검정|흰색|노랑|보라|네이비|투명|아이보리|민트|퍼플|오렌지|무광|유광|[0-9]cm|[0-9]mm|[0-9]인치|[0-9]인치형)$/i.test(q)
 return (model&&parts.length>=2&&a.identity.length>=5||option)&&/[가-힣a-z]{2}/i.test(q)
}
export function searchableQuery(q:string){
 return !privateQuery(q)&&(sizedQuery(q)||modelQuery(q))
}
export function listingCount(q:string,title:string){
 if(!modelQuery(q))return matchPack(q,title)
 const b=tokenize(title)
 if(!b.pack||b.unclear||b.identity!==tokenize(q).identity||privateQuery(title))return null
 return b.pack
}
export function privateQuery(q:string){
 return q.length<2||q.length>100||/[\x00-\x1f@<>{}]|https?:\/\/|(?:^|\D)01[016789][\s.-]?\d{3,4}[\s.-]?\d{4}|(?:\d[ -]?){13,}|주소|전화|영수증|사업자번호|카드번호|결제승인|계좌번호|인증번호/i.test(q)||/^\d+$/.test(q)
}
export function decodeText(s:string){
 return s.replace(/&(?:lt|gt|amp|quot|#39|nbsp);/g,t=>({'&lt;':'<','&gt;':'>','&amp;':'&','&quot;':'"','&#39;':"'",'&nbsp;':' '})[t]||' ')
   .replace(/&#(\d{1,6});/g,(_,n)=>String.fromCodePoint(+n)).replace(/\s+/g,' ').trim()
}

const tenURL='https://www.10x10.co.kr/shopping/category_prd.asp?itemid='
export function tenItems(html:string,q:string,count?:number){
 const out:string[]=[]
 for(const x of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
   try{
     const list=JSON.parse(x[1])
     if(list['@type']!=='ItemList'||!Array.isArray(list.itemListElement))continue
     for(const e of list.itemListElement.slice(0,24)){
       if(typeof e?.url!=='string'||!e.url.startsWith(tenURL)||!/^\d{5,10}$/.test(e.url.slice(tenURL.length))||typeof e.name!=='string')continue
       const pack=matchPack(q,decodeText(e.name))
       if(pack&&(count===undefined||count===pack)&&!out.includes(e.url))out.push(e.url)
     }
   }catch{continue}
 }
 if(!out.length&&!/<title[^>]*>[^<]*텐바이텐/i.test(html))throw Error('invalid response')
 return out.slice(0,3)
}
export function tenPrice(html:string,q:string,url:string):Match|null{
 if(!url.startsWith(tenURL)||!/^\d{5,10}$/.test(url.slice(tenURL.length)))return null
 const title=decodeText(html.match(/<title[^>]*>([^<]+?)\s*\|\s*텐바이텐\s*<\/title>/i)?.[1]||'')
 const quantity=matchPack(q,title)
 if(!quantity)return null
 const desc=html.match(/<meta[^>]*property=["']og:description["'][^>]*content="([^"]+)"/i)?.[1]
 const body=decodeText(html.replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<!--[\s\S]*?-->|<[^>]+>/ig,' '))
 const i=body.indexOf('판매가 ')
 if(i<0)return null
 const id=url.slice(tenURL.length)
 // A long interest-free instalment table can separate the product's
 // ordinary sale price from its purchase controls. Stay inside that block.
 const markup=html.replace(/<!--[\s\S]*?-->/g,'')
 const start=markup.indexOf('<dt>판매가</dt>'),end=markup.indexOf('>바로구매</a>',start)
 const controls=start>=0&&end>start&&end-start<=100000?markup.slice(start,end):''
 const saleLine=controls?decodeText(controls.replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<[^>]+>/ig,' '))+' 바로구매':body.slice(i,i+880)
 const line=saleLine.split(/바로\s*구매/,2)
 if(line.length!==2||!new RegExp('상품코드 '+id+'(?!\\d)').test(line[0])||
    /품절|판매종료|판매중지|재입고알림|예약판매|회원\s*전용|최소\s*주문|옵션\s*추가금|SOLD OUT/i.test(line[0]))return null
 const displayed=line[0].match(/^판매가\s+([\d,]+)원/)?.[1]
 const amount=Number(displayed?.replaceAll(',',''))
 if(!valid(amount,1,99999999)||displayed!==amount.toLocaleString('en-US')||!desc||!new RegExp('(?:^|[^\\d,])'+displayed+'원').test(desc))return null
 const checkedAt=Date.now()
 const result:Match={seller:'텐바이텐',provider:'텐바이텐',title,amount,quantity,shipping:null,checkedAt,url}
 const products:Feed[]=[]
 for(const [,json] of markup.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
   try{
     const p=fields(JSON.parse(json))
     if(p['@type']==='Product')products.push(p)
   }catch{continue}
 }
 // A legacy plain-text page can still disclose merchandise. Do not infer
 // stock, order minimum or shipping just from a button or a banner.
 if(!products.length)return result
 const product=products[0],sale=fields(product.offers)
 if(products.length!==1||product.sku!==id||product.productID!=='10x10:'+id||
    typeof product.name!=='string'||decodeText(product.name)!==title||
    sale['@type']!=='Offer'||sale.url!==url||sale.priceCurrency!=='KRW'||
    sale.availability!=='https://schema.org/InStock'||sale.itemCondition!=='https://schema.org/NewCondition'||
    (sale.price!==amount&&sale.price!==String(amount))||
    ['eligibleQuantity','eligibleCustomerType','eligibleTransactionVolume','eligibleRegion','ineligibleRegion',
     'validForMemberTier','priceSpecification'].some(k=>k in sale))return null
 if(sale.priceValidUntil!==undefined){
   const date=sale.priceValidUntil
   if(typeof date!=='string'||!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||
      new Date(date).toISOString().slice(0,10)!==date||date<new Date(checkedAt+32400000).toISOString().slice(0,10))return null
 }
 const evidence:OrderEvidence={stock:'판매 옵션 재고 있음'}
 result.evidence=evidence
 if(!controls)return result
 if(/<select\b|품절|판매종료|판매중지|재입고알림|예약판매|최소\s*주문|회원\s*전용|옵션\s*추가금|SOLD OUT/i.test(controls))return null
 const units=[...controls.matchAll(/\$\("#itemea"\)\.numSpinner\(\{min:(\d+),max:([1-9]\d*),step:(\d+),value:(\d+)\}\)/g)]
 if(units.some(([,min,,step,value])=>min!=='1'||step!=='1'||value!=='1'))return null
 if(units.length!==1||!controls.includes('<dt>주문수량</dt>')||!/<a [^>]*onclick="FnAddShoppingBag\(\);[^"]*"[^>]*$/.test(controls))return result
 evidence.order='최소 주문 1 · 바로구매'
 const rows=[...controls.matchAll(/<dt>배송구분<\/dt>\s*<dd>([\s\S]{1,2200}?)<\/dd>/g)]
 if(rows.length!==1)return result
 const policy=decodeText(rows[0][1].replace(/<[^>]+>/g,' '))
 const fees=statedFee(policy,amount)
 if(!fees)return result
 const detail=fields(sale.shippingDetails)
 if(sale.shippingDetails!==undefined){
   const zone=fields(detail.shippingDestination)
   const zoneOnly=detail['@type']==='OfferShippingDetails'&&zone['@type']==='DefinedRegion'&&zone.addressCountry==='KR'&&
     Object.keys(zone).length===2&&Object.keys(detail).length===2
   if(!zoneOnly&&domesticShipping(sale)!==fees.shipping)return result
 }
 result.shipping=fees.shipping
 evidence.shipping=fees.basis
 return result
}

type Feed=Record<string,unknown>
const fields=(v:unknown):Feed=>v&&typeof v==='object'&&!Array.isArray(v)?v as Feed:{}
function won(v:unknown){
 if(typeof v!=='string')return null
 const s=v.trim(),n=Number(s.replace(/[^\d]/g,''))
 if(!valid(n,0,99999999)||!(/^(?:₩\s*[\d,]+|[\d,]+\s*원)$/.test(s)))return null
 const digits=s.replace(/[^\d,]/g,'')
 return digits===String(n)||digits===n.toLocaleString('en-US')?n:null
}
// https://serpapi.com/google-shopping-api and /google-product-api
// Use the upstream search time, never a local timestamp on a cached result.
function checkFeed(data:Feed,query:string,detail=false){
 const meta=fields(data.search_metadata),params=fields(data.search_parameters)
 if(data.error||meta.status!=='Success'||params.engine!==(detail?'google_product':'google_shopping'))return 0
 if(detail){
   const link=safeLink(meta.google_product_url)
   if(!link||params.product_id!==query)return 0
   const u=new URL(link)
   if(!/^www\.google\.(?:com|co\.kr)$/.test(u.host)||u.pathname!=='/search'||
      !u.searchParams.get('prds')?.split(',').includes('catalogid:'+query)||u.searchParams.get('gl')!=='kr'||u.searchParams.get('hl')!=='ko'||
      params.gl!==undefined&&params.gl!=='kr'||params.hl!==undefined&&params.hl!=='ko')return 0
 }else if(params.q!==query||params.gl!=='kr'||params.hl!=='ko'||params.google_domain!=='google.co.kr')return 0
 const utc=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d UTC$/.test(v)?
    Date.parse(v.replace(' ','T').replace(' UTC','Z')):NaN
 const start=utc(meta.created_at),end=utc(meta.processed_at),now=Date.now()
 return start>=now-5*60000&&end>=start&&end<=now+30000?end:0
}
function merchant(name:string){
 const n=name.normalize('NFKC').toLowerCase().replace(/\s+/g,'')
 if(/^(?:네이버쇼핑|네이버스마트스토어|네이버플러스스토어|navershopping|naversmartstore|smartstore\.naver\.com|shopping\.naver\.com)$/.test(n))return '네이버쇼핑'
 if(/^(?:쿠팡|coupang(?:\.com)?)$/.test(n))return '쿠팡'
 if(/^(?:11번가|11st(?:\.co\.kr)?|옥션|g마켓|지마켓|gmarket(?:\.co\.kr)?|올리브영|롯데on|롯데온|ssg\.com|텐바이텐)$/.test(n))return name
 return ''
}
function catalogLink(row:Feed){
 const link=safeLink(row.product_link)
 if(typeof row.product_id!=='string'||!/^[1-9]\d{0,24}$/.test(row.product_id)||!link)return ''
 const u=new URL(link),id=row.product_id
 if(!/^www\.google\.(?:com|co\.kr)$/.test(u.host)||u.searchParams.has('gl')&&u.searchParams.get('gl')!=='kr')return ''
 if(u.pathname==='/shopping/product/'+id||u.pathname==='/search'&&u.searchParams.get('prds')?.split(',').includes('catalogid:'+id))return link
 return ''
}
function restricted(r:Feed){
 return !!(r.second_hand_condition||r.tag||r.installment||r.extensions||r.alternative_price||r.condition||
  r.membership||r.coupon||r.installments_description||r.monthly_payment_duration||r.down_payment||r.estimated_tax||
  r.extracted_estimated_tax||r.alt_currency||r.discount||r.out_of_stock||r.currency&&r.currency!=='KRW')
}
// The optional query binds a network response to the exact outgoing search.
// Raw rows can also be decoded offline, e.g. for an imported preview.
export function shopping(data:unknown,q:string,query?:string):Match[]{
 const feed=fields(data)
 const strict=query!==undefined||'search_metadata' in feed||'search_parameters' in feed
 const checkedAt=strict?checkFeed(feed,query??q):Date.now()
 if(!checkedAt||!searchableQuery(q))return []
 const raw=(data as {shopping_results?:unknown[]})?.shopping_results
 if(!Array.isArray(raw))return []
 const out:Match[]=[]
 for(const value of raw.slice(0,40)){
  const row=value as Record<string,unknown>
  if(!row||typeof row.title!=='string'||typeof row.source!=='string'||typeof row.price!=='string')continue
  const title=decodeText(row.title),source=decodeText(row.source)
  if(!title||title.length>170||source.length>65||privateQuery(title))continue
  const seller=strict?merchant(source):source
  const url=strict?catalogLink(row):safeLink(row.product_link)||safeLink(row.link)
  const amount=row.extracted_price
  if(!url||!seller||!valid(amount,1,99999999)||won(row.price)!==amount)continue
  const quantity=listingCount(q,title)
  const shipping=null
  const reason=!quantity?'동일 상품과 묶음 수량 확인 필요':
    /amazon|temu|아마존|테무|aliexpress|해외|직구/i.test(seller)?'국내 판매 조건 확인 필요':
    restricted(row)||row.multiple_sources?'판매 조건 확인 필요':undefined
  if(strict&&reason)continue
  out.push({seller,title,url,amount,shipping,quantity,provider:'Google 쇼핑',checkedAt,reason})
 }
 return out.sort((a,b)=>Number(!!a.reason)-Number(!!b.reason))
}

function productRestriction(detail:unknown){
 if(typeof detail!=='string')return true
 const text=detail.trim()
 // A threshold for free carriage does not change the advertised product price.
 if(/^(?:(?:배송비\s*)?착불|조건부\s*무료\s*배송|[\d,.]+\s*만?원\s*이상\s*(?:구매\s*시\s*)?무료\s*배송|free (?:delivery|shipping) (?:on )?orders over ₩[\d,]+)$/i.test(text))return false
 return /쿠폰|회원|이상|적립|카드|착불|조건|제외|품절|예약|환산|할인|소진|out of stock|members?|coupon|cashback|orders? over|[+]/i.test(text)
}
function productStores(data:unknown,id:string,q:string,count:number){
 const feed=fields(data),product=fields(feed.product_results),checkedAt=checkFeed(feed,id,true)
 const out:Match[]=[]
 if(!checkedAt||typeof product.title!=='string'||listingCount(q,product.title)!==count||!Array.isArray(product.stores))return out
 for(const value of product.stores.slice(0,40)){
   const row=fields(value),url=safeLink(row.link),title=row.title,amount=row.extracted_price
   if(!url||typeof title!=='string'||listingCount(q,title)!==count||typeof row.name!=='string'||restricted(row)||
     !valid(amount,1,99999999)||won(row.price)!==amount)continue
   const source=merchant(row.name),u=new URL(url)
   const seller=/^(?:brand|smartstore)\.naver\.com$/.test(u.host)&&/^\/[a-z0-9_-]+\/products\/[1-9]\d+\/?$/i.test(u.pathname)?'네이버쇼핑':
    /^(?:www|m)\.coupang\.com$/.test(u.host)&&/^\/(?:vp|vm)\/products\/[1-9]\d+\/?$/.test(u.pathname)?'쿠팡':''
   if(!seller||source&&source!==seller||!row.name.trim()||row.name.length>65||/해외|직구|amazon|temu|aliexpress/i.test(row.name))continue
   const info=row.details_and_offers
   if(!Array.isArray(info)||!info.some(s=>typeof s==='string'&&/^(?:in stock online|in stock|온라인\s*재고\s*있음|재고\s*있음)$/i.test(s))||
      info.some(productRestriction))continue
   const shipping=null
   out.push({seller,title,url,amount,shipping,quantity:count,provider:'Google 쇼핑',checkedAt})
 }
 return out
}

export async function commerceSearch(q:string,count:number,request:(params:Record<string,string>)=>Promise<unknown>,
 details=false,partial=()=>{}):Promise<Match[]>{
 if(!searchableQuery(q)||!valid(count,1,9999)||listingCount(q,q+' '+count+'개')!==count||
    /주문번호|배송지|비밀번호|연락처|일련번호|승인번호|성명|결제|아파트|(?:\d[ -]?){9}/.test(q))return []
 const query=q+' '+count+'개',locale={gl:'kr',hl:'ko',no_cache:'true'}
 const data=fields(await request({...locale,engine:'google_shopping',q:query,google_domain:'google.co.kr'}))
 if(!checkFeed(data,query))throw Error('shopping')
 const out=shopping(data,q,query)
 if(details&&Array.isArray(data.shopping_results)){
   const item=data.shopping_results.slice(0,40).map(fields).find(row=>catalogLink(row)&&!restricted(row)&&
    (row.multiple_sources||typeof row.source!=='string'||!merchant(row.source))&&
    typeof row.title==='string'&&listingCount(q,row.title)===count&&valid(row.extracted_price,1,99999999)&&won(row.price)===row.extracted_price)
   if(item&&typeof item.product_id==='string'){
     const id=item.product_id
     try{
       const detail=await request({...locale,engine:'google_product',product_id:id})
       if(!checkFeed(fields(detail),id,true))partial()
       else out.push(...productStores(detail,id,q,count))
     }catch{partial()}
   }
 }
 return out
}
