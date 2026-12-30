import {searchProbe} from './reach.ts'
import {accessoryIntent,distinctAudience,catalogScore} from './catalog-intent.ts'
import {sectionFor,subSection,searchPage} from './reach.ts'
import {merchandiseTerms,broadGoods,nonDeviceIntent,productType,typeScore} from './query-intent.ts'
import {aisleSearch,fruitQuery} from './aisle-search.ts'
import {goodsCategory,goodsTerms} from './goods.ts'
import {modelSearch,equipmentMatches,normalizeModelQuery,equipmentSelection} from './equipment.ts'
import {isolatedFailure,pendingCheck,type PendingCheck} from './check-queue.ts'
import {priceBands} from './price-filter.ts'
import {equipmentSources,searchEquipment,type EquipmentData} from './equipment-search.ts'
import {validTerm} from './finder.ts'
import {domePhotoAsset,listingPhotoIndex,supplierPhotos,type ListingPhoto} from './listing-photo.ts'
import {catalogHistory,optionText,selectedOffer,selectedOptionTotal} from './coupang.ts'
import {encodeKorean} from './kr-codec.ts'
import {decodeText,listingCount,privateQuery,searchableQuery,type Match} from './live.ts'
import {relevantTitle} from './deal-mode.ts'

type Read=(url:string)=>Promise<string>
type IO={wide?:boolean;supplierOnly?:boolean;text:Read;json:(url:string,body?:Record<string,unknown>)=>Promise<unknown>}
type TradeListing=Match&{wholesale?:boolean;minOrder?:number}
type IssueCode='blocked'|'limit'|'timeout'|'format'|'unavailable'|'unverified'|'empty'
export type TradeIssue={source:string;code:IssueCode;http?:number;partial?:boolean}
export type TradeCandidate={choices?:string[];basePrice?:{amount:number;checkedAt:number};reference?:{amount:number;checkedAt:number};name:string;url:string;source:string;at:number;thumbnail?:string;reason?:string}
const candidateLabels:Record<string,[string,string]>={
 sibling:['다른 모델 · 요청한 상품의 가격 비교에서 제외','Different model · excluded from comparison'],
 specialized:['특정 대상용 · 일반 상품 비교 제외','Specialized audience · excluded from comparison'],
 related:['관련 용품 · 본품 가격 비교 제외','Related item · not in product prices'],
 unseen:['상세 조회 전','Details not checked'],
 capped:['이번 자동 조회 범위 밖','Outside this automatic check'],
 option:['규격·수량 미확인','Size or count unverified'],
 selection:['옵션 선택 필요 또는 구성 미확인','Option selection needed or contents unverified'],
 department:['다른 상품 분류 · 비교 제외','Different product category · excluded'],
 soldout:['판매 중단 또는 품절','Not for sale or sold out'],
 restricted:['구매 조건 확인 필요','Purchase conditions apply'],
 stale:['확인 시각이 오래된 가격','Price out of date'],
 blocked:['접근 또는 요청 제한','Access or request limit'],
 unavailable:['상세 연결 실패','Detail request failed'],
 mismatch:['목록과 상세 상품 불일치','Details differ from the listing'],
 unverified:['상세 가격·주문 조건 미확인','Price or terms unverified']
}
export function candidateReason(code:string|undefined,english=false){
 const label=code&&Object.hasOwn(candidateLabels,code)?candidateLabels[code]:candidateLabels.unverified
 return label[english?1:0]
}
export type TradeResults={siblings?:TradeCandidate[];specialized?:TradeCandidate[];accessories?:TradeCandidate[];pending?:PendingCheck[];photos?:ListingPhoto[];candidates?:TradeCandidate[];rows:TradeListing[];blocked:string[];sources:string[];issues?:TradeIssue[];equipment?:EquipmentData}
const labels:Record<IssueCode,string>={
 blocked:'접근 제한',limit:'요청 횟수 제한',timeout:'응답 시간 초과',format:'응답 형식 확인 불가',
 unavailable:'연결 실패',unverified:'상품·가격·주문 조건 확인 불가',empty:'검색 결과 없음'
}
export function tradeIssueLabel(issue:TradeIssue){
 return issue.source+' · '+labels[issue.code]+(issue.http?' ('+issue.http+')':'')
}
export function failure(source:string,reason:unknown):TradeIssue{
 const message=reason instanceof Error?reason.message:String(reason)
 const http=Number(message.match(/^(?:HTTP\s*)?([45]\d\d)\b/i)?.[1])
 const code:IssueCode=message==='empty'||message==='unverified'?message:http===429||message==='limit'?'limit':
   http===401||http===403||message==='blocked'?'blocked':
   http===408||http===504||reason instanceof Error&&/Timeout|Abort/.test(reason.name)||/timed?\s*out|aborted/i.test(message)?'timeout':
   /^(?:large|format|unsupported query)$/.test(message)?'format':'unavailable'
 return {source,code,...(http?{http}:{})}
}
function checkPage(html:string){
 if(!html||html.length>4500000)throw Error('format')
 if(/Too Many Requests|요청 횟수 초과/i.test(html))throw Error('limit')
 if(/접근이 제한|접근이 차단|<title>\s*(?:403\b|Access Denied|Forbidden)/i.test(html))throw Error('blocked')
}
const noResults=/(?:검색\s*결과|검색된\s*상품|검색하신\s*상품)(?:가|이)?\s*(?:없|0\s*건)/
const dome='https://www.domeggook.com'
const good='https://goodbuy.im'
const marketWords=new Map([
 ['pork','돼지고기'],['pork belly','삼겹살'],['beef','소고기'],['beef brisket','양지'],['brisket','양지'],
 ['dakgalbi','닭갈비'],['dak galbi','닭갈비'],['chicken breast','닭가슴살'],['meat','육류']
])
// Limit OCR spacing corrections to known compound words. Keep named cuts,
// species, brands, weights and any other qualifiers in the search query.
const compounds=new RegExp([
 '돼지고기','소고기','쇠고기','닭고기','오리고기','양고기','닭갈비','닭가슴살','닭다리','닭날개','삼겹살',
 '양지머리','양지','차돌박이','갈비살','돈육','우육','육류','축산물','종이컵','키친타월'
].map(word=>[...word].join(' *')).join('|'),'g')
// Correct only common split words. Never concatenate arbitrary numbers or
// strip private-query markers to make an invalid search pass validation.
export function normalizeTradeQuery(raw:string){
 let q=raw.normalize('NFKC').trim().replace(/\s+/g,' ')
   .replace(/(?:휴대|이동)\s*전화(?:기)?(?=$|\s+(?!번호|\d))/g,'휴대폰').replace(/\bT V\b/gi,'TV').replace(/\bL G\b/gi,'LG').replace(/^티 비$/,'티비').replace(/생 닭/g,'생닭').replace(/라 면/g,'라면')
   .replace(/사\s*탕\s*수\s*수/g,'사탕수수').replace(/보드\s*게임/g,'보드게임').replace(/장\s*난\s*감/g,'장난감').replace(/^의\s*자$/g,'의자').replace(/사\s*탕/g,'사탕')
   .replace(/(?:^|\s)레\s+고(?=$|\s|\d)/g,s=>s.replace(/레\s+고/,'레고'))
   .replace(/레고(?=\d{4,6}(?!\d))/g,'레고 ').replace(/\bLEGO(?=\d{4,6}(?!\d))/gi,'LEGO ')
   .replace(/의\s+류/g,'의류').replace(/신\s+발/g,'신발').replace(/운\s*동\s*화/g,'운동화')
   .replace(/블\s*[럭록]/g,'블록').replace(/티\s+셔츠/g,'티셔츠')
   .replace(compounds,s=>s.replaceAll(' ',''))
 const phrase=q.replace(/\s*\d+(?:\.\d+)?\s*(?:kg|g)$/i,'')
 const name=marketWords.get(phrase.toLowerCase())
 if(name)q=name+q.slice(phrase.length)
 // Translate known whole names only. Preserve all sizes, model suffixes
 // and qualifiers. Unknown brands and free text are never discarded.
 q=q.replace(/^(?:nongshim +)?shin[- ]*(?:ramyun|ramyeon|ramen)(?=$| +\d)/i,'신라면')
   .replace(/^bottled +water(?=$| +\d)/i,'생수').replace(/^ram(?:en|yun)$/i,'라면')
   .replace(/^wireless +(mouse|keyboard|microphone)$/i,(_,kind:string)=>'무선 '+({mouse:'마우스',keyboard:'키보드',microphone:'마이크'}[kind.toLowerCase()]))
 const aisle=aisleSearch(q)
 if(aisle&&/^[a-z ]+(?:[ ]*\d+(?:\.\d+)? *(?:kg|g|ml|l))?$/i.test(q)){
   const unit=q.match(/\d+(?:\.\d+)? *(?:kg|g|ml|l)$/i)?.[0]
   q=aisle.name+(unit?' '+unit:'')
 }
 if(/^[a-z][a-z \-]*$/i.test(q)&&nonDeviceIntent(q))q=merchandiseTerms(q)
 // Single-syllable spacing can otherwise fail the two-letter query gate.
 if(aisleSearch(q)&&/^[가-힣 ]+$/.test(q))return q.replaceAll(' ','')
 if(/^[가-힣](?: [가-힣]){1,12}$/.test(q)&&(modelSearch(q)||goodsCategory(q)))return q.replaceAll(' ','')
 return normalizeModelQuery(q)
}
const prohibited=/품절|판매종료|판매중지|구매불가|판매중단|가격문의|회원가|회원전용|회원만|로그인|사업자전용|사업자만|미공개|쿠폰|옵션가|랜덤|구매조건|선택|사은품|증정|배송|(?:\d\s*\+\s*\d)|키링|인생닭|도시락용기|의상|기프티콘|교환권|상품권/
function keywords(raw:string){
 if(!validTerm(raw))return ''
 const reduced=raw.normalize('NFKC').replace(/(?:^|\s)(?:업소용|도매가?|대량|대용량|묶음|낱개|단품)(?=\s|$)/g,' ')
   .replace(/\d+(?:[.]\d+)?\s*(?:mg|kg|g|ml|l|개입|개|병|마리|팩|봉)(?![a-z])/gi,' ').replace(/\s+/g,' ').trim()
 return validTerm(reduced)?reduced:raw
}
function domeURL(q:string){
 const sw=encodeKorean(q)
 return sw?dome+'/main/item/itemList.php?sw='+sw+'&sf=ttl':''
}
export function tradeLinks(input:string,wholesale:boolean){
 const raw=normalizeTradeQuery(input)
 if(privateQuery(input)||!validTerm(raw))return []
 const q=encodeURIComponent(raw)
 const links=[
   {name:'쿠팡',url:'https://www.coupang.com/np/search?q='+q},
   {name:'네이버쇼핑',url:'https://search.shopping.naver.com/search/all?query='+q}
 ]
 if(!wholesale)return links
 const goods=modelSearch(raw)||nonDeviceIntent(raw)
 const term=goods?raw:keywords(raw)
 return [
   {name:'도매꾹',url:domeURL(term)},
   ...(goods?[]:[{name:'푸딩팩토리',url:'https://www.foodingfactory.com/goods/goods_search.php?keyword='+encodeURIComponent(term)}]),
   ...links
 ].filter(a=>!!a.url)
}
function relevant(q:string,title:string){
 if(modelSearch(q))return equipmentMatches(q,title)
 // If a user read a weight or volume, never fill it into an unspecified
 // listing. A named flavour, bottle or cup may use a different size.
 const unit=/\d\s*(?:mg|ml|kg|g|l|cc|그램|리터)(?![a-wyz])/i
 if(unit.test(q)&&!unit.test(title))return false
 return relevantTitle(q,title)
}
function pack(title:string,q:string){
 let value=title.normalize('NFKC').toLowerCase().replace(/(\d),(?=\d{3}(?!\d))/g,'$1')
 if(/포장\s*(?:박스|상자)/.test(q)){
   // The carton itself is for sale here. A printed L × W × H in mm/cm
   // describes its dimensions and is not a multiplier of the order.
   value=value.replace(/(?:포장용?|골판지|택배)\s*(박스|상자)/g,'포장재')
     .replace(/\b\d{1,4}\s*[x×*]\s*\d{1,4}\s*[x×*]\s*\d{1,4}\s*(?:mm|cm)\b/g,' ')
 }
 if(/\d,\d|(?:\d{6,}|\d+\.\d+)\s*(?:개|봉|매|마리|팩|병|캔|통|입|장|박스|컵|켤레|벌|권|줄|자루|갑)/.test(value))return
 if(/[~+～]|혼합|골라담|세트|택일|종중|개씩|박스당|이상\s*(구매|주문)|\d+\s*[-/]\s*\d+/.test(value))return
 const nums=[...value.matchAll(/(\d{1,5})\s*(?:개입|봉지|마리|묶음|개|봉|팩|병|캔|통|포|입|박스|매|장|컵|롤|과|정|쌍|개들이|켤레|벌|권|줄|자루|갑)(?![가-힣])/g)]
 // One unambiguous purchase unit per listing. Do not multiply two counts
 // (e.g. rolls per pack and packs per carton) into a guessed case size.
 if(nums.length>1||/\d\s*[*×x]\s*\d+\s*(?:kg|g|ml|l)/.test(value))return
 const multiple=value.match(/(?:kg|g|ml|l|개|봉|팩|병|캔|통|포|입|\d)\s*[x*×]\s*(\d{1,4})(?![\d.])/)
 if(multiple&&!nums.length||multiple&&Number(multiple[1])!==Number(nums[0]?.[1]))return
 if(!nums.length&&/박스|묶음|대량|box|\d+(?:개|봉|팩|병|캔|마리)(?:씩|구성)|[x*×]\s*\d/.test(value))return
 const cupCount=value.includes('종이컵')?value.match(/(\d{1,5})\s*p\b/i):null
 const eggs=/계란|달걀/.test(value)?[...value.matchAll(/(\d{1,5})\s*(?:구|알)(?![가-힣])/g)]:[]
 if(eggs.length>1||eggs.length&&nums.length)return
 const count=Number(nums[0]?.[1]||eggs[0]?.[1]||cupCount?.[1]||1)
 if(cupCount&&Number(cupCount[1])!==count)return
 if(count<1||count>9999)return
 return count
}

// Capture only the leading thumbnail inside a link to this same listing.
// Never parse the onerror placeholder as a fallback image.
function supplierThumb(main:string,id:string){
 const link=main.match(/^[1-9]\d{3,11}"[^<>]{0,150}>\s*<a href="\/(\d+)(?:\?from=lstGen)?"(?: target="_blank")? class="thumb">\s*<img src="([^"<>]{1,200})"(?: alt="상품이미지")?(?: title="상품이미지")?(?: onerror="this\.src = 'https:\/\/cdn1\.domeggook\.com\/image\/item\/img_notExist330\.gif'")?\s*\/?>\s*<\/a>/)
 if(link&&link[1]===id&&main.split('class="thumb"').length===2&&main.split('class="title"').length===2&&domePhotoAsset(link[2]))return link[2]
}
// Parse only visible, fixed-price, public listings. Keep one seller block
// together. Shipping amounts, range prices and member quotes never qualify.
export function supplierListings(q:string,html:string,now=Date.now(),photos?:ListingPhoto[]):TradeListing[]{
 if(!validTerm(q)||html.length>4500000)return []
 const rows=new Map<string,TradeListing>(),conflicts=new Set<string>()
 for(const card of html.split(/<li\s+id="li(?=\d+")/).slice(1,101)){
   const id=card.match(/^([1-9]\d{3,11})"/)?.[1]
   if(!id)continue
   // An incomplete product card must not borrow a price or quantity
   // from a following ad, recommendation or shipping block.
   const main=card.split(/<ul\s+class="subinfo"|<\/li\s*>|<li[\s>]/,1)[0]
   if(main.length>15000||!main.includes('class="amtqty')||/useOpt|옵션가|회원전용|품절|구매불가|판매종료|판매중단|로그인 후|사업자전용|가격문의/.test(main))continue
   const link=main.match(/<a href="\/(\d+)(?:\?from=[\w-]+)?"[^>]{0,180}class="title">([^<]{2,180})<\/a>/)
   if(!link||link[1]!==id)continue
   const title=decodeText(link[2])
   if(privateQuery(title)||!relevant(q,title)||prohibited.test(title)||
      /소매(?:전용|만)|도매(?:가)?(?:아님|불가|문의)|별도문의|회원할인|카드할인|예약판매|견적문의|렌탈|렌털|대여/.test(title.replace(/\s+/g,'')))continue
   const price=main.match(/<div class="amt">\s*<b>([1-9]\d{0,2}(?:,\d{3}){0,2}|[1-9]\d{3,7})<\/b>\s*원\s*<\/div>/)
   const qty=main.match(/<div class="unitQty">\s*(?:낱개구매가능|최소\s*<b>([1-9]\d{0,3})<\/b>\s*개)\s*<\/div>/)
   if(!price||!qty||main.split('class="amt"').length!==2||main.split('class="unitQty"').length!==2)continue
   const per=pack(title,q)
   if(!per)continue
   const min=Number(qty[1]||1),amount=Number(price[1].replace(/,/g,''))*min,quantity=min*per
   if(amount>99999999||quantity>9999)continue
   const prior=rows.get(id)
   if(prior&&(prior.title!==title||prior.quantity!==quantity||prior.amount!==amount))conflicts.add(id)
   const src=photos&&supplierThumb(main,id)
   if(src)photos?.push({provider:'도매꾹',id,title,quantity,src})
   rows.set(id,{seller:'도매꾹',provider:'도매꾹',title,url:dome+'/'+id,amount,quantity,shipping:null,checkedAt:now,
     wholesale:true,minOrder:quantity,note:per===1?'최소 '+min+'개':'최소 '+min+'묶음 · 묶음당 '+per+'개'})
 }
 for(const id of conflicts)rows.delete(id)
 return [...rows.values()]
}

// A current price for the exact listing does not prove what one piece
// costs. Keep this display-only information entirely outside Match/Deal.
function safeReference(caption:string){
 return !privateQuery(caption)&&!prohibited.test(caption)&&
   !/세트|랜덤|모음|골라|대여|렌탈|렌털|구독|묶음|리퍼|중고|정기|당일특가|\d+\s*(?:개(?!월)|팩|벌|쌍|박스|봉|통|병|입(?:\s|$))/.test(caption)
}
export function optionReference(detail:string,id:string,caption:string,now:number):Pick<TradeCandidate,'reason'|'reference'>|undefined{
 if(!safeReference(caption)||/마지막\s*가격|갱신[^<>]{0,15}(?:없|중단)|[1-9]\d*일[^<>]{0,15}(?:미갱신|업데이트되지|갱신되지)/.test(detail))return
 let why=''
 const offer=selectedOptionTotal(detail,id,caption,now,s=>{why=s})
 if(offer?.stale||why.includes('경과'))return {reason:'stale'}
 if(!offer||!Number.isSafeInteger(offer.checkedAt)||offer.checkedAt>now||now-offer.checkedAt>=86400000)return
 return {reason:'option',reference:{amount:offer.amount,checkedAt:offer.checkedAt}}
}
// A seller can explicitly label an order as "1개" even when the
// physical item has no weight, volume or appliance-style model code.
// Never infer a unit from the amount or inherit a different option.
export function explicitUnit(html:string,id:string,caption:string,now:number,diagnose?:(code:string)=>void):Match|undefined{
 if(!/(?: × | )1개$/.test(caption)||!safeReference(caption.replace(/(?: × | )1개$/,''))||
    /(?:개입|[0-9]\s*[+*]\s*[0-9]|[0-9]+종|구성상품|묶음|세트|최소주문|사은품|단독구매불가|미끼상품|당일특가)/.test(caption)||
    /마지막\s*가격|갱신[^<>]{0,15}(?:없|중단)|[1-9]\d*일[^<>]{0,15}(?:미갱신|업데이트되지|갱신되지)/.test(html))return
 const sale=selectedOptionTotal(html,id,caption,now,why=>{
   if(why.includes('경과'))diagnose?.('stale')
   if(why.includes('품절'))diagnose?.('soldout')
   if(why.includes('불일치'))diagnose?.('mismatch')
 })
 if(!sale||!/(?:^| × )1개$/.test(sale.option))return
 if(sale.stale){diagnose?.('stale');return}
 const price=sale.amount.toLocaleString('en-US')
 const block=html.match(/<h1>[^]*?<dt>현재가<\/dt><dd>₩[\d,]+(?:\s*\(역대 최저\))?<\/dd>/g)
 if(block?.length!==1||block[0].length>25000||html.split('<h1>').length!==2)return
 const purchase=block[0]
 const label=purchase.match(/<div class="detail-option">([\s\S]*?)<\/div>/)?.[1]
 if(purchase.split('class="detail-option"').length!==2||!label||
   optionText(label).replace(/^옵션\s*:\s*/,'')!==sale.option||
   purchase.split('class="detail-price').length!==2||
   purchase.match(/<div class="detail-price(?: low)?">₩([\d,]+)<\/div>/)?.[1]!==price||
   purchase.split('class="buy-btn"').length!==2||
   purchase.match(/<a class="buy-btn" href="([^"]+)"/)?.[1]!=='/api/go?u='+encodeURIComponent(sale.url))return
 if(html.includes('class="opt-table"')){
   const selected=[...html.matchAll(/<tr class="opt-current" aria-current="true">([\s\S]{1,1000}?)<\/tr>/g)]
   const line=selected[0]?.[1]||''
   if(selected.length!==1||optionText(line.match(/<span class="opt-name">([^<>]+)<\/span>/)?.[1]||'')!==sale.option||
     line.split('class="opt-price"').length!==2||!line.includes('<td class="opt-price">₩'+price+'</td>')||
     /품절|로그인|한정|쿠폰|회원가|선택불가|카드할인/.test(line))return
 }
 return {title:caption,provider:'굿Buy',seller:'쿠팡',url:sale.url,quantity:1,listing:id,amount:sale.amount,shipping:null,
   checkedAt:sale.checkedAt,evidence:{stock:'선택 옵션 재고 표시',order:'동일 판매 옵션에 1개 명시'}}
}
type Candidate={explicit?:boolean;referenceOnly?:boolean;name:string;count:number|null;orderHint?:number;caption:string}
// Broad noodle results also contain cookware, variety packs and accessories.
// Use a few representative public searches to increase catalogue coverage.
// These words are only discovery hints, never price, count or stock evidence.
function terms(term:string){
 if(/^(봉지|봉|컵)?라면$/.test(term))return [term,'신라면','진라면','열라면']
 if(fruitQuery(term)&&!/[0-9]/.test(term))return [term,term+' 과일']
 if(term==='생수')return [term,'생수 500ml','생수 2L']
 if(term==='계란')return [term,'계란 30구']
 const aisle=aisleSearch(term)
 if(aisle)return [...new Set([term,aisle.name,...(aisle.words||[])])].slice(0,3)
 const alternatives=productType(term)==='goods'?goodsTerms(term).filter(t=>validTerm(t)&&!privateQuery(t)).slice(0,2):[]
 if(alternatives.length)return alternatives
 return [term]
}
// Expand only genuine category searches. A related cut from a supplier
// still has to match the original query and pass the full listing checks.
const supplierAlternatives=new Map([
 ['육류',['돼지고기','소고기','닭고기']],['축산물',['돼지고기','소고기','닭고기']],
 ['돼지고기',['한돈','돈육','삼겹살']],['소고기',['쇠고기','한우','우육']],
 ['쇠고기',['소고기','한우']],['돈육',['돼지고기','한돈']],['우육',['소고기','한우']],
 ['양지',['소고기 양지','양지머리']],['닭갈비',['춘천닭갈비','닭 갈비']],
 ['닭고기',['닭가슴살','닭다리']],['오리고기',['오리로스']],['달걀',['계란']],['계란',['달걀']],
 ['포장박스',['포장상자','골판지박스']],['포장상자',['포장박스','골판지박스']]
])
function supplierTerms(term:string){
 const probes=terms(term)
 const alternatives=supplierAlternatives.get(term)
 if(alternatives)probes.push(...alternatives)
 // The supplier's title index may handle a compound name differently
 // with and without spaces. Never join numeric/model tokens.
 if(/^[가-힣]+(?: [가-힣]+){1,3}$/.test(term))probes.push(term.replaceAll(' ',''))
 return [...new Set([term,...probes])].filter(validTerm).slice(0,4)
}
function collect(hints:TradeCandidate[],choices:Map<string,Candidate>,html:string,q:string,wholesale:boolean,index:ReturnType<typeof listingPhotoIndex>,identities:Map<string,string|null>,selected:readonly string[],wide:boolean){
 const category=productType(q)==='goods'?goodsCategory(q):''
 const aisle=aisleSearch(q)
 const nonDevice=nonDeviceIntent(q),broad=broadGoods(q)
 for(const [,id,card] of html.matchAll(/<a class="card" href="\/product\/([1-9]\d{0,10})">([\s\S]*?)<\/a>/g)){
   if(!card.includes('>쿠팡<')||card.length>20000||/<a\b/i.test(card)||(card.match(/class="name"/g)||[]).length!==1)continue
   const parts=card.match(/<div class="name">([^<]{1,180})(?:<span class="opt">([\s\S]{1,280}?)<\/span>)?<\/div>/)
   if(!parts)continue
   const title=decodeText(parts[1]),opt=optionText(parts[2]||'').replace(/^-\s*/,'')
   const caption=[title,opt].filter(Boolean).join(' ')
   index.observe(id,card,title,caption)
   // The shared-photo check needs every card, but on continuation only
   // revalidate the requested IDs and their possible duplicates.
   if(selected.length&&!selected.includes(id))continue
   // A listing ID observed with two different options (or a sold-out
   // copy) cannot safely enter the initial lookup or a later batch.
   if(identities.has(id)&&identities.get(id)!==caption||/품절|판매종료|구매불가/.test(card)){
     identities.set(id,null)
     choices.delete(id)
     continue
   }
   identities.set(id,caption)
   // Options can refine colour, size or model, but an unrelated item with
   // a gift bag option is not a bag listing.
   if(category&&typeScore(category,title)<=0)continue
   // Keep printed sizes and set numbers with the title. A visible option
   // can support a search candidate even when no sales quantity is known.
   if(aisle&&!aisle.require.test(title.toLowerCase().replace(/\s/g,'')))continue
   if(!wholesale&&(accessoryIntent(category||q,title)||wide&&distinctAudience(q,title)))continue
   const hint=opt&&(nonDevice||aisle)?caption:title
   if(!selected.length&&broad&&!wholesale&&hint.length<=180&&typeScore(q,hint)>0&&!privateQuery(hint)&&!prohibited.test(hint)&&hints.length<60&&!hints.some(h=>h.url===good+'/product/'+id)){
     hints.push({name:hint,url:good+'/product/'+id,source:'굿Buy',at:Date.now()})
   }
   const suffix=opt.match(/(?:^|\s*×\s*)([1-9]\d{0,3})(?:개입|개|봉지|봉|팩|캔|병|통|포)$/)
   const name=suffix?(title+' '+opt.slice(0,suffix.index)).trim():caption
   const count=suffix?Number(suffix[1]):null
   if(!relevant(q,name)||prohibited.test(name)||privateQuery(name)||privateQuery(caption)||wholesale&&(!count||count===1))continue
   // A measured product or identifiable model may disclose the sale unit
   // only in its detail specification. Leave the quantity unknown here.
   const referenceOnly=!count&&!searchableQuery(caption)
   const explicit=!!(count===1&&wide&&!wholesale&&(category||catalogScore(q,title)>0)&&/(?:^| × )1개$/.test(opt)&&
     safeReference(name)&&listingCount(name,caption)!==count)
   if(count?!explicit&&listingCount(name,caption)!==count:referenceOnly&&
     (!wide||wholesale||catalogScore(q,title)<=0||!safeReference(caption)))continue
   const price=card.split('class="price"').length===2&&card.match(/<span class="price">₩([1-9]\d{0,2}(?:,\d{3}){0,2})<\/span>/)?.[1]
   const amount=price?Number(price.replaceAll(',','')):undefined
   const prior=choices.get(id)
   const orderHint=prior&&prior.orderHint!==amount?undefined:amount
   choices.set(id,{name,count,caption,orderHint,referenceOnly,explicit})
 }
}
function continuation(remaining:[string,Candidate][]){
 const budget=48
 if(remaining.length<=budget)return remaining
 // The initial sort favours cheaper unit prices. Preserve coverage by
 // reserving a place for each available preset before applying the cap.
 const keep=new Set<string>()
 for(const {min=0,max=Infinity} of priceBands){
   const hit=remaining.find(([,c])=>c.orderHint!==undefined&&c.orderHint>=min&&c.orderHint<=max)
   if(hit)keep.add(hit[0])
 }
 for(const [id] of remaining){
   if(keep.size>=budget)break
   keep.add(id)
 }
 return remaining.filter(([id])=>keep.has(id))
}
async function related(hints:TradeCandidate[],photos:ListingPhoto[],q:string,term:string,read:Read,wholesale:boolean,report:(issue:TradeIssue)=>void,pending:PendingCheck[],selected:string[],wide=false){
 const choices=new Map<string,Candidate>()
 const identities=new Map<string,string|null>()
 const index=listingPhotoIndex()
 const urls=terms(term).map(text=>good+'/search?q='+encodeURIComponent(text))
 const directory=aisleSearch(q)?.directory
 if(directory&&!wholesale)urls.push(good+'/category/'+directory)
 const section=wide&&!wholesale&&!directory?sectionFor(q):undefined
 if(section&&!urls.includes(section))urls.push(section)
 const pages=await Promise.allSettled(urls.map(async url=>{
   const html=await read(url)
   checkPage(html)
   if(!html.includes('/product/')&&!noResults.test(html))throw Error('format')
   return html
 }))
 const discoveryIssues:TradeIssue[]=[]
 let refused=false
 for(const page of pages){
   if(page.status==='rejected'){
     const issue=failure('굿Buy',page.reason)
     if(issue.code==='blocked'||issue.code==='limit')refused=true
     discoveryIssues.push(issue)
   }
   else collect(hints,choices,page.value,q,wholesale,index,identities,selected,wide)
 }
 // Follow one published subcategory or next result page. The original
 // terms, URL validation, title checks and option checks still apply.
 if(wide&&!wholesale&&!refused){
   const parent=section?pages[urls.indexOf(section)]:undefined
   const child=parent?.status==='fulfilled'&&section?subSection(section,parent.value,q):undefined
   const next=child||(!aisleSearch(q)&&choices.size<7&&pages[0]?.status==='fulfilled'?searchPage(urls[0],pages[0].value):undefined)
   // An OR-like keyword directory can return mostly unrelated titles.
   // If it yielded nothing usable, use one more spelling or index term.
   // Keep the original q for every acceptance test and detail refetch.
   const probe=!child&&choices.size<3&&pages.some(p=>p.status==='fulfilled')&&
     !discoveryIssues.some(i=>i.code==='timeout')?searchProbe(q,terms(term)):undefined
   const recovery=probe?good+'/search?q='+encodeURIComponent(probe):undefined
   const urlsToCheck=[...new Set([next,recovery].filter((v):v is string=>!!v&&!urls.includes(v)))]
   for(const url of urlsToCheck){
     try{
       const html=await read(url)
       checkPage(html)
       if(!html.includes('/product/')&&!noResults.test(html))throw Error('format')
       collect(hints,choices,html,q,false,index,identities,selected,wide)
     }catch(e){
       const issue=failure('굿Buy',e)
       if(issue.code==='blocked'||issue.code==='limit')refused=true
       discoveryIssues.push(issue)
       if(refused||issue.code==='timeout')break
     }
   }
 }
 // A failed alternative term need not block detail reads of IDs present
 // on the other successful pages. Never soften an access restriction.
 const recovered=selected.length?selected.every(id=>choices.has(id)):choices.size>0
 for(const issue of discoveryIssues)report(recovered&&issue.code==='timeout'?{...issue,partial:true}:issue)
 // On continuation, rebuild exact membership and quantity from trusted
 // directory responses. Client IDs can only narrow that set. Return the
 // full, current caption even on success so a changed option is rejected
 // by the receiving list before it merges a normalized offer title.
 if(selected.length){
   for(const id of selected){
     const choice=choices.get(id)
     if(choice)hints.push({source:'굿Buy',url:good+'/product/'+id,name:choice.caption,at:Date.now()})
   }
 }
 for(const hint of hints){
   const id=hint.url.slice((good+'/product/').length)
   if(identities.get(id)===null){hint.reason='option';continue}
   hint.reason=choices.has(id)?'unseen':'option'
   const src=index.get(id,hint.name)
   if(src)hint.thumbnail=src
 }
 for(const [id,c] of choices){
   const src=index.get(id,c.caption)
   if(src&&c.count)photos.push({id,title:c.explicit?c.caption:c.name,quantity:c.count,src})
   if(photos.length>=64)break
 }
 // A search list may repeat the same product in many different pack sizes.
 // Prioritize distinct families before trying further options of one item.
 const family=(s:string)=>s.match(/신라면|진라면|열라면|삼양라면|너구리|짜파게티/)?.[0]||
   s.toLowerCase().replace(/\d+(?:\.\d+)?\s*(?:ml|kg|g|l|호|매|장)\b|\s/g,'')
 const rank=(c:Candidate)=>c.count===1?0:/(컵|용기|사발)/.test(c.name)?2:1
 const seen=new Set<string>()
 const priority:[string,Candidate][]=[],extra:[string,Candidate][]=[],needsCount:[string,Candidate][]=[]
 const unit=(c:Candidate)=>c.count?(c.orderHint??Infinity)/c.count:Infinity
 for(const entry of [...choices].sort(([,a],[,b])=>typeScore(q,b.name)-typeScore(q,a.name)||rank(a)-rank(b)||unit(a)-unit(b)||(a.count??0)-(b.count??0))){
   if(!entry[1].count){needsCount.push(entry);continue}
   const k=family(entry[1].name)
   if(seen.has(k))extra.push(entry)
   else priority.push(entry)
   seen.add(k)
 }
 // Reuse the strict detail validator, including stock, previous-day,
 // quantity, visible-price and canonical HTTPS seller checks.
 const ranked=[...priority,...extra]
 const jobs=selected.length?selected.filter(id=>choices.has(id)).map(id=>[id,choices.get(id)!] as const):ranked.slice(0,6)
 if(!selected.length){
   // Schedule by the whole order. Never use the per-piece sort hint as
   // a comparable amount, or re-queue an already attempted option.
   const eligible=continuation([...ranked.slice(jobs.length),...needsCount])
   for(const [id,c] of eligible){
     pending.push(pendingCheck('굿Buy:'+id,c.caption,c.orderHint))
   }
   const working=new Set([...jobs,...eligible].map(([id])=>good+'/product/'+id))
   for(const hint of hints)if(hint.reason==='unseen'&&!working.has(hint.url))hint.reason='capped'
 }
 if(refused){
   for(const hint of hints)hint.reason='blocked'
   return []
 }
 const matches=await Promise.allSettled(jobs.map(async ([id,p])=>{
   const detail=await read(good+'/product/'+id)
   checkPage(detail)
   const hint=hints.find(h=>h.url===good+'/product/'+id)
   if(hint)hint.reason='unverified'
   // Missing counts qualify only if selectedOffer independently verifies
   // a single unit in the exact headline or in the SKU disclosure table.
   const row=p.explicit?explicitUnit(detail,id,p.caption,Date.now(),code=>{if(hint)hint.reason=code}):p.referenceOnly?null:selectedOffer(detail,id,p.name,p.count??1,{report(code){
     if(hint)hint.reason=['quantity','bundle','variant'].includes(code)?'option':code
   }})
   if(!row||row.listing!==id||row.quantity!==(p.count??1)||!relevant(q,row.title)){
     if(!row&&wide&&!wholesale&&!p.count&&hint&&hint.name===p.caption&&safeReference(p.caption)){
       const check=optionReference(detail,id,p.caption,Date.now())
       if(check)Object.assign(hint,check)
     }
     return
   }
   if(!p.count&&hint?.thumbnail)photos.push({id,title:p.name,quantity:row.quantity,src:hint.thumbnail})
   if(hint)hint.reason=undefined
   // For a pack, each point is the full price of this specific option.
   const series=row.series||catalogHistory(detail,row.checkedAt,row.amount)
   return {...row,wholesale:false,...(series.length?{series}:{})}
 }))
 const rows=matches.flatMap((m,i)=>{
   if(m.status==='rejected'){
     const issue=failure('굿Buy',m.reason)
     const hint=hints.find(h=>h.url===good+'/product/'+jobs[i][0])
     if(hint)hint.reason=issue.code==='blocked'||issue.code==='limit'?'blocked':
       issue.code==='timeout'||issue.code==='unavailable'?'unavailable':'unverified'
     report(issue)
     return []
   }
   return m.value?[m.value]:[]
 })
 if(!rows.length)report({source:'굿Buy',code:!choices.size&&!hints.length&&pages.some(p=>p.status==='fulfilled'&&/<a class="card" href="\/product\//.test(p.value))&&broadGoods(q)?'empty':pages.every(p=>p.status==='fulfilled'&&noResults.test(p.value)&&!p.value.includes('/product/'))?'empty':'unverified'})
 return rows
}

// These are discovery results, never evidence for an exact product match.
export async function tradeSearch(term:string,io:IO,wholesale:boolean,focus?:string):Promise<TradeResults>{
 const q=normalizeTradeQuery(term)
 if(privateQuery(term)||!validTerm(q))return {rows:[],blocked:[],sources:[]}
 const device=modelSearch(q)
 const search=device||nonDeviceIntent(q)?q:keywords(q),issues=new Map<string,TradeIssue>()
 // Keep one useful status per provider. A partial failure can coexist with
 // validated rows. A successful empty result must never hide a real error.
 const priority:IssueCode[]=['empty','unverified','format','unavailable','timeout','limit','blocked']
 function report(issue:TradeIssue){
   const prior=issues.get(issue.source)
   if(!prior||priority.indexOf(issue.code)>priority.indexOf(prior.code)||
      issue.code===prior.code&&(prior.partial&&!issue.partial||!prior.http&&issue.http))issues.set(issue.source,issue)
 }
 if(device&&!wholesale){
   const failures=new Map<string,number>()
   const result=await searchEquipment(q,async url=>{
     const html=await io.text(url)
     checkPage(html)
     return html
   },(name,err)=>{
     const issue=failure(name,err)
     if(issue.code!=='empty'&&issue.code!=='unverified')failures.set(name,(failures.get(name)||0)+1)
     report(issue)
   },focus)
   const {rows,cards,previous}=result
   const states=[...issues.values()].filter(s=>!['empty','unverified'].includes(s.code)||!rows.some(r=>r.provider===s.source))
   // One broken listing need not suppress checks of unrelated IDs. Require
   // independent detail evidence from this supplier in this batch. Keep
   // the failure visible, never retry this listing or soften a refusal.
   for(const issue of states){
     if(isolatedFailure(issue)&&failures.get(issue.source)===1&&
        [...rows,...previous].some(r=>r.provider===issue.source))issue.partial=true
   }
   const blocked=states.filter(s=>!s.partial&&!['empty','unverified'].includes(s.code)).map(s=>s.source)
   return {rows,blocked,sources:equipmentSources.filter(name=>!focus||focus.split(',').some(id=>id.startsWith(name+':'))),equipment:{cards,previous},...(result.pending?.length?{pending:result.pending}:{}),...(states.length?{issues:states}:{})}
 }
 const requested=focus?equipmentSelection(focus):[]
 if(focus&&(!requested.length||requested.some(id=>!id.startsWith('굿Buy:'))))return {rows:[],blocked:[],sources:[]}
 const selected=requested.map(id=>id.slice('굿Buy:'.length))
 const pending:PendingCheck[]=[]
 const hints:TradeCandidate[]=[]
 const photos:ListingPhoto[]=[]
 const supplierPictures:ListingPhoto[]=[]
 const jobs:{name:string;run:()=>Promise<TradeListing[]>}[]=[]
 if(wholesale&&!focus)for(const word of supplierTerms(search))jobs.push({name:'도매꾹',run:async()=>{
   const url=domeURL(word)
   if(!url)throw Error('unsupported query')
   const html=await io.text(url)
   checkPage(html)
   if(!html.includes('도매꾹')||!/검색\s*결과/.test(html))throw Error('format')
   const rows=supplierListings(q,html,Date.now(),supplierPictures)
   if(!rows.length)report({source:'도매꾹',code:html.includes('class="amtqty')?'unverified':noResults.test(html)?'empty':'format'})
   return rows
 }})
 if(!wholesale||!io.supplierOnly)jobs.push({name:'굿Buy',run:()=>related(hints,photos,q,search,io.text,wholesale,report,pending,selected,io.wide)})
 const results=await Promise.allSettled(jobs.map(j=>j.run()))
 const seen=new Map<string,TradeListing>(),conflicts=new Set<string>()
 for(const [i,r] of results.entries()){
   if(r.status==='rejected'){report(failure(jobs[i].name,r.reason));continue}
   for(const row of r.value){
     const prior=seen.get(row.url)
     if(prior&&(prior.quantity!==row.quantity||prior.amount!==row.amount||prior.title!==row.title)){
       conflicts.add(row.url)
       report({source:jobs[i].name,code:'unverified'})
     }else seen.set(row.url,row)
   }
 }
 const rows=[...seen.values()].filter(r=>!conflicts.has(r.url))
 photos.push(...supplierPhotos(rows,supplierPictures))
 const sources=[...new Set(jobs.map(j=>j.name))]
 const states=sources.flatMap(s=>{
   const issue=issues.get(s)
   if(!issue||['unverified','empty'].includes(issue.code)&&rows.some(row=>row.provider===s))return []
   return [issue]
 })
 const blocked=states.filter(s=>!s.partial&&s.code!=='unverified'&&s.code!=='empty').map(s=>s.source)
 // A prefix is not an identity proof. Suppress only the listing whose own
 // option passed verification, leaving other quantities and scents visible.
 const candidates=focus?hints:hints.filter(c=>!rows.some(r=>r.url===c.url||r.listing&&c.url===good+'/product/'+r.listing))
   .sort((a,b)=>typeScore(q,b.name)-typeScore(q,a.name)).slice(0,aisleSearch(q)?12:8)
 return {rows,blocked,sources,...(pending.length?{pending}:{}),...(photos.length?{photos}:{}),...(candidates.length?{candidates}:{}),...(states.length?{issues:states}:{})}
}
