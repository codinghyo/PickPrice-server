import {purchaseOrder} from './checkout.ts'
import {bookstore} from './books.ts'
import {blockedByPolicy} from './public-access.ts'
import {bookCode,isISBN,lipPattern} from './special.ts'
import {olive} from './olive.ts'
import {alertMatches,watchable} from './alerts.ts'
import {priorNaver} from './naverSingle.ts'
import {naver,naverBundles} from './naver.ts'
import {bulk} from './bulk.ts'
import {conditionalPack,ramenUnit} from './ramen.ts'
import {currentQuote,distinctPacks} from './value.ts'
import {eleven} from './eleven.ts'
import {lotteOn,mart,martPacks,regionalNoodles} from './mart.ts'
import {convenience} from './convenience.ts'
import {coupang,selectedOffer} from './coupang.ts'
import {market,type MarketSearch} from './market.ts'
import {pantry} from './pantry.ts'
import {hanip} from './hanip.ts'
import {privateQuery,requested,sellerKey,listingCount,searchableQuery,sizedQuery,tenItems,tenPrice,accepted,type Match,type Prices,type SourceState,type PrimaryShop,type GapCode,type PriceGaps} from './live.ts'

type IO={
 text:(url:string)=>Promise<string>
 json:(url:string,body?:Record<string,unknown>)=>Promise<unknown>
 extra?:Record<string,(q:string,partial:()=>void)=>Promise<Match[]>>
 listing?:string
 personal?:boolean
 includeBundles?:boolean
 watchOnly?:boolean
}
// A recognised catalogue item can have no equivalent text search result.
// Retry only an explicit, short-lived gateway failure on this single GET.
// Never retry rate limits, blocked responses, mismatches or stale prices.
async function readDetail(url:string,read:IO['text']){
 const started=Date.now()
 try{return await read(url)}
 catch(error){
   if(!(error instanceof Error)||!/^50[234]$/.test(error.message)||Date.now()-started>=1800)throw error
   await new Promise(resolve=>setTimeout(resolve,320))
   return read(url)
 }
}
export async function lookupPrices(raw:string,io:IO,orderCount?:number):Promise<Prices>{
 const {name:q,count:specified}=requested(raw)
 const count=orderCount??specified
 const watchOnly=io.watchOnly===true
 const suffix=raw.normalize('NFKC').trim().replace(/\s+/g,' ')!==q
 if((privateQuery(raw)||privateQuery(q))&&!isISBN(raw)||!Number.isSafeInteger(count)||count<1||count>9999||suffix&&specified!==count||
    watchOnly&&(count!==1||!watchable(q)))
  return {matches:[],sources:[],at:Date.now()}
 const isbn=bookCode(q)
 if(isbn){
   const result:Prices={matches:[],sources:[],at:Date.now()}
   if(watchOnly||count!==1||io.personal===false)return result
   const shops=['예스24','알라딘'] as const
   const data=await Promise.allSettled(shops.map(shop=>bookstore(isbn,shop,io.text)))
   for(const [i,entry] of data.entries()){
     const row=entry.status==='fulfilled'?entry.value[0]:undefined
     result.sources.push({name:shops[i],count:row?1:0,state:entry.status==='rejected'?
       (blockedByPolicy(entry.reason)?'restricted':'error'):row?'ok':'empty'})
     if(!row)continue
     if(accepted(row))result.matches.push(row)
   }
   result.matches.sort((a,b)=>a.amount-b.amount)
   result.at=Date.now()
   return result
 }
 const pages=new Map<string,Promise<string>>()
 const marketSearch:MarketSearch=new Map()
 let naverIssue:Prices['naverIssue']
 let yesterday:Match|undefined
 let priorCoupang:Match|undefined
 const observations=new Map<string,Set<GapCode>>()
 function observe(source:string,code:GapCode){
   if(watchOnly)return
   if(!observations.has(source))observations.set(source,new Set())
   observations.get(source)!.add(code)
 }
 const goodBuy={
   report:(code:GapCode)=>observe('굿Buy',code),
   previous:watchOnly||count!==1?undefined:(row:Match)=>{
     if(listingCount(q,row.title)!==1||accepted(row)||row.reason!=='이전 확인가')return
     if(!priorCoupang||row.checkedAt>priorCoupang.checkedAt||
        row.checkedAt===priorCoupang.checkedAt&&row.amount<priorCoupang.amount)priorCoupang=row
   }
 }
 const failure=(e:unknown):GapCode=>/\b429\b/.test(String(e))?'limit':/\b403\b/.test(String(e))?'blocked':'unavailable'
 const reader=io.text
 io={...io,text:url=>{
   const known=pages.get(url)
   if(known)return known
   const page=Promise.resolve().then(()=>io.listing&&url==='https://goodbuy.im/product/'+io.listing&&!watchOnly?readDetail(url,reader):reader(url)).catch(e=>{
     // Detail and option lookups can catch errors internally. Retain only
     // a public source label and a fixed code, never URLs or exception text.
     if(url.startsWith('https://goodbuy.im/'))observe('굿Buy',failure(e))
     if(url.startsWith('https://baradur.app/'))observe('바라두르',failure(e))
     if(url.startsWith('https://20percent.co.kr/'))observe('20PERCENT',failure(e))
     throw e
   })
   if(pages.size<18)pages.set(url,page)
   return page
 }}
 const jobs:Promise<{result:Match[];status?:SourceState}>[]=[]
 function source(name:string,load:(signal:()=>void,partial:()=>void)=>Promise<Match[]>){
  let active=false,degraded=false
  jobs.push(load(()=>{active=true},()=>{degraded=true}).then(result=>({
    result,status:active||result.length?{name,state:degraded?'partial' as const:result.length?'ok' as const:'empty' as const,count:result.length}:undefined
  })).catch(e=>{
    if(blockedByPolicy(e))return {result:[],status:{name,state:'restricted' as const,count:0}}
    const code=failure(e)
    observe(name,code)
    return {result:[],status:{name,state:code==='limit'?'limit' as const:'error' as const,count:0}}
  }))
 }
 if(io.personal!==false&&searchableQuery(q)){
   const load=(name:string,read:typeof market)=>source(name,async(start,partial)=>read(q,url=>{start();return io.text(url)},partial,count))
   load('에누리',(term,text,partial,n)=>market(term,text,partial,n,marketSearch))
   load('네이버쇼핑',(term,text,partial,n)=>naver(term,text,partial,n,code=>{naverIssue=code},
     watchOnly?undefined:row=>{yesterday=row},()=>observe('바라두르','bundle')))
   load('11번가',eleven)
   if(!watchOnly&&lipPattern.test(q))load('올리브영',olive)
   if(io.listing&&/^[1-9]\d{0,10}$/.test(io.listing)&&count===1){
     const id=io.listing
     source('쿠팡 · 굿Buy',async(start,partial)=>{
       start()
       // A photo is a search hint. Check the catalog for a cheaper match too.
       const [direct,alternatives]=await Promise.all([
         io.text('https://goodbuy.im/product/'+id).then(html=>selectedOffer(html,id,q,count,goodBuy)).catch(()=>{partial();return null}),
         coupang(q,io.text,partial,count,goodBuy).catch(()=>{partial();return []})
       ])
       return direct?[direct,...alternatives.filter(m=>m.url!==direct.url)]:alternatives
     })
   }else load('쿠팡 · 굿Buy',(term,text,partial,n)=>coupang(term,text,partial,n,goodBuy))
   if(!watchOnly){
     load('편의점',convenience)
     load('와캠핑',regionalNoodles)
     load('농심몰',mart)
     load('롯데ON',lotteOn)
   }
   source('쿠팡 · 20PERCENT',async(start,partial)=>pantry(q,url=>{start();return io.text(url)},partial,count))
 }
 // One interactive search, first three exact-size listings at most.
 if(!watchOnly&&io.personal!==false&&sizedQuery(q)){
  source('텐바이텐',async(start,partial)=>{
   start()
   const links=tenItems(await io.text('https://www.10x10.co.kr/search/renewal/index.asp?rect='+encodeURIComponent(q)),q,count)
   const pages=await Promise.allSettled(links.map(async url=>tenPrice(await io.text(url),q,url)))
   return pages.flatMap(p=>{
    if(p.status==='rejected'||!p.value){partial();return []}
    return [p.value]
   })
  })
 }
 // Hanip validates an individual device by model, options and inventory.
 if(count===1)source('한입',async start=>hanip(q,(path,body)=>{start();return io.json('https://hanip.net'+path,body)}))
 for(const [name,run] of Object.entries(io.extra||{}))source(name,async(start,partial)=>{start();return run(q,partial)})
 const searchPacks=!watchOnly&&!!io.includeBundles&&count===1&&io.personal!==false&&sizedQuery(q)
 let packPartial=false
 const conditional:Match[]=[]
 const partial=()=>{packPartial=true}
 const collect=async()=>{
   const out:Match[]=[]
   const loads=[martPacks(q,io.text,partial),bulk(q,io.text,partial,marketSearch,ramenUnit(q)?m=>conditional.push(m):undefined),naverBundles(q,io.text,partial)].map(async read=>{
     try{out.push(...await read)}catch{partial()}
   })
   let timer:ReturnType<typeof setTimeout>|undefined
   try{
     await Promise.race([Promise.all(loads),new Promise<void>(resolve=>{
       timer=setTimeout(()=>{partial();resolve()},9000)
     })])
   }finally{clearTimeout(timer)}
   return out.slice()
 }
 const [finished,allPacks]=await Promise.all([Promise.all(jobs),searchPacks?collect():[] as Match[]])
 if(searchPacks)for(const group of finished){
   if(group.status?.name==='Google 쇼핑')
    allPacks.push(...group.result.filter(m=>m.provider==='Google 쇼핑'&&m.quantity&&m.quantity>1&&accepted(m)))
 }
 const bundles=distinctPacks(q,allPacks)
 // Only identical merchandise and the requested quantity are comparable.
 // Neither surveys nor region-restricted lodging orders enter the ranking.
 const byCost=(a:Match,b:Match)=>purchaseOrder(a,b)||a.amount-b.amount||b.checkedAt-a.checkedAt
 const winners=new Map<string,Match>(), info=new Map<string,Match>()
 for(const {result,status} of finished)for(const row of result){
   if(row.quantity!==count)continue
   const model=status?.name==='한입'&&row.provider==='한입'
   if(!model&&listingCount(q,row.title)!==count)continue
   const seller=sellerKey(row.seller)
   if(!seller)continue
   if(row.channel==='survey'&&status?.name==='편의점'||
      row.channel==='regional'&&status?.name==='와캠핑'&&currentQuote(row)){
     if(!accepted({...row,channel:undefined,reason:undefined}))continue
     const prior=info.get(seller)
     if(!prior||prior.amount>row.amount)info.set(seller,row)
     continue
   }
   if(!accepted(row)||!currentQuote(row))continue
   const previous=winners.get(seller)
   if(!previous||byCost(row,previous)<0)
     winners.set(seller,row)
 }
 const matches=[...winners.values()].sort(byCost)
 // Watch refreshes use the same validated options as a full comparison,
 // but do not include price history or survey results.
 if(watchOnly){
   const at=Date.now()
   const picks=alertMatches(q,false,{matches,sources:[],at},at)
   return {matches:picks.map(m=>({...m,series:undefined,range:undefined})),at,sources:[]}
 }
 const references=[...info].filter(([key])=>!winners.has(key)).map(([,row])=>row).sort((a,b)=>a.amount-b.amount)
 if(conditional.length&&!bundles.some(m=>sellerKey(m.seller)==='쿠팡')){
   const pack=conditionalPack(q,conditional)
   if(pack)references.push(pack)
 }
 const sources:SourceState[]=[]
 for(const {result,status} of finished){
   if(!status)continue
   const count=result.filter(row=>matches.includes(row)||references.includes(row)).length
   sources.push({...status,count,state:!count&&status.state==='ok'?'empty':status.state})
 }
 const recent=io.personal===false||info.has('네이버쇼핑')?undefined:priorNaver(q,count,winners.get('네이버쇼핑'))
 const previous=recent||(!winners.has('네이버쇼핑')?yesterday:undefined)
 const gaps:PriceGaps={}
 if(naverIssue)observe('바라두르',naverIssue==='shipping'?'unverified':naverIssue)
 const order:GapCode[]=['stale','soldout','restricted','blocked','limit','unavailable','bundle','quantity','variant','unverified','missing']
 function gap(shop:PrimaryShop,source:string,code:GapCode){
   if(winners.has(shop))return
   const list=gaps[shop]??=[]
   if(!list.some(p=>p.source===source&&p.code===code))list.push({source,code})
 }
 for(const s of sources){
   const via=s.name==='네이버쇼핑'?'바라두르':s.name.replace(/^쿠팡 · /,'')
   const issue=order.find(code=>observations.get(via)?.has(code)||observations.get(s.name)?.has(code))||
     (s.state==='limit'?'limit':['error','partial'].includes(s.state)?'unavailable':'missing')
   if(['굿Buy','20PERCENT','에누리','Google 쇼핑'].includes(via))gap('쿠팡',via,issue)
   if(['바라두르','KorDataFeed','에누리','Google 쇼핑'].includes(via))gap('네이버쇼핑',via,issue)
 }
 if(count===1)for(const pack of bundles){
   const shop=sellerKey(pack.seller)
   if(shop==='쿠팡'||shop==='네이버쇼핑')gap(shop,pack.provider,'bundle')
 }
 return {matches,sources,at:Date.now(),...(Object.keys(gaps).length?{gaps}:{}),
   ...(naverIssue&&!winners.has('네이버쇼핑')?{naverIssue}:{}),...(previous?{previous}:{}),
   ...(priorCoupang&&!winners.has('쿠팡')?{priorCoupang}:{}),
   ...(searchPacks?{bundles,packPartial}:{}),...(references.length?{references}:{})}
}
