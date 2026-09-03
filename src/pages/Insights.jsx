import { useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  CartesianGrid,
  Legend,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useData } from '../context/DataContext'
import CurrencyToggle from '../components/CurrencyToggle'
import PeriodSelector from '../components/PeriodSelector'
import ProgressRing from '../components/ProgressRing'
import { formatCompact, formatMoney } from '../utils/currency'
import { periodBuckets, periodLabel, periodRange } from '../utils/dates'
import {
  balanceOverTime,
  expenseByCategory,
  summarize,
  trendData,
} from '../utils/finance'
import { categoryBudgetStatus, savingsProgress } from '../utils/advice'
import { cashflowForecast } from '../utils/coach'

export default function Insights() {
  const { accounts, categories, transactions, recurring, settings, currency, loading } = useData()
  const [period, setPeriod] = useState('month')

  // Where the balance is heading, given the bills already scheduled.
  const forecast = useMemo(
    () => cashflowForecast({ currency, accounts, transactions, recurring, months: 6 }),
    [currency, accounts, transactions, recurring],
  )

  const savings = useMemo(
    () => savingsProgress(currency, transactions, settings.savingsTargets?.[currency]),
    [currency, transactions, settings],
  )
  const catBudgets = useMemo(
    () =>
      categoryBudgetStatus(
        currency,
        transactions,
        categories,
        settings.categoryBudgets?.[currency],
      ),
    [currency, transactions, categories, settings],
  )

  const range = useMemo(() => periodRange(period), [period])
  const buckets = useMemo(() => periodBuckets(period), [period])

  const summary = useMemo(() => summarize(currency, transactions, range), [currency, transactions, range])
  const pie = useMemo(
    () => expenseByCategory(currency, transactions, categories, range),
    [currency, transactions, categories, range],
  )
  const trend = useMemo(() => trendData(currency, transactions, buckets), [currency, transactions, buckets])
  const balanceSeries = useMemo(
    () => balanceOverTime(currency, accounts, transactions, buckets),
    [currency, accounts, transactions, buckets],
  )

  const totalExpense = pie.reduce((s, p) => s + p.value, 0)
  const savingsRate =
    summary.income > 0 ? Math.round(((summary.income - summary.expense) / summary.income) * 100) : 0

  if (loading) {
    return (
      <div className="center-screen">
        <div className="spinner" />
      </div>
    )
  }

  return (
    <div className="page dashboard-page insights-dashboard">
      <div className="page-header">
        <div>
          <h1 className="page-title">Insights</h1>
          <p className="page-sub">{periodLabel(period)}</p>
        </div>
        <CurrencyToggle />
      </div>

      <div className="page-control">
        <PeriodSelector value={period} onChange={setPeriod} />
      </div>

      <div className="dashboard-grid insights-grid">
      {/* Headline stat */}
        <section className="dashboard-panel metrics-panel">
      <div className="summary-grid">
        <div className="card summary-balance">
          <div className="summary-label">Net saved · {currency}</div>
          <div className="summary-value">{formatMoney(summary.net, currency)}</div>
        </div>
        <div className="card">
          <div className="summary-label">Savings rate</div>
          <div className="summary-value">{savingsRate}%</div>
        </div>
        <div className="card">
          <div className="summary-label">Total spent</div>
          <div className="summary-value expense">{formatMoney(totalExpense, currency)}</div>
        </div>
      </div>
        </section>

      {/* Savings goal ring */}
      {savings.hasGoal && (
        <section className="dashboard-panel savings-panel">
          <h2 className="section-title">Savings goal · this month</h2>
          <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
            <ProgressRing
              value={savings.pct}
              color={savings.pct >= 100 ? 'var(--income)' : 'var(--blue-500)'}
            >
              <div>
                <div style={{ fontSize: '1.3rem', fontWeight: 700, color: 'var(--text-h)' }}>
                  {savings.pct}%
                </div>
                <div className="muted" style={{ fontSize: '0.72rem' }}>
                  of goal
                </div>
              </div>
            </ProgressRing>
            <div>
              <div className="summary-label">Saved this month</div>
              <div className="summary-value" style={{ color: savings.net < 0 ? 'var(--expense)' : 'var(--income)' }}>
                {formatMoney(Math.max(savings.net, 0), currency)}
              </div>
              <div className="muted" style={{ fontSize: '0.85rem', marginTop: 4 }}>
                Goal: {formatMoney(savings.goal, currency)}
                {savings.pct < 100 && (
                  <> · {formatMoney(savings.goal - Math.max(savings.net, 0), currency)} to go</>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Per-category budgets */}
      {catBudgets.length > 0 && (
        <section className="dashboard-panel category-budget-panel">
          <h2 className="section-title">Category budgets · this month</h2>
          <div className="card">
            {catBudgets.map((cb) => (
              <div key={cb.category.id} style={{ marginBottom: 14 }}>
                <div className="budget-foot" style={{ marginTop: 0, marginBottom: 6 }}>
                  <span style={{ fontWeight: 600, color: 'var(--text-h)' }}>
                    {cb.category.emoji} {cb.category.name}
                  </span>
                  <span className="muted">
                    {formatMoney(cb.spent, currency)} / {formatMoney(cb.budget, currency)}
                  </span>
                </div>
                <div className="progress">
                  <div
                    className={`progress-fill ${cb.over ? 'over' : cb.near ? 'near' : ''}`}
                    style={{ width: `${Math.min(cb.pct, 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Expense by category */}
        <section className="dashboard-panel category-chart-panel">
      <h2 className="section-title">Where your money goes</h2>
      <div className="card">
        {pie.length === 0 ? (
          <div className="empty">No expenses in this period.</div>
        ) : (
          <div className="chart-wrap" style={{ height: 260 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pie}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={85}
                  paddingAngle={2}
                >
                  {pie.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v, n) => [formatMoney(v, currency), n]}
                  contentStyle={{ borderRadius: 12, border: '1px solid #e3ecf9', fontSize: 12 }}
                />
                <Legend
                  iconType="circle"
                  wrapperStyle={{ fontSize: 12 }}
                  formatter={(value) => <span style={{ color: '#3a4a63' }}>{value}</span>}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
        </section>

      {/* Where the balance is heading */}
        <section className="dashboard-panel forecast-panel">
          <h2 className="section-title">The next 6 months</h2>
          <div className="card">
            {forecast.points.length <= 1 ? (
              <div className="empty">Add recurring bills in Settings to see a forecast.</div>
            ) : (
              <>
                <div className={`forecast-lead ${forecast.goesNegative ? 'warn' : ''}`}>
                  {forecast.goesNegative ? (
                    <>
                      On your current bills, this runs out around{' '}
                      <b>
                        {forecast.firstNegative.date.toLocaleDateString(undefined, {
                          dateStyle: 'medium',
                        })}
                      </b>
                      .
                    </>
                  ) : (
                    <>
                      Heading for <b>{formatMoney(forecast.endBalance, currency)}</b> in six months,{' '}
                      {forecast.monthlyNet >= 0 ? 'gaining' : 'losing'}{' '}
                      {formatMoney(Math.abs(forecast.monthlyNet), currency)} a month.
                    </>
                  )}
                </div>
                <div className="chart-wrap">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={forecast.points.map((p) => ({ label: p.label, balance: p.balance }))}
                      margin={{ top: 6, right: 6, left: -10, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="forecastGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop
                            offset="0%"
                            stopColor={forecast.goesNegative ? '#e06a6a' : '#2fa97a'}
                            stopOpacity={0.3}
                          />
                          <stop
                            offset="100%"
                            stopColor={forecast.goesNegative ? '#e06a6a' : '#2fa97a'}
                            stopOpacity={0}
                          />
                        </linearGradient>
                      </defs>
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
                        formatter={(v) => [formatMoney(v, currency), 'Projected']}
                        contentStyle={{ borderRadius: 12, border: '1px solid #e3ecf9', fontSize: 12 }}
                      />
                      <ReferenceLine y={0} stroke="#e06a6a" strokeDasharray="4 4" />
                      <Area
                        type="monotone"
                        dataKey="balance"
                        stroke={forecast.goesNegative ? '#e06a6a' : '#2fa97a'}
                        strokeWidth={2.5}
                        fill="url(#forecastGrad)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </>
            )}
          </div>
        </section>

      {/* Balance over time */}
        <section className="dashboard-panel balance-chart-panel">
      <h2 className="section-title">Balance over time</h2>
      <div className="card">
        <div className="chart-wrap">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={balanceSeries} margin={{ top: 6, right: 6, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id="balGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#4f7ee0" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#4f7ee0" stopOpacity={0} />
                </linearGradient>
              </defs>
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
                formatter={(v) => [formatMoney(v, currency), 'Balance']}
                contentStyle={{ borderRadius: 12, border: '1px solid #e3ecf9', fontSize: 12 }}
              />
              <Area type="monotone" dataKey="balance" stroke="#3b6fd4" strokeWidth={2.5} fill="url(#balGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
        </section>

      {/* Income vs expense */}
        <section className="dashboard-panel trend-chart-panel">
      <h2 className="section-title">Income vs Expense</h2>
      <div className="card" style={{ marginBottom: 8 }}>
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
      </div>
    </div>
  )
}
