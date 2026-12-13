import { describe, expect, it } from 'vitest'
import { accountBalance, isDebtOpening, isPassThrough, summarize, totalBalance } from './finance'
import { debtSummary, safeToSpend } from './coach'
import { monthRange } from './advice'

// Lending money out is two things at once: a debt comes into existence, and cash
// leaves the account it came from. The app used to record only the first, so the
// balance went on including money that had already been handed over.
//
// The movement carries `debtOpening` so three rules can hold at the same time:
//   - the balance drops (the cash really went),
//   - the month's expenses do not (lending is not spending),
//   - the debt is worth its principal, not double it.

const REF = new Date(2026, 2, 10, 12, 0, 0) // 10 March 2026
const MARCH = monthRange(0, REF)
const FEBRUARY = monthRange(-1, REF)

const ACCOUNTS = [
  { id: 'cash', currency: 'IDR', name: 'Cash', type: 'cash' },
  { id: 'bank', currency: 'IDR', name: 'Bank', type: 'bank' },
]

const lentToCici = {
  id: 'd-cici',
  person: 'Cici',
  direction: 'owed',
  principal: 500000,
  currency: 'IDR',
  dueDate: null,
  settledAt: null,
}

const borrowedFromAndi = {
  id: 'd-andi',
  person: 'Andi',
  direction: 'owe',
  principal: 2000000,
  currency: 'IDR',
  dueDate: null,
  settledAt: null,
}

// The cash handed to Cici: an expense out of Cash, tagged and flagged.
const opening = (over = {}) => ({
  id: 'tx-open',
  type: 'expense',
  accountId: 'cash',
  currency: 'IDR',
  amount: 500000,
  debtId: 'd-cici',
  debtOpening: true,
  note: 'Lent to Cici',
  date: new Date(2026, 2, 10),
  ...over,
})

// Cici paying some of it back: tagged, but not an opening movement.
const repaidByCici = (amount, date = new Date(2026, 2, 20)) => ({
  type: 'income',
  accountId: 'cash',
  currency: 'IDR',
  amount,
  debtId: 'd-cici',
  date,
})

const salary = (amount, date = new Date(2026, 2, 1)) => ({
  type: 'income',
  accountId: 'bank',
  currency: 'IDR',
  categoryId: 'salary',
  amount,
  date,
})

describe('isDebtOpening', () => {
  it('recognises the movement that created the debt', () => {
    expect(isDebtOpening(opening())).toBe(true)
  })

  it('does not mistake a repayment for one', () => {
    expect(isDebtOpening(repaidByCici(100000))).toBe(false)
  })

  it('ignores the flag without a debt behind it', () => {
    expect(isDebtOpening({ type: 'expense', amount: 10, debtOpening: true })).toBe(false)
  })
})

describe('lending money out', () => {
  it('takes the money out of the account it came from', () => {
    const txs = [salary(3000000), opening()]
    expect(accountBalance('cash', txs)).toBe(-500000)
    expect(totalBalance('IDR', ACCOUNTS, txs)).toBe(2500000)
  })

  it('leaves it out of the month expenses — lending is not spending', () => {
    const txs = [salary(3000000), opening()]
    expect(summarize('IDR', txs, MARCH)).toEqual({
      income: 3000000,
      expense: 0,
      net: 3000000,
    })
    expect(isPassThrough(opening())).toBe(true)
  })

  it('counts the debt once, not twice', () => {
    // Without the flag the principal and the movement would both be counted and
    // Cici would appear to owe a million.
    const summary = debtSummary('IDR', [lentToCici], [opening()], REF)
    expect(summary.totalOwed).toBe(500000)
    expect(summary.open[0].outstanding).toBe(500000)
    expect(summary.open[0].gross).toBe(500000)
    expect(summary.open[0].repaid).toBe(0)
  })

  it('still counts repayments against it', () => {
    const summary = debtSummary('IDR', [lentToCici], [opening(), repaidByCici(200000)], REF)
    expect(summary.open[0].outstanding).toBe(300000)
    expect(summary.open[0].repaid).toBe(200000)
    expect(summary.open[0].pct).toBe(40)
  })

  it('settles when the whole amount comes back', () => {
    const txs = [opening(), repaidByCici(500000)]
    const summary = debtSummary('IDR', [lentToCici], txs, REF)
    expect(summary.settled).toHaveLength(1)
    expect(summary.totalOwed).toBe(0)
    // And the cash is back where it started.
    expect(accountBalance('cash', txs)).toBe(0)
  })
})

describe('borrowing money', () => {
  // The mirror image: cash arrives, but it was never income.
  const arrived = {
    type: 'income',
    accountId: 'bank',
    currency: 'IDR',
    amount: 2000000,
    debtId: 'd-andi',
    debtOpening: true,
    date: new Date(2026, 2, 10),
  }

  it('puts the money into the account it landed in', () => {
    expect(accountBalance('bank', [arrived])).toBe(2000000)
  })

  it('keeps it out of income, so the savings rate is not flattered', () => {
    const txs = [salary(3000000), arrived]
    expect(summarize('IDR', txs, MARCH).income).toBe(3000000)
  })

  it('counts the debt once', () => {
    const summary = debtSummary('IDR', [borrowedFromAndi], [arrived], REF)
    expect(summary.totalOwe).toBe(2000000)
    expect(summary.open[0].gross).toBe(2000000)
  })
})

describe('which period it lands in', () => {
  // The movement is written with today's date, so a month that has already been
  // reported on keeps the figures it reported.
  it('does not touch a past month that is already closed', () => {
    const history = [salary(3000000, new Date(2026, 1, 1))]
    const before = summarize('IDR', history, FEBRUARY)
    const after = summarize('IDR', [...history, opening()], FEBRUARY)
    expect(after).toEqual(before)
  })

  it('carries into what is safe to spend from now on', () => {
    const base = {
      currency: 'IDR',
      accounts: ACCOUNTS,
      recurring: [],
      debts: [lentToCici],
      ref: REF,
    }
    const withoutMovement = safeToSpend({ ...base, transactions: [salary(3000000)] })
    const withMovement = safeToSpend({ ...base, transactions: [salary(3000000), opening()] })

    // The money is gone, so there is 500,000 less to spend...
    expect(withMovement.available).toBe(withoutMovement.available - 500000)
    // ...but it was never spending, so the expense side is untouched.
    expect(summarize('IDR', [salary(3000000), opening()], MARCH).expense).toBe(0)
  })

  it('leaves the budget for the month alone', () => {
    const budgeted = {
      currency: 'IDR',
      accounts: ACCOUNTS,
      recurring: [],
      debts: [lentToCici],
      budget: 1000000,
      ref: REF,
    }
    const spend = {
      type: 'expense',
      accountId: 'cash',
      currency: 'IDR',
      categoryId: 'food',
      amount: 400000,
      date: new Date(2026, 2, 3),
    }
    const result = safeToSpend({ ...budgeted, transactions: [salary(3000000), spend, opening()] })
    // 1,000,000 limit less 400,000 actually spent. The 500,000 lent doesn't count.
    expect(result.budgetRemaining).toBe(600000)
  })
})
