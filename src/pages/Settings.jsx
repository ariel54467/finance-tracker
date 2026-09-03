import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { formatMoney, CURRENCY_CODES, CURRENCIES, currencySymbol } from '../utils/currency'
import { accountBalance } from '../utils/finance'
import {
  ACCOUNT_TYPES,
  EMOJI_CHOICES,
  FREQUENCIES,
  FREQUENCY_KEYS,
  PALETTE,
  WEEKDAYS,
} from '../utils/constants'
import { fxRate, monthlyEquivalent, nextOccurrence } from '../utils/coach'

function ColorPicker({ value, onChange }) {
  return (
    <div className="color-swatches">
      {PALETTE.map((c) => (
        <span
          key={c}
          className={`swatch ${value === c ? 'active' : ''}`}
          style={{ background: c }}
          onClick={() => onChange(c)}
        />
      ))}
    </div>
  )
}

function AccountForm({ initial, onSave, onCancel }) {
  const [name, setName] = useState(initial?.name || '')
  const [currency, setCurrency] = useState(initial?.currency || 'IDR')
  const [type, setType] = useState(initial?.type || 'cash')
  const [color, setColor] = useState(initial?.color || PALETTE[0])

  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <div className="field">
        <label>Account name</label>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Cathay Bank" />
      </div>
      <div className="field">
        <label>Currency</label>
        <div className="segmented full">
          {CURRENCY_CODES.map((c) => (
            <button key={c} className={currency === c ? 'active' : ''} onClick={() => setCurrency(c)}>
              {c}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <label>Type</label>
        <div className="chip-grid">
          {ACCOUNT_TYPES.map((t) => (
            <button key={t.key} className={`chip ${type === t.key ? 'active' : ''}`} onClick={() => setType(t.key)}>
              {t.emoji} {t.label}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <label>Color</label>
        <ColorPicker value={color} onChange={setColor} />
      </div>
      <div className="btn-row">
        <button className="btn btn-ghost" style={{ flex: 1 }} onClick={onCancel}>
          Cancel
        </button>
        <button
          className="btn btn-primary"
          style={{ flex: 1 }}
          disabled={!name.trim()}
          onClick={() => onSave({ name: name.trim(), currency, type, color })}
        >
          Save
        </button>
      </div>
    </div>
  )
}

function CategoryForm({ initial, onSave, onCancel }) {
  const [name, setName] = useState(initial?.name || '')
  const [kind, setKind] = useState(initial?.kind || 'expense')
  const [emoji, setEmoji] = useState(initial?.emoji || '💳')
  const [color, setColor] = useState(initial?.color || PALETTE[0])

  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <div className="field">
        <label>Category name</label>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Groceries" />
      </div>
      <div className="field">
        <label>Kind</label>
        <div className="segmented full">
          <button className={kind === 'income' ? 'active' : ''} onClick={() => setKind('income')}>
            Income
          </button>
          <button className={kind === 'expense' ? 'active' : ''} onClick={() => setKind('expense')}>
            Expense
          </button>
        </div>
      </div>
      <div className="field">
        <label>Icon</label>
        <div className="chip-grid">
          {EMOJI_CHOICES.map((e) => (
            <button
              key={e}
              className={`chip ${emoji === e ? 'active' : ''}`}
              style={{ fontSize: '1.1rem', padding: '6px 10px' }}
              onClick={() => setEmoji(e)}
            >
              {e}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <label>Color</label>
        <ColorPicker value={color} onChange={setColor} />
      </div>
      <div className="btn-row">
        <button className="btn btn-ghost" style={{ flex: 1 }} onClick={onCancel}>
          Cancel
        </button>
        <button
          className="btn btn-primary"
          style={{ flex: 1 }}
          disabled={!name.trim()}
          onClick={() => onSave({ name: name.trim(), kind, emoji, color })}
        >
          Save
        </button>
      </div>
    </div>
  )
}

function RecurringForm({ initial, accounts, categories, defaultCurrency, onSave, onCancel }) {
  const [name, setName] = useState(initial?.name || '')
  const [kind, setKind] = useState(initial?.kind || 'expense')
  const [amount, setAmount] = useState(initial?.amount ?? '')
  const [currency, setCurrency] = useState(initial?.currency || defaultCurrency)
  const [frequency, setFrequency] = useState(initial?.frequency || 'monthly')
  const [dayOfMonth, setDayOfMonth] = useState(initial?.dayOfMonth ?? 1)
  const [weekday, setWeekday] = useState(initial?.weekday ?? 1)
  const [accountId, setAccountId] = useState(initial?.accountId || '')
  const [categoryId, setCategoryId] = useState(initial?.categoryId || '')

  const scopedAccounts = accounts.filter((a) => a.currency === currency)
  const kindCategories = categories.filter((c) => c.kind === kind)
  const valid = name.trim() && Number(amount) > 0

  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <div className="field">
        <label>Name</label>
        <input
          className="input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Rent, Netflix, Salary"
        />
      </div>

      <div className="field">
        <label>Kind</label>
        <div className="segmented full">
          <button className={kind === 'expense' ? 'active' : ''} onClick={() => setKind('expense')}>
            Bill
          </button>
          <button className={kind === 'income' ? 'active' : ''} onClick={() => setKind('income')}>
            Income
          </button>
        </div>
      </div>

      <div className="field">
        <label>Currency</label>
        <div className="segmented full">
          {CURRENCY_CODES.map((c) => (
            <button key={c} className={currency === c ? 'active' : ''} onClick={() => setCurrency(c)}>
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
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder={`${currencySymbol(currency)} 0`}
        />
      </div>

      <div className="field">
        <label>How often</label>
        <div className="segmented full">
          {FREQUENCY_KEYS.map((f) => (
            <button key={f} className={frequency === f ? 'active' : ''} onClick={() => setFrequency(f)}>
              {FREQUENCIES[f].label}
            </button>
          ))}
        </div>
      </div>

      {frequency === 'weekly' ? (
        <div className="field">
          <label>Which day</label>
          <div className="chip-grid">
            {WEEKDAYS.map((day, i) => (
              <button
                key={day}
                className={`chip ${weekday === i ? 'active' : ''}`}
                onClick={() => setWeekday(i)}
              >
                {day.slice(0, 3)}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="field">
          <label>Day of the month</label>
          <input
            className="input"
            type="number"
            min="1"
            max="31"
            value={dayOfMonth}
            onChange={(e) => setDayOfMonth(Number(e.target.value))}
          />
          <p className="muted" style={{ fontSize: '0.78rem', marginTop: 6 }}>
            A day later than a short month has falls on that month's last day.
          </p>
        </div>
      )}

      <div className="field">
        <label>Account</label>
        <div className="chip-grid">
          {scopedAccounts.map((a) => (
            <button
              key={a.id}
              className={`chip ${accountId === a.id ? 'active' : ''}`}
              onClick={() => setAccountId(a.id)}
            >
              <span className="dot" style={{ background: a.color }} /> {a.name}
            </button>
          ))}
          {!scopedAccounts.length && <span className="muted">No {currency} accounts yet.</span>}
        </div>
      </div>

      <div className="field">
        <label>Category</label>
        <div className="chip-grid">
          {kindCategories.map((c) => (
            <button
              key={c.id}
              className={`chip ${categoryId === c.id ? 'active' : ''}`}
              onClick={() => setCategoryId(c.id)}
            >
              {c.emoji} {c.name}
            </button>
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
              kind,
              amount: Number(amount),
              currency,
              frequency,
              dayOfMonth: frequency === 'weekly' ? null : Number(dayOfMonth),
              weekday: frequency === 'weekly' ? Number(weekday) : null,
              accountId,
              categoryId,
              active: true,
              startDate: initial?.startDate || new Date(),
            })
          }
        >
          Save
        </button>
      </div>
    </div>
  )
}

// The app derives an exchange rate from exchanges you have actually made, since
// that is the rate you really got, fees included. This is the manual override for
// when you haven't exchanged yet, or the last one isn't representative.
function ExchangeRate({ settings, transactions, onSave }) {
  const [from, to] = CURRENCY_CODES
  const derived = fxRate(from, to, transactions, {})
  const stored = settings.fxRates?.[`${from}_${to}`]
  const [value, setValue] = useState(stored ?? '')
  const [saved, setSaved] = useState(false)

  const active = fxRate(from, to, transactions, settings)

  function save(next) {
    onSave({ fxRates: { ...(settings.fxRates || {}), [`${from}_${to}`]: next } })
    setSaved(true)
    setTimeout(() => setSaved(false), 1800)
  }

  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <p className="muted" style={{ fontSize: '0.82rem', marginBottom: 12 }}>
        Used to show one combined total across both currencies. Normally taken from the
        last exchange you recorded — the rate you actually got. Set it here only if you
        haven't exchanged yet, or that rate isn't representative.
      </p>

      <div className="field">
        <label>
          1 {from} = ? {to}
        </label>
        <input
          className="input"
          type="number"
          min="0"
          step="any"
          inputMode="decimal"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={derived.rate ? String(Number(derived.rate.toFixed(8))) : 'e.g. 0.002'}
        />
      </div>

      <p className="muted" style={{ fontSize: '0.8rem', marginBottom: 12 }}>
        {active.rate === null ? (
          <>No rate yet — the combined total stays hidden until there is one.</>
        ) : active.source === 'manual' ? (
          <>Using your manual rate. 1 {from} = {Number(active.rate.toFixed(8))} {to}.</>
        ) : (
          <>
            Using the rate from your exchange on{' '}
            {active.date.toLocaleDateString(undefined, { dateStyle: 'medium' })}: 1 {from} ={' '}
            {Number(active.rate.toFixed(8))} {to}.
          </>
        )}
      </p>

      <div className="btn-row">
        {stored > 0 && (
          <button className="btn btn-ghost" style={{ flex: 1 }} onClick={() => { setValue(''); save(null) }}>
            Use my exchanges
          </button>
        )}
        <button
          className="btn btn-primary"
          style={{ flex: 1 }}
          disabled={!(Number(value) > 0)}
          onClick={() => save(Number(value))}
        >
          {saved ? 'Saved ✓' : 'Save rate'}
        </button>
      </div>
    </div>
  )
}

// Which income counts as money you can save out of. An allowance and a salary do;
// a birthday gift doesn't, and counting it would flatter the savings rate without
// saying anything about whether you're living within your means.
function RegularIncomePicker({ settings, categories, onSave }) {
  const incomeCats = categories.filter((c) => c.kind === 'income')
  // Unset means "all of them", so start with everything ticked.
  const configured = Array.isArray(settings.regularIncomeCategories)
    ? settings.regularIncomeCategories
    : incomeCats.map((c) => c.id)
  const [selected, setSelected] = useState(() => new Set(configured))
  const [saved, setSaved] = useState(false)

  function toggle(id) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function save() {
    onSave({ regularIncomeCategories: [...selected] })
    setSaved(true)
    setTimeout(() => setSaved(false), 1800)
  }

  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <p className="muted" style={{ fontSize: '0.82rem', marginBottom: 12 }}>
        Your savings are measured against these — normally your monthly allowance and
        your salary. Leave out gifts and one-off money so they don't make your savings
        look better than they are.
      </p>
      {incomeCats.length === 0 && <div className="empty">No income categories yet.</div>}
      <div className="chip-grid">
        {incomeCats.map((c) => (
          <button
            key={c.id}
            className={`chip ${selected.has(c.id) ? 'active' : ''}`}
            onClick={() => toggle(c.id)}
          >
            {c.emoji} {c.name}
          </button>
        ))}
      </div>
      {selected.size === 0 && incomeCats.length > 0 && (
        <p className="error-text" style={{ marginTop: 10 }}>
          With nothing selected, no income counts as savable and your savings will read
          as pure loss. Pick at least one.
        </p>
      )}
      {incomeCats.length > 0 && (
        <button
          className="btn btn-primary btn-block"
          style={{ marginTop: 12 }}
          disabled={selected.size === 0}
          onClick={save}
        >
          {saved ? 'Saved ✓' : 'Save savings basis'}
        </button>
      )}
    </div>
  )
}

function BudgetGoals({ settings, onSave }) {
  const [budgets, setBudgets] = useState(() => ({ ...(settings.budgets || {}) }))
  const [targets, setTargets] = useState(() => ({ ...(settings.savingsTargets || {}) }))
  const [saved, setSaved] = useState(false)

  function save() {
    onSave({
      budgets: Object.fromEntries(CURRENCY_CODES.map((c) => [c, Number(budgets[c]) || 0])),
      savingsTargets: Object.fromEntries(CURRENCY_CODES.map((c) => [c, Number(targets[c]) || 0])),
    })
    setSaved(true)
    setTimeout(() => setSaved(false), 1800)
  }

  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <p className="muted" style={{ fontSize: '0.82rem', marginBottom: 12 }}>
        Set a monthly spending limit and a savings goal for each currency. Home will warn you when
        you get close to or exceed the limit.
      </p>
      {CURRENCY_CODES.map((c) => (
        <div key={c} style={{ marginBottom: 12 }}>
          <div className="muted" style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: 6 }}>
            {CURRENCIES[c].label} ({c})
          </div>
          <div className="goal-grid">
            <div className="field" style={{ margin: 0 }}>
              <label>Monthly budget</label>
              <input
                className="input"
                type="number"
                min="0"
                inputMode="decimal"
                placeholder={`${currencySymbol(c)} 0`}
                value={budgets[c] ?? ''}
                onChange={(e) => setBudgets({ ...budgets, [c]: e.target.value })}
              />
            </div>
            <div className="field" style={{ margin: 0 }}>
              <label>Savings goal / mo</label>
              <input
                className="input"
                type="number"
                min="0"
                inputMode="decimal"
                placeholder={`${currencySymbol(c)} 0`}
                value={targets[c] ?? ''}
                onChange={(e) => setTargets({ ...targets, [c]: e.target.value })}
              />
            </div>
          </div>
        </div>
      ))}
      <button className="btn btn-primary btn-block" onClick={save}>
        {saved ? 'Saved ✓' : 'Save budget & goals'}
      </button>
    </div>
  )
}

function CategoryBudgetsEditor({ settings, categories, onSave }) {
  const [cur, setCur] = useState('IDR')
  const [map, setMap] = useState(() => structuredClone(settings.categoryBudgets || {}))
  const [saved, setSaved] = useState(false)
  const expenseCats = categories.filter((c) => c.kind === 'expense')

  function setVal(catId, value) {
    setMap((m) => ({ ...m, [cur]: { ...(m[cur] || {}), [catId]: value } }))
  }

  function save() {
    // Coerce to numbers and drop blanks/zeros per currency.
    const clean = {}
    for (const code of CURRENCY_CODES) {
      const entries = Object.entries(map[code] || {})
        .map(([id, v]) => [id, Number(v) || 0])
        .filter(([, v]) => v > 0)
      if (entries.length) clean[code] = Object.fromEntries(entries)
    }
    onSave({ categoryBudgets: clean })
    setSaved(true)
    setTimeout(() => setSaved(false), 1800)
  }

  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <p className="muted" style={{ fontSize: '0.82rem', marginBottom: 12 }}>
        Optional spending caps for individual expense categories (e.g. limit Food). Progress shows
        on the Insights tab and you’ll get a tip if you go over.
      </p>
      <div className="segmented full" style={{ marginBottom: 12 }}>
        {CURRENCY_CODES.map((c) => (
          <button key={c} className={cur === c ? 'active' : ''} onClick={() => setCur(c)}>
            {c}
          </button>
        ))}
      </div>
      {expenseCats.length === 0 && <div className="empty">No expense categories yet.</div>}
      {expenseCats.map((c) => (
        <div className="field" key={c.id} style={{ marginBottom: 10 }}>
          <label>
            {c.emoji} {c.name}
          </label>
          <input
            className="input"
            type="number"
            min="0"
            inputMode="decimal"
            placeholder={`${currencySymbol(cur)} 0 (no limit)`}
            value={map[cur]?.[c.id] ?? ''}
            onChange={(e) => setVal(c.id, e.target.value)}
          />
        </div>
      ))}
      {expenseCats.length > 0 && (
        <button className="btn btn-primary btn-block" onClick={save}>
          {saved ? 'Saved ✓' : 'Save category budgets'}
        </button>
      )}
    </div>
  )
}

export default function Settings() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const {
    accounts,
    categories,
    transactions,
    recurring,
    settings,
    currency,
    updateSettings,
    addRecurring,
    updateRecurring,
    deleteRecurring,
    addAccount,
    updateAccount,
    deleteAccount,
    addCategory,
    updateCategory,
    deleteCategory,
  } = useData()

  const [accountForm, setAccountForm] = useState(null) // null | {} | account
  const [categoryForm, setCategoryForm] = useState(null)
  const [recurringForm, setRecurringForm] = useState(null)

  async function handleLogout() {
    await logout()
    navigate('/login', { replace: true })
  }

  function saveAccount(data) {
    if (accountForm?.id) updateAccount(accountForm.id, data)
    else addAccount(data)
    setAccountForm(null)
  }
  function saveCategory(data) {
    if (categoryForm?.id) updateCategory(categoryForm.id, data)
    else addCategory(data)
    setCategoryForm(null)
  }

  function confirmDeleteAccount(acc) {
    if (window.confirm(`Delete "${acc.name}"? Existing transactions are kept but will show "—".`))
      deleteAccount(acc.id)
  }
  function confirmDeleteCategory(cat) {
    if (window.confirm(`Delete category "${cat.name}"?`)) deleteCategory(cat.id)
  }

  function saveRecurring(data) {
    if (recurringForm?.id) updateRecurring(recurringForm.id, data)
    else addRecurring(data)
    setRecurringForm(null)
  }
  function confirmDeleteRecurring(rule) {
    if (window.confirm(`Delete the scheduled "${rule.name}"? Past transactions stay.`))
      deleteRecurring(rule.id)
  }

  const incomeCats = categories.filter((c) => c.kind === 'income')
  const expenseCats = categories.filter((c) => c.kind === 'expense')

  return (
    <div className="page settings-page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-sub">{user?.displayName || user?.email}</p>
        </div>
      </div>

      {/* Budget & savings goals */}
      <h2 className="section-title" style={{ marginTop: 4 }}>
        Budget &amp; savings goals
      </h2>
      <BudgetGoals settings={settings} onSave={updateSettings} />

      <h2 className="section-title">What counts as savings</h2>
      <RegularIncomePicker settings={settings} categories={categories} onSave={updateSettings} />

      <h2 className="section-title">Exchange rate</h2>
      <ExchangeRate settings={settings} transactions={transactions} onSave={updateSettings} />

      <h2 className="section-title">Per-category budgets</h2>
      <CategoryBudgetsEditor settings={settings} categories={categories} onSave={updateSettings} />

      {/* Recurring bills & income */}
      <div className="page-header" style={{ marginTop: 18, marginBottom: 8 }}>
        <h2 className="section-title" style={{ margin: 0 }}>
          Recurring bills &amp; income
        </h2>
        {!recurringForm && (
          <button className="btn btn-ghost" onClick={() => setRecurringForm({})}>
            + Add
          </button>
        )}
      </div>
      <p className="muted" style={{ fontSize: '0.82rem', marginBottom: 10 }}>
        Rent, subscriptions, salary. These drive your safe-to-spend figure and the
        six-month forecast. Nothing is written to your ledger automatically — when one
        comes due, Home asks you to confirm it.
      </p>
      {recurringForm && (
        <RecurringForm
          initial={recurringForm.id ? recurringForm : null}
          accounts={accounts}
          categories={categories}
          defaultCurrency={currency}
          onSave={saveRecurring}
          onCancel={() => setRecurringForm(null)}
        />
      )}
      {recurring.length === 0 && !recurringForm && (
        <div className="empty">Nothing scheduled yet.</div>
      )}
      {CURRENCY_CODES.map((code) => {
        const list = recurring.filter((r) => r.currency === code)
        if (!list.length) return null
        return (
          <div key={code} style={{ marginBottom: 10 }}>
            <div className="muted" style={{ fontSize: '0.78rem', fontWeight: 700, margin: '6px 2px' }}>
              {CURRENCIES[code].label} ({code})
            </div>
            {list.map((rule) => {
              const next = nextOccurrence(rule)
              return (
                <div className="list-row" key={rule.id}>
                  <span className="tx-icon" style={{ width: 36, height: 36 }}>
                    {rule.kind === 'income' ? '⬇️' : '🧾'}
                  </span>
                  <div className="row-main">
                    <div className="row-title">
                      {rule.name}
                      {rule.active === false && <span className="badge">Paused</span>}
                    </div>
                    <div className="row-sub">
                      {formatMoney(rule.amount, rule.currency)} · {FREQUENCIES[rule.frequency]?.label}
                      {rule.frequency !== 'monthly' && (
                        <> · {formatMoney(monthlyEquivalent(rule), rule.currency)}/mo</>
                      )}
                      {next && ` · next ${next.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`}
                    </div>
                  </div>
                  <button
                    className="icon-btn"
                    onClick={() => updateRecurring(rule.id, { active: rule.active === false })}
                    aria-label={rule.active === false ? 'Resume' : 'Pause'}
                  >
                    {rule.active === false ? '▶️' : '⏸️'}
                  </button>
                  <button className="icon-btn" onClick={() => setRecurringForm(rule)}>
                    ✏️
                  </button>
                  <button className="icon-btn" onClick={() => confirmDeleteRecurring(rule)}>
                    🗑️
                  </button>
                </div>
              )
            })}
          </div>
        )
      })}

      {/* Accounts */}
      <div className="page-header" style={{ marginTop: 18, marginBottom: 8 }}>
        <h2 className="section-title" style={{ margin: 0 }}>
          Accounts
        </h2>
        {!accountForm && (
          <button className="btn btn-ghost" onClick={() => setAccountForm({})}>
            + Add
          </button>
        )}
      </div>
      {accountForm && (
        <AccountForm initial={accountForm.id ? accountForm : null} onSave={saveAccount} onCancel={() => setAccountForm(null)} />
      )}
      {CURRENCY_CODES.map((code) => {
        const list = accounts.filter((a) => a.currency === code)
        if (!list.length) return null
        return (
          <div key={code} style={{ marginBottom: 10 }}>
            <div className="muted" style={{ fontSize: '0.78rem', fontWeight: 700, margin: '6px 2px' }}>
              {CURRENCIES[code].label} ({code})
            </div>
            {list.map((acc) => (
              <div className="list-row" key={acc.id}>
                <span className="dot" style={{ background: acc.color, width: 12, height: 12 }} />
                <div className="row-main">
                  <div className="row-title">{acc.name}</div>
                  <div className="row-sub">
                    {ACCOUNT_TYPES.find((t) => t.key === acc.type)?.label} ·{' '}
                    {formatMoney(accountBalance(acc.id, transactions), acc.currency)}
                  </div>
                </div>
                <button className="icon-btn" onClick={() => setAccountForm(acc)}>
                  ✏️
                </button>
                <button className="icon-btn" onClick={() => confirmDeleteAccount(acc)}>
                  🗑️
                </button>
              </div>
            ))}
          </div>
        )
      })}

      {/* Categories */}
      <div className="page-header" style={{ marginTop: 18, marginBottom: 8 }}>
        <h2 className="section-title" style={{ margin: 0 }}>
          Categories
        </h2>
        {!categoryForm && (
          <button className="btn btn-ghost" onClick={() => setCategoryForm({})}>
            + Add
          </button>
        )}
      </div>
      {categoryForm && (
        <CategoryForm initial={categoryForm.id ? categoryForm : null} onSave={saveCategory} onCancel={() => setCategoryForm(null)} />
      )}

      {[
        { title: 'Income', list: incomeCats },
        { title: 'Expense', list: expenseCats },
      ].map((group) => (
        <div key={group.title} style={{ marginBottom: 10 }}>
          <div className="muted" style={{ fontSize: '0.78rem', fontWeight: 700, margin: '6px 2px' }}>
            {group.title}
          </div>
          {group.list.length === 0 && <div className="empty">No {group.title.toLowerCase()} categories.</div>}
          {group.list.map((cat) => (
            <div className="list-row" key={cat.id}>
              <span className="tx-icon" style={{ width: 36, height: 36, background: `${cat.color}22` }}>
                {cat.emoji}
              </span>
              <div className="row-main">
                <div className="row-title">{cat.name}</div>
              </div>
              <button className="icon-btn" onClick={() => setCategoryForm(cat)}>
                ✏️
              </button>
              <button className="icon-btn" onClick={() => confirmDeleteCategory(cat)}>
                🗑️
              </button>
            </div>
          ))}
        </div>
      ))}

      <button className="btn btn-danger btn-block" style={{ marginTop: 22 }} onClick={handleLogout}>
        Log out
      </button>
    </div>
  )
}
