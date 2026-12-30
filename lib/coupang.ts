import {decodeText,listingCount,matchPack,privateQuery,searchableQuery,sizedQuery,type Match,type GapCode} from './live.ts'
import {equivalentCaption,equivalentProduct} from './merchandise.ts'
import {domesticShipping} from './order-evidence.ts'

// GoodBuy's public search, categories, brand directories and product pages.
// Only short product keywords are sent, never an image or raw OCR text.
const origin='https://goodbuy.im'
const product=(id:string)=>origin+'/product/'+id
const categories:[RegExp,string][]=[
 [/컵라면|사발면|라면용기/,'food?c=486357'],[/라면|짜파게티|너구리|안성탕면|불닭볶음면/,'food?c=486355'],
 [/포카칩|감자칩|프링글스|감자과자/,'food?c=195272'],[/과자|스낵|새우깡|크래커|비스킷|비스켓|웨하스|쿠키/,'food?c=195268'],
 [/콜라|펩시/,'food?c=195052'],[/사이다/,'food?c=195053'],[/이온음료|포카리/,'food?c=195059'],
 [/멸균우유/,'food?c=195786'],[/우유/,'food?c=445905'],[/두유/,'food?c=195080'],
 [/햇반|즉석밥/,'food?c=486855'],[/참치|스팸/,'food?c=195484'],[/요구르트|요거트/,'food?c=384976'],
 [/물티슈|화장지|키친타[월올]|휴지/,'living?c=465071'],[/치약|구강청결/,'living?c=114471'],
 [/주방세제|락스/,'living?c=399758'],[/세제|섬유유연제/,'living?c=399742'],
 [/샴푸|린스|트리트먼트/,'living?c=123111'],[/바디워시|클렌징/,'living?c=509357']
]
const clean=(s:string)=>decodeText(s.replace(/<[^>]+>/g,' '))
type Listed={id:string;count:number|null}
type Diagnostics={report:(code:GapCode)=>void;previous?:(row:Match)=>void;conditional?:(row:Match)=>void}
function mismatch(q:string,caption:string,count:number,diagnostic?:Diagnostics){
 if(!diagnostic)return
 const pack=listingCount(q,caption)
 if(pack&&pack!==count)diagnostic.report(count===1&&pack>1?'bundle':'quantity')
 else if(productKey(q)===productKey(caption)||equivalentProduct(q,caption))diagnostic.report('quantity')
 else{
   const words=keywords(q)
   if(words.length&&words.every(w=>productKey(caption).includes(productKey(w))))diagnostic.report('variant')
 }
}
function entry(q:string,count:number,html:string,bundleOnly=false,diagnostic?:Diagnostics):Listed|undefined{
 let candidate:Listed|undefined
 let cost=Infinity,priority=Infinity
 for(const [,id,card] of html.matchAll(/<a class="card" href="\/product\/([1-9]\d{0,10})">([\s\S]*?)<\/a>/g)){
  if(!card.includes('>쿠팡<'))continue
  const title=card.match(/<div class="name">([^<]{1,180})(?:<span class="opt">([\s\S]{1,280}?)<\/span>)?<\/div>/)
  if(!title)continue
  const caption=captionFor(q,clean(title[1]),optionText(title[2]||'').replace(/^-\s*/,''))
  const pack=listingCount(q,caption)
  if(/품절|판매종료|구매불가/.test(card)){
    if(pack===count)diagnostic?.report('soldout')
    continue
  }
  if(pack!==count)mismatch(q,caption,count,diagnostic)
  if(bundleOnly&&(!pack||pack<=1))continue
  // An exact bare caption can lead to a detail page, but proves no count.
  if(!pack&&(count!==1||productKey(q)!==productKey(caption)&&!equivalentProduct(q,caption)))continue
  // A snippet may guide navigation but never supplies the displayed price.
  // Prefer the exact quantity. Another count can only lead to its option table.
  const price=card.match(/<span class="price">₩([1-9]\d{0,2}(?:,\d{3}){0,2})<\/span>/)?.[1]
  const unit=price&&pack?Number(price.replaceAll(',',''))/pack:Infinity
  const rank=pack===count?0:pack?1:2
  if(rank>priority||rank===priority&&unit>=cost)continue
  candidate={id,count:pack}
  cost=unit
  priority=rank
 }
 return candidate
}
// GoodBuy separates colour, model, net weight and count with ×. A model
// separator is not a multiplier. Keep the pack marker and existing units.
export function optionText(raw:string){
 return clean(raw).replace(/\s+×\s+(?=\d+\.\d+g(?:\s+×\s+|$))/gi,' ')
  .replace(/\s+×\s+([a-z][a-z0-9-]{2,25})(?=\s+×\s+|$)/gi,
   (whole,code:string)=>/\d/.test(code)?' '+code:whole)
}
// The catalogue UI separates a scent/colour and the net weight with ×.
// OCR commonly sees the weight last, with no separator. Rearrange just
// those two fields, never the name, model or the stated order count.
function captionFor(q:string,name:string,option:string){
 const original=(name+' '+option).trim()
 // optionText removes a decorative × before decimal-gram sizes.
 const fields=option.replace(/^([^×]{1,33}) (\d+\.\d+g) × /i,'$1 × $2 × ').split(/\s+×\s+/)
 if(fields.length!==3||!/^([1-9]\d{0,3})(?:개입|개|병|통|팩|캔|봉지|봉|포)$/.test(fields[2]))return equivalentCaption(q,original)
 const [a,b,units]=fields
 const size=/^(?:\d{1,5}|\d{1,2},\d{3})(?:\.\d{1,3})?\s*(?:ml|mg|kg|g|l|cc)$/i
 const variant=/^[가-힣a-z][가-힣a-z ()/-]{0,32}$/i
 if(!(size.test(a)&&variant.test(b)||size.test(b)&&variant.test(a)))return original
 for(const caption of [name+' '+a+' '+b,name+' '+b+' '+a]){
  if(productKey(caption)===productKey(q)||equivalentProduct(q,caption))return q+' '+units
 }
 return original
}
function headline(html:string){
 const m=html.match(/<h1>([^<]{1,180})(?:<span class="h1-option">([\s\S]{1,280}?)<\/span>)?<\/h1>/)
 if(!m)return null
 return {name:clean(m[1]),option:optionText(m[2]||'')}
}
function cheapestOption(q:string,count:number,html:string,name:string,currentId:string){
 const table=html.match(/<table class="opt-table">([\s\S]*?)<\/table>/)?.[1]||''
 const rows=[...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].map(r=>r[1])
 let best:{id:string;amount:number}|undefined
 for(const row of rows.length?rows:[table]){
  if(/품절|판매종료|구매불가/.test(row)||restrictedPrice([clean(row)]))continue
  const won=row.match(/<td class="opt-price">₩([1-9]\d{0,2}(?:,\d{3}){0,2})<\/td>/)?.[1]
  const amount=won?Number(won.replaceAll(',','')):Infinity
  for(const [,id,option] of row.matchAll(/<a class="opt-name" href="\/product\/([1-9]\d{0,10})">([^<]+)<\/a>/g)){
   if(id===currentId||best&&amount>=best.amount)continue
   if(listingCount(q,captionFor(q,name,optionText(option)))===count)best={id,amount}
  }
 }
 return best
}
// Keep actual purchase restrictions separate from optional delivery badges.
export function restrictedPrice(labels:string[]){
 return labels.some(label=>/로켓프레시|회원(?:전용|한정|가)|와우(?:전용|한정|가)|(?:쿠폰|카드)(?:적용|할인|가)|최소(?:구매|주문)|(?:개|봉|입|팩|원)이상(?:구매|주문)(?!시무료)/.test(label.replace(/\s/g,'')))
}
function restrictedOption(html:string){
 const at=html.indexOf('<h1>')
 if(at<0)return false
 const badges=html.slice(Math.max(0,at-900),at).match(/<div class="detail-info"><div class="badge-row">((?:<span class="badge [^"]+"[^>]*>[^<]*<\/span>)+)<\/div>\s*$/)?.[1]
 if(!badges||!badges.includes('>쿠팡</span>'))return false
 const labels=[...badges.matchAll(/<span class="badge pill">([^<]+)<\/span>/g)].map(m=>m[1])
 if(labels.length===1&&labels[0]==='로켓프레시')return 'fresh'
 return restrictedPrice(labels)
}

const inStock='https://schema.org/InStock'
// Only the selected SKU's disclosure table can supplement a bare title.
// Neither AggregateOffer.offerCount, review counts nor related cards are units.
function singleUnitSpec(html:string,q:string){
 const sections=[...html.matchAll(/<dl class="spec-list">([\s\S]{1,16000}?)<\/dl>/g)]
 if(sections.length!==1)return false
 let confirmed=false
 for(const [,key,value] of sections[0][1].matchAll(/<div class="spec-row"><dt>([^<]+)<\/dt><dd>([\s\S]*?)<\/dd><\/div>/g)){
  const field=key.replace(/\s/g,'')
  if(!/수량|구성품|제품구성|상품구성/.test(field))continue
  const raw=clean(value).normalize('NFKC').replace(/\s/g,'').toLowerCase()
  if(/^(?:수량|판매수량|상품수량|제품구성|상품구성)$/.test(field)&&/^1(?:개|대)$/.test(raw)){
   confirmed=true
   continue
  }
  if(/^(?:용량·수량|포장단위별내용물의용량\(중량\),수량)$/.test(field)){
   const size=raw.match(/^(\d+(?:\.\d+)?(?:ml|kg|mg|cc|g|l))[x×*,]1개$/)?.[1]
   if(size&&productKey(q).match(/\d+(?:\.\d+)?(?:ml|kg|mg|cc|g|l)(?![a-z])/i)?.[0]===size){
    confirmed=true
    continue
   }
  }
  return false
 }
 return confirmed
}
// Hardware pricing uses the same public SKU, stock, seller, visible price,
// restriction and timestamp checks as grocery pricing. A purchase option is
// not proof of a physical unit count, so the caller assigns its own basis.
function selectedData(html:string,id:string){
 const data=[]
 for(const [,s] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)){
  try{data.push(JSON.parse(s))}catch{continue}
 }
 const products=data.filter(row=>row?.['@type']==='Product')
 const pages=data.filter(row=>row?.['@type']==='WebPage'&&row.url===product(id))
 return {info:products[0],page:pages[0],unique:products.length===1&&pages.length===1}
}
function verifiedSale(html:string,id:string,header:NonNullable<ReturnType<typeof headline>>,
  data:ReturnType<typeof selectedData>,count:number,now:number,diagnostic?:Diagnostics){
 const {info,page}=data
 const group=info?.offers
 const sale=group?.offers?.[0]
 if(group?.availability==='https://schema.org/OutOfStock'||sale?.availability==='https://schema.org/OutOfStock'){
   diagnostic?.report('soldout');return null
 }
 if(info?.name!==header.name||group?.url!==product(id)||group.priceCurrency!=='KRW'||
   group.availability!==inStock||!Array.isArray(group.offers)||group.offers.length!==1)return null
 if(sale?.['@type']!=='Offer'||sale.seller?.name!=='쿠팡'||sale.availability!==inStock||
   sale.itemCondition!=='https://schema.org/NewCondition'||sale.priceCurrency!=='KRW')return null
 const restriction=restrictedOption(html)
 if(sale.eligibleQuantity||sale.eligibleCustomerType||sale.eligibleTransactionVolume||sale.validForMemberTier||
   sale.priceSpecification||sale.eligibleRegion||sale.ineligibleRegion||
   restriction&&!(restriction==='fresh'&&count>1&&diagnostic?.conditional)){diagnostic?.report('restricted');return null}
 // Do not substitute AggregateOffer.lowPrice (historical minimum) or
 // another option. Verify the visible current price and the vendor item.
 const shown=html.match(/<dt>현재가<\/dt><dd>₩([\d,]+)(?:\s*\(역대 최저\))?<\/dd>/)?.[1]
 const amount=sale.price
 const link=typeof sale.url==='string'&&sale.url.match(/^https:\/\/www\.coupang\.com\/vp\/products\/([1-9]\d{3,14})\?vendorItemId=[1-9]\d{3,14}$/)
 if(!link||link[1]!==String(info.productID)||!Number.isSafeInteger(amount)||amount<1||amount>99999999||
   shown!==amount.toLocaleString('en-US'))return null
 const date=page?.dateModified
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d\d:\d\d)?$/.test(date))return null
 const checkedAt=Date.parse(date.length===19?date+'+09:00':date)
 const age=now-checkedAt
 if(!Number.isFinite(age)||age<0||new Date(date.slice(0,10)).toISOString().slice(0,10)!==date.slice(0,10))return null
 return {amount,checkedAt,age,restriction,sale}
}
export function selectedOptionTotal(html:string,id:string,caption:string,now:number,issue?:(why:string)=>void){
 function fail(why:string){issue?.(why);return undefined}
 if(!/^[1-9]\d{0,10}$/.test(id)||!Number.isFinite(now))return fail('상품 번호 또는 조회 시각 미확인')
 const header=headline(html)
 if(!header||[header.name,header.option].filter(Boolean).join(' ')!==caption)return fail('목록과 상세의 상품명·옵션 불일치')
 const data=selectedData(html,id)
 if(!data.unique)return fail('단일 상품 또는 출처 페이지 미확인')
 const {info,page}=data
 if(info.sku!==undefined&&String(info.sku)!==String(info.productID))return fail('상품 식별번호 불일치')
 const group=info.offers
 if(!Array.isArray(group?.offers)||group.offers.length!==1)return fail('단일 판매 옵션 미확인')
 for(const row of [group,group.offers[0]]){
   if(!row||typeof row!=='object')return fail('판매 정보 미확인')
   if(['eligibleQuantity','eligibleCustomerType','eligibleTransactionVolume','validForMemberTier','priceSpecification',
       'advanceBookingRequirement','addOn','leaseLength','billingDuration','downPayment'].some(key=>key in row)||
      row.businessFunction!==undefined&&!/^https?:\/\/purl.org\/goodrelations\/v1#Sell$/.test(row.businessFunction))return fail('조건 없는 일시불 가격 미확인')
 }
 let reason=''
 const checked=verifiedSale(html,id,header,data,1,now,{report:code=>{reason=code==='soldout'?'품절':'조건 없는 구매가 미확인'}})
 if(!checked){
   if(reason)return fail(reason)
   const stamp=page?.dateModified
   if(typeof stamp!=='string'||!Number.isFinite(Date.parse(stamp))||
     Date.parse(stamp.length===19?stamp+'+09:00':stamp)>now)return fail('가격 확인 시각 오류')
   return fail('상품·판매처·재고 또는 현재가 근거 불일치')
 }
 if(checked.age>=7*86400000)return fail('가격 확인 후 7일 이상 경과')
 const {sale,amount,checkedAt,age}=checked
 const validUntil=sale.priceValidUntil
 if(validUntil!==undefined){
   if(typeof validUntil!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(validUntil))return fail('가격 유효기간 미확인')
   const end=Date.parse(validUntil+'T23:59:59+09:00')
   if(!Number.isFinite(end)||new Date(end).toISOString().slice(0,10)!==validUntil||checkedAt>end||now>end)return fail('가격 유효기간 만료 또는 오류')
 }
 return {amount,checkedAt,stale:age>=86400000,url:sale.url as string,option:header.option}
}

export function selectedOffer(html:string,id:string,q:string,count:number,diagnostic?:Diagnostics):Match|null{
 if(!/^[1-9]\d{0,10}$/.test(id)||!Number.isSafeInteger(count)||count<1||count>9999||
    privateQuery(q)||/품절|판매종료|구매불가/.test(q))return null
 const header=headline(html)
 if(!header)return null
 const data=selectedData(html,id)
 const {info}=data
 // Several options on this exact Coupang product omit the manufacturer.
 // Retain exact name, weight, count and URL checks even for those options.
 const shin=productKey(q)==='농심신라면120g'&&productKey(header.name)==='신라면120g'&&String(info?.productID)==='7958974'
 let title=captionFor(q,(shin?'농심 ':'')+header.name,header.option)
 if(count===1&&(productKey(title)===productKey(q)||equivalentProduct(q,title))&&singleUnitSpec(html,q))title=q+' 1개'
 if(listingCount(q,title)!==count){mismatch(q,title,count,diagnostic);return null}
 const checked=verifiedSale(html,id,header,data,count,Date.now(),diagnostic)
 if(!checked)return null
 const {amount,checkedAt,age,restriction,sale}=checked
 if(age>=86400000){
   // All current-offer checks above are mandatory even for a reference.
   // Never attach a chart or a listing ID suitable for a native watch.
   diagnostic?.report('stale')
   if(count===1&&age<7*86400000)diagnostic?.previous?.({
     title,amount,quantity:1,checkedAt,provider:'굿Buy',seller:'쿠팡',url:sale.url,shipping:null,reason:'이전 확인가'
   })
   return null
 }
 if(restriction){
   // An independently validated Fresh item can only be a conditional
   // reference. Never return it as a purchasable offer, listing or watch.
   diagnostic?.conditional?.({title,amount,quantity:count,checkedAt,provider:'굿Buy',seller:'쿠팡',url:sale.url,
     shipping:null,channel:'regional',reason:'로켓프레시 · 구매 조건 확인 필요'})
   return null
 }
 const series=count===1?catalogHistory(html,checkedAt,amount):[]
 const shipping=domesticShipping(sale)
 return {title,amount,quantity:count,checkedAt,provider:'굿Buy',seller:'쿠팡',url:sale.url,listing:id,...(series.length?{series}:{}),
  evidence:{stock:'선택 옵션 재고 있음',...(shipping!==null?{shipping:'국내 정액 배송 명시'}:{})},shipping}
}

// GoodBuy searches product names separately from option labels. Including
// the unit or the full option caption tends to drop exact matches.
function keywords(q:string){
 // Keep a split two-syllable prefix for discovery. Titles and quantities
 // are still verified against the original query, never these keywords.
 const normalized=q.normalize('NFKC').trim().replace(/^([가-힣])\s+([가-힣])(?=\s+[가-힣]{2,}(?:\s|\d|$))/,'$1$2')
 if(privateQuery(normalized)||/확인번호|주문번호|고객|우편번호|금액|이메일|연락처|일련번호|송장|결제|처방|성명|통장|배송지|주민등록|환자|시리얼|계정|비밀번호|여권|(?:\d[ -]?){8}/.test(normalized))return []
 const name=normalized.replace(/\d+(?:\.\d+)?\s*(?:ml|kg|mg|cc|g|l|매|장|롤|그램|리터)(?![a-z])/gi,' ')
 const words=name.match(/[가-힣a-z0-9]+(?:-[a-z0-9]+)*/gi)||[]
 return words.filter(w=>w.length>=2&&w.length<=28&&/[가-힣a-z]/i.test(w)&&!privateQuery(w)&&!/\d{7}/.test(w))
}
type Start={id:string;listed?:number|null;remaining:number}
async function findEntry(q:string,text:(url:string)=>Promise<string>,count:number,bundles=false,diagnostic?:Diagnostics):Promise<Start|undefined>{
 const key=q.normalize('NFKC').replace(/\s+/g,'').toLowerCase()
 // Stable entry points, not prices. All sizes, quantities, dates and
 // current prices are verified from the selected product on every lookup.
 const id=key==='농심신라면120g'?'1793':key==='오뚜기열라면용기105g'?'1113170':''
 if(id)return {id,remaining:2}
 const [term,...rest]=keywords(q)
 const hasBrand=(html:string)=>!!term&&[...html.matchAll(/<div class="name">([^<]{1,180})/g)]
   .some(([,name])=>productKey(clean(name)).startsWith(productKey(term)))
 const category=categories.find(([pattern])=>pattern.test(key))?.[1]
 let brandInCategory=false
 if(category){
  const page=await text(origin+'/category/'+category)
  const listed=entry(q,count,page,false,diagnostic)
  if(listed)return {id:listed.id,listed:listed.count,remaining:1}
  brandInCategory=rest.length>0&&hasBrand(page)&&!categories.some(([pattern])=>pattern.test(term))
 }
 if(!term)return
 // If the category itself confirms the brand, inspect its larger catalogue.
 const html=await text(origin+(brandInCategory?'/brand/':'/search?q=')+encodeURIComponent(term))
 // On the last discovery page we cannot follow a one-item result to its
 // pack options. Select an explicit multi-pack here for the separate tab.
 const listed=entry(q,count,html,!!category&&bundles,diagnostic)
 if(listed)return {id:listed.id,listed:listed.count,remaining:category?0:1}
 // Keep at most two discovery requests and reserve one for validation.
 // A matching brand page often has twice as many items as a search page.
 if(category||!rest.length)return
 const names=html.includes('<div class="name">')
 const model=rest.find(word=>/^[a-z][a-z0-9-]*\d{2}/i.test(word)&&word!==term)
 // Full search can return a page of fuzzy matches unrelated to the
 // manufacturer's name. A sized product with a printed brand can still
 // be found in its brand directory. Keep the same two-page search limit.
 const brand=hasBrand(html)||
   !!(names&&model&&/^[가-힣]{3,12}$/.test(term))||
   !!(names&&sizedQuery(q)&&rest.length>=2&&/^[가-힣a-z]{2,18}$/i.test(term))
 const other=model||rest.find(word=>word!==term&&/[가-힣a-z]{2}/i.test(word))
 if(!brand&&!other)return
 // On broad manufacturer searches, a two-word label may be absent from
 // the first page entirely. Spend the second discovery request on the
 // distinctive printed name. Admission still requires the full query.
 const productWord=other&&rest.length===1&&sizedQuery(q)&&/^[가-힣]{2,12}$/.test(other)&&
   !/^(?:오리지널|오리지날|클래식|순한맛|매운맛|무향|리필|본품|프리미엄|립밤|화장품|크림|로션|주스|커피|생수|음료|블랙|화이트)$/.test(other)&&
   !html.includes(other)
 const url=brand&&!productWord?'/brand/'+encodeURIComponent(term):'/search?q='+encodeURIComponent(other!)
 const found=entry(q,count,await text(origin+url),bundles,diagnostic)
 if(found)return {id:found.id,listed:found.count,remaining:0}
}

// A locator can account for a documented alias in a specific SKU's
// title. It cannot change the requested size, variant or order count.
const productKey=(q:string)=>q.normalize('NFKC').replace(/\s/g,'').toLowerCase()
type Locator=[id:string,title:string]
const singles=new Map<string,Locator>([
 ['닥터브로너스베이비마일드립밤4g',['1000425','닥터브로너스 오가닉 립밤 베이비마일드 × 4g']],
 ['신라면120g',['1793','농심 신라면 120g']],
 ['오리온포카칩오리지널66g',['1100059','포카칩 오리지널 66g']],
 ['포카칩오리지널66g',['1100059','포카칩 오리지널 66g']]
])
const bundles=new Map<string,Locator>([
 // Public product entry points only. The selected option and every
 // alternative must still independently validate on the live detail page.
 ['오뚜기열라면120g',['152193','오뚜기 열라면 120g']],
 ['열라면120g',['152193','오뚜기 열라면 120g']],
 ['바이오더마아토덤립스틱4g',['10458','바이오더마 아토덤 스틱레브르 립밤 라즈베리향 × 4g']],
 ['버츠비비즈왁스립밤4.25g',['10795','버츠비 모이스춰라이징 립밤 단일 색상/비즈왁스(페퍼민트) 4.25g']],
 ['카멕스클래식립밤스틱4.25g',['1097226','카멕스 모이스처라이징 립밤 스틱 클래식 4.25g']],
 ['멘소래담메디케이티드립밤3.5g',['1137210','멘소래담 메디케이티드 립밤 멘톨 3.5g']],
 ['신라면120g',['1793','농심 신라면 120g']],
 ['오리온포카칩오리지널66g',['1245502','오리온 포카칩 오리지널 66g']],
 ['농심새우깡90g',['1427928','새우깡 90g']],
 ['농심새우깡블랙105g',['190073','새우깡 블랙 105g']],
 ['농심육개장사발면86g',['2403','육개장 사발면 86g']],
 ['프링글스오리지널110g',['1001394','프링글스 오리지날 110g']],
 ['빙그레바나나맛우유240ml',['11852','바나나맛우유 240ml']],
 ['포카리스웨트500ml',['146561','포카리스웨트 500ml']],
 ['유한락스후로랄2l',['73557','유한락스 후로랄 2L']]
])
export async function coupang(q:string,text:(url:string)=>Promise<string>,partial:()=>void,count:number,diagnostic?:Diagnostics):Promise<Match[]>{
 if(privateQuery(q)||!searchableQuery(q)||!Number.isSafeInteger(count)||count<1||count>9999)return []
 const hit=(count===1?singles:bundles).get(productKey(q))
 const term=hit?.[1]||q
 const start:Start|undefined=hit?{id:hit[0],remaining:2}:await findEntry(q,text,count,false,diagnostic)
 if(!start){diagnostic?.report('missing');return []}
 if(!start.remaining&&start.listed&&start.listed!==count)return []
 const check=diagnostic&&term!==q?{report:diagnostic.report,previous:(m:Match)=>diagnostic.previous?.({...m,title:q+' 1개'})}:diagnostic
 const id=start.id
 const html=await text(product(id))
 const first=headline(html)
 if(!first){diagnostic?.report('unverified');partial();return []}
 const caption=captionFor(term,first.name,first.option)
 // A missing unit on the detail heading requires independent validation
 // inside selectedOffer, even if the search result itself said one.
 if(count===1&&(!start.listed||start.listed===1)&&(productKey(term)===productKey(caption)||equivalentProduct(term,caption))){
  const item=selectedOffer(html,id,term,1,check)
  if(!item)diagnostic?.report('unverified')
  return item?[term===q?item:{...item,title:q+' 1개'}]:[]
 }
 const shown=listingCount(term,caption)
 if(start.listed&&shown!==start.listed){diagnostic?.report('variant');return []}
 if(!shown){diagnostic?.report('variant');return []}
 if(shown!==count)mismatch(term,caption,count,diagnostic)
 let result=shown===count?selectedOffer(html,id,term,count,check):null
 // The option table is navigation only. Verify a cheaper option separately
 // and retain the valid current offer if the other detail is stale or absent.
 const next=start.remaining?cheapestOption(term,count,html,first.name,id):undefined
 if(next&&(!result||next.amount<result.amount)){
  try{
   const other=selectedOffer(await text(product(next.id)),next.id,term,count,check)
   if(other&&(!result||other.amount<result.amount))result=other
  }catch{partial()}
 }
 if(!result&&(next||shown===count))diagnostic?.report('unverified')
 return result?[term===q?result:{...result,title:q+' '+count+'개'}]:[]
}


// Navigation hints only. Rank exact-size options by listed merchandise
// cost per unit, then fetch the selected SKU to verify price and stock.
export async function coupangBundles(q:string,text:(url:string)=>Promise<string>,partial:()=>void,conditional?:(row:Match)=>void):Promise<Match[]>{
 if(privateQuery(q)||!sizedQuery(q)||!searchableQuery(q))return []
 const hit=bundles.get(productKey(q))
 const term=hit?.[1]||q
 const start:Start|undefined=hit?{id:hit[0],remaining:2}:await findEntry(term,text,1,true)
 if(!start||(!start.remaining&&start.listed===1))return []
 const id=start.id
 const html=await text(product(id))
 const first=headline(html)
 if(!first){partial();return []}
 const count=matchPack(term,captionFor(term,first.name,first.option))
 if(!count||start.listed&&start.listed!==count)return []
 const check=conditional?{report:()=>{},conditional:(m:Match)=>conditional(term===q?m:{...m,title:q+' '+m.quantity+'개'})}:undefined
 const current=count>1?selectedOffer(html,id,term,count,check):null
 const table=html.match(/<table class="opt-table">([\s\S]*?)<\/table>/)?.[1]||''
 const candidates=new Map<string,{id:string,quantity:number,unit:number}>()
 for(const [,row] of table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)){
  const option=row.match(/<a class="opt-name" href="\/product\/([1-9]\d{0,10})">([^<]+)<\/a>/)
  const won=row.match(/<td class="opt-price">₩([1-9]\d{0,2}(?:,\d{3}){0,2})<\/td>/)?.[1]
  if(!option||option[1]===id||!won||/품절|판매종료|구매불가/.test(row))continue
  const n=matchPack(term,captionFor(term,first.name,optionText(option[2])))
  const amount=Number(won.replaceAll(',',''))
  if(!n||n<=1||amount>99999999)continue
  if(!current||amount/n<current.amount/count)candidates.set(option[1],{id:option[1],quantity:n,unit:amount/n})
 }
 // Verify the cheapest options within the existing request limit. A stale
 // table price or unavailable SKU cannot displace a verified better offer.
 const options=[...candidates.values()].sort((a,b)=>a.unit-b.unit||a.quantity-b.quantity).slice(0,start.remaining)
 let best=current
 for(const option of options){
  if(best&&best.amount/best.quantity!<=option.unit)break
  try{
   const found=selectedOffer(await text(product(option.id)),option.id,term,option.quantity,check)
   if(found&&(!best||found.amount/option.quantity<best.amount/best.quantity!))best=found
  }catch{partial()}
 }
 const result=best?[best]:[]
 return result.map(item=>term===q?item:{...item,title:q+' '+item.quantity+'개'})
}


// Read the single chart for this verified option only. Treat the last
// collection timestamp and displayed checkout price as integrity checks.
// Keep actual observations, never interpolate days with missing data.
export function catalogHistory(html:string,checkedAt:number,amount:number){
 const data=html.replaceAll('\\"','"')
 const tag='"points":['
 const start=data.indexOf(tag)
 if(start<0||data.lastIndexOf(tag)!==start)return []
 const end=data.indexOf(']',start)
 if(end<0||end-start>185000)return []
 try{
   const rows=JSON.parse(data.slice(start+tag.length-1,end+1))
   if(!Array.isArray(rows)||rows.length<2||rows.length>4200)return []
   const daily=new Map<number,{t:number;p:number}>()
   const day=(t:number)=>Math.floor((t+32400000)/86400000)
   let last=0
   for(const {t,p} of rows){
     if(!Number.isSafeInteger(t)||!Number.isSafeInteger(p)||p<1||p>99999999||
       t<=last||t>checkedAt+600000||t>Date.now()+300000)return []
     last=t
     if(day(t)<day(checkedAt)-89)continue
     const before=daily.get(day(t))
     if(!before||before.p>p)daily.set(day(t),{t,p})
   }
   if(rows.at(-1).p!==amount||Math.abs(last-checkedAt)>86400000||daily.size<2)return []
   return [...daily.values()]
 }catch{return []}
}
