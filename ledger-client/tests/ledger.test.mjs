import test from 'node:test'
import assert from 'node:assert/strict'
import {
  categories, monthKey, shiftMonth, validEntry, putEntry, removeEntry, monthSummary
} from '../lib/ledger.ts'

const purchase = (id, date, amount, category = '식비') => ({
  id, date, amount, category, name: '우유', place: '편의점', note: ''
})
const today = new Date(2026, 11, 20, 18)
const current = entries => monthSummary(entries, '2026-12', today)

test('현재까지의 실제 결제와 지난달 같은 기간을 비교하고 이전 달 전체를 별도로 합산한다', () => {
  const entries = [
    purchase('1', '2026-12-01', 1700),
    purchase('2', '2026-11-01', 6500),
    purchase('3', '2026-11-20', 500),
    purchase('4', '2026-11-21', 3000),
    purchase('5', '2026-12-20', 2300, '생활용품'),
    purchase('6', '2026-12-21', 9000),
    purchase('7', '2026-10-31', 8000),
    purchase('8', '2026-12-19', 1000)
  ]
  const before = structuredClone(entries)
  assert.deepEqual(current(entries), {
    month: '2026-12', previousMonth: '2026-11', current: true, days: 20, previousDays: 20,
    total: 5000, previousTotal: 10000, compared: 5000, previousCompared: 7000, savings: 2000,
    rows: [entries[4], entries[7], entries[0]],
    byCategory: [{ category: '식비', amount: 2700 }, { category: '생활용품', amount: 2300 }]
  })
  assert.deepEqual(entries, before)
})

test('절약액은 지출 감소분이다. 증가, 동일, 기록 부족을 구별한다', () => {
  const last = purchase('1', '2026-11-19', 2000)
  const now = purchase('2', '2026-12-20', 2000)
  assert.equal(current([last, now]).savings, 0)
  assert.equal(current([last, now, { ...now, id: '3' }]).savings, -2000)
  for (const entries of [[], [last], [now], [now, { ...last, date: '2026-11-21' }]]) {
    assert.equal(current(entries).savings, null)
  }
})

test('지난달이 더 짧으면 공통 일자까지만 비교하되 이달 전체 지출은 유지한다', () => {
  for (const [year, end] of [[2024, 29], [2025, 28]]) {
    const early = purchase('1', year + '-03-' + end, 500)
    const late = purchase('2', year + '-03-31', 10000)
    const previous = purchase('3', year + '-02-' + end, 900)
    const summary = entries => monthSummary(entries, year + '-03', new Date(year, 2, 31))
    const s = summary([early, late, previous])
    assert.deepEqual([s.days, s.previousDays, s.compared, s.total, s.savings], [end, end, 500, 10500, 400])
    assert.equal(summary([late, previous]).savings, null)
  }
})

test('이전 달로 이동하면 31일과 윤일을 포함한 완료된 두 달을 비교한다', () => {
  const s = monthSummary([
    purchase('1', '2024-01-31', 4000), purchase('2', '2024-02-29', 1200),
    purchase('3', '2024-03-01', 9000)
  ], '2024-02', today)
  assert.deepEqual([s.current, s.days, s.previousDays, s.savings], [false, 29, 31, 2800])
  assert.equal(s.total, s.compared)
  assert.equal(s.previousTotal, s.previousCompared)
})

test('같은 상품의 두 결제를 유지하고 수정·삭제로 합계와 월 이동을 반영한다', () => {
  const a = purchase('a', '2026-12-10', 1700)
  const b = { ...a, id: 'b' }
  const entries = putEntry(putEntry([], a), b)
  assert.deepEqual(current(entries).rows, [b, a])
  assert.equal(current(entries).total, 3400)
  const changed = putEntry(entries, { ...a, date: '2026-11-09', amount: 3100 })
  assert.equal(changed.length, 2)
  assert.equal(current(changed).savings, 1400)
  assert.equal(current(removeEntry(changed, 'b')).total, 0)
  assert.equal(current(changed).total, 1700)
  assert.equal(current(entries).total, 3400)
  assert.equal(current([...changed, a]).total, 1700)
  assert.equal(putEntry(entries, { ...a, amount: -1 }), entries)
})

test('잘못된 달력 날짜, 분류, 금액, 가격 비교 기록을 지출 합계에서 제외한다', () => {
  const entry = purchase('a', '2026-12-12', 1)
  assert.ok(categories.every(category => validEntry({ ...entry, category, place: '', note: '기록' })))
  assert.ok(validEntry({ ...entry, date: '2000-02-29', amount: 99999999 }))
  const bad = [
    null, false, {}, [], { id: 'milk', name: '우유', store: 1500, count: 1, offers: [] },
    ...['2026-11-31','2026-12-32','2026-00-12','2026-13-01','2025-02-29','2100-02-29',
      '2026-01-00','2026-1-1','2026-12-01T00:00','2026-12-01Z',null].map(date => ({ ...entry, date })),
    ...[0,-1,0.1,'900',null,NaN,Infinity,100000000].map(amount => ({ ...entry, amount })),
    { ...entry, category: '미지정' }, { ...entry, name: '  ' }, { ...entry, id: '' },
    { ...entry, place: 42 }, { ...entry, note: undefined }, { ...entry, name: '가'.repeat(101) }
  ]
  for (const row of bad) assert.equal(validEntry(row), false)
  assert.deepEqual(current(bad), current([]))
  assert.equal(current([...bad, entry]).total, 1)
})

test('연도 변경과 잘못된 월, 미래 월을 처리한다', () => {
  assert.equal(shiftMonth('2027-01', -1), '2026-12')
  assert.equal(shiftMonth('2026-12', 1), '2027-01')
  assert.equal(shiftMonth('2026-01', -13), '2024-12')
  assert.equal(monthKey(new Date(NaN)), '')
  assert.equal(shiftMonth('2026-01', 1.5), '')
  for (const invalid of ['2026-0', '2026-1', '2026-00', '2026-13', '2026-12-01', '']) {
    assert.equal(shiftMonth(invalid, 1), '')
    assert.equal(monthSummary([], invalid, today).savings, null)
  }
  const future = monthSummary([purchase('a', '2027-01-01', 900)], '2027-01', today)
  assert.equal(future.total, 0)
  assert.equal(future.savings, null)
})

test('한국 현지 새해 자정을 기준으로 12월과 1월의 결제를 구분한다', () => {
  const previous = process.env.TZ
  try {
    process.env.TZ = 'Asia/Seoul'
    const jan = new Date('2026-12-31T15:00:00Z')
    assert.equal(monthKey(jan), '2027-01')
    assert.equal(monthKey(new Date(jan.getTime() - 1)), '2026-12')
    const s = monthSummary([
      purchase('a', '2027-01-01', 3000), purchase('b', '2026-12-01', 4000),
      purchase('c', '2026-12-31', 1500)
    ], monthKey(jan), jan)
    assert.deepEqual([s.days, s.savings, s.previousTotal], [1, 1000, 5500])
  } finally {
    if (previous === undefined) delete process.env.TZ
    else process.env.TZ = previous
  }
})
