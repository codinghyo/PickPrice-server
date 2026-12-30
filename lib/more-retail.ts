import {decodeText,privateQuery,type Match} from './live.ts'
import {validTerm} from './finder.ts'
import {goodsCategory,exactGoods} from './goods.ts'
import {marketSections} from './market-sections.ts'
import {catalogScore,distinctAudience} from './catalog-intent.ts'
import {relevantTitle} from './deal-mode.ts'
import {restrictedPrice} from './coupang.ts'

// Only fixed vocabulary leaves the device for this extra catalogue. Do
// not send typed brand/model details, receipt fragments or photographs.
const sections=new Map(marketSections.filter(([,path])=>/^(?:toys|living|kitchen|office|interior|sports|fashion|beauty)\?/.test(path))
 .map(([label])=>[label.replace(/\s/g,''),label]))
export function yesTerm(query:string):string|undefined{
 if(!validTerm(query)||privateQuery(query))return
 const label=exactGoods(query)||goodsCategory(query)||sections.get(query.replace(/\s/g,''))
 return label&&/^[가-힣 ]{2,20}$/.test(label)?label:undefined
}

const provider='예스24',origin='https://www.yes24.com',path='/product/goods/'
type Row=Record<string,unknown>
type Entry={id:string;title:string;amount:number;category:string}
type Offer=Match&{thumbnail?:string}
type Candidate={source:typeof provider;name:string;url:string;thumbnail?:string;at:number;reason?:string}
const object=(v:unknown):v is Row=>!!v&&typeof v==='object'&&!Array.isArray(v)
const forbidden=/한정|세트|세일특가|특가|세트구성|쿠폰|사은품|골라|구독|예약|묶음|배송|회원|옵션|색상선택|랜덤|택[일1]|리퍼|중고|리필|대여|렌[탈털]|체험|미포함|랜덤|혼합|교환권|선택|요금|각인|추가금|추가비|증정|품절|입고예정|본체제외|낱개판매불가|보호필름|수리|[+~×*]|\d+\s*(개|입|묶음|팩|세트|장입|박스|매입|봉지|포장|쌍)|(?:^|\W)\d+\s*(?:종|color|pcs?|set)\b/i
function validate(h:string){
 if(/Too Many Requests|요청 횟수 초과|<title>\s*429/i.test(h))throw Error('limit')
 if(/접근이 (제한|차단)|<title[^>]*>\s*(?:40[13]|Access Denied|Forbidden|Just a moment)/i.test(h))throw Error('blocked')
 if(!h||h.length>4500000||!h.includes('예스24')||/http-equiv=["']refresh/i.test(h))throw Error('format')
 return h.replace(/<!--[\s\S]*?-->/g,'')
}
const money=(n:number)=>n.toLocaleString('en-US')
function unique(h:string,re:RegExp){
 const found=[...h.matchAll(re)]
 return found.length===1?found[0][1]:undefined
}
// Match the seller's visible title and price to the static order form on
// both pages. No cart requests, no execution of retailer scripts.
function identity(h:string,id:string,title:string){
 const inputs=[...h.matchAll(/<input type="hidden" name="ORD_GOODS_OPT" id="ordOpt_(\d+)" value="([^"]{1,5200})"\s*\/?>/g)]
 if(inputs.length!==1||inputs[0][1]!==id)return
 try{
   const o:unknown=JSON.parse(decodeText(inputs[0][2]))
   if(object(o)&&String(o.goods_no)===id&&o.goods_name===title&&o.goods_state==='02'&&
      typeof o.goodsSortNm==='string'&&o.goodsSortNm.length>0&&o.goodsSortNm.length<=100&&
      o.limit_age_yn==='N'&&o.rent_goods_yn==='N')return o
 }catch{return}
}
function order(h:string,id:string,title:string,o=identity(h,id,title)):Entry|undefined{
 const qty=unique(h,/(<input\b(?=[^>]*name="ORD_GOODS_CNT")[^>]{1,1400}>)/g)
 if(!qty||!qty.includes('id="ordCnt_'+id+'"')||!qty.includes('value="1"')||/\s(?:disabled|readonly)\b/i.test(qty))return
 if(!o||o.add_cart_yn!=='Y'||o.opt_yn!=='N'||o.opt_inst_yn!=='N'||o.opt_salepr!==0||
   o.order_limit_yn!=='N'||o.event_no!==0||(o.min_cnt!==0&&o.min_cnt!==1)||typeof o.goodsSortNm!=='string'||
   typeof o.salePrice!=='number'||!Number.isSafeInteger(o.salePrice)||o.salePrice<=0||o.salePrice>99999999)return
 return {title,id,amount:o.salePrice,category:o.goodsSortNm}
}
// Some GIFT sections are grouped under a parent noun. A category can
// corroborate a title, but must never replace the model/type match.
function department(label:string,term:string){
 const kind=label.replace(/\s/g,''),wanted=term.replace(/\s/g,'')
 if(/용품|액세서리|악세사리|부속품|소품|부품/.test(kind))return false
 if(kind.includes(wanted))return true
 return /^(컵|머그|티웨어)(\/(컵|머그|티웨어))*$/.test(kind)&&/^(머그컵|유리컵|와인잔|맥주잔|텀블러)$/.test(wanted)||
   kind==='가방'&&/^(?:백팩|[가-힣]+(?:백|가방))$/.test(wanted)||
   /^(고급)?필기구$/.test(kind)&&/^(만년필|볼펜|샤프|연필|형광펜)$/.test(wanted)||
   kind==='의자/스툴'&&/^(소파|스툴|의자)$/.test(wanted)
}
function listingPhoto(card:string,id:string,title:string){
 const image=unique(card,/(<img class="lazy"[^>]{1,600}>)/g)
 if(!image||unique(card,/<a href="(\/product\/goods\/\d+)" class="lnk_img"/g)!==path+id)return
 const src=unique(image,/ data-original="([^"]+)"/g)
 const alt=unique(image,/ alt="([^"]*)"/g)
 if(src==='https://image.yes24.com/goods/'+id+'/L'&&alt&&decodeText(alt)===title)return src
}
function listings(h:string,q:string,term:string){
 const rows=new Map<string,Entry>(),candidates=new Map<string,Candidate>(),excluded=new Set<string>()
 const cards=h.split(/<li (?=[^>]{0,130}data-goods-no=)/).slice(1,41)
 if(!cards.length)throw Error(/검색\s*결과가\s*없|검색된\s*상품이\s*없/.test(h)?'empty':'format')
 for(const raw of cards){
   const card=raw.split('</li>')[0],head=card.slice(0,card.indexOf('>'))
   const id=head.match(/data-goods-no="([1-9]\d{4,11})"/)?.[1]
   if(!id)continue
   if(excluded.has(id)){rows.delete(id);candidates.delete(id);continue}
   excluded.add(id)
   if(!head.includes('data-delvbadge="GIFT"')||!head.includes('data-statgb="02"'))continue
   const anchors=[...card.matchAll(/<a class="gd_name" href="\/product\/goods\/(\d+)"[^>]*>([^<>]{2,180})<\/a>/g)]
   if(anchors.length!==1||anchors[0][1]!==id||card.split('class="gd_name"').length!==2)continue
   const title=decodeText(anchors[0][2])
   if(restrictedPrice([title])||privateQuery(title)||distinctAudience(q,title)||
      catalogScore(term,title)<=0||!relevantTitle(q,title))continue
   const meta=identity(card,id,title)
   if(!meta||!department(String(meta.goodsSortNm),term)||/잉크|펜촉|교체심|리필|카트리지|보충심|수리용|보호필름|중고|체험권|교환권|본체제외|단독구매불가|품절|입고예정/.test(title.replace(term,'')))continue
   const thumbnail=listingPhoto(card,id,title)
   const reason=meta.opt_yn==='Y'||meta.opt_inst_yn==='Y'||forbidden.test(title)?'selection':'unverified'
   candidates.set(id,{name:title,url:origin+path+id,at:Date.now(),source:provider,reason,...(thumbnail?{thumbnail}:{})})
   if(forbidden.test(title))continue
   const entry=order(card,id,title,meta)
   if(!entry||unique(card,/<strong class="txt_num"><em class="yes_b">([\d,]+)<\/em>원<\/strong>/g)!==money(entry.amount))continue
   rows.set(id,entry)
 }
 return {items:[...rows.values()].slice(0,3),candidates}
}
function detail(h:string,item:Entry):Offer|undefined{
 const {id,title,amount,category}=item,url=origin+path+id
 const ld=unique(h,/<script type="application\/ld\+json">([\s\S]{1,35000}?)<\/script>/g)
 if(!ld)return
 let p:unknown
 try{p=JSON.parse(ld)}catch{return}
 if(!object(p)||p['@type']!=='Product'||p.productID!==id||p.sku!==id||p.url!==url||p.hasVariant!==undefined||
   p.name!==title||!object(p.offers))return
 const o=p.offers
 if(o['@type']!=='Offer'||o.priceCurrency!=='KRW'||o.price!==amount||o.url!==url||
   o.availability!=='https://schema.org/InStock'||o.itemCondition!=='https://schema.org/NewCondition'||
   !object(o.seller)||o.seller.name!=='YES24'||Object.keys(o).some(k=>!['@type','price','priceCurrency','availability','url','itemCondition','seller'].includes(k)))return
 const visible=h.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
 const headers=[...visible.matchAll(/<h2 class="gd_name">([^<>]{1,260})<\/h2>/g)]
 const result=order(visible,id,title)
 if(!headers.length||headers.some(m=>decodeText(m[1])!==title)||result?.amount!==amount||result.category!==category||
   unique(visible,/<meta property="og:url" content="([^"]+)"/g)!==url||
   unique(visible,/<span class='nor_price'><em class='yes_m'>([\d,]+)<\/em>원<\/span>/g)!==money(amount)||
   !visible.includes('onclick="addOrder(')||!visible.includes('nomemberOrderInfo')||
   ['isOptionGoods','isOptionInsert','isPartGoods'].some(key=>unique(h,new RegExp('static_variables\\.'+key+' = "([NY])";','g'))!=='N'))return
 const thumbnail='https://image.yes24.com/goods/'+id+'/xl'
 const photo=object(p.image)&&p.image.url===thumbnail&&p.image.contentUrl===thumbnail&&p.image.name===title&&
  unique(visible,/<meta property="og:image" content="([^"]+)"/g)===thumbnail
 return {title,url,provider,seller:provider,amount,quantity:1,checkedAt:Date.now(),shipping:null,
   evidence:{stock:'단품 재고 있음',order:'수량 1 · 단품 바로구매'},...(photo?{thumbnail}:{})}
}
export async function moreRetail(q:string,read:(url:string)=>Promise<string>,report:(provider:string,error:unknown)=>void,candidate?:(c:Candidate)=>void):Promise<Offer[]>{
 const term=yesTerm(q)
 if(!term)return []
 const found:Offer[]=[],unpriced=new Map<string,Candidate>()
 try{
   const html=validate(await read(origin+'/Product/Search?domain=GIFT&query='+encodeURIComponent(term)))
   const {items,candidates}=listings(html,q,term)
   for(const [id,row] of candidates)unpriced.set(id,row)
   const seen=new Set<string>()
   for(const item of items){
     if(seen.has(item.title))continue
     const page=validate(await read(origin+path+item.id))
     const offer=detail(page,item)
     if(offer){found.push(offer);seen.add(item.title);unpriced.delete(item.id)}
     else{
       // A changed or unavailable SKU invalidates the listing itself.
       const headers=[...page.matchAll(/<h2 class="gd_name">([^<>]{1,260})<\/h2>/g)]
       if(!headers.length||headers.some(m=>decodeText(m[1])!==item.title)||
          unique(page,/<meta property="og:url" content="([^"]+)"/g)!==origin+path+item.id||
          !identity(page,item.id,item.title)||/schema\.org\/(OutOfStock|SoldOut|Discontinued)/.test(page))unpriced.delete(item.id)
     }
   }
   if(!found.length)report(provider,Error('unverified'))
 }catch(err){report(provider,err)}
 // Candidate-only data cannot reach comparison, filtering or history.
 if(candidate)for(const item of unpriced.values())candidate(item)
 return found
}
