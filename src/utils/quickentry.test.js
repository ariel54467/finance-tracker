import { describe, expect, it } from 'vitest'
import { frequentTransactions } from './coach'

const REF = new Date(2026, 2, 10, 12, 0, 0)

const tx = (over = {}) => ({
  type: 'expense',
  accountId: 'ntd-bank',
  categoryId: 'food',
  currency: 'NTD',
  amount: 120,
  date: new Date(2026, 2, 1),
  ...over,
})

describe('frequentTransactions', () => {
  it('offers a purchase repeated at least twice', () => {
    const txs = [tx(), tx({ date: new Date(2026, 2, 3) })]
    const [item] = frequentTransactions('NTD', txs, { ref: REF })
    expect(item.count).toBe(2)
    expect(item.amount).toBe(120)
    expect(item.categoryId).toBe('food')
  })

  it('ignores a one-off', () => {
    expect(frequentTransactions('NTD', [tx()], { ref: REF })).toEqual([])
  })

  it('treats a different amount as a different habit', () => {
    const txs = [tx(), tx({ date: new Date(2026, 2, 2) }), tx({ amount: 300 })]
    const rows = frequentTransactions('NTD', txs, { ref: REF })
    expect(rows).toHaveLength(1)
    expect(rows[0].amount).toBe(120)
  })

  it('ranks the most repeated first', () => {
    const txs = [
      tx(), tx({ date: new Date(2026, 2, 2) }), tx({ date: new Date(2026, 2, 3) }),
      tx({ amount: 60, categoryId: 'coffee' }),
      tx({ amount: 60, categoryId: 'coffee', date: new Date(2026, 2, 4) }),
    ]
    const rows = frequentTransactions('NTD', txs, { ref: REF })
    expect(rows[0].categoryId).toBe('food')
    expect(rows[1].categoryId).toBe('coffee')
  })

  it('never offers to repeat a debt repayment', () => {
    const txs = [tx({ debtId: 'd1' }), tx({ debtId: 'd1', date: new Date(2026, 2, 2) })]
    expect(frequentTransactions('NTD', txs, { ref: REF })).toEqual([])
  })

  it('never offers to repeat earmarked spending', () => {
    const txs = [tx({ fundId: 'f1' }), tx({ fundId: 'f1', date: new Date(2026, 2, 2) })]
    expect(frequentTransactions('NTD', txs, { ref: REF })).toEqual([])
  })

  it('ignores anything older than the lookback window', () => {
    const old = new Date(2025, 8, 1)
    const txs = [tx({ date: old }), tx({ date: old })]
    expect(frequentTransactions('NTD', txs, { ref: REF })).toEqual([])
  })

  it('scopes to the active currency', () => {
    const txs = [tx({ currency: 'IDR' }), tx({ currency: 'IDR', date: new Date(2026, 2, 2) })]
    expect(frequentTransactions('NTD', txs, { ref: REF })).toEqual([])
  })

  it('skips transfers and exchanges', () => {
    const txs = [
      tx({ type: 'transfer' }), tx({ type: 'transfer', date: new Date(2026, 2, 2) }),
      tx({ type: 'exchange' }), tx({ type: 'exchange', date: new Date(2026, 2, 2) }),
    ]
    expect(frequentTransactions('NTD', txs, { ref: REF })).toEqual([])
  })

  it('keeps income repeats too', () => {
    const txs = [
      tx({ type: 'income', categoryId: 'tips', amount: 500 }),
      tx({ type: 'income', categoryId: 'tips', amount: 500, date: new Date(2026, 2, 5) }),
    ]
    expect(frequentTransactions('NTD', txs, { ref: REF })[0].type).toBe('income')
  })

  it('honours the limit', () => {
    const txs = []
    for (let i = 0; i < 10; i++) {
      txs.push(tx({ amount: 10 + i, categoryId: `c${i}` }))
      txs.push(tx({ amount: 10 + i, categoryId: `c${i}`, date: new Date(2026, 2, 2) }))
    }
    expect(frequentTransactions('NTD', txs, { ref: REF, limit: 3 })).toHaveLength(3)
  })

  it('skips transactions missing a category or account', () => {
    const txs = [tx({ categoryId: null }), tx({ categoryId: null, date: new Date(2026, 2, 2) })]
    expect(frequentTransactions('NTD', txs, { ref: REF })).toEqual([])
  })
})
