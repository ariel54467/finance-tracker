import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import { useAuth } from './AuthContext'
import { addDefaults, exportTracker, resetTracker } from '../lib/trackerData'
import { activeCurrencies, localeCurrency } from '../utils/currency'

const DataContext = createContext(null)

const col = (uid, name) => collection(db, 'users', uid, name)
const settingsRef = (uid) => doc(db, 'users', uid, 'settings', 'preferences')

const DEFAULT_SETTINGS = { budgets: {}, savingsTargets: {}, categoryBudgets: {} }

// Firestore rejects undefined field values; drop them rather than failing the write.
function pruneUndefined(data) {
  return Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined))
}

// Accepts a Date, an ISO string, or an existing Timestamp.
function toTimestamp(value) {
  if (!value) return null
  if (value instanceof Timestamp) return value
  // Date inputs represent a local calendar day. Parsing them as UTC moves
  // entries to the previous day in time zones west of Greenwich.
  const local = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  return Timestamp.fromDate(new Date(local ? value + 'T00:00:00' : value))
}

export function DataProvider({ children }) {
  const { user } = useAuth()
  const uid = user?.uid

  const [accounts, setAccounts] = useState([])
  const [categories, setCategories] = useState([])
  const [transactions, setTransactions] = useState([])
  const [debts, setDebts] = useState([])
  const [recurring, setRecurring] = useState([])
  const [funds, setFunds] = useState([])
  const [goals, setGoals] = useState([])
  const [settings, setSettings] = useState(DEFAULT_SETTINGS)
  const [loadError, setLoadError] = useState(false)
  const [loading, setLoading] = useState(true)
  const [storedCurrency, setStoredCurrency] = useState(() => localStorage.getItem('ft-currency'))

  // The currencies this person deals in. Chosen in Settings; for anyone who was
  // here before that setting existed, read off the accounts they already hold.
  const currencies = useMemo(() => activeCurrencies(settings, accounts), [settings, accounts])

  // Showing a currency the user doesn't use would read as someone else's money, so
  // the choice is always pinned inside their own set. While the first load is in
  // flight the saved choice is trusted as it stands, since the empty initial state
  // would otherwise look like a currency they no longer use and overwrite it.
  const currency = currencies.includes(storedCurrency)
    ? storedCurrency
    : loading
      ? storedCurrency || currencies[0]
      : currencies[0]

  useEffect(() => {
    if (currency) localStorage.setItem('ft-currency', currency)
  }, [currency])

  const setCurrency = setStoredCurrency

  // Live subscriptions for the signed-in user.
  useEffect(() => {
    if (!uid) {
      setAccounts([])
      setCategories([])
      setTransactions([])
      setDebts([])
      setRecurring([])
      setFunds([])
      setGoals([])
      setSettings(DEFAULT_SETTINGS)
      setLoading(false)
      return
    }
    setLoading(true)
    // Don't initialize settings forms or show totals until every source has
    // delivered its first snapshot. Subsequent snapshots update independently.
    let pending = 0
    function watch(ref, receive) {
      let first = true
      pending++
      return onSnapshot(ref, (snap) => {
        receive(snap)
        if (first) {
          first = false
          if (--pending === 0) setLoading(false)
        }
      }, () => setLoadError(true))
    }
    function rows(snapshot) {
      return snapshot.docs.map((d) => ({ ...d.data(), id: d.id }))
    }
    const subs = [
      watch(col(uid, 'accounts'), (snap) => setAccounts(rows(snap))),
      watch(col(uid, 'categories'), (snap) => setCategories(rows(snap))),
      watch(col(uid, 'debts'), (snap) => setDebts(rows(snap))),
      watch(col(uid, 'recurring'), (snap) => setRecurring(rows(snap))),
      watch(col(uid, 'funds'), (snap) => setFunds(rows(snap))),
      watch(col(uid, 'goals'), (snap) => setGoals(rows(snap))),
      watch(settingsRef(uid), (snap) =>
        setSettings(snap.exists() ? { ...DEFAULT_SETTINGS, ...snap.data() } : DEFAULT_SETTINGS),
      ),
      // Balances, savings and debt repayments depend on the entire ledger.
      watch(query(col(uid, 'transactions'), orderBy('date', 'desc')), (snap) =>
        setTransactions(rows(snap)),
      ),
    ]
    return () => subs.forEach((u) => u())
  }, [uid])

  // Seed defaults the first time a user has no accounts & no categories.
  useEffect(() => {
    if (!uid || loading) return
    let cancelled = false
    async function seed() {
      const [accSnap, catSnap] = await Promise.all([
        getDocs(col(uid, 'accounts')),
        getDocs(col(uid, 'categories')),
      ])
      if (cancelled || !accSnap.empty || !catSnap.empty) return
      // Seed in the currency of wherever this person is, not the two the app
      // happened to ship with. Settings is where they add or correct it.
      const home = localeCurrency()
      const batch = writeBatch(db)
      addDefaults(batch, db, uid, home, { merge: true })
      await batch.commit()
    }
    seed()
    return () => {
      cancelled = true
    }
  }, [uid, loading])

  const api = useMemo(
    () => ({
      // Accounts
      addAccount: (data) =>
        addDoc(col(uid, 'accounts'), { ...data, createdAt: serverTimestamp() }),
      updateAccount: (id, data) => updateDoc(doc(db, 'users', uid, 'accounts', id), data),
      deleteAccount: (id) => deleteDoc(doc(db, 'users', uid, 'accounts', id)),
      // Categories
      addCategory: (data) =>
        addDoc(col(uid, 'categories'), { ...data, createdAt: serverTimestamp() }),
      updateCategory: (id, data) => updateDoc(doc(db, 'users', uid, 'categories', id), data),
      deleteCategory: (id) => deleteDoc(doc(db, 'users', uid, 'categories', id)),
      // Transactions
      addTransaction: ({ date, ...rest }) =>
        addDoc(col(uid, 'transactions'), {
          ...pruneUndefined(rest),
          date: date ? toTimestamp(date) : Timestamp.now(),
          createdAt: serverTimestamp(),
        }),
      updateTransaction: (id, { date, ...rest }) =>
        updateDoc(doc(db, 'users', uid, 'transactions', id), {
          ...pruneUndefined(rest),
          ...(date ? { date: toTimestamp(date) } : {}),
          updatedAt: serverTimestamp(),
        }),
      deleteTransaction: (id) => deleteDoc(doc(db, 'users', uid, 'transactions', id)),
      // Debts (informal — friends & family)
      //
      // A debt and the cash that created it are one fact recorded in two places,
      // so they are written together: a debt without its movement leaves the app
      // counting money that has already changed hands, and a movement without its
      // debt is an unexplained hole in the balance.
      //
      // The debt's id is generated locally, which is what makes this possible
      // offline — nothing here waits on a round trip, and the batch syncs on
      // reconnect like any other write. Pass `opening` as null when the money
      // moved elsewhere, or moved long enough ago that today's balance is right.
      addDebtWithOpening: ({ dueDate, ...debt }, opening) => {
        const debtRef = doc(col(uid, 'debts'))
        const batch = writeBatch(db)
        batch.set(debtRef, {
          ...pruneUndefined(debt),
          dueDate: toTimestamp(dueDate),
          settledAt: null,
          createdAt: serverTimestamp(),
        })
        if (opening) {
          batch.set(doc(col(uid, 'transactions')), {
            ...pruneUndefined(opening),
            debtId: debtRef.id,
            debtOpening: true,
            // Dated now, never backdated: a month already reported on keeps the
            // figures it reported, and the money counts from today forward.
            date: Timestamp.now(),
            createdAt: serverTimestamp(),
          })
        }
        return batch.commit()
      },
      updateDebt: (id, { dueDate, ...rest }) =>
        updateDoc(doc(db, 'users', uid, 'debts', id), {
          ...pruneUndefined(rest),
          ...(dueDate === undefined ? {} : { dueDate: toTimestamp(dueDate) }),
        }),
      deleteDebt: (id) => deleteDoc(doc(db, 'users', uid, 'debts', id)),
      // Record payments and advance the schedule in the same commit. A stable
      // id per rule and local due date prevents duplicate rows on retries.
      postRecurring: async (rule, dates) => {
        for (let start = 0; start < dates.length; start += 450) {
          const group = dates.slice(start, start + 450)
          const batch = writeBatch(db)
          for (const date of group) {
            const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()].join('-')
            const ref = doc(col(uid, 'transactions'), 'scheduled-' + rule.id + '-' + day)
            batch.set(ref, pruneUndefined({
              type: rule.kind === 'income' ? 'income' : 'expense',
              amount: Number(rule.amount) || 0,
              currency: rule.currency,
              accountId: rule.accountId,
              categoryId: rule.categoryId,
              note: rule.name,
              date: toTimestamp(date),
              createdAt: serverTimestamp(),
            }))
          }
          batch.update(doc(col(uid, 'recurring'), rule.id), { lastPostedAt: toTimestamp(group.at(-1)) })
          await batch.commit()
        }
      },
      // Recurring bills & income
      addRecurring: ({ startDate, endDate, ...rest }) =>
        addDoc(col(uid, 'recurring'), {
          ...pruneUndefined(rest),
          startDate: toTimestamp(startDate) || Timestamp.now(),
          endDate: toTimestamp(endDate),
          active: rest.active !== false,
          lastPostedAt: null,
          createdAt: serverTimestamp(),
        }),
      updateRecurring: (id, { startDate, endDate, ...rest }) =>
        updateDoc(doc(db, 'users', uid, 'recurring', id), {
          ...pruneUndefined(rest),
          ...(startDate === undefined ? {} : { startDate: toTimestamp(startDate) }),
          ...(endDate === undefined ? {} : { endDate: toTimestamp(endDate) }),
        }),
      deleteRecurring: (id) => deleteDoc(doc(db, 'users', uid, 'recurring', id)),
      // Funds - money that arrived earmarked for a purpose
      addFund: (data) => addDoc(col(uid, 'funds'), { ...pruneUndefined(data), createdAt: serverTimestamp() }),
      updateFund: (id, data) => updateDoc(doc(db, 'users', uid, 'funds', id), pruneUndefined(data)),
      deleteFund: (id) => deleteDoc(doc(db, 'users', uid, 'funds', id)),
      // Savings goals
      addGoal: ({ deadline, ...rest }) =>
        addDoc(col(uid, 'goals'), {
          ...pruneUndefined(rest),
          deadline: toTimestamp(deadline),
          archivedAt: null,
          createdAt: serverTimestamp(),
        }),
      updateGoal: (id, { deadline, ...rest }) =>
        updateDoc(doc(db, 'users', uid, 'goals', id), {
          ...pruneUndefined(rest),
          ...(deadline === undefined ? {} : { deadline: toTimestamp(deadline) }),
        }),
      deleteGoal: (id) => deleteDoc(doc(db, 'users', uid, 'goals', id)),
      // Replace submitted maps so clearing a category limit actually removes it.
      updateSettings: (data) => setDoc(settingsRef(uid), data, { mergeFields: Object.keys(data) }),
    }),
    [uid],
  )

  const value = {
    accounts,
    categories,
    transactions,
    debts,
    recurring,
    funds,
    goals,
    settings,
    loading,
    currency,
    currencies,
    setCurrency,
    exportTracker: () => exportTracker(db, uid),
    resetTracker: () => resetTracker(db, uid, currency),
    ...api,
  }

  if (loadError) {
    return (
      <div className="center-screen">
        <div className="card" role="alert">
          <p>Could not load your tracker. Check your connection and try again.</p>
          <button className="btn" onClick={() => window.location.reload()}>Reload</button>
        </div>
      </div>
    )
  }

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData() {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useData must be used within DataProvider')
  return ctx
}
