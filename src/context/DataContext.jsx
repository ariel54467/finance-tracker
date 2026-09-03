import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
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
import { DEFAULT_ACCOUNTS, DEFAULT_CATEGORIES } from '../utils/constants'

const DataContext = createContext(null)

const col = (uid, name) => collection(db, 'users', uid, name)
const settingsRef = (uid) => doc(db, 'users', uid, 'settings', 'preferences')

const DEFAULT_SETTINGS = { budgets: {}, savingsTargets: {}, categoryBudgets: {} }

// The live subscription holds the most recent slice of the ledger rather than the
// whole collection, so the app stays fast as history grows. History pages beyond
// this on demand via loadMoreTransactions().
export const TX_PAGE_SIZE = 500

// Firestore rejects undefined field values; drop them rather than failing the write.
function pruneUndefined(data) {
  return Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined))
}

// Accepts a Date, an ISO string, or an existing Timestamp.
function toTimestamp(value) {
  if (!value) return null
  if (value instanceof Timestamp) return value
  return Timestamp.fromDate(new Date(value))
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
  const [loading, setLoading] = useState(true)
  const [hasMoreTransactions, setHasMoreTransactions] = useState(false)
  const [olderTransactions, setOlderTransactions] = useState([])
  const [currency, setCurrency] = useState(() => localStorage.getItem('ft-currency') || 'IDR')

  useEffect(() => {
    localStorage.setItem('ft-currency', currency)
  }, [currency])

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
      setOlderTransactions([])
      setHasMoreTransactions(false)
      setSettings(DEFAULT_SETTINGS)
      setLoading(false)
      return
    }
    setLoading(true)
    setOlderTransactions([])
    const subs = [
      onSnapshot(col(uid, 'accounts'), (snap) =>
        setAccounts(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      ),
      onSnapshot(col(uid, 'categories'), (snap) =>
        setCategories(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      ),
      onSnapshot(col(uid, 'debts'), (snap) =>
        setDebts(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      ),
      onSnapshot(col(uid, 'recurring'), (snap) =>
        setRecurring(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      ),
      onSnapshot(col(uid, 'funds'), (snap) =>
        setFunds(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      ),
      onSnapshot(col(uid, 'goals'), (snap) =>
        setGoals(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      ),
      onSnapshot(settingsRef(uid), (snap) =>
        setSettings(snap.exists() ? { ...DEFAULT_SETTINGS, ...snap.data() } : DEFAULT_SETTINGS),
      ),
      onSnapshot(
        query(col(uid, 'transactions'), orderBy('date', 'desc'), limit(TX_PAGE_SIZE)),
        (snap) => {
          setTransactions(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
          setHasMoreTransactions(snap.size === TX_PAGE_SIZE)
          setLoading(false)
        },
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
      const batch = writeBatch(db)
      DEFAULT_ACCOUNTS.forEach((a) =>
        batch.set(doc(col(uid, 'accounts')), { ...a, createdAt: Timestamp.now() }),
      )
      DEFAULT_CATEGORIES.forEach((c) =>
        batch.set(doc(col(uid, 'categories')), { ...c, createdAt: Timestamp.now() }),
      )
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
          date: date ? Timestamp.fromDate(new Date(date)) : Timestamp.now(),
          createdAt: serverTimestamp(),
        }),
      updateTransaction: (id, { date, ...rest }) =>
        updateDoc(doc(db, 'users', uid, 'transactions', id), {
          ...pruneUndefined(rest),
          ...(date ? { date: Timestamp.fromDate(new Date(date)) } : {}),
          updatedAt: serverTimestamp(),
        }),
      deleteTransaction: (id) => deleteDoc(doc(db, 'users', uid, 'transactions', id)),
      // Debts (informal — friends & family)
      addDebt: ({ dueDate, ...rest }) =>
        addDoc(col(uid, 'debts'), {
          ...pruneUndefined(rest),
          dueDate: toTimestamp(dueDate),
          settledAt: null,
          createdAt: serverTimestamp(),
        }),
      updateDebt: (id, { dueDate, ...rest }) =>
        updateDoc(doc(db, 'users', uid, 'debts', id), {
          ...pruneUndefined(rest),
          ...(dueDate === undefined ? {} : { dueDate: toTimestamp(dueDate) }),
        }),
      deleteDebt: (id) => deleteDoc(doc(db, 'users', uid, 'debts', id)),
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
      // Budgets & savings goals (merged into a single preferences doc).
      updateSettings: (data) => setDoc(settingsRef(uid), data, { merge: true }),
    }),
    [uid],
  )

  // Pulls the rest of the ledger past the live window — used by History.
  async function loadMoreTransactions() {
    if (!uid || !hasMoreTransactions || olderTransactions.length) return
    const snap = await getDocs(query(col(uid, 'transactions'), orderBy('date', 'desc')))
    const all = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    setOlderTransactions(all.slice(TX_PAGE_SIZE))
  }

  // History needs the complete ledger; everything else reads the live window.
  const allTransactions = useMemo(
    () => (olderTransactions.length ? [...transactions, ...olderTransactions] : transactions),
    [transactions, olderTransactions],
  )

  const value = {
    accounts,
    categories,
    transactions,
    allTransactions,
    debts,
    recurring,
    funds,
    goals,
    settings,
    loading,
    currency,
    setCurrency,
    hasMoreTransactions,
    loadMoreTransactions,
    ...api,
  }

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData() {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useData must be used within DataProvider')
  return ctx
}
