import {listingCount,privateQuery,searchableQuery,type Match} from './live.ts'

// KorDataFeed search contract https://api.kordatafeed.com/api/v1/naver/docs/schema
// Only a specific listing verifies the product, stock and actual selling price.
type Row=Record<string,unknown>
const record=(s:unknown):Row=>s&&typeof s==='object'&&!Array.isArray(s)?s as Row:{}
const won=(v:unknown,lo:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=lo&&v<=99999999
function listing(raw:unknown){
 if(typeof raw!=='string'||raw.length>1700)return
 try{
   const u=new URL(raw)
   if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash)return
   if(/^(?:m\.)?(?:smartstore|brand)\.naver\.com$/.test(u.hostname)&&/^\/[a-zA-Z0-9_-]{1,80}\/products\/[1-9]\d{4,14}\/?$/.test(u.pathname)){
     if([...u.searchParams.keys()].some(k=>!/^(?:NaPm|nl-query|nl-au|n_media|n_query|nt_source|utm_source|utm_medium|utm_campaign)$/i.test(k)))return
     return {seller:'네이버쇼핑',url:u.origin+u.pathname}
   }
   if(u.hostname==='www.coupang.com'&&/^\/vp\/products\/[1-9]\d{3,14}$/.test(u.pathname)&&
     /^[1-9]\d{3,14}$/.test(u.searchParams.get('vendorItemId')||'')&&u.searchParams.getAll('vendorItemId').length===1){
     if([...u.searchParams.keys()].some(k=>!['vendorItemId','itemId'].includes(k)))return
     return {seller:'쿠팡',url:u.href}
   }
 }catch{return}
}
export async function retailPrices(q:string,count:number,post:(body:Row)=>Promise<unknown>):Promise<Match[]>{
 if(!Number.isSafeInteger(count)||count<1||count>9999||privateQuery(q)||!searchableQuery(q)||
   listingCount(q,q+' '+count+'개')!==count||/승인번호|회원|환자|인증|연락처|주문번호|전화|일련번호|성명|고객|주민|진료|비밀번호|(?:\d[ -]?){9}/.test(q))return []
 const reply=record(await post({query:q+' '+count+'개',page:1,sort:'price_asc',fresh:true,include_raw:false}))
 const items=record(reply.data).items
 if(reply.module!=='search'||reply.cache_hit!==false||!['live','real'].includes(String(reply.upstream_mode))||!Array.isArray(items))throw Error('unverified response')
 const result:Match[]=[]
 for(const item of items.slice(0,80)){
   const row=record(item),shop=listing(row.product_url)
   const amount=row.sale_price_krw,shipping=row.delivery_fee_krw
   const title=typeof row.title==='string'?row.title.trim():''
   if(!shop||row.is_ad!==false||row.is_sold_out||row.is_overseas||row.is_membership_only||
     row.has_coupon_or_npay_badge||row.min_order_amount||row.min_order_quantity&&row.min_order_quantity!==1||
     !won(row.stock_quantity,1)||!won(amount,1)||!title||privateQuery(title)||
     /증정|사은품|조건부|깜짝|카드할인|적립|쿠폰|해외|품절|렌탈|무료체험|한정|체험단|특가|와우회원|정기배송|시크릿|랜덤|선택|묶음|리퍼|정기구독|착불|이상\s*무료/.test(title)||
     listingCount(q,title)!==count)continue
   if(shop.seller==='쿠팡'&&!/^(쿠팡|Coupang)$/i.test(String(row.mall_name)))continue
   if(shop.seller==='네이버쇼핑'&&row.product_id&&new URL(shop.url).pathname.split('/').filter(Boolean).at(-1)!==String(row.product_id))continue
   result.push({...shop,title,amount,shipping:won(shipping,0)?shipping:null,quantity:count,checkedAt:Date.now(),provider:'KorDataFeed'})
 }
 return result
}
