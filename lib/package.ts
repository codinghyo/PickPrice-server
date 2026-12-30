type Package = { name: string; size: string; confident: boolean }

// Only individual sellable units. The batch/outer carton often has a GTIN
// differing by just one digit. Never fuzzy-match or infer a pack count here.
const units = new Map<string, [string, string]>([
  // https://retaildb.or.kr/service/recommend
  ['8801043014809', ['농심 신라면', '120g']],
  // 롯데마트 제타, https://lottemartzetta.com/products/OS{GTIN}/details
  ['8801043035989', ['농심 새우깡', '90g']],
  ['8801043036030', ['농심 새우깡', '180g']],
  ['8801043062206', ['농심 새우깡 블랙', '105g']],
  ['8801045571638', ['오뚜기 진라면 매운맛 큰컵', '110g']],
  // GS1 Korea, https://gs1.koreannet.or.kr/pr/{GTIN}
  ['8808244100973', ['제주삼다수', '330ml']],
  ['8808244110071', ['제주삼다수', '1.5L']],
  ['8809588420055', ['아이러브베베 아기물티슈 아이보리 캡형', '72매']],
  ['8809135624516', ['베베숲 비데 물티슈', '48매']],
  ['8801166029339', ['크리넥스 피톤치드케어 3겹 화장지', '30m 30롤']],
  // The domestic and export entries disagree on volume. Require a printed size.
  ['88002798', ['빙그레 바나나맛우유', '']]
])

// The brand may be on another line or obscured on a distinctive food label.
// A generic household noun needs both a brand and the product type.
type Family = [brand: string, product: string, variants?: string, requireVariant?: boolean]
const foods: Family[] = [
  ['농심', '신라면', '툼바 블랙 더레드 건면 골드 볶음면 두부김치 김치'],
  ['농심', '짜파게티', '더블랙 사천 범벅'],
  ['농심', '너구리', '얼큰한 순한 앵그리 볶음', true],
  ['농심', '육개장사발면'], ['농심', '안성탕면', '해물'],
  ['오뚜기', '진라면', '약간매운맛 매운맛 순한맛', true],
  ['오뚜기', '진짬뽕'], ['오뚜기', '참깨라면'],
  ['삼양', '불닭볶음면', '크림까르보 까르보 핵 치즈 로제 짜장 라이트'],
  ['삼양', '삼양라면', '매운맛 오리지널'],
  ['팔도', '비빔면', '매운맛 저칼로리'],
  ['CJ', '햇반', '발아현미밥 현미밥 흑미밥 잡곡밥 백미밥 쌀밥 작은공기 큰공기'],
  ['풀무원', '국산콩두부', '부침용 찌개용', true],
  ['풀무원', '로스팅서울라면'],
  ['', '제주삼다수', '그린'], ['', '아이시스', '에코'],
  ['빙그레', '바나나맛우유', '라이트 미니'],
  ['', '서울우유', '나100% 저지방 무지방 흰우유', true],
  ['', '코카콜라', '제로 오리지널'], ['', '칠성사이다', '제로'],
  ['', '펩시', '제로슈거라임향 제로슈거라임 제로슈거 제로', true],
  ['농심', '새우깡', '매운 쌀 블랙'], ['농심', '포테토칩', '오리지널', true],
  ['오리온', '포카칩', '오리지널 어니언', true],
  ['오리온', '초코파이', '정 바나나', true],
  ['해태', '허니버터칩'], ['롯데', '빼빼로', '아몬드 누드초코 초코', true],
  ['', '포카리스웨트', '이온워터'], ['롯데', '밀키스', '제로 딸기 바나나'],
  ['농심', '포스틱'], ['농심', '오징어집'], ['농심', '양파링'], ['농심', '꿀꽈배기'],
  ['해태', '맛동산'], ['해태', '홈런볼', '초코 소금우유', true],
  ['오리온', '꼬북칩', '콘스프맛 초코츄러스맛', true],
  ['남양유업', '초코에몽'], ['켈로그', '콘푸로스트'], ['포스트','오레오오즈'],
  ['CJ', '스팸', '클래식 마일드', true], ['오뚜기', '카레', '약간매운맛 매운맛 순한맛', true],
  ['', '프링글스', '오리지널 사워크림어니언 핫앤스파이시', true]
]

export const foodLabels:ReadonlyArray<Family>=foods
// Review-only dictionary for noisy shelf lettering. Variants and sizes
// deliberately do not default to a particular pack.
export const shelfNames = foods.filter(([brand, product, , required]) =>
  !!brand && product.length >= 3 && !required
).map(([brand, product]) => ({ brand, product }))

// Preserve the full search term on these labels, including format and scent.
// Match words even when the logo and variant are on different lines.
const labels = [
  '팬틴 프레스티지 데미지 리페어 트리트먼트', '종가 일상행복 포기김치 배추김치',
  '종가 행복이온 전라도 포기김치 배추김치', '하기스 퓨어 그린 생분해 아기물티슈', '유한락스 후로랄',
  '유한락스 레귤러', '동원 라이트스탠다드 참치', '맥심 모카골드 마일드',
  '석수 무라벨 생수', '동원샘물 무라벨 생수', '부르르 제로콜라',
  '모나리자 내추럴 플러스 물티슈 캡형', '시치미 데일리 물티슈 리필형',
  '허글리 초고농축 액상 세탁세제 코튼캔디'
]
const household: Family[] = [
  ['베베숲 깨끗한나라 아이러브베베 페넬로페 브라운 크리넥스 노브랜드', '물티슈',
    '페퍼민트블루 페퍼민트 시그니처블루 시그니처 프레쉬 프리미엄 아이보리 비데 센서티브 아기'],
  ['크리넥스 깨끗한나라 코디 잘풀리는집 노브랜드', '화장지',
    '피톤치드케어 순수소프트 순수 데코앤소프트 데코 울트라클린'],
  ['미쟝센 엘라스틴 닥터그루트 헤드앤숄더 케라시스 도브 려', '샴푸',
    '퍼펙트세럼 데미지케어 리페어 모이스처 쿨멘솔 클린앤밸런스 탈모증상완화'],
  ['퍼실 테크 비트 리큐 다우니 액츠 스파크', '세탁세제',
    '딥클린플러스 딥클린 파워젤 하이진젤 실내건조 오리지널'],
  ['트리오 자연퐁 참그린 프릴 퐁퐁', '주방세제',
    '베이킹소다 녹차 레몬 자몽 오렌지 매실 오리지널'],
  ['2080 페리오 메디안 센소다인 죽염 콜게이트', '치약',
    '어드밴스드 오리지널 치석케어 클래식 후레쉬 민트 화이트닝 프로폴리스']
]

// Reduce logo spellings and common English/Korean duplicates to the same key.
function normalizeLogos(text: string) {
  return text.replace(/nongshim/g, '농심').replace(/ottogi/g, '오뚜기').replace(/samyang/g, '삼양')
    .replace(/shinram(?:yun|yeon|en)|[辛신]라[면麵麺]/g, '신라면')
    .replace(/chapagetti/g, '짜파게티').replace(/jinram(?:yun|yeon|en)/g, '진라면')
    .replace(/buldak(?:ramen)?/g, '불닭볶음면').replace(/carbonara/g, '까르보')
    .replace(/(?:제주)?삼다수|(?:jeju)?samdasoo/g, '제주삼다수')
    .replace(/cocacola/g, '코카콜라').replace(/(?:zerosugar|zero)/g, '제로')
    .replace(/코카콜라제로슈거/g, '코카콜라제로')
    .replace(/pocarisweat/g, '포카리스웨트').replace(/pepsi/g, '펩시').replace(/milkis/g, '밀키스')
    .replace(/spam/g, '스팸').replace(/classic/g, '클래식').replace(/mild/g, '마일드')
    .replace(/(?:농심辛|辛농심)(?!라)/g, '농심신라면').replace(/오리지날/g, '오리지널')
    .replace(/pringles/g, '프링글스').replace(/original/g, '오리지널').replace(/black/g, '블랙')
    .replace(/씨제이(?:제일제당)?|cj제일제당/g, 'cj')
    .replace(/persil/g, '퍼실').replace(/kleenex/g, '크리넥스').replace(/shampoo/g, '샴푸')
    .replace(/두루마리(?:휴지|화장지)|롤휴지/g, '화장지').replace(/액체세제/g, '액체세탁세제')
}

function identify(body: string) {
  const matches: { name: string; clear: boolean }[] = []
  for (const name of labels) {
    const parts = name.split(' ')
    if (parts.every(part => body.includes(part))) {
      const rest = parts.reduce((str, part) => str.replaceAll(part, ''), body)
      matches.push({ name, clear: !rest })
    }
  }
  for (const [brands, product, variants = '', required] of [...foods, ...household]) {
    if (!body.includes(product)) continue
    if (product === '카레' && !body.includes('오뚜기')) continue
    if (product === '비빔면' && !body.includes('팔도')) continue
    const generic = brands.includes(' ')
    const brand = generic ? brands.split(' ').find(b => body.includes(b)) : brands
    if (brand === undefined) continue
    let rest = body.replaceAll(product, '').replaceAll(brand.toLowerCase(), '')
    const take = (options: string) => options.split(' ').filter(word => {
      if (!word || !rest.includes(word)) return false
      rest = rest.replaceAll(word, '')
      return true
    })
    const variant = take(variants)
    const form = take(product === '화장지' ? '3겹 2겹 4겹' : generic ? '캡형 리필형 리필 본품'
      : /라면|너구리|짜파게티|불닭볶음면|비빔면|진짬뽕/.test(product) ? '큰사발면 큰사발 사발면 큰컵 작은컵 소컵 컵' : '')
    const kind = product === '세탁세제' ? take('드럼용 일반용 겸용 액체 분말') : []
    const prefix = ['불닭볶음면', '너구리', '국산콩두부'].includes(product) ||
      (product === '새우깡' && !variant.includes('블랙')) || generic
    const name = [product.startsWith(brand) ? '' : brand, ...(prefix ? variant : []),
      ...kind, ...(product === '화장지' ? form : []), product, ...(prefix ? [] : variant),
      ...(product === '화장지' ? [] : form)].filter(Boolean).join(' ')
    // Unknown words can represent a different flavour or format. Return a
    // reviewable suggestion, never copy arbitrary OCR text into a search.
    const clear = !rest && variant.length <= 1 && form.length <= 1 && kind.length <= 1 &&
      (!(required || generic) || variant.length === 1)
    matches.push({ name, clear })
  }
  return matches
}

const measure = /(\d+(?:\.\d+)?)\s*(ml|kg|g|l|cc|매|롤|m)(?![a-wyz]|\s*당)/g
const bundle = /(?:[×x*+]\s*\d|\d\s*\+|\d+\s*(?:개입|입|개|봉|병|팩|통|캔|박스|세트)|세트|묶음|멀티|기획|증정|혼합|골라담기)/

/** Use the printed single-item size only. Quantity and price belong to LabelReader. */
export function recognizePackage(lines: string[], barcode = ''): Package | null {
  const code = units.get(barcode.trim().replace(/^0+(?=88002798$)/, ''))
  const label = lines.slice(0, 50).map(line => line.slice(0, 120).normalize('NFKC').toLowerCase()
    .replace(/(\d),(?=\d{3}\s*(?:ml|g))/g, '$1')
    .replace(/밀리리터/g, 'ml').replace(/리터/g, 'l').replace(/킬로그램/g, 'kg').replace(/그램/g, 'g')
    .replace(/(?:단위\s*가격|\d+(?:\.\d+)?\s*(?:ml|kg|g|l|매|롤)\s*당|[\d,]+\s*원\s*\/|영양|나트륨|단백질|탄수화물|당류|지방\s*\d|원재료|소비기한|제조원|고객센터|www\.|https?:|nutrition|ingredients).*/g, '')
    .replace(/(?:총\s*)?(?:내용량|중량|용량|상품명|제품명|품명|판매가|할인가|가격|net\s*(?:wt|weight))|\d+\s*kcal|[\d,]+\s*원/g, '')
    .replace(/^(?:₩\s*)?\d{1,3}(?:,\d{3})+$/g, '')
    .trim()).join(' ')
  const sizes = new Set<string>()
  const text = label.replace(measure, (_, number, unit) => {
    const value = Number(number)
    if (value > 0 && value <= 50000) sizes.add(value + (unit === 'l' ? 'L' : unit === 'cc' ? 'ml' : unit))
    return ' '
  })
  const body = normalizeLogos(text.replace(/(\d+롤)|[×x*](?=\s*$)/g, '$1').replace(/[^a-z0-9가-힣辛麵麺%]/g, ''))
  const matches = identify(body)
  if (matches.length > 1) return null
  const item = matches[0]
  if (!item && !code) return null
  const [name, known] = code ?? [item.name, '']
  const [printed = ''] = sizes
  const rolls = [...sizes].find(s => s.endsWith('롤'))
  const length = [...sizes].find(s => s.endsWith('m'))
  const paper = name.includes('화장지') && rolls && length && sizes.size === 2
  const size = paper ? length + ' ' + rolls : sizes.size === 1 ? printed : ''
  const pack = bundle.test(label.replace(/(\d\s*m)\s*[×x*]\s*(?=\d+\s*롤)/g, '$1 '))
  const conflict = (item && name !== item.name) || (known && size && known !== size)
  const clear = code ? !conflict && (!body || !!item?.clear) : item.clear
  const unitOK = name.includes('물티슈') ? size.endsWith('매') :
    name.includes('화장지') ? !!paper :
    /삼다수|아이시스|우유|콜라|펩시|사이다|생수|샴푸|포카리스웨트|밀키스|초코에몽|유한락스|트리트먼트/.test(name) ? /(?:ml|L)$/.test(size) :
    /김치 배추김치/.test(name) ? /(?:g|kg)$/.test(size) :
    /세제/.test(name) ? /(?:g|ml|L)$/.test(size) : size.endsWith('g')
  return {
    name, size: known || size,
    confident: !!clear && !pack && (sizes.size ? unitOK : !!known) &&
      lines.length < 50 && lines.every(line => line.length < 120)
  }
}
