import {moreRetail,yesTerm} from './more-retail.ts'
import {aisleSearch,fruitQuery,foodRelation} from './aisle-search.ts'
import {equipmentSelection} from './equipment.ts'
import {isolatedFailure,pendingCheck} from './check-queue.ts'
import type {TradeCandidate} from './trade-search.ts'
import {candidateLink,directoryCandidates} from './reach.ts'
import {tradeSearch,normalizeTradeQuery,failure,type TradeIssue,type TradeResults} from './trade-search.ts'
import {productSeeds} from './product-search.ts'
import {footwearOptions,footwearQuery} from './footwear.ts'
import {logitechOptions} from './logitech.ts'
import {gmarketOptions} from './gmarket.ts'
import type {EquipmentCard} from './equipment-search.ts'
import {brandedOptions,directBrand} from './direct-brand.ts'
import {martPacks} from './mart.ts'
import {alternateMarket,sameAlternateOption} from './alternate-market.ts'
import {equipmentMatches,modelSearch,verifiedModel} from './equipment.ts'
import {accepted,privateQuery,type Match} from './live.ts'
import {currentQuote} from './value.ts'
import {validTerm} from './finder.ts'
import {coupangBundles} from './coupang.ts'
import {wholesaleResults} from './wholesale.ts'

// The initial retail lookup alone can request alternate sources. Keep
// subsequent option checks scoped to the already selected supplier IDs.
export async function expandedSearch(term:string,io:Parameters<typeof tradeSearch>[1],wholesale:boolean,focus?:string):Promise<TradeResults>{
 const q=normalizeTradeQuery(term)
 if(privateQuery(term)||!validTerm(q))return tradeSearch(term,io,wholesale,focus)
 if(wholesale)return wholesaleResults(await tradeSearch(term,{...io,supplierOnly:true},true,focus))
 const device=modelSearch(q)
 const seeds=device?[]:productSeeds(q,'retail')
 const wide=device||fruitQuery(q)||!seeds.length&&!aisleSearch(q)
 const selected=focus?equipmentSelection(focus):[]
 if(focus&&(!wide||device||!selected.length||selected.some(id=>!id.startsWith('굿Buy:')&&!id.startsWith('텐바이텐:'))||
    !selected.some(id=>id.startsWith('텐바이텐:'))))return tradeSearch(term,{...io,wide},false,focus)
 const goodIDs=selected.filter(id=>id.startsWith('굿Buy:')).join(',')
 const reviews=new Map<string,{candidate:TradeCandidate;orderHint?:number}>()
 const review=!wide||device?undefined:{
   ids:focus?new Set(selected):undefined,
   update(item:{url:string;title:string;thumbnail?:string;orderHint?:number},reason:string,choices?:string[],basePrice?:TradeCandidate['basePrice']){
     reviews.set(item.url,{candidate:{url:item.url,source:'텐바이텐',name:item.title,at:Date.now(),
       reason,choices,basePrice,thumbnail:reason==='mismatch'?undefined:item.thumbnail},orderHint:item.orderHint})
   }
 }
 const directory=directoryCandidates(q)
 const timedOut=new Set<string>(),detailFailed=new Set<string>()
 const started=Date.now()
 const issues=new Map<string,TradeIssue>()
 const sources=new Set<string>()
 const report=(source:string,error:unknown)=>{
   const issue=failure(source,error),prior=issues.get(source)
   const rank=['empty','unverified','format','unavailable','timeout','limit','blocked']
   if(!prior||rank.indexOf(issue.code)>rank.indexOf(prior.code))issues.set(source,issue)
 }
 // A directory can be slow while every detail and category is healthy.
 // A short deadline for optional probes never turns an outage into 'empty'.
 const reads=new Map<string,Promise<string>>()
 const read=(url:string)=>{
   const hit=reads.get(url)
   if(hit)return hit
   const remaining=Math.min(url.includes('/search')?2250:3950,11200-(Date.now()-started))
   if(remaining<=0)return Promise.reject(Error('timeout'))
   let timer:ReturnType<typeof setTimeout>
   const page=Promise.race([io.text(url),new Promise<string>((_,reject)=>{
     timer=setTimeout(()=>reject(Error('timeout')),remaining)
   })]).then(html=>{
     if(wide&&!focus)directory.observe(url,html)
     return html
   }).catch(error=>{
     const name=url.startsWith('https://goodbuy.im/')?'굿Buy':url.startsWith('https://www.10x10.co.kr/')?'텐바이텐':''
     if(name){
       if(url.includes('/product/')||url.includes('/shopping/'))detailFailed.add(name)
       else if(failure(name,error).code==='timeout')timedOut.add(name)
     }
     throw error
   }).finally(()=>clearTimeout(timer))
   reads.set(url,page)
   return page
 }
 const official=seeds.filter(name=>name.startsWith('농심 ')).slice(0,2)
 const catalog=Promise.all(official.map(async name=>{
   sources.add('농심몰')
   try{return await martPacks(name,read,()=>report('농심몰',Error('unavailable')),true)}
   catch(e){report('농심몰',e);return []}
 }))
 const independent:EquipmentCard[]=[]
 const collect=(c:EquipmentCard)=>independent.push(c)
 const options=device?Promise.all([brandedOptions,logitechOptions,gmarketOptions,footwearOptions].map(fn=>fn(q,read,report,collect))):[]
 const products:Promise<TradeResults>=focus&&!goodIDs?Promise.resolve({rows:[],blocked:[],sources:[]}):
   tradeSearch(term,{...io,text:read,wide},false,goodIDs||undefined)
 const extra=async(titles:string[],skip:string[]=[])=>{
   sources.add('텐바이텐')
   try{return await alternateMarket(q,read,report,titles,skip,review)}
   catch(e){report('텐바이텐',e);return []}
 }
 const related=device?undefined:extra(seeds)
 const gift=wide&&!device&&!focus&&yesTerm(q)
 if(gift)sources.add('예스24')
 const giftCandidates:TradeCandidate[]=[]
 const extraShop=gift?moreRetail(q,read,report,c=>{
   const relation=foodRelation(q,c.name)
   if(relation!=='outside'&&relation!=='tool'&&candidateLink(c)&&c.source==='예스24'&&(!c.thumbnail||c.thumbnail==='https://image.yes24.com/goods/'+c.url.split('/').at(-1)+'/L'))giftCandidates.push(c)
 }):[]
 const data=await products
 const cards=data.equipment?.cards||[]
 const accessible=!data.blocked.includes('텐바이텐')
 const alternatives=related||(accessible&&!footwearQuery(q)?extra(cards.filter(c=>c.provider==='굿Buy').map(c=>c.title),data.rows.map(c=>c.url)):[])
 const direct=async()=>{
   if(!seeds.length||seeds.length>3||data.blocked.includes('굿Buy'))return []
   try{return await coupangBundles(seeds[0],read,()=>report('굿Buy',Error('unverified')))}
   catch(e){report('굿Buy',e);return []}
 }
 const stores=device?directBrand(cards.filter(c=>c.provider==='굿Buy').map(c=>c.title),read,report):[]
 const [packs,other,similar,branded,variants,gifts]=await Promise.all([catalog,alternatives,direct(),stores,options,extraShop])
 for(const c of independent){
   if(!data.equipment||!equipmentMatches(q,c.title)||cards.some(v=>v.url===c.url))continue
   cards.push(c)
   if(c.checkedAt)sources.add(c.provider)
 }
 const add=(row:Match)=>{
   const relation=foodRelation(q,row.title)
   if(relation==='outside'||relation==='tool'||!accepted(row)||!currentQuote(row)||!row.quantity||row.channel||data.rows.some(d=>d.url===row.url))return false
   data.rows.push(row)
   return true
 }
 for(const row of [...branded,...variants.flat()]){
   if(equipmentMatches(q,row.title)&&add(row))sources.add(row.provider)
 }
 for(const row of similar)add(row)
 for(const row of packs.flat()){
   if(row.quantity&&add(row)&&row.thumbnail){
     const photos=data.photos??=[]
     photos.push({provider:'농심몰',id:row.productId,title:row.productName,quantity:row.quantity,src:row.thumbnail})
   }
 }
 for(const row of [...other,...gifts]){
   if(!device){
     if(add(row)&&row.thumbnail&&row.quantity&&(row.provider==='텐바이텐'||row.provider==='예스24')){
       const photos=data.photos??=[]
       photos.push({provider:row.provider,id:row.url.split(/[=/]/).at(-1)!,title:row.title,quantity:row.quantity,src:row.thumbnail})
     }
     continue
   }
   if(!data.equipment||!equipmentMatches(q,row.title)||!verifiedModel(row)||row.quantity!==1)continue
   const twins=cards.filter(c=>c.provider==='굿Buy'&&sameAlternateOption(c.title,row.title))
   // A non-unique association remains a standalone listing.
   const prior=cards.findIndex(c=>c.url===row.url)
   if((prior>=0&&cards[prior].title!==row.title)||!add(row))continue
   if(prior>=0){cards.splice(prior,1);data.pending=data.pending?.filter(j=>j.id!=='텐바이텐:'+row.url.split('=').at(-1))}
   cards.push({title:row.title,url:row.url,provider:row.provider,checkedAt:row.checkedAt,examinedAt:row.checkedAt,
     ...(row.thumbnail?{thumbnail:row.thumbnail}:{}),...(twins.length===1?{sameOption:twins[0].url}:{})})
 }
 if(wide&&!focus){
   directory.apply(data)
   // Preserve the individual merchant SKU, even when the primary directory
   // filled the display budget. These rows never carry a guessed amount.
   for(const c of giftCandidates){
     if(data.rows.some(row=>row.url===c.url)||data.candidates?.some(row=>row.url===c.url))continue
     ;(data.candidates??=[]).push(c)
   }
 }
 if(review&&focus){
   // The caller can narrow the search only to IDs recovered from live
   // listings. Never treat a supplied ID as a URL or trust its old title.
   data.candidates=[...data.candidates||[],...[...reviews.values()].map(v=>v.candidate)]
 }else if(review){
   const jobs=[]
   data.candidates=data.candidates?.filter(c=>reviews.get(c.url)?.candidate.reason!=='department')
   for(const c of data.candidates||[]){
     if(c.source!=='텐바이텐')continue
     const check=reviews.get(c.url)
     if(!check||check.candidate.name!==c.name)continue
     c.reason=check.candidate.reason||'unverified'
     if(check.candidate.choices)c.choices=check.candidate.choices
     if(check.candidate.basePrice)c.basePrice=check.candidate.basePrice
     if(c.reason==='mismatch')delete c.thumbnail
     if(c.reason==='unseen')jobs.push(pendingCheck('텐바이텐:'+c.url.split('=').at(-1),c.name,check.orderHint))
   }
   // Give both merchants an early chance, including when the first
   // merchant's primary directory was slow. Preserve in-store order.
   if(jobs.length){
     const prior=data.pending||[]
     data.pending=[]
     for(let i=0;i<Math.max(prior.length,jobs.length);i++){
       if(jobs[i])data.pending.push(jobs[i])
       if(prior[i])data.pending.push(prior[i])
     }
   }
 }
 data.sources=[...new Set([...data.sources,...sources])]
 const severity=['empty','unverified','format','unavailable','timeout','limit','blocked']
 for(const old of data.issues||[]){
   const prior=issues.get(old.source)
   if(!prior||severity.indexOf(old.code)>=severity.indexOf(prior.code)){
     const repeated=prior&&!['empty','unverified'].includes(prior.code)&&old.partial&&isolatedFailure(old)
     issues.set(old.source,repeated?{...old,partial:false}:old)
   }
 }
 const reported=[...issues.values()].filter(i=>{
   const priced=data.rows.some(r=>r.provider===i.source)
   const listed=cards.some(c=>c.provider===i.source)||data.candidates?.some(c=>c.source===i.source)
   // A failed secondary keyword must not stop checks of IDs already
   // present in a successful catalogue. Refusals always stop the supplier.
   if(i.code==='timeout'&&timedOut.has(i.source)&&!detailFailed.has(i.source)&&(priced||listed))i.partial=true
   return !(i.code==='empty'&&(priced||listed)||i.code==='unverified'&&priced)
 })
 if(reported.length)data.issues=reported
 else delete data.issues
 data.blocked=reported.filter(i=>!i.partial&&!['empty','unverified'].includes(i.code)).map(i=>i.source)
 return data
}
