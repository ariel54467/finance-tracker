import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useData } from '../context/DataContext'
import CurrencyToggle from '../components/CurrencyToggle'
import ProgressRing from '../components/ProgressRing'
import { CURRENCY_CODES, currencySymbol, formatMoney } from '../utils/currency'
import { PALETTE } from '../utils/constants'
import {
  averageMonthlySaving,
  fundBalances,
  goalPlan,
  regularIncomeIds,
  savingsBalance,
  savingsThisMonth,
} from '../utils/coach'

function toDateInput(value) {
  if (!value) return ''
  const d = value?.toDate ? value.toDate() : new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  const local = new Date(d)
  local.setMinutes(local.getMinutes() - local.getTimezoneOffset())
  return local.toISOString().slice(0, 10)
}

function GoalForm({ initial, defaultCurrency, onSave, onCancel }) {
  const [name, setName] = useState(initial?.name || '')
  const [target, setTarget] = useState(initial?.target ?? '')
  const [currency, setCurrency] = useState(initial?.currency || defaultCurrency)
  const [deadline, setDeadline] = useState(toDateInput(initial?.deadline))
  const [color, setColor] = useState(initial?.color || PALETTE[0])

  const valid = name.trim() && Number(target) > 0

  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <div className="field">
        <label>What are you saving for?</label>
        <input
          className="input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Laptop, Flight home, Emergency fund"
        />
      </div>

      <div className="field">
        <label>Currency</label>
        <div className="segmented full">
          {CURRENCY_CODES.map((c) => (
            <button
              type="button"
              key={c}
              className={currency === c ? 'active' : ''}
              onClick={() => setCurrency(c)}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <label>Target amount</label>
        <input
          className="input amount-input"
          type="number"
          min="0"
          step="any"
          inputMode="decimal"
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          placeholder={`${currencySymbol(currency)} 0`}
        />
        <p className="muted" style={{ fontSize: '0.78rem', marginTop: 6 }}>
          You'll see how close you are and roughly when you'll get there.
        </p>
      </div>

      <div className="field">
        <label>Want it by (optional)</label>
        <input
          className="input"
          type="date"
          value={deadline}
          onChange={(e) => setDeadline(e.target.value)}
        />
      </div>

      <div className="field">
        <label>Colour</label>
        <div className="color-swatches">
          {PALETTE.map((c) => (
            <span
              key={c}
              className={`swatch ${color === c ? 'active' : ''}`}
              style={{ background: c }}
              onClick={() => setColor(c)}
            />
          ))}
        </div>
      </div>

      <div className="btn-row">
        <button className="btn btn-ghost" style={{ flex: 1 }} onClick={onCancel}>
          Cancel
        </button>
        <button
          className="btn btn-primary"
          style={{ flex: 1 }}
          disabled={!valid}
          onClick={() =>
            onSave({
              name: name.trim(),
              target: Number(target),
              currency,
              deadline: deadline || null,
              color,
            })
          }
        >
          Save
        </button>
      </div>
    </div>
  )
}

function FundForm({ initial, defaultCurrency, onSave, onCancel }) {
  const [name, setName] = useState(initial?.name || '')
  const [currency, setCurrency] = useState(initial?.currency || defaultCurrency)
  const [color, setColor] = useState(initial?.color || PALETTE[3])

  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <p className="muted" style={{ fontSize: '0.82rem', marginBottom: 12 }}>
        For money that arrives meant for something specific — school fees sent by
        family, for example. It sits in your balance but the app won't count it as
        income, won't let it flatter your savings, and won't offer it as spendable.
      </p>
      <div className="field">
        <label>What's it for?</label>
        <input
          className="input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. School fees"
        />
      </div>
      <div className="field">
        <label>Currency</label>
        <div className="segmented full">
          {CURRENCY_CODES.map((c) => (
            <button
              type="button"
              key={c}
              className={currency === c ? 'active' : ''}
              onClick={() => setCurrency(c)}
            >
              {c}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <label>Colour</label>
        <div className="color-swatches">
          {PALETTE.map((c) => (
            <span
              key={c}
              className={`swatch ${color === c ? 'active' : ''}`}
              style={{ background: c }}
              onClick={() => setColor(c)}
            />
          ))}
        </div>
      </div>
      <div className="btn-row">
        <button className="btn btn-ghost" style={{ flex: 1 }} onClick={onCancel}>
          Cancel
        </button>
        <button
          className="btn btn-primary"
          style={{ flex: 1 }}
          disabled={!name.trim()}
          onClick={() => onSave({ name: name.trim(), currency, color })}
        >
          Save
        </button>
      </div>
    </div>
  )
}

export default function Savings() {
  const navigate = useNavigate()
  const {
    transactions,
    funds,
    goals,
    settings,
    currency,
    loading,
    addGoal,
    updateGoal,
    deleteGoal,
    addFund,
    updateFund,
    deleteFund,
  } = useData()

  const [goalForm, setGoalForm] = useState(null)
  const [fundForm, setFundForm] = useState(null)

  const regularIds = useMemo(() => regularIncomeIds(settings), [settings])

  const pot = useMemo(
    () => savingsBalance(currency, transactions, regularIds),
    [currency, transactions, regularIds],
  )
  const month = useMemo(
    () => savingsThisMonth(currency, transactions, regularIds),
    [currency, transactions, regularIds],
  )
  const perMonth = useMemo(
    () => averageMonthlySaving(currency, transactions, regularIds),
    [currency, transactions, regularIds],
  )
  const plan = useMemo(
    () => goalPlan(currency, goals, transactions, regularIds),
    [currency, goals, transactions, regularIds],
  )
  const fundInfo = useMemo(
    () => fundBalances(currency, funds, transactions),
    [currency, funds, transactions],
  )

  function saveGoal(data) {
    if (goalForm?.id) updateGoal(goalForm.id, data)
    else addGoal(data)
    setGoalForm(null)
  }
  function saveFund(data) {
    if (fundForm?.id) updateFund(fundForm.id, data)
    else addFund(data)
    setFundForm(null)
  }

  if (loading) {
    return (
      <div className="center-screen">
        <div className="spinner" />
      </div>
    )
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <button className="btn btn-ghost btn-back" onClick={() => navigate('/')}>
            ← Home
          </button>
          <h1 className="page-title">Savings</h1>
          <p className="page-sub">What you've kept from your allowance and salary</p>
        </div>
        <CurrencyToggle />
      </div>

      {/* The pot */}
      <div className={`card safe-card ${pot < 0 ? 'tight' : ''}`}>
        <div className="summary-label">Savings pot · {currency}</div>
        <div className="safe-amount" style={{ color: pot < 0 ? 'var(--expense)' : undefined }}>
          {formatMoney(pot, currency)}
        </div>
        <div className="safe-sub muted">
          {month.overspending ? (
            <>
              You've spent <b>{formatMoney(month.overspentBy, currency)}</b> more than you earned
              this month — that comes straight out of this pot.
            </>
          ) : (
            <>
              <b>+{formatMoney(month.net, currency)}</b> added this month · typically{' '}
              {formatMoney(perMonth, currency)} a month
            </>
          )}
        </div>
        <div className="safe-breakdown">
          <div>
            <span className="muted">Earned this month</span>
            <span className="income">{formatMoney(month.earned, currency)}</span>
          </div>
          <div>
            <span className="muted">Spent this month</span>
            <span className="expense">{formatMoney(month.expense, currency)}</span>
          </div>
        </div>
      </div>

      {month.overspending && (
        <div className="banner banner-warn" style={{ marginTop: 12 }}>
          📉 Overspending eats your savings. Cutting back{' '}
          {formatMoney(month.overspentBy, currency)} would stop the pot shrinking.
        </div>
      )}

      {/* Goals */}
      <div className="page-header" style={{ marginTop: 20, marginBottom: 8 }}>
        <h2 className="section-title" style={{ margin: 0 }}>
          Goals
        </h2>
        {!goalForm && (
          <button className="btn btn-ghost" onClick={() => setGoalForm({})}>
            + Add
          </button>
        )}
      </div>

      {goalForm && (
        <GoalForm
          initial={goalForm.id ? goalForm : null}
          defaultCurrency={currency}
          onSave={saveGoal}
          onCancel={() => setGoalForm(null)}
        />
      )}

      {plan.order.length === 0 && !goalForm && (
        <div className="empty">
          No {currency} goals yet. Set a target and you'll see how close you are and when
          you'll reach it.
        </div>
      )}

      {plan.stalled && plan.order.length > 0 && (
        <div className="banner banner-warn">
          🧭 Nothing is being set aside right now, so these have no completion date yet.
        </div>
      )}

      {plan.order.map((g) => (
        <div key={g.goal.id} className={`card debt-card ${g.reached ? 'settled' : ''}`}>
          <div className="debt-head">
            <ProgressRing
              value={g.pct}
              size={64}
              stroke={7}
              color={g.reached ? 'var(--income)' : g.late ? 'var(--expense)' : g.goal.color || 'var(--blue-500)'}
            >
              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-h)' }}>
                {g.pct}%
              </span>
            </ProgressRing>

            <div className="debt-main">
              <div className="debt-name">
                {g.name}
                {g.reached && <span className="badge badge-good">Reached</span>}
                {g.late && <span className="badge badge-warn">Behind</span>}
              </div>
              <div className="debt-amount">
                <span className={g.reached ? 'income' : ''}>
                  {formatMoney(g.saved, currency)}
                </span>
                <span className="muted"> of {formatMoney(g.target, currency)}</span>
              </div>
              <div className="debt-sub muted">
                {g.reached ? (
                  'Fully funded'
                ) : g.reachDate ? (
                  <>
                    {formatMoney(g.shortfall, currency)} to go · about{' '}
                    {g.reachDate.toLocaleDateString(undefined, { dateStyle: 'medium' })}
                  </>
                ) : (
                  <>{formatMoney(g.shortfall, currency)} to go</>
                )}
                {g.deadline && (
                  <> · wanted by {g.deadline.toLocaleDateString(undefined, { dateStyle: 'medium' })}</>
                )}
              </div>
            </div>

            <div className="debt-actions">
              <button className="icon-btn" onClick={() => setGoalForm(g.goal)} aria-label="Edit">
                ✏️
              </button>
              <button
                className="icon-btn"
                onClick={() => {
                  if (window.confirm(`Delete the goal "${g.name}"?`)) deleteGoal(g.goal.id)
                }}
                aria-label="Delete"
              >
                🗑️
              </button>
            </div>
          </div>

          <div className="progress" style={{ marginTop: 10 }}>
            <div
              className={`progress-fill ${g.reached ? '' : g.late ? 'over' : ''}`}
              style={{ width: `${Math.min(g.pct, 100)}%` }}
            />
          </div>
        </div>
      ))}

      {/* Earmarked funds */}
      <div className="page-header" style={{ marginTop: 20, marginBottom: 8 }}>
        <h2 className="section-title" style={{ margin: 0 }}>
          Earmarked money
        </h2>
        {!fundForm && (
          <button className="btn btn-ghost" onClick={() => setFundForm({})}>
            + Add
          </button>
        )}
      </div>

      {fundForm && (
        <FundForm
          initial={fundForm.id ? fundForm : null}
          defaultCurrency={currency}
          onSave={saveFund}
          onCancel={() => setFundForm(null)}
        />
      )}

      {fundInfo.items.length === 0 && !fundForm && (
        <div className="empty">
          Nothing earmarked. Add one for money that arrives meant for something specific,
          like school fees, so it never counts as income or as money you can spend.
        </div>
      )}

      {fundInfo.items.map((f) => (
        <div className={`card debt-card ${f.overspent ? 'overdue' : ''}`} key={f.fund.id}>
          <div className="debt-head">
            <span
              className="tx-icon"
              style={{ width: 42, height: 42, background: `${f.fund.color}22` }}
            >
              🔒
            </span>
            <div className="debt-main">
              <div className="debt-name">
                {f.name}
                {f.overspent && <span className="badge badge-warn">Overspent</span>}
              </div>
              <div className="debt-amount">
                <span className={f.overspent ? 'expense' : ''}>
                  {formatMoney(f.remaining, currency)}
                </span>
                <span className="muted"> left of {formatMoney(f.received, currency)}</span>
              </div>
              <div className="debt-sub muted">
                {f.overspent
                  ? `${formatMoney(-f.remaining, currency)} came out of your own money`
                  : `${formatMoney(f.spent, currency)} spent`}
              </div>
            </div>
            <div className="debt-actions">
              <button className="icon-btn" onClick={() => setFundForm(f.fund)} aria-label="Edit">
                ✏️
              </button>
              <button
                className="icon-btn"
                onClick={() => {
                  if (
                    window.confirm(
                      `Delete "${f.name}"? Transactions already tagged to it stay in your history.`,
                    )
                  )
                    deleteFund(f.fund.id)
                }}
                aria-label="Delete"
              >
                🗑️
              </button>
            </div>
          </div>
          {f.received > 0 && (
            <div className="progress" style={{ marginTop: 10 }}>
              <div
                className={`progress-fill ${f.overspent ? 'over' : ''}`}
                style={{ width: `${Math.min(f.pct, 100)}%` }}
              />
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
