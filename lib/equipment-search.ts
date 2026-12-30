import {searchProbe} from './reach.ts'
import {equipmentCategory,equipmentMatches,equipmentSelection,verifiedModel,equipmentCondition,peripheralHint} from './equipment.ts'
import {equipmentCards,equipmentPhotoIndex,inspectEquipmentOffer} from './equipment-offer.ts'
import {equipmentPages,extraEquipmentPages,moreCategoryPages} from './equipment-directories.ts'
import {pendingCheck} from './check-queue.ts'
import {equipmentOption} from './equipment-results.ts'
import {matchesDetailPhoto} from './listing-photo.ts'
import {inspectionOrder,type ListingJob} from './inspection-order.ts'
import {equipmentExtra} from './equipment-extra.ts'
import {privateQuery,type Match} from './live.ts'
import {currentQuote} from './value.ts'

export type EquipmentCard={photoTarget?:string;choices?:string[];basePrice?:{amount:number;checkedAt:number};fixedUnit?:{amount:number;at:number};sameOption?:string;title:string;provider:string;url:string;checkedAt:number;examinedAt?:number;reason?:string;thumbnail?:string;specs?:{label:string;value:string}[]}
export type EquipmentData={cards:EquipmentCard[];previous:Match[]}
type Read=(url:string)=>Promise<string>
type Report=(source:string,reason:unknown)=>void
const base='https://goodbuy.im'
export const equipmentSources=['굿Buy','텐바이텐','20PERCENT']

// A list card is evidence of the title only. Never promote the price in a
// category tile, an instalment, or a rental payment to a purchase quote.
export async function searchEquipment(q:string,read:Read,report:Report,focus?:string){
 const cards=new Map<string,EquipmentCard>(),previous:Match[]=[],rows:Match[]=[]
 const hints=new Map<string,number>()
 const keep=(card:EquipmentCard,orderHint?:number)=>{
   if(card.title.length<=180&&!privateQuery(card.title)&&equipmentMatches(q,card.title)&&!cards.has(card.url)){
     cards.set(card.url,card)
     if(orderHint)hints.set(card.url,orderHint)
   }
 }
 const selected=focus?equipmentSelection(focus):[]
 if(focus&&!selected.length)return {rows,cards:[],previous,pending:[]}
 const deadline=Date.now()+8200
 const diagnose=(url:string,reason:string)=>{
   const card=cards.get(url)
   if(card){card.examinedAt=Date.now();card.reason=reason||undefined}
 }
 async function main(){
   if(focus&&!selected.some(v=>v.startsWith('굿Buy:')))return []
   const candidates=new Map<string,ListingJob>()
   const conflicts=new Set<string>()
   const photos=equipmentPhotoIndex()
   const label=equipmentCategory(q)||peripheralHint(q)
   const peripheral=label==='마우스'||label==='키보드'
   let blocked=false
   async function pages(urls:string[]){
     const replies=await Promise.allSettled(urls.map(async url=>{
       const html=await read(url)
       const products=equipmentCards(html,photos)
       if(!html.includes('/product/')&&!/검색\s*결과(가)?\s*(없|0)/.test(html))throw Error('format')
       return {url,html,products,at:Date.now()}
     }))
     const loaded:{url:string;html:string}[]=[]
     for(const page of replies){
       if(page.status==='rejected'){
         if(/401|403|429|limit|blocked|public-policy/.test(String(page.reason)))blocked=true
         report('굿Buy',page.reason);continue
       }
       loaded.push(page.value)
       for(const {id,name,orderHint} of page.value.products){
         if(focus&&!selected.includes('굿Buy:'+id))continue
         if(!/^[1-9]\d{0,10}$/.test(id)||name.length>180||privateQuery(name))continue
         const prior=candidates.get(id)
         if(prior&&prior.name!==name)conflicts.add(id)
         if(prior&&prior.orderHint!==orderHint)prior.orderHint=undefined
         if(!prior&&candidates.size<320)candidates.set(id,{id,name,at:page.value.at,orderHint})
       }
     }
     return loaded
   }
   const originalPages=equipmentPages(q)
   const first=await pages(originalPages)
   if(!blocked&&Date.now()<deadline){
     const count=focus?(selected.filter(id=>id.startsWith('굿Buy:')).every(id=>candidates.has(id.slice('굿Buy:'.length)))?12:0):
       [...candidates.values()].filter(item=>equipmentMatches(q,item.name)).length
     const extra=[...extraEquipmentPages(q,first),...moreCategoryPages(q,first,count)]
     if(!count&&first.length&&!extra.length){
       const words=originalPages.filter(x=>x.startsWith(base+'/search?q=')).map(x=>decodeURIComponent(x.split('?q=')[1]))
       const probe=searchProbe(q,words)
       if(probe)extra.push(base+'/search?q='+encodeURIComponent(probe))
     }
     if(extra.length)await pages(extra)
   }
   // No price or photo when two pages disagree on one listing.
   if(focus)for(const id of conflicts){
     const item=candidates.get(id)
     if(item)keep({title:item.name,provider:'굿Buy',url:base+'/product/'+id,checkedAt:item.at,reason:'목록 간 상품명·옵션 불일치'})
   }
   const priority=inspectionOrder([...candidates.values()].filter(({id,name})=>!conflicts.has(id)&&equipmentMatches(q,name)),peripheral)
   for(const {id,name,at,orderHint} of priority){
     const thumbnail=photos.get(id,name)
     keep({title:name,provider:'굿Buy',url:base+'/product/'+id,checkedAt:at,...(thumbnail?{thumbnail}:{})},orderHint)
   }
   if(!priority.length){report('굿Buy',Error('empty'));return []}
   // Extra detail work is bounded by both the shared deadline and two
   // workers. A targeted request still accepts at most four listing IDs.
   const budget=peripheral&&priority.some(p=>p.orderHint)?26:12
   const jobs=priority.slice(0,budget)
   const verified:Match[]=[]
   let stopped=blocked
   async function next(){
     while(!stopped&&Date.now()<deadline){
       const job=jobs.shift()
       if(!job)break
       const {id,name}=job,url=base+'/product/'+id
       try{
         const html=await read(url)
         const {offer,reason,specs}=inspectEquipmentOffer(html,id,name,Date.now(),true)
         const card=cards.get(url)
         if(card?.thumbnail&&(!matchesDetailPhoto(html,card.thumbnail)||
             /(?:불일치|복수 모델|선택 옵션과|옵션 선택 상태)/.test(reason||'')))delete card.thumbnail
         if(card&&!card.thumbnail&&(offer||reason)){
           const portrait=photos.ownPortrait(id,name,html,reason)
           if(portrait)card.thumbnail=portrait
         }
         if(card&&!card.thumbnail&&!/(?:불일치|복수 모델|선택 옵션과|옵션 선택 상태)/.test(reason||'')){
           const primary=photos.defaultPhoto(id,name,html)||photos.selectedPhoto(id,name,html)
           if(primary)card.thumbnail=primary
         }
         if(offer&&equipmentMatches(q,offer.title)){
           if(card){
             if(!card.thumbnail){
               const confirmed=photos.confirmed(id,name,html)
               if(confirmed)card.thumbnail=confirmed
             }
             if(specs?.length)card.specs=specs
           }
           verified.push(offer)
           diagnose(url,'')
         }else diagnose(url,reason||'상세 옵션 불일치')
       }catch(e){
         const error=e instanceof Error?e.name+' '+e.message:''
         const blocked=/401|403|429|limit|blocked|public-policy/.test(error)
         stopped=stopped||blocked||/timeout|abort/i.test(error)
         diagnose(url,blocked?'접근 제한':stopped?'응답 시간 초과':'상세 연결 실패')
         report('굿Buy',e)
       }
     }
   }
   await Promise.all([next(),next()])
   if(!verified.length)report('굿Buy',Error('unverified'))
   return verified
 }
 const [primary,others]=await Promise.all([main(),equipmentExtra(q,read,report,keep,focus?selected:undefined,diagnose,6)])
 for(const offer of [...primary,...others]){
   if(!offer||offer.quantity!==1||offer.channel||privateQuery(offer.title)||!equipmentMatches(q,offer.title))continue
   const detail=offer.provider==='굿Buy'?base+'/product/'+offer.listing:offer.url
   const condition=equipmentCondition(offer.title)
   if(condition){diagnose(detail,condition);continue}
   const fixed=offer.provider==='텐바이텐'?cards.get(detail)?.fixedUnit:undefined
   if(!verifiedModel(offer)&&!(fixed&&fixed.at===offer.checkedAt&&fixed.amount===offer.amount)){
     diagnose(detail,'모델 번호 미확인')
     continue
   }
   if(offer.reason==='이전 확인가'||!currentQuote(offer)){
     diagnose(detail,'이전 확인가')
     previous.push(offer)
   }else{
     diagnose(detail,'')
     rows.push(offer)
   }
 }
 const pending=focus?[]:[...cards.values()].flatMap(card=>{
   const id=equipmentOption(card)
   return !id||card.examinedAt||card.reason?[]:[pendingCheck(id,card.title,hints.get(card.url))]
 })
 return {rows,cards:[...cards.values()],previous,pending}
}
