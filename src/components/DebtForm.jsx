import { useEffect, useState } from 'react'
import ColorSwatches from './ColorSwatches'
import CurrencyPicker from './CurrencyPicker'
import { Field, FieldGroup } from './Field'
import { DEBT_DIRECTIONS, DEBT_DIRECTION_KEYS, PALETTE } from '../utils/constants'
import { currencyStep, currencySymbol, formatMoney } from '../utils/currency'

// Chosen instead of an account when the cash moved outside the app, or moved so
// long ago that touching today's balance would misstate it. Not the same as
// leaving the question unanswered, which is why it has a value of its own.
export const NO_MOVEMENT = 'none'

function toDateInput(value) {
  if (!value) return ''
  const d = value?.toDate ? value.toDate() : new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  const local = new Date(d)
  local.setMinutes(local.getMinutes() - local.getTimezoneOffset())
  return local.toISOString().slice(0, 10)
}

// Which way round the debt runs decides everything else on this form, so it is
// asked first and in the plainest words available.
const DIRECTION_HELP = {
  owe: 'You borrowed money and still have to pay it back.',
  owed: 'You lent money out and are waiting to get it back.',
}

export default function DebtForm({ initial, defaultCurrency, accounts, hasOpening, onSave, onCancel }) {
  const editing = Boolean(initial)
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
  const [showMore, setShowMore] = useState(
    Boolean(initial?.dueDate || initial?.note || initial?.planPercent || initial?.planAmount),
  )

  // Which account the money came out of, or landed in. NO_MOVEMENT is a real
  // answer rather than a blank one: the cash may have changed hands a month ago,
  // or been recorded already, and moving the balance now would be wrong.
  const [accountId, setAccountId] = useState('')
  const scoped = accounts.filter((a) => a.currency === currency)

  // Don't keep an account that the chosen currency no longer includes.
  useEffect(() => {
    setAccountId((current) =>
      current && current !== NO_MOVEMENT && !scoped.some((a) => a.id === current) ? '' : current,
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currency])

  const amount = Number(principal) || 0
  const lending = direction === 'owed'
  // An answer about the money is required when there is an account to choose,
  // because silently leaving the balance untouched is what used to go wrong.
  const valid = person.trim() && amount > 0 && (editing || !scoped.length || accountId)

  // Show what the chosen pace actually means before it is saved.
  const perMonth =
    paceMode === 'percent'
      ? (amount * (Number(planPercent) || 0)) / 100
      : paceMode === 'amount'
        ? Number(planAmount) || 0
        : 0
  const monthsAtPace = perMonth > 0 ? Math.ceil(amount / perMonth) : null

  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <FieldGroup
        label="Which way does it go?"
        className="segmented full"
        hint={DIRECTION_HELP[direction]}
      >
        {DEBT_DIRECTION_KEYS.map((key) => (
          <button
            type="button"
            key={key}
            className={direction === key ? 'active' : ''}
            aria-pressed={direction === key}
            onClick={() => setDirection(key)}
          >
            {DEBT_DIRECTIONS[key].label}
          </button>
        ))}
      </FieldGroup>

      <Field label={lending ? 'Who did you lend it to?' : 'Who did you borrow from?'}>
        {(id) => (
          <input
            id={id}
            className="input"
            value={person}
            onChange={(e) => setPerson(e.target.value)}
            placeholder="A name you will recognise"
          />
        )}
      </Field>

      <CurrencyPicker value={currency} onChange={setCurrency} />

      <Field label="How much?">
        {(id) => (
          <input
            id={id}
            className="input amount-input"
            type="number"
            min="0"
            step={currencyStep(currency)}
            inputMode="decimal"
            value={principal}
            onChange={(e) => setPrincipal(e.target.value)}
            placeholder={`${currencySymbol(currency)} 0`}
          />
        )}
      </Field>

      {/* The money itself. Recording a loan used to leave the balance untouched,
          so the app went on counting cash that had already been handed over. */}
      {!editing && (
        <FieldGroup
          label={lending ? 'Where did the money come from?' : 'Where did the money land?'}
          className="chip-grid"
        >
          {scoped.map((a) => (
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
          {scoped.length > 0 && (
            <button
              type="button"
              className={`chip ${accountId === NO_MOVEMENT ? 'active' : ''}`}
              aria-pressed={accountId === NO_MOVEMENT}
              onClick={() => setAccountId(NO_MOVEMENT)}
            >
              Leave my balance alone
            </button>
          )}
          {!scoped.length && (
            <span className="muted">No {currency} accounts — add one in Settings.</span>
          )}
        </FieldGroup>
      )}

      {!editing && accountId && accountId !== NO_MOVEMENT && amount > 0 && (
        <p className="muted form-note">
          {formatMoney(amount, currency)} {lending ? 'comes out of' : 'goes into'} that account,
          dated today. It is {lending ? 'not spending' : 'not income'} —{' '}
          {lending ? 'the money is owed back to you' : 'you have to pay it back'} — so it stays
          out of this month&apos;s {lending ? 'expenses' : 'income'} and out of your budget.
        </p>
      )}

      {!editing && accountId === NO_MOVEMENT && (
        <p className="muted form-note">
          Your balance stays exactly as it is. Pick this if the money moved a while back, or you
          have already recorded it yourself.
        </p>
      )}

      {editing && hasOpening && (
        <p className="muted form-note">
          The money moved when you first recorded this. Changing the amount here corrects what
          is owed — it will not move your balance a second time.
        </p>
      )}

      {/* Everything optional, out of the way until it is wanted. */}
      <button
        type="button"
        className="btn btn-ghost btn-block disclosure"
        aria-expanded={showMore}
        onClick={() => setShowMore((v) => !v)}
      >
        {showMore ? 'Fewer details' : 'More details — date, pace, note'}
      </button>

      {showMore && (
        <>
          <Field
            label="Pay back by (optional)"
            hint="With a date, the coach can tell you what to put aside each month to keep your word."
          >
            {(id) => (
              <input
                id={id}
                className="input"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            )}
          </Field>

          {direction === 'owe' && (
            <>
              <FieldGroup label="How much will you pay back each month?" className="segmented full">
                <button
                  type="button"
                  className={paceMode === 'none' ? 'active' : ''}
                  aria-pressed={paceMode === 'none'}
                  onClick={() => setPaceMode('none')}
                >
                  Whatever is spare
                </button>
                <button
                  type="button"
                  className={paceMode === 'percent' ? 'active' : ''}
                  aria-pressed={paceMode === 'percent'}
                  onClick={() => setPaceMode('percent')}
                >
                  A percentage
                </button>
                <button
                  type="button"
                  className={paceMode === 'amount' ? 'active' : ''}
                  aria-pressed={paceMode === 'amount'}
                  onClick={() => setPaceMode('amount')}
                >
                  Fixed amount
                </button>
              </FieldGroup>

              <div className="field">
                {paceMode === 'percent' && (
                  <div>
                    <div className="pace-row">
                      <input
                        className="input"
                        type="number"
                        min="1"
                        max="100"
                        inputMode="decimal"
                        value={planPercent}
                        onChange={(e) => setPlanPercent(e.target.value)}
                        aria-label="Percent of the amount, each month"
                      />
                      <span className="pace-unit">% a month</span>
                    </div>
                    <div className="chip-grid" style={{ marginTop: 8 }}>
                      {[10, 20, 25, 50].map((p) => (
                        <button
                          type="button"
                          key={p}
                          className={`chip ${Number(planPercent) === p ? 'active' : ''}`}
                          aria-pressed={Number(planPercent) === p}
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
                    type="number"
                    min="0"
                    step={currencyStep(currency)}
                    inputMode="decimal"
                    value={planAmount}
                    onChange={(e) => setPlanAmount(e.target.value)}
                    placeholder={`${currencySymbol(currency)} 0 a month`}
                    aria-label="Amount to pay back each month"
                  />
                )}

                <p className="muted form-note">
                  {paceMode === 'none' ? (
                    <>Whatever you have spare goes toward this, clearing it as fast as it can.</>
                  ) : perMonth > 0 && amount > 0 ? (
                    <>
                      {formatMoney(perMonth, currency)} a month — paid off in {monthsAtPace}{' '}
                      {monthsAtPace === 1 ? 'month' : 'months'}. This is your own pace, not a
                      charge; you never pay back more than you borrowed.
                    </>
                  ) : (
                    <>Set an amount to see how long it takes.</>
                  )}
                </p>
              </div>
            </>
          )}

          <Field label="Note (optional)">
            {(id) => (
              <input
                id={id}
                className="input"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="What it was for"
              />
            )}
          </Field>

          <FieldGroup label="Colour">
            <ColorSwatches value={color} onChange={setColor} />
          </FieldGroup>
        </>
      )}

      <div className="btn-row">
        <button type="button" className="btn btn-ghost" style={{ flex: 1 }} onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className="btn btn-primary"
          style={{ flex: 1 }}
          disabled={!valid}
          onClick={() =>
            onSave({
              person: person.trim(),
              direction,
              principal: amount,
              currency,
              dueDate: dueDate || null,
              note: note.trim(),
              color,
              planPercent: paceMode === 'percent' ? Number(planPercent) || null : null,
              planAmount: paceMode === 'amount' ? Number(planAmount) || null : null,
              openingAccountId: accountId === NO_MOVEMENT ? null : accountId || null,
            })
          }
        >
          Save
        </button>
      </div>
    </div>
  )
}
