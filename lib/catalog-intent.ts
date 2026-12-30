// These checks rank titles, never assert that two SKUs or their prices match.
const norm=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[‐‑–]/g,'-').replace(/[_;]+/g,' ').trim()
const flat=(s:string)=>norm(s).replace(/[^\p{L}\p{N}.+]/gu,'')
const extra=/보호필름|필름세트|액정보호|보호유리|파우치|스킨스티커|스티커|키링|열쇠고리|손잡이커버|보호커버|덮개|케이스|소모품|리필용|브러쉬헤드|청소도구|세척솔|청소솔|배수구|배수관|배수호스|연결호스|연장선|젠더|케이블|어댑터|어뎁터|어탭터|충전선|전용충전|고정대|보호대|받침대|거치대|브라켓|브래킷|마운트|정리대|수납선반|선반|수납창고|보관함|보관가방|보관백|보관케이스|부속품|부품|교체용|교체세트|교체필터|필터세트|먼지필터|필터망|거름망|먼지망|먼지봉투|방진패드|미끄럼방지패드|진동패드|받침패드|방진매트|청소세제|세정제|클리너|세척제|청소키트|모형|미니어처|미니어쳐|인형옷|장식품|퍼즐|포스터|달력|엽서|캘린더|페이퍼토이|프라모델|디퓨저|무드등|디스펜서|부착형|탈취제|냄새제거제|방향제|수리공구|용품세트|용품전용|악세사리|액세서리|악세서리|장난감용|렌탈료|설치비만|본체제외|설명서|도안|포토카드|accessor(?:y|ies)|protectivecover|replacement|sparepart|mountingkit|screenguard|screenprotector|carryingcase|chargercable|decorativesticker/i
const other=/스피커|이어폰|스마트폰홀더|손전등|헬멧|헤드램프|헤드라이트|충전라이트|전조등|후미등|라이트세트|잠금장치|자물쇠|바람막이|스포츠고글|선글라스|방한장갑|긴장갑|반장갑|공기주입기|공기압주입기|펌프|백팩|배낭|그립테이프|바테이프|윤활유|오일스프레이|반사판|바퀴커버|바퀴교체|핸들그립|핸들커버|체인오일|쿠션안장|안장커버|도난방지|숄더스트랩|손목스트랩|배터리팩|터치펜|펜슬케이스|에어팟케이스|부착스탠드|마그넷|메모보드|화이트보드|칸막이|보호매트|방수매트|종이모형|실리콘패드|덮개천|보수키트|보조바퀴|핀버튼|마우스패드|먼지커버|손잡이캡|받침판|미니어처|수납포켓|홀더|타이어튜브|폰스트랩|먼지제거|케이블타이|교체패드|베어링|안전등|휠라이트|멀티툴|멀티공구|데칼|클리어케이스|가구슬라이더|담요|티테이블|보조테이블|사이드테이블|미니테이블|쿠션솜|좌식테이블|소품정리|공구세트|커버세트|수납정리|밀림방지|고정찍찍이|보수제|관리제|보호제|관리용|클리닝|보호천|교체천|쿠션커버|방석커버|팔걸이커버|허리쿠션|개스킷|가스켓|패킹|후드티|티셔츠|맨투맨|키캡|아크릴참|인형키링|미니어처|차량스티커|부속세트/
const categoryTail=/^(?:용(?:품|[가-힣])|테이블|팔걸이|쿠션|블랭킷|부착|패드|전용|용기세트|거치|부품|세척|필터|보호|줄감개|자석|스탠드형거치|부속|오일|페달|브레이크케이블|타이어|안장|가방|주머니|매트|깔개|뚜껑|캡세트|커버|줄세트|스티커|닦이|행거|걸이|랙선반|부자재|소품|모형|스트랩|방석)/
const kit=/호환용|호환제품|전용부품|세척용|차량용거치|호환품|부품용|전용케이스|compatiblewith|forusewith|전용옵션/
// Products for distinct audiences can share a type but differ in scale.
const audiences=[
 /강아지|고양이|반려동물|반려견|반려묘|애견|애묘|펫전용|펫용|댕댕이|(?:^|[^a-z])(?:dog|cat|pet)s?(?:[^a-z]|$)/,
 /아기용|아기전용|영유아|유아|아동|어린이|키즈|베이비|주니어|신생아|(?:^|[^a-z])(?:child|baby|kids|junior)(?:[^a-z]|$)/
]
export function distinctAudience(q:string,title:string){
 const name=norm(title).replace(/(?:반려동물|강아지|고양이|아기|어린이)\s*(?:털|도사용|와함께|방지)/g,'')
 return audiences.some(p=>(p.test(flat(name))||p.test(name))&&!p.test(norm(q))&&!p.test(flat(q)))
}
// Compare the item named by the title, not the compatible host. A watch
// strap may be filed under "watch", and "notebook" also means stationery.
const watch=/워치|smartwatch|applewatch|galaxywatch|watchband|watchstrap|시계줄|(?:apple|애플)(?:[0-9]{2}mm)?(?:스포츠루프|sportloop)/
const laptop=/노트북|랩톱|랩탑|laptop|notebook|맥북|macbook|갤럭시북/
const strap=/스트랩|시계줄|워치줄|밴드|(?:스포츠|솔로|트레일|알파인|밀레니즈|밀레니즈형|브레이드)루프|strap|band|(?:sport|solo|trail|alpine|milanese)loop/
const protector=/액정보호|보호필름|강화유리|스크린보호|보호유리|보호캡|보호케이스|보호커버|액정커버|screenprotector|temperedglass|protective(?:cap|case|cover)/
const laptopPart=/메모리|(?:노트북|랩탑|랩톱)(?:용)?램|(?:ddr[345]|sodimm)|(?:laptop|notebook)(?:ram|memory)/
const paperBinding=/스프링노트|링제본|스프링제본|제본노트|종이노트|공책|연습장|방안노트|(?:spring|spiral(?:bound)?|wirebound|lined|ruled|grid|paper)notebook|notebook(?:무지|유선노트|도트노트|줄노트|[ab][456]\d+매)/
const stationery=/다이어리|플래너|diary|planner|줄노트|무지노트|문구용|필기용/
function secondary(k:string){
 if(watch.test(k)){
   if(protector.test(k))return /(?:필름|보호캡|보호케이스|보호커버|강화유리)(?:기본)?(?:포함|증정|제공|동봉)/.test(k)?'bundle':'guard'
   if(strap.test(k)){
     if(!/전용|교체용|호환|replacement|compatible|본체미포함|본체제외|밴드만|스트랩만/.test(k)&&
         /(?:밴드|스트랩|시계줄|루프|strap|band|loop)(?:기본)?(?:포함|증정|제공|동봉|included)|(?:gps|셀룰러|cellular|lte|블루투스|bluetooth).*(?:밴드|루프|band|loop)/.test(k))return 'bundle'
     return 'strap'
   }
 }
 if(laptop.test(k)){
   if(paperBinding.test(k))return 'paper'
   if(stationery.test(k))return 'diary'
   // Memory beside CPU, screen, storage or an explicit "installed" label
   // can simply describe the laptop. A socket or module alone cannot.
   if(/sodimm|노트북용(?:메모리|램)|노트북(?:메모리|램)(?:단품|모듈)/.test(k)&&!/탑재|장착|기본제공|내장|포함/.test(k))return 'memory'
   if(laptopPart.test(k)&&!/(?:lg|엘지)(?:그램|gram)|갤럭시북|맥북|macbook|thinkpad|젠북|ideapad|레노버요가|ssd|hdd|윈도우|windows|인치|ryzen|라이젠|intel|인텔|코어i|cpu|탑재|장착|기본제공|내장|포함|그래픽|[a-z]{2,4}[0-9]{3,4}[a-z][0-9]/.test(k))return 'memory'
 }
}
// Expand only whole generic queries. A brand, model or other qualifier
// continues through the original, stricter matching path.
const secondaryTerms=[
 {query:/^(?:스마트워치|smartwatch)(?:스트랩|밴드|시계줄|strap|band)$/,kind:'strap',alternatives:['스마트워치 스트랩','스마트워치 밴드']},
 {query:/^(?:노트북|랩탑|랩톱|laptop|notebook)(?:용)?(?:램|메모리|ram|memory)$/,kind:'memory',alternatives:['노트북 메모리','노트북 램','laptop memory']},
 {query:/^(?:스프링노트북?|(?:spring|spiral)notebook)$/,kind:'paper',alternatives:['스프링 노트','spring notebook','스프링 노트북']},
 {query:/^(?:노트북|notebook)(?:다이어리|diary)$/,kind:'diary',alternatives:['노트북 다이어리','notebook diary']}
]
export function partSearch(query:string){
 const q=flat(query)
 return secondaryTerms.find(entry=>entry.query.test(q))
}
export function requestedPart(query:string,title:string){
 const target=partSearch(query)
 if(!target)return
 const t=flat(title)
 if(target.kind==='paper')return /스프링노트|(?:spring|spiral(?:bound)?)notebook/.test(t)&&!/스티커|케이스|파우치|커버|sticker|cover/.test(t)
 return secondary(t)===target.kind&&!/스티커|보호필름|장식품|수납함|정리함|파우치|케이스|보관함|홀더|sticker|holder|carryingcase/.test(t)
}
export function accessoryIntent(query:string,title:string){
 const q=flat(query),t=flat(title)
 if(q.length<2||!t||q===t)return false
 const item=secondary(t)
 if(item){
   const asked=secondary(q)
   if(item==='bundle'&&!asked)return false
   if(item!=='bundle'&&asked!==item&&(watch.test(q)||laptop.test(q)||/^(?:컴퓨터|computer|전자기기)$/.test(q)))return true
   if(item===asked&&!extra.test(t)&&!kit.test(t))return false
 }
 // Do not promote a compound with the opposite head noun, or an
 // accessory whose title merely lists compatible activities.
 const terms=norm(query).split(/\s+/).filter(v=>v.length>1)
 if(!t.includes(q)&&terms.length===2&&t.includes(flat(terms[1]+terms[0])))return true
 const parts=/리필모|교체모|교체헤드|마감테이프|수납홀더|스포츠마스크|안면마스크|쿨마스크|보호장갑|스카프|안전벨|완갑|보호장비|미니벨|후사경|백미러|체스트백|슬링백|크로스백|공구세트|수리키트|보조용품|필사노트|펜촉|교체심|보충잉크|미니모형/
 if(!/만들기|diy|공예|자석|마그넷/.test(q)&&/(?:아크릴|냉장고)?자석만들기|diy.*만들기/.test(t))return true
 if(!/젓가락|수저|숟가락|포크|식기|도시락|수저통|스푼/.test(q)&&/젓가락|숟가락|수저통|수저세트/.test(t)&&!/포함|증정|내장/.test(t))return true
 if(parts.test(q)&&t.endsWith(q))return false
 if(parts.test(t)&&!parts.test(q)&&!/(?:내장|포함|기본제공|\+리필)/.test(t))return true
 const head=terms.at(-1)||q
 const suffix=t.split(flat(head))[1]||''
 if(head.length>=2&&/^(?:꽂이|삽|리필|청소솔|교체|커버|브래킷|공구|부착|보관|전용|벨|바구니|장식품|보조가방)/.test(suffix))return true
 const at=t.indexOf(q)
 const rest=at<0?t:t.slice(0,at)+t.slice(at+q.length)
 const tail=at<0?'':t.slice(at+q.length)
 if(!tail&&!/용품|부품|부속|전용|호환|보호|거치|교체|케이스/.test(q)&&at>=0&&rest.length<3)return false
 // Do not discard the very accessory the shopper explicitly asked for.
 const foreign=(re:RegExp)=>[...rest.matchAll(new RegExp(re.source,'gi'))].some(m=>!q.includes(m[0]))
 if(at>=0&&categoryTail.test(tail)&&!/용량|용도|용수|용전원|용품포함/.test(tail))return true
 if(at<0)return false
 if(/(?:내장|탑재|포함|증정|일체형|기본제공)/.test(rest)&&!kit.test(rest)&&!extra.test(rest))return false
 return foreign(extra)||foreign(kit)||foreign(other)||
   /(?:^|\s)(?:전용|호환|부속|부자재|교체|용품|필터|정비|스페어|타이어|안장|led라이트|마운트|보관|거치|프레임가방|핸들바|핸드폰|테이블|쿠션|관리|보수|방수커버|스툴|거치|디스플레이용|차량거치|페달|고글|글러브|후레쉬|키홀더|체인|체인링|바퀴|스트랩|튜브|이어패드|커버|클램프|케이스|포장지|청소기용|mount|adapter|case|cover|charger|holder|pads?|sleeve|rack|spare|cable|stand)(?=$|\s|[,(])/.test(norm(title).replace(norm(query),' '))
}

const banned=/렌탈|렌털|렌트카|구독료|월납|할부금|리스료|전시상품|품절|판매종료|판매중단|판매중지|단종상품|옵션전용|대여|리퍼브|중고품|사은품전용|랜덤발송|별도구매|구매불가|리퍼상품|할인쿠폰|giftcard|soldout/
export function catalogScore(query:string,title:string){
 if(!query||!title||title.length>200||banned.test(flat(title)))return 0
 const q=norm(query),t=norm(title),key=flat(q),text=flat(t)
 if(key.length<2||!text||!/[a-z가-힣]/.test(key))return 0
 const requested=requestedPart(q,title)
 if(requested!==undefined)return requested?54:0
 if(/^(?:스마트워치|smartwatch|노트북|notebook|laptop)$/.test(key)&&
    (watch.test(key)?watch.test(text):laptop.test(text))&&accessoryIntent(q,title))return -1
 const parts=q.split(/\s+/).filter(Boolean)
 // Require full model and dimension tokens. AB123 is different from
 // AB123X or AB123-2. Do not collapse decimals or discard variant suffixes.
 const tokens=(v:string):string[]=>v.replace(/([a-z0-9])[-‐‑–](?=[a-z0-9])/g,'$1').match(/[a-z0-9]+(?:[.][0-9]+)?[+]?/g)||[]
 const have=tokens(t)
 for(const token of tokens(q)){
   if(!have.includes(token)&&!(/\d/.test(token)&&tokens(t.replace(/([a-z])\s+(?=\d)/g,'$1')).includes(token)))return 0
 }
 const together=text.includes(key)
 if(!together&&(!parts.length||!parts.every(word=>text.includes(flat(word)))))return 0
 if(accessoryIntent(q,title)||!together&&parts.some(word=>word.length>=2&&accessoryIntent(word,title)&&!text.endsWith(key)))return -1
 if(key===text)return 100
 const pos=text.indexOf(key)
 if(pos>=0){
   const tail=text.slice(pos+key.length)
   if(/^[가-힣]+$/.test(key)&&/^[가-힣]/.test(tail)&&!t.includes(q+' ')&&!t.endsWith(q)&&
     !new RegExp('[가-힣]'+key+'(?:$|[\\s,()])').test(t))return 0
   return !tail?88:pos===0?80:67
 }
 return 54
}
