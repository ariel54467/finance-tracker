import { describe, expect, it } from 'vitest'
import {
  buildCoachContext,
  cashflowForecast,
  committedOutflows,
  daysBetween,
  debtPlan,
  debtSummary,
  dueRecurring,
  moneyAdvice,
  monthlyEquivalent,
  nextOccurrence,
  occurrencesBetween,
  safeToSpend,
  spendingAnomalies,
} from './coach'

const ACCOUNTS = [
  { id: 'idr-cash', currency: 'IDR', name: 'Cash IDR' },
  { id: 'ntd-cash', currency: 'NTD', name: 'Cash NTD' },
]

const CATEGORIES = [
  { id: 'food', name: 'Food', kind: 'expense', color: '#e06a6a', emoji: '🍔' },
  { id: 'rent', name: 'Rent', kind: 'expense', color: '#3b6fd4', emoji: '🏠' },
  { id: 'salary', name: 'Salary', kind: 'income', color: '#2fa97a', emoji: '💰' },
]

// The 10th of March 2026 — a 31-day month, so 21 days remain.
const REF = new Date(2026, 2, 10, 12, 0, 0)

const tx = (over = {}) => ({
  type: 'expense',
  accountId: 'idr-cash',
  categoryId: 'food',
  currency: 'IDR',
  amount: 100,
  date: new Date(2026, 2, 5),
  ...over,
})

const debt = (over = {}) => ({
  id: 'debt-andi',
  person: 'Andi',
  direction: 'owe',
  principal: 5000000,
  currency: 'IDR',
  dueDate: null,
  settledAt: null,
  ...over,
})

const bill = (over = {}) => ({
  id: 'rent',
  name: 'Rent',
  kind: 'expense',
  amount: 2000000,
  currency: 'IDR',
  frequency: 'monthly',
  dayOfMonth: 25,
  startDate: new Date(2026, 0, 25),
  endDate: null,
  active: true,
  lastPostedAt: null,
  ...over,
})

describe('daysBetween', () => {
  it('counts whole days regardless of the time of day', () => {
    expect(daysBetween(new Date(2026, 2, 10, 23, 0), new Date(2026, 2, 12, 1, 0))).toBe(2)
  })

  it('is negative going backwards', () => {
    expect(daysBetween(new Date(2026, 2, 12), new Date(2026, 2, 10))).toBe(-2)
  })
})

describe('occurrencesBetween', () => {
  it('fires a monthly rule once per month on its day', () => {
    const dates = occurrencesBetween(bill(), new Date(2026, 2, 1), new Date(2026, 4, 31))
    expect(dates.map((d) => `${d.getMonth()}-${d.getDate()}`)).toEqual(['2-25', '3-25', '4-25'])
  })

  it('clamps a day-31 rule to the last day of a short month', () => {
    // February 2026 has 28 days — the bill must land on the 28th, not be skipped.
    const rule = bill({ dayOfMonth: 31, startDate: new Date(2026, 0, 31) })
    const dates = occurrencesBetween(rule, new Date(2026, 1, 1), new Date(2026, 1, 28))
    expect(dates).toHaveLength(1)
    expect(dates[0].getDate()).toBe(28)
    expect(dates[0].getMonth()).toBe(1)
  })

  it('fires a weekly rule on its weekday', () => {
    const rule = bill({ frequency: 'weekly', weekday: 1, startDate: new Date(2026, 2, 1) })
    const dates = occurrencesBetween(rule, new Date(2026, 2, 1), new Date(2026, 2, 31))
    expect(dates.every((d) => d.getDay() === 1)).toBe(true)
    expect(dates.map((d) => d.getDate())).toEqual([2, 9, 16, 23, 30])
  })

  it('fires a yearly rule on its start-date anniversary', () => {
    const rule = bill({ frequency: 'yearly', startDate: new Date(2025, 5, 15), dayOfMonth: undefined })
    const dates = occurrencesBetween(rule, new Date(2026, 0, 1), new Date(2027, 11, 31))
    expect(dates).toHaveLength(2)
    expect(dates[0].getMonth()).toBe(5)
    expect(dates[0].getDate()).toBe(15)
    expect(dates[0].getFullYear()).toBe(2026)
    expect(dates[1].getFullYear()).toBe(2027)
  })

  it('lets an explicit day and month override the start date', () => {
    const rule = bill({ frequency: 'yearly', startDate: new Date(2025, 5, 15), month: 8, dayOfMonth: 3 })
    const [first] = occurrencesBetween(rule, new Date(2026, 0, 1), new Date(2026, 11, 31))
    expect(first.getMonth()).toBe(8)
    expect(first.getDate()).toBe(3)
  })

  it('never fires before the rule starts', () => {
    const rule = bill({ startDate: new Date(2026, 3, 25) })
    expect(occurrencesBetween(rule, new Date(2026, 2, 1), new Date(2026, 2, 31))).toEqual([])
  })

  it('stops firing after the rule ends', () => {
    const rule = bill({ endDate: new Date(2026, 2, 26) })
    const dates = occurrencesBetween(rule, new Date(2026, 2, 1), new Date(2026, 5, 30))
    expect(dates).toHaveLength(1)
  })

  it('yields nothing for an inactive rule', () => {
    expect(occurrencesBetween(bill({ active: false }), new Date(2026, 2, 1), new Date(2026, 5, 1))).toEqual([])
  })
})

describe('monthlyEquivalent', () => {
  it('leaves a monthly amount alone', () => {
    expect(monthlyEquivalent(bill({ amount: 1000 }))).toBe(1000)
  })

  it('scales a weekly amount up and a yearly amount down', () => {
    expect(monthlyEquivalent(bill({ frequency: 'weekly', amount: 1200 }))).toBeCloseTo(5200, 0)
    expect(monthlyEquivalent(bill({ frequency: 'yearly', amount: 1200 }))).toBe(100)
  })
})

describe('nextOccurrence', () => {
  it('finds the next firing after the reference date', () => {
    const next = nextOccurrence(bill(), REF)
    expect(next.getMonth()).toBe(2)
    expect(next.getDate()).toBe(25)
  })

  it('rolls into next month once this month has passed', () => {
    const next = nextOccurrence(bill(), new Date(2026, 2, 26))
    expect(next.getMonth()).toBe(3)
  })
})

describe('committedOutflows', () => {
  it('counts only what is still to come this month', () => {
    const out = committedOutflows('IDR', [bill()], REF)
    expect(out.expense).toBe(2000000)
    expect(out.items).toHaveLength(1)
  })

  it('ignores a bill that already fell earlier this month', () => {
    const out = committedOutflows('IDR', [bill({ dayOfMonth: 5 })], REF)
    expect(out.expense).toBe(0)
  })

  it('separates expected income from bills', () => {
    const salary = bill({ id: 'sal', name: 'Salary', kind: 'income', amount: 8000000, dayOfMonth: 28 })
    const out = committedOutflows('IDR', [bill(), salary], REF)
    expect(out.expense).toBe(2000000)
    expect(out.income).toBe(8000000)
    expect(out.net).toBe(6000000)
  })

  it('ignores rules in another currency', () => {
    expect(committedOutflows('NTD', [bill()], REF).expense).toBe(0)
  })
})

describe('dueRecurring', () => {
  it('includes the first due date when the rule starts today', () => {
    const today = bill({ dayOfMonth: 10, startDate: REF })
    expect(dueRecurring('IDR', [today], REF)[0].occurrences).toHaveLength(1)
  })

  it('does not charge a confirmed bill twice on its due date', () => {
    const today = bill({ dayOfMonth: 10, lastPostedAt: new Date(2026, 2, 10) })
    expect(committedOutflows('IDR', [today], REF).expense).toBe(0)
    expect(nextOccurrence(today, REF)).toEqual(new Date(2026, 3, 10))
    const forecast = cashflowForecast({
      currency: 'IDR', accounts: ACCOUNTS, transactions: [tx({ amount: 2000000 })],
      recurring: [today], months: 1, ref: REF,
    })
    expect(forecast.endBalance).toBe(-2000000)
  })

  it('surfaces a bill that has come due but was never posted', () => {
    const due = dueRecurring('IDR', [bill({ dayOfMonth: 5 })], REF)
    expect(due).toHaveLength(1)
    expect(due[0].occurrences.length).toBeGreaterThan(0)
  })

  it('stays quiet once the bill has been posted', () => {
    const rule = bill({ dayOfMonth: 5, lastPostedAt: new Date(2026, 2, 5) })
    expect(dueRecurring('IDR', [rule], REF)).toEqual([])
  })

  it('stays quiet for a bill not yet due this month', () => {
    const rule = bill({ dayOfMonth: 25, lastPostedAt: new Date(2026, 1, 25) })
    expect(dueRecurring('IDR', [rule], REF)).toEqual([])
  })
})

describe('debtSummary', () => {
  it('reports the full principal when nothing has been repaid', () => {
    const [item] = debtSummary('IDR', [debt()], [], REF).items
    expect(item.outstanding).toBe(5000000)
    expect(item.repaid).toBe(0)
    expect(item.pct).toBe(0)
    expect(item.settled).toBe(false)
  })

  it('reduces the balance by a partial repayment', () => {
    const txs = [tx({ type: 'expense', amount: 1000000, debtId: 'debt-andi' })]
    const [item] = debtSummary('IDR', [debt()], txs, REF).items
    expect(item.outstanding).toBe(4000000)
    expect(item.repaid).toBe(1000000)
    expect(item.pct).toBe(20)
    expect(item.settled).toBe(false)
  })

  it('marks a fully repaid debt as settled at zero', () => {
    const txs = [tx({ type: 'expense', amount: 5000000, debtId: 'debt-andi' })]
    const [item] = debtSummary('IDR', [debt()], txs, REF).items
    expect(item.outstanding).toBe(0)
    expect(item.pct).toBe(100)
    expect(item.settled).toBe(true)
  })

  it('never goes below zero when overpaid', () => {
    const txs = [tx({ type: 'expense', amount: 9000000, debtId: 'debt-andi' })]
    const [item] = debtSummary('IDR', [debt()], txs, REF).items
    expect(item.outstanding).toBe(0)
  })

  it('grows the balance when more is borrowed from the same person', () => {
    const txs = [tx({ type: 'income', amount: 2000000, debtId: 'debt-andi' })]
    const [item] = debtSummary('IDR', [debt()], txs, REF).items
    expect(item.gross).toBe(7000000)
    expect(item.outstanding).toBe(7000000)
  })

  it('treats income as repayment for money owed to you', () => {
    const owed = debt({ id: 'debt-budi', person: 'Budi', direction: 'owed', principal: 1000000 })
    const txs = [tx({ type: 'income', amount: 400000, debtId: 'debt-budi' })]
    const [item] = debtSummary('IDR', [owed], txs, REF).items
    expect(item.outstanding).toBe(600000)
  })

  it('flags a debt past its due date as overdue', () => {
    const late = debt({ dueDate: new Date(2026, 1, 1) })
    const summary = debtSummary('IDR', [late], [], REF)
    expect(summary.items[0].overdue).toBe(true)
    expect(summary.overdue).toHaveLength(1)
  })

  it('does not call a settled debt overdue', () => {
    const late = debt({ dueDate: new Date(2026, 1, 1) })
    const txs = [tx({ type: 'expense', amount: 5000000, debtId: 'debt-andi' })]
    expect(debtSummary('IDR', [late], txs, REF).overdue).toHaveLength(0)
  })

  it('does not call an undated debt overdue', () => {
    expect(debtSummary('IDR', [debt()], [], REF).items[0].overdue).toBe(false)
  })

  it('totals both directions and nets them', () => {
    const debts = [
      debt(),
      debt({ id: 'debt-budi', person: 'Budi', direction: 'owed', principal: 2000000 }),
    ]
    const summary = debtSummary('IDR', debts, [], REF)
    expect(summary.totalOwe).toBe(5000000)
    expect(summary.totalOwed).toBe(2000000)
    expect(summary.net).toBe(-3000000)
  })

  it('ignores debts in another currency', () => {
    expect(debtSummary('NTD', [debt()], [], REF).items).toEqual([])
  })

  it('ignores transactions not tagged with a debt', () => {
    const txs = [tx({ type: 'expense', amount: 1000000 })]
    expect(debtSummary('IDR', [debt()], txs, REF).items[0].outstanding).toBe(5000000)
  })
})

describe('debtPlan', () => {
  const andi = debt({ id: 'a', person: 'Andi', principal: 3000000 })
  const budi = debt({ id: 'b', person: 'Budi', principal: 1000000 })

  it('clears the smallest debt first when neither has a due date', () => {
    const plan = debtPlan('IDR', [andi, budi], [], 1000000, REF)
    expect(plan.order.map((o) => o.person)).toEqual(['Budi', 'Andi'])
  })

  it('puts a dated debt ahead of a larger undated one', () => {
    const dated = debt({ id: 'c', person: 'Citra', principal: 3000000, dueDate: new Date(2026, 3, 1) })
    const plan = debtPlan('IDR', [budi, dated], [], 1000000, REF)
    expect(plan.order[0].person).toBe('Citra')
  })

  it('computes months to clear from the monthly surplus', () => {
    const plan = debtPlan('IDR', [budi], [], 500000, REF)
    expect(plan.order[0].monthsToClear).toBe(2)
  })

  it('rounds a part-month up — you cannot half-pay a debt off', () => {
    const plan = debtPlan('IDR', [budi], [], 300000, REF)
    expect(plan.order[0].monthsToClear).toBe(4) // 1,000,000 / 300,000 = 3.33
  })

  it('queues debts so the second starts only after the first clears', () => {
    const plan = debtPlan('IDR', [andi, budi], [], 1000000, REF)
    // Counted from today: Budi clears in month 1, then Andi's 3,000,000 takes
    // three more, so Andi is done in month 4 rather than "3 months once started".
    expect(plan.order[0].monthsToClear).toBe(1) // Budi
    expect(plan.order[1].monthsToClear).toBe(4) // Andi
    expect(plan.monthsToClearAll).toBe(4)
  })

  it('is not feasible with no surplus', () => {
    const plan = debtPlan('IDR', [andi], [], 0, REF)
    expect(plan.feasible).toBe(false)
    expect(plan.monthsToClearAll).toBe(Infinity)
    expect(plan.clearAllDate).toBeNull()
  })

  it('excludes debts owed to you — those are not yours to pay', () => {
    const owed = debt({ id: 'd', person: 'Dewi', direction: 'owed', principal: 9000000 })
    const plan = debtPlan('IDR', [budi, owed], [], 1000000, REF)
    expect(plan.order).toHaveLength(1)
    expect(plan.order[0].person).toBe('Budi')
  })

  it('excludes an already settled debt', () => {
    const txs = [tx({ type: 'expense', amount: 1000000, debtId: 'b' })]
    const plan = debtPlan('IDR', [budi], txs, 1000000, REF)
    expect(plan.order).toEqual([])
    expect(plan.totalOutstanding).toBe(0)
  })

  it('flags a debt that will clear after its due date', () => {
    const soon = debt({ id: 'e', person: 'Eka', principal: 3000000, dueDate: new Date(2026, 3, 1) })
    const plan = debtPlan('IDR', [soon], [], 500000, REF) // 6 months needed, ~1 available
    expect(plan.order[0].lateBy).toBeGreaterThan(0)
    expect(plan.clearsEverythingOnTime).toBe(false)
  })

  it('says what monthly amount would meet the due dates', () => {
    // 2,000,000 due in 2 months -> 1,000,000/month.
    const due = debt({ id: 'f', person: 'Fitri', principal: 2000000, dueDate: new Date(2026, 4, 10) })
    const plan = debtPlan('IDR', [due], [], 100000, REF)
    expect(plan.requiredMonthly).toBeCloseTo(1000000, 0)
  })

  it('is trivially on time when there is nothing to pay', () => {
    const plan = debtPlan('IDR', [], [], 1000000, REF)
    expect(plan.order).toEqual([])
    expect(plan.clearsEverythingOnTime).toBe(true)
    expect(plan.monthsToClearAll).toBe(0)
  })
})

describe('safeToSpend', () => {
  const base = {
    currency: 'IDR',
    accounts: ACCOUNTS,
    recurring: [],
    debts: [],
    budget: 0,
    savingsTarget: 0,
    ref: REF,
  }
  const funded = [tx({ type: 'income', categoryId: 'salary', amount: 10000000, date: new Date(2026, 2, 1) })]

  it('is the balance when nothing is committed', () => {
    const s = safeToSpend({ ...base, transactions: funded })
    expect(s.balance).toBe(10000000)
    expect(s.amount).toBe(10000000)
  })

  it('sets aside a bill that lands later this month', () => {
    const s = safeToSpend({ ...base, transactions: funded, recurring: [bill()] })
    expect(s.committedExpense).toBe(2000000)
    expect(s.amount).toBe(8000000)
  })

  it('counts income still expected this month', () => {
    const salary = bill({ id: 's', name: 'Salary', kind: 'income', amount: 5000000, dayOfMonth: 28 })
    const s = safeToSpend({ ...base, transactions: funded, recurring: [salary] })
    expect(s.amount).toBe(15000000)
  })

  it('sets aside what is left of the savings goal', () => {
    // Earned 10,000,000 and saved all of it; a 3,000,000 goal is already met.
    const met = safeToSpend({ ...base, transactions: funded, savingsTarget: 3000000 })
    expect(met.savingsRemaining).toBe(0)

    // Spending most of it leaves the goal unmet, so the shortfall is reserved.
    const spent = [...funded, tx({ amount: 9000000, date: new Date(2026, 2, 2) })]
    const short = safeToSpend({ ...base, transactions: spent, savingsTarget: 3000000 })
    expect(short.savingsRemaining).toBe(2000000)
  })

  it('is capped by the budget when the budget is the tighter limit', () => {
    const s = safeToSpend({ ...base, transactions: funded, budget: 1000000 })
    expect(s.amount).toBe(1000000)
    expect(s.limitedBy).toBe('budget')
  })

  it('divides what is left across the days remaining', () => {
    const s = safeToSpend({ ...base, transactions: funded })
    expect(s.daysLeft).toBe(22) // the 10th through the 31st, inclusive
    expect(s.perDay).toBeCloseTo(10000000 / 22, 5)
  })

  it('reports tight when commitments exceed the balance', () => {
    const s = safeToSpend({
      ...base,
      transactions: [tx({ type: 'income', amount: 500000, date: new Date(2026, 2, 1) })],
      recurring: [bill()],
    })
    expect(s.tight).toBe(true)
    expect(s.perDay).toBe(0)
  })
})

describe('cashflowForecast', () => {
  const funded = [tx({ type: 'income', categoryId: 'salary', amount: 10000000, date: new Date(2026, 2, 1) })]

  it('holds the balance flat with no recurring items', () => {
    const f = cashflowForecast({ currency: 'IDR', accounts: ACCOUNTS, transactions: funded, recurring: [], months: 3, ref: REF })
    expect(f.endBalance).toBe(10000000)
    expect(f.goesNegative).toBe(false)
  })

  it('steps the balance down each time a bill lands', () => {
    const f = cashflowForecast({ currency: 'IDR', accounts: ACCOUNTS, transactions: funded, recurring: [bill()], months: 3, ref: REF })
    expect(f.endBalance).toBe(10000000 - 3 * 2000000)
    expect(f.monthlyNet).toBe(-2000000)
  })

  it('flags the date the balance first goes negative', () => {
    const f = cashflowForecast({ currency: 'IDR', accounts: ACCOUNTS, transactions: funded, recurring: [bill()], months: 12, ref: REF })
    expect(f.goesNegative).toBe(true)
    expect(f.firstNegative.date.getMonth()).toBe(7) // August: the 6th bill tips it under
    expect(f.firstNegative.balance).toBeLessThan(0)
  })

  it('stays positive when recurring income covers the bills', () => {
    const salary = bill({ id: 's', name: 'Salary', kind: 'income', amount: 3000000, dayOfMonth: 1 })
    const f = cashflowForecast({ currency: 'IDR', accounts: ACCOUNTS, transactions: funded, recurring: [bill(), salary], months: 12, ref: REF })
    expect(f.goesNegative).toBe(false)
    expect(f.monthlyNet).toBe(1000000)
  })

  it('starts at today and returns one point per month after it', () => {
    const f = cashflowForecast({ currency: 'IDR', accounts: ACCOUNTS, transactions: funded, recurring: [], months: 6, ref: REF })
    expect(f.points).toHaveLength(7)
    expect(f.points[0].label).toBe('Now')
  })
})

describe('spendingAnomalies', () => {
  const spend = (amount, monthOffset, categoryId = 'food') =>
    tx({ amount, categoryId, date: new Date(2026, 2 + monthOffset, 5) })

  it('says nothing without enough history to judge', () => {
    const txs = [spend(1000, 0), spend(100, -1)]
    expect(spendingAnomalies('IDR', txs, CATEGORIES, { ref: REF })).toEqual([])
  })

  it('flags a category well above its own recent median', () => {
    const txs = [spend(100, -3), spend(100, -2), spend(100, -1), spend(300, 0)]
    const [row] = spendingAnomalies('IDR', txs, CATEGORIES, { ref: REF })
    expect(row.name).toBe('🍔 Food')
    expect(row.normal).toBe(100)
    expect(row.excess).toBe(200)
    expect(row.pct).toBe(200)
  })

  it('leaves a steady category alone even when it is large', () => {
    const txs = [spend(5000, -3, 'rent'), spend(5000, -2, 'rent'), spend(5000, -1, 'rent'), spend(5000, 0, 'rent')]
    expect(spendingAnomalies('IDR', txs, CATEGORIES, { ref: REF })).toEqual([])
  })

  it('ignores a rise below the threshold', () => {
    const txs = [spend(100, -3), spend(100, -2), spend(100, -1), spend(120, 0)]
    expect(spendingAnomalies('IDR', txs, CATEGORIES, { ref: REF })).toEqual([])
  })

  it('ranks the largest overspend first', () => {
    const txs = [
      spend(100, -2), spend(100, -1), spend(400, 0),
      spend(1000, -2, 'rent'), spend(1000, -1, 'rent'), spend(3000, 0, 'rent'),
    ]
    const rows = spendingAnomalies('IDR', txs, CATEGORIES, { ref: REF })
    expect(rows[0].name).toBe('🏠 Rent')
  })
})

describe('moneyAdvice', () => {
  const funded = [
    tx({ type: 'income', categoryId: 'salary', amount: 10000000, date: new Date(2026, 2, 1) }),
  ]
  const advise = (over = {}) =>
    moneyAdvice({
      currency: 'IDR',
      accounts: ACCOUNTS,
      categories: CATEGORIES,
      transactions: funded,
      recurring: [],
      debts: [],
      settings: {},
      ref: REF,
      ...over,
    })

  const texts = (tips) => tips.map((t) => t.text).join(' | ')

  it('always produces at least one tip', () => {
    expect(advise().length).toBeGreaterThan(0)
  })

  it('leads with an overdue debt, ahead of any budget tip', () => {
    const late = debt({ dueDate: new Date(2026, 1, 1) })
    const tips = advise({ debts: [late], settings: { budgets: { IDR: 5000000 } } })
    expect(tips[0].text).toContain('Andi')
    expect(tips[0].tone).toBe('warn')
  })

  it('phrases an overdue debt owed to you as a reminder, not a failing', () => {
    const late = debt({ direction: 'owed', dueDate: new Date(2026, 1, 1) })
    expect(texts(advise({ debts: [late] }))).toMatch(/friendly reminder/i)
  })

  it('warns when the forecast runs the balance out', () => {
    const tips = advise({ recurring: [bill({ amount: 4000000 })] })
    expect(texts(tips)).toMatch(/balance runs out/i)
  })

  it('gives a concrete daily allowance when there is room', () => {
    expect(texts(advise())).toMatch(/per day|\/day/i)
  })

  it('names who to pay first and when it clears', () => {
    const debts = [
      debt({ id: 'a', person: 'Andi', principal: 3000000 }),
      debt({ id: 'b', person: 'Budi', principal: 1000000 }),
    ]
    const tips = texts(advise({ debts }))
    expect(tips).toMatch(/Budi/) // smallest first
    expect(tips).toMatch(/clears by/i)
  })

  it('says what is needed when the agreed dates cannot all be met', () => {
    const tight = [
      tx({ type: 'income', categoryId: 'salary', amount: 500000, date: new Date(2026, 2, 1) }),
    ]
    const debts = [debt({ principal: 9000000, dueDate: new Date(2026, 3, 1) })]
    expect(texts(advise({ transactions: tight, debts }))).toMatch(/would clear it|you'd need/i)
  })

  it('notes money owed to you as a way to cover what you owe', () => {
    const debts = [debt({ id: 'x', person: 'Dewi', direction: 'owed', principal: 2000000 })]
    expect(texts(advise({ debts }))).toMatch(/owed to you/i)
  })

  it('flags an unusual category with the amount going back to normal would free', () => {
    const spend = (amount, offset) => tx({ amount, date: new Date(2026, 2 + offset, 5) })
    const txs = [...funded, spend(100000, -3), spend(100000, -2), spend(100000, -1), spend(400000, 0)]
    expect(texts(advise({ transactions: txs }))).toMatch(/above your usual/i)
  })

  it('says nothing is spare when everything is committed', () => {
    const broke = [tx({ type: 'income', categoryId: 'salary', amount: 100000, date: new Date(2026, 2, 1) })]
    const tips = advise({ transactions: broke, recurring: [bill()] })
    expect(texts(tips)).toMatch(/already committed/i)
  })

  it('still includes the reactive budget tips from advice.js', () => {
    const tips = advise({ settings: { budgets: { IDR: 100 } }, transactions: [...funded, tx({ amount: 5000 })] })
    expect(texts(tips)).toMatch(/over budget/i)
  })
})

describe('buildCoachContext', () => {
  const funded = [
    tx({ type: 'income', categoryId: 'salary', amount: 10000000, date: new Date(2026, 2, 1) }),
    tx({ amount: 1500000, date: new Date(2026, 2, 3) }),
  ]
  const build = (over = {}) =>
    buildCoachContext({
      currency: 'IDR',
      accounts: ACCOUNTS,
      categories: CATEGORIES,
      transactions: funded,
      recurring: [bill()],
      debts: [debt()],
      settings: { budgets: { IDR: 5000000 }, savingsTargets: { IDR: 2000000 } },
      ref: REF,
      ...over,
    })

  it('pairs every money figure with a preformatted string to quote', () => {
    const ctx = build()
    expect(ctx.balance.amount).toBe(8500000)
    expect(ctx.balance.display).toMatch(/^Rp/)
    expect(ctx.thisMonth.expense.display).toMatch(/^Rp/)
  })

  it('carries the debt position and the payoff order', () => {
    const ctx = build()
    expect(ctx.debts.youOwe.amount).toBe(5000000)
    expect(ctx.debts.open[0].person).toBe('Andi')
    expect(ctx.debts.open[0].direction).toBe('you owe them')
    expect(ctx.debtPayoffPlan.order[0].position).toBe(1)
  })

  it('withholds transaction notes by default', () => {
    const withNote = [tx({ note: 'dinner with Sarah', date: new Date(2026, 2, 4) }), ...funded]
    const ctx = build({ transactions: withNote })
    expect(JSON.stringify(ctx)).not.toContain('Sarah')
  })

  it('includes notes only when explicitly opted in', () => {
    const withNote = [tx({ note: 'dinner with Sarah', date: new Date(2026, 2, 4) }), ...funded]
    const ctx = build({ transactions: withNote, includeNotes: true })
    expect(JSON.stringify(ctx)).toContain('Sarah')
  })

  it('reports no budget or goal rather than zeroes when unset', () => {
    const ctx = build({ settings: {} })
    expect(ctx.budget).toBeNull()
    expect(ctx.savingsGoal).toBeNull()
  })

  it('omits the payoff plan when nothing is owed', () => {
    expect(build({ debts: [] }).debtPayoffPlan).toBeNull()
  })

  it('stays small enough to send as a prompt', () => {
    expect(JSON.stringify(build()).length).toBeLessThan(12000)
  })
})
