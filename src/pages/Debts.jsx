import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useData } from '../context/DataContext'
import CurrencyToggle from '../components/CurrencyToggle'
import ProgressRing from '../components/ProgressRing'
import { formatMoney, currencySymbol, CURRENCY_CODES } from '../utils/currency'
import { DEBT_DIRECTIONS, DEBT_DIRECTION_KEYS, PALETTE } from '../utils/constants'
import { debtPlan, debtSummary, safeToSpend } from '../utils/coach'

function toDateInput(value) {
  if (!value) return ''
  const d = value?.toDate ? value.toDate() : new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  const local = new Date(d)
  local.setMinutes(local.getMinutes() - local.getTimezoneOffset())
  return local.toISOString().slice(0, 10)
}

function todayInput() {
  const d = new Date()
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 10)
}

function DebtForm({ initial, defaultCurrency, onSave, onCancel }) {
  const [person, setPerson] = useState(initial?.person || '')
  const [direction, setDirection] = useState(initial?.direction || 'owe')
  const [principal, setPrincipal] = useState(initial?.principal ?? '')
  const [currency, setCurrency] = useState(initial?.currency || defaultCurrency)
  const [dueDate, setDueDate] = useState(toDateInput(initial?.dueDate))
  const [note, setNote] = useState(initial?.note || '')
  const [color, setColor] = useState(initial?.color || PALETTE[0])
  const [paceMode, setPaceMode] = useState(
    initial?.planAmount > 0 ? 'amount' : initial?.planPercent > 0 ? 'percent' : 'none',
  )
  const [planPercent, setPlanPercent] = useState(initial?.planPercent ?? 20)
  const [planAmount, setPlanAmount] = useState(initial?.planAmount ?? '')

  const valid = person.trim() && Number(principal) > 0

  // Show what the chosen pace actually means before it is saved.
  const base = Number(principal) || 0
  const perMonth =
    paceMode === 'percent'
      ? (base * (Number(planPercent) || 0)) / 100
      : paceMode === 'amount'
        ? Number(planAmount) || 0
        : 0
  const monthsAtPace = perMonth > 0 ? Math.ceil(base / perMonth) : null

  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <div className="field">
        <label>Who</label>
        <input
          className="input"
          value={person}
          onChange={(e) => setPerson(e.target.value)}
          placeholder="e.g. Andi"
        />
      </div>

      <div className="field">
        <label>Which way</label>
        <div className="segmented full">
          {DEBT_DIRECTION_KEYS.map((key) => (
            <button
              type="button"
              key={key}
              className={direction === key ? 'active' : ''}
              onClick={() => setDirection(key)}
            >
              {DEBT_DIRECTIONS[key].label}
            </button>
          ))}
        </div>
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
        <label>Amount</label>
        <input
          className="input"
          type="number"
          min="0"
          step="any"
          inputMode="decimal"
          value={principal}
          onChange={(e) => setPrincipal(e.target.value)}
          placeholder={`${currencySymbol(currency)} 0`}
        />
      </div>

      <div className="field">
        <label>Pay back by (optional)</label>
        <input
          className="input"
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
        />
        <p className="muted" style={{ fontSize: '0.78rem', marginTop: 6 }}>
          A date lets the coach tell you what to pay each month to keep your word.
        </p>
      </div>

      {direction === 'owe' && (
        <div className="field">
          <label>How much will you pay back each month?</label>
          <div className="segmented full">
            <button
              type="button"
              className={paceMode === 'none' ? 'active' : ''}
              onClick={() => setPaceMode('none')}
            >
              Whatever's spare
            </button>
            <button
              type="button"
              className={paceMode === 'percent' ? 'active' : ''}
              onClick={() => setPaceMode('percent')}
            >
              A percentage
            </button>
            <button
              type="button"
              className={paceMode === 'amount' ? 'active' : ''}
              onClick={() => setPaceMode('amount')}
            >
              Fixed amount
            </button>
          </div>

          {paceMode === 'percent' && (
            <div style={{ marginTop: 10 }}>
              <div className="pace-row">
                <input
                  className="input"
                  type="number"
                  min="1"
                  max="100"
                  inputMode="decimal"
                  value={planPercent}
                  onChange={(e) => setPlanPercent(e.target.value)}
                />
                <span className="pace-unit">% a month</span>
              </div>
              <div className="chip-grid" style={{ marginTop: 8 }}>
                {[10, 20, 25, 50].map((p) => (
                  <button
                    type="button"
                    key={p}
                    className={`chip ${Number(planPercent) === p ? 'active' : ''}`}
                    onClick={() => setPlanPercent(p)}
                  >
                    {p}% · {Math.ceil(100 / p)} months
                  </button>
                ))}
              </div>
            </div>
          )}

          {paceMode === 'amount' && (
            <input
              className="input"
              style={{ marginTop: 10 }}
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              value={planAmount}
              onChange={(e) => setPlanAmount(e.target.value)}
              placeholder={`${currencySymbol(currency)} 0 a month`}
            />
          )}

          <p className="muted" style={{ fontSize: '0.78rem', marginTop: 8 }}>
            {paceMode === 'none' ? (
              <>The app will put whatever you have spare toward this, clearing it as fast as it can.</>
            ) : perMonth > 0 && base > 0 ? (
              <>
                {formatMoney(perMonth, currency)} a month — paid off in {monthsAtPace}{' '}
                {monthsAtPace === 1 ? 'month' : 'months'}. This is your own pace, not a charge;
                you never pay back more than you borrowed.
              </>
            ) : (
              <>Set an amount to see how long it takes.</>
            )}
          </p>
        </div>
      )}

      <div className="field">
        <label>Note (optional)</label>
        <input
          className="input"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="What it was for"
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
              person: person.trim(),
              direction,
              principal: Number(principal),
              currency,
              dueDate: dueDate || null,
              note: note.trim(),
              color,
              planPercent: paceMode === 'percent' ? Number(planPercent) || null : null,
              planAmount: paceMode === 'amount' ? Number(planAmount) || null : null,
            })
          }
        >
          Save
        </button>
      </div>
    </div>
  )
}

function RepaymentForm({ item, accounts, onSave, onCancel }) {
  const scoped = accounts.filter((a) => a.currency === item.currency)
  const [amount, setAmount] = useState(item.outstanding || '')
  const [accountId, setAccountId] = useState(scoped[0]?.id || '')
  const [date, setDate] = useState(todayInput())

  const paying = item.direction === 'owe'
  const valid = Number(amount) > 0 && accountId

  return (
    <div className="card repay-card">
      <div className="field">
        <label>{paying ? `How much are you paying ${item.person}?` : `How much did ${item.person} pay you?`}</label>
        <input
          className="input amount-input"
          type="number"
          min="0"
          step="any"
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder={`${currencySymbol(item.currency)} 0`}
          autoFocus
        />
        <p className="muted" style={{ fontSize: '0.78rem', marginTop: 6 }}>
          Outstanding: {formatMoney(item.outstanding, item.currency)}
        </p>
      </div>

      <div className="field">
        <label>{paying ? 'Paid from' : 'Received into'}</label>
        <div className="chip-grid">
          {scoped.map((a) => (
            <button
              type="button"
              key={a.id}
              className={`chip ${accountId === a.id ? 'active' : ''}`}
              onClick={() => setAccountId(a.id)}
            >
              <span className="dot" style={{ background: a.color }} /> {a.name}
            </button>
          ))}
          {!scoped.length && (
            <span className="muted">No {item.currency} accounts — add one in Settings.</span>
          )}
        </div>
      </div>

      <div className="field">
        <label>Date</label>
        <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </div>

      <div className="btn-row">
        <button className="btn btn-ghost" style={{ flex: 1 }} onClick={onCancel}>
          Cancel
        </button>
        <button
          className="btn btn-primary"
          style={{ flex: 1 }}
          disabled={!valid}
          onClick={() => onSave({ amount: Number(amount), accountId, date })}
        >
          Record
        </button>
      </div>
    </div>
  )
}

function DebtCard({ item, onRepay, onEdit, onDelete, isRepaying, children }) {
  const meta = DEBT_DIRECTIONS[item.direction]
  const due = item.dueDate
  let dueText = 'No agreed date'
  if (due) {
    const label = due.toLocaleDateString(undefined, { dateStyle: 'medium' })
    if (item.settled) dueText = `Was due ${label}`
    else if (item.overdue) dueText = `Overdue since ${label}`
    else if (item.dueInDays === 0) dueText = 'Due today'
    else dueText = `Due ${label} · in ${item.dueInDays} days`
  }

  return (
    <div className={`card debt-card ${item.overdue ? 'overdue' : ''} ${item.settled ? 'settled' : ''}`}>
      <div className="debt-head">
        <ProgressRing
          value={item.pct}
          size={64}
          stroke={7}
          color={item.settled ? 'var(--income)' : item.overdue ? 'var(--expense)' : item.debt.color || 'var(--blue-500)'}
        >
          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-h)' }}>
            {item.pct}%
          </span>
        </ProgressRing>

        <div className="debt-main">
          <div className="debt-name">
            {item.person}
            {item.settled && <span className="badge badge-good">Settled</span>}
            {item.overdue && <span className="badge badge-warn">Overdue</span>}
          </div>
          <div className="debt-amount">
            {item.settled ? (
              <span className="muted">Cleared {formatMoney(item.gross, item.currency)}</span>
            ) : (
              <>
                <span className={item.direction === 'owe' ? 'expense' : 'income'}>
                  {formatMoney(item.outstanding, item.currency)}
                </span>
                <span className="muted"> {meta.short.toLowerCase()}</span>
              </>
            )}
          </div>
          <div className="debt-sub muted">
            {dueText}
            {item.repaid > 0 && !item.settled && (
              <> · {formatMoney(item.repaid, item.currency)} paid so far</>
            )}
          </div>
          {item.debt.note && <div className="debt-sub muted">{item.debt.note}</div>}
        </div>

        <div className="debt-actions">
          <button className="icon-btn" onClick={onEdit} aria-label="Edit">
            ✏️
          </button>
          <button className="icon-btn" onClick={onDelete} aria-label="Delete">
            🗑️
          </button>
        </div>
      </div>

      {!item.settled && (
        <div className="progress" style={{ marginTop: 10 }}>
          <div
            className={`progress-fill ${item.overdue ? 'over' : ''}`}
            style={{ width: `${Math.min(item.pct, 100)}%` }}
          />
        </div>
      )}

      {!item.settled && !isRepaying && (
        <button className="btn btn-ghost btn-block" style={{ marginTop: 10 }} onClick={onRepay}>
          {item.direction === 'owe' ? 'Record a payment' : 'Record money received'}
        </button>
      )}

      {children}
    </div>
  )
}

export default function Debts() {
  const navigate = useNavigate()
  const {
    accounts,
    transactions,
    debts,
    recurring,
    settings,
    currency,
    loading,
    addDebt,
    updateDebt,
    deleteDebt,
    addTransaction,
  } = useData()

  const [form, setForm] = useState(null) // null | {} | debt
  const [repaying, setRepaying] = useState(null) // debt summary item
  const [showSettled, setShowSettled] = useState(false)

  const summary = useMemo(
    () => debtSummary(currency, debts, transactions),
    [currency, debts, transactions],
  )

  // What's spare each month is what makes the payoff dates real rather than guesses.
  const spare = useMemo(
    () =>
      safeToSpend({
        currency,
        accounts,
        transactions,
        recurring,
        debts,
        budget: settings.budgets?.[currency],
        savingsTarget: settings.savingsTargets?.[currency],
      }),
    [currency, accounts, transactions, recurring, debts, settings],
  )

  const plan = useMemo(
    () => debtPlan(currency, debts, transactions, Math.max(0, spare.available)),
    [currency, debts, transactions, spare],
  )

  function saveDebt(data) {
    if (form?.id) updateDebt(form.id, data)
    else addDebt(data)
    setForm(null)
  }

  function saveRepayment({ amount, accountId, date }) {
    const item = repaying
    // Tagged with debtId so balances move but income/expense stats don't -
    // paying a friend back settles a liability, it isn't a new expense.
    addTransaction({
      type: item.direction === 'owe' ? 'expense' : 'income',
      amount,
      currency: item.currency,
      accountId,
      debtId: item.debt.id,
      note: `${item.direction === 'owe' ? 'Repaid' : 'Received from'} ${item.person}`,
      date,
    })
    setRepaying(null)
  }

  function confirmDelete(item) {
    if (
      window.confirm(
        `Delete the debt with ${item.person}? Payments you already recorded stay in your history.`,
      )
    ) {
      deleteDebt(item.debt.id)
    }
  }

  if (loading) {
    return (
      <div className="center-screen">
        <div className="spinner" />
      </div>
    )
  }

  const visible = showSettled ? summary.items : summary.open

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <button className="btn btn-ghost btn-back" onClick={() => navigate('/')}>
            ← Home
          </button>
          <h1 className="page-title">Debts</h1>
          <p className="page-sub">Money between you and the people you know</p>
        </div>
        <CurrencyToggle />
      </div>

      <div className="summary-grid" style={{ marginBottom: 14 }}>
        <div className="card summary-balance">
          <div className="summary-label">You owe · {currency}</div>
          <div className="summary-value expense">{formatMoney(summary.totalOwe, currency)}</div>
        </div>
        <div className="card">
          <div className="summary-label">Owed to you</div>
          <div className="summary-value income">{formatMoney(summary.totalOwed, currency)}</div>
        </div>
        <div className="card">
          <div className="summary-label">Net position</div>
          <div className={`summary-value ${summary.net < 0 ? 'expense' : 'income'}`}>
            {formatMoney(summary.net, currency)}
          </div>
        </div>
      </div>

      {summary.overdue.length > 0 && (
        <div className="banner banner-warn">
          ⏰ {summary.overdue.length === 1
            ? `You're past the date you agreed with ${summary.overdue[0].person}.`
            : `${summary.overdue.length} debts are past their agreed date.`}
        </div>
      )}

      {/* The payoff plan — the actual answer to "what should I do?" */}
      {plan.order.length > 0 && (
        <>
          <h2 className="section-title">Your payoff plan</h2>
          <div className="card plan-card">
            {plan.clearAllDate ? (
              <p className="plan-lead">
                {plan.committed > 0 ? (
                  <>
                    You've committed <b>{formatMoney(plan.committed, currency)}</b> a month.
                    Everything is clear by{' '}
                    <b>{plan.clearAllDate.toLocaleDateString(undefined, { dateStyle: 'medium' })}</b>.
                  </>
                ) : (
                  <>
                    Putting <b>{formatMoney(plan.monthlySurplus, currency)}</b> a month toward debt
                    clears everything by{' '}
                    <b>{plan.clearAllDate.toLocaleDateString(undefined, { dateStyle: 'medium' })}</b>.
                  </>
                )}
              </p>
            ) : (
              <p className="plan-lead">
                Nothing is spare this month, so these dates are on hold. Freeing up{' '}
                <b>{formatMoney(plan.requiredMonthly || plan.totalOutstanding / 6, currency)}</b> a
                month would start clearing {formatMoney(plan.totalOutstanding, currency)}.
              </p>
            )}

            {plan.overcommitted && (
              <div className="banner banner-warn" style={{ marginTop: 0, marginBottom: 14 }}>
                ⚖️ You've promised {formatMoney(plan.committed, currency)} a month but only have{' '}
                {formatMoney(plan.monthlySurplus, currency)} spare — {formatMoney(plan.shortBy, currency)}
                {' '}short. Either slow the pace or free up the difference.
              </div>
            )}

            <ol className="plan-list">
              {plan.order.map((step, i) => (
                <li key={step.debt.id} className="plan-step">
                  <span className="plan-num">{i + 1}</span>
                  <div>
                    <div className="plan-person">
                      {step.person} · {formatMoney(step.outstanding, currency)}
                    </div>
                    <div className="muted plan-when">
                      {step.planned && (
                        <span className="pace-tag">
                          {step.planPercent ? `${step.planPercent}% a month` : 'your pace'} ·{' '}
                          {formatMoney(step.perMonth, currency)}
                        </span>
                      )}
                      {step.clearDate
                        ? `Clears ${step.clearDate.toLocaleDateString(undefined, { dateStyle: 'medium' })} · ${step.monthsToClear} ${step.monthsToClear === 1 ? 'month' : 'months'}`
                        : 'Needs money set aside first'}
                      {step.lateBy > 0 && (
                        <span className="late-flag"> · {step.lateBy} days past the agreed date</span>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ol>

            {!plan.clearsEverythingOnTime && plan.requiredMonthly > plan.monthlySurplus && (
              <p className="plan-foot">
                To meet every agreed date you'd need{' '}
                <b>{formatMoney(plan.requiredMonthly, currency)}</b> a month. Better to agree a new
                date now than to miss one quietly.
              </p>
            )}
          </div>
        </>
      )}

      <div className="page-header" style={{ marginTop: 18, marginBottom: 8 }}>
        <h2 className="section-title" style={{ margin: 0 }}>
          {showSettled ? 'All debts' : 'Open debts'}
        </h2>
        {!form && (
          <button className="btn btn-ghost" onClick={() => setForm({})}>
            + Add
          </button>
        )}
      </div>

      {form && (
        <DebtForm
          initial={form.id ? form : null}
          defaultCurrency={currency}
          onSave={saveDebt}
          onCancel={() => setForm(null)}
        />
      )}

      {visible.length === 0 && !form && (
        <div className="empty">
          No {currency} debts recorded. Tap <b>+ Add</b> when you lend or borrow money.
        </div>
      )}

      {visible.map((item) => (
        <DebtCard
          key={item.debt.id}
          item={item}
          isRepaying={repaying?.debt.id === item.debt.id}
          onRepay={() => setRepaying(item)}
          onEdit={() => setForm(item.debt)}
          onDelete={() => confirmDelete(item)}
        >
          {repaying?.debt.id === item.debt.id && (
            <RepaymentForm
              item={item}
              accounts={accounts}
              onSave={saveRepayment}
              onCancel={() => setRepaying(null)}
            />
          )}
        </DebtCard>
      ))}

      {summary.settled.length > 0 && (
        <button
          className="btn btn-ghost btn-block"
          style={{ marginTop: 12 }}
          onClick={() => setShowSettled((v) => !v)}
        >
          {showSettled
            ? 'Hide settled'
            : `Show ${summary.settled.length} settled ${summary.settled.length === 1 ? 'debt' : 'debts'}`}
        </button>
      )}
    </div>
  )
}
