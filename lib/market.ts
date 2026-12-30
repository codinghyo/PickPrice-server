import {listingCount,modelQuery,privateQuery,searchableQuery,sizedQuery,type Match} from './live.ts'
import {equivalentCaption,equivalentProduct} from './merchandise.ts'
import {checkCooldown,waitForEnuri} from './public-access.ts'

const origin='https://price.enuri.com'
type Obj=Record<string,unknown>
function object(value:unknown):Obj{
 return value&&typeof value==='object'&&!Array.isArray(value)?value as Obj:{}
}
const list=(a:unknown)=>Array.isArray(a)?a.map(object):[]
const string=(s:unknown)=>typeof s==='string'?s.trim():''
const money=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<=99999999
const option=(s:unknown)=>Number(string(s).match(/^([1-9]\d{0,3})\s*(?:개입|개|봉지|봉|팩|병|캔|통|대|포)$/)?.[1])||0
// Read the product data rendered into the public page. Do not execute scripts,
// request private endpoints or combine unrelated products on the page.
function page(html:string){
 let data=''
 if(html.length>4500000)return ''
 for(const part of html.matchAll(/self\.__next_f\.push\(\[1,("(?:\\.|[^"\\])*")\]\)/g)){
   try{data+=JSON.parse(part[1])}catch{return ''}
 }
 return data
}
function field(source:string,key:string):unknown{
 const target='"'+key+'":'
 const at=source.indexOf(target)
 if(at<0)return
 const start=at+target.length
 if(!'{['.includes(source[start]))return
 let depth=0,inString=false
 for(let i=start;i<source.length;i++){
   const c=source[i]
   if(inString&&c==='\\'){i++;continue}
   if(c==='"')inString=!inString
   if(inString)continue
   if(c==='['||c==='{')depth++
   if((c===']'||c==='}')&&--depth===0){
     try{return JSON.parse(source.slice(start,i+1))}catch{return}
   }
 }
}
const normalized=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[\s·,()[\]]/g,'')
// Catalog titles sometimes repeat a manufacturer, or add the package form.
function identity(text:string){
 return normalized(text)
   .replace(/^(니베아|바세린|농심|오뚜기|빙그레|롯데칠성음료|코카콜라제로|코카콜라|오리온|포카칩|삼양식품|유한락스|깨끗한나라)\1/,'$1')
   .replace(/^니베아립케어4\.8g_(에센셜케어|모이스[춰처]케어|체리샤인|스트로베리샤인|피치샤인)$/,(_,variant)=>'니베아립케어'+variant+'4.8g')
   .replace(/^니베아(?:립밤|립케어)?에센셜(?:케어)?4\.8g$/,'니베아립케어에센셜케어4.8g')
   .replace(/^니베아(?:립밤|립케어)?모이스[춰처](?:케어)?4\.8g$/,'니베아립케어모이스춰케어4.8g')
   .replace(/^바세린(?:립밤)?립테라피(?:립밤)?(오리지널|로지립스)(?:케어)?스틱(?:케어)?4\.8g$/,(_,variant)=>'바세린립테라피스틱'+variant+'4.8g')
   .replace(/^바세린립테라피스틱로지4\.8g$/,'바세린립테라피스틱로지립스4.8g')
   .replace(/^바세린(?:립밤)?립테라피(?:립밤)?(오리지널|로지립스)(?:립밤)?7g(?:립밤)?(?:멀티밤)?$/,(_,variant)=>'바세린립테라피'+variant+'7g')
   .replace(/^바세린립테라피립밤7g로지립스$/,'바세린립테라피로지립스7g')
   .replace(/^(?:한국코카콜라|코카콜라음료)코카콜라/,'코카콜라')
   .replace(/^켈로그프링글스/,'프링글스').replace(/^광동제약제주삼다수/,'제주삼다수')
   .replace(/^오리온포카칩/,'포카칩').replace(/^유한양행유한락스/,'유한락스')
   .replace(/^(프링글스|포카칩)오리지날/,'$1오리지널')
   .replace(/^프링글스오리지널과자(?=\d)/,'프링글스오리지널')
   .replace(/^롯데칠성음료(칠성사이다|펩시)/,'$1').replace(/^빙그레바나나맛우유/,'바나나맛우유')
   .replace(/^농심(신라면|새우깡|안성탕면|짜파게티|너구리)/,'$1')
   .replace(/^(신라면|새우깡)(?:농심)?\1/,'$1')
   .replace(/^(새우깡\d+(?:\.\d+)?g)농심$/,'$1')
   .replace(/^(코카콜라제로|칠성사이다|펩시제로)캔/,'$1')
   .replace(/^(신라면|안성탕면|짜파게티)(?:봉지라면|봉지)/,'$1')
}
function sameIdentity(q:string,name:string){
 return identity(q)===identity(name)||equivalentProduct(q,name)
}
function matches(q:string,name:string,count:number){
 return sameIdentity(q,name)&&listingCount(q,q+' '+count+'개')===count
}
function models(html:string){
 const data=object(field(page(html),'initProductList'))
 return list(data.items).filter(p=>p.type==='model'&&!p.isSoldOut&&!p.isRental&&!p.isAd&&!p.isOverseas)
}
function available(item:Obj){
 return !item.isSoldOut&&!item.isRental&&!item.isAd&&!item.isOverseas&&
  (item.mallCount===undefined||money(item.mallCount)&&item.mallCount>0)&&
  (item.price===undefined||money(item.price)&&item.price>0)
}
// A colour or capacity identifies a variant, never the pack count. The seller
// row must provide an independent quantity for a non-count catalog option.
function variantTitle(name:string,value:string){
 return [name.trim(),value.trim()].filter(Boolean).join(' ').replace(/\s+/g,' ')
}
function sameVariant(q:string,name:string,value:string,count:number){
 if(option(value))return option(value)===count&&matches(q,name,count)
 return count===1&&(modelQuery(q)||!!value&&sizedQuery(q))&&!/(병행수입|비공식|벌크|전시|택\d|외\s*\d|렌탈)/.test(value)&&
    matches(q,variantTitle(name,value),count)
}
function catalogOption(p:Obj,count:number,q=string(p.name)){
 const options=list(p.purchaseOptions)
 for(const variant of options){
   const id=string(variant.modelId)
   if(sameVariant(q,string(p.name),string(variant.optionName),count)&&/^\d{4,12}$/.test(id)&&variant.link==='/catalog/'+id&&
      variant.productId==='G:'+id&&available(variant))return id
 }
 // The default model must not override a sold-out or invalid option.
 const id=string(p.id)
 if(!options.length&&available(p)&&sameVariant(q,string(p.name),string(p.condiName),count)&&/^\d{4,12}$/.test(id)&&
   p.link==='/catalog/'+id&&(!p.productId||p.productId==='G:'+id))return id
 return ''
}
export function catalogId(html:string,q:string,count:number){
 for(const p of models(html)){
   const id=catalogOption(p,count,q)
   if(id)return id
 }
 return ''
}
function corroborates(title:string,q:string,count:number){
 if(/^(?:니베아|바세린)립/.test(identity(q))){
   title=title.replace(/\s*(?:\/\s*)?평일\s*\d{1,2}:\d{2}까지\s*주문\s*시\s*$/,'')
   if(/^바세린립테라피(?:오리지널|로지립스)7g$/.test(identity(q)))title=title.replace(/\s*\/\s*미니자\s*립케어$/,'')
 }
 if(!title||title.length>160||/[+~\/]|옵션|선택|증정|기획|모음|이상구매|품절|박스|세트|개당|쿠폰|한정|골라|랜덤|외\s*\d+종/i.test(title))return false
 const cleaned=title.replace(/^\[오늘출발\]\s*/,'').replace(/봉지라면/g,'')
   .replace(/낱개\s*1개/,'1개').replace(/\s*면요리 국물 캠핑$/,'').trim()
 // A count may be missing from a row only if the selected catalog option
 // independently proves it. Different sizes, flavors and counts never inherit it.
 if(sameIdentity(q,cleaned))return true
 const packs=[...cleaned.matchAll(/(?:[x×*]\s*)?(\d+)\s*(?:개입|개|입|봉지|봉|병|캔|팩|포|통)(?![가-힣])|[x×*]\s*(\d+)(?![\da-z가-힣])/gi)]
 if(packs.length!==1||Number(packs[0][1]||packs[0][2])!==count)return false
 return sameIdentity(q,cleaned.replace(packs[0][0],''))
}

export function marketRows(html:string,id:string,q:string,count:number,now=Date.now()):Match[]{
 if(!/^\d{4,12}$/.test(id))return []
 const data=page(html)
 const blocks=data.split('"mutations":[],"queries":')
 const results=new Map<string,Obj>()
 for(const section of blocks.slice(1,32)){
  for(const query of list(field('"queries":'+section,'queries'))){
   const key=query.queryKey
   const state=object(query.state)
   if(!Array.isArray(key)||key[0]!=='catalog'||key[2]!==id||state.status!=='success')continue
   if(key[1]==='priceComparison'&&key.slice(3).includes(true))continue
   results.set(key[1],state)
  }
 }
 const detail=object(object(results.get('overview')?.data).initCatalogSummaryInfo)
 const info=object(detail.catalogInfo)
 const priceQuery=results.get('priceComparison')
 const checkedAt=Number(priceQuery?.dataUpdatedAt)
 if(info.catalogNo!==id||info.saleStatus!=='SALE'||!sameVariant(q,string(info.catalogName),string(info.catalogOptionName),count)||
   !Number.isSafeInteger(checkedAt)||checkedAt>now+300000||now-checkedAt>86400000)return []
 const selected=object(results.get('purchaseOption')?.data)
 if(selected.selectedValue&&selected.selectedValue!==id)return []
 const smart=list(object(results.get('priceFilter')?.data).shopList).some(e=>e.shopName==='스마트스토어')
 const rows=list(object(object(priceQuery?.data).data).priceList)
 const out:Match[]=[]
 for(const r of rows){
   const title=equivalentCaption(q,string(r.productName).replace(/^\[오늘출발\]\s*/,'').replace(/(\d+)대$/,'$1개'))
   if(r.isAd||r.isOverseas||r.isSoldOut||r.isCardDiscount||r.isCouponDiscount||r.isMembershipOnly||
      r.minOrderAmount||r.minOrderQuantity&&r.minOrderQuantity!==1||!money(r.price)||!r.price||
      (count>1&&listingCount(q,title)!==count)||!corroborates(title,q,count)||
      !option(info.catalogOptionName)&&listingCount(q,title)!==count)continue
   const rawFee=r.deliveryPrice, marker=string(r.deliveryText).replace(/\s/g,'')
   const fee=money(rawFee)&&!r.isDeliveryCash&&!r.isConditionalDelivery&&!r.isRegionalDelivery&&
     (rawFee?marker===rawFee+'원'||marker===rawFee.toLocaleString('en-US')+'원':['무료배송','무료','0원'].includes(marker))?rawFee:null
   const shop=string(r.shopName)
   if(!shop||shop.length>40||/[<>]/.test(shop))continue
   // An N Pay badge alone is not evidence of a Smart Store listing.
   const naver=r.shopType==='4'&&smart&&/^https:\/\/shop-phinf\.pstatic\.net\//.test(string(r.imageUrl))
   if(r.shopType==='4'&&!naver)continue
   out.push({seller:naver?'네이버쇼핑':shop,provider:'에누리',title:q+' '+count+'개',
     evidence:{...(r.isSoldOut===false?{stock:'판매 옵션 품절 아님'}:{}),
       ...(r.minOrderQuantity===1?{order:'최소 주문 1'}:{}),...(fee!==null?{shipping:'판매처 배송비와 금액 일치'}:{})},
     amount:r.price,quantity:count,shipping:fee,checkedAt,url:origin+'/catalog/'+id,
     note:naver?'스마트스토어 · '+shop:undefined})
 }
 return out
}

// Reuse product IDs, never cached prices. Every read verifies the selected
// option on its detail page. Search is limited to one page and one detail.
const known=new Map<string,string>([
 ['신라면120g:1','686917'],
 ['오뚜기진라면매운맛120g:1','2083311'],
 ['니베아립케어에센셜케어4.8g:1','130083869'],
 ['니베아립케어모이스춰케어4.8g:1','37390352'],
 ['니베아립케어체리샤인4.8g:1','11136430'],
 ['니베아립케어스트로베리샤인4.8g:1','58381054'],
 ['니베아립케어피치샤인4.8g:1','37727712'],
 ['바세린립테라피스틱오리지널4.8g:1','32925766'],
 ['바세린립테라피스틱로지립스4.8g:1','39264027'],
 ['바세린립테라피오리지널7g:1','29815014'],
 ['바세린립테라피로지립스7g:1','118017419']
])
function remember(key:string,id:string){
 if(!known.has(key)&&known.size>=120)known.delete(known.keys().next().value!)
 known.set(key,id)
}
// Suggestions are for visual matching and user confirmation only. Pair the
// thumbnail with its exact variant. Never use a third-party shop image or
// the displayed search price as proof of stock or quantity.
export function marketSuggestions(html:string,q:string):{title:string;image:string}[]{
 if(privateQuery(q)||q.length>70)return []
 const out:{title:string;image:string}[]=[]
 const words=q.trim().split(/\s+/).map(normalized).filter(Boolean)
 if(!words.length)return []
 for(const p of models(html)){
   const name=string(p.name),category=object(p.category)
   const path=Array.isArray(category.fullPath)?category.fullPath.map(string).join(' '):''
   const id=string(p.id),thumb=object(p.thumbnail)
   if(!name||!available(p)||!string(thumb.altText)||normalized(string(thumb.altText))!==normalized(name))continue
   const options=list(p.purchaseOptions)
   let chosen=options.find(v=>v.modelId===id&&string(v.optionName)===string(p.condiName))
   if(options.length&&!chosen)continue
   const value=string(p.condiName)
   const split=option(value)>1
   let target=id
   if(split){
     // The family hero is a pack. Only a separately identified single with
     // its own picture can illustrate the single-unit search. No price copy.
     if(!chosen||chosen.thumbnail!==thumb.imageUrl||!sizedQuery(q)||!sameIdentity(q,name)||
        p.link!=='/catalog/'+id||p.productId!=='G:'+id)continue
     const single=options.filter(v=>option(string(v.optionName))===1)
     if(single.length!==1||single[0].modelId===id)continue
     chosen=single[0]
     target=string(chosen.modelId)
     if(!target||options.some(v=>v!==chosen&&(v.thumbnail===chosen?.thumbnail||v.modelId===target)))continue
   }
   const title=split?q:variantTitle(name,option(value)?'':value)
   const index=normalized(title+' '+string(category.categoryName)+' '+path)
   if(!words.every(w=>index.includes(w))||!searchableQuery(title)||catalogOption(p,1,title)!==target||!id)continue
   const image=string(split?chosen?.thumbnail:thumb.imageUrl)
   if(!/^https:\/\/img\.danuri\.io\/catalog-image\/\d{3}\/\d{3}\/\d{3}\/[a-f0-9]{32}\.(?:jpe?g|png|webp)$/i.test(image)||
      chosen&&chosen.thumbnail!==image||out.some(x=>x.image===image||x.title===title))continue
   out.push({title,image})
   if(!split)remember(identity(title)+':1',target)
   if(out.length>=12)break
 }
 return out
}
let nextRequest=0
async function fetchPage(url:string,text:(url:string)=>Promise<string>){
 // A provider refusal is not a queue overflow. Let the caller report the
 // actual last response, without occupying another one-second search slot.
 checkCooldown('price.enuri.com')
 const now=Date.now(), delay=Math.max(0,nextRequest-now)
 if(delay>4000)throw Error('429')
 nextRequest=now+delay+1050
 if(delay)await waitForEnuri(delay)
 return text(url)
}
// Prices always come from a separate, verified detail page.
// Only one scan's single and bundle tasks may share the discovery page.
// Coalesce before reserving a rate-limit slot, including failed requests.
export type MarketSearch = Map<string,Promise<string>>
function searchPage(q:string,text:(url:string)=>Promise<string>,pending?:MarketSearch){
 const url=origin+'/search?keyword='+encodeURIComponent(q)
 const cached=pending?.get(url)
 if(cached)return cached
 const page=fetchPage(url,text)
 pending?.set(url,page)
 return page
}
// Search once when the package shows a name but not its size. Return
// choices only. The selected model's detail page still has to prove its
// identity, stock and current price during the price lookup.
export async function discoverSizes(raw:string,text:(url:string)=>Promise<string>):Promise<{name:string;size:string}[]>{
 const name=raw.normalize('NFKC').trim().replace(/\s+/g,' ')
 if(privateQuery(raw)||privateQuery(name)||name.length>60||!/[가-힣a-z]{2}/i.test(name)||
    !/^[가-힣a-z0-9 &%().·-]+$/i.test(name)||/(?:\d[ .-]?){6}|연락처|주문번호|승인번호|할인|증정|기획|혼합|세트|묶음|랜덤|선택|박스|개입|단품|낱개/.test(name)||
    /\d\s*(?:ml|mg|kg|g|l|cc|리터|그램|매|장|롤|개|입|봉|팩|병|캔|통|포|원)|[x×*]\s*\d/i.test(name))return []
 const html=await fetchPage(origin+'/search?keyword='+encodeURIComponent(name),text)
 const found=new Map<string,{name:string;size:string}>()
 for(const item of models(html)){
   const title=string(item.name).normalize('NFKC')
   const parts=title.match(/^(.+?)\s*[\[(]?(\d{1,5}(?:\.\d{1,3})?)\s*(ml|mg|kg|g|l|cc|매|장|롤)[\])]?\s*$/i)
   if(!parts||identity(parts[1])!==identity(name))continue
   const size=parts[2]+(parts[3].toLowerCase()==='l'?'L':parts[3].toLowerCase())
   const q=name+' '+size
   if(found.has(size)||!sizedQuery(title)||!matches(q,title,1))continue
   const id=catalogOption(item,1)
   if(!id)continue
   remember(identity(q)+':1',id)
   found.set(size,{name,size})
 }
 return [...found.values()]
}
export async function market(q:string,text:(url:string)=>Promise<string>,partial:()=>void,count:number,pending?:MarketSearch):Promise<Match[]>{
 if(!searchableQuery(q)||!matches(q,q,count))return []
 const key=identity(q)+':'+count
 let id=known.get(key)
 if(!id){
   const html=await searchPage(q,text,pending)
   id=catalogId(html,q,count)
   if(!id){if(!html.includes('에누리'))partial();return []}
 }
 const result=marketRows(await fetchPage(origin+'/catalog/'+id,text),id,q,count)
 if(!result.length)known.delete(key)
 else remember(key,id)
 return result
}


// Group options are navigation hints, never quoted prices. The detail page
// must independently identify the same product, size and count.
export async function marketBundles(q:string,text:(url:string)=>Promise<string>,partial:()=>void,pending?:MarketSearch):Promise<Match[]>{
 if(!searchableQuery(q)||!matches(q,q,1))return []
 let id='',count=0,lowest=Infinity
 if(identity(q)==='신라면120g'){
  id='686911';count=20
 }else{
  const search=await searchPage(q,text,pending)
  for(const item of models(search)){
   if(!matches(q,string(item.name),1))continue
   for(const row of list(item.purchaseOptions)){
    const n=option(row.optionName)
    if(n<2||!available(row)||!money(row.price)||!row.price||row.price/n>=lowest)continue
    const target=catalogOption(item,n)
    if(!target||target!==string(row.modelId))continue
    id=target;count=n;lowest=row.price/n
   }
  }
  if(!id){if(!search.includes('에누리'))partial();return []}
 }
 const html=await fetchPage(origin+'/catalog/'+id,text)
 const rows=marketRows(html,id,q,count)
 if(rows.length)remember(identity(q)+':'+count,id)
 else if(!html.includes('에누리'))partial()
 return rows
}
