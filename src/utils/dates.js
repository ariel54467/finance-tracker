export const PERIODS = [
  { key: 'day', label: 'Day' },
  { key: 'week', label: 'Week' },
  { key: 'month', label: 'Month' },
  { key: 'year', label: 'Year' },
]

function startOfDay(d) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

// Returns { start, end } Date bounds for the given period around `ref` (now).
export function periodRange(period, ref = new Date()) {
  const start = startOfDay(ref)
  const end = new Date(ref)
  end.setHours(23, 59, 59, 999)

  if (period === 'day') {
    return { start, end }
  }
  if (period === 'week') {
    // Week starts on Monday.
    const day = (start.getDay() + 6) % 7
    start.setDate(start.getDate() - day)
    const e = new Date(start)
    e.setDate(e.getDate() + 6)
    e.setHours(23, 59, 59, 999)
    return { start, end: e }
  }
  if (period === 'month') {
    const s = new Date(start.getFullYear(), start.getMonth(), 1)
    const e = new Date(start.getFullYear(), start.getMonth() + 1, 0, 23, 59, 59, 999)
    return { start: s, end: e }
  }
  // year
  const s = new Date(start.getFullYear(), 0, 1)
  const e = new Date(start.getFullYear(), 11, 31, 23, 59, 59, 999)
  return { start: s, end: e }
}

export function periodLabel(period, ref = new Date()) {
  const d = new Date(ref)
  if (period === 'day')
    return d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })
  if (period === 'week') {
    const { start, end } = periodRange('week', ref)
    return `${start.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} – ${end.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`
  }
  if (period === 'month')
    return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  return String(d.getFullYear())
}

export function inRange(date, { start, end }) {
  const t = date instanceof Date ? date.getTime() : new Date(date).getTime()
  return t >= start.getTime() && t <= end.getTime()
}

// Buckets for the income-vs-expense trend chart within a period.
// Returns an array of { key, label, start, end }.
export function periodBuckets(period, ref = new Date()) {
  const buckets = []
  if (period === 'day') {
    // 4-hour blocks across the day.
    const base = startOfDay(ref)
    for (let h = 0; h < 24; h += 4) {
      const s = new Date(base)
      s.setHours(h, 0, 0, 0)
      const e = new Date(base)
      e.setHours(h + 3, 59, 59, 999)
      buckets.push({ key: `${h}`, label: `${String(h).padStart(2, '0')}h`, start: s, end: e })
    }
  } else if (period === 'week') {
    const { start } = periodRange('week', ref)
    const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    for (let i = 0; i < 7; i++) {
      const s = new Date(start)
      s.setDate(s.getDate() + i)
      s.setHours(0, 0, 0, 0)
      const e = new Date(s)
      e.setHours(23, 59, 59, 999)
      buckets.push({ key: `${i}`, label: names[i], start: s, end: e })
    }
  } else if (period === 'month') {
    // Weekly buckets within the month.
    const y = ref.getFullYear()
    const m = ref.getMonth()
    const days = new Date(y, m + 1, 0).getDate()
    let wk = 1
    for (let d = 1; d <= days; d += 7) {
      const s = new Date(y, m, d, 0, 0, 0, 0)
      const e = new Date(y, m, Math.min(d + 6, days), 23, 59, 59, 999)
      buckets.push({ key: `w${wk}`, label: `W${wk}`, start: s, end: e })
      wk++
    }
  } else {
    // year -> 12 months
    const y = ref.getFullYear()
    const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    for (let m = 0; m < 12; m++) {
      const s = new Date(y, m, 1, 0, 0, 0, 0)
      const e = new Date(y, m + 1, 0, 23, 59, 59, 999)
      buckets.push({ key: `${m}`, label: names[m], start: s, end: e })
    }
  }
  return buckets
}
