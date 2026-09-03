import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useData } from '../context/DataContext'
import CurrencyToggle from '../components/CurrencyToggle'
import { formatMoney } from '../utils/currency'
import {
  buildCoachContext,
  cashflowForecast,
  debtPlan,
  debtSummary,
  moneyAdvice,
  safeToSpend,
} from '../utils/coach'
import { describeAiError, isAiAvailable, startCoachChat, streamReply } from '../lib/ai'

const SUGGESTIONS = [
  'What should I do about my debt?',
  'Where is my money actually going?',
  'How can I save more this month?',
  'Can I afford to spend more this week?',
]

export default function Coach() {
  const navigate = useNavigate()
  const {
    accounts,
    categories,
    transactions,
    debts,
    recurring,
    settings,
    currency,
    loading,
    updateSettings,
  } = useData()

  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const chatRef = useRef(null)
  const scrollRef = useRef(null)

  const includeNotes = settings.aiIncludeNotes === true
  const aiEnabled = settings.aiEnabled === true && isAiAvailable

  // Everything below is computed locally and shown whether or not AI is on.
  const spend = useMemo(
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

  const summary = useMemo(
    () => debtSummary(currency, debts, transactions),
    [currency, debts, transactions],
  )

  const plan = useMemo(
    () => debtPlan(currency, debts, transactions, Math.max(0, spend.available)),
    [currency, debts, transactions, spend],
  )

  const forecast = useMemo(
    () => cashflowForecast({ currency, accounts, transactions, recurring, months: 6 }),
    [currency, accounts, transactions, recurring],
  )

  const tips = useMemo(
    () => moneyAdvice({ currency, accounts, categories, transactions, recurring, debts, settings }),
    [currency, accounts, categories, transactions, recurring, debts, settings],
  )

  const context = useMemo(
    () =>
      buildCoachContext({
        currency,
        accounts,
        categories,
        transactions,
        recurring,
        debts,
        settings,
        includeNotes,
      }),
    [currency, accounts, categories, transactions, recurring, debts, settings, includeNotes],
  )

  // A new snapshot means a stale chat — start fresh rather than answer from old figures.
  useEffect(() => {
    chatRef.current = null
    setMessages([])
  }, [currency, includeNotes])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages])

  async function ask(question) {
    const text = question.trim()
    if (!text || busy) return
    setInput('')
    setError('')
    setBusy(true)
    setMessages((m) => [...m, { role: 'user', text }, { role: 'model', text: '' }])

    try {
      if (!chatRef.current) chatRef.current = await startCoachChat(context)
      let reply = ''
      for await (const chunk of streamReply(chatRef.current, text)) {
        reply += chunk
        setMessages((m) => {
          const next = [...m]
          next[next.length - 1] = { role: 'model', text: reply }
          return next
        })
      }
      if (!reply) {
        setMessages((m) => m.slice(0, -1))
        setError('The AI returned an empty answer. Try rephrasing the question.')
      }
    } catch (err) {
      // Drop the empty placeholder so the transcript doesn't show a blank reply.
      setMessages((m) => m.slice(0, -1))
      setError(describeAiError(err))
      chatRef.current = null
    } finally {
      setBusy(false)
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
    <div className="page coach-page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Coach</h1>
          <p className="page-sub">Your plan, worked out from your own numbers</p>
        </div>
        <CurrencyToggle />
      </div>

      {/* ---- The plan. Always here, AI or not. ---- */}

      <section className="dashboard-panel">
        <h2 className="section-title">Right now</h2>
        <div className={`card safe-card ${spend.tight ? 'tight' : ''}`}>
          <div className="safe-amount">{formatMoney(Math.max(spend.amount, 0), currency)}</div>
          <div className="safe-sub muted">
            {spend.tight ? (
              <>is spare — everything you have is committed to bills, debt and savings.</>
            ) : (
              <>
                is spare this month · about <b>{formatMoney(spend.perDay, currency)}</b> a day for{' '}
                {spend.daysLeft} days
              </>
            )}
          </div>
        </div>
      </section>

      {plan.order.length > 0 && (
        <section className="dashboard-panel">
          <div className="panel-head">
            <h2 className="section-title" style={{ margin: 0 }}>
              Clearing your debt
            </h2>
            <button className="btn btn-ghost btn-small" onClick={() => navigate('/debts')}>
              Manage →
            </button>
          </div>
          <div className="card plan-card">
            <p className="plan-lead">
              {plan.feasible ? (
                <>
                  You owe <b>{formatMoney(plan.totalOutstanding, currency)}</b>. At{' '}
                  <b>{formatMoney(plan.monthlySurplus, currency)}</b> a month, that's clear by{' '}
                  <b>{plan.clearAllDate.toLocaleDateString(undefined, { dateStyle: 'medium' })}</b>.
                </>
              ) : (
                <>
                  You owe <b>{formatMoney(plan.totalOutstanding, currency)}</b> with nothing spare
                  this month. Freeing up{' '}
                  <b>{formatMoney(plan.requiredMonthly || plan.totalOutstanding / 6, currency)}</b> a
                  month would start clearing it.
                </>
              )}
            </p>
            <ol className="plan-list">
              {plan.order.map((step, i) => (
                <li key={step.debt.id} className="plan-step">
                  <span className="plan-num">{i + 1}</span>
                  <div>
                    <div className="plan-person">
                      {step.person} · {formatMoney(step.outstanding, currency)}
                    </div>
                    <div className="muted plan-when">
                      {step.clearDate
                        ? `Clears ${step.clearDate.toLocaleDateString(undefined, { dateStyle: 'medium' })}`
                        : 'Needs money set aside first'}
                      {step.lateBy > 0 && <span className="late-flag"> · past the agreed date</span>}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}

      {forecast.goesNegative && (
        <div className="banner banner-warn">
          📉 On your current bills, your balance runs out around{' '}
          {forecast.firstNegative.date.toLocaleDateString(undefined, { dateStyle: 'medium' })}.
        </div>
      )}

      {summary.overdue.length > 0 && (
        <div className="banner banner-warn">
          ⏰ {summary.overdue.map((d) => d.person).join(', ')} — past the date you agreed.
        </div>
      )}

      <section className="dashboard-panel">
        <h2 className="section-title">What to do</h2>
        <div className="tips">
          {tips.map((tip, i) => (
            <div key={i} className={`tip ${tip.tone}`}>
              <span className="tip-ico">{tip.icon}</span>
              <span>{tip.text}</span>
            </div>
          ))}
        </div>
      </section>

      {/* ---- The chat. Additive: everything above works without it. ---- */}

      <section className="dashboard-panel" style={{ marginTop: 8 }}>
        <h2 className="section-title">Ask a question</h2>

        {!isAiAvailable ? (
          <div className="card">
            <div className="empty" style={{ padding: '16px 8px' }}>
              Chat needs Firebase configured. Fill in <b>.env.local</b> and restart the dev server.
            </div>
          </div>
        ) : !aiEnabled ? (
          <div className="card">
            <p className="muted" style={{ fontSize: '0.86rem', marginBottom: 12 }}>
              Turn this on to ask questions in your own words. Your figures are sent to Google's
              Gemini through your own Firebase project, and it can only answer from the summary the
              app computes — never from raw transaction notes, unless you allow that separately.
            </p>
            <button
              className="btn btn-primary btn-block"
              onClick={() => updateSettings({ aiEnabled: true })}
            >
              Turn on AI chat
            </button>
          </div>
        ) : (
          <div className="card chat-card">
            <div className="chat-log" ref={scrollRef}>
              {messages.length === 0 && (
                <div className="chat-intro muted">
                  Ask anything about your money. Answers come from the figures above — the numbers
                  are worked out by the app, not guessed by the AI.
                </div>
              )}
              {messages.map((m, i) => (
                <div key={i} className={`chat-msg ${m.role}`}>
                  {m.text || <span className="chat-typing">···</span>}
                </div>
              ))}
            </div>

            {error && <div className="error-text">{error}</div>}

            {messages.length === 0 && (
              <div className="chip-grid" style={{ marginBottom: 10 }}>
                {SUGGESTIONS.map((s) => (
                  <button key={s} className="chip" onClick={() => ask(s)} disabled={busy}>
                    {s}
                  </button>
                ))}
              </div>
            )}

            <form
              className="chat-input-row"
              onSubmit={(e) => {
                e.preventDefault()
                ask(input)
              }}
            >
              <input
                className="input"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about your money…"
                disabled={busy}
              />
              <button className="btn btn-primary" type="submit" disabled={busy || !input.trim()}>
                {busy ? '…' : 'Ask'}
              </button>
            </form>

            <div className="chat-foot">
              <label className="toggle-row">
                <input
                  type="checkbox"
                  checked={includeNotes}
                  onChange={(e) => updateSettings({ aiIncludeNotes: e.target.checked })}
                />
                <span className="muted">
                  Share transaction notes too — lets it answer about specific purchases
                </span>
              </label>
              <button
                className="btn btn-ghost btn-small"
                onClick={() => {
                  chatRef.current = null
                  setMessages([])
                  setError('')
                }}
              >
                Clear chat
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
