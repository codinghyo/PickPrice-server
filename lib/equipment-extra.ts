import {partnerCaution,partnerWarning} from './partner-warning.ts'
import {restrictedPrice} from './coupang.ts'
import {equipmentBrand,equipmentCategory,equipmentMatches,equipmentModel,equipmentTerms,modelSearch,peripheralHint} from './equipment.ts'
import {validTerm} from './finder.ts'
import {decodeText,privateQuery,type Match} from './live.ts'
import {currentQuote} from './value.ts'
import {tenListing} from './ten-offer.ts'
import {tenDetailPhoto,tenDirectory} from './ten-directory.ts'
import {isCoupangAsset,tenPhotoID} from './listing-photo.ts'
import {detailPool} from './detail-pool.ts'

type Read=(url:string)=>Promise<string>
type Report=(provider:string,reason:unknown)=>void
type Candidate={photoTarget?:string;choices?:string[];basePrice?:{amount:number;checkedAt:number};fixedUnit?:{amount:number;at:number};title:string;provider:string;url:string;checkedAt:number;thumbnail?:string}
type Article={title:string;url:string;orderHint?:number;thumbnail?:string}
type Diagnose=(url:string,reason:string)=>void
type Json=Record<string,unknown>
const ten='텐바이텐',affiliate='20PERCENT'
const tenItem='https://www.10x10.co.kr/shopping/category_prd.asp?itemid='
const partnerItem='https://20percent.co.kr/i/'
// Category names come from the app lexicon, codes and brands from public
// listings. Retain no user terms, prices, URLs, IDs or private information.
// A hint is only a navigation shortcut and must survive a fresh lookup.
const guides=new Map<string,{expires:number;category:string}>()
function key(title:string){
 const code=equipmentModel(title),brand=equipmentBrand(title)
 return [code&&'model:'+code,brand&&'brand:'+brand].filter(Boolean)
}
function suggest(q:string){
 const now=Date.now()
 for(const [id,row] of guides)if(row.expires<=now)guides.delete(id)
 for(const id of key(q)){
   const entry=guides.get(id)
   if(entry?.category)return entry.category
 }
 return ''
}
function observe(rows:Article[],category:string,at:number){
 for(const row of rows)for(const id of key(row.title)){
   const old=guides.get(id)
   if(old&&old.expires>at){
     // A maker may cover several categories. Never assign it at random.
     if(old.category!==category)old.category=''
     continue
   }
   if(guides.size>=200)guides.delete(guides.keys().next().value!)
   guides.set(id,{expires:at+15*60000,category})
 }
}
// Prefixes observed in public category listings only route a cold lookup.
// A family is never a product or price match. equipmentMatches still needs
// the entire requested code in the title before we fetch its product page.
const families:[RegExp,string][]=[
 [/^(?:CMC[A-Z]{0,2}|GRC)\d{2,}/,'안마의자'],
 [/^(?:QR(?:SE|BE|TA)|MDRT|RKA|REFC|RF|RS|RT)\d{2,}/,'냉장고'],
 [/^(?:WFE?|LW|MA[ERS]?|MF)\d{2,}[A-Z]/,'세탁기'],
 [/^(?:MMW(?:WC)?|MW|MCRCR)\d{2,}/,'전자레인지'],
 [/^(?:KU|WN|WITH)\d{2,}(?:[A-Z]|UHD|FHD)|^(?:LG)?OLED\d{2}/,'TV'],
 [/^(?:NT\d{3}[A-Z]|1[34567]ZB\d{2}|PV\d{4})/,'노트북']
]
function directory(q:string){
 const category=equipmentCategory(q)||peripheralHint(q)
 if(!category){
   const model=equipmentModel(q)
   return suggest(q)||families.find(([pattern])=>pattern.test(model))?.[1]||
     (/^(?:코지마|바디프랜드|휴테크|브람스|누하스)$/.test(equipmentBrand(q))?'안마의자':'')
 }
 // Some broad umbrella groupings have no directory page of their own.
 // Use one catalog subcategory. The original query is still mandatory.
 if(['주방가전','운동기구','생활가전','건강기구','전자기기'].includes(category)){
   for(const hint of equipmentTerms(category).slice(1)){
     const branch=equipmentCategory(hint)
     if(branch&&branch!==category)return branch
   }
 }
 return category
}
const clean=(v:unknown)=>typeof v==='string'?decodeText(v).normalize('NFKC').trim():''
const obj=(v:unknown):v is Json=>!!v&&typeof v==='object'&&!Array.isArray(v)
const banned=/렌탈|렌트|대여|리스료|월납|할부|(?<!무)약정|선납|가입비|지원금|회원전용|회원가|쿠폰|청구할인|카드할인|판매중지|품절|판매종료|가격문의|일시중단|예약판매|리퍼|전시상품|중고|랜덤|택[일1]|선택|골라담|사은품|증정|세트|묶음|패키지|기획전|\d+\+\d+|(?:^|\D)(?:[2-9]|[1-9]\d+)(?:대|개(?!월)|팩|입구성)|(?:used|refurbished|rental|bundle)\b/i
const conditional=/구독|렌[탈털트]|랜탈|대여|리스료|월정액|월요금|월납|월이용료|월임대|의무사용|위약금|사전예약|(?<!무)약정|보상판매|제휴카드|카드결제시|청구할인|할인쿠폰|쿠폰전용|최대혜택가|체감가|신규가입|등급전용|정기결제|추가금|옵션필수|필수옵션|옵션선택|색상선택|옵션별가격|선택시|최소구매|최소주문|택[일1]|품절|예약판매|판매종료|판매중지|일시중지|재입고알림|soldout|subscription|leaseonly|rental/i
const spare=/부품|부속|교체키트|정품필터|본체제외|본체미포함|설치서비스|설치비용|렌탈료|월[\d,]+원|반품미개봉|리퍼브|리퍼비시|오픈박스|openbox|spareparts?|partsonly|replacement/i
function conditionalPrice(text:string){
 return restrictedPrice([text])||conditional.test(text.replace(/\s/g,''))
}
function relevant(q:string,title:string){
 const compact=title.replace(/\s/g,'')
 return title.length<=180&&!privateQuery(title)&&!banned.test(compact)&&!spare.test(compact)&&!conditionalPrice(compact)&&equipmentMatches(q,title)
}
function structured(html:string,type:string){
 const out:Json[]=[]
 for(const [,json] of html.matchAll(/<script\b[^>]{0,350}\stype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
   if(json.length>350000)continue
   try{
     const value:unknown=JSON.parse(json)
     if(obj(value)&&value['@type']===type)out.push(value)
   }catch{continue}
 }
 return out
}
// The directory's own amount can prioritize a detail request. Only confirmed()
// may create a quote. Do not use schema list prices, payment plans, shipping,
// unit-cost captions, discounts or crossed-out amounts as scheduling inputs.
function tileAmount(value?:string){
 if(!value||!/^[1-9]\d{0,2}(?:,\d{3}){0,2}$/.test(value))return
 const amount=Number(value.replaceAll(',',''))
 return amount<=99999999?amount:undefined
}
export function tenHints(html:string,articles:Map<string,Article>){
 const seen=new Set<string>()
 const cards=html.matchAll(/<a href="\/shopping\/category_prd\.asp\?itemid=([1-9]\d{4,9})" target="_blank" rel="opener" data-ssr-item="\1">([\s\S]{1,4500}?)<\/a>/g)
 for(const [,id,card] of cards){
   const item=articles.get(tenItem+id)
   if(!item)continue
   if(seen.has(id)){delete item.orderHint;continue}
   seen.add(id)
   if(/<a\b|<select\b|<script\b|<!--/i.test(card)||card.split('data-product-title').length!==2||
      card.split('data-product-price').length!==2||card.split('class="price"').length!==2)continue
   const row=card.match(/<h3 class="itemNm productCardTitle" data-product-title>([^<>]{2,240})<\/h3>\s*<div class="priceInfoWrap" data-product-price>\s*(?:<strong class="discount">\d{1,2}%<\/strong>\s*)?<strong class="price">([\d,]+)<\/strong>\s*<\/div>/)
   if(!row||clean(row[1])!==item.title||conditionalPrice(clean(card.replace(/<[^>]*>/g,' '))))continue
   item.orderHint=tileAmount(row[2])
 }
}
function products(html:string,provider:string,q:string){
 const out=new Map<string,Article>()
 const conflicts=new Set<string>()
 const assetOwner=new Map<string,string>(),ambiguous=new Set<string>()
 function add(item:Article){
   const prior=out.get(item.url)
   if(!prior)out.set(item.url,item)
   else if(prior.title!==item.title)conflicts.add(item.url)
   else {
     if(prior.orderHint!==item.orderHint)delete prior.orderHint
     if(prior.thumbnail!==item.thumbnail)delete prior.thumbnail
   }
 }
 if(provider===ten){
   const directory=tenDirectory(html)
   if(directory.state!=='ok')throw Error(directory.state)
   for(const item of directory.items)if(relevant(q,item.title))add(item)
   tenHints(html,out)
 }else{
   // This directory truncates schema names on long titles. Keep the entire
   // visible configuration and read only the immediately adjacent price.
   for(const [,id,card] of html.matchAll(/<a class="(?:item|rk)" href="\/i\/([1-9]\d{4,14})">([\s\S]{1,8000}?)<\/a>/g)){
     if(/<a\b|<script\b|<!--/i.test(card)||card.split('class="nm"').length!==2)continue
     const title=clean(card.match(/<span class="nm">([^<>]{2,180})<\/span>/)?.[1])
     const url=partnerItem+id
     if(!relevant(q,title)||conditionalPrice(clean(card.replace(/<[^>]*>/g,' '))))continue
     const value=card.match(/<span class="nm">[^<>]{2,180}<\/span>\s*<span class="pr">([\d,]+)원<\/span>/)?.[1]
     // Reject opaque ad images. Only use the static product file attached to
     // this directory tile and suppress duplicates across options.
     const src=card.match(/^\s*<span class="thumb"><img src="([^"]{1,350})" alt=""/)?.[1]
     const thumbnail=src&&isCoupangAsset(src)&&card.split('<img ').length===2?src:undefined
     if(thumbnail){
       if(assetOwner.has(thumbnail)&&assetOwner.get(thumbnail)!==url)ambiguous.add(thumbnail)
       assetOwner.set(thumbnail,url)
     }
     add({title,url,...(thumbnail?{thumbnail}:{}),orderHint:card.split('class="pr"').length===2?tileAmount(value):undefined})
   }
 }
 for(const url of conflicts)out.delete(url)
 for(const entry of out.values())if(entry.thumbnail&&ambiguous.has(entry.thumbnail))delete entry.thumbnail
 // Prefer a disclosed model number to an otherwise plausible product family.
 return [...out.values()].sort((a,b)=>Number(!!equipmentModel(b.title))-Number(!!equipmentModel(a.title)))
}

function partnerTime(html:string,amount:string,now:number){
 const meta=html.match(/<meta name="description" content="[^"]{0,180}?지금 ([0-9,]+)원\((\d{1,2})월 (\d{1,2})일 (\d{1,2})시 확인\)/)
 if(!meta)return '제휴처 확인 시각 미표시'
 if(meta[1]!==amount)return '제휴처 표시가 불일치'
 const summary=html.split('</h1>')[1]?.split('확인 가격')[0]?.slice(0,3600)
 const badges=html.split('<h1>')[0].slice(-1800).match(/<div class="badge-row">([\s\S]*?)<\/div>\s*$/)?.[1]||''
 if(conditionalPrice(clean((badges+' '+summary).replace(/<[^>]*>/g,' ')))||/<select\b|type=["']radio/i.test(summary||''))return '제휴처 구매 조건·옵션 확인 필요'
 if(!summary||!summary.includes(meta[2]+'월 '+meta[3]+'일 '+meta[4]+'시 확인 기준 '+amount+'원')||
    summary.split('<div class="pr">').length!==2||!summary.includes('<div class="pr">'+amount+'원</div>'))return '제휴처 가격·시각 불일치'
 const [, ,month,day,hour]=meta
 const date=new Date(now+9*3600000)
 for(const y of [date.getUTCFullYear(),date.getUTCFullYear()-1]){
   const checkedAt=Date.UTC(y,+month-1,+day,+hour-9)
   const local=new Date(checkedAt+9*3600000)
   if(local.getUTCMonth()+1===+month&&local.getUTCDate()===+day&&local.getUTCHours()===+hour&&checkedAt<=now&&
      currentQuote({provider:affiliate,checkedAt},now))return checkedAt
 }
 return '제휴처 확인 시각 만료·오류'
}
function tenControls(html:string,id:string,amount:string){
 // The monthly interest-free payment next to the cash price is not a sale
 // price. Bind to the sale row and an enabled, single-unit checkout.
 const body=html.replace(/<!--[\s\S]*?-->/g,'')
 const start=body.indexOf('<dt>판매가</dt>')
 const end=body.indexOf('>바로구매</a>',start)
 if(start<0||end<start||end-start>100000)return '판매가·바로구매 확인 불가'
 const controls=body.slice(start,end)
 const label=clean(controls.match(/^<dt>판매가<\/dt>\s*<dd>([\s\S]{1,300}?)<\/dd>/)?.[1]?.replace(/<[^>]*>/g,''))
 if(label!==amount+'원'||controls.lastIndexOf('<dt>판매가</dt>')!==0)return '판매가 불일치'
 const text=clean(controls.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]*>/g,' '))
 if(text.match(/상품코드\s*(\d+)/)?.[1]!==id)return '상품코드 불일치'
 // A hidden cart template mentions coupons and placeholders even on fixed
 // price pages. Do not infer a discount from generic payment information.
 if(/<select\b|<input\b[^>]*\btype\s*=\s*["']?(?:radio|checkbox)|<dt>\s*(?:필수\s*)?옵션|<a\b[^>]*(?:\bdisabled\b|aria-disabled=["']true)/i.test(controls)||
    conditionalPrice(text.replace('쿠폰 적용은 주문결제 단계에서 가능합니다.','')))return '구매 조건·옵션 확인 필요'
 if(!/<dt>주문수량<\/dt>[\s\S]{1,600}?\$\("#itemea"\)\.numSpinner\(\{min:1,max:[1-9]\d*,step:1,value:1\}\)/.test(controls))return '기본 주문 수량 미확인'
 return ''
}
// A selector prevents a verified price. A single style/color with only
// size choices can still have a verifiable representative image.
export function sizeOnlyHero(html:string,title:string,url:string,image:unknown){
 if(typeof image!=='string'||!/(?:^|\s)[a-z0-9]{2,10}\d{2,6}-[a-z0-9]{2,6}(?:$|\s)/i.test(title))return false
 const headings=[...html.matchAll(/<h1 class="pdtName">([^<]{1,220})<\/h1>/gi)]
 const heroes=[...html.matchAll(/<img class="bsImage" src="([^"]+)"[^>]{0,970}\balt="([^"]+)"/gi)]
 if(headings.length!==1||clean(headings[0][1])!==title||heroes[0]?.[1]!==image||clean(heroes[0]?.[2])!==title||
   !html.includes('<link rel="canonical" href="'+url+'"'))return false
 const selectors=[...html.matchAll(/<select\b[^>]{1,200}\bname=['"]item_option[^'"]*['"][^>]*>([\s\S]{1,20000}?)<\/select>/gi)]
 if(selectors.length!==1)return false
 const [hint,...values]=[...selectors[0][1].matchAll(/<option\b[^>]*>([^<]*)<\/option>/gi)].map(m=>clean(m[1]))
 if(!/^(?:(?:컬러|색상)\s*:\s*)?(?:신발)?사이즈\s*선택$/.test(hint)||!values.length)return false
 const colors=new Set<string>()
 for(const value of values){
   const choice=value.match(/^(?:([가-힣a-zA-Z ]+):)?(?:\d{2,3}(?:\.5)?(?:mm)?|X{0,3}[SML])(?:\s*\(품절\))?$/i)
   if(!choice||!!choice[1]!==hint.includes(':'))return false
   const color=(choice[1]||'').toLowerCase().replaceAll(' ','')
   if(!title.toLowerCase().replaceAll(' ','').includes(color))return false
   colors.add(color)
 }
 return colors.size===1
}
function attachTenPhoto(html:string,product:Json,id:string,card?:Candidate,style=false){
 // Do not request any extra resources here. This runs only after the page,
 // merchant SKU, full title and either a fixed option or size-only style agree.
 if(!card||typeof product.image!=='string')return
 // Some retail models have only words in their names. Require an explicit
 // single SKU, visible name, no variant controls and matching photo revisions
 // on this exact detail page before showing its image.
 if(!style&&!equipmentModel(card.title)){
   const image=tenDetailPhoto(html,card.title,card.url)
   if(image)card.thumbnail=card.thumbnail&&card.thumbnail!==image?undefined:image
   return
 }
 const metas=html.match(/<meta\b[^>]{0,500}\bproperty="og:image"[^>]{0,500}>/gi)
 if(metas?.length!==1)return
 const src=metas[0].match(/^<meta property="og:image" id="meta_og_image" content="([^"]{1,150})"\s*\/?>$/)?.[1]
 if(!src||tenPhotoID(src)!==id)return
 const variant=product.image.match(/^https:\/\/thumbnail\.10x10\.co\.kr\/webimage\/image\/basic600\/(\d{1,6}\/B\d{9,10}(?:-\d{1,3})?\.jpg)\?cmd=thumb&w=1200&h=1200&fit=true&ws=false$/)
 if(variant&&src.endsWith('/'+variant[1])){
   if(card.thumbnail&&card.thumbnail!==src)delete card.thumbnail
   else card.thumbnail=src
 }
}
function confirmed(html:string,provider:string,article:Article,now:number,order:ReturnType<typeof tenListing>|undefined,card?:Candidate):Match|string{
 if(html.length>4500000)return '상세 자료 크기 초과'
 const {url,title}=article
 const id=url.slice((provider===ten?tenItem:partnerItem).length)
 const data=structured(html,'Product')
 if(provider===affiliate&&/마지막으로 확인|하루 넘게 새 가격/.test(html.split('</h1>')[1]?.slice(0,350)||''))return '제휴처 24시간 초과 기록'
 if(!data.length)return '상품 코드·재고 검증 자료 없음'
 if(data.length!==1)return '단일 판매 상품 확인 불가'
 if(data[0].sku!==id||clean(data[0].name)!==title)return '목록과 상세 상품·옵션 불일치'
 const sale=data[0].offers
 if(!obj(sale)||sale['@type']!=='Offer'||sale.url!==url)return '단일 판매 옵션 확인 불가'
 if(provider===ten&&data[0].productID==='10x10:'+id&&data[0].hasVariant===undefined&&
     sizeOnlyHero(html,title,url,data[0].image)){
   attachTenPhoto(html,data[0],id,card,true)
   return '사이즈별 재고·구매 조건 미확인'
 }
 if(sale.availability!=='https://schema.org/InStock')return '재고 미확인 또는 품절'
 if(sale.eligibleQuantity!==undefined||sale.eligibleCustomerType!==undefined||sale.priceSpecification!==undefined||
   sale.addOn!==undefined||sale.businessFunction!==undefined&&!/[/#]Sell$/.test(clean(sale.businessFunction))||
   data[0].hasVariant!==undefined||conditionalPrice(clean(sale.description)))return '판매 옵션·가격 조건 확인 필요'
 if(sale.priceCurrency!=='KRW'||
    typeof sale.price!=='number'&&typeof sale.price!=='string'||
    !/^[1-9]\d{0,7}$/.test(String(sale.price)))return '원화 상품가 미확인'
 if(sale.itemCondition!==undefined&&sale.itemCondition!=='https://schema.org/NewCondition')return '신상품 여부 미확인'
 if(sale.priceValidUntil!==undefined){
   const until=clean(sale.priceValidUntil)
   if(!/^\d{4}-\d\d-\d\d$/.test(until)||!Number.isFinite(Date.parse(until))||
      !new Date(until).toISOString().startsWith(until)||until<new Date(now+9*3600000).toISOString().slice(0,10))return '판매가 적용 기간 만료·오류'
 }
 const amount=Number(sale.price),formatted=amount.toLocaleString('en-US')
 const common={title,provider,url,quantity:1,amount,shipping:null}
 if(provider===ten){
   if(data[0].productID!=='10x10:'+id||sale.itemCondition!=='https://schema.org/NewCondition'||
      clean(html.match(/<title[^>]*>([^<]+?)\s*\|\s*텐바이텐\s*<\/title>/i)?.[1])!==title)return '신상품·모델 일치 미확인'
   // A genuine list price plus an instant discount must still pass the
   // item, stock, order and visible-price checks. Never fall back to list price.
   if('hasPriceSpecification' in sale||html.includes('<dt>할인판매가</dt>')||html.includes('옵션없음 선택</option>')){
     const discounted=order?.offer()
     if(!discounted||discounted.amount!==amount)return '할인가·구매 조건 미확인'
     attachTenPhoto(html,data[0],id,card)
     return discounted
   }
   const reason=tenControls(html,id,formatted)
   if(reason)return reason
   attachTenPhoto(html,data[0],id,card)
   return {...common,seller:ten,checkedAt:now}
 }
 if(data[0].url!==url||clean(html.match(/<h1>([^<>]{2,180})<\/h1>/)?.[1])!==title)return '제휴처 상세 상품 불일치'
 if(partnerCaution(html))return partnerWarning
 const checkedAt=partnerTime(html,formatted,now)
 if(typeof checkedAt==='string')return checkedAt
 return {...common,seller:'쿠팡',checkedAt,note:'쿠팡 파트너스 제휴처의 확인가 · 결제 전 옵션 확인'}
}

// Only the catalog's category label goes to the affiliate directory. The
// existing store search accepts product names and model numbers directly.
export async function equipmentExtra(q:string,read:Read,report:Report,candidate?:(c:Candidate,orderHint?:number)=>void,
 focus?:string|readonly string[],diagnose?:Diagnose,initialLimit=3):Promise<Match[]>{
 if(!validTerm(q)||!modelSearch(q))return []
 const term=equipmentTerms(q)[0],category=directory(q)
 const ids=focus===undefined?undefined:[...new Set(typeof focus==='string'?[focus]:focus)]
   .filter(id=>typeof id==='string'&&/^(?:텐바이텐:[1-9]\d{4,9}|20PERCENT:[1-9]\d{4,14})$/.test(id)).slice(0,4)
 const limit=Number.isInteger(initialLimit)?Math.max(1,Math.min(6,initialLimit)):3
 const stopped=new Set<string>()
 const cards=new Map<string,Candidate>()
 function issue(provider:string,error:unknown){
   report(provider,error)
   const message=error instanceof Error?error.message:String(error)
   if(/^(?:(?:HTTP\s*)?(?:401|403|429)\b|blocked|limit)/i.test(message)){
     stopped.add(provider)
     return /429|limit/i.test(message)?'요청 횟수 제한':'판매처 접근 제한'
   }
   if(/408|504|timeout|timed?\s*out|aborted/i.test(message)||error instanceof Error&&/Abort|Timeout/.test(error.name))return '상세 조회 시간 초과'
   return /404/.test(message)?'상세 상품 페이지 없음':'판매처 연결 실패'
 }
 async function page(url:string){
   const html=await read(url)
   if(/Too Many Requests|요청 횟수 초과|<title>\s*429\b/i.test(html))throw Error('limit')
   if(/접근이 제한|접근이 차단|<title>\s*(?:40[13]\b|Access Denied|Forbidden)/i.test(html))throw Error('blocked')
   return html
 }
 const jobs:[string,string][]=[]
 if(term&&validTerm(term))jobs.push([ten,'https://www.10x10.co.kr/search/renewal/index.asp?rect='+encodeURIComponent(term)])
 if(category&&validTerm(category))jobs.push([affiliate,'https://20percent.co.kr/p/'+encodeURIComponent(category)])
 const groups=await Promise.all(jobs.map(async([provider,url])=>{
   if(ids&&!ids.some(id=>id.startsWith(provider+':')))return []
   try{
     const html=await page(url)
     if(html.length>4500000||!html.includes(provider))throw Error('format')
     const prefix=provider===ten?tenItem:partnerItem
     // IDs can narrow a fresh directory response, never create a URL.
     const rows=products(html,provider,q).map((row,rank)=>({...row,provider,rank,id:provider+':'+row.url.slice(prefix.length)}))
       .filter(row=>!ids||ids.includes(row.id))
     if(ids)rows.sort((a,b)=>ids.indexOf(a.id)-ids.indexOf(b.id))
     const at=Date.now()
     if(provider===affiliate)observe(rows,category,at)
     for(const {title,url,orderHint,thumbnail} of rows.slice(0,20)){
       const card={title,url,provider,checkedAt:at,...(thumbnail?{thumbnail}:{})}
       cards.set(url,card)
       candidate?.(card,orderHint)
     }
     if(!rows.length)throw Error('empty')
     return ids?rows:rows.slice(0,limit)
   }catch(e){issue(provider,e);return []}
 }))
 // Interleave providers initially. A user-requested batch follows selection
 // order, with two in flight at most, even across different providers.
 const queue=groups.flat()
 if(ids)queue.sort((a,b)=>ids.indexOf(a.id)-ids.indexOf(b.id))
 else queue.sort((a,b)=>a.rank-b.rank)
 const checked=await detailPool(queue,async row=>{
     const {provider,url}=row
     if(stopped.has(provider)||ids&&stopped.size){diagnose?.(url,'접근 제한으로 조회 중단');return}
     try{
       const html=await page(url),now=Date.now(),listing=cards.get(url)
       const order=provider===ten?tenListing(html,row.title,url,now):undefined
       if(provider===affiliate&&listing&&html.length<=4500000){
         // Verify the selected item's public identifiers in both canonical
         // and purchase anchors. Do not fetch, retain or replay ad links.
         const heading=html.match(/<h1>([^<>]{2,255})<\/h1>/)
         const buy=html.match(/<a class="btn fill" href="https:\/\/link\.coupang\.com\/re\/[^"<>]{1,1200}?&amp;pageKey=([1-9]\d{3,14})&amp;itemId=[1-9]\d{3,14}&amp;vendorItemId=([1-9]\d{3,14})(?:&amp;|")/)
         const same=html.split('<h1>').length===2&&clean(heading?.[1])===listing.title&&
           html.split('rel="canonical"').length===2&&html.includes('<link rel="canonical" href="'+url+'">')
         if(!same)delete listing.thumbnail
         else if(buy&&html.split('vendorItemId=').length===2&&partnerItem+buy[2]===url)listing.photoTarget=buy[1]+':'+buy[2]
       }
       const result=confirmed(html,provider,row,now,order,listing)
       if(order&&listing&&typeof result==='string'&&/옵션|구매 조건/.test(result)){
         const choices=order.choices()
         if(choices.length){
           listing.choices=choices
           const before=order.basePrice()
           if(before)listing.basePrice={amount:before,checkedAt:now}
         }
       }
       // A single sale listing can verify its own purchase price without
       // establishing an OEM model. It can never join another listing.
       if(provider===ten&&listing&&typeof result!=='string'&&!equipmentModel(row.title)&&
         !equipmentModel(q)&&!equipmentBrand(q)&&equipmentCategory(q)&&equipmentCategory(q)===equipmentCategory(row.title)){
         const spec=[...html.matchAll(/<em>품명 및 모델명<\/em>\s*:\s*([^<]+)/g)]
         const field=clean(spec[0]?.[1]).replace(/\s/g,'')
         const label=row.title.replace(/\s/g,'')
         // A merchant reference after a slash can be omitted only if the
         // rest of the specification exactly names this particular listing.
         const cleanSpec=(s:string)=>s.replace(/[\[\]()/]/g,'')
         const sameRetail=cleanSpec(field.replace(/\/[1-9]\d{4,9}$/,''))===cleanSpec(label.replace(/_\([1-9]\d{4,9}\)$/,''))&&
           /\d+(?:\.\d+)?(?:cm|mm|kg|inch)/i.test(label)
         const specific=sameRetail||field===label||/^(?:상품|제품)?상세(?:설명|정보|페이지|이미지)?(?:참조|참고)$/.test(field)&&
           /\d+(?:\.\d+)?(?:cm|mm|kg|inch)|[가-힣]{2,}형|[가-힣]{2,}식/i.test(label)||
           field.endsWith(equipmentCategory(q))&&/^(?:[a-zA-Z]+)[가-힣]+$/.test(field)&&
           /(?:블랙|화이트|핑크|그린|블루|그레이|옐로우|실버|레드)$/.test(label)
         if(spec.length===1&&specific){
           const checked=order?.offer()
           if(checked&&checked.amount===result.amount&&checked.checkedAt===result.checkedAt)
             listing.fixedUnit={amount:checked.amount,at:checked.checkedAt}
         }
       }
       if(typeof result==='string'){
         const card=cards.get(url)
         // Price disagreement alone does not invalidate an independently
         // verified listing ID, matching heading and image.
         if(card&&result!=='판매가 불일치'&&/불일치|품절|옵션.*불가|상품코드/.test(result))delete card.thumbnail
         else if(card&&provider===ten&&/^(?:할인가·구매 조건 미확인|판매가 불일치|원화 상품가 미확인)$/.test(result)){
           // A missing discount or a failed price check can coexist with a
           // fully identified fixed SKU on a schema-only directory result.
           const src=tenDetailPhoto(html,card.title,url)
           if(src&&card.thumbnail&&card.thumbnail!==src)delete card.thumbnail
           else if(src)card.thumbnail=src
         }
         diagnose?.(url,result);return
       }
       return result
     }catch(e){
       const reason=issue(provider,e)
       diagnose?.(url,reason)
     }
 })
 const results:Match[]=checked.flatMap(m=>m?[m]:[])
 for(const provider of new Set(queue.map(r=>r.provider))){
   if(!results.some(m=>m.provider===provider)&&!stopped.has(provider))report(provider,Error('unverified'))
 }
 return results
}
