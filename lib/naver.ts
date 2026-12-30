import {listingCount,modelQuery,searchableQuery,type Match} from './live.ts'
import {equivalentCaption} from './merchandise.ts'
import {domesticShipping} from './order-evidence.ts'

// Public, date-stamped Naver listings on Baradur. A route is only a hint.
// The Product and the single in-stock offer must corroborate it on each read.
// No user query, image, credentials, or tracking parameters are sent.
const host='https://baradur.app'
const known=[
 '86221175355/농심-신라면120g-20개-1박스',
 '89460260207/오뚜기-진라면-약간매운맛-120g-40개',
 '90704978725/팬틴-프레스티지-데미지-리페어-트리트먼트-750ml-1개',
 '87982909841/종가-일상행복-포기김치-배추김치-10kg-1개',
 '82116422566/종가-행복이온-전라도-포기김치-배추김치-10kg-1개',
 '91294068200/앱솔루트-유기농궁-1단계-400g-1개',
 '91232334657/하기스-퓨어-그린-생분해-아기물티슈-72매-10팩',
 '85101554179/cj제일제당-햇반-백미-210g-36개-즉석밥-햇밥'
]
const categories:[RegExp,string][]=[
 [/라면|사발면|너구리|비빔면|짜파게티|안성탕면|불닭볶음면/,'50013960'],
 [/포카칩|프링글스|새우깡|과자|감자칩|스낵|오레오|허니버터칩|초코파이|쿠크다스|크래커|크라커|비스킷|비스켓|웨하스|쿠키|샌드|초코바|단백질바|초콜릿|젤리|캔디/,'50022619'],
 [/생수|삼다수|콜라|사이다|포카리|음료|펩시|밀키스|아이시스|탄산수|주스|쥬스|보리차|옥수수차|아이스티|에이드/,'50000148'],
 [/물티슈/,'50000117'],[/치약|구강청결|치실/,'50000072'],[/샴푸|트리트먼트|린스/,'50000198'],
 [/세제|섬유유연제|유한락스|향기\s*부스터|표백제|과탄산|세탁조|섬유탈취/,'50000078'],[/참치|스팸|통조림/,'50011940'],
 [/즉석밥|햇반/,'50020779'],
 [/화장품|립밤|립케어|립테라피|립스틱|에센스|로션|스킨|크림|선크림|향수|파운데이션|클렌징|세럼|토너|미스트|선스틱|앰플|바디워시|핸드워시|클렌저|샤워젤/,'50000002'],
 [/휴지|화장지|키친타월|탈취제|수세미|고무장갑|생리대/,'50000078'],
 [/가습기|세탁기|청소기|건조기|공기청정기|다리미|전동칫솔/,'50000210'],
 [/마우스|키보드|태블릿|모니터|이어폰|카메라|헤드폰|노트북|프린터|워치|스마트폰|충전기/,'50000003'],
 [/텀블러|보온병|보냉병|물병|머그|주방용품|프라이팬|냄비|밀폐용기|도마|수건|욕실|면도기|건전지/,'50000008'],
 [/골프|등산|캠핑|낚시|러닝|자전거|테니스|배드민턴|축구|농구|야구/,'50000007'],
 [/식품|우유|치즈|요거트|커피|간장|고추장|김치|밀가루|설탕|소금|시리얼|두유|두부(?!모래|고양이모래)|견과류|단백질|햄|소시지|만두|떡볶이|카레|소스|참기름|식용유|올리브유|그래놀라/,'50000006']
]
type Reader=(url:string)=>Promise<string>
type Item=Record<string,unknown>
type Entry={id:string;url:string;quantity:number}
export type NaverIssue='unavailable'|'missing'|'quantity'|'variant'|'stale'|'shipping'|'unverified'
type Report=(issue:NaverIssue)=>void
type Previous=(row:Match)=>void
const obj=(x:unknown):Item=>x&&typeof x==='object'&&!Array.isArray(x)?x as Item:{}
const list=(x:unknown):Item[]=>Array.isArray(x)?x.slice(0,100).map(obj):[]
const str=(x:unknown)=>typeof x==='string'?x.trim():''

function schema(html:string,kind:string){
 const out:Item[]=[]
 if(html.length>1500000)return out
 for(const match of html.matchAll(/<script\b[^>]*\stype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
  try{
   const data=obj(JSON.parse(match[1]))
   for(const row of [data,...list(data['@graph'])])if(row['@type']===kind)out.push(row)
  }catch{continue}
 }
 return out
}

function normalized(s:string){
 const name=s.normalize('NFKC').toLowerCase().trim()
 return name.replace(/^\[대용량\]\s*(?=.*\d\s*(?:ml|mg|kg|g|l|cc)\b)/,'').replace(/[\[\]]/g,'').trim()
   // Some photo catalogs separate colour and volume with a multiplication
   // sign. Only normalize a separator between a word and a measured size.
   .replace(/([가-힣a-z])\s+×\s+(?=\d+(?:\.\d+)?\s*(?:ml|mg|kg|g|l|cc)\b)/g,'$1 ')
   .replace(/^(?:농심\s*브랜드스토어|오뚜기mall)\s+/,'')
   .replace(/^신라면(?=\s*\d)/,'농심 신라면')
   .replace(/^cj제일제당\s*햇반\s*백미/,'cj 햇반')
   .replace(/^(?:cj\s*)?햇반\s*(?:백미\s*)?(?=\d)/,'cj 햇반 ')
   .replace(/^(cj 햇반.*?\d개)\s*즉석밥(?:\s*햇밥)?$/,'$1')
   // Only an explicit multi-count followed by a single carton qualifies.
   .replace(/((?:[2-9]\d*|1\d+)(?:개|봉|팩|병|캔))\s+(?:1|한)박스$/,'$1')
}
// Compare one declared measurement independent of its position. Never
// combine several items to make a matching weight. Preserve all options.
function measured(name:string){
 const sizes=[...name.matchAll(/(?:^|[^\d.,])(\d{1,5}(?:\.\d{1,3})?)\s*(ml|cc|mg|kg|g|l)(?![a-wyz])/g)]
 if(sizes.length!==1||/[~+]|(?:[x×*])\s*\d+(?:\.\d+)?\s*(?:ml|cc|mg|kg|g|l)\b/i.test(name))return
 const [full,value,unit]=sizes[0]
 const n=Number(value)
 if(!n)return
 const scale=unit==='kg'?1000000:unit==='l'||unit==='g'?1000:1
 const canonical=(Math.round(n*scale*1000)/1000)+(unit==='l'||unit==='cc'||unit==='ml'?'ml':'mg')
 const pos=sizes[0].index!+full.indexOf(value)
 const before=name.slice(0,pos).trim()
 const after=name.slice(sizes[0].index!+full.length).trim()
 if(/\d$/.test(before)||/^\d/.test(after)&&!/^\d+\s*(?:개|봉|팩|병|캔|입|통|포)$/.test(after))return
 return canonical+' '+before+' '+after
}

function quantity(q:string,title:string){
 if(!title||title.length>170||/쿠폰|선물|할인|적립|증정|특가|선택|이벤트|묶음|혼합|한정|해외|업소용|[+~]/.test(title))return null
 const a=normalized(q),b=normalized(title).replace(/(\d+)대$/,'$1개')
 const direct=listingCount(a,b)
 if(direct||modelQuery(a))return direct
 const aligned=equivalentCaption(a,b)
 if(aligned!==b)return listingCount(a,aligned)
 const one=measured(a),two=measured(b)
 return one&&two?listingCount(one,two):null
}
function entry(q:string,title:string,url:string):Entry|undefined{
 const count=quantity(q,title)
 if(!count||count>9999||url.length>1200)return
 const id=url.match(/^https:\/\/baradur\.app\/product\/([1-9]\d{7,13})\/[a-z0-9%_-]+\?platform=naver$/i)?.[1]
 if(id)return {id,url,quantity:count}
}

function seed(q:string){
 const out:Entry[]=[]
 for(const path of known){
  const [id,slug]=path.split('/')
  const candidate=entry(q,slug.replaceAll('-',' '),host+'/product/'+id+'/'+encodeURIComponent(slug)+'?platform=naver')
  if(candidate)out.push(candidate)
 }
 return out
}

// Only the public list and product pages are read. Ignore unrelated entries,
// never use a category's example price or an earlier historical minimum.
async function discover(q:string,text:Reader,partial:()=>void,select:(e:Entry)=>boolean,report:Report){
 const compact=q.normalize('NFKC').replace(/\s+/g,'')
 const code=categories.find(([re])=>re.test(compact))?.[1]??(modelQuery(q)?'50000003':'')
 const url=host+'/product-list?'+(code?'categoryCode='+code+'&':'')+'platform=naver'
 const first=categoryPage(q,await text(url),report)
 const matches=first.out.filter(select)
 // Only follow one extra page of a populated category. Both pack and
 // single requests share the exact same URLs in the per-scan reader.
 if(!code||first.seen<30||matches.length>=2)return matches
 try{
  const next=categoryPage(q,await text(url+'&page=2'),report)
  for(const e of next.out)if(select(e)&&!matches.some(m=>m.id===e.id))matches.push(e)
 }catch{partial();report('unavailable')}
 return matches
}
function categoryPage(q:string,html:string,report:Report){
 const out:Entry[]=[]
 let seen=0
 const groups=schema(html,'ItemList')
 if(!groups.length)report('unavailable')
 const keyword=normalized(q).split(/[\s(),]+/).filter(w=>/^[a-z가-힣]{2,}$/i.test(w)).slice(0,2)
 for(const group of groups){
  for(const product of list(group.itemListElement)){
   // Some lists prepend the seller. A matching URL slug is a navigation
   // hint only; the detail page must still match every option and quantity.
   const url=str(product.url),name=str(product.name)
   if(name&&url.startsWith(host+'/product/')&&url.endsWith('?platform=naver'))seen++
   let candidate=entry(q,name,url)
   if(!candidate&&name&&url.length<=1200){
    try{
     const slug=decodeURIComponent(url.split('?')[0].split('/').pop()||'')
     const label=name.normalize('NFKC').toLowerCase().replace(/\s+/g,'-')
     if(slug&&label.endsWith('-'+slug)){
       const prefix=label.slice(0,-slug.length-1)
       if(/^[가-힣a-z-]{2,35}$/.test(prefix)&&!/(증정|쿠폰|이벤트|할인|세트|선택|기획|특가|혼합|해외|리퍼)/.test(prefix))
         candidate=entry(q,slug.replaceAll('-',' '),url)
     }
    }catch{continue}
   }
   if(candidate&&!out.some(x=>x.id===candidate.id))out.push(candidate)
   else if(!candidate&&name.length<=170&&url.startsWith(host+'/product/')&&url.endsWith('?platform=naver')){
    // For the explanation only. Do not turn an unspecified count into 1.
    if(quantity(q,name+' 1개'))report('quantity')
    else if(keyword.some(w=>w.length>=3&&normalized(name).includes(w))||
      keyword.length>=2&&keyword.every(w=>normalized(name).includes(w)))report('variant')
   }
  }
 }
 return {out,seen}
}

function publishedRange(props:Item[],prop:(key:string)=>string,day:string,amount:number){
 const counts=props.filter(p=>p.name==='가격 기록 수')
 const count=counts.length===1?counts[0].value:null
 if(typeof count!=='number'||!Number.isSafeInteger(count)||count<2)return
 const window=prop('가격 기록 기간').match(/^(\d{4}-\d\d-\d\d)~(\d{4}-\d\d-\d\d) \((\d{1,5})일\)$/)
 if(!window||window[2]!==day)return
 const first=Date.parse(window[1]),last=Date.parse(window[2])
 if(!Number.isFinite(first)||new Date(first).toISOString().slice(0,10)!==window[1]||
    last<=first||(last-first)/86400000!==Number(window[3]))return
 const money=(key:string)=>{
   const value=prop('바라두르 수집 '+key)
   const n=Number(value.replace(/,/g,'').replace(/원$/,''))
   return Number.isSafeInteger(n)&&n>0&&n<=99999999&&value===n.toLocaleString('en-US')+'원'?n:0
 }
 const low=money('최저가'),average=money('평균가'),high=money('최고가')
 if(!low||low>average||average>high||low>amount||amount>high)return
 return {low,average,high,period:window[1]+'~'+window[2]}
}
function current(q:string,candidate:Entry,html:string,report:Report,previous?:Previous):Match|null{
 const rows=schema(html,'Product').filter(p=>p.sku==='naver:'+candidate.id)
 if(rows.length!==1){
  if(schema(html,'WebPage').some(p=>obj(p.about).identifier==='naver:'+candidate.id&&str(p.name).includes('네이버 과거 가격 기록')))report('stale')
  return null
 }
 const p=rows[0], aggregate=obj(p.offers), offers=list(aggregate.offers)
 if(quantity(q,str(p.name))!==candidate.quantity||aggregate['@type']!=='AggregateOffer'||
     aggregate.offerCount!==1||offers.length!==1||aggregate.priceCurrency!=='KRW')return null
 const sale=offers[0], url=str(sale.url)
 if(sale['@type']!=='Offer'||sale.priceCurrency!=='KRW'||obj(sale.seller).name!=='네이버'||
    sale.itemCondition!=='https://schema.org/NewCondition'||
    !/^https:\/\/(?:brand|smartstore)\.naver\.com\/[a-zA-Z0-9_-]{1,80}\/products\/[1-9]\d{4,14}$/.test(url))return null
 // A genuine purchase restriction is separate from a conditional delivery fee.
 if(sale.eligibleQuantity||sale.eligibleTransactionVolume||sale.eligibleCustomerType||sale.validForMemberTier||
    sale.priceSpecification||sale.eligibleRegion||sale.ineligibleRegion)return null
 const amount=Number(sale.price)
 if(!Number.isSafeInteger(amount)||amount<1||amount>99999999||
    String(amount)!==sale.price||sale.price!==aggregate.lowPrice||sale.price!==aggregate.highPrice)return null
 const props=list(p.additionalProperty)
 function prop(key:string){
  const values=props.filter(p=>p.name===key)
  return values.length===1?str(values[0].value):''
 }
 const day=prop('최근 확인일')
 // The provider publishes a Korean calendar date, not a precise timestamp.
 const today=new Date(Date.now()+9*3600000).toISOString().slice(0,10)
 // A historical Naver page can keep a priced Product with no availability
 // field. Verify the exact date, amount and seller, then keep it only as
 // an explicitly dated observation. It must never be passed to winners.
 if(sale.availability!=='https://schema.org/InStock'){
   if(sale.availability===undefined&&/^\d{4}-\d\d-\d\d$/.test(day)&&day<today&&
      prop('재고 상태')==='현재 판매 여부 미확인'&&prop('최근 확인가')===amount.toLocaleString('en-US')+'원'&&
      sale.description===day+' 판매 확인 가격 · 현재 판매 여부 미확인'){
     const checkedAt=Date.parse(day+'T00:00:00+09:00')
     if(!Number.isFinite(checkedAt)||new Date(checkedAt+32400000).toISOString().slice(0,10)!==day)return null
     report('stale')
     if(previous&&candidate.quantity===1&&Date.now()-checkedAt<7*86400000)
       previous({seller:'네이버쇼핑',provider:'바라두르',title:q+' 1개',quantity:1,amount,shipping:null,url,
          checkedAt,reason:'이전 확인가'})
   }
   return null
 }
 if(prop('재고 상태')!=='판매 중'||
    prop('현재가')!==amount.toLocaleString('en-US')+'원')return null
 if(day!==today){
   if(/^\d{4}-\d\d-\d\d$/.test(day)&&day<today)report('stale')
   // Retain only yesterday's fully validated, explicitly single SKU as a
   // dated reference. It must never enter winners, alerts or bundle pricing.
   if(previous&&candidate.quantity===1&&day===new Date(Date.parse(today)-86400000).toISOString().slice(0,10)){
     previous({seller:'네이버쇼핑',provider:'바라두르',title:q+' 1개',quantity:1,amount,shipping:null,url,
       checkedAt:Date.parse(day+'T00:00:00+09:00'),reason:'전날 확인가',note:day+' · 전날 확인가 · 스마트스토어'})
   }
   return null
 }
 const shipping=domesticShipping(sale)
 const min=prop('최소 주문 수량')
 if(min&&!/^1(?:개|세트|묶음)?$/.test(min))return null
 const note=day+' · 오늘 확인 · 스마트스토어'
 const range=candidate.quantity===1?publishedRange(props,prop,day,amount):undefined
 return {seller:'네이버쇼핑',provider:'바라두르',title:q+' '+candidate.quantity+'개',quantity:candidate.quantity,
   evidence:{stock:'판매 중 · 재고 있음',...(min?{order:'최소 주문 1'}:{}),...(shipping!==null?{shipping:'국내 정액 배송 명시'}:{})},
   amount,shipping,url,checkedAt:Date.parse(day+'T00:00:00+09:00'),...(range?{range}:{}),note}
}

async function lookup(q:string,text:Reader,partial:()=>void,count:number|null,diagnostic?:Report,previous?:Previous,bundleSeen?:()=>void){
 if(!searchableQuery(q)||count!==null&&(!Number.isSafeInteger(count)||count<1||count>9999)){
  diagnostic?.('unverified')
  return []
 }
 const issues=new Set<NaverIssue>()
 const report:Report=issue=>{issues.add(issue)}
 const select=(e:Entry)=>{
   const ok=count===null?e.quantity>1:e.quantity===count
   if(count===1&&e.quantity>1)bundleSeen?.()
   if(!ok)report('quantity')
   return ok
 }
 // Seeds are only possible links, not evidence of a merchant's current stock.
 const fixed=seed(q).filter(e=>count===null?e.quantity>1:e.quantity===count)
 let matches:Entry[]
 try{matches=fixed.length?fixed:await discover(q,text,partial,select,report)}
 catch(error){diagnostic?.('unavailable');throw error}
 let dated:Match|undefined
 const observe=(row:Match)=>{if(!dated||row.amount<dated.amount)dated=row}
 const results=await Promise.allSettled(matches.slice(0,2).map(async e=>current(q,e,await text(e.url),report,
   count===1&&previous?observe:undefined)))
 const output:Match[]=[]
 for(const result of results){
  if(result.status==='rejected'){partial();report('unavailable');continue}
  if(result.value)output.push(result.value)
  else report('unverified')
 }
 const unit=(row:Match)=>row.amount/row.quantity!
 const selected=output.sort((a,b)=>unit(a)-unit(b)||b.checkedAt-a.checkedAt).slice(0,1)
 if(!selected.length&&dated)previous?.(dated)
 if(!selected.length)diagnostic?.(issues.has('stale')?'stale':issues.has('unverified')?'unverified':
    issues.has('unavailable')?'unavailable':issues.has('quantity')?'quantity':issues.has('variant')?'variant':'missing')
 return selected
}
export function naver(q:string,text:Reader,partial:()=>void,count:number,diagnostic?:Report,previous?:Previous,bundleSeen?:()=>void):Promise<Match[]>{
 return lookup(q,text,partial,count,diagnostic,previous,bundleSeen)
}
export function naverBundles(q:string,text:Reader,partial:()=>void):Promise<Match[]>{
 return lookup(q,text,partial,null)
}
