// 결제 한 건의 총액만 기록한다. 같은 상품의 가격 비교와 반복 결제는 별개다.
export type Entry = {
  id: string
  date: string
  name: string
  amount: number
  itemAmount?: number
  category: string
  place: string
  note: string
  quantity?: number
  receipt?: string
  // A manually recorded payment retains its original id, even after linking.
  billRef?: string
}

export const categories = ['식비', '생활용품', '교통', '쇼핑', '건강', '문화·여가', '주거비', '구독', '공과금', '기타']

const pad = (n: number) => String(n).padStart(2, '0')
const validMonth = (s: string) => /^[1-9]\d{3}-(?:0[1-9]|1[0-2])$/.test(s)

export function monthKey(date: Date): string {
  const key = date.getFullYear() + '-' + pad(date.getMonth() + 1)
  return validMonth(key) ? key : ''
}

export function shiftMonth(month: string, offset: number): string {
  if (!validMonth(month) || !Number.isSafeInteger(offset)) return ''
  const index = Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1 + offset
  const key = Math.floor(index / 12) + '-' + pad(index % 12 + 1)
  return validMonth(key) ? key : ''
}

// 거래일은 현지 날짜 문자열 그대로 사용한다. UTC는 달력의 말일 계산에만 쓴다.
export function monthLength(month: string): number {
  if (!validMonth(month)) return 0
  return new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate()
}

export function validDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const day = Number(s.slice(8))
  return day > 0 && day <= monthLength(s.slice(0, 7))
}

export function validEntry(x: unknown): x is Entry {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return false
  const e = x as Partial<Entry>
  return typeof e.id === 'string' && e.id.length <= 128 && !!e.id.trim() &&
    typeof e.date === 'string' && validDate(e.date) &&
    typeof e.name === 'string' && e.name.length <= 100 && !!e.name.trim() &&
    typeof e.amount === 'number' && Number.isSafeInteger(e.amount) && e.amount > 0 && e.amount <= 99999999 &&
    typeof e.category === 'string' && categories.includes(e.category) &&
    typeof e.place === 'string' && e.place.length <= 100 &&
    typeof e.note === 'string' && e.note.length <= 500 &&
    (e.itemAmount===undefined||(Number.isSafeInteger(e.itemAmount)&&e.itemAmount>0&&e.itemAmount<=99999999)) &&
    (e.quantity===undefined||(Number.isSafeInteger(e.quantity)&&e.quantity>0&&e.quantity<=9999)) &&
    (e.receipt===undefined||typeof e.receipt==='string'&&e.receipt.length<=128) &&
    (e.billRef===undefined||typeof e.billRef==='string'&&!e.id.startsWith('bill:')&&
      /^bill:[A-Za-z0-9_-]{1,64}:[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(e.billRef))
}

export function removeEntry(entries: Entry[], id: string): Entry[] {
  return entries.filter(e => e.id !== id)
}

export function putEntry(entries: Entry[], entry: Entry): Entry[] {
  return validEntry(entry) ? [{ ...entry }, ...removeEntry(entries, entry.id)] : entries
}

export function monthSummary(entries: Entry[], month: string, today: Date) {
  const now = monthKey(today)
  const current = !!now && month === now
  const previousMonth = shiftMonth(month, -1)
  const available = !!now && validMonth(month) && month <= now
  const end = current ? today.getDate() : available ? monthLength(month) : 0
  const previousLength = available ? monthLength(previousMonth) : 0
  // 이번 달은 지난달에도 있던 날짜까지만 비교한다. 이미 끝난 달은 두 달 전체를 비교한다.
  const days = current ? Math.min(end, previousLength) : end
  const previousDays = current ? days : previousLength
  const rows: Entry[] = []
  const totals = new Map<string, number>()
  const seen = new Set<string>()
  let total = 0, previousTotal = 0, compared = 0, previousCompared = 0
  if (available) {
    for (const e of entries) {
      if (!validEntry(e) || seen.has(e.id)) continue
      seen.add(e.id)
      const key = e.date.slice(0, 7)
      const day = Number(e.date.slice(8))
      if (key === month && day <= end) {
        rows.push(e)
        total += e.amount
        totals.set(e.category, (totals.get(e.category) || 0) + e.amount)
        if (day <= days) compared += e.amount
      } else if (key === previousMonth) {
        previousTotal += e.amount
        if (day <= previousDays) previousCompared += e.amount
      }
    }
  }
  rows.sort((a, b) => b.date.localeCompare(a.date))
  const byCategory = Array.from(totals, ([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount)
  // 지출은 양수만 허용하므로 합계 0은 기록이 없는 상태다.
  const savings = compared && previousCompared ? previousCompared - compared : null
  return { month, previousMonth, current, days, previousDays, total, previousTotal,
    compared, previousCompared, savings, rows, byCategory }
}
