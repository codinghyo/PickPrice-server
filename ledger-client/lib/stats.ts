import { rank, total, type Basket } from './shop.ts'

import {dayKey,shift} from './calendar.ts'
export {dayKey,shift}

function midnight(d: Date, offset = 0): Date {
  const date = shift(d, offset)
  date.setHours(0, 0, 0, 0)
  return date
}

export function week(d: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => midnight(d, i - d.getDay()))
}

export function inPeriod(log: Basket, start: Date, end: Date): boolean {
  const time = log?.time
  return typeof time === 'number' && time >= midnight(start).getTime() &&
    time < midnight(end, 1).getTime()
}

export function sameDay(log: Basket, d: Date): boolean {
  return inPeriod(log, d, d)
}

// Earlier versions saved one comparison per product with no store tag.
function sameSlot(log:Basket,item:Basket,now:Date) {
  return log.id===item.id && (log.place||'마트')===(item.place||'마트') && sameDay(log,now)
}

export function comparisonState(logs:Basket[], item:Basket, now:Date):'new'|'saved'|'changed' {
  const previous=logs.find(log=>sameSlot(log,item,now))
  if(!previous)return 'new'
  const signature=(entry:Basket)=>JSON.stringify([entry.name,entry.size,entry.store,entry.count,
    rank(entry.store,entry.count,entry.offers).rows.map(o=>[o.seller,o.amount,o.provider,o.checkedAt,o.title,o.url,o.channel,total(o)])])
  return signature(item)===signature(previous)?'saved':'changed'
}

export function saveComparison(logs: Basket[], item: Basket, now: Date): Basket[] {
  if (!summary([item]).count || !dayKey(now)) return logs
  const place = item.place || '마트'
  const keep = logs.filter(p => !sameSlot(p,item,now))
  return [{ ...item, place, time: now.getTime() }, ...keep].slice(0, 200)
}

export function rangeLength({ start, end }: { start: Date; end: Date }): number {
  const calendar = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
  return 1 + (calendar(end) - calendar(start)) / 86400000
}

export function periods(today: Date): { name: string; start: Date; end: Date }[] {
  const range = (name: string, days: number, endOffset = 0) => ({
    name,
    start: midnight(today, endOffset - days + 1),
    end: new Date(midnight(today, endOffset + 1).getTime() - 1)
  })
  return [
    range('최근 7일', 7),
    range('지난주', 7, -today.getDay() - 1),
    range('최근 2주', 14),
    range('최근 30일', 30)
  ]
}

const positiveInteger = (value: number) => Number.isSafeInteger(value) && value > 0

// 예상 절약액은 같은 수량의 상품가 차액을 합산한다.
export function summary(logs: Basket[]) {
  const result = { total: 0, online: 0, store: 0, ties: 0, count: 0, local: 0, remote: 0 }
  for (const log of logs) {
    if (!log || !positiveInteger(log.store) || !positiveInteger(log.count) ||
        !Array.isArray(log.offers)) continue

    const {best}=rank(log.store,log.count,log.offers)
    if(!best)continue
    const local = log.store
    const remote = total(best)
    result.count++
    result.local += local
    result.remote += remote
    result.total += Math.abs(local - remote)
    if (local > remote) result.online++
    else if (local < remote) result.store++
    else result.ties++
  }
  return result
}
