import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useData } from '../context/DataContext'
import CurrencyToggle from '../components/CurrencyToggle'
import PeriodSelector from '../components/PeriodSelector'
import TransactionList from '../components/TransactionList'
import { formatCompact, formatMoney } from '../utils/currency'
import { periodBuckets, periodLabel, periodRange } from '../utils/dates'
import { summarize, totalBalance, trendData } from '../utils/finance'
import { budgetStatus, generateAdvice } from '../utils/advice'

export default function Home() {
  const { accounts, categories, transactions, settings, currency, loading, deleteTransaction } =
    useData()
  const [period, setPeriod] = useState('month')

  const budget = settings.budgets?.[currency]
  const savingsTarget = settings.savingsTargets?.[currency]
  const categoryBudgets = settings.categoryBudgets?.[currency]

  const range = useMemo(() => periodRange(period), [period])
  const buckets = useMemo(() => periodBuckets(period), [period])

  const bStatus = useMemo(
    () => budgetStatus(currency, transactions, budget),
    [currency, transactions, budget],
  )
  const tips = useMemo(
    () =>
      generateAdvice({
        currency,
        transactions,
        categories,
        budget,
        savingsTarget,
        categoryBudgets,
      }),
    [currency, transactions, categories, budget, savingsTarget, categoryBudgets],
  )

  const summary = useMemo(
    () => summarize(currency, transactions, range),
    [currency, transactions, range],
  )
  const balance = useMemo(
    () => totalBalance(currency, accounts, transactions),
    [currency, accounts, transactions],
  )
  const trend = useMemo(
    () => trendData(currency, transactions, buckets),
    [currency, transactions, buckets],
  )

  const recent = useMemo(
    () =>
      transactions
        .filter(
          (t) =>
            t.currency === currency ||
            t.fromCurrency === currency ||
            t.toCurrency === currency,
        )
        .slice(0, 8),
    [transactions, currency],
  )

  function handleDelete(tx) {
    if (window.confirm('Delete this transaction?')) deleteTransaction(tx.id)
  }

  if (loading) {
    return (
      <div className="center-screen">
        <div className="spinner" />
      </div>
    )
  }

  return (
    <div className="page dashboard-page home-dashboard">
      <div className="page-header">
        <div>
          <h1 className="page-title">Overview</h1>
          <p className="page-sub">{periodLabel(period)}</p>
        </div>
        <CurrencyToggle />
      </div>

      <div className="page-control">
        <PeriodSelector value={period} onChange={setPeriod} />
      </div>

      {bStatus.level === 'over' && (
        <div className="banner banner-warn">
          🚨 Over budget by {formatMoney(bStatus.expense - bStatus.limit, currency)} this month.
        </div>
      )}
      {bStatus.level === 'near' && (
        <div className="banner banner-near">
          ⚠️ You've used {bStatus.pct}% of your budget — {formatMoney(bStatus.remaining, currency)} left.
        </div>
      )}

      <div className="dashboard-grid home-grid">
        <section className="dashboard-panel metrics-panel">
          <div className="summary-grid">
        <div className="card summary-balance">
          <div className="summary-label">Total balance · {currency}</div>
          <div className="summary-value">{formatMoney(balance, currency)}</div>
        </div>
        <div className="card">
          <div className="summary-label">
            <span className="dot" style={{ background: 'var(--income)' }} /> Income
          </div>
          <div className="summary-value income">{formatMoney(summary.income, currency)}</div>
        </div>
        <div className="card">
          <div className="summary-label">
            <span className="dot" style={{ background: 'var(--expense)' }} /> Expense
          </div>
          <div className="summary-value expense">{formatMoney(summary.expense, currency)}</div>
        </div>
          </div>
        </section>

        <section className="dashboard-panel budget-panel">
          <h2 className="section-title">Monthly budget</h2>
      <div className="card budget-card">
        {bStatus.hasBudget ? (
          <>
            <div className="budget-top">
              <span className="budget-spent">{formatMoney(bStatus.expense, currency)}</span>
              <span className="budget-limit">of {formatMoney(bStatus.limit, currency)}</span>
            </div>
            <div className="progress">
              <div
                className={`progress-fill ${bStatus.level === 'over' ? 'over' : bStatus.level === 'near' ? 'near' : ''}`}
                style={{ width: `${Math.min(bStatus.pct, 100)}%` }}
              />
            </div>
            <div className="budget-foot">
              <span className="muted">{bStatus.pct}% used</span>
              <span
                style={{
                  color: bStatus.remaining < 0 ? 'var(--expense)' : 'var(--income)',
                  fontWeight: 600,
                }}
              >
                {bStatus.remaining < 0 ? 'Over by ' : ''}
                {formatMoney(Math.abs(bStatus.remaining), currency)}
                {bStatus.remaining < 0 ? '' : ' left'}
              </span>
            </div>
          </>
        ) : (
          <div className="empty" style={{ padding: '12px 8px' }}>
            No budget set for {currency}. Add one in <b>Settings</b> to track your limit.
          </div>
        )}
      </div>
        </section>

        <section className="dashboard-panel tips-panel">

      <h2 className="section-title">💡 Smart tips</h2>
      <div className="tips">
        {tips.map((tip, i) => (
          <div key={i} className={`tip ${tip.tone}`}>
            <span className="tip-ico">{tip.icon}</span>
            <span>{tip.text}</span>
          </div>
        ))}
      </div>
        </section>

        <section className="dashboard-panel chart-panel">

      <h2 className="section-title">Income vs Expense</h2>
      <div className="card">
        <div className="chart-wrap">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={trend} margin={{ top: 6, right: 6, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef2f9" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#8190a8' }} axisLine={false} tickLine={false} />
              <YAxis
                width={44}
                tick={{ fontSize: 10, fill: '#8190a8' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => formatCompact(v, currency)}
              />
              <Tooltip
                formatter={(v, n) => [formatMoney(v, currency), n === 'income' ? 'Income' : 'Expense']}
                contentStyle={{ borderRadius: 12, border: '1px solid #e3ecf9', fontSize: 12 }}
              />
              <Bar dataKey="income" fill="#2fa97a" radius={[5, 5, 0, 0]} maxBarSize={22} />
              <Bar dataKey="expense" fill="#e06a6a" radius={[5, 5, 0, 0]} maxBarSize={22} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
        </section>

        <section className="dashboard-panel activity-panel">
      <h2 className="section-title">Recent activity</h2>
      <TransactionList items={recent} onDelete={handleDelete} emptyText="No transactions yet. Tap + to add one." />
        </section>
      </div>
    </div>
  )
}
