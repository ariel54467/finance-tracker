import { useMemo, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, Plus } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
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
import { balanceByType, summarize, totalBalance, trendData } from '../utils/finance'
import { budgetStatus } from '../utils/advice'
import {
  debtSummary,
  dueRecurring,
  debtAcrossCurrencies,
  goalPlan,
  moneyAdvice,
  netWorth,
  regularIncomeIds,
  safeToSpend,
  savingsBalance,
  savingsThisMonth,
} from '../utils/coach'

export default function Home() {
  const navigate = useNavigate()
  const {
    accounts,
    categories,
    transactions,
    debts,
    recurring,
    funds,
    goals,
    settings,
    currency,
    loading,
    deleteTransaction,
    postRecurring,
  } = useData()
  const [period, setPeriod] = useState('month')
  const [posting, setPosting] = useState(false)
  const [postingError, setPostingError] = useState('')

  const budget = settings.budgets?.[currency]
  const savingsTarget = settings.savingsTargets?.[currency]

  const range = useMemo(() => periodRange(period), [period])
  const buckets = useMemo(() => periodBuckets(period), [period])

  const bStatus = useMemo(
    () => budgetStatus(currency, transactions, budget),
    [currency, transactions, budget],
  )

  const regularIds = useMemo(() => regularIncomeIds(settings), [settings])

  const spend = useMemo(
    () =>
      safeToSpend({
        currency, accounts, transactions, recurring, debts, funds,
        budget, savingsTarget, regularCategoryIds: regularIds,
      }),
    [currency, accounts, transactions, recurring, debts, funds, budget, savingsTarget, regularIds],
  )

  const pot = useMemo(
    () => savingsBalance(currency, transactions, regularIds),
    [currency, transactions, regularIds],
  )
  const monthSaving = useMemo(
    () => savingsThisMonth(currency, transactions, regularIds),
    [currency, transactions, regularIds],
  )
  const gPlan = useMemo(
    () => goalPlan(currency, goals, transactions, regularIds),
    [currency, goals, transactions, regularIds],
  )

  const debtInfo = useMemo(
    () => debtSummary(currency, debts, transactions),
    [currency, debts, transactions],
  )

  // Everything held, across every currency, shown in whichever one is on screen.
  const worth = useMemo(
    () => netWorth(currency, accounts, transactions, settings),
    [currency, accounts, transactions, settings],
  )
  const allDebt = useMemo(
    () => debtAcrossCurrencies(currency, debts, transactions, settings),
    [currency, debts, transactions, settings],
  )

  const due = useMemo(() => dueRecurring(currency, recurring), [currency, recurring])

  const tips = useMemo(
    () =>
      moneyAdvice({
        currency, accounts, categories, transactions, recurring, debts, funds, goals, settings,
      }),
    [currency, accounts, categories, transactions, recurring, debts, funds, goals, settings],
  )

  const summary = useMemo(
    () => summarize(currency, transactions, range),
    [currency, transactions, range],
  )
  const balance = useMemo(
    () => totalBalance(currency, accounts, transactions),
    [currency, accounts, transactions],
  )
  // Cash in hand vs money in the bank — one total hides which of the two you can
  // actually reach right now.
  const split = useMemo(
    () => balanceByType(currency, accounts, transactions),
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

  // Bills are forecast by default; posting is an explicit confirmation, because a
  // bill's real amount often differs from the planned one.
  async function postDue({ rule, occurrences }) {
    setPosting(true)
    setPostingError('')
    try {
      await postRecurring(rule, occurrences)
    } catch {
      setPostingError('Could not save the scheduled entries. Check your connection and try again.')
    } finally {
      setPosting(false)
    }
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

      {!recent.length && (
        <div className="first-entry card">
          <div>
            <h2>Start tracking in {currency}</h2>
            <p>Record your first income or expense to update your balance.</p>
          </div>
          <button className="btn btn-primary data-action" onClick={() => navigate('/add')}>
            <Plus size={17} /> Add transaction
          </button>
        </div>
      )}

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

      {postingError && <p role="alert" className="error-text">{postingError}</p>}
      {/* Bills that have come due but aren't in the ledger yet. */}
      {due.length > 0 && (
        <section className="dashboard-panel" style={{ marginBottom: 18 }}>
          <h2 className="section-title">Scheduled entries to confirm</h2>
          <div className="card">
            <p className="muted" style={{ fontSize: '0.82rem', marginBottom: 10 }}>
              These were scheduled and have come due. Confirm the ones that actually happened.
            </p>
            {due.map(({ rule, occurrences }) => (
              <div className="list-row" key={rule.id}>
                <span className="tx-icon" style={{ width: 36, height: 36 }}>
                  {rule.kind === 'income' ? '⬇️' : '🧾'}
                </span>
                <div className="row-main">
                  <div className="row-title">{rule.name}</div>
                  <div className="row-sub">
                    {formatMoney(rule.amount, rule.currency)}
                    {occurrences.length > 1 ? ` × ${occurrences.length}` : ''} ·{' '}
                    {occurrences[occurrences.length - 1].toLocaleDateString(undefined, {
                      dateStyle: 'medium',
                    })}
                  </div>
                </div>
                <button
                  className="btn btn-ghost"
                  disabled={posting}
                  onClick={() => postDue({ rule, occurrences })}
                >
                  Add
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="dashboard-grid home-grid">
        <section className="dashboard-panel metrics-panel">
          <div className="summary-grid">
            <div className="card summary-balance">
              <div className="summary-label">Total balance · {currency}</div>
              <div className="summary-value">{formatMoney(balance, currency)}</div>
              {split.length > 1 && (
                <div className="balance-split">
                  {split.map((group) => (
                    <div className="balance-split-row" key={group.key}>
                      <span className="balance-split-name">
                        <span aria-hidden="true">{group.emoji}</span> {group.label}
                        {group.accounts.length > 1 && (
                          <span className="balance-split-count">
                            {group.accounts.length} accounts
                          </span>
                        )}
                      </span>
                      <span className="balance-split-amount">
                        {formatMoney(group.balance, currency)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {worth.parts.length > 1 && worth.complete && (
                <div className="worth-line">
                  {formatMoney(worth.total, currency)} across everything ·{' '}
                  {worth.parts
                    .filter((p) => p.currency !== currency)
                    .map((p) => `${formatMoney(p.balance, p.currency)}`)
                    .join(' + ')}
                </div>
              )}
              {worth.parts.length > 1 && !worth.complete && (
                <div className="worth-line">
                  {worth.missing.join(' and ')} not included — exchange money once, or set a
                  rate in Settings, and this becomes a full total.
                </div>
              )}
            </div>
            <div className="card">
              <div className="summary-label">
                <ArrowDownLeft className="metric-icon in" size={32} /> Income
              </div>
              <div className="summary-value income">{formatMoney(summary.income, currency)}</div>
            </div>
            <div className="card">
              <div className="summary-label">
                <ArrowUpRight className="metric-icon out" size={32} /> Expense
              </div>
              <div className="summary-value expense">{formatMoney(summary.expense, currency)}</div>
            </div>
          </div>
        </section>

        {/* The headline answer: what can I actually spend? */}
        <section className="dashboard-panel safe-panel">
          <h2 className="section-title">Safe to spend</h2>
          <div className={`card safe-card ${spend.tight ? 'tight' : ''}`}>
            <div className="safe-amount">
              {formatMoney(Math.max(spend.amount, 0), currency)}
            </div>
            <div className="safe-sub muted">
              {!recent.length && !recurring.length && !debts.length ? (
                <>Your spending estimate will appear as you add entries.</>
              ) : spend.tight ? (
                <>Everything you have is already committed this month.</>
              ) : (
                <>
                  about <b>{formatMoney(spend.perDay, currency)}</b> a day for the{' '}
                  {spend.daysLeft} days left
                  {spend.limitedBy === 'budget' && <> · capped by your budget</>}
                </>
              )}
            </div>

            <div className="safe-breakdown">
              <div>
                <span className="muted">Balance</span>
                <span>{formatMoney(spend.balance, currency)}</span>
              </div>
              {spend.committedIncome > 0 && (
                <div>
                  <span className="muted">Income due</span>
                  <span className="income">+ {formatMoney(spend.committedIncome, currency)}</span>
                </div>
              )}
              {spend.committedExpense > 0 && (
                <div>
                  <span className="muted">Bills due</span>
                  <span className="expense">− {formatMoney(spend.committedExpense, currency)}</span>
                </div>
              )}
              {spend.debtDue > 0 && (
                <div>
                  <span className="muted">Debt this month</span>
                  <span className="expense">− {formatMoney(spend.debtDue, currency)}</span>
                </div>
              )}
              {spend.earmarked > 0 && (
                <div>
                  <span className="muted">Earmarked</span>
                  <span className="expense">− {formatMoney(spend.earmarked, currency)}</span>
                </div>
              )}
              {spend.savingsRemaining > 0 && (
                <div>
                  <span className="muted">Savings goal</span>
                  <span className="expense">− {formatMoney(spend.savingsRemaining, currency)}</span>
                </div>
              )}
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
                No budget set for {currency}.{' '}
                <button className="link-btn" onClick={() => navigate('/settings?section=budgets')}>
                  Set a monthly budget
                </button>
              </div>
            )}
          </div>
        </section>

        {/* The savings pot, and the goal it's feeding. */}
        <section className="dashboard-panel savings-panel">
          <div className="panel-head">
            <h2 className="section-title" style={{ margin: 0 }}>
              Savings
            </h2>
            <button className="btn btn-ghost btn-small" onClick={() => navigate('/savings')}>
              Goals →
            </button>
          </div>
          <div className={`card safe-card ${pot < 0 ? 'tight' : ''}`}>
            <div className="safe-amount" style={{ color: pot < 0 ? 'var(--expense)' : undefined }}>
              {formatMoney(pot, currency)}
            </div>
            <div className="safe-sub muted">
              {monthSaving.overspending ? (
                <>
                  <b>−{formatMoney(monthSaving.overspentBy, currency)}</b> this month — spending
                  more than you earn takes from this.
                </>
              ) : (
                <>
                  <b>+{formatMoney(monthSaving.net, currency)}</b> this month, from your allowance
                  and salary
                </>
              )}
            </div>

            {gPlan.next && (
              <div style={{ marginTop: 14 }}>
                <div className="budget-foot" style={{ marginTop: 0, marginBottom: 6 }}>
                  <span style={{ fontWeight: 600, color: 'var(--text-h)' }}>
                    {gPlan.next.name}
                  </span>
                  <span className="muted">
                    {formatMoney(gPlan.next.saved, currency)} /{' '}
                    {formatMoney(gPlan.next.target, currency)}
                  </span>
                </div>
                <div className="progress">
                  <div
                    className={`progress-fill ${gPlan.next.late ? 'over' : ''}`}
                    style={{ width: `${Math.min(gPlan.next.pct, 100)}%` }}
                  />
                </div>
                <div className="muted" style={{ fontSize: '0.8rem', marginTop: 6 }}>
                  {gPlan.next.reachDate
                    ? `On track for ${gPlan.next.reachDate.toLocaleDateString(undefined, { dateStyle: 'medium' })}`
                    : 'No date yet — nothing is being set aside'}
                </div>
              </div>
            )}

            {!gPlan.order.length && (
              <div className="muted" style={{ fontSize: '0.82rem', marginTop: 12 }}>
                Set a savings goal to see how close you are and when you'll hit it.
              </div>
            )}
          </div>
        </section>

        {/* Debt position, linking through to the full plan. */}
        <section className="dashboard-panel debt-panel">
          <div className="panel-head">
            <h2 className="section-title" style={{ margin: 0 }}>
              Debts
            </h2>
            <button className="btn btn-ghost btn-small" onClick={() => navigate('/debts')}>
              Manage →
            </button>
          </div>
          <div className="card">
            {debtInfo.open.length === 0 ? (
              <div className="empty" style={{ padding: '12px 8px' }}>
                No {currency} debts recorded. Track what you owe friends and family in <b>Debts</b>.
              </div>
            ) : (
              <>
                <div className="debt-totals">
                  <div>
                    <div className="summary-label">You owe</div>
                    <div className="summary-value expense">
                      {formatMoney(debtInfo.totalOwe, currency)}
                    </div>
                  </div>
                  <div>
                    <div className="summary-label">Owed to you</div>
                    <div className="summary-value income">
                      {formatMoney(debtInfo.totalOwed, currency)}
                    </div>
                  </div>
                </div>
                {allDebt.complete && allDebt.owe > debtInfo.totalOwe && (
                  <div className="muted" style={{ fontSize: '0.8rem', marginTop: 6 }}>
                    {formatMoney(allDebt.owe, currency)} owed in total, across all your currencies.
                  </div>
                )}
                {debtInfo.overdue.length > 0 && (
                  <div className="banner banner-warn" style={{ margin: '10px 0 0' }}>
                    ⏰ {debtInfo.overdue.length} past the agreed date
                  </div>
                )}
                {debtInfo.open.slice(0, 3).map((item) => (
                  <div className="list-row" key={item.debt.id}>
                    <span className="dot" style={{ background: item.debt.color, width: 12, height: 12 }} />
                    <div className="row-main">
                      <div className="row-title">{item.person}</div>
                      <div className="row-sub">
                        {item.direction === 'owe' ? 'You owe' : 'Owes you'}{' '}
                        {formatMoney(item.outstanding, currency)}
                        {item.dueDate && ` · due ${item.dueDate.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`}
                      </div>
                    </div>
                    {item.overdue && <span className="badge badge-warn">Late</span>}
                  </div>
                ))}
              </>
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

        {recent.length > 0 && <section className="dashboard-panel chart-panel">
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
        </section>}

        <section className="dashboard-panel activity-panel">
          <div className="panel-head">
            <h2 className="section-title" style={{ margin: 0 }}>
              Recent activity
            </h2>
            <button className="btn btn-ghost btn-small" onClick={() => navigate('/history')}>
              See all →
            </button>
          </div>
          <TransactionList
            items={recent}
            onDelete={handleDelete}
            onEdit={(tx) => navigate(`/edit/${tx.id}`)}
            emptyText="No transactions yet. Tap + to add one."
          />
        </section>
      </div>
    </div>
  )
}
