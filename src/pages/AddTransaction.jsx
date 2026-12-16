import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useData } from '../context/DataContext'
import { TX_TYPES } from '../utils/constants'
import { currencySymbol, formatMoney } from '../utils/currency'
import CurrencyPicker from '../components/CurrencyPicker'
import { txDate } from '../utils/finance'
import { frequentTransactions } from '../utils/coach'
import { describeAiError, isAiAvailable, scanReceipt } from '../lib/ai'

const TYPE_ORDER = ['expense', 'income', 'transfer', 'exchange']

function todayInput() {
  const d = new Date()
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 10)
}

function dateInput(value) {
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return todayInput()
  const local = new Date(d)
  local.setMinutes(local.getMinutes() - local.getTimezoneOffset())
  return local.toISOString().slice(0, 10)
}

export default function AddTransaction() {
  const navigate = useNavigate()
  const { id } = useParams()
  const {
    accounts,
    categories,
    funds,
    transactions,
    loading,
    settings,
    currency,
    currencies,
    addTransaction,
    updateTransaction,
  } = useData()

  // A home-screen shortcut can launch the form without an in-app back entry.
  function leaveForm() {
    if (window.history.state?.idx > 0) navigate(-1)
    else navigate('/', { replace: true })
  }

  const editing = Boolean(id)
  const existing = editing ? transactions.find((t) => t.id === id) : null

  const [type, setType] = useState('expense')
  const [amount, setAmount] = useState('')
  const [toAmount, setToAmount] = useState('') // exchange target amount
  const [scopeCurrency, setScopeCurrency] = useState(currency)
  const [accountId, setAccountId] = useState('')
  const [toAccountId, setToAccountId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [date, setDate] = useState(todayInput())
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [prefilled, setPrefilled] = useState(false)
  const [fundId, setFundId] = useState('')
  const [scanning, setScanning] = useState(false)
  const [scanNote, setScanNote] = useState('')

  // Exchanging money is only a thing you can do when you keep two currencies.
  // For everyone else the tab could never be completed, so it isn't offered.
  const types = useMemo(
    () => TYPE_ORDER.filter((t) => t !== 'exchange' || currencies.length > 1),
    [currencies],
  )

  useEffect(() => {
    if (!types.includes(type)) setType('expense')
  }, [types, type])

  useEffect(() => {
    if (!editing && !loading) setScopeCurrency(currency)
  }, [currency, editing, loading])

  const scopedAccounts = useMemo(
    () => accounts.filter((a) => a.currency === scopeCurrency),
    [accounts, scopeCurrency],
  )
  const kindCategories = useMemo(
    () => categories.filter((c) => c.kind === type),
    [categories, type],
  )
  const scopedFunds = useMemo(
    () => funds.filter((f) => f.currency === scopeCurrency),
    [funds, scopeCurrency],
  )

  // Things bought often enough to be worth one tap. Not shown while editing -
  // there is already a transaction in the form.
  const repeats = useMemo(
    () => (editing ? [] : frequentTransactions(scopeCurrency, transactions)),
    [editing, scopeCurrency, transactions],
  )

  const canScan = isAiAvailable && settings.aiEnabled === true && !editing

  function applyRepeat(item) {
    setType(item.type)
    setAmount(String(item.amount))
    setAccountId(item.accountId)
    setCategoryId(item.categoryId)
    setFundId('')
    setError('')
    setScanNote('')
  }

  async function handleReceipt(event) {
    const file = event.target.files?.[0]
    event.target.value = '' // let the same photo be picked again after a retry
    if (!file) return

    setScanning(true)
    setError('')
    setScanNote('')
    try {
      const draft = await scanReceipt(file, { categories, currency: scopeCurrency, currencies })
      setType('expense')
      if (draft.currency) setScopeCurrency(draft.currency)
      if (draft.amount) setAmount(String(draft.amount))
      if (draft.date) setDate(draft.date)
      if (draft.categoryId) setCategoryId(draft.categoryId)
      if (draft.merchant) setNote(draft.merchant)

      // Say plainly what it could not work out, so nothing silently stays wrong.
      const missing = []
      if (!draft.amount) missing.push('the total')
      if (!draft.categoryId) missing.push('a category')
      setScanNote(
        missing.length
          ? `Couldn't read ${missing.join(' or ')} — fill that in and check the rest.`
          : draft.confidence === 'low'
            ? 'The photo was hard to read — check the amount before saving.'
            : 'Filled in from the receipt. Check it, then save.',
      )
    } catch (err) {
      setError(describeAiError(err))
    } finally {
      setScanning(false)
    }
  }

  // Load the existing transaction into the form once it arrives from Firestore.
  useEffect(() => {
    if (!existing || prefilled) return
    setType(existing.type)
    setScopeCurrency(existing.currency || existing.fromCurrency || currency)
    setAmount(String(existing.type === 'exchange' ? existing.fromAmount : existing.amount))
    if (existing.type === 'exchange') setToAmount(String(existing.toAmount ?? ''))
    setAccountId(existing.accountId || existing.fromAccountId || '')
    setToAccountId(existing.toAccountId || '')
    setCategoryId(existing.categoryId || '')
    setDate(dateInput(txDate(existing)))
    setNote(existing.note || '')
    setFundId(existing.fundId || '')
    setPrefilled(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existing, prefilled])

  // Keep the dependent selections valid as type or currency scope changes.
  // Selections that are still valid are preserved rather than reset, so loading
  // an existing transaction for edit doesn't wipe its own account and category.
  useEffect(() => {
    setError('')
    const keepValid = (list) => (current) =>
      list.some((item) => item.id === current) ? current : list[0]?.id || ''

    if (type === 'income' || type === 'expense') {
      setAccountId(keepValid(scopedAccounts))
      setCategoryId(keepValid(kindCategories))
    } else if (type === 'transfer') {
      setAccountId(keepValid(scopedAccounts))
      setToAccountId((current) =>
        scopedAccounts.some((a) => a.id === current) ? current : scopedAccounts[1]?.id || '',
      )
    } else if (type === 'exchange') {
      // Default the two sides to the first two currencies this person uses,
      // whichever those are, so the form opens on a usable pair.
      const [firstCurrency, secondCurrency] = currencies
      setAccountId((current) =>
        accounts.some((a) => a.id === current)
          ? current
          : accounts.find((a) => a.currency === firstCurrency)?.id || '',
      )
      setToAccountId((current) =>
        accounts.some((a) => a.id === current)
          ? current
          : accounts.find((a) => a.currency === secondCurrency)?.id || '',
      )
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, scopeCurrency, accounts.length, categories.length])

  const fromAccount = accounts.find((a) => a.id === accountId)
  const toAccount = accounts.find((a) => a.id === toAccountId)
  const rate =
    type === 'exchange' && Number(amount) > 0 && Number(toAmount) > 0
      ? (Number(toAmount) / Number(amount)).toFixed(6)
      : null

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    const amt = Number(amount)
    if (!amt || amt <= 0) return setError('Enter an amount greater than zero.')

    let payload
    if (type === 'income' || type === 'expense') {
      if (!accountId) return setError('Pick an account.')
      if (!categoryId) return setError('Pick a category.')
      // Tagging a fund marks this as earmarked money: it moves the balance but is
      // never counted as income, expense or savings. Writing null rather than
      // omitting it means clearing the fund on an edit actually clears it.
      payload = {
        type, amount: amt, currency: scopeCurrency, accountId, categoryId, note, date,
        fundId: fundId || null,
      }
    } else if (type === 'transfer') {
      if (!accountId || !toAccountId) return setError('Pick both accounts.')
      if (accountId === toAccountId) return setError('Choose two different accounts.')
      payload = {
        type,
        amount: amt,
        currency: scopeCurrency,
        fromAccountId: accountId,
        toAccountId,
        note,
        date,
      }
    } else {
      // exchange
      const toAmt = Number(toAmount)
      if (!toAmt || toAmt <= 0) return setError('Enter the received amount.')
      if (!fromAccount || !toAccount) return setError('Pick both accounts.')
      if (fromAccount.currency === toAccount.currency)
        return setError('Exchange must be between two different currencies.')
      payload = {
        type,
        fromAccountId: accountId,
        fromCurrency: fromAccount.currency,
        fromAmount: amt,
        toAccountId,
        toCurrency: toAccount.currency,
        toAmount: toAmt,
        rate: Number(rate),
        note,
        date,
      }
    }

    // A repayment stays linked to its debt through an edit — and an opening
    // movement stays marked as one, or the debt it opened would start counting it
    // as extra borrowing and read as twice its size.
    if (existing?.debtId) payload.debtId = existing.debtId
    if (existing?.debtOpening) payload.debtOpening = true

    setBusy(true)
    try {
      if (editing) await updateTransaction(id, payload)
      else await addTransaction(payload)
      if (editing) leaveForm()
      else navigate('/', { replace: true })
    } catch (err) {
      setError('Could not save. ' + (err?.message || ''))
      setBusy(false)
    }
  }

  const isIE = type === 'income' || type === 'expense'

  // Never let an edit submit before the original has loaded — the form would
  // otherwise overwrite the transaction with its empty defaults.
  if (editing && !prefilled) {
    return (
      <div className="center-screen">
        {existing === undefined && !loading ? (
          <div className="empty">
            That transaction no longer exists.
            <br />
            <button className="btn btn-ghost" style={{ marginTop: 12 }} onClick={() => navigate('/history')}>
              Back to history
            </button>
          </div>
        ) : (
          <div className="spinner" />
        )}
      </div>
    )
  }

  return (
    <div className="page form-page">
      <div className="page-header">
        <h1 className="page-title">{editing ? 'Edit' : 'Add'}</h1>
        <button className="btn btn-ghost" onClick={leaveForm}>
          Cancel
        </button>
      </div>

      {/* Scan a receipt instead of typing it. */}
      {canScan && (
        <div className="scan-row">
          <label className={`btn btn-ghost scan-btn ${scanning ? 'busy' : ''}`}>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleReceipt}
              disabled={scanning}
              hidden
            />
            {scanning ? '📷 Reading receipt…' : '📷 Scan a receipt'}
          </label>
        </div>
      )}

      {scanNote && <div className="banner banner-good scan-note">{scanNote}</div>}

      {/* One tap for the things bought most often. */}
      {repeats.length > 0 && (
        <div className="field repeats">
          <label>Again</label>
          <div className="chip-grid">
            {repeats.map((item) => {
              const category = categories.find((c) => c.id === item.categoryId)
              return (
                <button
                  type="button"
                  key={item.key}
                  className="chip repeat-chip"
                  onClick={() => applyRepeat(item)}
                >
                  <span>{category?.emoji || '💳'}</span>
                  <span className="repeat-name">{category?.name || 'Uncategorized'}</span>
                  <span className="repeat-amount">
                    {formatMoney(item.amount, scopeCurrency)}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      <div className="type-tabs" role="group" aria-label="What kind of entry">
        {types.map((t) => (
          <button
            type="button"
            key={t}
            className={`type-tab ${type === t ? `active ${t}` : ''}`}
            aria-pressed={type === t}
            onClick={() => setType(t)}
          >
            <span className="emoji">{TX_TYPES[t].emoji}</span>
            {TX_TYPES[t].label}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit}>
        {/* Currency scope for income/expense/transfer */}
        {type !== 'exchange' && (
          <CurrencyPicker value={scopeCurrency} onChange={setScopeCurrency} />
        )}

        {/* Amount */}
        <div className="field">
          <label>{type === 'exchange' ? `Amount sent (${fromAccount?.currency || ''})` : 'Amount'}</label>
          <div style={{ position: 'relative' }}>
            <input
              className="input amount-input"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={`${type === 'exchange' ? currencySymbol(fromAccount?.currency) : currencySymbol(scopeCurrency)} 0`}
              autoFocus
            />
          </div>
        </div>

        {/* Exchange: received amount */}
        {type === 'exchange' && (
          <div className="field">
            <label>Amount received ({toAccount?.currency || ''})</label>
            <input
              className="input amount-input"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={toAmount}
              onChange={(e) => setToAmount(e.target.value)}
              placeholder={`${currencySymbol(toAccount?.currency)} 0`}
            />
            {rate && (
              <p className="muted" style={{ fontSize: '0.8rem', marginTop: 6 }}>
                Rate: 1 {fromAccount?.currency} = {rate} {toAccount?.currency}
              </p>
            )}
          </div>
        )}

        {/* Income / Expense: account + category */}
        {isIE && (
          <>
            <div className="field">
              <label>From / To account</label>
              <div className="chip-grid">
                {scopedAccounts.map((a) => (
                  <button
                    type="button"
                    key={a.id}
                    className={`chip ${accountId === a.id ? 'active' : ''}`}
                    aria-pressed={accountId === a.id}
                    onClick={() => setAccountId(a.id)}
                  >
                    <span className="dot" style={{ background: a.color }} /> {a.name}
                  </button>
                ))}
                {!scopedAccounts.length && <span className="muted">No {scopeCurrency} accounts — add one in Settings.</span>}
              </div>
            </div>
            <div className="field">
              <label>Category</label>
              <div className="chip-grid">
                {kindCategories.map((c) => (
                  <button
                    type="button"
                    key={c.id}
                    className={`chip ${categoryId === c.id ? 'active' : ''}`}
                    aria-pressed={categoryId === c.id}
                    onClick={() => setCategoryId(c.id)}
                  >
                    {c.emoji} {c.name}
                  </button>
                ))}
                {!kindCategories.length && <span className="muted">No {type} categories — add one in Settings.</span>}
              </div>
            </div>

            {scopedFunds.length > 0 && (
              <div className="field">
                <label>Earmarked for</label>
                <div className="chip-grid">
                  <button
                    type="button"
                    className={`chip ${fundId === '' ? 'active' : ''}`}
                    aria-pressed={fundId === ''}
                    onClick={() => setFundId('')}
                  >
                    My own money
                  </button>
                  {scopedFunds.map((f) => (
                    <button
                      type="button"
                      key={f.id}
                      className={`chip ${fundId === f.id ? 'active' : ''}`}
                      aria-pressed={fundId === f.id}
                      onClick={() => setFundId(f.id)}
                    >
                      <span className="dot" style={{ background: f.color }} /> 🔒 {f.name}
                    </button>
                  ))}
                </div>
                {fundId && (
                  <p className="muted" style={{ fontSize: '0.78rem', marginTop: 6 }}>
                    Won't count as {type === 'income' ? 'income or savings' : 'a spending expense'} —
                    it moves your balance only.
                  </p>
                )}
              </div>
            )}
          </>
        )}

        {/* Transfer: two accounts same currency */}
        {type === 'transfer' && (
          <>
            <div className="field">
              <label>From</label>
              <div className="chip-grid">
                {scopedAccounts.map((a) => (
                  <button
                    type="button"
                    key={a.id}
                    className={`chip ${accountId === a.id ? 'active' : ''}`}
                    aria-pressed={accountId === a.id}
                    onClick={() => setAccountId(a.id)}
                  >
                    <span className="dot" style={{ background: a.color }} /> {a.name}
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <label>To</label>
              <div className="chip-grid">
                {scopedAccounts.map((a) => (
                  <button
                    type="button"
                    key={a.id}
                    className={`chip ${toAccountId === a.id ? 'active' : ''}`}
                    aria-pressed={toAccountId === a.id}
                    onClick={() => setToAccountId(a.id)}
                  >
                    <span className="dot" style={{ background: a.color }} /> {a.name}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {/* Exchange: from any-currency account, to other-currency account */}
        {type === 'exchange' && (
          <>
            <div className="field">
              <label>From account</label>
              <div className="chip-grid">
                {accounts.map((a) => (
                  <button
                    type="button"
                    key={a.id}
                    className={`chip ${accountId === a.id ? 'active' : ''}`}
                    aria-pressed={accountId === a.id}
                    onClick={() => setAccountId(a.id)}
                  >
                    <span className="dot" style={{ background: a.color }} /> {a.name}
                    <span className="badge" style={{ marginLeft: 4 }}>{a.currency}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <label>To account</label>
              <div className="chip-grid">
                {accounts
                  .filter((a) => a.currency !== fromAccount?.currency)
                  .map((a) => (
                    <button
                      type="button"
                      key={a.id}
                      className={`chip ${toAccountId === a.id ? 'active' : ''}`}
                      aria-pressed={toAccountId === a.id}
                      onClick={() => setToAccountId(a.id)}
                    >
                      <span className="dot" style={{ background: a.color }} /> {a.name}
                      <span className="badge" style={{ marginLeft: 4 }}>{a.currency}</span>
                    </button>
                  ))}
              </div>
            </div>
          </>
        )}

        {/* Date & note */}
        <div className="field">
          <label>Date</label>
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="field">
          <label>Note (optional)</label>
          <textarea className="textarea" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note…" />
        </div>

        {error && <div className="error-text">{error}</div>}

        <button className="btn btn-primary btn-block" type="submit" disabled={busy} style={{ marginTop: 8 }}>
          {busy ? 'Saving…' : editing ? 'Save changes' : `Save ${TX_TYPES[type].label}`}
        </button>
      </form>
    </div>
  )
}
