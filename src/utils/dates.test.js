import { describe, expect, it } from 'vitest'
import { inRange, periodBuckets, periodRange } from './dates'

// 2026-03-11 is a Wednesday; March 2026 has 31 days, February has 28.
const WED = new Date(2026, 2, 11, 14, 30, 0)

describe('periodRange', () => {
  it('spans midnight to end-of-day for a single day', () => {
    const { start, end } = periodRange('day', WED)
    expect(start.getHours()).toBe(0)
    expect(start.getDate()).toBe(11)
    expect(end.getDate()).toBe(11)
    expect(end.getHours()).toBe(23)
    expect(end.getMinutes()).toBe(59)
  })

  it('starts the week on Monday, not Sunday', () => {
    const { start, end } = periodRange('week', WED)
    expect(start.getDay()).toBe(1) // Monday
    expect(start.getDate()).toBe(9)
    expect(end.getDay()).toBe(0) // Sunday
    expect(end.getDate()).toBe(15)
  })

  it('rolls a Sunday back to the Monday six days earlier', () => {
    // 2026-03-15 is a Sunday: it belongs to the week starting Monday the 9th.
    const sunday = new Date(2026, 2, 15, 10, 0, 0)
    const { start, end } = periodRange('week', sunday)
    expect(start.getDate()).toBe(9)
    expect(end.getDate()).toBe(15)
  })

  it('keeps a Monday as its own week start', () => {
    const monday = new Date(2026, 2, 9, 10, 0, 0)
    expect(periodRange('week', monday).start.getDate()).toBe(9)
  })

  it('covers the first to last day of the month', () => {
    const { start, end } = periodRange('month', WED)
    expect(start.getDate()).toBe(1)
    expect(start.getMonth()).toBe(2)
    expect(end.getDate()).toBe(31)
    expect(end.getMonth()).toBe(2)
  })

  it('ends a short month on its real last day', () => {
    const feb = new Date(2026, 1, 14)
    const { end } = periodRange('month', feb)
    expect(end.getDate()).toBe(28)
    expect(end.getMonth()).toBe(1)
  })

  it('covers January 1 to December 31 for a year', () => {
    const { start, end } = periodRange('year', WED)
    expect(start.getMonth()).toBe(0)
    expect(start.getDate()).toBe(1)
    expect(end.getMonth()).toBe(11)
    expect(end.getDate()).toBe(31)
  })
})

describe('inRange', () => {
  const range = { start: new Date(2026, 2, 1, 0, 0, 0), end: new Date(2026, 2, 31, 23, 59, 59, 999) }

  it('includes both boundaries', () => {
    expect(inRange(range.start, range)).toBe(true)
    expect(inRange(range.end, range)).toBe(true)
  })

  it('excludes dates just outside', () => {
    expect(inRange(new Date(2026, 1, 28, 23, 59, 59, 999), range)).toBe(false)
    expect(inRange(new Date(2026, 3, 1, 0, 0, 0), range)).toBe(false)
  })

  it('accepts a parseable string as well as a Date', () => {
    expect(inRange('2026-03-15', range)).toBe(true)
  })
})

describe('periodBuckets', () => {
  it('splits a day into six 4-hour blocks', () => {
    const buckets = periodBuckets('day', WED)
    expect(buckets).toHaveLength(6)
    expect(buckets.map((b) => b.label)).toEqual(['00h', '04h', '08h', '12h', '16h', '20h'])
    expect(buckets[0].start.getHours()).toBe(0)
    expect(buckets[5].end.getHours()).toBe(23)
  })

  it('gives a week seven day-buckets labelled Mon to Sun', () => {
    const buckets = periodBuckets('week', WED)
    expect(buckets).toHaveLength(7)
    expect(buckets.map((b) => b.label)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
    expect(buckets[0].start.getDate()).toBe(9)
    expect(buckets[6].start.getDate()).toBe(15)
  })

  it('gives a year twelve month-buckets', () => {
    const buckets = periodBuckets('year', WED)
    expect(buckets).toHaveLength(12)
    expect(buckets[0].label).toBe('Jan')
    expect(buckets[11].label).toBe('Dec')
    expect(buckets[11].end.getDate()).toBe(31)
  })

  describe('month bucketing when the month does not divide by 7', () => {
    it('adds a short final week for a 31-day month', () => {
      // 31 days = four full weeks plus a 3-day remainder.
      const buckets = periodBuckets('month', WED)
      expect(buckets).toHaveLength(5)
      expect(buckets.map((b) => b.label)).toEqual(['W1', 'W2', 'W3', 'W4', 'W5'])
      expect(buckets[4].start.getDate()).toBe(29)
      // The last bucket must be clamped to the 31st, never spill into April.
      expect(buckets[4].end.getDate()).toBe(31)
      expect(buckets[4].end.getMonth()).toBe(2)
    })

    it('produces exactly four buckets for a 28-day February', () => {
      const buckets = periodBuckets('month', new Date(2026, 1, 14))
      expect(buckets).toHaveLength(4)
      expect(buckets[3].end.getDate()).toBe(28)
      expect(buckets[3].end.getMonth()).toBe(1)
    })

    it('covers every day of the month with no gaps between buckets', () => {
      const buckets = periodBuckets('month', WED)
      for (let i = 1; i < buckets.length; i++) {
        const gapMs = buckets[i].start.getTime() - buckets[i - 1].end.getTime()
        expect(gapMs).toBe(1) // contiguous to the millisecond
      }
      expect(buckets[0].start.getDate()).toBe(1)
    })
  })
})
