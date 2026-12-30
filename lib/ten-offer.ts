import {decodeText,privateQuery,type Match} from './live.ts'
import {restrictedPrice} from './coupang.ts'
import {tenDetailPhoto} from './ten-directory.ts'

type Json=Record<string,unknown>
type Reason='blocked'|'unavailable'|'unverified'|'mismatch'|'stale'|'soldout'|'restricted'|'option'
type Offer=Match&{thumbnail?:string}
const object=(v:unknown):v is Json=>!!v&&typeof v==='object'&&!Array.isArray(v)
const clean=(v:unknown)=>typeof v==='string'?decodeText(v).normalize('NFKC').trim():''
const text=(v:string)=>clean(v.replace(/<[^>]*>/g,' '))
const joined=(s:string)=>s.toLowerCase().replace(/\s+/g,'')
const won=(price:number)=>price.toLocaleString('en-US')+'원'
const unavailable=/판매중단|품절|판매종료|판매중지|구매불가|재입고알림|입고예정|soldout|outofstock/i
const conditional=/쿠폰|체감가|최대혜택|회원가|회원가입|회원전용|한정가|조건부|로그인후|카드할인|특정카드|추가금|청구할인|할부|예약판매|예약구매|사전예약|사은품|증정|렌탈|렌털|구독|대여|할인가격문의|해외|병행수입|직구|중고|리퍼|전시품|개봉품|벌크|쿠팡와우|최소주문|최소구매|묶음배송전용|subscription|refurbished|membership|rental/i
const pack=/세트|묶음|한쌍|다발|기획팩|패키지|콤보|옵션|택일|택\d|모음|골라|랜덤|색상선택|선택형|[+~]|\d+\s*(?:개(?!월)|봉|장(?!식)|병|캔|통|갑|팩|롤|자루|매|쌍|켤레|박스|마리|종|입(?:$|\s)|가지|colors?|p(?:cs?)?\b)|(?:^|[^a-z])(?:set|pack|bundle|combo)\b|(?:^|\s|\d|[glℓ])\s*[×*x]\s*\d+(?![\d.a-z가-힣])|\d+\s*[×*x]\s*\d+(?:\.\d+)?\s*(?:kg|g|ml|l)\b/i
const hidden=(form:string,name:string)=>{
 const controls=[...form.matchAll(new RegExp("<input\\b[^>]*\\sname=[\"']"+name+"[\"'][^>]*>",'gi'))]
 const tag=controls[0]?.[0]||''
 if(controls.length!==1||!tag.includes('type="hidden"')||/\bdisabled\b/i.test(tag))return
 return tag.match(/\svalue="([^"]*)"/)?.[1]
}

// Optional instalment illustrations sit beside the full sale price on some
// products. Ignore only the instalment word in that specific help panel.
// All other conditions (card-only sale, member discount, etc.) still apply.
function priceTerms(controls:string){
 const start=controls.indexOf('<dt>할인의 참견</dt>')
 const end=controls.indexOf('<button type="button" class="btnClose" onclick="ClosePopLayer();">',start)
 if(start>=0&&end>start&&end-start<36000){
   const panel=controls.slice(start,end)
   if(panel.includes('<div id="layerCard" style="display:none">')&&panel.includes('카드사 무이자 할부 혜택 안내')&&
      /<span>월 [\d,]+원<\/span>무이자 \d+개월 할부 시/.test(panel)&&!/<dt>|<input|<select|할부전용|할부필수/.test(panel.slice(4)))
     controls=controls.slice(0,start)+panel.replaceAll('할부','')+controls.slice(end)
 }
 return text(controls).replace('쿠폰 적용은 주문결제 단계에서 가능합니다.','')
}

// A specification may give only a shop-internal numeric code or say
// "see description". It cannot be used as positive evidence for a join.
// Reject a contradictory model, colour, measure or pack declaration.
function conflictingSpec(page:string,title:string,multiple=1,preview=false){
 const specs=[...page.matchAll(/<em>(품명 및 모델명|구성품|수량|제품 구성|용량 및 중량|포장단위별 내용물의 용량[^<]{0,50})<\/em>\s*:\s*([^<]{1,320})/g)]
 const label=joined(title)
 for(const [,field,body] of specs){
   const item=clean(body)
   if(!item||label===joined(item)||/^(?:상품|제품)?상세(?:페이지|정보|설명|이미지)?(?:참조|참고|확인)/.test(joined(item)))continue
   if(multiple>1&&field!=='품명 및 모델명'&&/수량|구성/.test(field)&&/\d/.test(item)&&packCount(item)!==multiple)return true
   if(pack.test(item)){
     if(preview&&/구성/.test(field)&&/^본품1p(?:,뚜껑1p)?(?:,빨대1p)?(?:,(?:취급|사용)설명서)?$/i.test(joined(item)))continue
     if(multiple>1){if(packCount(item)!==multiple)return true}
     else if(!/^(?:본품)?1(?:개|장|병|통|자루|매|p|ea)$/.test(joined(item)))return true
   }
   if(field!=='품명 및 모델명')continue
   // An identical size alone must not override a conflicting product name.
   const subject=item.match(/^(.*[가-힣])\s+\d+(?:\.\d+)?\s*(?:kg|mg|ml|g|cm|mm|l)$/i)
   if(subject&&!label.includes(joined(subject[1])))return true
   const codes=item.match(/[a-z]{1,18}[-_]?\d{2,}[a-z0-9-]*|\d+(?:\.\d+)?\s*(?:kg|mg|ml|g|cm|mm|l)\b|화이트|블랙|그레이|아이보리|실버|네이비|옐로우|레드|블루(?!투스)|핑크/gi)||[]
   if(codes.some(code=>{
     if(/^[a-z]/i.test(code)){
       // Do not let AB123 in the specifications verify AB1234 or AB123-X.
       return !new RegExp('(?:^|[^a-z0-9])'+code+'(?![a-z0-9]|[-_][a-z0-9])','i').test(title)
     }
     if(/^\d/.test(code))return ![...title.matchAll(/\d+(?:\.\d+)?\s*(?:kg|mg|ml|g|cm|mm|l)\b/gi)].some(m=>joined(m[0])===joined(code))
     return !label.includes(joined(code))
   }))return true
   if(!codes.length&&/^[가-힣 ]{3,}$/.test(item)&&!/(?:참조|해당없음|품명 및 모델명|상세|별도표기)/.test(item)&&!label.includes(joined(item))){
     // Descriptors can separate the maker, series and noun on a shelf label.
     // All printed words must still occur in order in the exact shop title.
     const tokens=item.trim().split(/\s+/)
     let at=0
     if(tokens.length<2||tokens.some(t=>t.length<2))return true
     for(const t of tokens){
       const pos=label.indexOf(t,at)
       if(pos<0)return true
       at=pos+t.length
     }
   }
 }
 return false
}

function priceBlock(controls:string,label:string){
 const tags=[...controls.matchAll(new RegExp('<dt>'+label+'</dt>\\s*<dd>([\\s\\S]{1,300}?)</dd>','g'))]
 if(tags.length!==1||controls.split('<dt>'+label+'</dt>').length!==2)return
 const block=tags[0][1].trim()
 if(!/^<strong class="c(?:Bk|Rd)0V15">[^<]{1,80}<\/strong>$/.test(block))return
 return text(block)
}

// The quantity is printed in the listing, page title, H1 and structured
// offer name. A model number, a dimension or a promotional sum never counts.
function packCount(title:string){
 // A merchant's numeric SKU in a final "_(...)" is not another pack.
 const pattern=/(?:^|[\s(])([1-9]\d{0,3})\s*(?:개입|자루|매입|장입|병입|매)(?=$|[\s),\[]|_\([1-9]\d{4,9}\)$)/gi
 const parts=[...title.matchAll(pattern)]
 if(parts.length!==1||Number(parts[0][1])<2)return
 const rest=title.replace(pattern,' ')
 if(pack.test(rest)||/(?:모음|혼합|혼색|택|선택|구성|사은|특가|균일|총\s*\d|개씩|입수|증정|무료증량|리필|대용량팩|랜덤|수량|이상|미만|이하|단위|묶|~|[+×*]|\d+\s*(?:개입|장입|병입|자루|개|박스|세트|매|팩|입)|\bx\s*\d+)/i.test(rest))return
 return Number(parts[0][1])
}

// These values are prompts only. No inferred price, selected colour, stock
// guarantee or surcharge is ever derived from an option caption.
function choiceLabels(controls:string){
 if(controls.split('<dt>옵션선택</dt>').length!==2||controls.split('<select').length!==2)return []
 const raw=controls.match(/<select name='item_option' class='optSelect2 select'><option value='' selected>[^<>]{0,48}선택<\/option>([\s\S]{1,10000}?)<\/select>/)?.[1]
 if(!raw)return []
 const seen=new Set<string>(),active:string[]=[]
 const invalid=raw.replace(/<option id='' +soldout='([NY])'(?: limitEa=(?:'[1-9]\d{0,5}'|[1-9]\d{0,5}))?(?: addPrice='([1-9]\d{0,7})')? value='(\d{4})'>([^<>]{1,80})<\/option>/g,(all,sold,extra,id,rawLabel)=>{
   if(seen.has(id))return all
   seen.add(id)
   const label=clean(rawLabel)
   // Show an explicitly printed surcharge only when its form agrees.
   // Never add it to a price or infer an amount for other variants.
   if(extra&&!label.endsWith(' ('+won(Number(extra))+' 추가)'))return all
   if(!extra&&/원\s*추가/.test(label))return all
   const option=extra?label.slice(0,label.lastIndexOf(' (')):label
   if(sold==='N'&&option.trim()&&label.length<=40&&/^[\p{L}\p{N} (),_./-]+$/u.test(label)&&
      !/추가|차감|할인|품절|예약|별도|\d\s*원|입고|문의|불가|없음|선택|무작위|랜덤|옵션|undefined|null/i.test(option)&&
      !unavailable.test(label)&&!conditional.test(joined(label))&&!privateQuery(option)&&!active.includes(label))active.push(label)
   return ''
 })
 return invalid.trim()?[]:active.slice(0,8)
}

export function tenChoices(html:string,title:string,url:string):string[]{
 return tenListing(html,title,url,Date.now()).choices()
}
export function tenBasePrice(html:string,title:string,url:string,now:number):number|undefined{
 return tenListing(html,title,url,now).basePrice()
}
export function tenPackOffer(html:string,title:string,url:string,now:number,diagnose?:(reason:Reason)=>void):Offer|undefined{
 return tenListing(html,title,url,now).packOffer(diagnose)
}
export function tenOffer(html:string,title:string,url:string,now:number,diagnose?:(reason:Reason)=>void):Offer|undefined{
 return tenListing(html,title,url,now).offer(diagnose)
}

// A single fetched HTML response, expected identity and timestamp. Cache
// only the common validations for this call site, never a price or selector
// outcome across products, requests or timestamps.
export function tenListing(html:string,title:string,url:string,now:number){
 let header:ReturnType<typeof validateHeader>|undefined
 let order:ReturnType<typeof parseOrder>|undefined
 function read(multiple:number,diagnose?: (reason:Reason)=>void,choices?:string[],preview?:{amount?:number}){
   const info=header??=validateHeader(html,title,url,now)
   if(typeof info==='string'){diagnose?.(info);return}
   if(!choices&&multiple===1&&info.packed){diagnose?.('option');return}
   const page=order??=parseOrder(html,title,url,now,info.id)
   if(typeof page==='string'){diagnose?.(page);return}
   return readOffer(page,multiple,diagnose,choices,preview)
 }
 return {
   offer:(diagnose?:(reason:Reason)=>void)=>read(1,diagnose),
   packOffer(diagnose?:(reason:Reason)=>void){
     const multiple=typeof title==='string'&&packCount(title)
     if(multiple)return read(multiple,diagnose)
   },
   choices(){
     const values:string[]=[]
     read(1,undefined,values)
     return values
   },
   // A colour selector may yield a display-only price, never a purchase quote.
   basePrice(){
     const result:{amount?:number}={}
     read(1,undefined,undefined,result)
     return result.amount
   }
 }
}
function validateHeader(html:string,title:string,url:string,now:number):Reason|{id:string;packed:boolean}{
 const id=url?.match(/^https:\/\/www\.10x10\.co\.kr\/shopping\/category_prd\.asp\?itemid=([1-9]\d{4,9})$/)?.[1]
 if(!id||!title||privateQuery(title)||title!==clean(title))return 'mismatch'
 if(!Number.isSafeInteger(now)||now<1||!Number.isFinite(new Date(now+32400000).getTime()))return 'stale'
 if(!html||html.length>4500000)return 'unavailable'
 if(/Too Many Requests|요청 횟수 초과|접근이 (?:제한|차단)|<title[^>]*>\s*(?:40[13]\b|429\b|Access Denied|Forbidden|Just a moment)/i.test(html))return 'blocked'
 if(/<title[^>]*>\s*(?:40[48]\b|5\d\d\b|Redirect)|<meta\b[^>]{0,500}\bhttp-equiv\s*=\s*["']?refresh/i.test(html))return 'unavailable'
 if(unavailable.test(joined(title)))return 'soldout'
 if(conditional.test(joined(title))||restrictedPrice([title]))return 'restricted'
 return {id,packed:pack.test(title.replace(/\s+1(?:P|EA)$/i,''))}
}
type ParsedOrder={html:string;title:string;url:string;now:number;markup:string;body:string;cart:string;controls:string;p:Json;o:Json}
function parseOrder(html:string,title:string,url:string,now:number,id:string):Reason|ParsedOrder{
 const products:Json[]=[]
 let malformed=false
 const markup=html.replace(/<!--[\s\S]*?-->/g,'')
 const body=markup.replace(/<script\b([^>]{0,500})>([\s\S]*?)<\/script>/gi,(_,tag:string,raw:string)=>{
   if(!/\stype=["']application\/ld\+json["']/i.test(tag))return ''
   try{
     if(raw.length>350000)malformed=true
     else{
       const p:unknown=JSON.parse(raw)
       if(object(p)&&p['@type']==='Product')products.push(p)
       else if(!object(p)||'@graph' in p||Array.isArray(p['@type']))malformed=true
     }
   }catch{malformed=true}
   return ''
 })
 if(malformed||products.length!==1)return 'unverified'
 const p=products[0],o=p.offers
 if(p.sku!==id||p.productID!=='10x10:'+id||clean(p.name)!==title||!object(o)||o['@type']!=='Offer'||o.url!==url)return 'mismatch'
 if('hasVariant' in p||'isVariantOf' in p||'offers' in o)return 'option'
 if(typeof o.availability==='string'&&/OutOfStock|SoldOut|Discontinued/.test(o.availability))return 'soldout'
 if(o.availability!=='https://schema.org/InStock'||o.itemCondition!=='https://schema.org/NewCondition'||o.priceCurrency!=='KRW'||
   !['string','number'].includes(typeof o.price)||!/^[1-9]\d{0,7}$/.test(String(o.price)))return 'unverified'
 if(Object.keys(o).some(k=>!['@type','url','price','priceCurrency','availability','itemCondition','priceValidUntil','hasPriceSpecification','shippingDetails','hasMerchantReturnPolicy','description'].includes(k)))return 'restricted'
 const nowKST=new Date(now+32400000).toISOString().slice(0,10)
 if(o.priceValidUntil!==undefined){
   const end=clean(o.priceValidUntil)
   if(!/^\d{4}-\d{2}-\d{2}$/.test(end)||!Number.isFinite(Date.parse(end))||!new Date(end).toISOString().startsWith(end)||end<nowKST)return 'stale'
 }
 const headers=body.match(/<title[^>]*>[^<]+<\/title>/gi)
 const forms=body.match(/<form name="sbagfrm"[^>]*>[\s\S]*?<\/form>/g)
 const cart=forms?.[0]
 if(headers?.length!==1||text(headers[0])!==title+' | 텐바이텐'||!cart||forms?.length!==1||hidden(cart,'itemid')!==id||
   body.split('<h1 class="pdtName">').length!==2||clean(cart.match(/<h1 class="pdtName">([^<]+)<\/h1>/)?.[1])!==title)return 'mismatch'
 if(hidden(cart,'itemRemain')==='0')return 'soldout'
 if(!/^[1-9]\d*$/.test(hidden(cart,'itemRemain')||'')||hidden(cart,'itemPrice')!==String(o.price))return 'unverified'
 if(hidden(cart,'rentalmonth')!=='')return 'restricted'
 if(hidden(cart,'itemoption')!=='')return 'option'

 const start=body.indexOf('<dt>판매가</dt>',body.indexOf(cart)),end=body.indexOf('>바로구매</a>',start)
 if(start<0||!cart.includes('<dt>판매가</dt>')||end<start||end-start>100000)return 'unverified'
 const controls=body.slice(start,end+1)
 if(controls.split('<dt>상품코드</dt>').length!==2||
    controls.match(/<dt>상품코드<\/dt>\s*<dd>([1-9]\d*)<\/dd>/)?.[1]!==id)return 'mismatch'
 return {html,title,url,now,markup,body,cart,controls,p,o}
}
function readOffer(page:ParsedOrder,multiple:number,diagnose?: (reason:Reason)=>void,choices?:string[],preview?:{amount?:number}):Offer|undefined{
 const fail=(why:Reason)=>{diagnose?.(why);return undefined}
 const {html,title,url,now,markup,body,cart,controls,p,o}=page
 if(choices){
   if(cart.includes('<dt>옵션선택</dt>'))choices.push(...choiceLabels(controls))
   return
 }
 if(conflictingSpec(body,title,multiple,!!preview))return fail('option')
 // A sheet count can also describe capacity. Require a second, matching
 // count in the contents field and reject capacities or nested packs.
 if(multiple>1&&/\d\s*매(?!입)/.test(title)){
   const contents=[...body.matchAll(/<em>(?:구성품|수량|제품 구성)<\/em>\s*:\s*([^<]{1,320})/g)]
   if(contents.length!==1||packCount(clean(contents[0][1]))!==multiple||
     /수납|보관|수용|앨범|거치|홀더|최대|펀치|철심|바인더/.test(title))return fail('option')
 }
 const labels=[priceTerms(controls),clean(p.description),clean(o.description)]
 if(preview){
   const available=choiceLabels(controls)
   const selectors=cart.match(/<select\b[^>]*>[\s\S]*?<\/select>/gi)
   const selector=selectors?.[0]
   if(!selector||selectors?.length!==1||!controls.includes(selector)||controls.match(/<select\b/gi)?.length!==1||
      !selector.includes("<option value='' selected>색상 선택</option>")||!available.length||
      available.length!==selector.split('<option ').length-2||available.some(label=>{
        const size=label.match(/^(\d{1,3}인치)_/)
        if(size&&title.match(/(?:^|[^0-9])(\d{1,3}인치)/)?.[1]!==size[1])return true
        return !/^[가-힣a-zA-Z]{2,16}(?: [가-힣a-zA-Z]{1,10})?(?:\s*\([a-zA-Z]{1,12}\))?$/.test(size?label.slice(size[0].length):label)
      })||
      /추가|차감|할증|변동|차액|[₩$]/.test(selector))return fail('option')
 }else if(/<select\b|<dt>옵션선택/i.test(controls)){
   // Some shops require clicking a literal "No option" record. Its code
   // is not a model ID and cannot justify a colour, size or surcharge.
   const single=/<select name='item_option' class='optSelect2 select'><option value='' selected>옵션없음 선택<\/option><option id='' +soldout='N' value='[0-9]{4}'>\[[1-9]\d{3,10}\]옵션없음<\/option><\/select>/
   if(!single.test(cart)||!single.test(controls)||controls.match(/<select\b/gi)?.length!==1||
     cart.match(/<select\b/gi)?.length!==1||controls.split('<dt>옵션선택</dt>').length!==2||
     /추가금|차감|추가요금|할증|차액/.test(text(controls)))return fail('option')
 }
 if(/<input\b[^>]*\btype\s*=\s*["']?(?:radio|checkbox)|addPrice/i.test(controls))return fail('option')
 if(labels.some(s=>unavailable.test(joined(s))))return fail('soldout')
 if(labels.some(s=>conditional.test(joined(s)))||restrictedPrice(labels))return fail('restricted')
 // Read the actual order spinner only from its own quantity field. Scripts
 // elsewhere on the page cannot prove a minimum or an active purchase button.
 const rawCart=markup.match(/<form name="sbagfrm"[^>]*>[\s\S]*?<\/form>/g)
 const quantity=rawCart?.[0].match(/<dt>주문수량<\/dt>\s*<dd[^>]*>([\s\S]{1,700}?)<\/dd>/)?.[1]
 if(rawCart?.length!==1||!quantity||controls.split('<dt>주문수량</dt>').length!==2||
   controls.split('id="itemea"').length!==2||quantity.split('numSpinner').length!==2||
   !/<input type="text" id="itemea"[^>]*>/.test(quantity)||!/<script[^>]*>\s*\$\("#itemea"\)\.numSpinner\(\{min:1,max:[1-9]\d*,step:1,value:1\}\);\s*<\/script>/.test(quantity)||
   !/<a [^>]*onclick="FnAddShoppingBag\(\);[^"]*"[^>]*>$/.test(controls)||/\bdisabled\b|aria-disabled=["']true/i.test(controls))return fail('restricted')

 // A published markdown is acceptable only when the normal list price is
 // explicitly distinguished and all three purchase-price surfaces agree.
 const amount=Number(o.price),spec=o.hasPriceSpecification
 let summary=title+'. 판매가: '+won(amount)+'.'
 if(spec!==undefined){
   if(!object(spec)||spec['@type']!=='UnitPriceSpecification'||spec.priceType!=='https://schema.org/ListPrice'||
      spec.priceCurrency!=='KRW'||Object.keys(spec).length!==4||!['number','string'].includes(typeof spec.price)||
      !/^[1-9]\d{0,7}$/.test(String(spec.price))||Number(spec.price)<=amount)return fail('restricted')
   const list=won(Number(spec.price)),discount=priceBlock(controls,'할인판매가')
   if(priceBlock(controls,'판매가')!==list||!discount||discount.replace(/\s*\[\d{1,2}%\]$/,'')!==won(amount))return fail('unverified')
   summary=title+'. 판매가: '+list+'. 할인판매가: '+discount+'.'
 }else if(priceBlock(controls,'판매가')!==won(amount)||controls.includes('할인판매가'))return fail('unverified')
 const description=joined(labels[1]),expected=joined(summary)
 if(description!==expected&&!description.startsWith(expected+'배송구분:'))return fail('unverified')
 if(preview){
   preview.amount=amount
   return
 }
 const thumbnail=tenDetailPhoto(html,title,url)
 return {title,url,amount,checkedAt:now,quantity:multiple,provider:'텐바이텐',seller:'텐바이텐',shipping:null,
   evidence:{stock:'판매처 재고 표시',order:multiple>1?'최소 주문 1묶음 · '+multiple+'개입':'최소 주문 1 · 바로구매'},...(thumbnail?{thumbnail}:{})}
}
