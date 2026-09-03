import { useData } from '../context/DataContext'
import { formatMoney } from '../utils/currency'
import { txDate } from '../utils/finance'

function TransactionItem({ tx, accounts, categories, onDelete }) {
  const account = accounts.find((a) => a.id === tx.accountId)
  const fromAcc = accounts.find((a) => a.id === tx.fromAccountId)
  const toAcc = accounts.find((a) => a.id === tx.toAccountId)
  const category = categories.find((c) => c.id === tx.categoryId)
  const date = txDate(tx).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

  let icon = '💱'
  let iconBg = 'var(--transfer-bg)'
  let title = ''
  let sub = ''
  let amountClass = 'neutral'
  let amountText = ''

  if (tx.type === 'income') {
    icon = category?.emoji || '⬇️'
    iconBg = 'var(--income-bg)'
    title = category?.name || 'Income'
    sub = `${account?.name || '—'} · ${date}`
    amountClass = 'income'
    amountText = `+ ${formatMoney(tx.amount, tx.currency)}`
  } else if (tx.type === 'expense') {
    icon = category?.emoji || '⬆️'
    iconBg = 'var(--expense-bg)'
    title = category?.name || 'Expense'
    sub = `${account?.name || '—'} · ${date}`
    amountClass = 'expense'
    amountText = `- ${formatMoney(tx.amount, tx.currency)}`
  } else if (tx.type === 'transfer') {
    icon = '🔄'
    title = 'Transfer'
    sub = `${fromAcc?.name || '—'} → ${toAcc?.name || '—'} · ${date}`
    amountText = formatMoney(tx.amount, tx.currency)
  } else if (tx.type === 'exchange') {
    icon = '💱'
    title = 'Exchange'
    sub = `${fromAcc?.name || '—'} → ${toAcc?.name || '—'} · ${date}`
    amountText = `${formatMoney(tx.fromAmount, tx.fromCurrency)} → ${formatMoney(tx.toAmount, tx.toCurrency)}`
  }

  return (
    <div className="tx-item">
      <div className="tx-icon" style={{ background: iconBg }}>
        {icon}
      </div>
      <div className="tx-main">
        <div className="tx-title">{title}</div>
        <div className="tx-sub">
          {sub}
          {tx.note ? ` · ${tx.note}` : ''}
        </div>
      </div>
      <div className={`tx-amount ${amountClass}`}>{amountText}</div>
      {onDelete && (
        <button className="icon-btn" onClick={() => onDelete(tx)} aria-label="Delete">
          🗑️
        </button>
      )}
    </div>
  )
}

export default function TransactionList({ items, onDelete, emptyText = 'No transactions yet.' }) {
  const { accounts, categories } = useData()
  if (!items.length) return <div className="empty">{emptyText}</div>
  return (
    <div className="tx-list">
      {items.map((tx) => (
        <TransactionItem
          key={tx.id}
          tx={tx}
          accounts={accounts}
          categories={categories}
          onDelete={onDelete}
        />
      ))}
    </div>
  )
}
