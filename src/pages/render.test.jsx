import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'

// A render smoke test. Not a substitute for using the app, but it catches the
// class of break that a type-free codebase otherwise only finds in the browser:
// a renamed prop, a render-prop handed an element, a component reading a field
// off something undefined. The pages below are the ones with the most rewritten
// markup, so they are the ones worth rendering on every run.

const state = {}

vi.mock('../context/DataContext', () => ({
  useData: () => state,
  DataProvider: ({ children }) => children,
}))

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { uid: 'u1', email: 'someone@example.com' }, logout: vi.fn() }),
}))

vi.mock('../lib/ai', () => ({
  isAiAvailable: false,
  describeAiError: (e) => String(e),
  scanReceipt: vi.fn(),
}))

const { default: Debts } = await import('./Debts')
const { default: Settings } = await import('./Settings')
const { default: AddTransaction } = await import('./AddTransaction')
const { default: Savings } = await import('./Savings')

const render = (ui) => renderToStaticMarkup(<MemoryRouter>{ui}</MemoryRouter>)

const ACCOUNTS = [
  { id: 'cash', name: 'Cash', currency: 'IDR', type: 'cash', color: '#2fa97a' },
  { id: 'bank', name: 'Bank', currency: 'IDR', type: 'bank', color: '#3b6fd4' },
]

const DEBTS = [
  {
    id: 'd-cici',
    person: 'Cici',
    direction: 'owed',
    principal: 500000,
    currency: 'IDR',
    dueDate: null,
    settledAt: null,
    color: '#e06a6a',
  },
  {
    id: 'd-andi',
    person: 'Andi',
    direction: 'owe',
    principal: 2000000,
    currency: 'IDR',
    planPercent: 20,
    dueDate: null,
    settledAt: null,
    color: '#3b6fd4',
  },
]

const TRANSACTIONS = [
  {
    id: 't1',
    type: 'income',
    accountId: 'bank',
    currency: 'IDR',
    categoryId: 'salary',
    amount: 4000000,
    date: new Date(2026, 2, 1),
  },
  {
    id: 't2',
    type: 'expense',
    accountId: 'cash',
    currency: 'IDR',
    amount: 500000,
    debtId: 'd-cici',
    debtOpening: true,
    date: new Date(2026, 2, 10),
  },
]

function baseState(over = {}) {
  return {
    accounts: ACCOUNTS,
    categories: [
      { id: 'salary', name: 'Salary', kind: 'income', color: '#2fa97a', emoji: '💰' },
      { id: 'food', name: 'Food', kind: 'expense', color: '#e06a6a', emoji: '🍔' },
    ],
    transactions: TRANSACTIONS,
    debts: DEBTS,
    recurring: [],
    funds: [],
    goals: [],
    settings: { budgets: {}, savingsTargets: {}, categoryBudgets: {} },
    loading: false,
    currency: 'IDR',
    currencies: ['IDR'],
    setCurrency: vi.fn(),
    addDebtWithOpening: vi.fn(),
    updateDebt: vi.fn(),
    deleteDebt: vi.fn(),
    addTransaction: vi.fn(),
    updateTransaction: vi.fn(),
    addAccount: vi.fn(),
    updateAccount: vi.fn(),
    deleteAccount: vi.fn(),
    addCategory: vi.fn(),
    updateCategory: vi.fn(),
    deleteCategory: vi.fn(),
    addRecurring: vi.fn(),
    updateRecurring: vi.fn(),
    deleteRecurring: vi.fn(),
    addFund: vi.fn(),
    updateFund: vi.fn(),
    deleteFund: vi.fn(),
    addGoal: vi.fn(),
    updateGoal: vi.fn(),
    deleteGoal: vi.fn(),
    updateSettings: vi.fn(),
    ...over,
  }
}

beforeEach(() => {
  Object.assign(state, baseState())
})

describe('Debts', () => {
  it('renders the list with a debt whose money has already moved', () => {
    const html = render(<Debts />)
    expect(html).toContain('Cici')
    expect(html).toContain('Andi')
    // The opening movement must not double the debt.
    expect(html).toContain('Rp 500.000')
  })

  it('renders with nothing recorded yet', () => {
    Object.assign(state, baseState({ debts: [], transactions: [] }))
    expect(render(<Debts />)).toContain('No IDR debts recorded')
  })

  it('renders for someone with no accounts at all', () => {
    Object.assign(state, baseState({ accounts: [] }))
    expect(render(<Debts />)).toContain('Debts')
  })
})

describe('Settings', () => {
  it('renders for one currency, with the exchange-rate section hidden', () => {
    const html = render(<Settings />)
    expect(html).toContain('Your currencies')
    expect(html).toContain('Indonesian rupiah')
    expect(html).not.toContain('Exchange rates')
  })

  it('shows a rate per pair once there is more than one currency', () => {
    Object.assign(state, baseState({ currencies: ['IDR', 'NTD', 'USD'] }))
    const html = render(<Settings />)
    expect(html).toContain('Exchange rates')
    expect(html).toContain('1 IDR = ? NTD')
    expect(html).toContain('1 IDR = ? USD')
  })

  it('still lists an account held in a currency no longer selected', () => {
    // Otherwise it would be unreachable and impossible to delete.
    Object.assign(
      state,
      baseState({
        currencies: ['USD'],
        accounts: [...ACCOUNTS, { id: 'x', name: 'Old wallet', currency: 'NTD', type: 'cash' }],
      }),
    )
    const html = render(<Settings />)
    expect(html).toContain('Old wallet')
    expect(html).toContain('Cash')
  })
})

describe('AddTransaction', () => {
  it('hides the exchange tab when there is nothing to exchange between', () => {
    const html = render(<AddTransaction />)
    expect(html).toContain('Expense')
    expect(html).not.toContain('Exchange')
  })

  it('offers it once there are two currencies', () => {
    Object.assign(state, baseState({ currencies: ['IDR', 'USD'] }))
    expect(render(<AddTransaction />)).toContain('Exchange')
  })
})

describe('Savings', () => {
  it('renders', () => {
    expect(render(<Savings />)).toContain('Savings')
  })
})

const { default: History } = await import('./History')

describe('History', () => {
  it('excludes both debt and earmarked movements from net income', () => {
    state.transactions = [
      ...TRANSACTIONS,
      { ...TRANSACTIONS[0], id: 'earmarked', fundId: 'rent', amount: 710000 },
    ]
    const html = render(<History />)
    expect(html).toContain('3 transactions')
    expect(html).toContain('Rp 4.000.000')
    expect(html).not.toContain('Rp 4.710.000')
    expect(html).toContain('Totals exclude')
  })

  it('includes older records in totals while showing the first 50 matches', () => {
    state.transactions = Array.from({ length: 550 }, (_, index) => ({
      ...TRANSACTIONS[0], id: String(index), amount: 100,
    }))
    const html = render(<History />)
    expect(html).toContain('Rp 55.000')
    expect(html.match(/class="tx-item"/g)).toHaveLength(50)
    expect(html).toContain('500 remaining')
  })
})

it('provides a separate export and guarded reset under Settings', () => {
  const html = renderToStaticMarkup(
    <MemoryRouter initialEntries={['/settings?section=data']}><Settings /></MemoryRouter>,
  )
  expect(html).toContain('Download JSON')
  expect(html).toContain('Type RESET to confirm')
  expect(html).toMatch(/<button[^>]+disabled=""[^>]*>Reset permanently/)
})
