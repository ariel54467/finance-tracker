import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useData } from '../context/DataContext'
import { TX_TYPES } from '../utils/constants'
import { CURRENCY_CODES, currencySymbol } from '../utils/currency'

const TYPE_ORDER = ['expense', 'income', 'transfer', 'exchange']

function todayInput() {
  const d = new Date()
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 10)
}

export default function AddTransaction() {
  const navigate = useNavigate()
  const { accounts, categories, currency, addTransaction } = useData()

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

  const scopedAccounts = useMemo(
    () => accounts.filter((a) => a.currency === scopeCurrency),
    [accounts, scopeCurrency],
  )
  const kindCategories = useMemo(
    () => categories.filter((c) => c.kind === type),
    [categories, type],
  )

  // Reset dependent selections when type or currency scope changes.
  useEffect(() => {
    setError('')
    if (type === 'income' || type === 'expense') {
      setAccountId(scopedAccounts[0]?.id || '')
      setCategoryId(kindCategories[0]?.id || '')
    } else if (type === 'transfer') {
      setAccountId(scopedAccounts[0]?.id || '')
      setToAccountId(scopedAccounts[1]?.id || '')
    } else if (type === 'exchange') {
      const idr = accounts.find((a) => a.currency === 'IDR')
      const ntd = accounts.find((a) => a.currency === 'NTD')
      setAccountId(idr?.id || '')
      setToAccountId(ntd?.id || '')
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
      payload = { type, amount: amt, currency: scopeCurrency, accountId, categoryId, note, date }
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

    setBusy(true)
    try {
      await addTransaction(payload)
      navigate('/')
    } catch (err) {
      setError('Could not save. ' + (err?.message || ''))
      setBusy(false)
    }
  }

  const isIE = type === 'income' || type === 'expense'

  return (
    <div className="page form-page">
      <div className="page-header">
        <h1 className="page-title">Add</h1>
        <button className="btn btn-ghost" onClick={() => navigate(-1)}>
          Cancel
        </button>
      </div>

      <div className="type-tabs">
        {TYPE_ORDER.map((t) => (
          <button
            key={t}
            className={`type-tab ${type === t ? `active ${t}` : ''}`}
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
          <div className="field">
            <label>Currency</label>
            <div className="segmented full">
              {CURRENCY_CODES.map((c) => (
                <button
                  type="button"
                  key={c}
                  className={scopeCurrency === c ? 'active' : ''}
                  onClick={() => setScopeCurrency(c)}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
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
                    onClick={() => setCategoryId(c.id)}
                  >
                    {c.emoji} {c.name}
                  </button>
                ))}
                {!kindCategories.length && <span className="muted">No {type} categories — add one in Settings.</span>}
              </div>
            </div>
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
          {busy ? 'Saving…' : `Save ${TX_TYPES[type].label}`}
        </button>
      </form>
    </div>
  )
}
