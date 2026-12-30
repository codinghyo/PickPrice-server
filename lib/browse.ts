import {accepted,listingCount,privateQuery,type Prices,type Match} from './live.ts'
import {validTerm} from './finder.ts'
import {currentQuote} from './value.ts'
import {type DayPrice} from './alerts.ts'
import type {Deal,DealMode} from './deal-mode.ts'

// Seed just the searches. No prices or quantities are inferred from the category.
const aisles=[
 {label:'라면',also:['봉지라면','봉지면','라멘'],names:['농심 신라면 120g','오뚜기 진라면 매운맛 120g','오뚜기 열라면 120g','삼양 라면 120g','오뚜기 진라면 순한맛 120g']},
 {label:'생닭',also:['닭고기'],names:['닭가슴살','닭다리','닭날개','닭안심']},
 {label:'음료',also:['탄산음료','탄산'],names:['코카콜라 제로 355ml','칠성사이다 355ml','펩시콜라 355ml']},
 {label:'우유',also:[],names:['서울우유 1L','매일우유 오리지널 3.6% 900ml','빙그레 바나나맛우유 240ml']},
 {label:'과자',also:['스낵'],names:['농심 새우깡 90g','롯데 제크 300g','프링글스 오리지널 110g']},
 {label:'생수',also:['먹는샘물'],names:['제주 삼다수 500ml','아이시스 500ml','석수 무라벨 500ml']},
 {label:'콜라',also:[],names:['코카콜라 제로 355ml','펩시콜라 355ml','코카콜라 355ml']},
 {label:'두부',also:['tofu'],names:['부침용 두부','찌개용 두부','순두부','연두부']},
 {label:'주방세제',also:['주방용세제','설거지세제','식기세정제','dishsoap'],names:['주방세제 무향','주방세제 리필','젖병 주방세제']},
 {label:'세탁세제',also:['세탁용세제'],names:['액체 세탁세제','드럼 세탁세제','캡슐 세탁세제']},
 {label:'샴푸',also:['shampoo'],names:['약산성 샴푸','지성 샴푸','두피 샴푸']},
 {label:'커피',also:[],names:['캔커피','아메리카노','커피믹스','원두']},
 {label:'종이컵',also:[],names:['종이컵 180ml','종이컵 280ml','종이컵 380ml']}
]
export const condensed=(v:string)=>v.normalize('NFKC').toLowerCase().replace(/\s/g,'')
const aisle=(q:string)=>aisles.find(c=>[c.label,...c.also].includes(condensed(q)))
export function hints(q:string){
 const k=condensed(q)
 if(!k||k.length>55||k.length>1&&privateQuery(q))return []
 return [...new Set(aisle(q)?.names||aisles.flatMap(c=>[c.label,...c.names]).filter(x=>condensed(x).includes(k)&&condensed(x)!==k))].slice(0,5)
}
export function brandTerms(q:string){
 if(!validTerm(q))return []
 const items=aisle(q)?.names||hints(q)
 const list=items.filter(t=>/\d\s*(?:kg|g|ml|l)$/i.test(t))
 if(list.length)return list.slice(0,4)
 return /\d\s*(?:kg|g|ml|l|롤|매)$/i.test(q)?[q]:[]
}
export function bestEach(q:string,p:Prices|undefined,now:number){
 return p?.matches.filter(m=>!m.channel&&m.quantity===1&&currentQuote(m,now)&&accepted(m)&&listingCount(q,m.title)===1)
 .sort((a,b)=>a.amount-b.amount||b.checkedAt-a.checkedAt)[0]
}
export function bestPack(q:string,p:Prices|undefined,now:number){
 return p?.bundles?.filter(m=>!m.channel&&m.quantity&&m.quantity>1&&currentQuote(m,now)&&accepted(m)&&listingCount(q,m.title)===m.quantity)
 .sort((a,b)=>a.amount/a.quantity!-b.amount/b.quantity!||a.amount-b.amount)[0]
}
// The same detail page can expose several sizes, options or minimum orders.
// Keep the sale terms in the identity, and prices and timestamps out of it.
export const signature=(d:Deal)=>JSON.stringify([d.kind,d.seller,d.provider,d.url,condensed(d.title),d.quantity,
 d.minOrder??0,d.note??'',d.listing??'',d.grams??0,d.ml??0])

const price=(v:number)=>Number.isSafeInteger(v)&&v>0&&v<=99999999
const positive=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>0
const exact=(n:unknown,v:number)=>positive(n)&&Math.abs(n-v)<=1e-8*Math.max(1,v)
const label=(raw:unknown)=>typeof raw==='string'&&!!raw.trim()&&raw.length<=300&&!/[\x00-\x1f]/.test(raw)
function usable(d:Deal){
 if(!d||!label(d.title)||!label(d.seller)||!label(d.provider)||!accepted({...d,shipping:null} as Match)||
    'channel' in d&&d.channel||'asOf' in d&&d.asOf||d.checkedAt>8640000000000000||
    d.kind!=='wholesale'&&d.kind!==(d.quantity===1?'unknown':'bundle')||
    d.minOrder!==undefined&&(!Number.isSafeInteger(d.minOrder)||d.minOrder<1||d.minOrder>d.quantity)||
    d.note!==undefined&&!label(d.note)||
    d.listing!==undefined&&(typeof d.listing!=='string'||!/^[1-9]\d{0,10}$/.test(d.listing))||
    !exact(d.perPiece,d.amount/d.quantity)||d.grams!==undefined&&d.ml!==undefined)return false
 if(d.grams!==undefined||d.perKg!==undefined)return positive(d.grams)&&d.perL===undefined&&exact(d.perKg,1000*d.perPiece/d.grams)
 if(d.ml!==undefined||d.perL!==undefined)return positive(d.ml)&&exact(d.perL,1000*d.perPiece/d.ml)
 return true
}
export type Pinned={enabled:boolean;term:string;mode:DealMode;deal:Deal;points:DayPrice[];limit?:number;hit?:boolean;miss?:boolean;attempt:number}
export function pin(d:Deal,term:string,mode:DealMode,now=Date.now()):Pinned{
 const {series,...rest}=d
 // Never mix vendor-supplied chart points into the user's own price log.
 return {enabled:false,term,mode,deal:rest,points:[{t:d.checkedAt,p:d.amount}],attempt:now}
}
export function reprice(item:Pinned,rows:Deal[],now=Date.now()):Pinned{
 const key=signature(item.deal)
 const candidates=rows.filter(r=>usable(r)&&signature(r)===key&&currentQuote(r,now)&&r.checkedAt>=item.deal.checkedAt)
   .sort((a,b)=>b.checkedAt-a.checkedAt)
 const d=candidates[0]
 // No quote, or two contradictory prices stamped at the same instant.
 // Retain the last observation and its hit state so recovery cannot re-alert.
 if(!d||d.checkedAt===item.deal.checkedAt&&d.amount!==item.deal.amount||
    candidates.some(r=>r.checkedAt===d.checkedAt&&r.amount!==d.amount))return {...item,attempt:now,miss:true}
 const cutoff=now-90*86400000
 const points=item.points.filter(x=>x.t>=cutoff)
 const low=Math.min(item.deal.amount,...points.map(x=>x.p))
 const threshold=item.limit??low
 const previous=item.deal.amount
 const hit=item.enabled===true&&(d.amount===previous?!!item.hit:d.amount<=threshold&&(previous>threshold||(!item.limit&&d.amount<low)||item.hit===true))
 if(!points.length||points.at(-1)!.p!==d.amount||Math.floor((points.at(-1)!.t+32400000)/86400000)!==Math.floor((d.checkedAt+32400000)/86400000))points.push({t:d.checkedAt,p:d.amount})
 return {...item,attempt:now,miss:false,deal:{...item.deal,amount:d.amount,checkedAt:d.checkedAt,perPiece:d.perPiece,perKg:d.perKg,perL:d.perL},hit,points:points.slice(-90)}
}
export function restorePins(data:string|null):Pinned[]{
 try{
   const raw: Pinned[]=JSON.parse(data||'[]')
   if(!Array.isArray(raw))return []
   const seen=new Set<string>()
   return raw.filter(r=>{
     try{
       const d=r.deal
       if(!['retail','wholesale'].includes(r.mode)||typeof r.term!=='string'||!validTerm(r.term)||!usable(d)||
         r.mode==='retail'&&d.kind==='wholesale'||r.mode==='wholesale'&&d.kind==='unknown'||
         !Number.isSafeInteger(r.attempt)||r.attempt<1||r.attempt>8640000000000000||d.checkedAt>r.attempt+300000||
         r.enabled!==undefined&&typeof r.enabled!=='boolean'||r.hit!==undefined&&typeof r.hit!=='boolean'||r.miss!==undefined&&typeof r.miss!=='boolean'||
         r.hit&&r.limit!==undefined&&d.amount>r.limit||!Array.isArray(r.points)||
         !r.points.length||r.points.length>90||r.points.some((x,i)=>!price(x.p)||!Number.isSafeInteger(x.t)||x.t<=0||x.t>d.checkedAt||
           i>0&&x.t<=r.points[i-1].t)||
         r.points.at(-1)?.p!==d.amount||r.limit!==undefined&&!price(r.limit)||seen.has(signature(d)))return false
       seen.add(signature(d))
       return true
     }catch{return false}
   }).slice(0,12).map(r=>{
     // 0.30 imported external points with no provenance. Retain the last
     // known quote and any manually entered target, never infer consent.
     if(r.enabled===undefined)return {...r,enabled:false,hit:false,points:[{t:r.deal.checkedAt,p:r.deal.amount}]}
     return !r.enabled&&r.hit?{...r,hit:false}:r
   })
 }catch{return []}
}

export type Basis='perPiece'|'perKg'|'perL'|'amount'
export const basisName={perPiece:'개당',perKg:'1kg당',perL:'1L당',amount:'총액'}
export function defaultBasis(rows:Deal[],term:string):Basis{
 if(/닭|고기|삼겹살|정육|양지|목살|갈비|등심|육류|한돈|한우/.test(term)&&rows.some(d=>d.perKg))return 'perKg'
 if(/생수|우유/.test(term)&&rows.some(d=>d.perL))return 'perL'
 return 'perPiece'
}
export function rankDeals(rows:Deal[],by:Basis){
 return rows.filter(d=>Number.isFinite(d[by])&&d[by]!>0).sort((a,b)=>a[by]!-b[by]!||a.amount-b.amount||b.checkedAt-a.checkedAt)
}
