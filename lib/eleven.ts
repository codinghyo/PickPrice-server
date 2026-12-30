import {decodeText,matchPack,privateQuery,sizedQuery,type Match} from './live.ts'

// Public single-unit catalog page IDs. Neither a price nor availability is
// cached here. Verify each listing and its explicit merchandise price on every read.
const ids: Record<string,string>={
 "13667791": "바이오더마 아토덤 립스틱 4g",
 "490086154": "버츠비 비즈왁스 립밤 4.25g",
 "452419761": "유리아쥬 스틱레브르 4g",
 "51684181": "니베아 립케어 에센셜 케어 4.8g",
 "13635956": "롯데칠성음료 칠성사이다 500ml",
 "13636868": "롯데칠성음료 칠성사이다 1.8L",
 "13637323": "동아오츠카 포카리스웨트 1.5L",
 "13637593": "동아오츠카 포카리스웨트 340ml",
 "13638140": "동아오츠카 포카리스웨트 1.8L",
 "13639249": "코카콜라 500ml",
 "13639251": "삼다수 2L",
 "13639680": "삼다수 500ml",
 "13642011": "롯데칠성음료 칠성사이다 1.5L",
 "13917862": "농심 짜파게티 큰사발 123g",
 "13918250": "농심 올리브 짜파게티 140g",
 "13918844": "삼양 라면 120g",
 "13919030": "농심 신라면 120g",
 "13919344": "농심 육개장사발면 86g",
 "13919852": "삼양식품 까르보불닭볶음면 큰컵 105g",
 "13920824": "오뚜기 진라면 매운맛 용기 110g",
 "13921041": "농심 얼큰한 너구리 120g",
 "13952438": "오뚜기 육개장 용기 110g",
 "13953189": "농심 사천짜파게티 큰사발 115g",
 "13957101": "농심 김치사발면 86g",
 "15071573": "깨끗한나라 페퍼민트 물티슈 휴대형 30매",
 "16569172": "프링글스 치즈맛 110g",
 "16569274": "오리온 포카칩 오리지널 137g",
 "16569298": "농심 새우깡 90g",
 "16570457": "오리온 포카칩 오리지널 60g",
 "16570697": "프링글스 오리지날 53g",
 "16570989": "오리온 포카칩 오리지널 110g",
 "16571013": "농심 쌀새우깡 80g",
 "16571783": "농심 매운 새우깡 90g",
 "16572272": "해태제과 허니버터칩 120g",
 "16618444": "유한락스 레귤러 본품 2L",
 "16624469": "유한락스 레귤러 본품 4L",
 "18936214": "삼양식품 불닭소스 200g",
 "19001695": "농심 신라면 건면 97g",
 "23681247": "스팸클래식 300g",
 "57005611": "유한락스 흰옷 표백제 본품 1L",
 "58460606": "오뚜기 육개장 컵 104g",
 "59576830": "삼양 4가지치즈 불닭볶음면 110g",
 "77936705": "노브랜드 육개장 컵라면 79g",
 "91914543": "유한락스 레귤러 살균 소독제 본품 1.8L",
 "108073913": "롯데칠성음료 칠성사이다 제로 500ml",
 "114457294": "오뚜기 떡라면 매운맛 140g",
 "182086024": "코카콜라 제로 355ml",
 "253959819": "스팸 클래식 120g",
 "254412817": "오리온 포카칩 오리지널 390g",
 "276069653": "프링글스 리치치즈 갈릭맛 102g",
 "284549769": "깨끗한나라 페퍼민트 물티슈 캡형 70매",
 "318484123": "유한락스 세탁조 세정제 본품 500ml",
 "324481204": "스팸 마일드 200g",
 "332906967": "삼양 불닭볶음면 105g",
 "339537143": "스팸 클래식 340g",
 "353635674": "오리온 포카칩 오리지널 66g",
 "358681862": "프링글스 매운맛 110g",
 "385309589": "동아오츠카 포카리스웨트 500ml",
 "393357957": "농심 신라면툼바 큰사발면 113g",
 "401195634": "유한락스 욕실청소용 본품 600ml",
 "404711451": "삼다수 무라벨 500ml",
 "429808442": "유한락스 욕실청소용 본품 715ml",
 "432466000": "유한락스 레귤러 본품 1L",
 "433462518": "오뚜기 카레 매운맛 100g",
 "434520105": "농심 매운 새우깡 400g",
 "434524491": "오뚜기 진라면 매운맛 컵 65g",
 "442937698": "스팸 클래식 1.81kg",
 "462812977": "스팸 클래식 200g",
 "472339542": "농심 와사비 새우깡 70g",
 "492530904": "프링글스 오리지날 70g"
}
// Stable page locators only. Selecting a product searches one representative
// pack per seller. Explicit counts open their corresponding page directly.
const packs: [number,string,number][]=[
 [429738569,"바이오더마 아토덤 립스틱 4g",2],
 [366031085,"유리아쥬 스틱레브르 4g",2],
 [338321013,"유리아쥬 스틱레브르 4g",4],
 [13672182,"멘소래담 메디케이티드 립밤 3.5g",2],
 [350237313,"멘소래담 메디케이티드 립밤 3.5g",3],
 [100303125,"닥터브로너스 베이비 마일드 립밤 4g",3],
 [284819544,"토리든 솔리드인 세라마이드 립 에센스 11ml",2],
 [13668826,"니베아 립케어 에센셜 케어 4.8g",2],
 [284814030,"니베아 립케어 에센셜 케어 4.8g",3],
 [286371335,"니베아 립케어 모이스춰 케어 4.8g",3],
 [446686464,"니베아 립케어 모이스춰 케어 4.8g",4],
 [61672908,"니베아 립케어 체리 샤인 4.8g",4],
 [243272164,"니베아 립케어 스트로베리 샤인 4.8g",4],
 [378366277,"바세린 립테라피 로지립스 7g",6],
 [484953872,"바세린 립테라피 오리지널 7g",2],
 [414177957,"농심 신라면 120g",20],
 [434899713,"농심 신라면 120g",5],
 [16571764,"농심 새우깡 90g",10],
 [446412235,"코카콜라 제로 355ml",24],
 [23681775,"오리온 포카칩 오리지널 66g",4],
 [210141776,"유한락스 레귤러 본품 2L",2],
 [408002299,"깨끗한나라 페퍼민트 물티슈 캡형 70매",6],
 [13918859,"농심 올리브짜파게티 140g",5],
 [13919520,"농심 육개장 사발면 86g",6],
 [61073602,"빙그레 바나나맛 우유 240ml",6],
 [429419227,"프링글스 오리지날 110g",6],
 [438077278,"포카리스웨트 500ml",20],
 [439157967,"삼다수 생수 500ml",20],
 [488775922,"햇반 210g",12],
 [456439688,"오뚜기 진라면 매운맛 120g",5],
 [13919035,"농심 얼큰한너구리 120g",5],
 [13919047,"농심 안성탕면 125g",5],
 [449669543,"해태제과 허니버터칩 60g",10],
 [13920041,"농심 순한너구리 120g",5],
 [13920014,"농심 사천 짜파게티 137g",5],
 [456740211,"오뚜기 진라면 약간매운맛 120g",5],
 [13951777,"농심 육개장 사발면 86g",12],
 [456802016,"농심 김치사발면 86g",6],
 [21446192,"농심 매운 새우깡 90g",6],
 [16620406,"유한락스 후로랄 본품 2L",2],
 [16622428,"유한락스 후레쉬 본품 2L",2],
 [14700935,"깨끗한나라 페퍼민트 블루 물티슈 휴대형 30매",8],
 [63399069,"삼다수 그린 무라벨 500ml",40],
 [103261764,"코카콜라 355ml",24],
 [430431569,"햇반 발아현미밥 210g",12],
 [180224962,"클리어 물티슈 캡형 70매",10],
 [434146288,"농심 안성탕면 125g",40],
 [120614876,"오뚜기 진라면 매운맛 120g",10],
 [418978566,"코카콜라 제로 355ml",48],
 [319539268,"햇반 210g",24],
 [16624267,"유한락스 레귤러 본품 2L",4],
 [444240205,"프링글스 오리지날 110g",12],
 [268616208,"농심 새우깡 90g",3],
 [227027060,"오리온 포카칩 오리지널 66g",10],
 [498078334,"농심 얼큰한 너구리 120g",20],
 [502283904,"해태제과 허니버터칩 44g",10],
 [469271018,"햇반 잡곡밥 210g",12],
 [328199899,"유한락스 레귤러 본품 3L",2],
 [268558874,"농심 신라면 120g",15],
 [456543005,"오뚜기 진라면 약간매운맛 120g",10],
 [13921060,"농심 얼큰한 너구리 120g",10],
 [356399750,"코카콜라 제로 355ml",12],
 [16571743,"프링글스 오리지날 110g",4],
 [428775594,"농심 새우깡 90g",20],
 [13919438,"농심 안성탕면 125g",10]
]
function key(value:string){
 return value.normalize('NFKC').toLowerCase().replace(/\s/g,'')
   .replace(/^바이오더마아토덤(?:스틱레브르립밤|립스틱(?:스틱레브르온가족고보습데일리)?립밤)(?=4g)/,'바이오더마아토덤립스틱')
   .replace(/^유리아쥬스틱레브르오리지날립밤\(신형\)4g,1개\/jh$/,'유리아쥬스틱레브르4g1개')
   .replace(/^유리아쥬스틱레브르(?:립밤오리지[널날]|오리지[널날](?:립밤)?|립밤)4g(?:\(신형\))?/,'유리아쥬스틱레브르4g')
   .replace(/^닥터브로너스(?:오가닉유아립밤베이비마일드|베이비마일드오가닉립밤)(?=4g)/,'닥터브로너스베이비마일드립밤')
   .replace(/^\[니베아\]립케어/,'니베아립케어')
   .replace(/^니베아에센셜케어(?=4\.8g)/,'니베아립케어에센셜케어')
   .replace(/^니베아립케어4\.8g_에센셜케어$/,'니베아립케어에센셜케어4.8g')
   .replace(/^니베아(?:립케어)?모이스[춰처](?:케어)?(?:립밤)?(?=4\.8g)/,'니베아립케어모이스춰케어')
   .replace(/^바세린립테라피로지립밤로지립스(?=7g)/,'바세린립테라피로지립스')
   .replace(/^바세린(?:미니립밤오리지널|립테라피오리지널립밤)(?=7g)/,'바세린립테라피오리지널')
   .replace(/^(신라면|매운새우깡|새우깡|육개장사발면|안성탕면|너구리|얼큰한너구리|짜파게티)/,'농심$1')
   .replace(/^동아오츠카포카리/,'포카리').replace(/^롯데칠성음료칠성/,'칠성')
   .replace(/^해태제과허니버터칩/,'해태허니버터칩').replace(/^제주삼다수/,'삼다수').replace(/^cj스팸/,'스팸')
   .replace(/^cj햇반/,'햇반')
   .replace(/^농심올리브짜파게티/,'농심짜파게티').replace(/^농심짜파게티큰사발면/,'농심짜파게티큰사발')
   .replace(/^프링글스오리지날/,'프링글스오리지널').replace(/^포카칩/,'오리온포카칩')
   .replace(/^(?:유한크로락스|\[유한양행\])유한락스/,'유한락스')
   .replace(/^깨끗한나라물티슈페퍼민트(\d+매)캡형/,'깨끗한나라페퍼민트물티슈캡형$1')
   .replace(/^깨끗한나라물티슈페퍼민트캡형/,'깨끗한나라페퍼민트물티슈캡형')
   .replace(/^새우깡(\d+g)농심$/,'농심새우깡$1')
   .replace(/^유한락스레귤러본품/,'유한락스레귤러').replace(/^삼양식품/,'삼양')
}
const catalog=new Map(Object.entries(ids).map(([id,name])=>[key(name),id]))
const number=(s:string)=>/^[1-9]\d{0,2}(?:,\d{3}){0,2}$/.test(s)?Number(s.replaceAll(',','')):0
function same(q:string,title:string,count:number){
 const item=key(title).replace(/봉지라면(?=\d)/,'').replace(/낱개1개$/,'1개')
 return matchPack(key(q),item)===count
}
export async function eleven(q:string,text:(url:string)=>Promise<string>,partial:()=>void,count:number):Promise<Match[]>{
 if(!Number.isSafeInteger(count)||count<1||privateQuery(q)||!sizedQuery(q))return []
 const term=key(q)
 const id=count===1?catalog.get(term):packs.find(([,name,n])=>n===count&&key(name)===term)?.[0].toString()
 if(!id)return []
 const url='https://catalog.11st.co.kr/pc/'+id+'?poc=pc&sortCds=DLV_INCLUDE'
 const html=await text(url)
 let heading=decodeText(html.match(/<h2>([^<]{1,100})<\/h2>/)?.[1]||'')
 // This catalog separates net weight from the title. Require the unit
 // weight and count in the selected catalog's own specification block.
 if(id==='51684181'&&heading==='니베아 립케어 에센셜 케어 1개'){
   const spec=html.match(/<\/h2><p class="spec">([\s\S]{1,4000}?)<\/p>/)?.[1].replace(/<!-- -->|\s/g,'')||''
   if(spec.includes('<span>중량:4.8g<')&&spec.includes('<span>수량:1개<'))heading='니베아 립케어 에센셜 케어 4.8g 1개'
 }
 if(!same(q,heading,count)){partial();return []}
 // This catalog normally prints a combined amount in its main price cell.
 // Use only the labeled item amount, or a confirmed zero-fee total.
 const combined=html.includes('배송비 포함가')
 // Some rows omit the suffix. Require both a single-unit catalog heading
 // and an independent quantity attribute before accepting an exact bare title.
 const attributes=html.replaceAll('\\"','"')
 const proved=count===1&&/"catalogAttributeName":"수량","catalogAttributeValueList":\[\{(?:"catalogAttributeNo":\d+,)?"catalogAttributeValueNo":\d+,"catalogAttributeValueName":"1개"\}\]/.test(attributes)
 let best:Match|undefined
 for(const [,row] of html.matchAll(/<tr>([\s\S]{1,12000}?)<\/tr>/g)){
  if(/품절|판매중지|판매종료|중고|리퍼|해외배송|착불|조건부|쿠폰적용|회원전용|카드할인|최소구매|최소주문/.test(row.replace(/\s/g,'')))continue
  const product=row.match(/<p class="name"><a href="https:\/\/www\.11st\.co\.kr\/products\/(\d+)\?catalog_no=(\d+)(?:&amp;[^"]*)?" [^>]*>([^<]{1,150})<\/a>/)
  if(!product||product[2]!==id)continue
  const title=decodeText(product[3])
  if(!same(q,title,count)&&!(proved&&key(title)===key(q)))continue
  const total=number(row.match(/<td class="price_02(?: red)?"><strong>([\d,]+)<\/strong><span class="won">원<\/span>/)?.[1]||'')
  const info=row.match(/<p class="delivery_info_item">([\s\S]{1,180}?)<\/p>/)?.[1].replace(/<!-- -->/g,'').trim()
  if(!info||!total||total>99999999)continue
  const fee=info.match(/^배송비 ([\d,]+)원 포함\s*\(배송비 별도가 ([\d,]+)원\)$/)
  const standalone=info.match(/^배송비 별도가 ([\d,]+)원$/)
  const free=combined&&(info==='무료배송'||info==='무료')
  const shipping=fee?number(fee[1]):free?0:null
  const amount=fee?number(fee[2]):standalone?number(standalone[1]):free?total:0
  if(!amount||amount>total||fee&&(!shipping||amount+shipping!==total)||best&&amount>=best.amount)continue
  best={seller:'11번가',provider:'11번가',title:q+' '+count+'개',quantity:count,shipping,amount,
   ...(shipping!==null?{evidence:{shipping:free?'무료배송 명시':'상품가와 배송비 합계 확인'}}:{}),
   url:'https://www.11st.co.kr/products/'+product[1]+'?catalog_no='+id,checkedAt:Date.now()}
 }
 return best?[best]:[]
}


export async function elevenBundles(q:string,text:(url:string)=>Promise<string>,partial:()=>void):Promise<Match[]>{
 const term=key(q)
 const pack=packs.find(([,name])=>key(name)===term)
 return pack?eleven(q,text,partial,pack[2]):[]
}
