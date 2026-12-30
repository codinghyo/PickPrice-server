import {accepted,listingCount,privateQuery,searchableQuery,sellerKey,type Match,type Prices,type PrimaryShop,type GapCode} from './live.ts'
import {currentQuote,priceDays,type Point} from './value.ts'

export type BackgroundWatch={listing:string;title:string;url:string;target:number;below:boolean;checkedAt?:number}
export type Alert={q:string;wow:boolean;target:number;basis?:'item';previousTarget?:number;listing?:string;last?:number;checked?:number;shop?:string;
  attempt?:number;miss?:boolean;hit?:boolean;native?:BackgroundWatch;device?:boolean}
export type DayPrice={t:number;p:number}
export const alertKey:(q:string,legacyPlan?:boolean)=>string=q=>q.normalize('NFKC').toLowerCase().replace(/\s+/g,'')
export function watchable(q:string){
 return searchableQuery(q)&&listingCount(q,q+' 1개')===1&&!/성명|주문번호|진료|고객|개인통관|전화번호|일련번호|(?:\d[ -]?){9}/.test(q)
}
export function validAlert(v:unknown):v is Alert{
 if(!v||typeof v!=='object')return false
 const a=v as Alert
 return typeof a.q==='string'&&watchable(a.q)&&typeof a.wow==='boolean'&&Number.isSafeInteger(a.target)&&a.target>0&&a.target<=99999999&&
 (!a.listing||/^[1-9]\d{0,10}$/.test(a.listing))&&(!a.shop||typeof a.shop==='string')&&
 [a.last,a.attempt,a.checked].every(n=>n===undefined||Number.isSafeInteger(n)&&n>=0)
}
export function timeline(series:DayPrice[],window:number,now=Date.now()){
 const first=Math.floor((now+32400000)/86400000)-window+1
 const daily=new Map<number,DayPrice>()
 for(const row of series.slice(-180)){
   if(!row||!Number.isSafeInteger(row.t)||row.t>now+300000||!Number.isSafeInteger(row.p)||row.p<1||row.p>99999999)continue
   const day=Math.floor((row.t+32400000)/86400000)
   if(day<first)continue
   const old=daily.get(day)
   if(!old||old.p>row.p)daily.set(day,row)
 }
 const points=[...daily.values()].sort((a,b)=>a.t-b.t)
 if(!points.length)return
 const values=points.map(p=>p.p)
 const low=Math.min(...values),high=Math.max(...values)
 return {points,low,high,average:Math.round(values.reduce((a,b)=>a+b,0)/values.length)}
}
export function nativeOffer(m:Match|undefined,a:Alert,now=Date.now()):BackgroundWatch|undefined{
 if(!m||!currentQuote(m,now)||m.provider!=='굿Buy'||m.seller!=='쿠팡'||m.quantity!==1||!m.listing||!(/^[1-9]\d{0,10}$/).test(m.listing)||
   !/1(?:개|병|팩|봉|통|포|캔|대)$/.test(m.title)||listingCount(a.q,m.title)!==1||
   !/^https:\/\/www\.coupang\.com\/vp\/products\/[1-9]\d{3,14}\?vendorItemId=[1-9]\d{3,14}$/.test(m.url)||!accepted(m))return
 return {listing:m.listing,title:m.title,url:m.url,target:a.target,below:m.amount<=a.target,checkedAt:m.checkedAt}
}
function watchSource(m:Match){
 const name=sellerKey(m.seller)
 if(name==='11번가')return m.provider==='11번가'&&/^https:\/\/www\.11st\.co\.kr\/products\/\d+\?catalog_no=\d+$/.test(m.url)
 return name==='쿠팡'||name==='네이버쇼핑'
}
export function alertMatches(q:string,_legacyPlan:boolean,data:Prices,now=Date.now()){
 return data.matches.filter(m=>!m.channel&&m.quantity===1&&accepted(m)&&
   listingCount(q,m.title)===1&&watchSource(m)&&currentQuote(m,now))
}
export function monitor(a:Alert,data:Prices|undefined,now=Date.now()){
 const picks=data?alertMatches(a.q,a.wow,data,now):[]
 const next:Alert={...a,basis:'item',wow:false,attempt:now,miss:true}
 if(!picks.length)return next
 const best=picks.sort((a,b)=>a.amount-b.amount||b.checkedAt-a.checkedAt)[0]
 const native=nativeOffer(picks.find(m=>m.seller==='쿠팡'),a,now)
 if(native&&(!a.native||native.checkedAt!>=(a.native.checkedAt||0))){
   next.native=native
   next.listing=native.listing
 }
 const below=best.amount<=a.target
 return {...next,shop:sellerKey(best.seller),last:best.amount,checked:best.checkedAt,miss:false,
  hit:below&&(!a.last||a.last>a.target||!!a.hit)}
}
// An outage retains the last good state. Seeing the same price after a failed
// poll is not a new crossing, even after closing and reopening the app.
export function reachedTarget(previous:Alert,next:Alert){
 return !previous.hit&&!!next.hit&&!next.miss&&!!next.last&&next.last<=next.target
}

// Reuse the existing opt-in 30-day history and its profile deletion control.
// This timeline represents the lowest valid offer seen by the shopper each
// day. The provider's own history remains separate.
export type SeenTrend={key:string;days:Point[]}
export function readTrends(json:string|null,now=Date.now()):SeenTrend[]{
 try{
   const rows=JSON.parse(json||'[]')
   if(!Array.isArray(rows))return []
   return rows.slice(0,80).flatMap(row=>{
     if(!row||typeof row.key!=='string'||row.key.length>100||!Array.isArray(row.days))return []
     const days=priceDays(row.days,0,new Date(now)).filter(d=>d.amount<=99999999)
     return days.length?[{key:row.key,days}]:[]
   })
 }catch{return []}
}
export function trendPoints(rows:SeenTrend[],q:string){
 return (rows.find(row=>row.key===alertKey(q))?.days||[]).map(d=>({t:Date.parse(d.day+'T00:00:00+09:00'),p:d.amount}))
}
export function recordTrend(rows:SeenTrend[],q:string,data:Prices,now=Date.now()){
 if(!watchable(q))return rows
 const prices=data.matches.filter(m=>!m.channel&&m.quantity===1&&accepted(m)&&
   currentQuote(m,now)&&listingCount(q,m.title)===1).map(m=>m.amount)
 if(!prices.length)return rows
 const key=alertKey(q)
 const days=priceDays(rows.find(row=>row.key===key)?.days,Math.min(...prices),new Date(now))
 return [{key,days},...rows.filter(row=>row.key!==key)].slice(0,80)
}

// A price preset is a snapshot, not a moving target. Never lower a shopper's
// threshold silently when the source publishes another observation.
export function floorPreset(q:string,data:Prices|undefined,local:DayPrice[],now=Date.now()){
 if(!watchable(q))return
 const marks:{amount:number;source:string}[]=[]
 const seen=timeline(local,30,now)
 if(seen)marks.push({amount:seen.low,source:'이 기기에서 본 30일 단품 최저가'})
 for(const m of data?alertMatches(q,false,data,now):[]){
   const history=timeline(m.series||[],90,now)
   if(history)marks.push({amount:history.low,source:m.seller+' 최근 90일 기록'})
   else if(m.range&&Number.isSafeInteger(m.range.low)&&m.range.low>=1&&m.range.low<=m.amount&&m.range.low<=m.range.average)
     marks.push({amount:m.range.low,source:m.seller+' '+(m.range.period||'수집 기간')})
   marks.push({amount:m.amount,source:m.seller+' 현재 확인가'})
 }
 return marks.sort((a,b)=>a.amount-b.amount)[0]
}
// A provider may lack the exact option while an independent catalogue
// could not be queried. Report both without claiming the shop has no stock.
export function priceGap(data:Prices|undefined,count:number,shop:PrimaryShop){
 const gaps=data?.gaps?.[shop]||[]
 const own:GapCode[]=['stale','soldout','restricted','bundle','quantity','variant','unverified','missing']
 const transport:GapCode[]=['blocked','limit','unavailable']
 const first=(order:GapCode[])=>order.map(code=>gaps.find(g=>g.code===code)).find(Boolean)
 const evidence=first(own),failure=first(transport)
 const labels:Record<GapCode,string>={
   stale:'이전 가격만 확인',soldout:'품절로 표시됨',restricted:'구매 조건 있음',
   bundle:'묶음만 확인',quantity:count+'개 구매 여부 불명',variant:'다른 규격만 확인',
   unverified:'판매 조건 확인 불가',missing:'목록에서 못 찾음',
   blocked:'접근 제한 (403)',limit:'요청 한도 초과',unavailable:'연결 실패'
 }
 const issue=evidence||failure
 if(!issue)return
 const retry=failure&&failure.code!=='blocked'?' · 잠시 후 다시 조회':''
 const detail=failure
   ?(evidence&&evidence.source!==failure.source?evidence.source+' 기준 · ':'')+failure.source+(evidence?' '+labels[failure.code]:'')+retry
   :issue.source+' 기준'
 return {label:labels[issue.code],detail,transport:!!failure,
   failure:failure?failure.source+' '+labels[failure.code]+retry:undefined}
}
export function missingReason(data:Prices|undefined,count:number,shop:PrimaryShop='네이버쇼핑'){
 const gap=priceGap(data,count,shop)
 if(gap)return gap.label+' · '+gap.detail
 if(shop==='쿠팡')return '같은 상품 '+count+'개의 가격을 확인하지 못했어요.'
 const why=data?.naverIssue
 const reason={
  missing:'공개 판매 목록에 같은 상품이 없어요.',
  variant:'비슷한 상품은 있지만 모델이나 규격이 달라요.',
  quantity:count+'개로 살 수 있는 같은 옵션을 찾지 못했어요.',
  shipping:'현재 상품가를 확인하지 못했어요.',
  stale:'이전 가격만 있어서 현재 가격에서 제외했어요.',
  unverified:'현재 판매 여부나 옵션이 불확실해요.',
  unavailable:'가격 제공처에 연결하지 못했어요.'
 }
 if(why)return reason[why]
 return data?.sources.some(x=>['네이버쇼핑','에누리'].includes(x.name)&&['limit','partial','error'].includes(x.state))?
   '일부 조회처에 연결하지 못해 상품가를 확인하지 못했어요.':'같은 상품 '+count+'개의 가격을 확인하지 못했어요.'
}
export function restoreAlerts(json:string|null):Alert[]{
 try{
  const raw=JSON.parse(json||'[]')
  if(!Array.isArray(raw))return []
  const items=new Map<string,Alert>()
  for(const row of raw.filter(validAlert).slice(0,12)){
    const {q,target,listing,native:m}=row
    const current=row.basis==='item'
    // Old last/hit fields were computed on a different basis. Retain the
    // threshold but never display or compare an old observation as an item price.
    const item:Alert={q,target,listing,basis:'item',wow:false}
    if(current){
      if(row.last&&row.checked&&typeof row.shop==='string'&&['쿠팡','네이버쇼핑','11번가'].includes(row.shop)){
        item.shop=row.shop;item.last=row.last;item.checked=row.checked
        item.hit=row.hit===true&&row.last<=target
      }
      if(row.attempt)item.attempt=row.attempt
      if(row.miss)item.miss=true
      const alt=row.previousTarget
      if(alt&&Number.isSafeInteger(alt)&&alt>0&&alt<=99999999&&alt!==target)item.previousTarget=alt
    }
    if(m&&/^[1-9]\d{0,10}$/.test(m.listing)&&typeof m.title==='string'&&!privateQuery(m.title)&&listingCount(q,m.title)===1&&
      /^https:\/\/www\.coupang\.com\/vp\/products\/[1-9]\d{3,14}\?vendorItemId=[1-9]\d{3,14}$/.test(m.url)&&
      m.target===target&&typeof m.below==='boolean'){
      item.native={listing:m.listing,title:m.title,url:m.url,target,below:current&&m.below}
      if(current&&m.checkedAt&&Number.isSafeInteger(m.checkedAt)&&m.checkedAt>0)item.native.checkedAt=m.checkedAt
      item.device=row.device===true
    }else if(m||row.device)item.device=false
    // Legacy registrations were newest first. Prefer an opted-in Android
    // registration and keep the alternate value available in the editor.
    const key=alertKey(q),prior=items.get(key)
    if(!prior){items.set(key,item);continue}
    const keep=item.device&&!prior.device?item:prior
    const other=keep===item?prior:item
    if(other.target!==keep.target)keep.previousTarget=other.target
    items.set(key,keep)
  }
  return [...items.values()]
 }catch{return []}
}
