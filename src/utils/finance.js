import { ACCOUNT_TYPES } from './constants'
import { inRange } from './dates'

// Normalizes a Firestore timestamp / string / Date into a JS Date.
export function txDate(tx) {
  const d = tx.date
  if (!d) return new Date(0)
  if (d instanceof Date) return d
  if (typeof d?.toDate === 'function') return d.toDate()
  return new Date(d)
}

// Running balance for a single account, reduced over all its transactions.
export function accountBalance(accountId, transactions) {
  let bal = 0
  for (const tx of transactions) {
    if (tx.type === 'income' && tx.accountId === accountId) bal += Number(tx.amount) || 0
    else if (tx.type === 'expense' && tx.accountId === accountId) bal -= Number(tx.amount) || 0
    else if (tx.type === 'transfer') {
      if (tx.fromAccountId === accountId) bal -= Number(tx.amount) || 0
      if (tx.toAccountId === accountId) bal += Number(tx.amount) || 0
    } else if (tx.type === 'exchange') {
      if (tx.fromAccountId === accountId) bal -= Number(tx.fromAmount) || 0
      if (tx.toAccountId === accountId) bal += Number(tx.toAmount) || 0
    }
  }
  return bal
}

// Total balance across all accounts of a currency.
export function totalBalance(currency, accounts, transactions) {
  return accounts
    .filter((a) => a.currency === currency)
    .reduce((sum, a) => sum + accountBalance(a.id, transactions), 0)
}

// Where that total actually sits: one group per account type (cash, bank,
// e-wallet, …) for a currency, each carrying the accounts that make it up.
// "How much do I have" and "how much of it is cash in my pocket" are different
// questions, and only the second one tells you what you can spend without a card.
//
// Groups keep ACCOUNT_TYPES order so the list doesn't reshuffle as balances move,
// and empty ones are dropped — someone holding only cash sees one row, not four.
// An account with a missing or unrecognized type falls into "other" rather than
// vanishing, so the groups always add up to totalBalance().
export function balanceByType(currency, accounts, transactions) {
  const groups = ACCOUNT_TYPES.map((t) => ({ ...t, balance: 0, accounts: [] }))
  const other = groups.find((g) => g.key === 'other')
  for (const acc of accounts) {
    if (acc.currency !== currency) continue
    const group = groups.find((g) => g.key === acc.type) || other
    const balance = accountBalance(acc.id, transactions)
    group.balance += balance
    group.accounts.push({ id: acc.id, name: acc.name, color: acc.color, balance })
  }
  return groups.filter((g) => g.accounts.length > 0)
}

// A transaction tagged with `debtId` moves money in or out of a debt: borrowing
// from a friend, or paying them back. It is a real cash movement, so balances
// count it — but it is not income or expense. Borrowed money isn't earnings, and
// counting it would inflate the savings rate and mislead every budget. Debt
// movement is reported separately, by the coach.
export function isDebtMovement(tx) {
  return Boolean(tx.debtId)
}

// The cash that changed hands when the debt started: the notes you handed over
// when you lent, or the money that landed when you borrowed. Recording a debt
// without it left the app claiming you still had money you had already given away.
//
// It carries the same `debtId` as a repayment, so balances move and income/expense
// still ignore it — but the debt's own size is already the `principal`, so the
// outstanding figure must not count this as well. That is why it is flagged, and
// why debtSummary() skips it: without the flag, lending Rp 500k would show as
// Rp 1m owed to you.
export function isDebtOpening(tx) {
  return Boolean(tx.debtId && tx.debtOpening)
}

// Money that passes through your account without ever being yours to spend.
// Two cases, and they share a shape:
//   debtId — borrowing from someone, or paying them back (see above).
//   fundId — money that arrived earmarked for a purpose, e.g. school fees sent
//            by family. It lands in your account and leaves again; it was never
//            income, and paying the fee was never a discretionary expense.
// Balances count both, because the cash genuinely moves. Income, expense,
// budgets and the savings rate must not, or the app reports money you can spend
// that you cannot.
//
// Only `earmarked` funds tag transactions. A `reserve` fund is money you set
// aside out of your own income — you did earn it, and spending it really is an
// expense — so it never tags a transaction and never reaches this check. It only
// holds back safe-to-spend.
export function isPassThrough(tx) {
  return Boolean(tx.debtId || tx.fundId)
}

// Income & expense totals for a currency within a date range.
// Transfers and exchanges are excluded (they don't change net worth within a currency,
// except the exchange legs which are handled in balances, not income/expense).
// Pass-through money is excluded too — see isPassThrough above.
export function summarize(currency, transactions, range) {
  let income = 0
  let expense = 0
  for (const tx of transactions) {
    if (tx.currency !== currency) continue
    if (isPassThrough(tx)) continue
    if (range && !inRange(txDate(tx), range)) continue
    if (tx.type === 'income') income += Number(tx.amount) || 0
    else if (tx.type === 'expense') expense += Number(tx.amount) || 0
  }
  return { income, expense, net: income - expense }
}

// Income you can actually save out of: your allowance and your salary, not every
// sum that happens to land. A birthday gift or a one-off repayment inflates the
// savings rate without saying anything about whether you are living within your
// means — which is the only question the savings rate is meant to answer.
//
// `regularCategoryIds` is a Set of income category ids that count. Pass null (the
// default) and every income category counts, which is the behaviour from before
// this existed.
export function regularIncome(currency, transactions, range, regularCategoryIds = null) {
  let total = 0
  for (const tx of transactions) {
    if (tx.type !== 'income' || tx.currency !== currency) continue
    if (isPassThrough(tx)) continue
    if (range && !inRange(txDate(tx), range)) continue
    if (regularCategoryIds && !regularCategoryIds.has(tx.categoryId)) continue
    total += Number(tx.amount) || 0
  }
  return total
}

// Expense breakdown by category for the pie chart.
export function expenseByCategory(currency, transactions, categories, range) {
  const map = new Map()
  for (const tx of transactions) {
    if (tx.type !== 'expense' || tx.currency !== currency) continue
    if (isPassThrough(tx)) continue
    if (range && !inRange(txDate(tx), range)) continue
    const prev = map.get(tx.categoryId) || 0
    map.set(tx.categoryId, prev + (Number(tx.amount) || 0))
  }
  return Array.from(map.entries())
    .map(([categoryId, value]) => {
      const cat = categories.find((c) => c.id === categoryId)
      return {
        name: cat ? `${cat.emoji} ${cat.name}` : 'Uncategorized',
        value,
        color: cat?.color || '#7d8aa0',
      }
    })
    .sort((a, b) => b.value - a.value)
}

// Income vs expense per bucket for the trend chart.
export function trendData(currency, transactions, buckets) {
  return buckets.map((b) => {
    const s = summarize(currency, transactions, { start: b.start, end: b.end })
    return { label: b.label, income: s.income, expense: s.expense }
  })
}

// Cumulative balance over time (per bucket) for the balance-over-time chart.
export function balanceOverTime(currency, accounts, transactions, buckets) {
  const accIds = new Set(accounts.filter((a) => a.currency === currency).map((a) => a.id))
  return buckets.map((b) => {
    let bal = 0
    for (const tx of transactions) {
      if (txDate(tx).getTime() > b.end.getTime()) continue
      if (tx.type === 'income' && accIds.has(tx.accountId)) bal += Number(tx.amount) || 0
      else if (tx.type === 'expense' && accIds.has(tx.accountId)) bal -= Number(tx.amount) || 0
      else if (tx.type === 'transfer') {
        // same-currency transfer nets to zero across the currency's accounts
      } else if (tx.type === 'exchange') {
        if (accIds.has(tx.fromAccountId)) bal -= Number(tx.fromAmount) || 0
        if (accIds.has(tx.toAccountId)) bal += Number(tx.toAmount) || 0
      }
    }
    return { label: b.label, balance: bal }
  })
}
