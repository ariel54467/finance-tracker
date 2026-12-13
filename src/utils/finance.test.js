import { describe, expect, it } from 'vitest'
import {
  accountBalance,
  balanceByType,
  balanceOverTime,
  expenseByCategory,
  isDebtMovement,
  summarize,
  totalBalance,
  trendData,
  txDate,
} from './finance'

// Two IDR accounts and one NTD account, so exchange legs cross a currency boundary.
const ACCOUNTS = [
  { id: 'idr-cash', currency: 'IDR', name: 'Cash IDR' },
  { id: 'idr-bank', currency: 'IDR', name: 'Bank IDR' },
  { id: 'ntd-cash', currency: 'NTD', name: 'Cash NTD' },
]

const CATEGORIES = [
  { id: 'food', name: 'Food', kind: 'expense', color: '#e06a6a', emoji: '🍔' },
  { id: 'rent', name: 'Rent', kind: 'expense', color: '#3b6fd4', emoji: '🏠' },
  { id: 'salary', name: 'Salary', kind: 'income', color: '#2fa97a', emoji: '💰' },
]

const d = (iso) => new Date(iso)

describe('txDate', () => {
  it('passes a Date through unchanged', () => {
    const date = d('2026-03-11T08:00:00')
    expect(txDate({ date })).toBe(date)
  })

  it('unwraps a Firestore-style Timestamp via toDate()', () => {
    const date = d('2026-03-11T08:00:00')
    expect(txDate({ date: { toDate: () => date } })).toBe(date)
  })

  it('parses a string date', () => {
    expect(txDate({ date: '2026-03-11' }).getTime()).toBe(d('2026-03-11').getTime())
  })

  it('falls back to the epoch when the date is missing', () => {
    expect(txDate({}).getTime()).toBe(0)
  })
})

describe('accountBalance', () => {
  it('adds income and subtracts expense for the owning account only', () => {
    const txs = [
      { type: 'income', accountId: 'idr-cash', amount: 1000, currency: 'IDR', date: d('2026-03-01') },
      { type: 'expense', accountId: 'idr-cash', amount: 250, currency: 'IDR', date: d('2026-03-02') },
      { type: 'income', accountId: 'idr-bank', amount: 5000, currency: 'IDR', date: d('2026-03-03') },
    ]
    expect(accountBalance('idr-cash', txs)).toBe(750)
    expect(accountBalance('idr-bank', txs)).toBe(5000)
  })

  it('moves money between both sides of a transfer', () => {
    const txs = [
      { type: 'income', accountId: 'idr-cash', amount: 1000, currency: 'IDR', date: d('2026-03-01') },
      {
        type: 'transfer',
        fromAccountId: 'idr-cash',
        toAccountId: 'idr-bank',
        amount: 400,
        currency: 'IDR',
        date: d('2026-03-02'),
      },
    ]
    expect(accountBalance('idr-cash', txs)).toBe(600)
    expect(accountBalance('idr-bank', txs)).toBe(400)
  })

  it('nets to zero across a same-currency transfer', () => {
    const txs = [
      {
        type: 'transfer',
        fromAccountId: 'idr-cash',
        toAccountId: 'idr-bank',
        amount: 400,
        currency: 'IDR',
        date: d('2026-03-02'),
      },
    ]
    const net = accountBalance('idr-cash', txs) + accountBalance('idr-bank', txs)
    expect(net).toBe(0)
  })

  it('uses the separate from/to legs of an exchange, not a single amount', () => {
    const txs = [
      { type: 'income', accountId: 'idr-cash', amount: 1000000, currency: 'IDR', date: d('2026-03-01') },
      {
        type: 'exchange',
        fromAccountId: 'idr-cash',
        fromCurrency: 'IDR',
        fromAmount: 500000,
        toAccountId: 'ntd-cash',
        toCurrency: 'NTD',
        toAmount: 1000,
        rate: 0.002,
        date: d('2026-03-05'),
      },
    ]
    // The IDR side loses fromAmount; the NTD side gains the (different) toAmount.
    expect(accountBalance('idr-cash', txs)).toBe(500000)
    expect(accountBalance('ntd-cash', txs)).toBe(1000)
  })

  it('ignores transactions belonging to other accounts', () => {
    const txs = [
      { type: 'income', accountId: 'idr-bank', amount: 1000, currency: 'IDR', date: d('2026-03-01') },
    ]
    expect(accountBalance('idr-cash', txs)).toBe(0)
  })

  it('treats a non-numeric amount as zero rather than NaN', () => {
    const txs = [
      { type: 'income', accountId: 'idr-cash', amount: undefined, currency: 'IDR', date: d('2026-03-01') },
      { type: 'income', accountId: 'idr-cash', amount: 100, currency: 'IDR', date: d('2026-03-02') },
    ]
    expect(accountBalance('idr-cash', txs)).toBe(100)
  })
})

describe('totalBalance', () => {
  it('sums only the accounts of the requested currency', () => {
    const txs = [
      { type: 'income', accountId: 'idr-cash', amount: 1000, currency: 'IDR', date: d('2026-03-01') },
      { type: 'income', accountId: 'idr-bank', amount: 2000, currency: 'IDR', date: d('2026-03-01') },
      { type: 'income', accountId: 'ntd-cash', amount: 77, currency: 'NTD', date: d('2026-03-01') },
    ]
    expect(totalBalance('IDR', ACCOUNTS, txs)).toBe(3000)
    expect(totalBalance('NTD', ACCOUNTS, txs)).toBe(77)
  })
})

describe('balanceByType', () => {
  // Two banks in one currency, so a group has to sum more than one account.
  const TYPED = [
    { id: 'idr-cash', currency: 'IDR', name: 'Wallet', type: 'cash' },
    { id: 'idr-bank', currency: 'IDR', name: 'BCA', type: 'bank' },
    { id: 'idr-bank2', currency: 'IDR', name: 'Mandiri', type: 'bank' },
    { id: 'idr-gopay', currency: 'IDR', name: 'GoPay', type: 'ewallet' },
    { id: 'ntd-cash', currency: 'NTD', name: 'Cash NTD', type: 'cash' },
  ]

  const txs = [
    { type: 'income', accountId: 'idr-cash', amount: 1000, currency: 'IDR', date: d('2026-03-01') },
    { type: 'expense', accountId: 'idr-cash', amount: 250, currency: 'IDR', date: d('2026-03-02') },
    { type: 'income', accountId: 'idr-bank', amount: 5000, currency: 'IDR', date: d('2026-03-01') },
    { type: 'income', accountId: 'idr-bank2', amount: 2000, currency: 'IDR', date: d('2026-03-01') },
    { type: 'income', accountId: 'idr-gopay', amount: 300, currency: 'IDR', date: d('2026-03-01') },
    { type: 'income', accountId: 'ntd-cash', amount: 77, currency: 'NTD', date: d('2026-03-01') },
  ]

  it('splits the currency balance into cash, bank and e-wallet', () => {
    const groups = balanceByType('IDR', TYPED, txs)
    expect(groups.map((g) => [g.key, g.balance])).toEqual([
      ['cash', 750],
      ['bank', 7000],
      ['ewallet', 300],
    ])
  })

  it('keeps ACCOUNT_TYPES order and drops types with no accounts', () => {
    const cashOnly = [{ id: 'idr-cash', currency: 'IDR', name: 'Wallet', type: 'cash' }]
    const groups = balanceByType('IDR', cashOnly, txs)
    expect(groups).toHaveLength(1)
    expect(groups[0].key).toBe('cash')
    expect(groups[0].label).toBe('Cash')
  })

  it('lists the accounts behind each group with their own balances', () => {
    const bank = balanceByType('IDR', TYPED, txs).find((g) => g.key === 'bank')
    expect(bank.accounts).toEqual([
      { id: 'idr-bank', name: 'BCA', color: undefined, balance: 5000 },
      { id: 'idr-bank2', name: 'Mandiri', color: undefined, balance: 2000 },
    ])
  })

  it('ignores accounts in another currency', () => {
    const groups = balanceByType('NTD', TYPED, txs)
    expect(groups.map((g) => [g.key, g.balance])).toEqual([['cash', 77]])
  })

  it('files an unknown or missing type under Other so nothing is lost', () => {
    const odd = [
      { id: 'idr-crypto', currency: 'IDR', name: 'Crypto', type: 'vault' },
      { id: 'idr-untyped', currency: 'IDR', name: 'Untyped' },
    ]
    const oddTxs = [
      { type: 'income', accountId: 'idr-crypto', amount: 400, currency: 'IDR', date: d('2026-03-01') },
      { type: 'income', accountId: 'idr-untyped', amount: 100, currency: 'IDR', date: d('2026-03-01') },
    ]
    const groups = balanceByType('IDR', odd, oddTxs)
    expect(groups.map((g) => [g.key, g.balance])).toEqual([['other', 500]])
    expect(groups[0].accounts.map((a) => a.name)).toEqual(['Crypto', 'Untyped'])
  })

  it('adds back up to totalBalance', () => {
    const groups = balanceByType('IDR', TYPED, txs)
    const sum = groups.reduce((acc, g) => acc + g.balance, 0)
    expect(sum).toBe(totalBalance('IDR', TYPED, txs))
  })
})

describe('summarize', () => {
  const txs = [
    { type: 'income', accountId: 'idr-cash', categoryId: 'salary', amount: 1000, currency: 'IDR', date: d('2026-03-01T00:00:00') },
    { type: 'expense', accountId: 'idr-cash', categoryId: 'food', amount: 300, currency: 'IDR', date: d('2026-03-15T12:00:00') },
    { type: 'expense', accountId: 'idr-cash', categoryId: 'rent', amount: 200, currency: 'IDR', date: d('2026-03-31T23:59:59') },
    { type: 'expense', accountId: 'ntd-cash', categoryId: 'food', amount: 50, currency: 'NTD', date: d('2026-03-10') },
  ]
  const march = { start: d('2026-03-01T00:00:00'), end: d('2026-03-31T23:59:59.999') }

  it('separates income and expense and derives net', () => {
    expect(summarize('IDR', txs, march)).toEqual({ income: 1000, expense: 500, net: 500 })
  })

  it('scopes totals to a single currency', () => {
    expect(summarize('NTD', txs, march)).toEqual({ income: 0, expense: 50, net: -50 })
  })

  it('includes transactions falling exactly on the range boundaries', () => {
    const boundary = { start: d('2026-03-01T00:00:00'), end: d('2026-03-31T23:59:59') }
    // First tx sits on `start`, last sits on `end`; both must count.
    expect(summarize('IDR', txs, boundary)).toEqual({ income: 1000, expense: 500, net: 500 })
  })

  it('excludes transactions outside the range', () => {
    const firstHalf = { start: d('2026-03-01T00:00:00'), end: d('2026-03-14T23:59:59.999') }
    expect(summarize('IDR', txs, firstHalf)).toEqual({ income: 1000, expense: 0, net: 1000 })
  })

  it('covers all transactions when no range is given', () => {
    expect(summarize('IDR', txs, null)).toEqual({ income: 1000, expense: 500, net: 500 })
  })

  it('counts neither transfers nor exchanges as income or expense', () => {
    const movements = [
      { type: 'transfer', fromAccountId: 'idr-cash', toAccountId: 'idr-bank', amount: 400, currency: 'IDR', date: d('2026-03-02') },
      {
        type: 'exchange',
        fromAccountId: 'idr-cash', fromCurrency: 'IDR', fromAmount: 500000,
        toAccountId: 'ntd-cash', toCurrency: 'NTD', toAmount: 1000,
        date: d('2026-03-05'),
      },
    ]
    expect(summarize('IDR', movements, march)).toEqual({ income: 0, expense: 0, net: 0 })
  })
})

describe('debt movements', () => {
  const march = { start: d('2026-03-01'), end: d('2026-03-31T23:59:59.999') }

  // Paying a friend back: money genuinely leaves the account, but it is not
  // an expense — it settles a liability that already existed.
  const repayment = {
    type: 'expense',
    accountId: 'idr-cash',
    categoryId: 'food',
    amount: 1000,
    currency: 'IDR',
    debtId: 'debt-andi',
    date: d('2026-03-10'),
  }

  // Borrowing from a friend: cash arrives, but it is not income.
  const borrowing = {
    type: 'income',
    accountId: 'idr-cash',
    categoryId: 'salary',
    amount: 5000,
    currency: 'IDR',
    debtId: 'debt-andi',
    date: d('2026-03-01'),
  }

  it('identifies a transaction linked to a debt', () => {
    expect(isDebtMovement(repayment)).toBe(true)
    expect(isDebtMovement({ type: 'expense', amount: 10 })).toBe(false)
  })

  it('still moves the account balance — the cash really left', () => {
    expect(accountBalance('idr-cash', [borrowing, repayment])).toBe(4000)
  })

  it('keeps a repayment out of the month expense total', () => {
    const txs = [
      { type: 'expense', accountId: 'idr-cash', categoryId: 'food', amount: 300, currency: 'IDR', date: d('2026-03-05') },
      repayment,
    ]
    expect(summarize('IDR', txs, march).expense).toBe(300)
  })

  it('keeps borrowed money out of income, so the savings rate is not inflated', () => {
    const txs = [
      { type: 'income', accountId: 'idr-cash', categoryId: 'salary', amount: 2000, currency: 'IDR', date: d('2026-03-01') },
      borrowing,
    ]
    expect(summarize('IDR', txs, march)).toEqual({ income: 2000, expense: 0, net: 2000 })
  })

  it('keeps a repayment out of the category breakdown', () => {
    const txs = [
      { type: 'expense', accountId: 'idr-cash', categoryId: 'food', amount: 300, currency: 'IDR', date: d('2026-03-05') },
      repayment,
    ]
    const rows = expenseByCategory('IDR', txs, CATEGORIES, march)
    expect(rows).toHaveLength(1)
    expect(rows[0].value).toBe(300)
  })

  it('still counts debt movement in the balance-over-time curve', () => {
    const buckets = [{ label: 'M', start: d('2026-03-01'), end: d('2026-03-31T23:59:59.999') }]
    expect(balanceOverTime('IDR', ACCOUNTS, [borrowing, repayment], buckets)[0].balance).toBe(4000)
  })
})

describe('expenseByCategory', () => {
  const txs = [
    { type: 'expense', accountId: 'idr-cash', categoryId: 'food', amount: 300, currency: 'IDR', date: d('2026-03-05') },
    { type: 'expense', accountId: 'idr-cash', categoryId: 'food', amount: 200, currency: 'IDR', date: d('2026-03-06') },
    { type: 'expense', accountId: 'idr-cash', categoryId: 'rent', amount: 900, currency: 'IDR', date: d('2026-03-07') },
    { type: 'income', accountId: 'idr-cash', categoryId: 'salary', amount: 5000, currency: 'IDR', date: d('2026-03-01') },
  ]
  const march = { start: d('2026-03-01'), end: d('2026-03-31T23:59:59.999') }

  it('groups expenses by category, largest first', () => {
    const result = expenseByCategory('IDR', txs, CATEGORIES, march)
    expect(result.map((r) => r.value)).toEqual([900, 500])
    expect(result[0].name).toBe('🏠 Rent')
    expect(result[1].name).toBe('🍔 Food')
  })

  it('carries the category colour through for the chart', () => {
    const [rent] = expenseByCategory('IDR', txs, CATEGORIES, march)
    expect(rent.color).toBe('#3b6fd4')
  })

  it('labels spend against a deleted category as Uncategorized', () => {
    const orphan = [
      { type: 'expense', accountId: 'idr-cash', categoryId: 'gone', amount: 10, currency: 'IDR', date: d('2026-03-05') },
    ]
    const [row] = expenseByCategory('IDR', orphan, CATEGORIES, march)
    expect(row.name).toBe('Uncategorized')
  })

  it('excludes income', () => {
    const names = expenseByCategory('IDR', txs, CATEGORIES, march).map((r) => r.name)
    expect(names.some((n) => n.includes('Salary'))).toBe(false)
  })
})

describe('trendData', () => {
  it('reports income and expense per bucket', () => {
    const txs = [
      { type: 'income', accountId: 'idr-cash', amount: 100, currency: 'IDR', date: d('2026-03-02') },
      { type: 'expense', accountId: 'idr-cash', amount: 40, currency: 'IDR', date: d('2026-03-09') },
    ]
    const buckets = [
      { label: 'W1', start: d('2026-03-01'), end: d('2026-03-07T23:59:59.999') },
      { label: 'W2', start: d('2026-03-08'), end: d('2026-03-14T23:59:59.999') },
    ]
    expect(trendData('IDR', txs, buckets)).toEqual([
      { label: 'W1', income: 100, expense: 0 },
      { label: 'W2', income: 0, expense: 40 },
    ])
  })
})

describe('balanceOverTime', () => {
  it('accumulates rather than resetting each bucket', () => {
    const txs = [
      { type: 'income', accountId: 'idr-cash', amount: 100, currency: 'IDR', date: d('2026-03-02') },
      { type: 'income', accountId: 'idr-cash', amount: 50, currency: 'IDR', date: d('2026-03-09') },
    ]
    const buckets = [
      { label: 'W1', start: d('2026-03-01'), end: d('2026-03-07T23:59:59.999') },
      { label: 'W2', start: d('2026-03-08'), end: d('2026-03-14T23:59:59.999') },
    ]
    expect(balanceOverTime('IDR', ACCOUNTS, txs, buckets)).toEqual([
      { label: 'W1', balance: 100 },
      { label: 'W2', balance: 150 },
    ])
  })

  it('leaves the currency total untouched by an internal transfer', () => {
    const txs = [
      { type: 'income', accountId: 'idr-cash', amount: 100, currency: 'IDR', date: d('2026-03-02') },
      { type: 'transfer', fromAccountId: 'idr-cash', toAccountId: 'idr-bank', amount: 60, currency: 'IDR', date: d('2026-03-03') },
    ]
    const buckets = [{ label: 'W1', start: d('2026-03-01'), end: d('2026-03-07T23:59:59.999') }]
    expect(balanceOverTime('IDR', ACCOUNTS, txs, buckets)[0].balance).toBe(100)
  })

  it('moves value out of one currency and into the other on an exchange', () => {
    const txs = [
      { type: 'income', accountId: 'idr-cash', amount: 1000000, currency: 'IDR', date: d('2026-03-01') },
      {
        type: 'exchange',
        fromAccountId: 'idr-cash', fromCurrency: 'IDR', fromAmount: 500000,
        toAccountId: 'ntd-cash', toCurrency: 'NTD', toAmount: 1000,
        date: d('2026-03-05'),
      },
    ]
    const buckets = [{ label: 'W1', start: d('2026-03-01'), end: d('2026-03-07T23:59:59.999') }]
    expect(balanceOverTime('IDR', ACCOUNTS, txs, buckets)[0].balance).toBe(500000)
    expect(balanceOverTime('NTD', ACCOUNTS, txs, buckets)[0].balance).toBe(1000)
  })

  it('ignores transactions after the bucket end', () => {
    const txs = [
      { type: 'income', accountId: 'idr-cash', amount: 100, currency: 'IDR', date: d('2026-03-02') },
      { type: 'income', accountId: 'idr-cash', amount: 999, currency: 'IDR', date: d('2026-04-02') },
    ]
    const buckets = [{ label: 'W1', start: d('2026-03-01'), end: d('2026-03-07T23:59:59.999') }]
    expect(balanceOverTime('IDR', ACCOUNTS, txs, buckets)[0].balance).toBe(100)
  })
})
