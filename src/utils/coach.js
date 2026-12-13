import { FREQUENCIES } from './constants'
import { formatMoney } from './currency'
import { generateAdvice, monthRange } from './advice'
import {
  expenseByCategory,
  isDebtOpening,
  isPassThrough,
  regularIncome,
  summarize,
  totalBalance,
  txDate,
} from './finance'

// The coach engine. Every number the app or the AI ever states about your money
// is computed here, deterministically. The AI is only allowed to phrase these
// results — it never calculates. Pure functions, no React, no network.

const DAY_MS = 24 * 60 * 60 * 1000

// Normalizes a Firestore Timestamp / ISO string / Date into a JS Date.
export function asDate(value) {
  if (!value) return null
  if (value instanceof Date) return value
  if (typeof value?.toDate === 'function') return value.toDate()
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

function startOfDay(d) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

function endOfDay(d) {
  const x = new Date(d)
  x.setHours(23, 59, 59, 999)
  return x
}

// Whole days from `a` to `b`, positive when b is later.
export function daysBetween(a, b) {
  return Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / DAY_MS)
}

// ---------------------------------------------------------------- recurring

// Every date a recurring rule fires within [from, to], inclusive.
// A monthly rule on the 31st fires on the 28th in February — clamped, never skipped.
export function occurrencesBetween(rule, from, to) {
  const out = []
  if (!rule || rule.active === false) return out

  const ruleStart = asDate(rule.startDate)
  const ruleEnd = asDate(rule.endDate)
  const lower = startOfDay(ruleStart && ruleStart > from ? ruleStart : from)
  const upper = endOfDay(ruleEnd && ruleEnd < to ? ruleEnd : to)
  if (lower > upper) return out

  const frequency = rule.frequency || 'monthly'

  if (frequency === 'weekly') {
    const weekday = Number(rule.weekday ?? (ruleStart ? ruleStart.getDay() : 1))
    const cursor = new Date(lower)
    cursor.setDate(cursor.getDate() + ((weekday - cursor.getDay() + 7) % 7))
    while (cursor <= upper) {
      out.push(new Date(cursor))
      cursor.setDate(cursor.getDate() + 7)
    }
    return out
  }

  if (frequency === 'yearly') {
    const base = ruleStart || lower
    const month = Number(rule.month ?? base.getMonth())
    const dayOfMonth = Number(rule.dayOfMonth ?? base.getDate())
    for (let y = lower.getFullYear(); ; y++) {
      const daysInMonth = new Date(y, month + 1, 0).getDate()
      const occ = new Date(y, month, Math.min(dayOfMonth, daysInMonth))
      if (occ > upper) break
      if (occ >= lower) out.push(occ)
    }
    return out
  }

  // monthly
  const dayOfMonth = Number(rule.dayOfMonth ?? (ruleStart ? ruleStart.getDate() : 1))
  let y = lower.getFullYear()
  let m = lower.getMonth()
  for (;;) {
    const daysInMonth = new Date(y, m + 1, 0).getDate()
    const occ = new Date(y, m, Math.min(dayOfMonth, daysInMonth))
    if (occ > upper) break
    if (occ >= lower) out.push(occ)
    m += 1
    if (m > 11) {
      m = 0
      y += 1
    }
  }
  return out
}

// What a rule costs per month on average, for comparing a yearly bill to a weekly one.
export function monthlyEquivalent(rule) {
  const per = FREQUENCIES[rule.frequency]?.perMonth ?? 1
  return (Number(rule.amount) || 0) * per
}

// A posted bill is already in the balance, including on the day it was paid.
// Advance by calendar day so clock changes never repeat a payment.
function unpostedOccurrences(rule, from, to) {
  const last = asDate(rule.lastPostedAt)
  if (!last) return occurrencesBetween(rule, from, to)
  const nextDay = startOfDay(last)
  nextDay.setDate(nextDay.getDate() + 1)
  return occurrencesBetween(rule, nextDay > from ? nextDay : from, to)
}

// The next time a rule fires on or after `ref`.
export function nextOccurrence(rule, ref = new Date()) {
  const horizon = new Date(ref)
  horizon.setFullYear(horizon.getFullYear() + 2)
  return unpostedOccurrences(rule, ref, horizon)[0] || null
}

// Recurring items that have already come due but haven't been posted to the ledger.
// Forecast-only by default: these are surfaced for one-tap confirmation rather than
// written automatically, because a bill's real amount often differs from the plan.
export function dueRecurring(currency, recurring, ref = new Date()) {
  const today = endOfDay(ref)
  return recurring
    .filter((r) => r.currency === currency && r.active !== false)
    .map((r) => {
      const pending = unpostedOccurrences(r, asDate(r.startDate) || asDate(r.lastPostedAt) || ref, today)
      return { rule: r, occurrences: pending, latest: pending[pending.length - 1] || null }
    })
    .filter((d) => d.occurrences.length > 0)
}

// Committed money still to move between `ref` and the end of the month.
export function committedOutflows(currency, recurring, ref = new Date()) {
  const { end } = monthRange(0, ref)
  const from = new Date(ref)
  const items = []
  let expense = 0
  let income = 0

  for (const rule of recurring) {
    if (rule.currency !== currency || rule.active === false) continue
    for (const date of unpostedOccurrences(rule, from, end)) {
      const amount = Number(rule.amount) || 0
      items.push({ rule, date, amount, kind: rule.kind })
      if (rule.kind === 'income') income += amount
      else expense += amount
    }
  }

  items.sort((a, b) => a.date - b.date)
  return { items, expense, income, net: income - expense }
}

// ---------------------------------------------------------------- debts

// A transaction tagged with a debt either grows it or shrinks it, depending on
// which way the debt runs. Borrowing more from someone you already owe grows it;
// paying them back shrinks it. For money owed *to* you it is the other way round.
function movementDelta(tx, direction) {
  const amount = Number(tx.amount) || 0
  if (direction === 'owed') return tx.type === 'expense' ? amount : -amount
  return tx.type === 'income' ? amount : -amount
}

// Outstanding balance per debt, derived from the ledger — never stored.
export function debtSummary(currency, debts, transactions, ref = new Date()) {
  const byDebt = new Map()
  for (const tx of transactions) {
    if (!tx.debtId) continue
    if (!byDebt.has(tx.debtId)) byDebt.set(tx.debtId, [])
    byDebt.get(tx.debtId).push(tx)
  }

  const items = debts
    .filter((debt) => debt.currency === currency)
    .map((debt) => {
      const movements = byDebt.get(debt.id) || []
      const principal = Number(debt.principal) || 0
      let borrowed = 0
      let repaid = 0
      for (const tx of movements) {
        // The opening movement is the principal leaving or arriving. It belongs in
        // the balance, not here, or the debt would read as twice its real size.
        if (isDebtOpening(tx)) continue
        const delta = movementDelta(tx, debt.direction)
        if (delta >= 0) borrowed += delta
        else repaid += -delta
      }
      const gross = principal + borrowed
      const outstanding = Math.max(0, gross - repaid)
      const dueDate = asDate(debt.dueDate)
      const settled = Boolean(debt.settledAt) || outstanding === 0

      return {
        debt,
        person: debt.person,
        direction: debt.direction,
        currency,
        principal,
        gross,
        repaid: Math.min(repaid, gross),
        outstanding,
        pct: gross > 0 ? Math.round(((gross - outstanding) / gross) * 100) : 100,
        settled,
        dueDate,
        dueInDays: dueDate ? daysBetween(ref, dueDate) : null,
        overdue: Boolean(dueDate) && !settled && dueDate < startOfDay(ref),
        movements: movements.length,
      }
    })

  const open = items.filter((i) => !i.settled)
  const totalOwe = open.filter((i) => i.direction === 'owe').reduce((s, i) => s + i.outstanding, 0)
  const totalOwed = open.filter((i) => i.direction === 'owed').reduce((s, i) => s + i.outstanding, 0)

  return {
    items: items.sort(sortDebts),
    open: open.sort(sortDebts),
    settled: items.filter((i) => i.settled),
    totalOwe,
    totalOwed,
    net: totalOwed - totalOwe,
    overdue: open.filter((i) => i.overdue),
  }
}

// Soonest due first (dated debts before undated), then smallest balance.
// With no interest to chase, the only real levers are the promise you made and
// the momentum of clearing a whole debt — so this is a snowball, deliberately.
function sortDebts(a, b) {
  if (a.settled !== b.settled) return a.settled ? 1 : -1
  if (a.dueDate && b.dueDate) {
    if (a.dueDate.getTime() !== b.dueDate.getTime()) return a.dueDate - b.dueDate
  } else if (a.dueDate || b.dueDate) {
    return a.dueDate ? -1 : 1
  }
  return a.outstanding - b.outstanding
}

// Given what you can spare each month, when does each debt clear?
// What you've committed to paying this debt each month, if anything.
//
// A percentage is taken of the original amount, not the shrinking balance -
// otherwise each payment gets smaller and the debt never actually clears. So
// "20% a month" means five equal payments, which is what people mean by it.
//
// There is no interest anywhere in here. These are debts between friends: the
// percentage is your own repayment pace, never a charge on top.
export function plannedMonthlyPayment(item) {
  const percent = Number(item.debt?.planPercent) || 0
  if (percent > 0) return (item.gross * percent) / 100
  const amount = Number(item.debt?.planAmount) || 0
  return amount > 0 ? amount : null
}

export function debtPlan(currency, debts, transactions, monthlySurplus, ref = new Date()) {
  const summary = debtSummary(currency, debts, transactions, ref)
  const queue = summary.open.filter((i) => i.direction === 'owe' && i.outstanding > 0)
  const surplus = Math.max(0, Number(monthlySurplus) || 0)
  const totalOutstanding = queue.reduce((s, i) => s + i.outstanding, 0)

  if (!queue.length) {
    return {
      order: [],
      totalOutstanding: 0,
      monthlySurplus: surplus,
      committed: 0,
      feasible: true,
      overcommitted: false,
      monthsToClearAll: 0,
      clearAllDate: null,
      clearsEverythingOnTime: true,
      requiredMonthly: 0,
    }
  }

  const dateAfter = (months) =>
    new Date(ref.getFullYear(), ref.getMonth() + months, ref.getDate())

  // Debts you've set a pace for are paid in parallel: each is its own promise,
  // and you keep all of them every month rather than one at a time.
  const planned = []
  const unplanned = []
  for (const item of queue) {
    const perMonth = plannedMonthlyPayment(item)
    if (perMonth !== null) planned.push({ item, perMonth })
    else unplanned.push(item)
  }

  const committed = planned.reduce((sum, p) => sum + Math.min(p.perMonth, p.item.outstanding), 0)

  const plannedRows = planned.map(({ item, perMonth }) => {
    const months = Math.ceil(item.outstanding / perMonth)
    const clearDate = dateAfter(months)
    return {
      ...item,
      planned: true,
      perMonth,
      planPercent: Number(item.debt.planPercent) || null,
      monthsToClear: months,
      clearDate,
      lateBy: item.dueDate && clearDate > item.dueDate ? daysBetween(item.dueDate, clearDate) : 0,
    }
  })

  // Whatever is left over after keeping those promises goes to the rest, one at
  // a time, soonest-due and smallest first.
  const spare = Math.max(0, surplus - committed)
  let monthsElapsed = 0
  const unplannedRows = unplanned.map((item) => {
    // monthsToClear counts from today, not from when this debt's turn starts, so
    // it always agrees with clearDate and reads the way a person would say it.
    if (spare > 0) monthsElapsed += Math.ceil(item.outstanding / spare)
    const months = spare > 0 ? monthsElapsed : Infinity
    const clearDate = spare > 0 ? dateAfter(months) : null
    return {
      ...item,
      planned: false,
      perMonth: spare > 0 ? spare : null,
      planPercent: null,
      monthsToClear: months,
      clearDate,
      // Missing a due date isn't a miss; only a dated debt can be late.
      lateBy: item.dueDate && clearDate && clearDate > item.dueDate ? daysBetween(item.dueDate, clearDate) : 0,
    }
  })

  const order = [...plannedRows, ...unplannedRows].sort(sortDebts)
  const datedRows = order.filter((o) => o.clearDate)
  const everythingClears = order.every((o) => o.clearDate)
  const clearAllDate = everythingClears && datedRows.length
    ? datedRows.reduce((latest, o) => (o.clearDate > latest ? o.clearDate : latest), datedRows[0].clearDate)
    : null

  return {
    order,
    totalOutstanding,
    monthlySurplus: surplus,
    // What you've promised per month across every debt with a set pace.
    committed,
    // Promising more than you have doesn't make the money appear - say so.
    overcommitted: committed > surplus,
    shortBy: Math.max(0, committed - surplus),
    feasible: surplus > 0 || committed > 0,
    monthsToClearAll: everythingClears
      ? order.reduce((max, o) => Math.max(max, o.monthsToClear), 0)
      : Infinity,
    clearAllDate,
    clearsEverythingOnTime: order.every((o) => o.lateBy === 0),
    // What it would take to clear everything by the soonest due date.
    requiredMonthly: requiredMonthlyForDueDates(unplanned, ref),
  }
}

// The monthly amount needed to meet every dated debt by its due date.
function requiredMonthlyForDueDates(queue, ref) {
  let required = 0
  let cumulative = 0
  for (const item of queue) {
    cumulative += item.outstanding
    if (!item.dueDate) continue
    const months = Math.max(1, monthsUntil(ref, item.dueDate))
    required = Math.max(required, cumulative / months)
  }
  return required
}

function monthsUntil(from, to) {
  return (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth())
}

// ---------------------------------------------------------------- safe to spend

// What's genuinely free to spend before month end, once everything already
// promised is set aside: bills still to land, this month's debt repayment, and
// whatever is left of the savings goal.
export function safeToSpend({
  currency,
  accounts,
  transactions,
  recurring,
  debts,
  funds = [],
  budget,
  savingsTarget,
  regularCategoryIds = null,
  ref = new Date(),
}) {
  const balance = totalBalance(currency, accounts, transactions)
  const committed = committedOutflows(currency, recurring, ref)
  const month = summarize(currency, transactions, monthRange(0, ref))

  // Earmarked money is sitting in the balance but is not yours to spend.
  const earmarked = fundBalances(currency, funds, transactions).reserved

  // Measure the savings goal against income you can actually save out of.
  const monthEarned = regularIncome(currency, transactions, monthRange(0, ref), regularCategoryIds)
  const savedThisMonth = monthEarned - month.expense
  const goal = Number(savingsTarget) || 0
  const savingsRemaining = goal > 0 ? Math.max(0, goal - savedThisMonth) : 0

  // Money promised to people is not money you can spend. A pace you set yourself
  // counts first; for debts without one, fall back to what the agreed dates need.
  const plan = debtPlan(currency, debts, transactions, 0, ref)
  const debtDue = plan.committed + (plan.requiredMonthly || 0)

  const available =
    balance + committed.income - committed.expense - earmarked - savingsRemaining - debtDue
  const { end } = monthRange(0, ref)
  const daysLeft = Math.max(1, daysBetween(ref, end) + 1)

  // The budget, if set, is a second ceiling — never suggest spending past it.
  const limit = Number(budget) || 0
  const budgetRemaining = limit > 0 ? limit - month.expense : Infinity
  const amount = Math.min(available, budgetRemaining)

  return {
    amount,
    available,
    balance,
    committedExpense: committed.expense,
    committedIncome: committed.income,
    committedItems: committed.items,
    earmarked,
    savedThisMonth,
    savingsRemaining,
    debtDue,
    budgetRemaining: Number.isFinite(budgetRemaining) ? budgetRemaining : null,
    daysLeft,
    perDay: amount > 0 ? amount / daysLeft : 0,
    tight: amount <= 0,
    limitedBy: amount === budgetRemaining && budgetRemaining < available ? 'budget' : 'cash',
  }
}

// ---------------------------------------------------------------- forecast

// Projects the balance forward, applying recurring items on the days they fall.
// Flags the first date the balance would go negative.
export function cashflowForecast({
  currency,
  accounts,
  transactions,
  recurring,
  months = 6,
  ref = new Date(),
}) {
  const start = startOfDay(ref)
  const horizon = new Date(start.getFullYear(), start.getMonth() + months + 1, 0, 23, 59, 59, 999)

  const events = []
  for (const rule of recurring) {
    if (rule.currency !== currency || rule.active === false) continue
    const amount = Number(rule.amount) || 0
    for (const date of unpostedOccurrences(rule, start, horizon)) {
      events.push({ date, delta: rule.kind === 'income' ? amount : -amount, rule })
    }
  }
  events.sort((a, b) => a.date - b.date)

  let balance = totalBalance(currency, accounts, transactions)
  const points = [{ date: new Date(start), label: 'Now', balance }]
  let lowest = { date: new Date(start), balance }
  let firstNegative = null
  let cursor = 0

  for (let m = 0; m < months; m++) {
    const monthEnd = new Date(start.getFullYear(), start.getMonth() + m + 1, 0, 23, 59, 59, 999)
    while (cursor < events.length && events[cursor].date <= monthEnd) {
      balance += events[cursor].delta
      if (balance < lowest.balance) lowest = { date: events[cursor].date, balance }
      if (balance < 0 && !firstNegative) firstNegative = { date: events[cursor].date, balance }
      cursor += 1
    }
    points.push({
      date: monthEnd,
      label: monthEnd.toLocaleDateString(undefined, { month: 'short' }),
      balance,
    })
  }

  return {
    points,
    endBalance: balance,
    lowest,
    firstNegative,
    goesNegative: Boolean(firstNegative),
    monthlyNet: recurring
      .filter((r) => r.currency === currency && r.active !== false)
      .reduce((s, r) => s + (r.kind === 'income' ? monthlyEquivalent(r) : -monthlyEquivalent(r)), 0),
  }
}

// ---------------------------------------------------------------- anomalies

function median(values) {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

// Categories spending materially more this month than their own recent norm.
// Compared against each category's own median, so a naturally large category
// like rent doesn't read as an anomaly just for being large.
export function spendingAnomalies(
  currency,
  transactions,
  categories,
  { lookback = 3, threshold = 1.4, ref = new Date() } = {},
) {
  const current = new Map(
    expenseByCategory(currency, transactions, categories, monthRange(0, ref)).map((row) => [
      row.name,
      row.value,
    ]),
  )

  const history = new Map()
  for (let i = 1; i <= lookback; i++) {
    for (const row of expenseByCategory(currency, transactions, categories, monthRange(-i, ref))) {
      if (!history.has(row.name)) history.set(row.name, [])
      history.get(row.name).push(row.value)
    }
  }

  const out = []
  for (const [name, value] of current) {
    const past = history.get(name) || []
    // Needs at least two prior months, or one unusual month reads as the norm.
    if (past.length < 2) continue
    const norm = median(past)
    if (norm <= 0) continue
    const ratio = value / norm
    if (ratio < threshold) continue
    out.push({
      name,
      value,
      normal: norm,
      ratio,
      excess: value - norm,
      pct: Math.round((ratio - 1) * 100),
    })
  }
  return out.sort((a, b) => b.excess - a.excess)
}

// ---------------------------------------------------------------- context

// One compact, factual snapshot of the finances — the AI's only source of truth.
// Every money figure carries a pre-formatted `display` string so the model can
// quote it verbatim instead of formatting (or miscalculating) it itself.
export function buildCoachContext({
  currency,
  accounts,
  categories,
  transactions,
  recurring = [],
  debts = [],
  funds = [],
  goals = [],
  settings = {},
  includeNotes = false,
  ref = new Date(),
}) {
  const money = (value) => ({ amount: Math.round(value), display: formatMoney(value, currency) })

  const budget = Number(settings.budgets?.[currency]) || 0
  const savingsTarget = Number(settings.savingsTargets?.[currency]) || 0
  const regularCategoryIds = regularIncomeIds(settings)
  const month = summarize(currency, transactions, monthRange(0, ref))
  const previous = summarize(currency, transactions, monthRange(-1, ref))

  const debtInfo = debtSummary(currency, debts, transactions, ref)
  const sts = safeToSpend({
    currency, accounts, transactions, recurring, debts, funds,
    budget, savingsTarget, regularCategoryIds, ref,
  })
  const potNow = savingsBalance(currency, transactions, regularCategoryIds)
  const monthSaving = savingsThisMonth(currency, transactions, regularCategoryIds, ref)
  const gPlan = goalPlan(currency, goals, transactions, regularCategoryIds, ref)
  const fundInfo = fundBalances(currency, funds, transactions)
  const plan = debtPlan(currency, debts, transactions, Math.max(0, sts.available), ref)
  const forecast = cashflowForecast({ currency, accounts, transactions, recurring, months: 6, ref })
  const anomalies = spendingAnomalies(currency, transactions, categories, { ref })
  const topCategories = expenseByCategory(currency, transactions, categories, monthRange(0, ref))

  return {
    generatedAt: ref.toISOString(),
    currency,
    today: ref.toLocaleDateString(undefined, { dateStyle: 'full' }),
    daysLeftInMonth: sts.daysLeft,

    balance: money(sts.balance),
    thisMonth: {
      income: money(month.income),
      expense: money(month.expense),
      net: money(month.net),
    },
    lastMonth: {
      income: money(previous.income),
      expense: money(previous.expense),
      net: money(previous.net),
    },

    budget: budget > 0
      ? { limit: money(budget), spent: money(month.expense), remaining: money(budget - month.expense) }
      : null,
    savingsGoal: savingsTarget > 0
      ? { target: money(savingsTarget), saved: money(month.net), remaining: money(sts.savingsRemaining) }
      : null,

    safeToSpend: {
      total: money(sts.amount),
      perDay: money(sts.perDay),
      limitedBy: sts.limitedBy,
      tight: sts.tight,
      setAside: {
        upcomingBills: money(sts.committedExpense),
        expectedIncome: money(sts.committedIncome),
        earmarkedForAPurpose: money(sts.earmarked),
        savingsGoal: money(sts.savingsRemaining),
        debtRepayment: money(sts.debtDue),
      },
    },

    savings: {
      // A running pot: months lived under the allowance add to it, months of
      // overspending take from it.
      potBalance: money(potNow),
      thisMonth: money(monthSaving.net),
      overspendingThisMonth: monthSaving.overspending,
      overspentBy: money(monthSaving.overspentBy),
      typicalPerMonth: money(gPlan.perMonth),
      note: 'Savings counts only regular income (allowance and salary), never earmarked or borrowed money.',
    },

    savingsGoals: gPlan.order.length
      ? {
          savedSoFar: money(gPlan.pot).display,
          savingPerMonth: money(gPlan.perMonth).display,
          noProgressBeingMade: gPlan.stalled,
          goals: gPlan.order.map((g, i) => ({
            position: i + 1,
            name: g.name,
            target: money(g.target).display,
            savedTowardIt: money(g.saved).display,
            stillNeeded: money(g.shortfall).display,
            percentComplete: `${g.pct}%`,
            reached: g.reached,
            expectedBy: g.reachDate
              ? g.reachDate.toLocaleDateString(undefined, { dateStyle: 'medium' })
              : g.reached ? 'already reached' : 'no date - nothing is being saved right now',
            deadline: g.deadline
              ? g.deadline.toLocaleDateString(undefined, { dateStyle: 'medium' })
              : 'no deadline',
            willMissDeadline: g.late,
          })),
        }
      : null,

    earmarkedFunds: fundInfo.items.length
      ? fundInfo.items.map((f) => ({
          name: f.name,
          arrived: money(f.received).display,
          spent: money(f.spent).display,
          stillHeld: money(f.remaining).display,
          overspent: f.overspent,
        }))
      : null,

    topExpenseCategories: topCategories.slice(0, 6).map((c) => ({
      name: c.name,
      ...money(c.value),
      shareOfSpending: month.expense > 0 ? `${Math.round((c.value / month.expense) * 100)}%` : '0%',
    })),

    unusualSpending: anomalies.slice(0, 3).map((a) => ({
      name: a.name,
      ...money(a.value),
      usual: money(a.normal).display,
      higherBy: `${a.pct}%`,
    })),

    debts: {
      youOwe: money(debtInfo.totalOwe),
      owedToYou: money(debtInfo.totalOwed),
      overdueCount: debtInfo.overdue.length,
      open: debtInfo.open.map((d) => ({
        person: d.person,
        direction: d.direction === 'owe' ? 'you owe them' : 'they owe you',
        outstanding: money(d.outstanding).display,
        originalAmount: money(d.gross).display,
        repaidSoFar: money(d.repaid).display,
        percentCleared: `${d.pct}%`,
        dueDate: d.dueDate ? d.dueDate.toLocaleDateString(undefined, { dateStyle: 'medium' }) : 'no due date',
        overdue: d.overdue,
      })),
    },

    debtPayoffPlan: plan.order.length
      ? {
          affordablePerMonth: money(plan.monthlySurplus).display,
          neededPerMonthToMeetDueDates: money(plan.requiredMonthly).display,
          everythingClearsOnTime: plan.clearsEverythingOnTime,
          clearAllBy: plan.clearAllDate
            ? plan.clearAllDate.toLocaleDateString(undefined, { dateStyle: 'medium' })
            : 'not achievable at the current surplus',
          order: plan.order.map((o, i) => ({
            position: i + 1,
            person: o.person,
            outstanding: money(o.outstanding).display,
            monthsToClear: Number.isFinite(o.monthsToClear) ? o.monthsToClear : null,
            clearsBy: o.clearDate
              ? o.clearDate.toLocaleDateString(undefined, { dateStyle: 'medium' })
              : 'not achievable at the current surplus',
            lateByDays: o.lateBy,
          })),
        }
      : null,

    upcomingBills: sts.committedItems.map((i) => ({
      name: i.rule.name,
      kind: i.kind,
      ...money(i.amount),
      date: i.date.toLocaleDateString(undefined, { dateStyle: 'medium' }),
    })),

    forecast: {
      horizonMonths: 6,
      balanceIn6Months: money(forecast.endBalance),
      recurringNetPerMonth: money(forecast.monthlyNet),
      goesNegative: forecast.goesNegative,
      firstNegativeDate: forecast.firstNegative
        ? forecast.firstNegative.date.toLocaleDateString(undefined, { dateStyle: 'medium' })
        : null,
      lowestPoint: money(forecast.lowest.balance).display,
    },

    recentTransactions: transactions
      .filter((t) => t.currency === currency)
      .slice(0, 15)
      .map((t) => {
        const category = categories.find((c) => c.id === t.categoryId)
        return {
          type: t.type,
          ...money(Number(t.amount) || 0),
          category: category?.name || null,
          date: txDate(t).toLocaleDateString(undefined, { dateStyle: 'medium' }),
          isDebtMovement: Boolean(t.debtId),
          // Notes are personal free text; withheld unless explicitly opted in.
          ...(includeNotes && t.note ? { note: t.note } : {}),
        }
      }),
  }
}

// ---------------------------------------------------------------- advice

// The full tip feed: the existing reactive tips from advice.js plus the
// forward-looking ones only the coach engine can produce. Composed here, rather
// than inside advice.js, so the dependency runs one way — coach imports advice.
export function moneyAdvice({
  currency,
  accounts,
  categories,
  transactions,
  recurring = [],
  debts = [],
  funds = [],
  goals = [],
  settings = {},
  ref = new Date(),
}) {
  const budget = Number(settings.budgets?.[currency]) || 0
  const savingsTarget = Number(settings.savingsTargets?.[currency]) || 0
  const categoryBudgets = settings.categoryBudgets?.[currency]
  const regularCategoryIds = regularIncomeIds(settings)
  const cash = (value) => formatMoney(value, currency)

  const urgent = []
  const later = []

  const debtInfo = debtSummary(currency, debts, transactions, ref)
  const sts = safeToSpend({
    currency, accounts, transactions, recurring, debts, funds,
    budget, savingsTarget, regularCategoryIds, ref,
  })
  const month = savingsThisMonth(currency, transactions, regularCategoryIds, ref)
  const pot = savingsBalance(currency, transactions, regularCategoryIds)
  const gPlan = goalPlan(currency, goals, transactions, regularCategoryIds, ref)
  const fundInfo = fundBalances(currency, funds, transactions)

  // Overspending your allowance isn't a missed target - it takes from the pot.
  if (month.overspending) {
    urgent.push({
      tone: 'warn',
      icon: '📉',
      text:
        pot >= 0
          ? `You've spent ${cash(month.overspentBy)} more than you earned this month, so it's coming out of your savings — down to ${cash(pot)}.`
          : `You've spent ${cash(month.overspentBy)} more than you earned this month, and savings are already ${cash(-pot)} in the red.`,
    })
  }

  for (const fund of fundInfo.items.filter((f) => f.overspent)) {
    urgent.push({
      tone: 'warn',
      icon: '🎓',
      text: `You've spent ${cash(-fund.remaining)} more on ${fund.name} than arrived for it, so the difference came out of your own money.`,
    })
  }
  const plan = debtPlan(currency, debts, transactions, Math.max(0, sts.available), ref)
  const forecast = cashflowForecast({ currency, accounts, transactions, recurring, months: 6, ref })

  // An overdue promise to a person outranks every budget concern.
  for (const item of debtInfo.overdue.slice(0, 2)) {
    urgent.push({
      tone: 'warn',
      icon: '⏰',
      text:
        item.direction === 'owe'
          ? `You're past the date you agreed with ${item.person} — ${cash(item.outstanding)} still outstanding. Even a part payment keeps the trust intact.`
          : `${item.person} is past the date they agreed to repay you ${cash(item.outstanding)}. Worth a friendly reminder.`,
    })
  }

  if (forecast.goesNegative) {
    urgent.push({
      tone: 'warn',
      icon: '📉',
      text: `On your current bills, your balance runs out around ${forecast.firstNegative.date.toLocaleDateString(undefined, { dateStyle: 'medium' })}. Cut a recurring cost or bring income forward before then.`,
    })
  }

  if (sts.tight) {
    urgent.push({
      tone: 'warn',
      icon: '🧊',
      text: `Everything you have is already committed to bills, debt and savings this month. Hold off on new spending until income lands.`,
    })
  } else if (sts.perDay > 0) {
    later.push({
      tone: 'info',
      icon: '🗓️',
      text: `You can spend about ${cash(sts.perDay)}/day for the ${sts.daysLeft} days left and still cover bills, debt and your savings goal.`,
    })
  }

  // The concrete answer to "what do I do about this debt?"
  if (plan.order.length) {
    const first = plan.order[0]
    if (plan.feasible && first.clearDate) {
      later.push({
        tone: 'info',
        icon: '🎯',
        text: `Put ${cash(plan.monthlySurplus)}/month toward ${first.person} first and that debt clears by ${first.clearDate.toLocaleDateString(undefined, { dateStyle: 'medium' })}${plan.order.length > 1 ? `, with everything paid off by ${plan.clearAllDate.toLocaleDateString(undefined, { dateStyle: 'medium' })}` : ''}.`,
      })
    } else {
      later.push({
        tone: 'warn',
        icon: '🧮',
        text: `You owe ${cash(plan.totalOutstanding)} but have nothing spare this month. Freeing up ${cash(plan.requiredMonthly || plan.totalOutstanding / 6)}/month would clear it.`,
      })
    }
    if (!plan.clearsEverythingOnTime && plan.requiredMonthly > plan.monthlySurplus) {
      later.push({
        tone: 'warn',
        icon: '📌',
        text: `To meet every agreed date you'd need ${cash(plan.requiredMonthly)}/month, but only ${cash(plan.monthlySurplus)} is spare. Consider agreeing a later date now rather than missing one.`,
      })
    }
  } else if (debts.some((d) => d.currency === currency)) {
    later.push({ tone: 'good', icon: '🎊', text: `You owe nobody in ${currency} right now. Worth protecting.` })
  }

  // Savings goals: how far, and when.
  if (gPlan.order.length) {
    const next = gPlan.next
    if (!next) {
      later.push({
        tone: 'good',
        icon: '🏅',
        text: `Every savings goal in ${currency} is funded — ${cash(gPlan.pot)} saved. Worth setting a new one.`,
      })
    } else if (next.reachDate) {
      later.push({
        tone: 'info',
        icon: '🎯',
        text: `${next.name}: ${cash(next.saved)} of ${cash(next.target)} (${next.pct}%). At ${cash(gPlan.perMonth)} a month you reach it around ${next.reachDate.toLocaleDateString(undefined, { dateStyle: 'medium' })}.`,
      })
      if (next.late) {
        later.push({
          tone: 'warn',
          icon: '⌛',
          text: `${next.name} is due ${next.deadline.toLocaleDateString(undefined, { dateStyle: 'medium' })} but won't be funded by then. You'd need about ${cash(Math.ceil(next.shortfall / Math.max(1, monthsUntil(ref, next.deadline))))} a month.`,
        })
      }
    } else {
      later.push({
        tone: 'warn',
        icon: '🧭',
        text: `${next.name} needs ${cash(next.shortfall)} more, but you aren't putting anything aside right now — so there's no date to give you yet.`,
      })
    }
  }

  if (fundInfo.reserved > 0) {
    later.push({
      tone: 'info',
      icon: '🔒',
      text: `${cash(fundInfo.reserved)} is set aside for ${fundInfo.items.filter((f) => f.remaining > 0).map((f) => f.name).join(', ')} — it's in your balance but not yours to spend.`,
    })
  }

  for (const item of spendingAnomalies(currency, transactions, categories, { ref }).slice(0, 2)) {
    later.push({
      tone: 'warn',
      icon: '📊',
      text: `${item.name} is ${item.pct}% above your usual ${cash(item.normal)} — ${cash(item.value)} so far. Going back to normal frees ${cash(item.excess)}.`,
    })
  }

  if (debtInfo.totalOwed > 0) {
    later.push({
      tone: 'info',
      icon: '🫱',
      text: `${cash(debtInfo.totalOwed)} is owed to you. Collecting it would cover ${debtInfo.totalOwe > 0 ? `${Math.round((debtInfo.totalOwed / debtInfo.totalOwe) * 100)}% of what you owe others` : 'a good chunk of next month'}.`,
    })
  }

  const reactive = generateAdvice({
    currency, transactions, categories, budget, savingsTarget, categoryBudgets,
    regularCategoryIds, ref,
  })

  return [...urgent, ...reactive, ...later]
}

// ---------------------------------------------------------------- funds

// Money that arrived earmarked for a purpose and hasn't left yet. Balance is
// derived from tagged transactions, the same way debts are.
export function fundBalances(currency, funds, transactions) {
  const byFund = new Map()
  for (const tx of transactions) {
    if (!tx.fundId) continue
    if (!byFund.has(tx.fundId)) byFund.set(tx.fundId, [])
    byFund.get(tx.fundId).push(tx)
  }

  const items = funds
    .filter((f) => f.currency === currency)
    .map((fund) => {
      let received = 0
      let spent = 0
      for (const tx of byFund.get(fund.id) || []) {
        const amount = Number(tx.amount) || 0
        if (tx.type === 'income') received += amount
        else spent += amount
      }
      const remaining = received - spent
      return {
        fund,
        name: fund.name,
        received,
        spent,
        // Can go negative if more was spent against the purpose than arrived for
        // it - worth surfacing rather than hiding, since the overspend came out
        // of the user's own money.
        remaining,
        overspent: remaining < 0,
        pct: received > 0 ? Math.round((spent / received) * 100) : 0,
      }
    })

  const reserved = items.reduce((sum, i) => sum + Math.max(0, i.remaining), 0)
  const overspent = items.reduce((sum, i) => sum + Math.min(0, i.remaining), 0)
  return { items, reserved, overspent, total: reserved + overspent }
}

// Which income categories count as regular income. Undefined in settings means
// "all of them", which is how the app behaved before this setting existed.
export function regularIncomeIds(settings) {
  const list = settings?.regularIncomeCategories
  return Array.isArray(list) ? new Set(list) : null
}

// ---------------------------------------------------------------- savings pot

// Savings as an accumulating pot rather than a per-month figure: every month you
// live under your allowance and salary adds to it, and every month you overspend
// takes from it. That is what makes an overspend actually cost something.
//
// Summing the monthly nets is the same as one all-time subtraction, so this is
// deliberately not a loop over months.
export function savingsBalance(currency, transactions, regularCategoryIds = null) {
  const earned = regularIncome(currency, transactions, null, regularCategoryIds)
  const { expense } = summarize(currency, transactions, null)
  return earned - expense
}

// This month's contribution to the pot, and whether it is taking rather than adding.
export function savingsThisMonth(currency, transactions, regularCategoryIds = null, ref = new Date()) {
  const range = monthRange(0, ref)
  const earned = regularIncome(currency, transactions, range, regularCategoryIds)
  const { expense } = summarize(currency, transactions, range)
  const net = earned - expense
  return {
    earned,
    expense,
    net,
    // Spending past your allowance doesn't just miss a target - it eats the pot.
    overspending: net < 0,
    overspentBy: net < 0 ? -net : 0,
  }
}

// What a typical month adds, used to project when a goal is reached. Looks at
// complete past months only; the current month is half-finished and would drag
// every projection down.
export function averageMonthlySaving(
  currency,
  transactions,
  regularCategoryIds = null,
  months = 3,
  ref = new Date(),
) {
  let total = 0
  let counted = 0
  for (let i = 1; i <= months; i++) {
    const range = monthRange(-i, ref)
    const earned = regularIncome(currency, transactions, range, regularCategoryIds)
    const { expense } = summarize(currency, transactions, range)
    if (earned === 0 && expense === 0) continue // no data that month, not a zero month
    total += earned - expense
    counted += 1
  }
  if (counted > 0) return total / counted
  // No history yet - fall back to how this month is going.
  return savingsThisMonth(currency, transactions, regularCategoryIds, ref).net
}

// ---------------------------------------------------------------- savings goals

// Soonest deadline first (dated before undated), then smallest target - the same
// ordering logic as debts, and for the same reason: a date you committed to
// outranks convenience, and a small goal finished is worth more than three
// half-finished ones.
function sortGoals(a, b) {
  if (a.deadline && b.deadline) {
    if (a.deadline.getTime() !== b.deadline.getTime()) return a.deadline - b.deadline
  } else if (a.deadline || b.deadline) {
    return a.deadline ? -1 : 1
  }
  return a.target - b.target
}

// Fills your savings goals from the pot in priority order, and projects when each
// is reached at your recent saving rate. One pot funds them in sequence rather
// than all at once, so a full pot doesn't claim every goal is simultaneously met.
export function goalPlan(currency, goals, transactions, regularCategoryIds = null, ref = new Date()) {
  const pot = savingsBalance(currency, transactions, regularCategoryIds)
  const perMonth = averageMonthlySaving(currency, transactions, regularCategoryIds, 3, ref)

  const ranked = goals
    .filter((g) => g.currency === currency && !g.archivedAt)
    .map((goal) => ({
      goal,
      name: goal.name,
      target: Number(goal.target) || 0,
      deadline: asDate(goal.deadline),
    }))
    .sort(sortGoals)

  let unallocated = Math.max(0, pot)
  let monthsElapsed = 0

  const order = ranked.map((entry) => {
    const saved = Math.min(unallocated, entry.target)
    unallocated -= saved
    const shortfall = Math.max(0, entry.target - saved)
    const reached = shortfall === 0 && entry.target > 0

    let monthsToGo = null
    let reachDate = null
    if (!reached && shortfall > 0 && perMonth > 0) {
      monthsElapsed += Math.ceil(shortfall / perMonth)
      monthsToGo = monthsElapsed
      reachDate = new Date(ref.getFullYear(), ref.getMonth() + monthsToGo, ref.getDate())
    }

    return {
      ...entry,
      saved,
      shortfall,
      reached,
      pct: entry.target > 0 ? Math.min(999, Math.round((saved / entry.target) * 100)) : 0,
      monthsToGo,
      reachDate,
      // Only a dated goal can be late.
      late: Boolean(entry.deadline) && !reached && (!reachDate || reachDate > entry.deadline),
    }
  })

  const totalTarget = order.reduce((s, g) => s + g.target, 0)
  return {
    order,
    pot,
    perMonth,
    unallocated,
    totalTarget,
    remaining: Math.max(0, totalTarget - Math.max(0, pot)),
    reachedCount: order.filter((g) => g.reached).length,
    // Nothing is reachable if you aren't putting anything aside.
    stalled: perMonth <= 0 && order.some((g) => !g.reached),
    next: order.find((g) => !g.reached) || null,
  }
}

// ---------------------------------------------------------------- quick entry

// The same few purchases account for most days: the same coffee, the same
// commute, the same lunch. Surfacing them as one-tap repeats removes the form
// entirely for the transactions people log most often — which matters, because a
// tracker with stale data gives confidently wrong advice.
//
// Purely local: no AI, no network, instant, and works offline.
export function frequentTransactions(
  currency,
  transactions,
  { limit = 6, lookbackDays = 90, minCount = 2, ref = new Date() } = {},
) {
  const cutoff = new Date(ref)
  cutoff.setDate(cutoff.getDate() - lookbackDays)

  const groups = new Map()
  for (const tx of transactions) {
    if (tx.type !== 'expense' && tx.type !== 'income') continue
    if (tx.currency !== currency) continue
    // Never offer to repeat a debt repayment or earmarked spend — those belong to
    // a specific obligation, not a habit.
    if (isPassThrough(tx)) continue
    if (!tx.categoryId || !tx.accountId) continue

    const date = txDate(tx)
    if (date < cutoff) continue

    const amount = Number(tx.amount) || 0
    if (amount <= 0) continue

    const key = `${tx.type}|${tx.categoryId}|${tx.accountId}|${amount}`
    const existing = groups.get(key)
    if (existing) {
      existing.count += 1
      if (date > existing.lastUsed) existing.lastUsed = date
    } else {
      groups.set(key, {
        key,
        type: tx.type,
        categoryId: tx.categoryId,
        accountId: tx.accountId,
        amount,
        note: tx.note || '',
        count: 1,
        lastUsed: date,
      })
    }
  }

  return [...groups.values()]
    .filter((g) => g.count >= minCount) // a one-off isn't a habit
    .sort((a, b) => b.count - a.count || b.lastUsed - a.lastUsed)
    .slice(0, limit)
}

// ---------------------------------------------------------------- currency

// Anyone holding more than one currency needs them related to each other - what
// they are worth in total, or whether earnings in one cover a debt in another.
//
// Deliberately no exchange-rate API: you already record a rate every time you
// actually exchange money, and your own rate is the one you really got, fees
// included. It also means this works offline and needs no key. A manual override
// in Settings wins when set.
export function fxRate(from, to, transactions = [], settings = {}) {
  if (from === to) return { rate: 1, source: 'same', date: null, from, to }

  const manual = Number(settings.fxRates?.[`${from}_${to}`])
  if (manual > 0) return { rate: manual, source: 'manual', date: null, from, to }

  const reverseManual = Number(settings.fxRates?.[`${to}_${from}`])
  if (reverseManual > 0) {
    return { rate: 1 / reverseManual, source: 'manual', date: null, from, to }
  }

  // Otherwise the most recent exchange you actually made, in either direction.
  let best = null
  for (const tx of transactions) {
    if (tx.type !== 'exchange') continue
    const fromAmount = Number(tx.fromAmount) || 0
    const toAmount = Number(tx.toAmount) || 0
    if (fromAmount <= 0 || toAmount <= 0) continue

    let rate = null
    if (tx.fromCurrency === from && tx.toCurrency === to) rate = toAmount / fromAmount
    else if (tx.fromCurrency === to && tx.toCurrency === from) rate = fromAmount / toAmount
    if (!rate) continue

    const date = txDate(tx)
    if (!best || date > best.date) best = { rate, date }
  }

  if (best) return { rate: best.rate, source: 'history', date: best.date, from, to }
  return { rate: null, source: null, date: null, from, to }
}

// Converts, or returns null when there is no rate to convert with. Never guesses -
// a made-up rate presented as a total is worse than no total.
export function convert(amount, from, to, transactions = [], settings = {}) {
  const { rate } = fxRate(from, to, transactions, settings)
  if (rate === null) return null
  return (Number(amount) || 0) * rate
}

// Everything you hold, in one currency. `parts` keeps the per-currency figures so
// the UI can show the real balances alongside the converted total.
export function netWorth(displayCurrency, accounts, transactions, settings = {}) {
  const currencies = [...new Set(accounts.map((a) => a.currency))]
  const parts = currencies.map((code) => {
    const balance = totalBalance(code, accounts, transactions)
    const info = fxRate(code, displayCurrency, transactions, settings)
    return {
      currency: code,
      balance,
      rate: info.rate,
      rateSource: info.source,
      rateDate: info.date,
      converted: info.rate === null ? null : balance * info.rate,
    }
  })

  const convertible = parts.filter((p) => p.converted !== null)
  const missing = parts.filter((p) => p.converted === null)
  const rateDates = convertible.map((p) => p.rateDate).filter(Boolean)

  return {
    displayCurrency,
    parts,
    total: convertible.reduce((sum, p) => sum + p.converted, 0),
    // Say so rather than quietly under-reporting a total.
    complete: missing.length === 0,
    missing: missing.map((p) => p.currency),
    // The oldest rate in play is the honest one to date the total by.
    asOf: rateDates.length ? new Date(Math.min(...rateDates.map((d) => d.getTime()))) : null,
    usesManualRate: convertible.some((p) => p.rateSource === 'manual'),
  }
}

// Total owed and owed-to-you across every currency, in one display currency.
export function debtAcrossCurrencies(displayCurrency, debts, transactions, settings = {}) {
  const currencies = [...new Set(debts.map((d) => d.currency))]
  let owe = 0
  let owed = 0
  let complete = true

  for (const code of currencies) {
    const summary = debtSummary(code, debts, transactions)
    const { rate } = fxRate(code, displayCurrency, transactions, settings)
    if (rate === null) {
      if (summary.totalOwe > 0 || summary.totalOwed > 0) complete = false
      continue
    }
    owe += summary.totalOwe * rate
    owed += summary.totalOwed * rate
  }

  return { displayCurrency, owe, owed, net: owed - owe, complete }
}
