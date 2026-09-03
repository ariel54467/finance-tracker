import { describe, expect, it } from 'vitest'
import { debtPlan, plannedMonthlyPayment, safeToSpend } from './coach'

const REF = new Date(2026, 2, 10, 12, 0, 0)
const ACCOUNTS = [{ id: 'idr-cash', currency: 'IDR', name: 'Cash' }]

const debt = (over = {}) => ({
  id: 'd-andi',
  person: 'Andi',
  direction: 'owe',
  principal: 5000000,
  currency: 'IDR',
  dueDate: null,
  settledAt: null,
  ...over,
})

const repay = (amount, debtId = 'd-andi') => ({
  type: 'expense',
  accountId: 'idr-cash',
  currency: 'IDR',
  categoryId: 'other',
  amount,
  debtId,
  date: new Date(2026, 2, 5),
})

describe('plannedMonthlyPayment', () => {
  it('takes a percentage of the original amount, not the shrinking balance', () => {
    // 20% of 5,000,000 stays 1,000,000 even after paying some off — otherwise
    // each payment shrinks and the debt never actually clears.
    const item = { debt: debt({ planPercent: 20 }), gross: 5000000, outstanding: 3000000 }
    expect(plannedMonthlyPayment(item)).toBe(1000000)
  })

  it('accepts a fixed monthly amount instead', () => {
    const item = { debt: debt({ planAmount: 750000 }), gross: 5000000, outstanding: 5000000 }
    expect(plannedMonthlyPayment(item)).toBe(750000)
  })

  it('prefers the percentage when both are somehow set', () => {
    const item = { debt: debt({ planPercent: 10, planAmount: 999 }), gross: 5000000, outstanding: 5000000 }
    expect(plannedMonthlyPayment(item)).toBe(500000)
  })

  it('is null when no pace has been set', () => {
    const item = { debt: debt(), gross: 5000000, outstanding: 5000000 }
    expect(plannedMonthlyPayment(item)).toBeNull()
  })
})

describe('debtPlan with a manual pace', () => {
  it('clears in exactly 100/percent months', () => {
    const plan = debtPlan('IDR', [debt({ planPercent: 20 })], [], 9000000, REF)
    expect(plan.order[0].perMonth).toBe(1000000)
    expect(plan.order[0].monthsToClear).toBe(5)
    expect(plan.order[0].planned).toBe(true)
  })

  it('counts only what is still outstanding, not the original', () => {
    // 3,000,000 left at 1,000,000 a month is three months, not five.
    const plan = debtPlan('IDR', [debt({ planPercent: 20 })], [repay(2000000)], 9000000, REF)
    expect(plan.order[0].outstanding).toBe(3000000)
    expect(plan.order[0].monthsToClear).toBe(3)
  })

  it('uses your pace rather than throwing all spare cash at it', () => {
    const withPace = debtPlan('IDR', [debt({ planPercent: 20 })], [], 5000000, REF)
    const without = debtPlan('IDR', [debt()], [], 5000000, REF)
    expect(withPace.order[0].monthsToClear).toBe(5) // your promise
    expect(without.order[0].monthsToClear).toBe(1) // everything spare at once
  })

  it('pays paced debts in parallel, since each is its own promise', () => {
    const debts = [
      debt({ id: 'a', person: 'Andi', principal: 5000000, planPercent: 20 }),
      debt({ id: 'b', person: 'Budi', principal: 2000000, planAmount: 500000 }),
    ]
    const plan = debtPlan('IDR', debts, [], 9000000, REF)
    const andi = plan.order.find((o) => o.person === 'Andi')
    const budi = plan.order.find((o) => o.person === 'Budi')
    // Both start now: Budi is not queued behind Andi.
    expect(andi.monthsToClear).toBe(5)
    expect(budi.monthsToClear).toBe(4)
    expect(plan.monthsToClearAll).toBe(5)
  })

  it('totals what you have committed each month', () => {
    const debts = [
      debt({ id: 'a', principal: 5000000, planPercent: 20 }),
      debt({ id: 'b', principal: 2000000, planAmount: 500000 }),
    ]
    expect(debtPlan('IDR', debts, [], 9000000, REF).committed).toBe(1500000)
  })

  it('flags promising more per month than you actually have', () => {
    const plan = debtPlan('IDR', [debt({ planPercent: 50 })], [], 1000000, REF)
    expect(plan.committed).toBe(2500000)
    expect(plan.overcommitted).toBe(true)
    expect(plan.shortBy).toBe(1500000)
  })

  it('is not overcommitted when the pace fits', () => {
    const plan = debtPlan('IDR', [debt({ planPercent: 10 })], [], 900000, REF)
    expect(plan.overcommitted).toBe(false)
    expect(plan.shortBy).toBe(0)
  })

  it('gives unpaced debts only what is left after the promises', () => {
    const debts = [
      debt({ id: 'a', person: 'Andi', principal: 5000000, planAmount: 1000000 }),
      debt({ id: 'b', person: 'Budi', principal: 1000000 }),
    ]
    const plan = debtPlan('IDR', debts, [], 1500000, REF)
    const budi = plan.order.find((o) => o.person === 'Budi')
    // 1,500,000 spare minus the 1,000,000 promised leaves 500,000.
    expect(budi.perMonth).toBe(500000)
    expect(budi.monthsToClear).toBe(2)
  })

  it('still works with a pace set but nothing spare', () => {
    const plan = debtPlan('IDR', [debt({ planAmount: 500000 })], [], 0, REF)
    expect(plan.feasible).toBe(true)
    expect(plan.overcommitted).toBe(true)
    expect(plan.order[0].monthsToClear).toBe(10)
  })

  it('flags a pace too slow for the agreed date', () => {
    const slow = debt({ planPercent: 10, dueDate: new Date(2026, 4, 1) }) // 10 months vs 2
    expect(debtPlan('IDR', [slow], [], 9000000, REF).order[0].lateBy).toBeGreaterThan(0)
  })

  it('is on time when the pace meets the date', () => {
    const ok = debt({ planPercent: 50, dueDate: new Date(2026, 6, 1) }) // 2 months
    const plan = debtPlan('IDR', [ok], [], 9000000, REF)
    expect(plan.order[0].lateBy).toBe(0)
    expect(plan.clearsEverythingOnTime).toBe(true)
  })
})

describe('safeToSpend holds back promised repayments', () => {
  const base = {
    currency: 'IDR',
    accounts: ACCOUNTS,
    transactions: [
      { type: 'income', accountId: 'idr-cash', currency: 'IDR', categoryId: 'salary', amount: 5000000, date: new Date(2026, 2, 1) },
    ],
    recurring: [],
    ref: REF,
  }

  it('subtracts a paced repayment from spendable money', () => {
    const free = safeToSpend({ ...base, debts: [] })
    const paced = safeToSpend({ ...base, debts: [debt({ planPercent: 20 })] })
    expect(free.amount - paced.amount).toBe(1000000)
    expect(paced.debtDue).toBe(1000000)
  })

  it('holds back nothing extra for an undated debt with no pace set', () => {
    expect(safeToSpend({ ...base, debts: [debt()] }).debtDue).toBe(0)
  })
})
