import { describe, expect, it } from 'vitest'
import { expenseByCategory, isPassThrough, regularIncome, summarize } from './finance'
import { savingsProgress } from './advice'
import {
  averageMonthlySaving,
  fundBalances,
  goalPlan,
  regularIncomeIds,
  safeToSpend,
  savingsBalance,
  savingsThisMonth,
} from './coach'

const ACCOUNTS = [{ id: 'ntd-bank', currency: 'NTD', name: 'Bank NTD' }]

const CATEGORIES = [
  { id: 'salary', name: 'Salary', kind: 'income', color: '#2fa97a', emoji: '💰' },
  { id: 'allowance', name: 'Allowance', kind: 'income', color: '#4f7ee0', emoji: '🪙' },
  { id: 'gift', name: 'Gift', kind: 'income', color: '#9b7ede', emoji: '🎁' },
  { id: 'tuition', name: 'Tuition', kind: 'expense', color: '#3b6fd4', emoji: '🎓' },
  { id: 'food', name: 'Food', kind: 'expense', color: '#e06a6a', emoji: '🍔' },
]

// The 10th of a 31-day month.
const REF = new Date(2026, 2, 10, 12, 0, 0)
const MONTH = { start: new Date(2026, 2, 1), end: new Date(2026, 2, 31, 23, 59, 59, 999) }

// Allowance and salary are what you can save out of; a gift is not.
const REGULAR = new Set(['salary', 'allowance'])

const income = (amount, categoryId, day = 1, extra = {}) => ({
  type: 'income',
  accountId: 'ntd-bank',
  currency: 'NTD',
  categoryId,
  amount,
  date: new Date(2026, 2, day),
  ...extra,
})

const expense = (amount, categoryId, day = 5, extra = {}) => ({
  type: 'expense',
  accountId: 'ntd-bank',
  currency: 'NTD',
  categoryId,
  amount,
  date: new Date(2026, 2, day),
  ...extra,
})

const SCHOOL_FUND = { id: 'f-school', name: 'School', currency: 'NTD', color: '#3b6fd4' }

describe('isPassThrough', () => {
  it('covers both borrowed money and earmarked money', () => {
    expect(isPassThrough({ debtId: 'd1' })).toBe(true)
    expect(isPassThrough({ fundId: 'f-school' })).toBe(true)
    expect(isPassThrough({ categoryId: 'food' })).toBe(false)
  })
})

describe('earmarked money is not income or expense', () => {
  // The bug: NT$60,000 arrives on the 1st for tuition due on the 20th.
  const arrival = income(60000, 'allowance', 1, { fundId: 'f-school' })
  const payment = expense(60000, 'tuition', 20, { fundId: 'f-school' })

  it('keeps arriving school money out of income', () => {
    const txs = [income(40000, 'salary'), arrival]
    expect(summarize('NTD', txs, MONTH).income).toBe(40000)
  })

  it('keeps the tuition payment out of expense', () => {
    const txs = [expense(5000, 'food'), payment]
    expect(summarize('NTD', txs, MONTH).expense).toBe(5000)
  })

  it('keeps it out of the category breakdown', () => {
    const rows = expenseByCategory('NTD', [expense(5000, 'food'), payment], CATEGORIES, MONTH)
    expect(rows).toHaveLength(1)
    expect(rows[0].name).toBe('🍔 Food')
  })

  it('does not move safe-to-spend while the money sits unspent', () => {
    const base = { currency: 'NTD', accounts: ACCOUNTS, recurring: [], debts: [], ref: REF }
    const withoutSchoolMoney = safeToSpend({ ...base, transactions: [income(40000, 'salary')] })
    const withSchoolMoney = safeToSpend({
      ...base,
      transactions: [income(40000, 'salary'), arrival],
      funds: [SCHOOL_FUND],
    })
    // The balance is 60,000 higher, but none of it is yours to spend.
    expect(withSchoolMoney.balance).toBe(100000)
    expect(withSchoolMoney.earmarked).toBe(60000)
    expect(withSchoolMoney.amount).toBe(withoutSchoolMoney.amount)
  })

  it('releases the hold once the money has been spent on its purpose', () => {
    const sts = safeToSpend({
      currency: 'NTD',
      accounts: ACCOUNTS,
      transactions: [income(40000, 'salary'), arrival, payment],
      recurring: [],
      debts: [],
      funds: [SCHOOL_FUND],
      ref: REF,
    })
    expect(sts.earmarked).toBe(0)
    expect(sts.balance).toBe(40000)
  })
})

describe('fundBalances', () => {
  it('tracks what arrived, what was spent and what is left', () => {
    const txs = [
      income(60000, 'allowance', 1, { fundId: 'f-school' }),
      expense(25000, 'tuition', 8, { fundId: 'f-school' }),
    ]
    const { items, reserved } = fundBalances('NTD', [SCHOOL_FUND], txs)
    expect(items[0].received).toBe(60000)
    expect(items[0].spent).toBe(25000)
    expect(items[0].remaining).toBe(35000)
    expect(items[0].pct).toBe(42)
    expect(reserved).toBe(35000)
  })

  it('flags spending more on the purpose than arrived for it', () => {
    const txs = [
      income(10000, 'allowance', 1, { fundId: 'f-school' }),
      expense(15000, 'tuition', 8, { fundId: 'f-school' }),
    ]
    const { items, reserved, overspent } = fundBalances('NTD', [SCHOOL_FUND], txs)
    expect(items[0].overspent).toBe(true)
    expect(items[0].remaining).toBe(-5000)
    expect(reserved).toBe(0) // nothing left to hold back
    expect(overspent).toBe(-5000)
  })

  it('ignores funds in another currency', () => {
    expect(fundBalances('IDR', [SCHOOL_FUND], []).items).toEqual([])
  })
})

describe('regularIncome', () => {
  const txs = [income(40000, 'salary'), income(8000, 'allowance', 2), income(3000, 'gift', 3)]

  it('counts only allowance and salary when told to', () => {
    expect(regularIncome('NTD', txs, MONTH, REGULAR)).toBe(48000)
  })

  it('counts every income category when given no restriction', () => {
    expect(regularIncome('NTD', txs, MONTH, null)).toBe(51000)
  })

  it('never counts earmarked money, even from a regular category', () => {
    const withSchool = [...txs, income(60000, 'allowance', 4, { fundId: 'f-school' })]
    expect(regularIncome('NTD', withSchool, MONTH, REGULAR)).toBe(48000)
  })
})

describe('regularIncomeIds', () => {
  it('returns null when unset, meaning all income counts', () => {
    expect(regularIncomeIds({})).toBeNull()
    expect(regularIncomeIds(undefined)).toBeNull()
  })

  it('returns a set when configured', () => {
    const ids = regularIncomeIds({ regularIncomeCategories: ['salary', 'allowance'] })
    expect(ids.has('salary')).toBe(true)
    expect(ids.has('gift')).toBe(false)
  })
})

describe('savingsProgress against regular income', () => {
  it('excludes a gift from what counts as saved', () => {
    const txs = [income(40000, 'salary'), income(10000, 'gift', 3), expense(30000, 'food')]
    expect(savingsProgress('NTD', txs, 20000, REF, REGULAR).net).toBe(10000)
    // Without the restriction the gift flatters the figure.
    expect(savingsProgress('NTD', txs, 20000, REF, null).net).toBe(20000)
  })
})

describe('savingsBalance — the pot', () => {
  it('accumulates across months rather than resetting', () => {
    const txs = [
      { ...income(40000, 'salary'), date: new Date(2026, 0, 1) },
      { ...expense(30000, 'food'), date: new Date(2026, 0, 5) },
      { ...income(40000, 'salary'), date: new Date(2026, 1, 1) },
      { ...expense(25000, 'food'), date: new Date(2026, 1, 5) },
    ]
    expect(savingsBalance('NTD', txs, REGULAR)).toBe(25000)
  })

  it('goes down when you overspend your allowance', () => {
    const txs = [
      { ...income(40000, 'salary'), date: new Date(2026, 0, 1) },
      { ...expense(20000, 'food'), date: new Date(2026, 0, 5) },
      // March: spent far more than came in.
      income(8000, 'allowance', 1),
      expense(30000, 'food', 5),
    ]
    // 20,000 saved in January, then 22,000 overspent in March.
    expect(savingsBalance('NTD', txs, REGULAR)).toBe(-2000)
  })

  it('is unaffected by earmarked money passing through', () => {
    const txs = [
      income(40000, 'salary'),
      expense(30000, 'food'),
      income(60000, 'allowance', 2, { fundId: 'f-school' }),
      expense(60000, 'tuition', 20, { fundId: 'f-school' }),
    ]
    expect(savingsBalance('NTD', txs, REGULAR)).toBe(10000)
  })
})

describe('savingsThisMonth', () => {
  it('reports a normal month as adding to the pot', () => {
    const txs = [income(40000, 'salary'), expense(30000, 'food')]
    const s = savingsThisMonth('NTD', txs, REGULAR, REF)
    expect(s.net).toBe(10000)
    expect(s.overspending).toBe(false)
    expect(s.overspentBy).toBe(0)
  })

  it('reports an overspend and by how much', () => {
    const txs = [income(8000, 'allowance'), expense(20000, 'food')]
    const s = savingsThisMonth('NTD', txs, REGULAR, REF)
    expect(s.overspending).toBe(true)
    expect(s.overspentBy).toBe(12000)
  })
})

describe('averageMonthlySaving', () => {
  const history = [
    { ...income(40000, 'salary'), date: new Date(2025, 11, 1) },
    { ...expense(30000, 'food'), date: new Date(2025, 11, 5) },
    { ...income(40000, 'salary'), date: new Date(2026, 0, 1) },
    { ...expense(20000, 'food'), date: new Date(2026, 0, 5) },
    { ...income(40000, 'salary'), date: new Date(2026, 1, 1) },
    { ...expense(25000, 'food'), date: new Date(2026, 1, 5) },
  ]

  it('averages the last three complete months', () => {
    // 10,000 + 20,000 + 15,000 over three months.
    expect(averageMonthlySaving('NTD', history, REGULAR, 3, REF)).toBeCloseTo(15000, 5)
  })

  it('ignores the current, half-finished month', () => {
    const withPartial = [...history, income(40000, 'salary', 1)]
    expect(averageMonthlySaving('NTD', withPartial, REGULAR, 3, REF)).toBeCloseTo(15000, 5)
  })

  it('skips months with no activity rather than averaging in a zero', () => {
    const sparse = [
      { ...income(40000, 'salary'), date: new Date(2026, 1, 1) },
      { ...expense(20000, 'food'), date: new Date(2026, 1, 5) },
    ]
    expect(averageMonthlySaving('NTD', sparse, REGULAR, 3, REF)).toBe(20000)
  })

  it('falls back to the current month when there is no history at all', () => {
    const txs = [income(40000, 'salary'), expense(31000, 'food')]
    expect(averageMonthlySaving('NTD', txs, REGULAR, 3, REF)).toBe(9000)
  })
})

describe('goalPlan', () => {
  const goal = (over = {}) => ({
    id: 'g1',
    name: 'Laptop',
    target: 30000,
    currency: 'NTD',
    deadline: null,
    ...over,
  })

  // Three past months averaging 10,000 saved, leaving a 30,000 pot.
  const history = [
    { ...income(40000, 'salary'), date: new Date(2025, 11, 1) },
    { ...expense(30000, 'food'), date: new Date(2025, 11, 5) },
    { ...income(40000, 'salary'), date: new Date(2026, 0, 1) },
    { ...expense(30000, 'food'), date: new Date(2026, 0, 5) },
    { ...income(40000, 'salary'), date: new Date(2026, 1, 1) },
    { ...expense(30000, 'food'), date: new Date(2026, 1, 5) },
  ]

  it('reports the pot and the rate feeding it', () => {
    const plan = goalPlan('NTD', [goal()], history, REGULAR, REF)
    expect(plan.pot).toBe(30000)
    expect(plan.perMonth).toBeCloseTo(10000, 5)
  })

  it('marks a goal reached once the pot covers it', () => {
    const plan = goalPlan('NTD', [goal({ target: 25000 })], history, REGULAR, REF)
    expect(plan.order[0].reached).toBe(true)
    expect(plan.order[0].pct).toBe(100)
    expect(plan.reachedCount).toBe(1)
  })

  it('projects when an unreached goal is met', () => {
    const plan = goalPlan('NTD', [goal({ target: 60000 })], history, REGULAR, REF)
    const [row] = plan.order
    expect(row.reached).toBe(false)
    expect(row.shortfall).toBe(30000)
    expect(row.monthsToGo).toBe(3) // 30,000 short at 10,000/month
    expect(row.reachDate.getMonth()).toBe(5) // June
  })

  it('funds goals in sequence, not all at once', () => {
    const goals = [goal({ id: 'a', name: 'Phone', target: 20000 }), goal({ id: 'b', name: 'Laptop', target: 40000 })]
    const plan = goalPlan('NTD', goals, history, REGULAR, REF)
    // The 30,000 pot fills Phone completely, then part of Laptop.
    expect(plan.order[0].name).toBe('Phone')
    expect(plan.order[0].reached).toBe(true)
    expect(plan.order[1].saved).toBe(10000)
    expect(plan.order[1].reached).toBe(false)
  })

  it('queues the second goal behind the first when projecting dates', () => {
    const goals = [goal({ id: 'a', name: 'Phone', target: 40000 }), goal({ id: 'b', name: 'Laptop', target: 50000 })]
    const plan = goalPlan('NTD', goals, history, REGULAR, REF)
    expect(plan.order[0].monthsToGo).toBe(1) // 10,000 short
    expect(plan.order[1].monthsToGo).toBe(6) // then 50,000 more at 10,000/mo
  })

  it('puts a dated goal ahead of a smaller undated one', () => {
    const goals = [
      goal({ id: 'a', name: 'Small', target: 5000 }),
      goal({ id: 'b', name: 'Trip', target: 90000, deadline: new Date(2026, 6, 1) }),
    ]
    expect(goalPlan('NTD', goals, history, REGULAR, REF).order[0].name).toBe('Trip')
  })

  it('flags a goal that will miss its deadline', () => {
    const goals = [goal({ target: 200000, deadline: new Date(2026, 4, 1) })]
    expect(goalPlan('NTD', goals, history, REGULAR, REF).order[0].late).toBe(true)
  })

  it('reports being stalled when nothing is being saved', () => {
    const broke = [income(10000, 'salary'), expense(10000, 'food')]
    const plan = goalPlan('NTD', [goal()], broke, REGULAR, REF)
    expect(plan.stalled).toBe(true)
    expect(plan.order[0].monthsToGo).toBeNull()
    expect(plan.order[0].reachDate).toBeNull()
  })

  it('never allocates from a pot that has gone negative', () => {
    const overspent = [income(5000, 'salary'), expense(25000, 'food')]
    const plan = goalPlan('NTD', [goal()], overspent, REGULAR, REF)
    expect(plan.pot).toBe(-20000)
    expect(plan.order[0].saved).toBe(0)
    expect(plan.order[0].pct).toBe(0)
  })

  it('names the next goal to focus on', () => {
    const goals = [goal({ id: 'a', name: 'Phone', target: 5000 }), goal({ id: 'b', name: 'Laptop', target: 90000 })]
    expect(goalPlan('NTD', goals, history, REGULAR, REF).next.name).toBe('Laptop')
  })

  it('ignores goals in another currency', () => {
    expect(goalPlan('IDR', [goal()], history, REGULAR, REF).order).toEqual([])
  })
})
