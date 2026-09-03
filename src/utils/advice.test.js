import { describe, expect, it } from 'vitest'
import {
  budgetStatus,
  categoryBudgetStatus,
  generateAdvice,
  monthRange,
  savingsProgress,
} from './advice'

const CATEGORIES = [
  { id: 'food', name: 'Food', kind: 'expense', color: '#e06a6a', emoji: '🍔' },
  { id: 'rent', name: 'Rent', kind: 'expense', color: '#3b6fd4', emoji: '🏠' },
  { id: 'salary', name: 'Salary', kind: 'income', color: '#2fa97a', emoji: '💰' },
]

// Reference: the 10th of a 31-day month, so a third of the month has elapsed.
const REF = new Date(2026, 2, 10, 12, 0, 0)

const expense = (amount, day, categoryId = 'food', currency = 'IDR') => ({
  type: 'expense',
  accountId: 'idr-cash',
  categoryId,
  amount,
  currency,
  date: new Date(2026, 2, day),
})

const income = (amount, day, currency = 'IDR') => ({
  type: 'income',
  accountId: 'idr-cash',
  categoryId: 'salary',
  amount,
  currency,
  date: new Date(2026, 2, day),
})

describe('monthRange', () => {
  it('spans the whole current calendar month at offset 0', () => {
    const { start, end } = monthRange(0, REF)
    expect(start.getMonth()).toBe(2)
    expect(start.getDate()).toBe(1)
    expect(end.getDate()).toBe(31)
    expect(end.getHours()).toBe(23)
  })

  it('walks back to the previous month at offset -1', () => {
    const { start, end } = monthRange(-1, REF)
    expect(start.getMonth()).toBe(1)
    expect(start.getDate()).toBe(1)
    expect(end.getDate()).toBe(28) // February 2026
  })

  it('crosses the year boundary going backwards from January', () => {
    const jan = new Date(2026, 0, 15)
    const { start } = monthRange(-1, jan)
    expect(start.getFullYear()).toBe(2025)
    expect(start.getMonth()).toBe(11)
  })

  it('crosses the year boundary going forwards from December', () => {
    const dec = new Date(2026, 11, 15)
    const { start } = monthRange(1, dec)
    expect(start.getFullYear()).toBe(2027)
    expect(start.getMonth()).toBe(0)
  })
})

describe('budgetStatus', () => {
  it('reports no budget when the limit is zero or unset', () => {
    const s = budgetStatus('IDR', [expense(100, 5)], 0, REF)
    expect(s.hasBudget).toBe(false)
    expect(s.level).toBe('none')
  })

  it('is ok below 80% of the limit', () => {
    const s = budgetStatus('IDR', [expense(500, 5)], 1000, REF)
    expect(s.level).toBe('ok')
    expect(s.pct).toBe(50)
    expect(s.remaining).toBe(500)
  })

  it('warns as near at exactly 80%', () => {
    const s = budgetStatus('IDR', [expense(800, 5)], 1000, REF)
    expect(s.level).toBe('near')
    expect(s.pct).toBe(80)
  })

  it('flags over budget and reports a negative remaining', () => {
    const s = budgetStatus('IDR', [expense(1200, 5)], 1000, REF)
    expect(s.level).toBe('over')
    expect(s.remaining).toBe(-200)
  })

  describe('pace projection', () => {
    it('extrapolates the month-end total from spend so far', () => {
      // 300 spent by day 10 of a 31-day month -> 30/day -> 930 projected.
      const s = budgetStatus('IDR', [expense(300, 5)], 1000, REF)
      expect(s.dayOfMonth).toBe(10)
      expect(s.daysInMonth).toBe(31)
      expect(s.projected).toBeCloseTo(930, 5)
    })

    it('projects over the limit when the early pace is too fast', () => {
      const s = budgetStatus('IDR', [expense(500, 3)], 1000, REF)
      expect(s.projected).toBeCloseTo(1550, 5) // 50/day * 31
      expect(s.projected).toBeGreaterThan(s.limit)
      expect(s.level).toBe('ok') // not yet over, but on course to be
    })

    it('projects zero when nothing has been spent', () => {
      const s = budgetStatus('IDR', [], 1000, REF)
      expect(s.projected).toBe(0)
    })
  })

  it('counts only the requested currency', () => {
    const txs = [expense(500, 5, 'food', 'IDR'), expense(9999, 5, 'food', 'NTD')]
    expect(budgetStatus('IDR', txs, 1000, REF).expense).toBe(500)
  })

  it('ignores spend from other months', () => {
    const lastMonth = { ...expense(700, 5), date: new Date(2026, 1, 5) }
    expect(budgetStatus('IDR', [expense(200, 5), lastMonth], 1000, REF).expense).toBe(200)
  })
})

describe('savingsProgress', () => {
  it('reports no goal when the target is zero', () => {
    const p = savingsProgress('IDR', [income(500, 1)], 0, REF)
    expect(p.hasGoal).toBe(false)
    expect(p.pct).toBe(0)
  })

  it('measures net saved against the goal', () => {
    const txs = [income(1000, 1), expense(400, 5)]
    const p = savingsProgress('IDR', txs, 1000, REF)
    expect(p.net).toBe(600)
    expect(p.pct).toBe(60)
  })

  it('floors a negative net at 0% rather than reporting a negative percentage', () => {
    const txs = [income(100, 1), expense(400, 5)]
    const p = savingsProgress('IDR', txs, 1000, REF)
    expect(p.net).toBe(-300)
    expect(p.pct).toBe(0)
  })

  it('can exceed 100% when the goal is beaten', () => {
    const p = savingsProgress('IDR', [income(2000, 1)], 1000, REF)
    expect(p.pct).toBe(200)
  })
})

describe('categoryBudgetStatus', () => {
  it('returns nothing when no category budgets are set', () => {
    expect(categoryBudgetStatus('IDR', [expense(100, 5)], CATEGORIES, {}, REF)).toEqual([])
  })

  it('tracks spend against a per-category cap', () => {
    const [row] = categoryBudgetStatus('IDR', [expense(300, 5)], CATEGORIES, { food: 1000 }, REF)
    expect(row.category.id).toBe('food')
    expect(row.spent).toBe(300)
    expect(row.pct).toBe(30)
    expect(row.over).toBe(false)
    expect(row.near).toBe(false)
  })

  it('marks a category near its cap at 80%', () => {
    const [row] = categoryBudgetStatus('IDR', [expense(800, 5)], CATEGORIES, { food: 1000 }, REF)
    expect(row.near).toBe(true)
    expect(row.over).toBe(false)
  })

  it('marks a category over its cap and is not also near', () => {
    const [row] = categoryBudgetStatus('IDR', [expense(1100, 5)], CATEGORIES, { food: 1000 }, REF)
    expect(row.over).toBe(true)
    expect(row.near).toBe(false)
  })

  it('sorts the most-consumed budget first', () => {
    const txs = [expense(200, 5, 'food'), expense(900, 5, 'rent')]
    const rows = categoryBudgetStatus('IDR', txs, CATEGORIES, { food: 1000, rent: 1000 }, REF)
    expect(rows.map((r) => r.category.id)).toEqual(['rent', 'food'])
  })

  it('uses the category own colour for the bar', () => {
    const [row] = categoryBudgetStatus('IDR', [expense(300, 5)], CATEGORIES, { food: 1000 }, REF)
    expect(row.color).toBe('#e06a6a')
  })

  it('resolves colour correctly when one category name contains another', () => {
    // "Food" is a substring of "Fast Food" - a name-matching lookup would mix these up.
    const cats = [
      ...CATEGORIES,
      { id: 'fastfood', name: 'Fast Food', kind: 'expense', color: '#111111', emoji: '🍟' },
    ]
    // Fast Food outspends Food, so it sorts first and a substring lookup for
    // "Food" would find "Fast Food" ahead of the real match.
    const rows = categoryBudgetStatus(
      'IDR',
      [expense(100, 5, 'food'), expense(900, 5, 'fastfood')],
      cats,
      { food: 1000, fastfood: 1000 },
      REF,
    )
    const fast = rows.find((r) => r.category.id === 'fastfood')
    const food = rows.find((r) => r.category.id === 'food')
    expect(fast.color).toBe('#111111')
    expect(food.color).toBe('#e06a6a')
  })

  it('skips categories with a zero or missing budget', () => {
    const rows = categoryBudgetStatus('IDR', [expense(100, 5)], CATEGORIES, { food: 0 }, REF)
    expect(rows).toEqual([])
  })
})

describe('generateAdvice', () => {
  const base = { currency: 'IDR', categories: CATEGORIES, categoryBudgets: {}, ref: REF }

  it('always returns at least one tip', () => {
    const tips = generateAdvice({ ...base, transactions: [], budget: 0, savingsTarget: 0 })
    expect(tips.length).toBeGreaterThan(0)
  })

  it('prompts to set a budget when none exists', () => {
    const tips = generateAdvice({ ...base, transactions: [], budget: 0, savingsTarget: 0 })
    expect(tips.some((t) => /set a monthly budget/i.test(t.text))).toBe(true)
  })

  it('warns with a warn tone when over budget', () => {
    const tips = generateAdvice({
      ...base,
      transactions: [expense(1500, 5)],
      budget: 1000,
      savingsTarget: 0,
    })
    const over = tips.find((t) => /over budget/i.test(t.text))
    expect(over).toBeDefined()
    expect(over.tone).toBe('warn')
  })

  it('congratulates with a good tone when the savings goal is met', () => {
    const tips = generateAdvice({
      ...base,
      transactions: [income(5000, 1)],
      budget: 1000,
      savingsTarget: 1000,
    })
    const hit = tips.find((t) => /savings goal/i.test(t.text))
    expect(hit.tone).toBe('good')
  })

  it('names the dominant expense category when it exceeds 30% of spend', () => {
    const txs = [expense(900, 5, 'rent'), expense(100, 6, 'food')]
    const tips = generateAdvice({ ...base, transactions: txs, budget: 5000, savingsTarget: 0 })
    expect(tips.some((t) => /Rent/.test(t.text) && /biggest expense/i.test(t.text))).toBe(true)
  })

  it('flags a month-over-month spending rise', () => {
    const lastMonth = { ...expense(100, 5), date: new Date(2026, 1, 5) }
    const txs = [lastMonth, expense(200, 5)]
    const tips = generateAdvice({ ...base, transactions: txs, budget: 5000, savingsTarget: 0 })
    expect(tips.some((t) => /up 100%/.test(t.text))).toBe(true)
  })

  it('celebrates a month-over-month spending drop', () => {
    const lastMonth = { ...expense(1000, 5), date: new Date(2026, 1, 5) }
    const txs = [lastMonth, expense(500, 5)]
    const tips = generateAdvice({ ...base, transactions: txs, budget: 5000, savingsTarget: 0 })
    const down = tips.find((t) => /down 50%/.test(t.text))
    expect(down.tone).toBe('good')
  })

  it('reports a category that has blown its own cap', () => {
    const tips = generateAdvice({
      ...base,
      transactions: [expense(1200, 5, 'food')],
      budget: 100000,
      savingsTarget: 0,
      categoryBudgets: { food: 1000 },
    })
    expect(tips.some((t) => /Food/.test(t.text) && /over its/i.test(t.text))).toBe(true)
  })
})
