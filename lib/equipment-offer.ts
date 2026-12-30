import {catalogHistory,optionText,restrictedPrice,selectedOptionTotal} from './coupang.ts'
import {audioBrand,equipmentCategory,equipmentBrand,equipmentModel,modelSearch,peripheralHint,modelSection} from './equipment.ts'
import {decodeText,privateQuery,type Match} from './live.ts'
import {listingPhotoIndex as equipmentPhotoIndex} from './listing-photo.ts'
export {equipmentPhotoIndex}

// Navigation labels from GoodBuy's public /category/digital, /category/sports
// directory. A directory is a second retrieval path, never evidence that a
// specific product matches. Keep keyword search alongside these source-specific IDs.
const digital:Record<string,number>={
 게임기:395267,닌텐도스위치:395267,플레이스테이션:395267,엑스박스:395267,게임패드:395267,
 음향기기:178399,백색소음기:178399,보이스레코더:178432,CD플레이어:178423,카세트플레이어:178423,
 MP3플레이어:178423,라디오:178423,홈시어터:178413,PC주변기기:497220,웹캠:497220,USB허브:497220,
 PC부품:497198,그래픽카드:497198,저장장치:497159,외장SSD:497159,외장하드:497159,하드디스크:497159,SSD:497159,
 내비게이션:178489,블랙박스:178489,스마트밴드:497252,충전기:497261,보조배터리:497261,
 도어락:178667,비디오폰:178667,초인종:178667,칫솔살균기:178685,보풀제거기:178658,구강세정기:178722,
 식품건조기:465014,에그찜기:445803,슬로우쿠커:445803,가스레인지:445844,주방저울:445827,
 전기장판:247548,라디에이터:247553,전동킥보드:497256,비데:178739,
 안마의자:509621,안마기:178715,건강기구:178713,혈압계:178748,체중계:178746,
 냉장고:403247,김치냉장고:403250,냉동고:403251,세탁기:486734,건조기:227847,
 청소기:413352,로봇청소기:413355,에어컨:227822,선풍기:388046,제습기:238886,
 난방기:247553,의류관리기:486736,헤어드라이어:333478,다리미:178658,전동칫솔:178722,
 주방가전:445736,에어프라이어:510536,전기밥솥:445737,식기세척기:445753,믹서기:445758,
 인덕션:445748,정수기:445809,음식물처리기:465016,태블릿:497245,노트북:497135,
 컴퓨터:497136,데스크탑:497136,모니터:510541,프린터:497181,키보드:497146,마우스:497143,
 휴대폰:429617,스마트워치:497252,이어폰:178401,헤드폰:178405,스피커:178409,마이크:178438,
 카메라:178548,빔프로젝터:178481,생활가전:178627
}
const sport:Record<string,number>={
 운동기구:329279,러닝머신:329279,실내자전거:329279,로잉머신:329279,스텝퍼:329279,
 아령:329251,케틀벨:329251,철봉:329251,벤치프레스:329251
}
const choices:[RegExp,number][]=[
 [/미니냉장고/,403249],[/1도어냉장고/,403248],[/3도어|4도어|양문형/,403246],
 [/스탠드(?:형)?에어컨/,227821],[/창문형/,227826],[/이동식에어컨/,227827],
 [/핸디청소기/,413358],[/물걸레청소기/,413356],[/미니pc/i,497140],[/일체형pc/i,497138]
]
const productFamilies:[RegExp,number][]=[
 [/^SM[SAF]\d{3}/,429617],[/^SM[XT]\d{3}/,497245],
 [/^(?:CMSD|EPMAL|LSX|CMC[AX]?)\d/,509621],[/^(?:WF|WA)\d{1,2}[A-Z]|^F\d{1,2}W[A-Z]/,486734],
 [/^(?:AR|SQ)\d{2}[A-Z]/,227822],[/^(?:AF|FQ)\d{2}[A-Z]/,227821],[/^(?:RF|RS|RT)\d{2}[A-Z]/,403247]
]
export function equipmentDirectory(q:string):string|undefined{
 if(!modelSearch(q))return
 const label=equipmentCategory(q)||peripheralHint(q)||modelSection(q)
 const brand=equipmentBrand(q)
 const code=equipmentModel(q)
 const s=q.replace(/\s/g,'')
 if(sport[label])return 'https://goodbuy.im/category/sports?c='+sport[label]
 // Generic manufacturer searches can lead to very different categories.
 // Use a secondary brand route only for specialist manufacturers.
 const id=choices.find(([pattern])=>pattern.test(s))?.[1]||
   ((!label||label==='마이크')&&audioBrand(q)&&178399)||digital[label]||
   (!label&&brand==='로지텍'&&497142)||
   (!label&&productFamilies.find(([pattern])=>pattern.test(code))?.[1])||
   (!label&&/^(?:코지마|바디프랜드|세라젬|휴테크|브람스|누하스)$/.test(brand)&&509621)
 if(id)return 'https://goodbuy.im/category/digital?c='+id
}

const unavailable=/품절|판매종료|구매불가|판매중지|판매중단|가격문의|로그인후|사업자전용|사업자만|최소구매|미공개|옵션가|랜덤|택일|사은품|증정|골라담|렌탈|렌털|렌트|대여|구독|(?<!무)약정|할부|월납|월요금|월[₩￦]?[\d,]+원|후속모델|대체발송|색상선택형|랜덤발송|보상판매|중고|리퍼|전시품|반품상품|설치비만|설치비용만|부품만|본체미포함|본체제외|가격상담|계약금|예약금|지원금|통신사개통|[\d]\+\d|(?:^|[^0-9])(?:[2-9]|[1-9]\d+)(?:대|개|세트)(?![가-힣])/
function restriction(text:string){
 const key=text.normalize('NFKC').replace(/\s+/g,'')
 if(/품절|판매종료|구매불가|판매중지|판매중단|재입고예정/.test(key))return '품절 또는 판매 중단'
 if(/렌탈|렌털|랜탈|렌트|대여|구독|할부|월납|월요금|월[₩￦]?[\d,]+원|매월|월정액|약정금|선납금|계약금|예약금|보증금|rental|leasepayment/i.test(key))return '렌탈·분할 결제 또는 선납 조건'
 if(/설치(?:비용?|서비스|공사)(?:만|전용|상품|별도|추가)|별도설치비|추가설치비|설치비[:：]?[₩￦]?[1-9]|이전설치|설치권|시공비|기본설치미포함|설치비미포함|설치비불포함|설치비제외/.test(key))return '설치비 또는 설치 상품 조건 확인 필요'
 if(/부품(?:만|용|단독|별매)|부속품만|교체용|호환용|리모컨만|필터만|본체(?:미포함|제외|별매|없음)|실외기(?:만|별매|미포함)|실내기만|소모품|액세서리|교체필터/.test(key))return '본체 포함 여부 미확인'
 if(/회원|쿠폰|카드사|청구할인|신용카드|제휴카드|멤버십|신규가입|첫구매|포인트차감|캐시백|조건부|요금제|번호이동|기기변경|결합할인|사전예약|옵션추가금|추가금액|최소주문|택일|부터판매/.test(key)||restrictedPrice([key]))return '조건 없는 일시불 가격 미확인'
 if(unavailable.test(key))return '새 상품 단일 구매 조건 미확인'
 return ''
}
function unsafe(name:string){
 return privateQuery(name)||!!restriction(name)
}

// Only follow a public, same-origin detail ID. Never promote a list price,
// an option count, chart minimum or rating to a comparable offer.
export function equipmentCards(html:string,photos=equipmentPhotoIndex()){
 const cards=new Map<string,string>()
 const hints=new Map<string,number|undefined>()
 const conflicts=new Set<string>()
 if(typeof html!=='string'||html.length>4500000)return []
 for(const [,id,card] of html.matchAll(/<a class="card" href="\/product\/([1-9]\d{0,10})">([\s\S]*?)<\/a>/g)){
   if(card.length>20000||!card.includes('>쿠팡<')||/<a\b/i.test(card))continue
   const titles=[...card.matchAll(/<div class="name">([^<]{1,180})(?:<span class="opt">([\s\S]{1,280}?)<\/span>)?<\/div>/g)]
   if(titles.length!==1){photos.observe(id,card,'','');continue}
   const [,base,opt]=titles[0]
   const label=decodeText(base)
   const name=[label,optionText(opt||'').replace(/^-\s*/,'')].filter(Boolean).join(' ')
   photos.observe(id,card,label,name)
   const badges=decodeText(card.replace(/<[^>]+>/g,' '))
   if(unsafe(name)||unavailable.test(badges.replace(/\s/g,''))||restrictedPrice([badges]))continue
   if(cards.has(id)&&cards.get(id)!==name)conflicts.add(id)
   // Internal scheduling only. A unique directory price alongside the name
   // helps spread detail checks across budgets. It is never a Match.
   const price=card.match(/<\/div><div><span class="price">₩([1-9]\d{0,2}(?:,\d{3}){0,2})<\/span>(?:<span class="list-price">₩[\d,]+<\/span>)?<\/div><div class="meta">/)?.[1]
   const hint=price&&card.split('class="price"').length===2?Number(price.replaceAll(',','')):undefined
   hints.set(id,!hints.has(id)||hints.get(id)===hint?hint:undefined)
   cards.set(id,name)
 }
 return [...cards].filter(([id])=>!conflicts.has(id)).map(([id,name])=>{
   const thumbnail=photos.get(id,name),orderHint=hints.get(id)
   return {id,name,...(thumbnail?{thumbnail}:{}),...(orderHint?{orderHint}:{})}
 })
}

const plain=(s:string)=>decodeText(s.replace(/<[^>]+>/g,' '))
// A selected wireless device can disclose two distinct certification
// numbers. Only an explicit main-device label can disambiguate a receiver.
function mainDevice(value:string,kind:string){
 const fields=value.split(/[,，/;|]/).map(s=>s.trim())
 const label=kind==='마우스'?'마우스':'키보드'
 const receiver=/^(?:리시버|수신기|동글)\s*[:：]\s*([A-Z0-9-]+)$/i
 const body=fields.filter(part=>!receiver.test(part))
 if(body.length===fields.length)return
 const code=fields.find(part=>receiver.test(part))!.match(receiver)![1]
 if(!equipmentModel(code)||body.length+1!==fields.length)return
 if(!body.length)return {main:'',receiver:equipmentModel(code)}
 const chosen=body.at(-1)?.match(/^(마우스|키보드|본품|본체)\s*[:：]\s*([A-Z0-9-]+)$/i)
 if(!chosen||!['본품','본체',label].includes(chosen[1])||body.length>2)return
 if(body.length===2&&/\d/.test(body[0])&&equipmentModel(body[0])!==equipmentModel(chosen[2]))return
 return {main:chosen[2],receiver:equipmentModel(code)}
}

function fieldModel(value:string){
 // Some disclosures print a spaced model followed by its compact
 // certification code. The compact string must actually agree.
 const pair=value.match(/모델명\s*[:：]\s*([A-Z0-9-]+(?:\s+(?:PRO|PLUS|MAX|MINI))?)\s*(?:Mechanical\s*)?(?:Keyboard|Mouse)?\s*[ㅣ|]\s*인증\s*[:：]\s*([A-Z0-9-]+)$/i)
 if(pair&&pair[1].replace(/\s/g,'').toUpperCase()===pair[2].toUpperCase()&&!/\d/.test(value.slice(0,pair.index)))return pair[2]
 // A short code is usable in a labelled model field. A matching
 // stand-alone token in ordinary marketing copy is insufficient.
 const short=value.match(/(?:^|\s)([A-Z]{2,3})\s?(\d)$/)
 if(short&&!/\d/.test(value.slice(0,short.index))&&equipmentModel(short[1]+short[2]))return short[1]+short[2]
 return value
}

// "품명 및 모델명" may be "retail name / regulatory code". The model
// field must independently repeat the exact right-hand code. Never use
// this to match an alias to a different seller or an unrelated title.
function nameAndCode(name:string,kind:string,value:string,dedicated:string){
 const parts=value.split(/\s*\/\s*/)
 if(parts.length!==2||parts[1]!==dedicated||!equipmentModel(dedicated)||/\d/.test(name))return false
 const heading=parts[0]
 if(!equipmentModel(heading)||equipmentCategory(heading)!==kind||!equipmentBrand(name)||
    equipmentBrand(name)!==equipmentBrand(heading)||/[,，;|+·ㆍ]/.test(heading))return false
 const words=name.toUpperCase().split(/\s+/)
 const other=heading.toUpperCase().split(/\s+/)
 const added=other.filter(w=>!words.includes(w))
 return words.length>=4&&words.every(w=>other.includes(w))&&added.length===1&&
   equipmentModel(added[0])===equipmentModel(heading)
}

// Recover a uniquely printed part code from a selected option when the
// heading has a family prefix. Reject unrelated IDs and neighbouring options.
function selectedModel(title:string,option:string){
 if(!option||!title.endsWith(' '+option)||/[,/;|+]/.test(option))return ''
 const heading=title.slice(0,-option.length).trim()
 const parts=option.toUpperCase().match(/[A-Z0-9]+(?:-[A-Z0-9]+)*/g)?.filter(s=>equipmentModel(s))||[]
 if(parts.length!==1)return ''
 const sku=parts[0],code=equipmentModel(sku)
 if(!sku.includes('-')||code.length<5)return ''
 const base=equipmentModel(heading)
 if(!base)return /\d/.test(heading)?'':sku
 if(code.length>=6&&base.startsWith(code)&&base.length>=code.length+4){
   return heading.toUpperCase().match(/[A-Z0-9]+(?:-[A-Z0-9]+)*/g)?.find(s=>equipmentModel(s)===base)||''
 }
 if(base.length>=3&&code.startsWith(base)&&/^[A-Z]$/.test(code[base.length])&&sku.startsWith(base)&&
    new RegExp('\\b'+base+'\\s+'+code[base.length]+'[A-Z]+\\b','i').test(heading))return sku
 return ''
}

// GoodBuy renders the letter X inside some model codes as the option
// separator in the heading only (e.g. ABX123 -> AB × 123). Reproduce
// that display transform in one direction. The actual option must still
// match the listing and, where present, the selected table row exactly.
function splitLetterX(block:string,caption:string){
 const header=block.match(/<h1>([^<]{1,180})<span class="h1-option">([\s\S]{1,280}?)<\/span><\/h1>/)
 const detail=block.match(/<div class="detail-option">([\s\S]{1,320}?)<\/div>/)
 if(!header||!detail)return
 const raw=plain(detail[1]).replace(/^옵션\s*:\s*/,'')
 if(!/(?:[A-Za-z]X|X[A-Za-z]|[A-Za-z] X [A-Za-z])/.test(raw)||
    /\d\s*[xX×]\s*\d|[xX×]\s*\d+\s*(?:개|대|세트|팩|묶음)|(?:^|\s)X\s*\d+(?:\s|$)/.test(raw))return
 const formatted=raw.split(/[X×]/).map(v=>v.trim()).filter(Boolean).join(' × ')
 if(raw===formatted||formatted!==plain(header[2]))return
 const base=plain(header[1]),option=optionText(raw)
 if(base+' '+option!==caption)return
 return {heading:base+' '+optionText(header[2]),option}
}
type Inspection={offer?:Match;reason?:string;specs?:{label:string;value:string}[]}
export function inspectEquipmentOffer(html:string,id:string,name:string,now=Date.now(),keepSpecs=false):Inspection{
 if(typeof html!=='string'||html.length>4500000||typeof name!=='string'||privateQuery(name))return {reason:'상품 상세 형식 미확인'}
 const risk=restriction(name)
 if(risk)return {reason:risk}
 if(html.includes('<dt>마지막 확인가</dt>')||html.includes('class="stale-notice"'))return {reason:'이전 확인가'}
 if((html.match(/<h1>/g)||[]).length!==1||(html.match(/<dt>현재가<\/dt>/g)||[]).length!==1)return {reason:'상품명 또는 단일 현재가 미확인'}
 const badge=html.match(/<div class="detail-info"><div class="badge-row">([\s\S]{1,900}?)<\/div>\s*<h1>/)
 if(!badge||!badge[1].includes('>쿠팡<'))return {reason:'쿠팡 판매처 표시 미확인'}
 // Only the selected purchase block, not recommendations, historic lows,
 // reviews or neighbouring options, describes this price.
 const body=html.slice(badge.index, (badge.index||0)+20000)
 const end=body.indexOf('</dd>',body.indexOf('<dt>현재가</dt>'))
 if(end<0||!body.slice(0,end).includes('<dt>현재가</dt>'))return {reason:'선택 옵션 현재가 위치 미확인'}
 const purchase=body.slice(0,end+5)
 if(/<a class="card"|<table class="opt-table"|<script\b/.test(purchase))return {reason:'선택 상품 가격 근거 미확인'}
 const terms=body.slice(end+5,end+1505).split(/<dt>|<\/dl>|<\/section>|<section\b|<table\b|<a class="card"|<script\b|<dl class="spec-list"|class="(?:related|recommend|review)/i,1)[0]
 const blocked=restriction(plain(purchase+' '+terms))
 if(blocked)return {reason:blocked}
 let why=''
 const split=name.includes('X')?splitLetterX(purchase,name):undefined
 const sale=selectedOptionTotal(html,id,split?.heading||name,now,reason=>{why=reason})
 if(!sale)return {reason:why||'단일 상품 총액 미확인'}
 const option=split?.option||sale.option
 const {url,amount,checkedAt,stale}=sale
 const price=amount.toLocaleString('en-US')
 const visible=purchase.match(/<div class="detail-price(?: low)?">₩([\d,]+)<\/div>/)?.[1]
 if((purchase.match(/class="detail-price\b/g)||[]).length!==1||visible!==price)return {reason:'표시 가격과 현재가 불일치'}
 const direct=purchase.match(/<a class="buy-btn" href="([^"]+)"/)?.[1]
 if(purchase.includes('class="buy-btn"')&&(direct!=='/api/go?u='+encodeURIComponent(url)||(purchase.match(/class="buy-btn"/g)||[]).length!==1))return {reason:'선택 상품과 구매 링크 불일치'}
 const options=[...purchase.matchAll(/<div class="detail-option">([\s\S]*?)<\/div>/g)]
 if(options.length>1||options.length!==(purchase.match(/class="detail-option"/g)||[]).length||
   options.length&&optionText(options[0][1]).replace(/^옵션\s*:\s*/,'')!==option)return {reason:'선택 옵션과 상세 표시 불일치'}
 if(html.includes('class="opt-table"')){
   const selected=[...html.matchAll(/<tr class="opt-current" aria-current="true">([\s\S]{1,1000}?)<\/tr>/g)]
   if(selected.length!==1)return {reason:'판매 옵션 선택 상태 미확인'}
   const row=selected[0][1]
   const label=row.match(/<span class="opt-name">([^<>]+)<\/span>/)?.[1]
   if(!label||optionText(label)!==(option||'기본 옵션'))return {reason:'선택 옵션과 옵션표 불일치'}
   const condition=restriction(plain(row))
   if(condition)return {reason:condition}
   if((row.match(/class="opt-price"/g)||[]).length!==1||!row.includes('<td class="opt-price">₩'+price+'</td>'))return {reason:'옵션표와 현재가 불일치'}
 }
 const specs=html.match(/<dl class="spec-list">([\s\S]{1,16000}?)<\/dl>/)?.[1]||''
 if(html.includes('class="spec-list"')&&(!specs||(html.match(/class="spec-list"/g)||[]).length!==1))return {reason:'선택 상품 규격표 미확인'}
 const kind=equipmentCategory(name)
 const peripheral=kind==='마우스'||kind==='키보드'
 const printed=equipmentModel(name)
 const selected=peripheral&&!printed?selectedModel(name,option):''
 const named=printed||equipmentModel(selected)
 let receiver='',primary=false
 let model='',display=''
 const fields=Array.from(specs.matchAll(/<dt>([^<]+)<\/dt><dd>([\s\S]*?)<\/dd>/g),
   ([,field,raw])=>({key:field.replace(/\s/g,''),raw:plain(raw)}))
 const dedicated=fields.filter(f=>/^(?:모델명|모델번호)$/.test(f.key))
 const plainCode=dedicated.length===1&&/^[A-Z0-9-]{3,24}$/i.test(dedicated[0].raw)?dedicated[0].raw:''
 for(const {key,raw} of fields){
   let value=raw
   if(/설치비|추가비용/.test(key)){
     if(!/^(?:없음|무료|무상|해당없음|미발생|포함|0원?|x)$/i.test(value.replace(/\s+/g,'')))return {reason:'설치비 또는 추가 비용 확인 필요'}
     continue
   }
   if(/구매조건|판매조건|상품구성|제품구성|품목|품명|모델명/.test(key)){
     const conflict=restriction(key+' '+value)
     if(conflict)return {reason:conflict}
   }
   if(!/^(?:모델명|모델번호|품명및모델명)$/.test(key))continue
   if(peripheral){
     if(plainCode&&key==='품명및모델명'&&nameAndCode(name,kind,value,plainCode))value=plainCode
     const parts=mainDevice(value,kind)
     if(parts){
       if(receiver&&receiver!==parts.receiver)return {reason:'규격표에 복수 모델 표기'}
       receiver=parts.receiver
       if(!parts.main)continue
       primary=true
       value=parts.main
     }else if(/(?:리시버|수신기|동글)\s*[:：]/.test(value))return {reason:'규격표에 복수 모델 표기'}
     value=fieldModel(value)
   }
   // Regulatory numbers are not an alternate retail option. Ignore only
   // a separately labelled certification suffix after the exact retail ID.
   const certified=value.match(/(?:^|\/\s*)([A-Z0-9-]{3,24})\s*\(인증\s*모델명\s*[:：]\s*[A-Z]{1,4}\d{3,9}\)$/i)
   if(certified&&printed&&equipmentModel(certified[1])===printed&&!/\d/.test(value.slice(0,certified.index)))value=certified[1]
   const code=equipmentModel(value)
   const codes=new Set(value.split(/[,，/;|+·ㆍ]/).map(equipmentModel).filter(Boolean))
   if(codes.size>1)return {reason:'규격표에 복수 모델 표기'}
   if(!code){
     if(key==='품명및모델명'&&model&&codes.has(model))continue
     return {reason:'규격표 모델명 미확인'}
   }
   if(model&&model!==code||named&&named!==code)return {reason:'선택 모델과 상품 규격 불일치'}
   model=code
   if(!display){
     display=value.match(/[A-Z0-9]+(?:-[A-Z0-9]+)*/gi)?.find(part=>part.replace(/-/g,'').toUpperCase()===model)||model
     if(value.endsWith(display+'+')&&name.toUpperCase().replace(/[\s-]/g,'').includes(model+'+'))display+='+'
   }
 }
 if(receiver&&(!primary||!model||model===receiver))return {reason:'규격표 모델명 미확인'}
 const series=stale?[]:catalogHistory(html,checkedAt,amount)
 const modelLabel=selected||(!printed&&display)
 return {offer:{
  title:name,listing:id,seller:'쿠팡',provider:'굿Buy',url,amount,checkedAt,
  quantity:1,shipping:null,note:'선택 옵션 총액'+(modelLabel?' · 모델명 '+modelLabel:''),
  ...(stale?{reason:'이전 확인가'}:{}),...(series.length?{series}:{})
 },...(keepSpecs?{specs:displaySpecs(specs)}:{})}
}

export function equipmentOffer(html:string,id:string,name:string,now=Date.now()):Match|undefined{
 return inspectEquipmentOffer(html,id,name,now).offer
}

// Display only selected SKU disclosures. Never copy free-form marketing,
// contact details, delivery estimates, list prices or neighbouring variants.
const specFields=['모델명','모델번호','품목','제조사','출시','크기','무게','크기, 무게','용량','소비전력','정격전압, 소비전력','화면크기','해상도','연결방식']
export function equipmentSpecs(html:string,id:string,name:string):{label:string;value:string}[]{
 return inspectEquipmentOffer(html,id,name,Date.now(),true).specs||[]
}
function displaySpecs(section:string){
 const values=new Map<string,string>()
 for(const [,label,raw] of section.matchAll(/<dt>([^<>]{1,30})<\/dt><dd>([^<>]{1,140})<\/dd>/g)){
   if(!specFields.includes(label))continue
   const value=decodeText(raw).trim()
   if(!value||value.length>70||privateQuery(value)||restriction(value)||
      /미제공|정보없음|상품설명|참조|참고|미상|해당없음|별도|상세|할인|특가|최저|쿠폰|구매|가격|배송|지원금|무료|예약|최대혜택|[0-9]\s*원|[<>₩$%＠@]|https?:|www\.|[0-9]{8}/i.test(value))continue
   values.set(label,values.has(label)&&values.get(label)!==value?'':value)
 }
 return specFields.filter(label=>values.get(label)).slice(0,6).map(label=>({label,value:values.get(label)!}))
}
