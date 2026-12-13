export const TX_TYPES = {
  income: { key: 'income', label: 'Income', emoji: '⬇️', sign: 1 },
  expense: { key: 'expense', label: 'Expense', emoji: '⬆️', sign: -1 },
  transfer: { key: 'transfer', label: 'Transfer', emoji: '🔄', sign: 0 },
  exchange: { key: 'exchange', label: 'Exchange', emoji: '💱', sign: 0 },
}

export const ACCOUNT_TYPES = [
  { key: 'cash', label: 'Cash', emoji: '💵' },
  { key: 'bank', label: 'Bank', emoji: '🏦' },
  { key: 'ewallet', label: 'E-Wallet', emoji: '📱' },
  { key: 'other', label: 'Other', emoji: '💼' },
]

// Soft palette used for categories & accounts.
export const PALETTE = [
  '#3b6fd4',
  '#4f7ee0',
  '#6f97f0',
  '#2fa97a',
  '#36b888',
  '#e06a6a',
  '#ef8181',
  '#e8a13c',
  '#9b7ede',
  '#5bbcd6',
  '#d46fa8',
  '#7d8aa0',
]

export const EMOJI_CHOICES = [
  '💰', '🍔', '🚗', '🏠', '🛒', '🧾', '🎁', '💼',
  '☕', '🎮', '✈️', '💊', '📚', '👕', '💡', '🐾',
  '🎬', '🏋️', '💳', '📈',
]

// Seeded for first-time users so the app isn't empty.
export const DEFAULT_CATEGORIES = [
  { name: 'Salary', kind: 'income', color: '#2fa97a', emoji: '💰' },
  { name: 'Gift', kind: 'income', color: '#9b7ede', emoji: '🎁' },
  { name: 'Other Income', kind: 'income', color: '#5bbcd6', emoji: '📈' },
  { name: 'Food', kind: 'expense', color: '#e06a6a', emoji: '🍔' },
  { name: 'Transport', kind: 'expense', color: '#e8a13c', emoji: '🚗' },
  { name: 'Rent', kind: 'expense', color: '#3b6fd4', emoji: '🏠' },
  { name: 'Shopping', kind: 'expense', color: '#d46fa8', emoji: '🛒' },
  { name: 'Bills', kind: 'expense', color: '#7d8aa0', emoji: '🧾' },
  { name: 'Other', kind: 'expense', color: '#6f97f0', emoji: '💳' },
]

// A new account set, in whichever currency the person actually uses — guessed
// from their device on first run and changeable in Settings. Two accounts, not
// four: someone who keeps everything in cash should not have to delete a bank
// account they don't have, and adding one is a tap.
export function defaultAccounts(currency) {
  return [
    { name: 'Cash', currency, type: 'cash', color: '#2fa97a' },
    { name: 'Bank', currency, type: 'bank', color: '#3b6fd4' },
  ]
}

// ---- Debts (informal: friends & family, no interest) ----

export const DEBT_DIRECTIONS = {
  owe: { key: 'owe', label: 'I owe them', short: 'You owe', emoji: '🔻', sign: -1 },
  owed: { key: 'owed', label: 'They owe me', short: 'Owed to you', emoji: '🔺', sign: 1 },
}

export const DEBT_DIRECTION_KEYS = Object.keys(DEBT_DIRECTIONS)

// ---- Recurring bills & income ----

export const FREQUENCIES = {
  weekly: { key: 'weekly', label: 'Weekly', perMonth: 52 / 12 },
  monthly: { key: 'monthly', label: 'Monthly', perMonth: 1 },
  yearly: { key: 'yearly', label: 'Yearly', perMonth: 1 / 12 },
}

export const FREQUENCY_KEYS = Object.keys(FREQUENCIES)

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

// How many days ahead a recurring item counts as "due soon" on Home.
export const DUE_SOON_DAYS = 3
