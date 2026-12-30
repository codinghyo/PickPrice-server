import {warnedPartner} from './partner-warning.ts'
import {accepted} from './live.ts'
import {currentQuote} from './value.ts'
import {equipmentSelection} from './equipment.ts'
import {equipmentOption,offerOption} from './equipment-results.ts'
import {hasRange,priceBands,type PriceRange} from './price-filter.ts'
import type {TradeResults,TradeIssue} from './trade-search.ts'

// Scheduling metadata is deliberately separate from offers, history and
// catalogue cards. One slot per open 1,000 KRW interval, with the exact
// multiples in their own slots to preserve inclusive preset boundaries.
export type PendingCheck={id:string;title:string;slot?:number}
export function pendingCheck(id:string,title:string,total?:number):PendingCheck{
 if(!total||!Number.isSafeInteger(total)||total<1||total>9999999999)return {id,title}
 return {id,title,slot:2*Math.floor(total/1000)+(total%1000?1:0)}
}
function priority(item:PendingCheck,range:PriceRange){
 if(!hasRange(range))return 0
 const slot=item.slot
 if(!slot||!Number.isSafeInteger(slot)||slot<0)return 1
 const base=Math.floor(slot/2)*1000
 const low=base+(slot%2),high=base+(slot%2)*999
 const intervals=range.custom?[range.custom]:range.bands.map(i=>priceBands[i])
 return intervals.some(b=>b&&low<=(b.max??Infinity)&&high>=(b.min??0))?0:2
}
export function nextChecks(jobs:readonly PendingCheck[],range:PriceRange,preferred:(title:string)=>boolean=()=>true){
 const seen=new Set<string>()
 const ranked=jobs.flatMap(job=>{
   if(!job||typeof job.id!=='string'||typeof job.title!=='string'||!job.title||seen.has(job.id)||
      equipmentSelection(job.id).length!==1)return []
   seen.add(job.id)
   return [{job,rank:(preferred(job.title)?0:3)+priority(job,range)}]
 })
 return ranked.sort((a,b)=>a.rank-b.rank).slice(0,4).map(x=>x.job)
}
export function isolatedFailure(i:TradeIssue){
 return i.code==='unavailable'&&[404,410,500,502,503].includes(i.http??0)
}
export function prevented(issues:TradeIssue[]=[]){
 return new Set(issues.filter(i=>!(i.partial&&(i.code==='timeout'||isolatedFailure(i)))&&!['empty','unverified'].includes(i.code)).map(i=>i.source))
}
const keyFor=(url:string,provider:string)=>equipmentOption({url,provider})
// A continuation can fill in the original listing only. Keep every unrelated
// result, and reject changed options even if their external ID was reused.
export function mergeChecks(base:TradeResults,reply:TradeResults,jobs:readonly PendingCheck[],now:number):TradeResults{
 const listed=new Map(base.pending?.map(j=>[j.id,j.title]))
 const expected=new Map(jobs.filter(j=>listed.get(j.id)===j.title).map(j=>[j.id,j.title]))
 const details=new Map((reply.equipment?.cards||[]).map(c=>[equipmentOption(c),c]))
 const names=new Map((reply.candidates||[]).map(c=>[keyFor(c.url,c.source),c]))
 const acknowledged=new Set<string>()
 const issues=[...(base.issues||[])]
 for(const issue of reply.issues||[]){
   if(['empty','unverified'].includes(issue.code))continue
   const prev=issues.findIndex(i=>i.source===issue.source)
   // Continuations are part of the same search. Don't keep calling a
   // provider returning an isolated server error in every batch.
   if(prev>=0)issues[prev]=issue.partial&&isolatedFailure(issue)&&isolatedFailure(issues[prev])?
     {...issue,partial:false}:issue
   else issues.push(issue)
 }
 const blocked=prevented(issues)
 for(const provider of [...base.blocked,...reply.blocked])blocked.add(provider)
 const cards=base.equipment?.cards.map(c=>{
   const id=equipmentOption(c)
   if(!expected.has(id)||expected.get(id)!==c.title||c.examinedAt)return c
   const update=details.get(id)
   if(update?.title===c.title&&update.examinedAt){
     acknowledged.add(id)
     return update
   }
   if(blocked.has(c.provider))return c
   return {...c,examinedAt:now,reason:'선택 옵션 재확인 실패',thumbnail:undefined}
 })
 if(!base.equipment)for(const [id,title] of expected){
   const match=names.get(id)
   if(match?.name===title&&['굿Buy','텐바이텐'].includes(match.source))acknowledged.add(id)
 }
 const checked=(source:TradeResults['rows'][number])=>{
   const id=offerOption(source)
   if(!base.equipment&&source.provider==='텐바이텐'&&names.get(id)?.reason)return false
   return acknowledged.has(id)&&(!base.equipment&&source.provider==='굿Buy'||source.title===expected.get(id))&&
     !source.wholesale&&!!id
 }
 const cautions=new Set(cards?.filter(warnedPartner).map(c=>c.url))
 const rows=base.rows.filter(r=>!cautions.has(r.url))
 const priced=new Set<string>()
 for(const row of reply.rows){
   if(cautions.has(row.url)||!checked(row)||!accepted(row)||!currentQuote(row,now)||rows.some(r=>r.url===row.url||offerOption(r)===offerOption(row)))continue
   priced.add(offerOption(row))
   rows.push(row)
 }
 const candidates=base.candidates?.flatMap(c=>{
   const id=keyFor(c.url,c.source)
   if(!expected.has(id))return [c]
   if(priced.has(id))return []
   if(acknowledged.has(id)&&expected.get(id)===c.name&&names.get(id)?.source===c.source){
     const current=names.get(id)!
     if(current.reason==='department')return []
     return [current.reason?current:{...current,reason:'unverified'}]
   }
   return [{...c,reference:undefined,reason:blocked.has(c.source)?'unavailable':'option',thumbnail:undefined}]
 })
 const photos=[...(base.photos||[])]
 for(const p of reply.photos||[]){
   const provider=p.provider||'굿Buy'
   if(priced.has(provider+':'+p.id)&&!photos.some(x=>x.id===p.id&&x.provider===p.provider))photos.push(p)
 }
 const pending=base.pending?.filter(j=>!expected.has(j.id)||(!acknowledged.has(j.id)&&blocked.has(j.id.split(':')[0])))
 return {...base,rows,pending,issues,blocked:[...new Set([...base.blocked,...reply.blocked])],
   ...(cards&&base.equipment?{equipment:{cards,previous:[...base.equipment.previous,...(reply.equipment?.previous||[]).filter(checked)]}}:{}),
   ...(candidates?{candidates}:{}),...(photos.length?{photos}:{})}
}
