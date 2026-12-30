export function dayKey(d: Date | number): string {
  const date = typeof d === 'number' ? new Date(d) : d
  if (!Number.isFinite(date.getTime())) return ''
  const year = String(date.getFullYear()).padStart(4, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

// 현지 달력의 하루는 일광절약시간 전환일에 23시간이나 25시간일 수 있다.
export function shift(d: Date, n: number): Date {
  const result = new Date(d.getTime())
  result.setDate(result.getDate() + n)
  return result
}
