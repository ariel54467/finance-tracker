import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

// The form is where the fix the user asked for actually lives, so its wording and
// its one hard rule — you cannot record a debt without saying what the money did —
// are checked here rather than left to a click-through.

const state = { currencies: ['IDR'] }

vi.mock('../context/DataContext', () => ({ useData: () => state }))

const { default: DebtForm, NO_MOVEMENT } = await import('./DebtForm')

const ACCOUNTS = [
  { id: 'cash', name: 'Cash', currency: 'IDR', type: 'cash', color: '#2fa97a' },
  { id: 'bank', name: 'Bank', currency: 'IDR', type: 'bank', color: '#3b6fd4' },
  { id: 'usd', name: 'Dollars', currency: 'USD', type: 'bank', color: '#9b7ede' },
]

const render = (props = {}) =>
  renderToStaticMarkup(
    <DebtForm
      defaultCurrency="IDR"
      accounts={ACCOUNTS}
      onSave={vi.fn()}
      onCancel={vi.fn()}
      {...props}
    />,
  )

describe('a new debt', () => {
  it('asks where the money went, in the direction it actually went', () => {
    // Borrowing is the default, so the money arrives.
    expect(render()).toContain('Where did the money land?')
  })

  it('offers only accounts in the chosen currency', () => {
    const html = render()
    expect(html).toContain('Cash')
    expect(html).toContain('Bank')
    expect(html).not.toContain('Dollars')
  })

  it('offers leaving the balance alone as a real choice', () => {
    // The money may have changed hands last month, or been recorded already.
    expect(render()).toContain('Leave my balance alone')
    expect(NO_MOVEMENT).toBeTruthy()
  })

  it('will not save until the money question is answered', () => {
    // This is the whole point: a debt recorded with no cash movement is what left
    // the app counting money that had already been handed over.
    const html = render()
    const saveButton = html.slice(html.lastIndexOf('<button', html.indexOf('>Save<')))
    expect(saveButton).toContain('disabled')
  })

  it('says there is nowhere to take the money from when there are no accounts', () => {
    const html = render({ accounts: [] })
    expect(html).toContain('No IDR accounts')
  })

  it('keeps the optional half of the form out of the way', () => {
    const html = render()
    expect(html).toContain('More details')
    expect(html).not.toContain('Note (optional)')
    expect(html).not.toContain('Pay back by')
  })
})

describe('editing an existing debt', () => {
  const existing = {
    id: 'd-cici',
    person: 'Cici',
    direction: 'owed',
    principal: 500000,
    currency: 'IDR',
    note: 'For the bike',
    color: '#e06a6a',
  }

  it('never asks about the money again', () => {
    // Editing is a correction to the record, not a second cash movement.
    const html = render({ initial: existing })
    expect(html).not.toContain('Where did the money come from?')
    expect(html).not.toContain('Leave my balance alone')
  })

  it('explains that the balance will not move a second time', () => {
    const html = render({ initial: existing, hasOpening: true })
    expect(html).toContain('will not move your balance a second time')
  })

  it('says nothing about a balance for a debt whose money never moved', () => {
    const html = render({ initial: existing, hasOpening: false })
    expect(html).not.toContain('will not move your balance a second time')
  })

  it('opens the optional details when some are already filled in', () => {
    expect(render({ initial: existing })).toContain('For the bike')
  })

  it('can be saved without answering the money question', () => {
    const html = render({ initial: existing })
    const saveButton = html.slice(html.lastIndexOf('<button', html.indexOf('>Save<')))
    expect(saveButton).not.toContain('disabled')
  })
})

describe('wording', () => {
  it('asks who in the terms of the direction chosen', () => {
    expect(render()).toContain('Who did you borrow from?')
    expect(render({ initial: { direction: 'owed', principal: 1, currency: 'IDR' } })).toContain(
      'Who did you lend it to?',
    )
  })

  it('explains both directions in plain words', () => {
    expect(render()).toContain('You borrowed money and still have to pay it back.')
  })

  it('leaves the repayment pace out when the money is owed to you', () => {
    // There is no pace to set on a debt someone else is paying back.
    const html = render({
      initial: { direction: 'owed', principal: 500000, currency: 'IDR', note: 'x' },
    })
    expect(html).not.toContain('How much will you pay back each month?')
  })
})
