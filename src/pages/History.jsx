import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useData } from '../context/DataContext'
import TransactionList from '../components/TransactionList'
import { formatMoney } from '../utils/currency'
import { TX_TYPES } from '../utils/constants'
import CurrencyToggle from '../components/CurrencyToggle'
import { summarize, txDate } from '../utils/finance'

const TYPE_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'expense', label: 'Expense' },
  { key: 'income', label: 'Income' },
  { key: 'transfer', label: 'Transfer' },
  { key: 'exchange', label: 'Exchange' },
]

// Keep the DOM small without limiting search or financial totals.
function HistoryRows({ items, ...props }) {
  const [count, setCount] = useState(50)
  return (
    <>
      <TransactionList items={items.slice(0, count)} {...props} />
      {items.length > count && (
        <button className="btn btn-block history-more" onClick={() => setCount(count + 50)}>
          Show more ({items.length - count} remaining)
        </button>
      )}
    </>
  )
}

export default function History() {
  const navigate = useNavigate()
  const {
    accounts,
    categories,
    transactions,
    currency,
    loading,
    deleteTransaction,
  } = useData()

  const [search, setSearch] = useState('')
  const [type, setType] = useState('all')
  const [accountFilter, setAccountFilter] = useState(null)
  const accountId = accountFilter?.currency === currency ? accountFilter.id : 'all'
  const [categoryId, setCategoryId] = useState('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [showFilters, setShowFilters] = useState(false)

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase()
    const fromTime = from ? new Date(`${from}T00:00:00`).getTime() : null
    const toTime = to ? new Date(`${to}T23:59:59.999`).getTime() : null

    return transactions.filter((tx) => {
      // An exchange has no single `currency`; match either leg.
      const matchesCurrency =
        tx.currency === currency || tx.fromCurrency === currency || tx.toCurrency === currency
      if (!matchesCurrency) return false
      if (type !== 'all' && tx.type !== type) return false

      if (accountId !== 'all') {
        const touches =
          tx.accountId === accountId ||
          tx.fromAccountId === accountId ||
          tx.toAccountId === accountId
        if (!touches) return false
      }
      if (categoryId !== 'all' && tx.categoryId !== categoryId) return false

      const time = txDate(tx).getTime()
      if (fromTime !== null && time < fromTime) return false
      if (toTime !== null && time > toTime) return false

      if (needle) {
        const category = categories.find((c) => c.id === tx.categoryId)?.name || ''
        const account = accounts
          .filter((a) => [tx.accountId, tx.fromAccountId, tx.toAccountId].includes(a.id))
          .map((a) => a.name).join(' ')
        const haystack = `${tx.note || ''} ${category} ${account} ${tx.type}`.toLowerCase()
        if (!haystack.includes(needle)) return false
      }
      return true
    })
  }, [transactions, currency, type, accountId, categoryId, from, to, search, categories, accounts])

  // Totals for exactly what's on screen, so the numbers match the filter.
  const totals = useMemo(() => summarize(currency, filtered), [filtered, currency])

  const activeFilters =
    (type !== 'all' ? 1 : 0) +
    (accountId !== 'all' ? 1 : 0) +
    (categoryId !== 'all' ? 1 : 0) +
    (from ? 1 : 0) +
    (to ? 1 : 0)

  function clearFilters() {
    setSearch('')
    setType('all')
    setAccountFilter(null)
    setCategoryId('all')
    setFrom('')
    setTo('')
  }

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
    <div className="page">
      <div className="page-header">
        <div>
          <button className="btn btn-ghost btn-back" onClick={() => navigate('/')}>
            ← Home
          </button>
          <h1 className="page-title">History</h1>
          <p className="page-sub">
            {filtered.length} {filtered.length === 1 ? 'transaction' : 'transactions'}
            {activeFilters > 0 ? ' matching' : ''}
          </p>
        </div>
        <CurrencyToggle />
      </div>

      <div className="field" style={{ marginBottom: 10 }}>
        <input
          className="input"
          type="search"
          aria-label="Search transactions"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search notes, categories, accounts…"
        />
      </div>

      <div className="btn-row" style={{ marginBottom: 12 }}>
        <button
          className="btn btn-ghost"
          style={{ flex: 1 }}
          aria-expanded={showFilters}
          onClick={() => setShowFilters((v) => !v)}
        >
          {showFilters ? 'Hide filters' : 'Filters'}
          {activeFilters > 0 && <span className="badge" style={{ marginLeft: 6 }}>{activeFilters}</span>}
        </button>
        {(activeFilters > 0 || search) && (
          <button className="btn btn-ghost" style={{ flex: 1 }} onClick={clearFilters}>
            Reset filters
          </button>
        )}
      </div>

      {showFilters && (
        <div className="card" style={{ marginBottom: 12 }}>
          <div className="field">
            <label>Type</label>
            <div className="chip-grid">
              {TYPE_FILTERS.map((t) => (
                <button
                  key={t.key}
                  className={`chip ${type === t.key ? 'active' : ''}`}
                  aria-pressed={type === t.key}
                  onClick={() => setType(t.key)}
                >
                  {t.key === 'all' ? '' : `${TX_TYPES[t.key].emoji} `}
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label>Account</label>
            <div className="chip-grid">
              <button
                className={`chip ${accountId === 'all' ? 'active' : ''}`}
                aria-pressed={accountId === 'all'}
                onClick={() => setAccountFilter(null)}
              >
                All
              </button>
              {accounts
                .filter((a) => a.currency === currency)
                .map((a) => (
                  <button
                    key={a.id}
                    className={`chip ${accountId === a.id ? 'active' : ''}`}
                    aria-pressed={accountId === a.id}
                    onClick={() => setAccountFilter({ currency, id: a.id })}
                  >
                    <span className="dot" style={{ background: a.color }} /> {a.name}
                  </button>
                ))}
            </div>
          </div>

          <div className="field">
            <label>Category</label>
            <div className="chip-grid">
              <button
                className={`chip ${categoryId === 'all' ? 'active' : ''}`}
                aria-pressed={categoryId === 'all'}
                onClick={() => setCategoryId('all')}
              >
                All
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  className={`chip ${categoryId === c.id ? 'active' : ''}`}
                  aria-pressed={categoryId === c.id}
                  onClick={() => setCategoryId(c.id)}
                >
                  {c.emoji} {c.name}
                </button>
              ))}
            </div>
          </div>

          <div className="goal-grid">
            <div className="field" style={{ margin: 0 }}>
              <label>From</label>
              <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="field" style={{ margin: 0 }}>
              <label>To</label>
              <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
          </div>
        </div>
      )}

      <div className="summary-grid history-summary" style={{ marginBottom: 14 }}>
        <div className="card">
          <div className="summary-label">Income</div>
          <div className="summary-value income">{formatMoney(totals.income, currency)}</div>
        </div>
        <div className="card">
          <div className="summary-label">Expense</div>
          <div className="summary-value expense">{formatMoney(totals.expense, currency)}</div>
        </div>
        <div className="card">
          <div className="summary-label">Net</div>
          <div className={`summary-value ${totals.net < 0 ? 'expense' : 'income'}`}>
            {formatMoney(totals.net, currency)}
          </div>
        </div>
      </div>

      {filtered.some((tx) => tx.debtId || tx.fundId) && (
        <p className="muted history-note">Totals exclude debt payments, borrowing, lending and earmarked funds.</p>
      )}
      <HistoryRows
        key={JSON.stringify([currency, search, type, accountId, categoryId, from, to])}
        items={filtered}
        onDelete={handleDelete}
        onEdit={(tx) => navigate(`/edit/${tx.id}`)}
        emptyText={
          search || activeFilters
            ? 'Nothing matches those filters.'
            : 'No transactions yet. Tap + to add one.'
        }
      />
    </div>
  )
}
