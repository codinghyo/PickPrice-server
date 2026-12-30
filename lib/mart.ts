import { decodeText, matchPack, privateQuery, sizedQuery, type Match } from './live.ts'
import { equivalentCaption, equivalentProduct } from './merchandise.ts'
import { domesticShipping, statedFee } from './order-evidence.ts'

type Read = (url: string) => Promise<string>

// Product links from the public noodle aisle. Use them only for navigation,
// never to infer the current product, availability, pack size or price.
const regionalProducts = new Map([
  [1588, '오뚜기-진라면-매운맛-120g-1개'],
  [1589, '오뚜기-진라면-순한맛-120g-1개'],
  [1572, '오뚜기-열라면-120g-1개'],
  [1164, '오뚜기-스낵면-108g-1개'],
  [1570, '팔도-비빔면-130g-1개'],
  [1590, '농심-신라면-120g-1개'],
  [1591, '농심-신라면-건면-97g-1개'],
  [1583, '농심-안성탕면-125g-1개'],
  [1587, '농심-올리브-짜파게티-140g-1개'],
  [1592, '농심-얼큰한-너구리-120g-1개'],
  [1050, '농심-육개장-사발면-86g-1개'],
  [1582, '농심-김치사발면-86g-1개'],
  [1270, '농심-오징어짬뽕-124g-1개'],
  [1168, '삼양-나가사끼-짬뽕-115g-1개']
])

export async function regionalNoodles(q: string, text: Read, _partial: () => void, count: number): Promise<Match[]> {
  if (count !== 1 || privateQuery(q) || !sizedQuery(q)) return []
  const item = [...regionalProducts].find(([, slug]) => matchPack(q, slug.replaceAll('-', ' ')) === 1)
  if (!item) return []
  const [id, slug] = item
  const canonical = 'https://wacamping.co.kr/product/' + slug + '/' + id + '/'
  const url = new URL(canonical).href
  const html = (await text(url)).replace(/<!--[\s\S]*?-->/g, '')
  const data = html.match(/<script type="application\/ld\+json">([^<]{1,15000})<\/script>/i)?.[1]
  if (!data) throw Error('와캠핑 상품 정보를 읽을 수 없어요.')
  const product = JSON.parse(data)
  const offer = product?.offers
  if (product?.['@type'] !== 'Product' || product['@id'] !== canonical ||
      product.sku !== 'cafe24_wacamping2_1_' + id || typeof product.name !== 'string' ||
      matchPack(q, product.name) !== 1 || offer?.['@type'] !== 'Offer' || offer.url !== canonical ||
      offer.priceCurrency !== 'KRW' || offer.availability !== 'https://schema.org/InStock') return []
  const amount = offer.price
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > 99999999 ||
      !html.includes('<td>' + product.name + '</td>')) return []
  const shown = html.match(/<strong id="span_product_price_text">\s*([\d,]+)원\s*<\/strong>/)?.[1]
  if (shown !== amount.toLocaleString('ko-KR') ||
      !html.includes('<meta property="product:price:amount" content="' + amount + '"')) return []
  const conditions = ["product_min = '1'", "buy_unit = '1'", "has_option = 'F'", "is_soldout_icon = 'F'", "sIsNonmemberLimit = 'F'"]
  if (!conditions.every(flag => html.includes('var ' + flag + ';'))) return []
  // One unit is listed, but destination and basket restrictions apply.
  // Keep out of rankings, savings, trends, wholesale and price alerts.
  return [{ seller: '와캠핑', provider: '와캠핑', channel: 'regional', title: product.name, amount,
    quantity: 1, shipping: null, url, checkedAt: Date.now(), reason: '지역·주문 조건 제한',
    note: '숙소 전용 · 지역·주문 금액 조건 확인' }]
}

type Product = { id: string; slug: string; key: string }
const origin = 'https://nongshimmall.com'
const detail = origin + '/product/detail.html?product_no='
const indexKey = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[\s()[\].-]/g, '')
let index: { products: Product[]; until: number } | undefined

// Cache only public product links. Neither the photo nor the search term
// leaves the app in these requests. Always recheck prices on the detail page.
async function products(text: Read) {
  if (index && index.until > Date.now()) return index.products
  const xml = await text(origin + '/sitemap.xml')
  const rows: Product[] = []
  for (const [, slug, id] of xml.matchAll(/<loc>https:\/\/nongshimmall\.com\/product\/([가-힣a-zA-Z0-9.-]{2,130})\/([1-9]\d{1,8})\/<\/loc>/g)) {
    rows.push({ id, slug, key: indexKey(slug).replace(/입$/, '') })
  }
  if (!rows.length) throw Error('농심몰 상품 목록을 확인할 수 없어요.')
  index = { products: rows, until: Date.now() + 3 * 60 * 60 * 1000 }
  return rows
}

function price(page: string, item: Product, q: string, count: number, branded: boolean, withPhoto = false): (Match & {thumbnail?: string}) | null {
  const canonical = origin + '/product/' + item.slug + '/' + item.id + '/'
  const html = page.replace(/<!--[\s\S]*?-->/g, '')
  const data = html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/i)?.[1]
  if (!data) throw Error('농심몰 상품 정보를 읽을 수 없어요.')
  const product = JSON.parse(data)
  const offer = product?.offers
  if (product?.['@type'] !== 'Product' || product['@id'] !== canonical ||
      product.sku !== 'cafe24_nsmall2022_1_' + item.id || typeof product.name !== 'string' ||
      offer?.['@type'] !== 'Offer' || offer.url !== canonical || offer.seller?.['@id'] !== origin + '/#organization' ||
      offer.priceCurrency !== 'KRW' || offer.availability !== 'https://schema.org/InStock') return null
  const amount = offer.price
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > 99999999) return null

  // Confirm a single orderable SKU at the ordinary price, with no option
  // selection, nonmember restriction, or minimum order of multiple packs.
  const flags = ["product_min = '1'", "buy_unit = '1'", "has_option = 'F'", "is_soldout_icon = 'F'", "sIsNonmemberLimit = 'F'"]
  if (!flags.every(flag => html.includes('var ' + flag + ';') && html.split('var '+flag.split(' ')[0]+' = ').length===2) ||
      ['eligibleQuantity','eligibleTransactionVolume','eligibleCustomerType','validForMemberTier','priceSpecification',
       'eligibleRegion','ineligibleRegion'].some(k=>k in offer)) return null
  const fields = new Map<string, string>()
  for (const [, key, row] of html.matchAll(/<tr data-title="([^"]{1,64})"[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cell = row.match(/<td\b[^>]*>([\s\S]*?)<\/td>/i)?.[1]
    if (cell) {
      const value=decodeText(cell.replace(/<[^>]+>/g, ''))
      if (fields.has(key)&&fields.get(key)!==value) return null
      fields.set(key,value)
    }
  }
  if (fields.get('상품명') !== product.name || fields.get('판매가') !== amount.toLocaleString('ko-KR') + '원' ||
      fields.get('배송방법') !== '택배') return null
  // The official shop also stocks other brands. Verify the manufacturer
  // before restoring a requested brand omitted from the product title.
  if (branded && !/^(?:㈜|\(주\)|주식회사)?\s*농심(?:\s|\/|$)/.test(fields.get('생산자 및 소재지') || '')) return null
  const title = (branded ? '농심 ' : '') + product.name
  if (matchPack(q, title) !== count) return null

  const policy = fields.get('배송비(실결제금액 기준)') || ''
  const terms = statedFee(policy,amount)
  const thumbnail = withPhoto ? officialHero(html,product) : undefined
  const row = { seller: '농심몰', provider: '농심몰', title, amount, quantity: count, checkedAt: Date.now(), url: detail + item.id, ...(thumbnail ? {thumbnail} : {}) }
  const evidence = {stock:'재고 있음 · 품절 표시 없음',order:'최소 주문 1 · 옵션 선택 불필요 · 비회원 주문 가능'}
  if (!terms || offer.shippingDetails!==undefined && domesticShipping(offer)!==terms.shipping) return { ...row, evidence, shipping: null }
  return { ...row, evidence:{...evidence,shipping:terms.basis}, shipping:terms.shipping }
}

// A gallery can include extra product views after the main image. Never
// promote those, or an OG image from an unrelated advertisement. The hero
// itself must point at the same product by both title and image URL.
function officialHero(source:string,product:{image?:unknown;name:string}){
  const first=Array.isArray(product.image)?product.image[0]:product.image
  if(!officialPackPhoto(first))return
  const tags=source.match(/<meta property="og:image"[^>]{1,450}>/gi)
  if(tags?.length!==1||!tags[0].includes(' content="'+first+'"'))return
  const hero=source.match(/<img\b[^>]{1,1024}\bclass="BigImage\s*"[^>]{0,250}>/gi)
  if(hero?.length!==1)return
  const src=hero[0].match(/\ssrc="([^"]{1,230})"/i)?.[1]
  const alt=hero[0].match(/\salt="([^"]{1,210})"/i)?.[1]
  if(!alt||decodeText(alt)!==product.name+' - 농심몰'||(src!==first&&src!==first.slice(6)))return
  return first
}

// The dedicated bundle comparison still excludes singles. The product
// list can use the same bounded set of up to three detail checks for both.
// Validate the exact brand, variant, weight, count, stock and order terms
// regardless of whether a representative photo could be verified.
export async function martPacks(q:string,text:Read,partial:()=>void,includeSingle=false){
  if(!/^농심\s/.test(q)||privateQuery(q)||!sizedQuery(q))return []
  const prefix=indexKey(q).replace(/^농심/,'')
  if(!/[가-힣]\d+(?:g|ml|l|kg)$/.test(prefix))return []
  const options=(await products(text)).flatMap(item=>{
    if(!item.key.startsWith(prefix))return []
    const count=item.key.slice(prefix.length)
    return /^[1-9]\d{0,2}$/.test(count)&&(includeSingle||Number(count)>1)?[{item,count:Number(count)}]:[]
  }).sort((a,b)=>a.count-b.count)
  const results=await Promise.allSettled(options.slice(0,3).map(async({item,count})=>{
    const html=await text(detail+item.id)
    const row=price(html,item,q,count,true,true)
    if(!row)return
    return {...row,productName:q,productId:item.id}
  }))
  return results.flatMap(result=>{
    if(result.status==='rejected'){partial();return []}
    return result.value?[result.value]:[]
  })
}
export function officialPackPhoto(src:unknown):src is string{
 return typeof src==='string'&&/^https:\/\/nongshimmall\.com\/web\/product\/big\/\d{6}\/[a-f0-9]{32}\.(?:jpg|jpeg|png|webp)$/.test(src)
}

export async function mart(q: string, text: Read, partial: () => void, count: number): Promise<Match[]> {
  if (privateQuery(q) || !sizedQuery(q) || !Number.isSafeInteger(count) || count < 1 || count > 9999) return []
  const term = indexKey(q).replace(/(\d)그램$/, '$1g').replace(/(\d)리터$/, '$1l')
  if (!/[가-힣].*\d(?:g|kg|ml|l)$/.test(term)) return []
  const branded = term.startsWith('농심')
  // A sitemap slug is only a hint. Never infer quantity or price from it.
  const key = term.replace(/^농심/, '') + count
  const items = (await products(text)).filter(item => item.key === key)
  const pages = await Promise.allSettled(items.slice(0, 3).map(async item =>
    price(await text(detail + item.id), item, q, count, branded)))
  if (items.length > pages.length) partial()
  const rows = pages.flatMap(result => {
    if (result.status === 'rejected') { partial(); return [] }
    return result.value ? [result.value] : []
  })
  return rows.sort((a, b) => a.amount - b.amount).slice(0, 1)
}

const lotte = 'https://www.lotteon.com'
const lotteDetail = lotte + '/p/product/'
const netSize = /\d+(?:\.\d+)?\s*(?:mg|kg|ml|cc|g|l)(?![a-z])/i
const lotteName = (s: string) => s.normalize('NFKC').trim().replace(/\s+/g, ' ')
  .replace(/^(?:LOTTE|롯데제과|롯데웰푸드) (?=[가-힣a-z]{2})/i, '롯데 ')

// One matched catalogue card is a locator only. Ignore any tracking links,
// prices, scripts or third-party URLs and build a canonical product URL.
type Card = { id: string; option: string; title: string; explicit: boolean }
function lotteCards(html: string, term: string): Card[] {
  const found = new Map<string, Card>()
  const cards = /"key":\s*"(LO[1-9]\d{5,12})_([1-9]\d{5,12})"\s*,\s*"pdId":\s*"\1"\s*,\s*"pdType":\s*"NORMAL"\s*,\s*"pdName":\s*"([^"\\]{2,130})"/g
  for (const [, id, variant, raw] of html.matchAll(cards)) {
    const title = lotteName(raw)
    const explicit = matchPack(term, equivalentCaption(term, title)) === 1
    if (!explicit && !equivalentProduct(term, title)) continue
    if (!found.has(id)) found.set(id, {id, option: id + '_' + variant, title, explicit})
    if (found.size === 3) break
  }
  return [...found.values()]
}

// "단일상품" alone only proves that there is no second selectable SKU.
// If the heading omits count, require the seller's statutory product name
// and full package weight/volume too. A case of 12 may have a 300g name
// but its corresponding packaged-unit declaration is 3600g.
function lottePackaging(properties: unknown, term: string, explicit: boolean) {
  if (!Array.isArray(properties)) return explicit && properties === undefined
  const size = term.match(netSize)?.[0]
  if (!size) return false
  let named = false, measured = false
  for (const field of properties) {
    if (field?.propertyID !== 'required-disclosure' || typeof field.name !== 'string') continue
    const key = field.name.replace(/\s/g, '')
    if (!/^(?:제품명|품명및모델명)$|포장단위|용량|판매수량|제품구성/.test(key)) continue
    if (typeof field.value !== 'string') return false
    const value = lotteName(field.value)
    if (explicit && /^\[?상세(?:정보|페이지|설명)?\s*참[고조]\]?$/.test(value)) continue
    if (/^(?:제품명|품명및모델명)$/.test(key)) {
      if (!equivalentProduct(term, value)) return false
      named = true
    } else {
      if (!/^(?:포장단위별(?:내용물의)?|내용물의)?용량(?:\(중량\))?(?:,수량)?$/.test(key)) return false
      const amount = value.replace(/\s*(?:,|×|x|\*)\s*1(?:개|통|병|봉|팩)$/i, '')
      if (amount.match(netSize)?.[0] !== amount || !equivalentProduct('단위 ' + size, '단위 ' + amount)) return false
      measured = true
    }
  }
  return explicit || named && measured
}

function lottePrice(html: string, card: Card, term: string, q: string): Match | undefined {
  const url = lotteDetail + card.id
  const data = html.match(/<script type="application\/json" id="metaDataJson">([\s\S]{1,300000}?)<\/script>/)?.[1]
  const schema = html.match(/<script type="application\/ld\+json">([\s\S]{1,300000}?)<\/script>/)?.[1]
  if (!data || !schema) return
  const meta = JSON.parse(data)?.product
  const item = meta?.basicInfo
  const entries = JSON.parse(schema)
  if (!Array.isArray(entries)) return
  const products = entries.filter(row => row?.['@type'] === 'Product')
  const product = products[0]
  if (products.length !== 1 || product.sku !== card.id || item?.pdNo !== card.id || item.spdNo !== card.id ||
      item.sitmNo !== card.option || item.sitmNm !== '단일상품' || !Array.isArray(item.sitmNoList) ||
      item.sitmNoList.length !== 1 || item.sitmNoList[0] !== card.option ||
      item.sitmSlStatCd !== 'SALE' || item.spdSlStatCd !== 'SALE' || item.pdTypCd !== 'GNRL_GNRL' ||
      item.ageLmtCd !== '0' || item.stffEusePdYn !== 'N' || item.excellentCustomerProductYn !== 'N' ||
      item.jntPurPdYn === 'Y' || ![0, 1].includes(item.minPurQty)) return
  const shown = decodeText(html.match(/<h1 class="ssr--text pdNm">([^<>]{2,150})<\/h1>/)?.[1] || '')
  if (![item.pdNm, product.name, shown].every(v => typeof v === 'string' && lotteName(v) === card.title) ||
      !lottePackaging(product.additionalProperty, term, card.explicit)) return
  const offer = product.offers
  if (offer?.['@type'] !== 'Offer' || offer.url !== url || offer.priceCurrency !== 'KRW' ||
      offer.seller?.name !== '롯데ON' || offer.availability !== 'https://schema.org/InStock' ||
      offer.itemCondition !== 'https://schema.org/NewCondition' || offer.eligibleQuantity ||
      offer.validForMemberTier || offer.eligibleCustomerType || offer.eligibleTransactionVolume ||
      offer.priceSpecification) return
  const amount = meta?.priceInfo?.slPrc
  const displayed = html.match(/<div class="ssr--text price"><strong><span>([\d,]+)<\/span><em>원<\/em><\/strong><\/div>/)?.[1]
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > 99999999 ||
      String(amount) !== offer.price || amount.toLocaleString('ko-KR') !== displayed) return
  const shipping=domesticShipping(offer)
  return {seller: '롯데ON', provider: '롯데ON', title: q + ' 1개', amount, quantity: 1,
    evidence:{stock:'판매 중 · 재고 있음',...(item.minPurQty===1?{order:'최소 주문 1 · 일반 상품'}:{}),
      ...(shipping!==null?{shipping:'국내 정액 배송 명시'}:{})},
    shipping, checkedAt: Date.now(), url}
}

export async function lotteOn(q: string, text: Read, partial: () => void, count: number): Promise<Match[]> {
  if (count !== 1 || privateQuery(q) || !sizedQuery(q) || !netSize.test(q) || q.length > 72 ||
      !/^[가-힣a-z\d\s.,()-]+$/i.test(q) || !/[가-힣]{2}/.test(q) ||
      /연락처|일련번호|주문번호|처방|성명|시리얼(?!\s*\d{1,4}\s*g$)|송장|회원|배송지|이메일|승인번호|(?:\d[ -]?){8}/.test(q) ||
      matchPack(q, q + ' 1개') !== 1) return []
  const term = lotteName(q)
  const url = lotte + '/csearch/search/search?render=search&platform=pc&q=' + encodeURIComponent(term)
  const cards = lotteCards(await text(url), term)
  const pages = await Promise.allSettled(cards.map(async card =>
    lottePrice(await text(lotteDetail + card.id), card, term, q)))
  return pages.flatMap(page => {
    if (page.status === 'rejected') { partial(); return [] }
    return page.value ? [page.value] : []
  }).sort((a, b) => a.amount - b.amount).slice(0, 1)
}
