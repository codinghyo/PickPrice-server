import {nonDeviceIntent,typeScore} from './query-intent.ts'
import {equipmentMatches,isEquipment} from './equipment.ts'
import {accepted,priceNote,privateQuery,sellerKey,type Match} from './live.ts'
import {currentQuote} from './value.ts'
import type {Price} from './shop.ts'

export type DealMode='retail'|'wholesale'
export type Deal={
 seller:string;title:string;provider:string;checkedAt:number;url:string
 amount:number;quantity:number;perPiece:number;kind:'wholesale'|'bundle'|'unknown'
 minOrder?:number;note?:string;grams?:number;ml?:number;perKg?:number;perL?:number
 listing?:string;series?:Match['series']
}
type Listing=(Price|Match)&{wholesale?:boolean;minOrder?:number}
const compact=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[\s·\-_().\[\],]/g,'')
// Category clues only. Never substitute a cut for the shopper's chosen
// product, or infer a brand, grade, weight or species from a quoted price.
const pork=/돼지고기|돼지(?:삼겹|목살|갈비|등심|안심|앞다리|뒷다리|항정살|전지|후지)|한돈|돈육|돈삼겹|돈목살|돈등심|돈안심|돈전지|돈후지|돈갈비|삼겹살|오겹살|항정살/
const beef=/[소쇠]고기|소(?:양지|갈비|등심|안심|목심|사태|차돌|우둔|채끝)|한우(?!물)|육우|우육(?!면)|우양지|우삼겹|우둔살|차돌박이|채끝살/
const otherMeat=/오리고기|오리로스|오리정육|양고기|양갈비/
const mealOrTool=/쌀국수|냉면|우동|육개장|국밥|곰탕|설렁탕|갈비탕|카레|육수|볶음밥|덮밥|죽$|만두|소스|양념장|닭갈비양념(?!육)|분말|시즈닝|가루|조미료|파우더|고기맛|고기향|사발면|라면|맛과자|육포|통조림|주먹밥|순금|반지|골드바|목걸이|양지사(?!태)|다이어리|수첩|노트|화분|꽃씨|식물|조화|인쇄|전단지|현수막|거치대|칼갈이|장갑|프라이팬|불판|그릴팬|슬라이서|포장용기|도마|보관함|절단기|모양|고기집|고깃집/
const localMeat=/(?:^|[^가-힣])국산|국내산/
function meatConditions(term:string,title:string){
 const q=compact(term),t=compact(title)
 if(localMeat.test(term)&&!localMeat.test(title))return false
 return ['냉장','냉동','무항생제','수입산'].every(word=>!q.includes(word)||t.includes(word))
}
const poultry=/(?:생닭|통닭|토종닭|백숙닭|삼계닭|육계닭|닭고기|영계|계육|닭(?:한마리|정육|가슴살|안심|다리|봉|윙|날개|북채|넓적다리|목살|볶음탕용|갈비용)|(?:백숙용|삼계탕용|닭도리탕용|냉장|냉동|생육|무항생제)닭|(?:raw|fresh|uncooked|whole)chicken)/
const processed=/불닭|치킨맛|닭고기맛|양념|치킨스톡|육수|강정|가라아게|순대|만두|떡볶이|볶음밥|닭죽|고기죽|죽$|튀김|카레|볶음면|가루|소시지|소세지|핫도그|후라이드|프라이드|닭꼬치|통조림|햄버거|햄$|어묵|닭가슴살볼|스테이크|샐러드|소스|시즈닝|파우더|구이(?!용)|구운|너겟|너깃|팝콘치킨|직화|훈제|수비드|슬라이스햄|스팀|즉석|치킨무|닭껍질|밀키트|간편식|도시락|라면|과자|스낵|맛집|기프티콘|교환권|찌개|삼계탕(?!용)|닭볶음탕(?!용)|치킨집|닭갈비(?!용)|옛날통닭|통닭집|바베큐|바비큐|fried|cooked|canned|roast|grilled|jerky/
const unrelated=/장난감|인형|모형|피규어|반려|강아지|동물용|댕댕이|고양이|애견|애묘|개껌|간식|사료|동결건조|트릿|펫|샴푸|비누|인생닭|장식|소품|봉제|키링|도서|레시피|조리기|조리도구|트레이|보관용기|스티커|쇼핑백|포장재|상자제작|닭장|화분|축산기자재|의상|마스크|모자|육계용|삼계탕재료|고무닭|고무장갑|catfood|dogfood|toy|petfood/
export function relatedChicken(term:string){
 if(typeof term!=='string'||!term||term.length>240)return false
 const s=compact(term)
 if(unrelated.test(s)||processed.test(s.replace(/uncooked/g,'raw'))||mealOrTool.test(s)||pork.test(s)||beef.test(s)||otherMeat.test(s))return false
 // A bare "통닭" often describes a cooked takeaway. It needs a raw-meat clue.
 if(s.includes('통닭')&&!/생닭|생통닭|냉장|냉동|원육|백숙|삼계|토종|무항생제|생육|도계/.test(s))return false
 return !s.includes('닭갈비')&&poultry.test(s)
}
export function chickenMatches<T extends {title:string}>(rows:readonly T[]):T[]{
 return rows.filter(t=>t&&typeof t.title==='string'&&relatedChicken(t.title))
}

type Measure={v:number;unit:'grams'|'ml'}
function measures(raw:string):Measure[]{
 const text=raw.normalize('NFKC').toLowerCase().replace(/(\d),(?=\d{3}(?:\s*[gmkl]|그|킬))/g,'$1')
 return [...text.matchAll(/(?:^|[^\d.])(\d{1,6}(?:\.\d{1,3})?)\s*(kg|g|ml|cc|l|킬로그램|그램|밀리리터|리터)(?![a-wyz])/g)]
 .map(m=>({unit:/^(?:kg|g|킬로그램|그램)$/.test(m[2])?'grams' as const:'ml' as const,
   v:Number(m[1])*(/^(?:kg|l|킬로그램|리터)$/.test(m[2])?1000:1)}))
}
const same=(a:Measure,b:Measure)=>a.unit===b.unit&&Math.abs(a.v-b.v)<.0001
const part=/닭(가슴살|안심|다리살|다리|윙|봉|북채|날개|목살|정육|넓적다리)/
const accessory=/장난감|인형|모형|고양이|반려동물|강아지|사료|키링|교환권|상품권|기프티콘|케이스|보호필름|충전기|거치대|스티커|레시피|맛과자|맛스낵/g
const nonFood=/냄비|그릇|접시|젓가락|조리기|찜기|식기|인덕션|홀더|뚜껑|전자레인지|포트|전기쿠커|주방용품|다용도볼|라면기|보관함|용기세트|라면용기|종이용기|편수|정리함|수납|도자기|판매대|덮개|마그넷|실리콘|누르개|키캡|스피너|보드게임|도서|문구|프레[첼젤]|스낵|과자|라면맛|라면스프|라면수프|라면소스|라면사리|모음전|단체행사/
const cup=/컵|사발|용기|왕뚜껑/
const bag=/봉지라면|봉지면|봉지|봉라면/
const rawHint=/생닭|원육|생육|무항생제|백숙|삼계탕용|냉장|냉동|통닭|토종닭|삼계닭|영계|닭볶음탕용|닭도리탕용|한마리|닭다리|닭북채|닭날개|닭윙|닭봉|닭안심|rawchicken|freshchicken/
const kitchen=/보관|슬라이서|스퀴시|스퀴지|말랑이|인덕션|거품기|조리기|트레이|뚜껑|디스펜서|으깨기|스텐|찜기|조리도구|정리|수납|모양|키친|물기제거|전용기|홀더|파우치|수거|핸들|브러시|용기|저그|비누|빨대|젤리|비닐|가방|보냉|쿠션|열쇠|필통/
const drinkAccessory=/생수통|생수컵|생수병|우유병|우유맛|유리병|공병|물통|빨대|맛분말|컵|머그|텀블러|보틀|가루|유리잔|크림|샴푸|로션|과자|사탕|우유빵/
function grocery(q:string,t:string,found:Measure[]){
 if(kitchen.test(q))return true
 if(q.includes('종이컵')&&/받침|뚜껑|홀더|디스펜서|정리|수거|자석|수납|보관/.test(t))return false
 if(/생수|우유/.test(q)&&!drinkAccessory.test(q)){
   if(!found.some(m=>m.unit==='ml')||kitchen.test(t)||drinkAccessory.test(t))return false
 }
 if(q.includes('두부')&&!/모래|어묵|조림|찌개|마파|과자/.test(q)){
   if(!found.some(m=>m.unit==='grams')||kitchen.test(t)||
      /모래|모찌|사료|조림|두부빵|칼|어묵|마파|두부찌개(?!용)|피쉬볼|두부과자|두부면|키트|밀키트/.test(t))return false
 }
 if(/^(달걀|계란)(\d+(구|개|알|판))?$/.test(q)){
   if(kitchen.test(t)||/계란말이|계란찜|계란빵|팬|스낵|가루|분말|계란과자|흰자|노른자/.test(t)||!/\d+(구|알|판|개입)/.test(t))return false
 }
 return true
}
function titleTokens(term:string){
 return term.normalize('NFKC').toLowerCase()
   .replace(/\d+(?:\.\d+)?\s*(?:kg|g|ml|cc|l|그램|킬로그램|밀리리터|리터|개입|개|팩|봉|마리)(?![a-z])/g,' ')
   .replace(/[^가-힣a-z0-9]+/g,' ').trim().split(/\s+/)
   .filter(w=>w&&!/^(?:낱개|단품|도매|도매가|업소용|대용량|대량|묶음|국산|국내산|냉장|냉동|판매|구매)$/.test(w))
}
function meatMatch(term:string,title:string,found:Measure[]){
 const words=titleTokens(term),q=words.join(''),t=compact(title)
 // A deliberate query for a sauce, a diary or a cooking utensil is a
 // different intent and must still work through the normal text filter.
 if(mealOrTool.test(q)||unrelated.test(q))return
 if(!meatConditions(term,title)||mealOrTool.test(t)||unrelated.test(t))return false
 const isPork=pork.test(t),isBeef=beef.test(t),isDuck=/오리고기|오리로스|오리정육/.test(t)
 const chickenRibs=/닭갈비(?!용|맛)/.test(t)
 const isChicken=chickenRibs||poultry.test(t)
 if([isPork,isBeef,isChicken,otherMeat.test(t)].filter(Boolean).length>1)return false
 if(q.includes('닭갈비')){
   if(q.includes('닭갈비용')?!t.includes('닭갈비용'):!chickenRibs)return false
 }else if(!chickenRibs&&processed.test(t)&&!processed.test(q))return false
 const brisket=t.includes('양지')&&(isBeef||/양지머리|국거리|정육/.test(t)||found.some(m=>m.unit==='grams'))
 if(q.includes('양지')&&(!brisket||isPork||isChicken||otherMeat.test(t)))return false
 if(q==='육류'||q==='축산물')return isPork||isBeef||brisket||otherMeat.test(t)||chickenRibs||relatedChicken(title)
 // Resolve broad species aliases while requiring all remaining qualifiers.
 // "한돈" and "한우" themselves are narrower than the species.
 let rest=words.join(' ')
 if(/(^| )소 ?양지/.test(rest))rest=rest.replace(/소 ?양지/,'소고기 양지')
 if(/(^| )돼지 (?=목살|갈비|안심|등심|삼겹살)/.test(rest))rest=rest.replace('돼지 ','돼지고기 ')
 for(const [word,match] of [[/돼지고기|돈육/,isPork],[/[소쇠]고기|우육/,isBeef],[/오리고기/,isDuck]] as const){
   if(!word.test(rest))continue
   if(!match)return false
   rest=rest.replace(word,'')
 }
 return rest.split(' ').every(word=>t.includes(word))
}
// Only a related-result filter. Never use this as proof of identical SKUs.
export function relevantTitle(term:string,title:string){
 if(typeof term!=='string'||typeof title!=='string'||!title||title.length>240||privateQuery(term))return false
 if(isEquipment(term))return equipmentMatches(term,title)
 const q=compact(term),t=compact(title)
 const wanted=measures(term),found=measures(title)
 if(wanted.length===1&&!found.some(u=>same(wanted[0],u)))return false
 const relevance=typeScore(term,title)
 if(relevance)return relevance>0
 if(/육류|축산물|돼지고기|한돈|돈육|[소쇠]고기|우육|한우|양지|오리고기|양고기|닭갈비|삼겹살|오겹살|돼지목살|돼지갈비|^목살|갈비살|항정살/.test(q)){
   const meat=meatMatch(term,title,found)
   if(meat!==undefined)return meat
 }
 if(relatedChicken(term)){
   const cut=q.match(part)
   if(!relatedChicken(title)||cut&&!t.includes(cut[0])||
     /슬라이서|꼬기칩|데리야끼|꼬치|꼬지|그릴|허브|스파이시|페퍼|델리미트|치킨슬라이스|가공육|닭가슴살칩|육포|통조림/.test(t))return false
   if(q.includes('생닭')&&!rawHint.test(t))return false
   // A broad "생닭" can suggest cuts. An explicit whole bird, origin,
   // freshness condition or named producer is a constraint, not a hint.
   if(/통닭|한마리|\d마리|wholechicken/.test(q)&&
      (part.test(t)||!/통닭|한마리|\d마리|wholechicken/.test(t)))return false
   if(!meatConditions(term,title))return false
   for(const condition of ['토종닭','하림','마니커','참프레','올품','체리부로']){
     if(q.includes(condition)&&!t.includes(condition))return false
   }
   return true
 }
 if((t.match(accessory)||[]).some(word=>!q.includes(word)))return false
 if(!grocery(q,t,found))return false
 if(/^(달걀|계란)(\d+(구|개|알|판))?$/.test(q))return t.replace(/달걀/g,'계란').includes(q.replace('달걀','계란'))
 if(/^포장(박스|상자)$/.test(q))return /(?:포장용?|골판지|택배)(박스|상자)/.test(t)&&!/테이프|칼날|커터|재단기|절단기|접착기|포장기|스티커|제작|인쇄|도안/.test(t)
 if(q.includes('라면')&&!nonFood.test(q)){
   if(nonFood.test(t)||/계량컵|계량기|조리컵/.test(t)||bag.test(q)&&cup.test(t)||cup.test(q)&&!cup.test(t))return false
   if(q.includes('진라면')&&/매운맛|순한맛/.test(q)){
     const flavour=(s:string)=>s.match(/약간매운맛|아주매운맛|매운맛|순한맛/)?.[0]
     if(flavour(q)!==flavour(t)||/plus|플러스/.test(q)!==/plus|플러스/.test(t)||
         t.includes('순한맛')&&t.includes('매운맛'))return false
   }
   if(/^(컵|봉지|봉)?라면$/.test(q)){
     if(bag.test(q)&&!bag.test(t)&&!/\d+(?:g|봉)/i.test(t))return false
     return /라면|사발면|불닭볶음면|너구리|안성탕면|짜파게티|진짬뽕|왕뚜껑|스낵면|팔도비빔면/.test(t)
   }
 }
 const tokens=titleTokens(term)
 return tokens.join('').length>=2&&tokens.some(w=>/[가-힣a-z]/.test(w))&&tokens.every(w=>t.includes(w))
}

const integer=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=1&&n<=9999
function minimum(text:string,stated?:number){
 const numbers=new Set<number>()
 if(stated!==undefined)numbers.add(stated)
 for(const m of text.matchAll(/(?:최소(?:주문|구매|발주)?(?:수량)?[:：]?(\d+)(?:개|봉|마리|팩|병|캔|통|박스|세트)|(\d+)(?:개|봉|마리|팩|병|캔|통|박스|세트)이상(?:구매|주문|발주))/g))numbers.add(Number(m[1]||m[2]))
 const n=[...numbers][0]
 if(numbers.size>1||numbers.size&&!integer(n))return null
 return n
}

function unitSize(title:string,quantity:number,requestedSize:string){
 const expected=measures(requestedSize),found=measures(title)
 const first=found[0]
 if(expected.length>1)return
 if(!first)return expected[0]
 if(found.length>1){
   // A repeated total and individual declaration must reconcile exactly.
   if(found.length!==2||!/(?:x|[×*])\s*\d/i.test(title))return
   const each=found[0].v<found[1].v?found[0]:found[1]
   if(!same({...each,v:each.v*quantity},found[0]===each?found[1]:found[0]))return
   return each
 }
 if(/(?:총(?:중량|용량|내용량)?|합계|전체중량)\s*[:：]?\s*\d/.test(title)||
   quantity>1&&/\d+\s*마리/.test(title)&&!/[x×*]|마리당|한\s*마리/.test(title))return
 return first
}

// Capacity describes the empty item, not a quantity of liquid for sale.
// Keep the printed size for matching, but do not price a carton of cups by L.
const containers=/(?:종이|플라스틱|일회용|다회용|테이크아웃|아이스|계량|투명|유리|머그)컵|(?:쓰레기|종량제|분리수거|재활용|배접)봉투|(?:포장|다회용|배달|밀폐|소분|보관|일회용)용기|지퍼백|텀블러|공병|빈병/

function offer(row:Listing,size:string,now:number):Deal|undefined{
 if(!row||('asOf' in row&&row.asOf)||row.channel||!integer(row.quantity)||!row.checkedAt||!row.url||
    typeof row.title!=='string'||typeof row.seller!=='string'||typeof row.provider!=='string'||
    !accepted(row as Match)||!currentQuote(row,now)||!sellerKey(row.seller))return
 const {amount,quantity,seller,title,url,provider,checkedAt}=row
 const note=typeof row.note==='string'?priceNote(row.note)?.trim():undefined
 const batch=note?.match(/^최소\s*([1-9]\d{0,3})\s*묶음\s*·\s*묶음당\s*([1-9]\d{0,3})\s*개$/)
 // A wholesale listing may quote a whole minimum order. Its printed size
 // and pack count describe only one bundle, not all ordered bundles.
 if(batch&&Number(batch[1])*Number(batch[2])!==quantity)return
 const perBatch=batch?Number(batch[2]):quantity
 const details=compact(title+' '+(row.note||''))
 if(!title.trim()||!provider.trim()||title.length>300)return
 if(/최소(?:주문|구매|발주)?(?:수량)?[:：]?\d+(?:kg|g|ml|l|원)/.test(details))return
 // Mismatched pack counts would make both the unit and total misleading.
 const counts=[...title.normalize('NFKC').replace(/(\d),(?=\d{3}(?!\d))/g,'$1')
   .matchAll(/(\d{1,5})\s*(?:개입|봉지|마리|팩|개|병|캔|봉)(?=$|[\s,;()×*])/g)]
 if(counts.some(m=>Number(m[1])!==perBatch&&!(row.wholesale&&row.minOrder===quantity&&m[1]==='1'&&!batch)))return
 if(/로그인후|회원전용|회원가|회원만|사업자인증후|가입후|가격문의|별도문의|견적문의|가격미공개|품절|판매종료|판매중지|할인쿠폰|쿠폰적용|카드할인|골라담기|랜덤|사은품|증정|\d\+\d/.test(details))return
 const minOrder=minimum(details,row.minOrder)
 if(minOrder===null||minOrder&&minOrder>quantity)return
 const explicit=row.wholesale===true||row.wholesale===undefined&&
   !/도매아님|도매가아님|도매문의|도매급|도매가보다|도매가수준|도매시장/.test(details)&&
   /도매가격|도매가|도매판매|도매전용|도매상품|사업자전용|b2b전용/.test(details)
 const kind=explicit?'wholesale':quantity>1?'bundle':'unknown'
 const measured=isEquipment(title)||nonDeviceIntent(title)?undefined:unitSize(title,perBatch,size)
 const ref=measures(size)
 if(ref.length>1||ref.length&&(!measured||!same(measured,ref[0])))return
 const perPiece=amount/quantity
 const deal:Deal={seller,title,url,provider,checkedAt,amount,quantity,kind,perPiece}
 if(minOrder)deal.minOrder=minOrder
 if(batch&&minOrder===quantity||provider==='굿Buy'&&note?.startsWith('선택 옵션 총액 · 모델명 '))deal.note=note
 if(measured?.v&&!(explicit&&measured.unit==='ml'&&containers.test(compact(title)))){
   if(measured.unit==='grams'){deal.grams=measured.v;deal.perKg=1000*perPiece/measured.v}
   else{deal.ml=measured.v;deal.perL=1000*perPiece/measured.v}
 }
 return deal
}

// Input is already matched merchandise; do not promote related photos here.
// Amount always covers the original seller quantity. Postage is never added.
export function dealOffers(rows:readonly Listing[],mode:DealMode,size='',now=Date.now()):Deal[]{
 const deals=rows.map(t=>offer(t,size,now)).filter((d):d is Deal=>!!d&&
   (mode==='wholesale'?d.kind!=='unknown':d.kind!=='wholesale'))
 const weight=deals.every(t=>t.perKg!==undefined)
 const liquid=deals.every(t=>t.perL!==undefined)
 const unit=(t:Deal)=>weight?t.perKg!:liquid?t.perL!:t.perPiece
 const preferred=(t:Deal)=>mode==='wholesale'?t.kind==='wholesale':t.quantity===1
 deals.sort((a,b)=>Number(preferred(b))-Number(preferred(a))||unit(a)-unit(b)||
   a.amount-b.amount||b.checkedAt-a.checkedAt)
 const shops=new Set<string>()
 return deals.filter(t=>{
   const key=sellerKey(t.seller)
   if(shops.has(key))return false
   shops.add(key)
   return true
 })
}

// A category can have many different products from a single shop. Keep the
// cheapest quote for each distinct option without conflating pack counts,
// units, decimals, purchase conditions or sellers. Exact comparison is separate.
export function discoveryOffers(rows:readonly Listing[],mode:DealMode,now=Date.now()):Deal[]{
 const unique=new Map<string,Deal>()
 for(const row of rows){
   const d=offer(row,'',now)
   if(!d||(mode==='wholesale'?d.kind==='unknown':d.kind==='wholesale'))continue
   // Normalize interchangeable bag counts only after a printed noodle
   // weight. A multipack, a cup, a different flavour and a different
   // minimum order each remain separate options.
   let title=d.title.normalize('NFKC').toLowerCase().replace(/\s+/g,'')
   if(title.includes('라면')&&!cup.test(title)){
     title=title.replace(/(\dg)[x*×]?(\d+)(?:개입|개|봉지|봉)$/,'$1×$2봉')
   }
   const identity=d.kind==='unknown'&&(isEquipment(d.title)||d.provider==='텐바이텐'||d.provider==='예스24')?['listing' in row?row.listing:undefined,d.url]:undefined
   const key=JSON.stringify([sellerKey(d.seller),d.kind,title,d.quantity,d.minOrder,d.note,identity])
   const prior=unique.get(key)
   if(prior&&(prior.amount<d.amount||prior.amount===d.amount&&prior.checkedAt>=d.checkedAt))continue
   if('listing' in row&&row.listing&&/^[1-9]\d{0,10}$/.test(row.listing))d.listing=row.listing
   if('series' in row&&Array.isArray(row.series)&&row.series.length>1&&row.series.length<=90&&
     row.series.every((point,i,all)=>point&&Number.isSafeInteger(point.p)&&point.p>0&&point.p<=99999999&&
       Number.isSafeInteger(point.t)&&point.t>0&&point.t<=d.checkedAt+600000&&(!i||point.t>all[i-1].t)))d.series=row.series
   unique.set(key,d)
 }
 const sorted=(list:Deal[])=>{
   const unit=list.every(t=>t.perKg!==undefined)?'perKg':list.every(t=>t.perL!==undefined)?'perL':'perPiece'
   return list.sort((a,b)=>a[unit]!-b[unit]!||a.perPiece-b.perPiece||a.amount-b.amount||b.checkedAt-a.checkedAt)
 }
 const deals=[...unique.values()]
 return [...sorted(deals.filter(d=>d.kind!=='bundle')),...sorted(deals.filter(d=>d.kind==='bundle'))]
}
