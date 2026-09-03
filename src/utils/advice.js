import { formatMoney } from './currency'
import { expenseByCategory, isPassThrough, regularIncome, summarize, txDate } from './finance'
import { inRange } from './dates'

// Calendar-month range, `offset` months from the reference date (0 = current).
export function monthRange(offset = 0, ref = new Date()) {
  const y = ref.getFullYear()
  const m = ref.getMonth() + offset
  return {
    start: new Date(y, m, 1, 0, 0, 0, 0),
    end: new Date(y, m + 1, 0, 23, 59, 59, 999),
  }
}

// Budget + spending status for the current calendar month.
export function budgetStatus(currency, transactions, budget, ref = new Date()) {
  const range = monthRange(0, ref)
  const { income, expense } = summarize(currency, transactions, range)
  const limit = Number(budget) || 0
  const hasBudget = limit > 0
  const remaining = limit - expense
  const pct = hasBudget ? Math.round((expense / limit) * 100) : 0

  const dayOfMonth = ref.getDate()
  const daysInMonth = new Date(ref.getFullYear(), ref.getMonth() + 1, 0).getDate()
  const projected = dayOfMonth > 0 ? (expense / dayOfMonth) * daysInMonth : expense

  let level = 'none' // none | ok | near | over
  if (hasBudget) {
    if (expense > limit) level = 'over'
    else if (pct >= 80) level = 'near'
    else level = 'ok'
  }

  return {
    range,
    income,
    expense,
    net: income - expense,
    limit,
    hasBudget,
    remaining,
    pct: Math.min(pct, 999),
    projected,
    daysInMonth,
    dayOfMonth,
    level,
  }
}

// Net saved this month vs the savings target.
// `regularCategoryIds` limits which income counts as savable - your allowance and
// salary, not a one-off gift. Pass null (the default) and all income counts, which
// is how this behaved before the setting existed.
export function savingsProgress(
  currency,
  transactions,
  target,
  ref = new Date(),
  regularCategoryIds = null,
) {
  const range = monthRange(0, ref)
  const { expense } = summarize(currency, transactions, range)
  const net = regularIncome(currency, transactions, range, regularCategoryIds) - expense
  const goal = Number(target) || 0
  const pct = goal > 0 ? Math.round((Math.max(net, 0) / goal) * 100) : 0
  return { net, goal, hasGoal: goal > 0, pct: Math.min(pct, 999) }
}

// Per-category spend vs its budget for the current month (active currency).
// `categoryBudgets` is a map of { [categoryId]: amount }.
export function categoryBudgetStatus(currency, transactions, categories, categoryBudgets, ref = new Date()) {
  const range = monthRange(0, ref)
  const spentById = new Map()
  for (const tx of transactions) {
    if (tx.type !== 'expense' || tx.currency !== currency) continue
    if (isPassThrough(tx)) continue
    if (!inRange(txDate(tx), range)) continue
    spentById.set(tx.categoryId, (spentById.get(tx.categoryId) || 0) + (Number(tx.amount) || 0))
  }
  return categories
    .filter((c) => c.kind === 'expense' && Number(categoryBudgets?.[c.id]) > 0)
    .map((c) => {
      const budget = Number(categoryBudgets[c.id])
      const spent = spentById.get(c.id) || 0
      const pct = Math.round((spent / budget) * 100)
      return {
        category: c,
        budget,
        spent,
        pct: Math.min(pct, 999),
        over: spent > budget,
        near: spent <= budget && pct >= 80,
        color: c.color,
      }
    })
    .sort((a, b) => b.pct - a.pct)
}

// Produces a prioritized list of actionable money tips based on the data.
// Each tip: { tone: 'warn'|'good'|'info', icon, text }.
export function generateAdvice({
  currency,
  transactions,
  categories,
  budget,
  savingsTarget,
  categoryBudgets,
  regularCategoryIds = null,
  ref = new Date(),
}) {
  const tips = []
  const cur = monthRange(0, ref)
  const prev = monthRange(-1, ref)
  const curSum = summarize(currency, transactions, cur)
  // Savings is measured against income you can actually save out of.
  const savedThisMonth =
    regularIncome(currency, transactions, cur, regularCategoryIds) - curSum.expense
  const prevSum = summarize(currency, transactions, prev)
  const bs = budgetStatus(currency, transactions, budget, ref)
  const cats = expenseByCategory(currency, transactions, categories, cur)
  const totalExp = curSum.expense

  // 1) Budget status
  if (bs.hasBudget) {
    if (bs.level === 'over') {
      tips.push({
        tone: 'warn',
        icon: '🚨',
        text: `You're over budget by ${formatMoney(bs.expense - bs.limit, currency)} this month. Pause non-essential spending to recover.`,
      })
    } else if (bs.level === 'near') {
      tips.push({
        tone: 'warn',
        icon: '⚠️',
        text: `You've used ${bs.pct}% of your budget — only ${formatMoney(bs.remaining, currency)} left for the rest of the month.`,
      })
    } else {
      tips.push({
        tone: 'good',
        icon: '✅',
        text: `On track: ${formatMoney(bs.remaining, currency)} (${Math.max(0, 100 - bs.pct)}%) of your budget is still available.`,
      })
    }
    // Pace projection
    if (bs.level !== 'over' && totalExp > 0 && bs.projected > bs.limit * 1.02) {
      tips.push({
        tone: 'warn',
        icon: '📈',
        text: `At your current pace you'll spend about ${formatMoney(bs.projected, currency)} by month-end — over your ${formatMoney(bs.limit, currency)} budget. Ease off to stay under.`,
      })
    }
  } else {
    tips.push({
      tone: 'info',
      icon: '🎯',
      text: `Set a monthly budget in Settings to unlock overspend warnings and saving tips.`,
    })
  }

  // 2) Biggest expense category
  if (cats.length && totalExp > 0) {
    const top = cats[0]
    const share = Math.round((top.value / totalExp) * 100)
    if (share >= 30) {
      tips.push({
        tone: 'info',
        icon: '🔍',
        text: `${top.name} is your biggest expense at ${share}% (${formatMoney(top.value, currency)}). Trimming it 10% saves ${formatMoney(top.value * 0.1, currency)}/month.`,
      })
    }
  }

  // 3) Month-over-month trend
  if (prevSum.expense > 0) {
    const diff = curSum.expense - prevSum.expense
    const pct = Math.round((diff / prevSum.expense) * 100)
    if (pct >= 15) {
      tips.push({
        tone: 'warn',
        icon: '🔺',
        text: `Spending is up ${pct}% vs last month (${formatMoney(curSum.expense, currency)} vs ${formatMoney(prevSum.expense, currency)}).`,
      })
    } else if (pct <= -10) {
      tips.push({
        tone: 'good',
        icon: '🎉',
        text: `Nice — spending is down ${Math.abs(pct)}% vs last month. Keep the momentum!`,
      })
    }
  }

  // 4) Savings goal
  const goal = Number(savingsTarget) || 0
  if (goal > 0) {
    if (savedThisMonth >= goal) {
      tips.push({
        tone: 'good',
        icon: '🏆',
        text: `You hit your savings goal — saved ${formatMoney(savedThisMonth, currency)} of ${formatMoney(goal, currency)} this month!`,
      })
    } else {
      const gap = goal - savedThisMonth
      const tail = cats.length ? ` Cutting ${cats[0].name} would help close the gap.` : ''
      tips.push({
        tone: 'info',
        icon: '🐷',
        text: `Saved ${formatMoney(Math.max(savedThisMonth, 0), currency)} of your ${formatMoney(goal, currency)} goal — ${formatMoney(gap, currency)} to go.${tail}`,
      })
    }
  }

  // 5) Per-category budgets exceeded
  const catStatus = categoryBudgetStatus(currency, transactions, categories, categoryBudgets, ref)
  const overCat = catStatus.find((c) => c.over)
  if (overCat) {
    tips.push({
      tone: 'warn',
      icon: '🧾',
      text: `${overCat.category.emoji} ${overCat.category.name} is over its ${formatMoney(overCat.budget, currency)} budget — spent ${formatMoney(overCat.spent, currency)} (${overCat.pct}%).`,
    })
  }

  // 6) Fallback
  if (!tips.length) {
    tips.push({
      tone: 'info',
      icon: '💡',
      text: `Add a few transactions and set a budget to get personalized saving tips.`,
    })
  }

  return tips
}
