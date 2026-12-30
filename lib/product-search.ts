import {typeScore,nonDeviceIntent} from './query-intent.ts'
import {equipmentGroups,type EquipmentInfo} from './equipment-results.ts'
import type {EquipmentData} from './equipment-search.ts'
import {modelSearch} from './equipment.ts'
import {condensed,hints,signature} from './browse.ts'
import {packages} from './catalog8.ts'
import {relevantTitle,type Deal,type DealMode} from './deal-mode.ts'
import {validTerm} from './finder.ts'
import {sizeHints} from './identify.ts'
import {accepted,listingCount,privateQuery,requested,searchableQuery,sellerKey,type Match} from './live.ts'
import {equivalentCaption} from './merchandise.ts'
import {balmChoices} from './special.ts'
import {normalizeTradeQuery} from './trade-search.ts'

export type DisplayPhotos={fallbacks?:string[];catalogue?:import('./finder.ts').SearchImage;pack?:{src:string;quantity:number}}
export type ProductGroup={images?:DisplayPhotos;key:string;name:string;kind:'exact'|'related';deals:Deal[];equipment?:EquipmentInfo;thumbnail?:string}

// Catalogue names are selectable queries only. They never supply a price,
// count or missing brand to a seller's listing.
const named=(...names:string[])=>names.flatMap(name=>sizeHints(name).map(size=>name+' '+size))
// The extra bag and snack sizes come from the labelled product-photo entries.
const bags=[...hints('라면'),...named('농심 짜파게티','농심 신라면 건면'),'삼양 불닭볶음면 140g',
 ...named('농심 안성탕면','농심 얼큰한 너구리')]
const cups=named('농심 짜파게티 큰사발면','농심 육개장사발면')
const categories:Record<string,string[]>={
 라면:[...bags,...cups],봉지라면:bags,컵라면:cups,
 음료:[...hints('음료'),...named('포카리스웨트')],탄산음료:hints('음료'),콜라:hints('콜라'),우유:hints('우유'),
 생수:[...hints('생수'),...named('제주삼다수')],
 과자:[...hints('과자'),'농심 새우깡 30g',...named('오리온 포카칩 오리지널','농심 새우깡','농심 매운 새우깡','농심 새우깡 블랙')],
 립밤:balmChoices('립밤').map(p=>p.name+' '+p.size),
 물티슈:named('깨끗한나라 페퍼민트 물티슈 캡형','하기스 퓨어 그린 생분해 아기물티슈')
}
const aliases=new Map([['라멘','라면'],['봉라면','봉지라면'],['봉지면','봉지라면'],['스낵','과자'],
 ['먹는샘물','생수'],['탄산','탄산음료']])
const catalogue=[...Object.values(categories).flat(),
 ...named('유한락스 레귤러','유한락스 후로랄','CJ 햇반','팬틴 프레스티지 데미지 리페어 트리트먼트'),
 ...packages.flatMap(([,name,size])=>size?[name+' '+size]:[])]
const clean=(s:string)=>s.normalize('NFKC').trim().replace(/\s+/g,' ')
const identity=(s:string)=>clean(s).replace(/올리브\s*짜파게티(?!\s*큰사발)/g,'짜파게티').replace(/짜파게티\s*큰사발(?!면)/g,'짜파게티 큰사발면')
const size=/\d+(?:\.\d+)?\s*(?:kg|mg|ml|cc|g|l|장|매|롤)(?![a-wyz])/gi
function intent(query:string,mode:DealMode){
 if(typeof query!=='string'||privateQuery(query)||!['retail','wholesale'].includes(mode))return
 const q=normalizeTradeQuery(query)
 if(!validTerm(q))return
 const order=requested(q)
 const name=identity(order.name)
 const sizes=name.match(size)||[]
 if(sizes.length>1)return
 const term=name.replace(size,' ').trim()
 if(!validTerm(term))return
 const key=aliases.get(condensed(term))||condensed(term)
 const category=Object.hasOwn(categories,key)?categories[key]:
   /립밤/.test(term)?balmChoices(term).map(p=>p.name+' '+p.size):undefined
 return {name,term,key,category,size:sizes[0]&&condensed(sizes[0]),count:q!==order.name?order.count:undefined}
}

export function productSeeds(query:string,mode:DealMode):string[]{
 if(typeof query==='string'&&(modelSearch(query)||nonDeviceIntent(query)))return []
 const q=intent(query,mode)
 if(!q||mode!=='retail'||q.count&&q.count!==1)return []
 const words=q.term.split(' ').map(condensed)
 const source=q.category||catalogue
 const seeds=new Map<string,string>()
 for(const name of source){
   const label=condensed(identity(name).replace(size,''))
   if(typeScore(query,name)<0)continue
   if(!q.category&&!words.every(word=>label.includes(word)))continue
   if(!validTerm(name)||!searchableQuery(name))continue
   if(/올리브\s*짜파게티/.test(query)&&/큰사발/.test(name))continue
   if(/우유/.test(q.term)&&!name.match(/\d\s*(?:ml|l)$/i))continue
   if(q.size&&!name.match(size)?.some(v=>condensed(v)===q.size))continue
   if(!seeds.has(condensed(name)))seeds.set(condensed(name),name)
   if(seeds.size===8)break
 }
 return [...seeds.values()]
}

const compare=(a:string,b:string)=>a<b?-1:a>b?1:0
const channel=(d:Deal)=>d.kind==='wholesale'?0:d.kind==='bundle'?2:1
const optionOrder=(a:Deal,b:Deal)=>channel(a)-channel(b)||a.quantity-b.quantity||
 a.amount-b.amount||compare(signature(a),signature(b))||b.checkedAt-a.checkedAt

function exactListing(name:string,d:Deal){
 const caption=identity(d.title)
 return listingCount(name,equivalentCaption(name,caption))===d.quantity
}
function relatedName(d:Deal){
 const title=clean(d.title)
 const {name,count}=requested(title)
 // A wholesale title may describe a single carton, while quantity covers
 // multiple cartons. Do not collapse those minimum-order terms.
 return name!==title&&count===d.quantity&&searchableQuery(name)&&listingCount(name,title)===count?name:title
}

function matchesDetails(term:string,d:Deal){
 // Keep model identifiers, battery sizes, decimals and printed counts
 // intact. The loose discovery filter alone can confuse AA and AAA.
 const codes=(s:string):string[]=>s.toLowerCase().replace(size,' ').match(/[a-z0-9]+(?:[-.][a-z0-9]+)*/g)||[]
 const offered=codes(d.title)
 if(!codes(term).every(v=>offered.includes(v)))return false
 const printed=d.title.match(size)
 if(printed?.length!==1)return true
 const unit=condensed(printed[0]).match(/^(\d+(?:\.\d+)?)(kg|g|l|ml|cc)$/)
 if(!unit)return true
 const grams=/g$/.test(unit[2])
 const value=Number(unit[1])*(/^(kg|l)$/.test(unit[2])?1000:1)
 return grams?d.ml===undefined&&(d.grams===undefined||d.grams===value):
   d.grams===undefined&&(d.ml===undefined||d.ml===value)
}

export function productGroups(query:string,mode:DealMode,rows:readonly Deal[],catalog?:EquipmentData,now=Date.now()):ProductGroup[]{
 if(typeof query==='string'&&mode==='retail'){
   const deviceQuery=normalizeTradeQuery(query)
   if(modelSearch(deviceQuery))return validTerm(deviceQuery)?equipmentGroups(deviceQuery,rows,catalog,now):[]
 }
 const q=intent(query,mode)
 if(!q)return []
 const exact:ProductGroup[]=productSeeds(query,mode).map(name=>({key:'exact:'+condensed(name),name,kind:'exact',deals:[]}))
 const related=new Map<string,ProductGroup>()
 const seen=new Set<string>()
 for(const d of [...rows].filter(d=>d&&typeof d.title==='string'&&typeof d.seller==='string'&&
   typeof d.provider==='string'&&!privateQuery(d.title)&&accepted({...d,shipping:null} as Match)&&
   (mode==='retail'?d.kind===(d.quantity===1?'unknown':'bundle'):d.kind==='wholesale'||d.kind==='bundle'&&d.quantity>1)&&
   (!q.count||q.count===d.quantity)).sort(optionOrder)){
   if(nonDeviceIntent(q.term)?typeScore(q.term,d.title)<=0:!matchesDetails(q.term,d))continue
   const title=identity(d.title)
   const seed=exact.find(s=>exactListing(s.name,d))
   if(!seed&&!relevantTitle(q.category?q.key+(q.size?' '+q.size:''):q.name,title))continue
   const name=seed?.name||relatedName(d)
   const segment=d.kind==='wholesale'?'wholesale':mode==='wholesale'?'bundle':'retail'
   // Independent sale listings can share a short title but have different options.
   const standalone=d.kind==='unknown'&&(d.provider==='텐바이텐'||d.provider==='예스24')
   const key=seed?.key||JSON.stringify([segment,condensed(name),d.grams,d.ml,...(standalone?[d.url]:[])])
   const option=JSON.stringify([key,sellerKey(d.seller),d.quantity,d.minOrder,d.note])
   if(seen.has(option))continue
   seen.add(option)
   if(seed)seed.deals.push(d)
   else{
     if(!related.has(key))related.set(key,{key,name,kind:'related',deals:[]})
     related.get(key)!.deals.push(d)
   }
 }
 // Arrival order and the current cheapest seller never reorder the seeds.
 const rest=[...related.values()].sort((a,b)=>Number(b.deals[0].kind==='wholesale')-Number(a.deals[0].kind==='wholesale')||
   typeScore(query,b.name)-typeScore(query,a.name)||compare(a.key,b.key))
 return [...exact,...rest]
}
