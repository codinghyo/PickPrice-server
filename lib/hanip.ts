import type { Match } from './live'

type Row = Record<string, unknown>
type Post = (path: string, body: Row) => Promise<unknown>
type Product = { id: string; title: string; mpn: string; url: string; exact: boolean }

const isRow = (v: unknown): v is Row => !!v && typeof v === 'object' && !Array.isArray(v)
const text = (v: unknown) => typeof v === 'string' ? v.trim() : ''
const won = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
const partNumber = /^(?:[a-z0-9]{5,10}kh\/a|z[a-z0-9]{8,11})$/i
const appleProduct = /^(?:(?:apple|애플)\s*)?(?:아이폰|아이패드|아이맥|맥북|맥\s*(?:미니|스튜디오|프로)|에어팟|에어태그|비츠|iphone|ipad|imac|mac\s*(?:book|mini|studio|pro)|airpods?|airtag|beats|(?:apple|애플)\s*(?:워치|펜슬|watch|pencil|tv)|매직\s*(?:키보드|마우스|트랙패드)|magic\s*(?:keyboard|mouse|trackpad))/i

// 한입에는 Apple 모델과 옵션, 품번만 보낸다. 영수증 원문이나 연락처는 보내지 않는다.
function supported(q: string) {
  return q.length <= 60 && (partNumber.test(q) || appleProduct.test(q)) &&
    /^[a-z0-9가-힣 +.,()/\-]+$/i.test(q) &&
    !/(?:\d[ -]?){8}|https?:|(?:전화|주소|연락처|카드번호|주문번호|시리얼)/i.test(q)
}

function normalize(value: string) {
  return value.toLowerCase().replace(/[\s,()-]/g, '').replace(/^(?:apple|애플)/, '')
    .replace('iphone', '아이폰').replace('ipad', '아이패드').replace('macbook', '맥북')
    .replace('airpods', '에어팟').replace('pencil', '펜슬').replace('watch', '워치')
    .replace('프로', 'pro').replace('맥스', 'max').replace('에어', 'air')
    .replace('black', '블랙').replace('white', '화이트').replace('silver', '실버')
}

function readRows(data: unknown, key: 'results' | 'products'): Row[] {
  if (!isRow(data) || data.currency !== 'KRW' || !Array.isArray(data[key])) {
    throw new Error('한입의 원화 판매가 응답을 확인할 수 없어요.')
  }
  return data[key].filter(isRow)
}

function product(row: Row, query: string): Product | null {
  const id = text(row.id), title = text(row.title), mpn = text(row.mpn), url = text(row.url)
  if (!/^[1-9]\d{0,11}$/.test(id) || !title || title.length > 200) return null
  try {
    const link = new URL(url)
    if (link.origin !== 'https://hanip.net' || link.username || link.password ||
        !/^\/products\/[^/]+\/?$/.test(link.pathname)) return null
  } catch { return null }
  const options = isRow(row.options) ? row.options : {}
  if (options.refurb === true || /리퍼|중고|refurb/i.test(title)) return null
  const q = normalize(query)
  const byPart = partNumber.test(query) && query.toUpperCase() === mpn.toUpperCase()
  const complete = ['storage', 'ram', 'chip', 'color', 'connection'].every(key =>
    !options[key] || (typeof options[key] === 'string' && q.includes(normalize(options[key]))))
  const phoneReady = !q.startsWith('아이폰') || (!!text(options.storage) && !!text(options.color))
  const exact = byPart || (q === normalize(title) && complete && phoneReady)
  return { id, title, mpn, url, exact }
}

function price(item: Product, offer: Row, exact: boolean, now: number): Match | null {
  const seller = text(offer.store), amount = offer.price
  const timestamp = text(offer.checked_at)
  const checkedAt = Date.parse(timestamp)
  if (!seller || seller.length > 60 || !won(amount) || !amount ||
      !/(?:Z|[+-]\d\d:\d\d)$/.test(timestamp) || !Number.isFinite(checkedAt) || checkedAt > now) return null
  // 일반 재고 판매가만 사용한다. 카드·쿠폰·와우 할인가를 차감하지 않는다.
  if (offer.education_only || offer.wow_only || offer.preorder || offer.in_stock === false ||
      offer.out_of_stock || offer.stock === 0 || /교육|리퍼|중고|회원전용/.test(seller)) return null

  const shipping = won(offer.shipping_fee) ? offer.shipping_fee : null
  const reasons: string[] = []
  if (!exact) reasons.push('모델·용량·색상을 확인해 주세요')
  if (offer.late !== false || now - checkedAt > 3 * 60 * 60 * 1000) reasons.push('현재 판매가 확인 필요')
  if (offer.preorder !== false || offer.wow_only !== false) reasons.push('재고·회원 조건 확인 필요')

  return {
    provider: '한입', seller, title: item.title, url: item.url, checkedAt,
    amount, shipping, quantity: 1,
    ...(reasons.length ? { reason: reasons.join(' · ') } : {})
  }
}

// 사용자 요청 한 번에 모델 검색과 판매처 비교를 한 번씩만 호출한다.
export async function hanip(query: string, post: Post): Promise<Match[]> {
  const q = query.trim().normalize('NFKC').replace(/ +/g, ' ')
  if (!supported(q)) return []
  const found = await post('/api/agent/v1/find_prices', { query: q, limit: 10 })
  const results = readRows(found, 'results')
  const products = results.map(row => product(row, q)).filter((p): p is Product => p !== null)
  const exact = products.filter(p => p.exact)
  // 같은 이름에 품번만 덧붙인 모델이 따로 있으면 이름만으로 확정할 수 없다.
  const unique = exact.length === 1 && (partNumber.test(q) ||
    !products.some(p => p !== exact[0] && p.mpn &&
      normalize(p.title) === normalize(q + p.mpn)))
  const selected = new Map((unique ? exact : products).slice(0, 3).map(p => [p.id, p]))
  if (!selected.size) return []

  const response = await post('/api/agent/v1/compare_prices', { ids: [...selected.keys()] })
  const matches: Match[] = []
  const now = Date.now()
  for (const row of readRows(response, 'products')) {
    const item = product(row, q)
    if (!item) continue
    const previous = selected.get(item.id)
    if (!previous || previous.mpn !== item.mpn || previous.title !== item.title) continue
    if (!Array.isArray(row.offers)) throw new Error('한입의 쇼핑몰별 가격을 읽지 못했어요.')
    for (const offer of row.offers) {
      if (!isRow(offer)) continue
      const match = price(item, offer, unique && item.exact, now)
      if (match) matches.push(match)
    }
  }
  return matches
}
