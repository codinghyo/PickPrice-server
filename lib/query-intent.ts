import {goodsCategory,goodsScore} from './goods.ts'
import {aisleScore,aisleSearch,foodRelation} from './aisle-search.ts'
// Only classify explicit requests. A hit is a navigation hint, never an
// SKU, a declared quantity, or evidence that this option can be ordered.
const compact=(v:string)=>v.normalize('NFKC').toLowerCase().replace(/[\s·_-]/g,'')
const game=/보드게임|카드게임|테이블게임|boardgame/
const toy=/장난감|완구|인형|피규어|놀이세트|미니카|소꿉놀이|역할놀이|건담|프라모델|퍼즐|로봇놀이|로봇변신|변신로봇/
const block=/블록놀이|블록완구|장난감블록|조립블록|조립용블록|자석블록|쌓기블록|쌓기나무|브릭세트|^블록$/
const clothes=/의류|옷$|^상의$|^하의$|티셔츠|셔츠|바지|후드티|후드집업|후디|맨투맨|스웨터|가디건|재킷|점퍼|패딩|청바지|레깅스|스커트|원피스|트렌치코트|롱코트|숏코트|정장|양말|운동복|트레이닝복|수영복|잠옷|속옷|유니폼|반팔|긴팔|민소매|니트웨어|^니트$|^코트$/
const shoe=/운동화|러닝화|축구화|농구화|등산화|신발|구두|샌들|슬리퍼|부츠|로퍼|실내화|스니커즈/
const garmentTool=/의류관리|의류건조|의류스티머|스타일러|다리미|세탁기|건조기|스팀기|세탁망|세탁세제|섬유유연제|얼룩제거|옷걸이|신발장|탈취|세탁용|세탁볼/
const apparelBrand=/나이키|아디다스|뉴발란스|유니클로|리바이스|언더아머|푸마/
const aliases:Record<string,string>={
 'building blocks':'조립블록','building bricks':'조립블록','construction toys':'조립블록','toy blocks':'조립블록','board games':'보드게임','board game':'보드게임',
 toys:'장난감',toy:'장난감',dolls:'인형',doll:'인형',puzzle:'퍼즐',puzzles:'퍼즐',lego:'레고',technic:'테크닉',duplo:'듀플로',
 clothing:'의류',clothes:'의류',apparel:'의류','t shirt':'티셔츠','t shirts':'티셔츠',tshirt:'티셔츠',tshirts:'티셔츠',shirts:'셔츠',shirt:'셔츠',hoodie:'후드티',hoodies:'후드티',jackets:'재킷',jacket:'재킷',jeans:'청바지',pants:'바지',sweatshirt:'맨투맨',leggings:'레깅스',dress:'원피스',socks:'양말',
 footwear:'신발',shoes:'신발',shoe:'신발',sneaker:'운동화',sneakers:'운동화','running shoes':'러닝화','running shoe':'러닝화',boots:'부츠',sandals:'샌들',
 nike:'나이키',adidas:'아디다스','new balance':'뉴발란스',puma:'푸마',uniqlo:'유니클로','under armour':'언더아머',
 men:'남성',women:'여성',kids:'아동',black:'블랙',white:'화이트',size:'사이즈'
}
// English aliases must be whole words. A hyphenated style code is kept
// separate from e.g. the size L, which must not also match XL or XXL.
const aliasRE=new RegExp('(?<![a-z])(?:'+Object.keys(aliases).sort((a,b)=>b.length-a.length).join('|').replaceAll(' ','[ -]+')+')(?![a-z])','g')
export function merchandiseTerms(v:string){
 return nonDeviceIntent(v)?normalized(v):v
}
function normalized(v:string){
 return v.normalize('NFKC').toLowerCase().replace(aliasRE,s=>aliases[s.replace(/[ -]+/g,' ')])
  .replace(/레\s*고(?=\s|$|\d|테크닉|시티|듀플로)/g,'레고').replace(/블럭/g,'블록').replace(/자켓/g,'재킷')
  .replace(/런닝화/g,'러닝화').replace(/스니커즈?/g,'운동화').replace(/후디/g,'후드티')
  .replace(/검정색?|검은색/g,'블랙').replace(/흰색|하얀색/g,'화이트')
}
const furniture=/의자|스툴|체어|chair/
const sweet=/사탕(?!수수)|캔디|막대사탕|롤리팝|candy|lollipop/
const cane=/사탕수수|sugarcane/
const notFood=/파우치|주머니|(?<!개별)포장(?!지?\d)|페이퍼|종이상자|답례품상자|베개|필로우|아이스크림|솜사탕바|영양제|비타민정|사탕모양|사탕봉지|사탕바구니|사탕캡슐|보관함|리본|장식|보드게임|놀이|먹기게임|기계|메이커|도구|만들기|인형|문구|꽃다발|퍼즐|모형|장식|가방|포장지|제조기|키링|스티커|케이스|방향제|디퓨저|풍선|사탕통|사탕봉투|색종이|지우개|목걸이|펫용|강아지|고양이|비누|립밤|향수|램프/
function family(s:string){
 if(/레고(?!랜드)/.test(s))return 'lego'
 if(game.test(s))return 'game'
 if(block.test(s))return 'block'
 if(toy.test(s))return 'toy'
 if(furniture.test(s))return 'chair'
 if(cane.test(s))return 'cane'
 if(sweet.test(s)&&!notFood.test(s))return 'candy'
 if(garmentTool.test(s))return ''
 if(shoe.test(s))return 'shoe'
 if(clothes.test(s))return 'clothing'
 if(apparelBrand.test(s))return 'fashion'
 return ''
}
export function productType(v:string){
 const prior=family(compact(normalized(v)))
 return (!prior||prior==='fashion')&&goodsCategory(v)?'goods':prior
}
export function nonDeviceIntent(q:string){
 return typeof q==='string'&&['lego','game','toy','block','clothing','shoe','fashion','goods'].includes(productType(q))
}
const playAccessory=/수납|정리함|정리대|세척|소독|보관함|전시함|장식장|진열장|아크릴|전시대|호환|대체품|조명|led키트|라이트키트|아크릴케이스|설명서|부품|빈박스|박스만|상자만|빈상자|포장지만|스티커|키링|대여|렌탈|중고|호환블록|브릭분해|커스텀|displaycase|compatible|replacement|lightkit|lightingkit|ledkit|instructions|storage|organizer|spareparts|buildingmanual|boxonly|for레고|미포함/
const garmentAccessory=/의류용|세탁|옷장|클리너|신발끈|슈레이스|신발주머니|깔창|인솔|슈트리|신발정리|보관함|케이스|커버|방수스프레이|브러시|수선|실리콘패드|스티커|지퍼수리|옷핀|쿠션|shoe(laces?|rack|bag|cleaner)|신발(laces?|rack|bag|cleaner|cover|polish|care)|insoles?/
function modelDigits(s:string){
 return [...s.matchAll(/(?<!\d)(\d{4,6})(?!\d|[.,]\d{3}(?!\d)|\s*(?:원|pieces?|pcs?|피스|조각|개|쪽|매|장|년|mm|cm|kg|g|번대))/g)].map(m=>m[1])
}
function attributes(q:string,t:string){
 const b=compact(t)
 const searchable=t.replace(/(\d)\s*mm\b/g,'$1')
 return q.trim().replace(/(\d)\s*mm\b/g,'$1').split(/\s+/).every(word=>{
   const w=compact(word)
   if(!w||/^(?:사이즈|정품|도매|구매|판매)$/.test(w))return true
   if(/^(?:xxs|xs|s|m|l|xl|xxl|xxxl|[2-5]xl)$/.test(w))return new RegExp('(?<![a-z0-9])'+w+'(?![a-z0-9])').test(t)
   if(!b.includes(w))return false
   // Check each requested numeric or alphanumeric token on its boundary.
   // This prevents codes ending ...-100 from accepting ...-1000.
   for(const m of word.matchAll(/[a-z0-9]+(?:-[a-z0-9]+)*/g)){
     if(!/\d/.test(m[0]))continue
     if(!new RegExp('(?<![a-z0-9])'+m[0]+'(?![a-z0-9])').test(searchable))return false
   }
   return true
 })
}
export function typeScore(q:string,title:string){
 const relation=foodRelation(q,title)
 if(relation==='outside'||relation==='tool')return -1
 const aisle=aisleScore(q,title)
 if(aisle)return aisle
 const raw=normalized(q),target=normalized(title)
 const a=compact(raw),b=compact(target)
 const wanted=family(a),kind=family(b)
 if(!wanted||wanted==='fashion'){
   const score=goodsScore(raw,target,attributes)
   if(score)return score
 }
 if(!wanted)return 0
 const broadToy=/^(?:장난감|완구)$/.test(a)
 const broadBlock=/^(?:블록|조립블록|블록완구|블록놀이)$/.test(a)
 const cross=(broadToy&&['game','block','lego'].includes(kind))||broadBlock&&kind==='lego'||
   wanted==='fashion'&&['clothing','shoe'].includes(kind)
 if(wanted!==kind&&!cross)return -1
 if(kind==='candy'&&(notFood.test(b)||/[+＋]|혼합|골라담|증정/.test(b)))return -1
 if(kind==='cane'&&/종이|빨대|그릇|포장|용기|일회용|트레이|봉투|접시|펄프|도시락|컵|설탕|화장지/.test(b)&&!/종이|빨대|그릇|포장|용기|일회용|트레이|봉투|접시|펄프|도시락|컵|설탕|화장지/.test(a))return -1
 if(kind==='chair'&&/의자용|의자발|의자다리|다리캡|매트|발받침|쿠션|부품|방석|커버|패드|바퀴|등받이만|미니어처|인형용|스티커|안마의자|안전벨트|조립비/.test(b)&&!a.includes('안마의자'))return -1
 if(kind==='game'&&/카드슬리브|보관함|정리함|카드보호|게임용품|보드게임카페|보드게임용/.test(b))return -1
 if(['toy','lego','game','block'].includes(kind)){
   if(playAccessory.test(b)||/사료|반려|강아지용|고양이용|애견용|펫토이|(?:pet|dog|cat)(?:toy|장난감)|강아지장난감|고양이장난감/.test(b))return -1
   if(kind==='lego'){
     if(/레고북|피겨북|피규어북|스티커북|레고랜드|입장권|신발|티셔츠|필통|가방|도서|매거진|보관|모듈러케이스|미니피규어만|피규어제외|미니피겨제외|브릭만|장식품|책자|부속|벌크|낱개브릭|미포함|미니피겨만|케이스|전용|조명|led|분실|커스텀/.test(b))return -1
     const requested=modelDigits(raw)
     const found=new Set(modelDigits(target))
     if(requested.length&&(requested.length!==1||found.size!==1||!found.has(requested[0])))return -1
   }
 }
 if(kind==='shoe'||kind==='clothing'||kind==='fashion'){
   if(garmentTool.test(b)||garmentAccessory.test(b)||/애견|강아지|반려동물|인형용|미니어처|키링|중고|대여/.test(b))return -1
   if(kind==='fashion')return -1 // brand alone in a seller title is insufficient
 }
 if(a==='운동화'&&kind==='shoe'&&/러닝화|농구화|축구화/.test(b))return 1
 if(a==='상의'&&kind==='clothing'&&/셔츠|후드티|맨투맨|가디건|재킷|스웨터/.test(b))return 1
 if(a==='하의'&&kind==='clothing'&&/바지|스커트|레깅스/.test(b))return 1
 const generic=/^(사탕|캔디|candy|장난감|완구|의자|체어|보드게임|사탕수수|의류|옷|신발)$/.test(a)||broadBlock
 if(!generic&&!attributes(raw,target))return -1
 return b===a?4:b.startsWith(a)?3:b.includes(a)?2:1
}
export const broadGoods=(q:string)=>!!productType(q)||!!aisleSearch(q)
