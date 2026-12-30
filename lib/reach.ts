import {foodRelation} from './aisle-search.ts'
import {marketSections} from './market-sections.ts'
import {accessoryIntent,catalogScore,distinctAudience} from './catalog-intent.ts'
import {goodsTerms,goodsCategory,exactGoods} from './goods.ts'
import {typeScore,productType} from './query-intent.ts'
import {equipmentCategory,equipmentBrand,equipmentTerms,equipmentMatches,modelSection,equipmentCondition,equipmentModel,modelSearch} from './equipment.ts'
import {decodeText,privateQuery} from './live.ts'
import {validTerm} from './finder.ts'
import {tenDirectory} from './ten-directory.ts'
import {listingPhotoIndex} from './listing-photo.ts'
import {optionText} from './coupang.ts'
import type {TradeCandidate,TradeResults} from './trade-search.ts'

const base='https://goodbuy.im'
const compact=(v:string)=>v.normalize('NFKC').replace(/\s+/g,'').toLowerCase()
const sections=new Map<string,string[]>()
for(const [label,path] of marketSections){
 const key=compact(label)
 const list=sections.get(key)||[]
 list.push(path)
 sections.set(key,list)
}
export function sectionFor(q:string){
 const name=compact(exactGoods(q)||goodsCategory(q)||q)
 const paths=sections.get(name)
 // A shared category name, without a department, is not a reliable path.
 if(paths?.length!==1||!/^[a-z]+\?c=[1-9]\d{1,8}$/.test(paths[0]))return
 return base+'/category/'+paths[0]
}
export function subSection(url:string,html:string,q:string){
 const parent=sectionFor(q)
 if(!parent||parent!==url)return
 const name=compact(exactGoods(q)||goodsCategory(q)||q)
 const dept=parent.split('?')[0]
 for(const [,path,label] of html.matchAll(/<a class="subcat-chip" href="(\/category\/[a-z]+\?c=[1-9]\d{1,8})">([^<]{2,50})<span class="cnt">/g)){
   const child=base+path
   if(child!==parent&&child.startsWith(dept+'?c=')&&compact(decodeText(label))===name)return child
 }
}
// Use only pagination links emitted for this very search. Never navigate
// to an arbitrary href, or construct a URL from user-supplied page numbers.
export function searchPage(url:string,html:string){
 if(!url.startsWith(base+'/search?q=')||url.includes('&')||url.length>660)return
 const path=url.slice(base.length)
 if(html.includes('href="'+path+'&amp;page=1"')||html.includes('href="'+path+'&page=1"'))return url+'&page=1'
}

export function discoveryTerms(q:string){
 const device=modelSearch(q)
 const terms=device?equipmentTerms(q):goodsTerms(q)
 const variants=new Set([terms[0]||q,q])
 // A model on a merchant can be hyphenated or written solid. Search the
 // code separately but always re-check the *original* query on each title.
 const code=equipmentModel(q)
 if(code&&code.length>=4)variants.add(code)
 const compactQuery=q.replace(/\s+/g,'')
 if(q!==compactQuery&&/[가-힣]/.test(q))variants.add(compactQuery)
 if(terms.length>1)variants.add(terms[1])
 return [...variants].filter(v=>v&&validTerm(v)&&!privateQuery(v)).slice(0,3)
}

// These are directory probes, never replacements for the shopper's query.
// The final match still has to satisfy the unmodified title/model/option.
export function searchProbe(q:string,already:string[]){
 if(!validTerm(q)||privateQuery(q))return
 const parts=q.trim().split(/\s+/)
 if(parts.length<2||parts.length>6)return
 const joined=parts.join('')
 const category=goodsCategory(q)||equipmentCategory(q)
 const model=equipmentModel(q)
 const first=parts[0],last=parts.at(-1)!
 const choices=[model,typeof category==='string'&&compact(last)===compact(category)?first:'',joined,last]
 return choices.find(v=>v.length>=2&&v.length<48&&/[a-z가-힣]{2}/i.test(v)&&!/^\d/.test(v)&&
   !/^(?:무선|유선|대형|소형|미니|조립|고급|다용도|대용량|LCD|LED|USB|일반|세트|정품|국산|블랙|화이트)$/i.test(v)&&
   validTerm(v)&&!privateQuery(v)&&!already.some(x=>x.toLowerCase()===v.toLowerCase()))
}

// Only expose a sibling when the brand, model family and product type are
// explicit. No sibling is returned as a hit, quote, option or saved search.
export function siblingModel(q:string,title:string){
 const code=equipmentModel(q),id=equipmentModel(title)
 const family=code.match(/^([A-Z]{3,})([0-9]{1,4})$/)?.[1]
 if(!family||!id||code===id||!new RegExp('^'+family+'[0-9]{1,4}$').test(id))return false
 const maker=equipmentBrand(q),section=equipmentCategory(q)||modelSection(q)
 if(!maker||!section||equipmentCategory(title)!==section||equipmentCondition(title)||accessoryIntent(section,title))return false
 return equipmentBrand(title)===maker||title.split(/[^가-힣A-Za-z0-9]+/).some(word=>word.length>1&&equipmentBrand(word)===maker)
}

export function candidateLink(c:Pick<TradeCandidate,'url'|'source'>){
 return typeof c?.url==='string'&&(c.source==='굿Buy'&&/^https:\/\/goodbuy\.im\/product\/[1-9]\d{0,10}$/.test(c.url)||
   c.source==='예스24'&&/^https:\/\/www\.yes24\.com\/product\/goods\/[1-9]\d{4,11}$/.test(c.url)||
   c.source==='텐바이텐'&&/^https:\/\/www\.10x10\.co\.kr\/shopping\/category_prd\.asp\?itemid=[1-9]\d{4,9}$/.test(c.url))
}

// Neither order hints nor displayed directory prices can enter these records.
type Entry={name:string;source:string;url:string;thumbnail?:string;at:number}
export function directoryCandidates(q:string){
 const entries=new Map<string,Entry>(),conflicts=new Set<string>()
 const photos=listingPhotoIndex()
 const strong=new Set<string>(),children=new Set<string>()
 function put(item:Entry){
   if(!candidateLink(item)||!item.name||foodRelation(q,item.name)==='outside'||item.name.length>200||privateQuery(item.name))return
   const prev=entries.get(item.url)
   if(prev&&(prev.name!==item.name||prev.thumbnail&&item.thumbnail&&prev.thumbnail!==item.thumbnail))conflicts.add(item.url)
   else if(!prev||!prev.thumbnail)entries.set(item.url,item)
 }
 function observe(url:string,html:string){
   if(!html||html.length>4500000)return
   const at=Date.now()
   if(url.startsWith('https://www.10x10.co.kr/search/renewal/index.asp?rect=')){
     const page=tenDirectory(html)
     for(const {title,url,thumbnail} of page.items)put({source:'텐바이텐',name:title,url,thumbnail,at})
     return page.state
   }
   if(!/^https:\/\/goodbuy\.im\/(?:search\?|category\/|brand\/)/.test(url))return
   if(/Too Many Requests|요청 횟수 초과|접근이 제한|접근이 차단|Access Denied|Forbidden/i.test(html))return
   const child=subSection(url,html,q)
   if(child)children.add(child)
   const specialized=children.has(url)
   for(const [,id,card] of html.matchAll(/<a class="card" href="\/product\/([1-9]\d{0,10})">([\s\S]*?)<\/a>/g)){
     if(card.length>20000||/<a\b/i.test(card)||!card.includes('>쿠팡<')||card.split('class="name"').length!==2)continue
     const bits=card.match(/<div class="name">([^<]{1,180})(?:<span class="opt">([\s\S]{1,280}?)<\/span>)?<\/div>/)
     if(!bits)continue
     const title=decodeText(bits[1]),option=optionText(bits[2]||'').replace(/^-\s*/,'')
     const name=[title,option].filter(Boolean).join(' '),url=base+'/product/'+id
     photos.observe(id,card,title,name)
     if(/품절|판매종료|구매불가/.test(card))conflicts.add(url)
     else {put({source:'굿Buy',name,url,at});if(specialized)strong.add(url)}
   }
 }
 const device=modelSearch(q),category=equipmentCategory(q),kind=productType(q)
 const terms=discoveryTerms(q).filter(word=>!device||word===q)
 const maker=equipmentBrand(q)
 const justBrand=maker&&compact(maker)===compact(q)
 const model=equipmentModel(q)
 function classify(title:string){
   // Respect catalogue exclusions (sold out, rental, etc.) even when a
   // compound such as 계란찜기 needs splitting to match the family name.
   if(foodRelation(q,title)==='tool'){
     const labeled=title.replace(/계\s*란|달\s*걀/g,' 계란 ')
     return catalogScore('계란',labeled)?-1:0
   }
   const values=terms.map(term=>catalogScore(term,title))
   const score=Math.max(0,...values)
   if(!score)return values.includes(-1)?-1:0
   if(device){
     if(equipmentMatches(q,title))return score
     // Do not relax an explicitly requested variant, model or category.
     if(model||category||!justBrand)return 0
     return equipmentBrand(title)===maker?score:0
   }
   if(kind&&typeScore(q,title)<0)return 0
   return score
 }
 function apply(data:TradeResults){
   // An equipment page may expose only schema titles for a brand query,
   // then return a fully captioned tile for the same SKU on a model query.
   // Fill the seller's own listing image before indexed rows are excluded
   // from the secondary directory. Never copy across IDs, names or variants.
   for(const card of data.equipment?.cards||[]){
     if(card.provider!=='텐바이텐')continue
     const entry=entries.get(card.url)
     if(conflicts.has(card.url)||entry&&(entry.name!==card.title||
         entry.thumbnail&&card.thumbnail&&entry.thumbnail!==card.thumbnail)){
       delete card.thumbnail
       continue
     }
     if(!card.thumbnail&&entry?.thumbnail&&entry.source===card.provider&&
       (!card.examinedAt||card.reason==='구매 조건·옵션 확인 필요'))card.thumbnail=entry.thumbnail
   }
   const indexed=new Set([...(data.equipment?.cards||[]).map(c=>c.url),...data.rows.map(d=>d.listing?base+'/product/'+d.listing:d.url)])
   const display=new Map<string,TradeCandidate>(),extras:TradeCandidate[]=[],special=new Map<string,TradeCandidate>()
   const scores=new Map<string,number>()
   const key=(c:TradeCandidate)=>c.source+'|'+c.name.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim()
   for(const c of data.candidates||[]){
     if(!candidateLink(c)||foodRelation(q,c.name)==='outside'||conflicts.has(c.url)||indexed.has(c.url))continue
     if(foodRelation(q,c.name)==='tool'||terms.some(term=>accessoryIntent(term,c.name))){extras.push({...c,reason:'related'});continue}
     if(distinctAudience(q,c.name)){special.set(key(c),{...c,reason:'specialized'});continue}
     display.set(key(c),c)
   }
   const names=new Set([...data.rows.map(d=>d.provider+'|'+compact(d.title)),...(data.equipment?.cards||[]).map(c=>c.provider+'|'+compact(c.title))])
   for(const c of entries.values()){
     if(indexed.has(c.url)||conflicts.has(c.url)||names.has(c.source+'|'+compact(c.name)))continue
     const score=classify(c.name)
     // A bare common noun may itself be the title of a print or a book.
     // Require some catalogue evidence beyond repetition of that word.
     if(!strong.has(c.url)&&!model&&terms.some(t=>compact(t)===compact(c.name)))continue
     if(!score||/품절|판매중지|교환권|배송비|금액권|예약구매|쿠폰|회원전용|사은품증정|수리비/.test(c.name))continue
     const thumbnail=c.source==='굿Buy'?photos.get(c.url.split('/').at(-1)!,c.name):c.thumbnail
     const queued=data.pending?.some(j=>c.url===base+'/product/'+j.id.split(':')[1]&&j.title===c.name)
     const candidate={...c,thumbnail,reason:score<0?'related':queued?'unseen':'unverified'}
     if(score<0){
       if(!extras.some(x=>x.url===c.url))extras.push(candidate)
       continue
     }
     if(distinctAudience(q,c.name)){special.set(key(c),{...candidate,reason:'specialized'});continue}
     scores.set(c.url,score)
     if(!display.has(key(c)))display.set(key(c),candidate)
   }
   const rank=(c:TradeCandidate)=>(scores.get(c.url)??50)+(c.thumbnail?3:0)+(strong.has(c.url)?80:0)
   const sorted=[...display.values()].sort((a,b)=>rank(b)-rank(a)||a.url.localeCompare(b.url))
   if(sorted.length||data.candidates)data.candidates=sorted.slice(0,36)
   if(!device&&data.pending){
     const visible=new Map(data.candidates?.map(c=>[c.url,c.name]))
     data.pending=data.pending.filter(j=>visible.get(base+'/product/'+j.id.split(':')[1])===j.title)
     if(!data.pending.length)delete data.pending
   }
   if(device&&!indexed.size&&!sorted.length&&model&&maker){
     const similar:TradeCandidate[]=[]
     for(const c of entries.values()){
       if(conflicts.has(c.url)||!siblingModel(q,c.name)||distinctAudience(q,c.name))continue
       const thumbnail=c.source==='굿Buy'?photos.get(c.url.split('/').at(-1)!,c.name):c.thumbnail
       if(!similar.some(x=>x.name===c.name))similar.push({...c,thumbnail,reason:'sibling'})
       if(similar.length>=4)break
     }
     if(similar.length)data.siblings=similar
   }
   if(special.size)data.specialized=[...special.values()].slice(0,8)
   if(extras.length)data.accessories=extras.filter(c=>!display.has(key(c))).slice(0,8)
 }
 return {observe,apply}
}
