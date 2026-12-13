import { Pencil, Trash2 } from 'lucide-react'
import { useData } from '../context/DataContext'
import { formatMoney } from '../utils/currency'
import { isDebtOpening, txDate } from '../utils/finance'

// What a debt movement actually was, in the words someone would use out loud.
// "To Cici" doesn't say whether money was lent, repaid or borrowed; these do.
function debtTitle(tx, debt) {
  if (!debt) return tx.type === 'expense' ? 'Money lent' : 'Money received'
  const opening = isDebtOpening(tx)
  if (debt.direction === 'owed') {
    return tx.type === 'expense'
      ? `Lent to ${debt.person}`
      : `${debt.person} paid you back`
  }
  return tx.type === 'income'
    ? `Borrowed from ${debt.person}`
    : opening
      ? `Paid to ${debt.person}`
      : `Paid back ${debt.person}`
}

function TransactionItem({ tx, accounts, categories, debts, onDelete, onEdit }) {
  const account = accounts.find((a) => a.id === tx.accountId)
  const fromAcc = accounts.find((a) => a.id === tx.fromAccountId)
  const toAcc = accounts.find((a) => a.id === tx.toAccountId)
  const category = categories.find((c) => c.id === tx.categoryId)
  const debt = tx.debtId ? debts.find((d) => d.id === tx.debtId) : null
  const date = txDate(tx).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

  let icon = '💱'
  let iconBg = 'var(--transfer-bg)'
  let title = ''
  let sub = ''
  let amountClass = 'neutral'
  let amountText = ''

  if (tx.type === 'income') {
    icon = debt ? '🤝' : category?.emoji || '⬇️'
    iconBg = debt ? 'var(--transfer-bg)' : 'var(--income-bg)'
    title = debt ? debtTitle(tx, debt) : category?.name || 'Income'
    sub = `${account?.name || '—'} · ${date}`
    amountClass = debt ? 'neutral' : 'income'
    amountText = `+ ${formatMoney(tx.amount, tx.currency)}`
  } else if (tx.type === 'expense') {
    icon = debt ? '🤝' : category?.emoji || '⬆️'
    iconBg = debt ? 'var(--transfer-bg)' : 'var(--expense-bg)'
    title = debt ? debtTitle(tx, debt) : category?.name || 'Expense'
    sub = `${account?.name || '—'} · ${date}`
    amountClass = debt ? 'neutral' : 'expense'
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
        <div className="tx-title">
          {title}
          {debt && <span className="badge">Debt</span>}
          {tx.fundId && <span className="badge">Fund</span>}
        </div>
        <div className="tx-sub">
          {sub}
          {tx.note ? ` · ${tx.note}` : ''}
        </div>
      </div>
      <div className={`tx-amount ${amountClass}`}>{amountText}</div>
      {onEdit && (
        <button
          type="button"
          className="icon-btn"
          onClick={() => onEdit(tx)}
          aria-label={`Edit ${title}, ${amountText}, ${date}`}
        >
          <Pencil size={16} />
        </button>
      )}
      {onDelete && (
        <button
          type="button"
          className="icon-btn"
          onClick={() => onDelete(tx)}
          aria-label={`Delete ${title}, ${amountText}, ${date}`}
        >
          <Trash2 size={16} />
        </button>
      )}
    </div>
  )
}

export default function TransactionList({ items, onDelete, onEdit, emptyText = 'No transactions yet.' }) {
  const { accounts, categories, debts } = useData()
  if (!items.length) return <div className="empty">{emptyText}</div>
  return (
    <div className="tx-list">
      {items.map((tx) => (
        <TransactionItem
          key={tx.id}
          tx={tx}
          accounts={accounts}
          categories={categories}
          debts={debts}
          onDelete={onDelete}
          onEdit={onEdit}
        />
      ))}
    </div>
  )
}
