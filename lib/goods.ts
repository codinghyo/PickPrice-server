// Shopping vocabulary: never a catalogue, a price or a source of model numbers.
// Columns are label, English term, optional aliases, optional parent.
const rows=[
 '키보드 스페이스바|keyboard spacebar|스페이스바,space bar,spacebar','기타 피크|guitar picks|guitar pick','렌즈캡|lens cap|렌즈 캡',
 '손전등|flashlight|플래시라이트,torches','줄자|tape measure|측정줄자,measuring tape','스케이트보드|skateboard|스케이트 보드|스포츠용품',
 '헤어브러시|hairbrush|머리빗,헤어 브러쉬,hair brush','미술 붓|paint brush|화방붓,그림붓,paintbrush','옷걸이|clothes hanger|의류옷걸이',
 '손거울|hand mirror|휴대용거울','스포츠카|sports car','십자드라이버|phillips screwdriver|십자나사드라이버',
 '가방|bag|bags','백팩|backpack|배낭,backpacks,rucksack|가방','크로스백|crossbody bag|크로스바디백|가방',
 '토트백|tote bag|토드백|가방','숄더백|shoulder bag||가방','에코백|canvas bag||가방','우편 가방|messenger bag|메신저백|가방',
 '여행가방|travel bag||가방','트렁크가방|suitcase|여행용캐리어|가방','더플백|duffel bag|더플가방|가방',
 '장바구니|shopping bag','지갑|wallet|wallets','카드지갑|card wallet|card holder|지갑','선글라스|sunglasses|썬글라스',
 '우산|umbrella|umbrellas','장우산|long umbrella||우산','접이식 우산|folding umbrella|접는우산|우산',
 '모자|hat|hats','털모자|beanie|비니모자|모자','야구모자|baseball cap|볼캡|모자','수영모|swim cap|수영모자',
 '넥타이|necktie','나비넥타이|bow tie||넥타이','머리핀|hair clip','목걸이|necklace','장갑|gloves|glove',
 '벙어리장갑|mittens||장갑','손목시계|wristwatch|wrist watch','디지털 손목시계|digital watch||손목시계',
 '손수건|handkerchief','시계|clock','벽시계|wall clock|벽걸이시계|시계','모래시계|hourglass','아날로그 시계|analog clock||시계',
 '생활용품|household supplies','쓰레기통|trash can|휴지통,garbage can,dustbin|생활용품','수건|towel|타월,타올,towels|생활용품',
 '빗자루|broom||생활용품','양동이|bucket|바께스|생활용품','빨래 바구니|laundry basket|빨래통,laundry hamper|생활용품',
 '수납함|storage box|정리함,storage bin|생활용품','면봉|cotton swabs|cotton swab,cotton buds|생활용품',
 '구급함|first aid kit|구급상자','약통|pill box|알약통,pill organizer','자물쇠|padlock','번호 자물쇠|combination lock||자물쇠',
 '현관 매트|door mat|발매트,doormat','뚫어뻥|plunger','샤워캡|shower cap','샤워 커튼|shower curtain',
 '비누 디스펜서|soap dispenser|비누통펌프','화분|plant pot|화분통,flowerpot','꽃병|vase','양초|candle|캔들,candles',
 '모기장|mosquito net','방충망|insect screen','블라인드|window blinds','커튼|curtain|커텐,curtains',
 '가구|furniture','책상|desk|desks|가구','식탁|dining table||가구','책장|bookshelf|책꽂이,bookcase|가구',
 '서랍장|chest of drawers|dresser|가구','옷장|wardrobe||가구','거실장|living room cabinet||가구','그릇장|cupboard||가구',
 '소파|sofa|쇼파,couch|가구','소파 베드|sofa bed|쇼파베드|소파','아기 침대|crib|유아침대,baby bed|침대',
 '아기 요람|bassinet|유아요람','침대|bed||가구','매트리스|mattress','베개|pillow|배게,pillows','이불|blanket|comforter,duvet',
 '주방용품|kitchenware|조리도구,kitchen utensils','냄비|pot|남비,cooking pot|주방용품','무쇠 냄비|cast iron pot|무쇠솥|냄비',
 '프라이팬|frying pan|후라이팬,후라이판,프라이판,skillet,fry pan|주방용품','주전자|kettle||주방용품',
 '머그컵|mug|머그잔,coffee mug,mugs|주방용품','유리컵|drinking glass|유리잔|주방용품','와인잔|wine glass||주방용품',
 '맥주잔|beer glass||주방용품','접시|plate|plates|주방용품','국그릇|soup bowl||주방용품','밥그릇|rice bowl|밥공기|주방용품',
 '믹싱볼|mixing bowl|믹싱보울|주방용품','계량컵|measuring cup||주방용품','접시꽂이|plate rack||주방용품',
 '텀블러|tumbler|tumblers','물병|water bottle|물통,water bottles','보온병|vacuum flask|보온물병,thermos flask,insulated bottle|물병',
 '물 피처|water pitcher|물주전자','칵테일 셰이커|cocktail shaker|칵테일쉐이커','소금통|salt shaker',
 '국자|ladle||주방용품','뒤집개|spatula||주방용품','쟁반|serving tray|쟁반트레이|주방용품','거름망|strainer||주방용품',
 '숟가락|spoon|수저,spoons|주방용품','나무 숟가락|wooden spoon|나무수저|숟가락','젓가락|chopsticks||주방용품',
 '포크|fork||주방용품','행주|dishcloth|행쥬|주방용품','도마|cutting board|chopping board|주방용품',
 '와인 오프너|corkscrew|와인따개,wine opener','캔 오프너|can opener|캔따개,통조림따개','절구|mortar and pestle',
 '문구류|stationery|문구용품,학용품','볼펜|ballpoint pen|볼팬,ball pen,ballpoint pens|문구류','만년필|fountain pen||문구류',
 '필통|pencil case|펜케이스|문구류','지우개|eraser|erasers|문구류','연필깎이|pencil sharpener|연필깍이|문구류',
 '연필|pencil|pencils|문구류','색연필|colored pencils|colour pencils,colored pencil|연필','색종이|origami paper||문구류',
 '가위|scissors||문구류','바인더|binder||문구류','문서 보관함|document box|서류보관함','스테이플러|stapler|호치키스',
 '돋보기|magnifying glass','쇼핑 카트|shopping cart|장보기카트','비커|beaker','공구 세트|tool set|공구세트,tool kit','망치|hammer',
 '스포츠용품|sporting goods|sports equipment','축구공|soccer ball|축구볼,football ball|스포츠용품','농구공|basketball|농구볼|스포츠용품',
 '배구공|volleyball||스포츠용품','야구공|baseball||스포츠용품','테니스공|tennis ball|테니스볼|스포츠용품',
 '탁구공|table tennis ball|핑퐁볼,ping pong ball|스포츠용품','골프공|golf ball|골프볼|스포츠용품',
 '라켓|racket|라켓트,라케트,racquet|스포츠용품','테니스 라켓|tennis racket|테니스라켓트,tennis racquet|라켓',
 '배드민턴 라켓|badminton racket|배드민턴채|라켓','탁구채|table tennis paddle|탁구라켓|라켓',
 '헬멧|helmet|헬맷,helmets|스포츠용품','무릎 보호대|knee pad|무릎보호대,knee pads','스톱워치|stopwatch|초시계',
 '자전거|bicycle|bicycles,자전차|스포츠용품','산악자전거|mountain bike|산악용자전거,mtb자전거|자전거',
 '세발자전거|tricycle||자전거','외발자전거|unicycle||자전거','2인용 자전거|tandem bicycle|탠덤자전거|자전거',
 '캠핑용품|camping gear|캠핑장비','텐트|tent|tents|캠핑용품','침낭|sleeping bag|슬리핑백|캠핑용품',
 '나침반|compass||캠핑용품','쌍안경|binoculars||캠핑용품','낚시 릴|fishing reel','호루라기|whistle','스노클|snorkel','썰매|sled',
 '악기|musical instruments|musical instrument','통기타|acoustic guitar|어쿠스틱기타|악기','일렉기타|electric guitar|전자기타|악기',
 '바이올린|violin||악기','첼로|cello||악기','피아노|piano||악기','그랜드 피아노|grand piano||피아노','우쿨렐레|ukulele|우크렐레|악기',
 '하모니카|harmonica||악기','아코디언|accordion||악기','오카리나|ocarina||악기','플루트|flute|플룻|악기',
 '색소폰|saxophone||악기','트롬본|trombone||악기','오보에|oboe||악기','클라리넷|clarinet||악기',
 '밴조|banjo||악기','바순|bassoon||악기','트럼펫|trumpet||악기','마라카스|maracas||악기','실로폰|xylophone||악기',
 '드럼 스틱|drum sticks|drum stick|악기','드럼세트|drum kit|드럼세트,drum set|악기',
 '삼각대|tripod|카메라삼각대,tripods',
 '앞치마|apron|에이프런,aprons','키친타월|paper towels|키친타올,키친타월롤,kitchen towel,paper towel',
 '욕조|bathtub|목욕통','금고|safe box|가정용금고','옷핀|safety pin|safety pins','돼지 저금통|piggy bank|저금통',
 '주판|abacus||문구류','야외 벤치|outdoor bench|공원벤치|가구','럭비공|rugby ball||스포츠용품',
 '마림바|marimba||악기','오르간|organ keyboard|오르겐|악기','코넷|cornet||악기',
 '보닛 모자|bonnet hat||모자','카우보이 모자|cowboy hat||모자','미식축구 헬멧|football helmet||헬멧',
 '전자 시계|digital clock||시계','해시계|sundial','캐노피 침대|canopy bed||침대','무대 커튼|stage curtain||커튼',
 '팬플루트|pan flute||악기','페트리 접시|petri dish|배양접시','빗물통|rain barrel','유르트 텐트|yurt tent||텐트',
 '화장품|cosmetics|makeup','립스틱|lipstick||화장품','핸드크림|hand cream||화장품','헤어 스프레이|hair spray|헤어스프레이,hairspray|화장품',
 '선크림|sunscreen|썬크림,자외선차단제,sun cream,sunblock|화장품','페이스 파우더|face powder||화장품',
 '로션|lotion||화장품','바디로션|body lotion||로션','향수|perfume|perfumes|화장품'
]

const compact=(v:string)=>v.normalize('NFKC').toLowerCase().replace(/[\s·_-]/g,'')
const list=rows.map(row=>{
 const [name,en,more='',parent='']=row.split('|')
 return {name,en,parent,aliases:[name,en,...more.split(',').filter(Boolean)]}
})
const byAlias=new Map(list.flatMap(item=>item.aliases.map(a=>[compact(a),item] as const)))
export function exactGoods(q:string){return byAlias.get(compact(q))?.name||''}
const aliases=[...byAlias.keys()].sort((a,b)=>b.length-a.length)
// Most titles are outside these categories. Avoid the spaced alias scan for them.
const possible=new RegExp(aliases.join('|'))
// Match only the alternatives starting at each position, preserving longest
// alias first and non-overlapping matches. No search text is cached.
function aliasIndex(){
 const groups=new Map<string,string[]>()
 for(const a of aliases){
   const group=groups.get(a[0])??[]
   group.push(/[가-힣]/.test(a)?
     [...a].join('[ ·_-]*')+'(?![가-힣])':'(?<![a-z])'+[...a].join('[ _-]*')+'(?![a-z])')
   groups.set(a[0],group)
 }
 return new Map([...groups].map(([initial,parts])=>[initial,new RegExp(parts.join('|'),'iy')]))
}
const byInitial=aliasIndex()
function lastAlias(raw:string){
 let found:RegExpExecArray|undefined
 for(let i=0;i<raw.length;i++){
   const pattern=byInitial.get(raw[i].toLowerCase())
   if(!pattern)continue
   pattern.lastIndex=i
   const hit=pattern.exec(raw)
   if(hit){found=hit;i=pattern.lastIndex-1}
 }
 return found
}
const excluded=/실내자전거|헬스자전거|스핀자전거|운동자전거|(?:전기|전동|전동식|전기식)(?:자전거|침대|냄비|주전자)|스마트워치|안마의자|책상스탠드|장난감|인형|레고|미니어처|보드게임|렌탈|렌털|대여|부품|리필|키링|호환|커버|거치대|받침대|세척제|뚜껑|모형|교체용|이모티콘|스티커|덮개|전용|케이스(?!$)|거름망용|주방세제/
// A device's feature list, bundle add-ons and similar-looking compound words
// are not independent goods. Keep those searches on their existing routes.
const unrelated=/비스포크|마우스|헤드폰|이어폰|키보드|에어프라이어|세탁기|건조기|청소기|냉장고|방문설치|공기청정기|식기세척기|캡가드|미용가운|오염방지|땀흡수패드|손목보호대|트레일러|선물가방|글러브글루|퇴치기|증정|사은품|장갑용|스프레이글루|자전거(?:용품|안장|체인|바퀴|타이어|페달|핸들|라이트|펌프)/
function resolve(input:string){
 const raw=input.normalize('NFKC').trim()
 const key=compact(raw)
 const exact=byAlias.get(key)
 if(exact)return {item:exact,kr:exact.name,en:exact.en,rest:''}
 if(!key||raw.length>220||!possible.test(key)||excluded.test(key)||unrelated.test(key)||/\b(?:toy|doll|cover|holder|replacement|accessories|spare|electric kettle|exercise bike|headphones|headset|keyboard|trailer)\b/i.test(raw))return
 // A named subcategory has priority over its generic suffix, e.g. sleeping bag vs bag.
 const hit=lastAlias(raw)
 if(!hit)return
 const item=byAlias.get(compact(hit[0]))!
 const before=raw.slice(0,hit.index).trim(),after=raw.slice(hit.index!+hit[0].length).trim()
 const right=compact(after)
 if(item.name==='수건'&&/수영키트|수영복|세면세트|물티슈|종이타월/.test(key))return
 if(item.name.endsWith('공')&&new Set([...raw.matchAll(/(\d+)\s*호/g)].map(m=>m[1])).size>1)return
 if(/케이스|용품$|파우치|보호필름|스트랩|장식|카트리지|브러시|빨대|세척솔|주머니|포스터|미포함|^용(?:\b|[가-힣])/.test(right))return
 // Preserve model/size separators in the surrounding text.
 const term=(word:string)=>[before,word,after].filter(Boolean).join(' ')
 return {item,kr:term(item.name),en:term(item.en),rest:term('')}
}
export function goodsCategory(s:string){return resolve(s)?.item.name??''}
export function goodsEnglish(s:string){return resolve(s)?.en??s}
export function goodsTerms(s:string){
 const hit=resolve(s)
 return hit?[...new Set([hit.kr,s.trim(),hit.en])]:[]
}
export function goodsHints(s:string){
 const q=compact(s)
 if(q.length<2&&!/^[가-힣]$/.test(q))return []
 const hit=byAlias.get(q)
 return list.filter(item=>item===hit||item.parent===hit?.name||item.aliases.some(a=>compact(a).startsWith(q))).map(item=>item.name).slice(0,8)
}
export function goodsScore(q:string,title:string,attributes:(q:string,t:string)=>boolean){
 const query=resolve(q)
 if(!query)return 0
 const result=resolve(title)
 if(!result)return -1
 const exact=query.item===result.item
 const parent=result.item.parent
 if(!exact&&query.item.name!==parent&&query.item.name!==byAlias.get(compact(parent))?.parent)return -1
 const units=(v:string)=>v.replace(/(\d)\s+(?=ml|cm|kg|g|l\b)/g,'$1')
 if(!attributes(units(query.rest),units(result.rest)))return -1
 if(!exact)return 1
 return compact(query.kr)===compact(result.kr)?4:compact(result.kr).startsWith(compact(query.kr))?3:2
}
