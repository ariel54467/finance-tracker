import { describe, expect, it } from 'vitest'
import { convert, debtAcrossCurrencies, fxRate, netWorth } from './coach'

const ACCOUNTS = [
  { id: 'idr-bank', currency: 'IDR', name: 'Bank IDR' },
  { id: 'ntd-bank', currency: 'NTD', name: 'Bank NTD' },
]

// 1,000,000 IDR -> 2,000 NTD, so IDR->NTD is 0.002 and NTD->IDR is 500.
const exchange = (over = {}) => ({
  type: 'exchange',
  fromAccountId: 'idr-bank',
  fromCurrency: 'IDR',
  fromAmount: 1000000,
  toAccountId: 'ntd-bank',
  toCurrency: 'NTD',
  toAmount: 2000,
  date: new Date(2026, 2, 1),
  ...over,
})

const income = (amount, currency, accountId) => ({
  type: 'income',
  accountId,
  currency,
  categoryId: 'salary',
  amount,
  date: new Date(2026, 2, 1),
})

describe('fxRate', () => {
  it('is 1 between a currency and itself', () => {
    expect(fxRate('IDR', 'IDR', [], {}).rate).toBe(1)
  })

  it('derives the rate from your own most recent exchange', () => {
    const r = fxRate('IDR', 'NTD', [exchange()], {})
    expect(r.rate).toBeCloseTo(0.002, 10)
    expect(r.source).toBe('history')
    expect(r.date.getDate()).toBe(1)
  })

  it('inverts that same exchange for the other direction', () => {
    expect(fxRate('NTD', 'IDR', [exchange()], {}).rate).toBeCloseTo(500, 6)
  })

  it('prefers the most recent exchange', () => {
    const txs = [
      exchange(),
      exchange({ toAmount: 2500, date: new Date(2026, 2, 20) }), // rate moved
    ]
    expect(fxRate('IDR', 'NTD', txs, {}).rate).toBeCloseTo(0.0025, 10)
  })

  it('lets a manual rate override history', () => {
    const settings = { fxRates: { IDR_NTD: 0.0021 } }
    const r = fxRate('IDR', 'NTD', [exchange()], settings)
    expect(r.rate).toBe(0.0021)
    expect(r.source).toBe('manual')
  })

  it('inverts a manual rate given the other way round', () => {
    const settings = { fxRates: { NTD_IDR: 500 } }
    expect(fxRate('IDR', 'NTD', [], settings).rate).toBeCloseTo(0.002, 10)
  })

  it('returns no rate rather than guessing when there is no history', () => {
    const r = fxRate('IDR', 'NTD', [], {})
    expect(r.rate).toBeNull()
    expect(r.source).toBeNull()
  })

  it('ignores an exchange with a zero leg', () => {
    expect(fxRate('IDR', 'NTD', [exchange({ toAmount: 0 })], {}).rate).toBeNull()
  })

  it('ignores exchanges between unrelated currencies', () => {
    const other = exchange({ fromCurrency: 'USD', toCurrency: 'JPY' })
    expect(fxRate('IDR', 'NTD', [other], {}).rate).toBeNull()
  })
})

describe('convert', () => {
  it('converts using the derived rate', () => {
    expect(convert(500000, 'IDR', 'NTD', [exchange()], {})).toBeCloseTo(1000, 6)
  })

  it('returns null when no rate is known, rather than a made-up number', () => {
    expect(convert(500000, 'IDR', 'NTD', [], {})).toBeNull()
  })
})

describe('netWorth', () => {
  const txs = [
    income(5000000, 'IDR', 'idr-bank'),
    income(20000, 'NTD', 'ntd-bank'),
    exchange(),
  ]

  it('combines both currencies into the display currency', () => {
    const nw = netWorth('NTD', ACCOUNTS, txs, {})
    // IDR side: 5,000,000 - 1,000,000 exchanged = 4,000,000 -> 8,000 NTD
    // NTD side: 20,000 + 2,000 received = 22,000 NTD
    expect(nw.total).toBeCloseTo(30000, 4)
    expect(nw.complete).toBe(true)
  })

  it('keeps the real per-currency balances alongside the total', () => {
    const nw = netWorth('NTD', ACCOUNTS, txs, {})
    const idr = nw.parts.find((p) => p.currency === 'IDR')
    expect(idr.balance).toBe(4000000)
    expect(idr.converted).toBeCloseTo(8000, 4)
  })

  it('reports being incomplete rather than under-reporting the total', () => {
    // No exchange ever made, so IDR cannot be converted to NTD.
    const noRate = [income(5000000, 'IDR', 'idr-bank'), income(20000, 'NTD', 'ntd-bank')]
    const nw = netWorth('NTD', ACCOUNTS, noRate, {})
    expect(nw.complete).toBe(false)
    expect(nw.missing).toEqual(['IDR'])
    expect(nw.total).toBe(20000) // only what it could convert
  })

  it('dates the total by the oldest rate in play', () => {
    const nw = netWorth('NTD', ACCOUNTS, txs, {})
    expect(nw.asOf.getDate()).toBe(1)
  })

  it('flags when a manual rate was used', () => {
    const nw = netWorth('NTD', ACCOUNTS, txs, { fxRates: { IDR_NTD: 0.002 } })
    expect(nw.usesManualRate).toBe(true)
  })
})

describe('debtAcrossCurrencies', () => {
  const debts = [
    { id: 'a', person: 'Andi', direction: 'owe', principal: 2000000, currency: 'IDR' },
    { id: 'b', person: 'Bo', direction: 'owe', principal: 1000, currency: 'NTD' },
    { id: 'c', person: 'Cici', direction: 'owed', principal: 3000, currency: 'NTD' },
  ]

  it('totals debts held in different currencies', () => {
    const d = debtAcrossCurrencies('NTD', debts, [exchange()], {})
    expect(d.owe).toBeCloseTo(5000, 4) // 2,000,000 IDR -> 4,000 NTD, plus 1,000
    expect(d.owed).toBeCloseTo(3000, 4)
    expect(d.net).toBeCloseTo(-2000, 4)
    expect(d.complete).toBe(true)
  })

  it('says so when a currency could not be converted', () => {
    const d = debtAcrossCurrencies('NTD', debts, [], {})
    expect(d.complete).toBe(false)
  })
})
