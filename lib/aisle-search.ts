// These are discovery queries into the existing GoodBuy search and the
// category pages already used in coupang.ts. No listing, option or price
// is supplied by these terms. Only broaden an explicit generic query.
type Aisle={name:string;aliases?:string[];words?:string[];directory?:string;require:RegExp;reject:RegExp;sort?:RegExp}
const unrelated=/모형|장난감|인형|키링|기프티콘|교환권|상품권|사료|고양이|강아지|애견|반려동물|반려견|반려묘|케이스|디스펜서|뚜껑|거치대|보관함|스티커|계량컵|펌프만|펌핑기|공병|소분통|리필통|세제통|샴푸통|주방세제용기|케이스|공용기|거품기|휴대용기|소분용기|주방세제받침|정리함|수납|스퀴시|홀더|모양|슬라이서|키캡|보드게임|파우치/
const prepared=/두부(?:랑캣|과자|칩|라자[냐니]|스테이크|빵|면|피|전(?!통)|봉|도[넛너]|또띠아|부침개|튀김|쉐이크|모찌|덮밥|찌개(?!용)|전골|포케|만두|젤리|김치|국수|완자|너겟|볼|쿠키|스낵|탕|강정|샌드|조림(?!용)|버거|그라탕|샐러드|롤|그릇|메이커|용기|틀|샴푸|클렌저|팩(?!\d)|제조기|두루치기)|건두부|포두부|야채말이|냉동피자|어묵|마파|스낵|피쉬볼|유부초밥|밀키트|양념|소스|샐러드|스프|수프|찌개킷|두부로만든|훠궈|제조기|수제키트|칼집|두부칼|모래|모찌|담요|블랭킷|거즈|스카프|베개|화장품|저분진|카사바|두부벤토|펫라벨|벤토나이트|세안|저칼로리칩|트라이얼키트|물기제거|누르개|으깨기|스퀴지|트레이|커버|도시락|김밥|샌드위치|요리책|레시피/
const dish=/주방(?:용)?세제|설거지(?:용)?(?:세제|세정제)|식기(?:용)?(?:세제|세정제)|dishsoap|dishwashingliquid/
const appliances=/식기세척기|식세기|세척기용|자동세척|전용린스|세탁|캡슐|배수구|다목적|수세미|세제펌프|브러시|싱크대|클리너|키친타월|세정티슈|바닥용|핸드워시|세제받침/
// Public category links appear in the breadcrumb on /product/1479328
// (tofu), /product/140813 (toothpaste), and under /category/living.
const tofu='food?c=225627'
const ranges:Aisle[]=[
 {name:'두부',aliases:['tofu'],words:['부침두부'],directory:tofu,require:/두부|tofu/,reject:prepared,sort:/국산콩두부|콩두부|전통두부|손두부|찌개용|부침/},
 {name:'순두부',directory:tofu,require:/순두부/,reject:prepared},
 {name:'연두부',directory:tofu,require:/연두부/,reject:prepared},
 {name:'부침용두부',aliases:['부침두부','두부부침용'],words:['두부'],directory:tofu,require:/부침.*두부|두부.*부침/,reject:prepared},
 {name:'찌개용두부',aliases:['찌개두부','두부찌개용'],words:['부침두부'],directory:tofu,require:/찌개용.*두부|두부.*찌개용|부침찌개겸용두부|두부.*찌개겸용/,reject:prepared},
 {name:'주방세제',aliases:['주방용세제','설거지세제','설거지용세제','설거지세정제','식기세정제','식기세제','식기용세제','dishsoap','dishwashingliquid'],words:['설거지세제'],directory:'living?c=399773',require:dish,reject:appliances,sort:/주방세제/},
 {name:'세탁세제',aliases:['세탁용세제','laundrydetergent'],directory:'living?c=399742',require:/세탁(?:용)?세제|액체세제|액상세제|드럼세제|세탁용액체|세탁용캡슐|세탁세정제/,reject:/식기|주방|설거지|세탁조|클리너|세제투입구|세탁기청소/},
 {name:'섬유유연제',aliases:['fabricsoftener'],directory:'living?c=399742',require:/섬유유연제|fabricsoftener/,reject:/세탁세제|섬유탈취제|세탁조|세탁망|건조기시트/},
 {name:'샴푸',aliases:['shampoo'],directory:'living?c=123139',require:/샴푸|shampoo/,reject:/카샴푸|세차|자동차|프리워시|카워시|폼랜스|고압수|광택제|바디샴푸|풋샴푸|발샴푸|발을씻자|운동화샴푸|샴푸세트|샴푸키트|헤어세트|샴푸캡|샴푸브러|샴푸대|샴푸의자|샴푸바구니|샴푸볼|샴푸용기|샴푸장갑|펫샴푸|샴푸모자|클렌징티슈|브러시|샴푸린스세트|샴푸기/},
 {name:'바디워시',aliases:['바디워쉬','bodywash'],directory:'living?c=509357',require:/바디워[시쉬]|bodywash/,reject:/브러시|샤워볼|샤워타월|바디워시통|바디워시용기/},
 {name:'치약',aliases:['toothpaste'],directory:'living?c=114565',require:/치약|toothpaste/,reject:/치약짜개|치약걸이|치약뚜껑|치약꽂이|치약스퀴저|치약맛|치약펌프|칫솔|양치컵|양치세트|구강세트|구강티슈|여행세트|[0-9]종세트|치약세트|치약커버|치약튜브|치약케이스/},
 {name:'화장지',aliases:['두루마리휴지','두루마리화장지','toiletpaper'],directory:'living?c=465071',require:/화장지|두루마리휴지|toiletpaper/,reject:/화장지걸이|화장지함|휴지걸이|휴지통|물티슈|키친타월|키친타올|티슈통|티슈커버/},
 {name:'물티슈',aliases:['wetwipes'],directory:'living?c=465071',require:/물티슈|wetwipes/,reject:/물티슈워머|물티슈캡(?!형)|물티슈용기|물티슈통|걸레|청소용|변기청소|청소포|물티슈백/},
 {name:'요거트',aliases:['요구르트','yogurt'],directory:'food?c=384976',require:/요거트|요구르[트뜨]|yogurt/,reject:/메이커|유청|요거트맛|요거트향|요거트볼|토핑|요거트스푼|스무디|가루|파우더|젤리|과자|드레싱/},
 {name:'즉석밥',directory:'food?c=486855',require:/즉석밥|햇반|쌀밥|잡곡밥|현미밥/,reject:/보관|트레이|볶음밥|덮밥|컵밥|주먹밥|리조또|조리기|용기|햇반통|밥통/}
]
const key=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,'')
const aisles=new Map(ranges.flatMap(a=>[a.name,...(a.aliases||[])].map(word=>[word,a] as const)))
const net=/(\d{1,5}(?:\.\d{1,3})?)(kg|g|ml|l)$/
export function aisleSearch(query:string){
 const word=key(query)
 return aisles.get(word)||aisles.get(word.replace(net,''))
}
// The query must itself be a known family. Never erase a typed brand,
// size, dish or flavour by matching an aisle inside a longer query.
export function aisleScore(query:string,title:string){
 const group=aisleSearch(query)
 if(!group)return 0
 const s=key(title)
 if(unrelated.test(s)||group.reject.test(s)||!group.require.test(s))return -1
 // A size narrows the query, never the other way round. Multiple printed
 // amounts may identify a set or an incompatible option.
 const requested=key(query).match(net)
 if(requested){
   const sizes=[...s.matchAll(/(?<![\d.,])(\d{1,5}(?:\.\d{1,3})?)(kg|g|ml|l)(?![a-wyz])/g)]
   const amount=(m:RegExpMatchArray)=>Number(m[1])*(m[2]==='kg'||m[2]==='l'?1000:1)
   if(sizes.length!==1||sizes[0][2].at(-1)!==requested[2].at(-1)||amount(sizes[0])!==amount(requested))return -1
 }
 // Ingredient names are not finished food. Keep genuine names such as 국산콩두부.
 if(group.name.includes('두부')&&!group.require.test(s.replace(/두부(?:용)?(?:콩|백태|대두|메주콩)/g,'')))return -1
 if(group.name.includes('두부')&&/된장찌개|김치찌개|순두부찌개(?!용)|두부듬뿍|두부두부야채/.test(s))return -1
 if(group.name.includes('두부')&&!/\d(?:kg|g|그램|킬로그램)(?![a-wyz])/.test(s))return -1
 if(s.startsWith(group.name))return 4
 if(group.sort?.test(s))return 3
 return s.includes(group.name)?2:1
}

// Limit these rules to a bare grocery family or that family plus a size.
// An explicit flavour, cosmetic, brand or compound query keeps its own intent.
const fruits=/^(?:사과|바나나|딸기|복숭아|포도|자두|망고|수박|파인애플|블루베리|참외|키위|오렌지|체리|감귤|레몬|자몽|귤|멜론|샤인머스캣|망고스틴|한라봉|천혜향)$/
export function fruitQuery(query:string){return fruits.test(key(query).replace(net,''))}
const nonfood=/치약|엽서|달력|마라카스|쉐이커|독서링|메모지|메모패드|마스킹테이프|책갈피|문구세트|가방|워[시쉬]|[썬선](?:크림|스크린|로션|스틱)|로션|마스크팩|샴푸|비료|촉진제|비누|세럼|패턴|화장품|방향제|세제|핸드크림|텀블러|바디미스트|립밤|쿠션|수세미|키즈샤워|장식품|화분|농약|묘목|모종|씨앗|시계|온습도|우산|화병|커튼|도시락통|미니어처|향수|디퓨저|인테리어|액세서리|폰케이스/
const processed=/우유|사탕|캔디|주스|쥬스|그래놀라|시리얼|간식|과자|식초|퓨레|퓌레|잼|젤리|요거트|요구르트|음료|스무디|탄산|시럽|과일청|과즙음료|말랭이|스낵|분말|파우더|동결건조|과일칩|바나나칩|초콜릿|초코|쿠키|케이크|빙수|아이스크림|파이(?![인])|커피|차음료|빵|비타민|드레싱|에이드|맥주|소주|과실주|맛(?:물|차)|\d(?:ml|리터|l|cc)(?![a-z])/
// Only a bare family query permits regrouping. A requested pan, dish or
// pack size must retain the original matching and quantity requirements.
export function eggQuery(query:string){return /^(?:계란|달걀)$/.test(key(query))}
const eggTools=/(?:후라[이잉]|프라[이잉]|그릴|멀티|에그|오믈렛|계란말이|달걀말이)팬|찜기|에그쿠커|쿠커|조리기|삶는기계|삶는기구|타이머|메이커|오프너|커터|껍질가위|깨기칼|분리기|거름망|보관함|보관용기|정리함|트레이|케이스|홀더|디스펜서|슬라이서|거품기|(?:계란|달걀|에그)(?:컵|볼|통|틀|팬|찜용기|찜기|받침|수납|거치대|찜뚝배기|말이뒤집개)/
const cookedEggs=/구운|구움|맥반석|훈제|훈연|반숙|완숙|삶은|수란|온천란|구운란/
const eggDishes=/장조림|간장란|조미료|덮밥|볶음밥|용기죽|연두부|과자|쿠키|케이크|스낵|샌드위치|샐러드|오믈렛|마요네즈|계란말이|달걀말이|(?:계란|달걀)(?:죽|찜|국|빵|두부|김밥|볶음|후라이|프라이|지단)|분말|가루|액란|흰자|노른자/
function eggRelation(title:string){
 const t=key(title)
 if(!/계란|달걀|(?:유정|무정|구운|훈제|반숙|완숙|특|왕|대|중|소)란/.test(t))return 'outside'
 if(/스트레스볼|말랑이|주물럭|장난감|촉감놀이|모형|키링|인형|스퀴시/.test(t))return 'outside'
 if(eggTools.test(t))return 'tool'
 if(nonfood.test(t)||unrelated.test(t))return 'outside'
 if(eggDishes.test(t))return 'processed'
 if(cookedEggs.test(t))return 'cooked'
 // A label here is only a browsing hint. Never infer the order quantity.
 if(/계란|달걀|유정란|무정란/.test(t)&&/난각|산란|신선|농장|방목|무항생제|유정란|무정란|특란|대란|왕란|\d+(?:구|알|개입|판)/.test(t))return 'egg'
 return 'outside'
}
export function foodRelation(query:string,title:string){
 if(eggQuery(query))return eggRelation(title)
 const fruit=fruitQuery(query)
 const word=key(query).replace(net,'')
 if(!fruit&&!/^(?:(?:코카|펩시)?콜라(?:제로)?|제로콜라)$/.test(word))return
 const value=key(title)
 if(unrelated.test(value)||nonfood.test(value))return 'outside'
 if(!fruit){
   if(/콜라겐|콜라보|리콜라|쇼콜라|초콜라|콜라맛|콜라향|캔디|젤리|사탕/.test(value))return 'outside'
   return
 }
 if(word==='사과'&&/사과문|사과편지/.test(value))return 'outside'
 // This label is only for presentation. It never certifies a fresh item or its price.
 if(processed.test(value))return 'processed'
 // A bare word repeated as a brand/design (e.g. an English name + its
 // transliteration) is insufficient evidence of something edible.
 if(!value.includes(word)||!/(?:\d(?:kg|g|킬로|그램|개|입|과|박스|송이|팩|봉|수|알|통|상자)|과일|신선|산지|제철|당도|농장|농산|국내산|수입산|원산지|GAP인증|무농약|산직송|수확|선물세트|특품|껍질|흠과|못난이|가정용|대과|중과|소과|유기농|브릭스|brix|냉동)/i.test(value))return 'outside'
 return 'fruit'
}
