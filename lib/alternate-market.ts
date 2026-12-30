import {equipmentBrand,equipmentCategory,equipmentCondition,equipmentMatches,equipmentModel,equipmentTerms,isEquipment,peripheralHint} from './equipment.ts'
import {decodeText,matchPack,privateQuery,tenPrice,type Match} from './live.ts'
import {validTerm} from './finder.ts'
import {relevantTitle} from './deal-mode.ts'
import {restrictedPrice} from './coupang.ts'
import {tenListing} from './ten-offer.ts'
import {tenHints} from './equipment-extra.ts'
import {tenDetailPhoto,tenDirectory} from './ten-directory.ts'
import {discoveryTerms} from './reach.ts'
import {accessoryIntent,distinctAudience} from './catalog-intent.ts'
import {tenPhotoID} from './listing-photo.ts'
import {productType,typeScore} from './query-intent.ts'
import {detailPool} from './detail-pool.ts'

const seller='텐바이텐'
const directory='https://www.10x10.co.kr/search/renewal/index.asp?rect='
const detail='https://www.10x10.co.kr/shopping/category_prd.asp?itemid='
const blocked=/품절|예약판매|판매종료|판매중지|입고예정|재입고알림|해외|병행수입|직구|중고|리퍼|벌크|전시품|랜덤|선택형|택일|택1|추가금|할인쿠폰|쿠폰가|쿠폰전용|카드할인|회원가|회원전용|보상판매|시크릿쿠폰|구독|렌탈|렌털|대여|별도구매|체감가|조건부|증정|사은품|최소구매|최소주문|로그인후|가격문의|혼합배송|soldout|rental|refurbished/i
const kit=/세트|묶음|세일팩|패키지|콤보|[+~]|\d+(?:종|개(?!월)|팩|대|입|type|set)|색상선택|택\d|키스킨|보호필름|(?:set|combo)\b/i
const color=/블랙|화이트|그레이|실버|옐로우|그래파이트|핑크|레드|블루(?!투스)|그린|네이비|라일락|아이보리|검정색|흰색|\b(?:black|white|gray|grey|silver|graphite|pink|yellow|red|blue|green|navy)\b/i
const clean=(v:unknown)=>typeof v==='string'?decodeText(v).normalize('NFKC').trim():''
const key=(value:string)=>value.normalize('NFKC').toLowerCase().replace(/\s+/g,'')
type Json=Record<string,unknown>
const obj=(v:unknown):v is Json=>!!v&&typeof v==='object'&&!Array.isArray(v)
type Entry={url:string;title:string;thumbnail?:string;orderHint?:number}
// IDs may narrow the current, trusted catalogue but never generate a URL.
type Review={ids?:Set<string>;update:(item:Entry,reason:string,choices?:string[],basePrice?:{amount:number;checkedAt:number})=>void}
const configurable=/교환권|상품권|장식용|모형|다이어리커버|스마트톡|다꾸|인형용|미니어처|모래삽|부품|그립테이프|홀더|리필심|교체모|칫솔모|중고|랜덤|고르기|골라담|택일|[0-9]종택|선택형|판매중지/
function regularItem(q:string,title:string){
 const name=key(title),word=key(q)
 if(!name.includes(word)&&word.match(/[가-힣]/)&&!/[가-힣]/.test(name))return false
 if(word===name||name.length<3||typeScore(q,title)<0||equipmentCondition(title))return false
 if(configurable.test(name.replace(word,''))&&!configurable.test(word))return false
 return !/(?:세트|묶음|혼합|골라|모음|[0-9]종|[0-9]\+[0-9])/.test(name)
}
type Verified=Match&{thumbnail?:string}

// A title can be the subject of a book, game, art print or decorative
// item. Keep these offers out when the shop's own breadcrumb contradicts
// the requested product type. Never use category evidence as a price.
export function differentDepartment(q:string,page:string){
 const wanted=key(q)
 for(const [,raw] of page.matchAll(/<script[^>]{0,400}type=["']application\/ld\+json["'][^>]*>([\s\S]{1,350000}?)<\/script>/gi)){
   try{
     const crumbs=JSON.parse(raw)
     if(crumbs?.['@type']!=='BreadcrumbList'||!Array.isArray(crumbs.itemListElement))continue
     const text=crumbs.itemListElement.slice(1).map((x:Json)=>clean(x?.name)).join(' ')
     const sections=[/도서|매거진|서적|그림책|동화책/,/트럼프카드|보드게임|카드게임/,/아트프린트|포스터|엽서|액자|장식소품/,/핸드폰주변기기|휴대폰케이스|핸드폰케이스/,/노트및메모지|다이어리|스티커|필사노트|노트류/,/만들기|diy키트|diy\/인테리어소품/,/젓가락|숟가락|유아스푼|수저세트/]
     if(sections.some(r=>r.test(key(text))&&!r.test(wanted)&&!key(text).includes(wanted)))return true
   }catch{continue}
 }
 return false
}

// A model or a matching colour alone cannot authorize a join. Preserve every
// other option word, including connection, generational suffix and capacity.
function identity(value:string){
 if(!color.test(value))return
 const brand=equipmentBrand(value),category=equipmentCategory(value),model=equipmentModel(value)
 if(!brand||!category||!model||equipmentCondition(value)||blocked.test(key(value))||kit.test(key(value)))return
 let label=value.normalize('NFKC').toLowerCase().replace(/[()×\[\],]/g,' ')
 label=label.replace(/\b(?:iriver|logitech|razer)\b/g,v=>equipmentBrand(v).toLowerCase()||v)
   .replace(/로지텍\s*코리아/g,'로지텍').replace(/(?:^|\s)공식(?=\s)/g,' ')
   .replaceAll(brand.toLowerCase(),'').replace(/\s+|[-‐‑–]/g,'')
 // The manufacturer describes this specific wireless model as silent.
 // https://gaming.logitech.com/ko-kr/shop/p/m221-wireless-mouse
 if(brand==='로지텍'&&model==='M221'&&category==='마우스')label=label.replace('무소음','')
 if(!label.includes(model.toLowerCase()))return
 return {brand,category,model,label}
}
export function sameAlternateOption(a:string,b:string){
 if(!a||!b||privateQuery(a)||privateQuery(b))return false
 if(!color.test(a)||!color.test(b))return false
 // Require a shared complete alphanumeric run before classifying titles.
 // This is only a fast rejection, not permission to merge a variant.
 const shortCodes=a.match(/[a-z]+\d+[a-z0-9]*/ig)
 if(shortCodes?.length&&!shortCodes.some(c=>b.toLowerCase().includes(c.toLowerCase())))return false
 return sameIdentity(identity(a),identity(b))
}
type Identity=ReturnType<typeof identity>
function sameIdentity(x:Identity,y:Identity){
 if(!x||!y||x.brand!==y.brand||x.category!==y.category)return false
 // EQwear-V10 and EQwear V10, for instance, can have differently tokenized
 // codes. Both complete compact labels still need to agree.
 if(x.model!==y.model&&!x.model.endsWith(y.model)&&!y.model.endsWith(x.model))return false
 if(x.label===y.label)return true
 return x.model===y.model&&x.label.replace(x.model.toLowerCase(),'')===y.label.replace(y.model.toLowerCase(),'')
}
function schema(html:string,kind:string){
 const result:Json[]=[]
 for(const [,body] of html.matchAll(/<script\b[^>]{0,400}type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
   if(body.length>350000)continue
   try{
     const data:unknown=JSON.parse(body)
     if(obj(data)&&data['@type']===kind)result.push(data)
   }catch{continue}
 }
 return result
}
function photo(html:string,item:Json,id:string){
 const images=[...html.matchAll(/<meta property="og:image" id="meta_og_image" content="([^"]{1,150})"\s*\/?>/g)]
 const url=images[0]?.[1]
 if(images.length!==1||tenPhotoID(url)!==id)return
 const img=clean(item.image)
 if(img==='https://thumbnail.10x10.co.kr/webimage/image/basic600/'+url.split('/image/basic/')[1]+'?cmd=thumb&w=1200&h=1200&fit=true&ws=false')return url
}
function fixedPrice(html:string,{title,url}:Entry,now:number,device:boolean):Verified|undefined{
 const id=url.slice(detail.length)
 const products=schema(html,'Product')
 const p=products[0],offer=p?.offers
 if(products.length!==1||p.sku!==id||p.productID!=='10x10:'+id||clean(p.name)!==title||p.hasVariant!==undefined||
   !obj(offer)||offer['@type']!=='Offer'||offer.url!==url||offer.priceCurrency!=='KRW'||
   offer.availability!=='https://schema.org/InStock'||offer.itemCondition!=='https://schema.org/NewCondition'||
   !['string','number'].includes(typeof offer.price)||!/^[1-9]\d{0,7}$/.test(String(offer.price))||
   ['eligibleQuantity','eligibleTransactionVolume','eligibleCustomerType','eligibleRegion','ineligibleRegion',
    'validForMemberTier','priceSpecification','addOn','businessFunction','hasPriceSpecification'].some(k=>k in offer)||
   blocked.test(key(clean(offer.description)))||restrictedPrice([clean(offer.description)]))return
 if(offer.priceValidUntil!==undefined){
   const expiry=clean(offer.priceValidUntil)
   if(!/^\d{4}-\d\d-\d\d$/.test(expiry)||!Number.isFinite(Date.parse(expiry))||
      !new Date(expiry).toISOString().startsWith(expiry)||expiry<new Date(now+32400000).toISOString().slice(0,10))return
 }
 if(clean(html.match(/<title[^>]*>([^<]+?)\s*\|\s*텐바이텐\s*<\/title>/i)?.[1])!==title||
    clean(html.match(/<h1 class="pdtName">([^<]+)<\/h1>/)?.[1])!==title)return
 const model=equipmentModel(title),specs=[...html.matchAll(/<em>품명 및 모델명<\/em>\s*:\s*([^<]+)/g)]
 const description=clean(specs[0]?.[1])
 if(specs.length!==1||!description)return
 // A regulatory ID may follow the commercial model after a slash. It
 // cannot substitute for a mismatch, multiple models or changed colour.
 const part=description.replace(/\s*\/\s*M[- ]?R\d{4}$/i,'')
 const normalized=part.replace(/[-‐‑–]/g,'').toUpperCase()
 if(device){
   if(!model||!new RegExp('(?:^|[^A-Z0-9])'+model+'(?![A-Z0-9])').test(normalized)||
     equipmentModel(part)!==model||color.test(part)&&key(description)!==key(title))return
 }else{
   // A game or a toy may not have an electronics-style model number.
   // Require its whole printed name in the specifications. Only a
   // trailing SKU or an explicit "not applicable" marker may be omitted.
   const printed=description.replace(/\s*\/\s*(?:해당없음|[A-Z]+-[A-Z0-9-]*\d[A-Z0-9-]*)$/i,'')
   const label=(s:string)=>key(s).replace(/^보드게임-/,'').replace(/보드게임$/,'')
   if(label(printed).length<4||label(printed)!==label(title))return
 }
 const forms=html.match(/<form name="sbagfrm"[^>]*>[\s\S]*?<\/form>/g)
 const cart=forms?.[0]
 if(!cart||forms?.length!==1||!cart.includes('name="itemid" value="'+id+'"')||
   !cart.includes('name="itemPrice" value="'+offer.price+'"')||!/<input type="hidden" name="itemRemain" id="itemRamainLimit" value="[1-9]\d*">/.test(cart)||
   !cart.includes('name="rentalmonth" id="rentalmonth" value=""'))return
 // The merchant puts the purchase button and product code just after
 // the closing form. Bind the starting price to the identified form.
 if(!cart.includes('<dt>판매가</dt>'))return
 const start=html.indexOf('<dt>판매가</dt>',html.indexOf(cart)),end=html.indexOf('>바로구매</a>',start)
 if(start<0||end<start||end-start>100000)return
 const controls=html.slice(start,end)
 const amount=Number(offer.price)
 const sale=clean(controls.match(/^<dt>판매가<\/dt>\s*<dd>([\s\S]{1,300}?)<\/dd>/)?.[1]?.replace(/<[^>]*>/g,''))
 if(sale!==amount.toLocaleString('en-US')+'원'||controls.lastIndexOf('<dt>판매가</dt>')!==0||
   !/<dt>주문수량<\/dt>[\s\S]{1,600}?\$\("#itemea"\)\.numSpinner\(\{min:1,max:[1-9]\d*,step:1,value:1\}\)/.test(controls)||
   !/<a [^>]*onclick="FnAddShoppingBag\(\);[^"]*"[^>]*$/.test(controls)||
   /<input\b[^>]*\btype\s*=\s*["']?(?:radio|checkbox)|<a\b[^>]*(?:\bdisabled\b|aria-disabled=["']true)|addPrice|할인판매가/i.test(controls))return
 const visible=clean(controls.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]*>/g,' '))
   .replace('쿠폰 적용은 주문결제 단계에서 가능합니다.','')
 if(visible.match(/상품코드\s*(\d+)/)?.[1]!==id||blocked.test(key(visible))||restrictedPrice([visible]))return
 // A single mandatory colour without surcharge can be proven by both the
 // title and the only available option. Never price a multi-choice listing.
 if(/<select\b|<dt>옵션선택/i.test(controls)){
   const option=controls.match(/<select name='item_option' class='optSelect2 select'><option value='' selected>색상 선택<\/option><option id=''\s+soldout='N' value='\d{4}'>([가-힣a-zA-Z]{2,14})<\/option><\/select>/)
   if(!option||controls.match(/<select\b/gi)?.length!==1||!color.test(option[1])||!title.endsWith(' '+option[1]))return
 }
 const thumbnail=photo(html,p,id)
 return {title,url,provider:seller,seller,amount,quantity:1,checkedAt:now,shipping:null,
   evidence:{stock:'판매 옵션 재고 있음',order:'최소 주문 1 · 바로구매'},...(thumbnail?{thumbnail}:{})}
}

function terms(q:string,titles:readonly string[],device:boolean){
 if(!device)return discoveryTerms(q).slice(0,2)
 const primary=equipmentTerms(q)[0],category=equipmentCategory(q)||peripheralHint(q)
 const counts=new Map<string,number>()
 const maker=equipmentBrand(q),model=equipmentModel(q)
 if(maker)counts.set(maker,1)
 else for(const title of titles){
   const name=equipmentBrand(title)
   // A model with an explicit colour can identify the same option at a
   // second store. Repeated generic headings should not use both slots.
   const weight=equipmentModel(title)?(color.test(title)?4:2):1
   if(name)counts.set(name,(counts.get(name)||0)+weight)
 }
 const ideas=[...counts].sort((a,b)=>b[1]-a[1]).map(([brand])=>brand+category)
 if(model)ideas.unshift(model)
 if(category)ideas.push(category)
 return [...new Set(ideas)].filter(term=>term!==primary&&validTerm(term)&&!privateQuery(term)).slice(0,2)
}
export async function alternateMarket(q:string,read:(url:string)=>Promise<string>,report:(provider:string,err:unknown)=>void,
 titles:readonly string[],skip:readonly string[]=[],review?:Review):Promise<Verified[]>{
 if(!validTerm(q)||privateQuery(q))return []
 const device=isEquipment(q),items=new Map<string,Entry>(),conflicts=new Set(skip)
 const single=!device&&['game','toy','lego','block','chair','goods','clothing','shoe','fashion'].includes(productType(q))
 const deadline=Date.now()+3100
 let stopped=false
 async function get(url:string){
   if(stopped||Date.now()>=deadline)return
   try{
     const html=await read(url)
     if(/Too Many Requests|요청 횟수 초과|<title>\s*429\b/i.test(html))throw Error('limit')
     if(/접근이 제한|접근이 차단|<title>\s*(?:40[13]\b|Access Denied|Forbidden)/i.test(html))throw Error('blocked')
     if(html.length>4500000||!html.includes(seller))throw Error('format')
     return html.replace(/<!--[\s\S]*?-->/g,'')
   }catch(e){
     report(seller,e)
     if(/401|403|429|blocked|limit|public-policy/i.test(String(e))||(!review||url.startsWith(detail))&&/timeout|abort/i.test(String(e)))stopped=true
   }
 }
 await Promise.all(terms(q,titles,device).map(async term=>{
   const html=await get(directory+encodeURIComponent(term))
   if(!html)return
   const page=tenDirectory(html)
   if(page.state!=='ok'){
     report(seller,Error(page.state))
     if(page.state==='blocked'||page.state==='limit')stopped=true
     return
   }
   const list=new Map<string,Entry>(page.items.map(item=>[item.url,item]))
   if(review)tenHints(html,list)
   for(const item of list.values()){
     const {title,url}=item
     if(items.has(url)&&items.get(url)?.title!==title)conflicts.add(url)
     items.set(url,item)
   }
 }))
 const source=device?titles.map(identity).filter(Boolean):[]
 function rank(name:string){
   if(!device){
     if(single)return -typeScore(q,name)
     const normalized=key(name).replace(/\[박스\]/g,'')
     const tail=normalized.split(key(q))[1]
     return tail!==undefined&&/^(?:\d|$)/.test(tail)?0:1
   }
   const target=identity(name)
   return target&&source.some(t=>sameIdentity(t,target))?0:color.test(name)?1:2
 }
 const jobs=[...items.values()].filter(({url,title})=>{
   // The full directory above still detects conflicting titles. On a detail
   // batch, only reclassify listings whose IDs the caller actually requested.
   if(review?.ids&&!review.ids.has(seller+':'+url.slice(detail.length)))return false
   if(conflicts.has(url)||accessoryIntent(q,title)||distinctAudience(q,title)||privateQuery(title)||blocked.test(key(title))||restrictedPrice([title]))return false
   if(device)return !kit.test(key(title))&&!equipmentCondition(title)&&!!equipmentModel(title)&&equipmentMatches(q,title)
   if(!relevantTitle(q,title))return false
   if(review)return !!matchPack(title,title)||regularItem(q,title)
   return !!matchPack(title,title)||single&&typeScore(q,title)>0&&!kit.test(key(title))&&
     !/\d\s*(?:개|장|매|입|팩|롤|통|병|상자|마리|묶음|쌍)|(?:^|\s)[x×*]\s*\d|세트|혼합|골라|모음/i.test(title)
 })
   .map(item=>{
     review?.update(item,'unseen')
     return {item,rank:rank(item.title)}
   })
   .sort((a,b)=>a.rank-b.rank||a.item.url.localeCompare(b.item.url)).slice(0,device?6:4)
 const checked=await detailPool(jobs,async({item})=>{
     const html=await get(item.url)
     if(!html){review?.update(item,'unavailable');return}
     if(review){
       if(differentDepartment(q,html)){review.update(item,'department');return}
       let reason='unverified'
       const stamp=Date.now()
       const listing=tenListing(html,item.title,item.url,stamp)
       const row=listing.packOffer()||(
         matchPack(item.title,item.title)?tenPrice(html,item.title,item.url):
         listing.offer(value=>{reason=value}))
       if(!row||row.title!==item.title||row.url!==item.url||!row.evidence?.stock||!row.evidence.order){
         const options=reason==='option'||reason==='unverified'?listing.choices():[]
         const base=options.length?listing.basePrice():undefined
         review.update(item,options.length||reason==='option'?'selection':reason,
           options.length?options:undefined,base?{amount:base,checkedAt:stamp}:undefined)
         return
       }
       review.update(item,'')
       return {...row,thumbnail:('thumbnail' in row&&typeof row.thumbnail==='string'?row.thumbnail:item.thumbnail)}
     }
     if(device||single&&!matchPack(item.title,item.title))return fixedPrice(html,item,Date.now(),device)
     const row=tenPrice(html,item.title,item.url)
     if(row?.title!==item.title||!row.evidence?.stock||!row.evidence.order)return
     // Seeded groceries and household searches skip the broad catalogue
     // review. Reuse this same detail response for a SKU-verified pack image.
     // Conflicting revisions must not suppress the independently checked price.
     const thumbnail=tenDetailPhoto(html,row.title,row.url)
     return thumbnail&&(!item.thumbnail||thumbnail===item.thumbnail)?{...row,thumbnail}:row
 },()=>stopped||Date.now()>=deadline)
 const rows:Verified[]=checked.flatMap(row=>row?[row]:[])
 if(!rows.length&&jobs.length&&!stopped)report(seller,Error('unverified'))
 return rows
}
