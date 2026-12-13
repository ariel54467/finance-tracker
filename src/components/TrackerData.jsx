import { useRef, useState } from 'react'
import { Download, RotateCcw, TriangleAlert } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { Field } from './Field'

export default function TrackerData({ onReset }) {
  const { user } = useAuth()
  const { transactions, accounts, categories, currency, resetTracker, exportTracker } = useData()
  const dialog = useRef(null)
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function download() {
    setBusy('download')
    setError('')
    setMessage('')
    try {
      const data = await exportTracker()
      const file = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const link = document.createElement('a')
      link.href = URL.createObjectURL(file)
      link.download = `FinanceTracker-${data.exportedAt.slice(0, 10)}.json`
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 10000)
      setMessage('Download started. Keep your financial data somewhere private.')
    } catch {
      setError('Could not download your data. Check your connection and try again.')
    } finally {
      setBusy('')
    }
  }

  async function reset(e) {
    e.preventDefault()
    if (confirmation !== 'RESET' || busy) return
    setError('')
    setMessage('')
    if (!navigator.onLine) {
      setError('Connect to the internet before resetting your tracker.')
      return
    }
    setBusy('reset')
    try {
      await resetTracker()
      dialog.current.close()
      onReset()
      setMessage('Tracker reset. Cash and Bank are ready to use.')
    } catch {
      setConfirmation('')
      setError('Reset could not finish. Some records may already be deleted. Reconnect and try again.')
    } finally {
      setBusy('')
    }
  }

  const downloadButton = (
    <button type="button" className="btn data-action" disabled={!!busy} onClick={download}>
      <Download size={17} /> {busy === 'download' ? 'Preparing…' : 'Download JSON'}
    </button>
  )
  const feedback = (
    <>
      {message && <p role="status" className="data-message">{message}</p>}
      {error && <p role="alert" className="error-text">{error}</p>}
    </>
  )

  return (
    <section className="tracker-data">
      <h2 className="section-title">Your data</h2>
      <div className="card">
        <h3>Export a copy</h3>
        <p>Download your transactions, accounts, categories, debts, recurring items, funds, goals and settings in all currencies.</p>
        {downloadButton}
      </div>
      <div className="card reset-panel">
        <h3>Reset tracker</h3>
        <p>Clear all financial data and restore default settings. You’ll keep your login and start over in {currency}.</p>
        <button
          className="btn btn-danger data-action"
          disabled={!!busy}
          onClick={() => {
            setConfirmation('')
            setMessage('')
            setError('')
            dialog.current.showModal()
          }}
        >
          <RotateCcw size={17} /> Reset tracker…
        </button>
      </div>
      {feedback}

      <dialog
        ref={dialog}
        className="reset-dialog"
        aria-labelledby="reset-heading"
        aria-describedby="reset-description"
        onCancel={(e) => { if (busy) e.preventDefault() }}
        onClose={() => { setConfirmation(''); setError('') }}
      >
        <form onSubmit={reset}>
          <TriangleAlert size={28} color="var(--expense)" />
          <h2 id="reset-heading">Reset your tracker?</h2>
          <p id="reset-description">
            This permanently deletes all financial data for <strong>{user.email || user.displayName}</strong> across every currency and device.
            This cannot be undone.
          </p>
          <p>
            You have {transactions.length} transactions, {accounts.length} accounts and {categories.length} categories.
            Debts, recurring items, funds, goals, budgets and preferences will also be cleared.
          </p>
          <p>You’ll stay signed in with default categories and two empty {currency} accounts. Let other devices sync first.</p>
          {downloadButton}
          {feedback}
          <Field label="Type RESET to confirm">
            {(id) => (
              <input id={id} className="input" value={confirmation} autoComplete="off"
                disabled={!!busy} onChange={(e) => setConfirmation(e.target.value)} />
            )}
          </Field>
          <div className="btn-row">
            <button type="button" className="btn" disabled={!!busy} onClick={() => dialog.current.close()}>
              Cancel
            </button>
            <button type="submit" className="btn reset-confirm" disabled={!!busy || confirmation !== 'RESET'}>
              {busy === 'reset' ? 'Resetting…' : 'Reset permanently'}
            </button>
          </div>
        </form>
      </dialog>
    </section>
  )
}
