import {decodeText, matchPack, privateQuery, sizedQuery, type Match} from './live.ts'

const stores = new Map([['cu','CU'], ['gs25','GS25'], ['seven','세븐일레븐'], ['emart24','이마트24']])
const kst = 9 * 3600000
const day = 86400000
const won = (s: string) => /^[1-9]\d{0,2}(?:,\d{3}){0,2}$|^[1-9]\d{0,7}$/.test(s)
  ? Number(s.replaceAll(',', '')) : 0

// Both sources publish dates, not times. Never stamp an old quotation with
// the time of this request. Keep the original Korean calendar day in the note.
function dated(date: string, now: number) {
  const start = Date.parse(date + 'T00:00:00+09:00')
  if (!Number.isFinite(start) || start > now || now - start > 31 * day ||
      new Date(start + kst).toISOString().slice(0,10) !== date) return 0
  return start
}

function sameItem(q: string, label: string) {
  // "코카)코카콜라제로캔355ml" and "코카)코카콜라제로P500ml" use a
  // repeated manufacturer prefix and a container label. Do not drop a
  // different maker, variant, amount, or any indication of a multi-pack.
  const full = label.normalize('NFKC').replace(/\s+/g,'')
  if (/[×*+~]|세트|기획|박스|묶음|증정|\d+\s*(개|입|팩|봉|캔|병)/.test(full)) return false
  const name = full.replace(/^([가-힣a-z0-9]{2,})[)\]](?=\1)/i,'').replace(/[)\]]/g,'')
  const plain = name.replace(/(?:캔|페트|펫|PET|P)(?=\d+(?:\.\d+)?ml$)/,'')
  return [name, plain].some(s => matchPack(q, s + ' 1개') === 1)
}

async function promotions(q: string, keyword: string, text: Reader, count: number, now: number): Promise<Match[]> {
  const html = await text('https://pyony.com/search/?q=' + encodeURIComponent(keyword))
  const month = html.match(/<title>\s*편의점\s+(20\d\d)년\s*(\d{1,2})월\s+행사상품 목록[^<]*펴늬\s*<\/title>/)
  if (!month) throw Error('펴늬 검색 페이지를 확인할 수 없습니다.')
  const yearMonth = month[1] + '-' + month[2].padStart(2,'0')
  if (new Date(now + kst).toISOString().slice(0,7) !== yearMonth) return []
  const rows: Match[] = []
  const body = html.split('상품 이미지 끄기')[0]
  for (const match of body.matchAll(/<a href="(\/brands\/(cu|seven|gs25|emart24)\/products\/\d{1,10}\/)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const [,path,brand,card] = match
    const label = card.match(/<strong>([^<]{1,120})<\/strong>/)?.[1]
    if (!label || !sameItem(q, decodeText(label)) || !card.includes('font-' + brand + '-logo')) continue
    const stamp = card.match(/fa-sync-alt"><\/i>\s*(\d{1,2})\.(\d{1,2})\s*<\/small>/)
    if (!stamp || +stamp[1] !== +month[2]) continue
    const date = yearMonth + '-' + stamp[2].padStart(2,'0')
    const checkedAt = dated(date, now)
    if (!checkedAt) continue
    const costs = card.match(/fa-coins[^"]*"><\/i>\s*([\d,]+)\s*원\s*<span class="text-muted small">\(([\d,]+)원\)<\/span>/)
    const offer = card.match(/<span class="badge bg-(cu|seven|gs25|emart24) text-white">([1-4])\+1<\/span>/)
    if (!costs || !offer || offer[1] !== brand) continue
    const unit = won(costs[1]), paid = Number(offer[2])
    // Parentheses are the rounded promotional average. Only use it as a
    // consistency check. The unit price before it is what one item costs.
    if (!unit || Math.round(unit * paid / (paid + 1)) !== won(costs[2])) continue
    if (count !== 1 && count !== paid + 1) continue
    const amount = count === 1 ? unit : unit * paid
    if (amount > 99999999) continue
    const condition = count === 1 ? '1개 정상가' : paid + '+1 행사 적용 시 ' + count + '개'
    rows.push({seller:stores.get(brand)!, title:q + ' ' + count + '개', amount, shipping:0, quantity:count,
      url:'https://pyony.com' + path, provider:'펴늬', checkedAt, channel:'store',
      note:date + ' 갱신 · ' + condition + ' · 점포별 상이'})
  }
  return rows
}

async function surveyed(q: string, text: Reader, now: number): Promise<Match[]> {
  // Public product directory. Only open the exact matching detail page.
  // The directory itself contains averages, which must never enter the list.
  const base = 'https://oncorner.co.kr/p'
  const index = await text(base)
  if (!/<title>편의점 가격 마트와 비교/.test(index)) throw Error('온코너 상품 목록을 확인할 수 없습니다.')
  let url = '', label = '', size = ''
  for (const m of index.matchAll(/<a href="\/p\/(\d{1,9})">([^<]{1,100}\((\d+(?:\.\d+)?(?:kg|g|ml|L|매|장|롤))\))<\/a>/gi)) {
    if (!sameItem(q, decodeText(m[2]))) continue
    if (url && url !== base + '/' + m[1]) return []
    url = base + '/' + m[1]
    label = m[2]
    size = m[3]
  }
  if (!url) return []
  const html = await text(url)
  if (!html.includes('<h1>' + label + ' 편의점 가격</h1>') || !html.includes('<p class="sub">' + size + '</p>')) return []
  const date = html.match(/<p class="basis">한국소비자원 참가격 · 조사일 (\d{4}-\d{2}-\d{2}) · 편의점은 본사 조사가/)?.[1]
  const checkedAt = date && dated(date, now)
  if (!checkedAt) return []
  const table = html.match(/<ul class="cmp">([\s\S]*?)<\/ul>/)?.[1] || ''
  const rows: Match[] = []
  for (const m of table.matchAll(/<li><span class="lb">(CU|GS25|세븐일레븐|이마트24)<\/span><span class="bar"><i[^>]*><\/i><\/span><em>([\d,]+)원<\/em><\/li>/g)) {
    const amount = won(m[2])
    if (!amount || amount > 99999999) continue
    rows.push({seller:m[1], title:q + ' 1개', amount, shipping:0, quantity:1, url,
      provider:'참가격 · 온코너', checkedAt, channel:'survey',
      note:date + ' 편의점 본사 조사가 · 행사 제외 · 점포별 상이'})
  }
  return rows
}

type Reader = (url: string) => Promise<string>
export async function convenience(q: string, text: Reader, partial: () => void, count: number): Promise<Match[]> {
  if (!Number.isSafeInteger(count) || count < 1 || count > 5 || privateQuery(q) || !sizedQuery(q) ||
      matchPack(q, q + ' 1개') !== 1) return []
  const keyword = q.normalize('NFKC').match(/^([가-힣a-z0-9 &.-]+?)\s*\(?\d+(?:\.\d+)?\s*(?:kg|g|ml|l|매|장|롤)\)?$/i)?.[1].trim()
  if (!keyword || !/[가-힣a-z]{2}/i.test(keyword) || /\d{6}/.test(keyword)) return []
  const now = Date.now()
  const jobs = [promotions(q, keyword, text, count, now)]
  if (count === 1) jobs.push(surveyed(q, text, now))
  const responses = await Promise.allSettled(jobs)
  if (responses.every(r => r.status === 'rejected')) throw responses[0].reason
  const best = new Map<string, Match>()
  for (const response of responses) {
    if (response.status === 'rejected') { partial(); continue }
    for (const row of response.value) {
      const previous = best.get(row.seller)
      if (!previous || (previous.channel === row.channel && row.amount < previous.amount)) best.set(row.seller,row)
    }
  }
  return [...best.values()]
}
