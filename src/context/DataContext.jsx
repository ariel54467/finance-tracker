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
import { DEFAULT_ACCOUNTS, DEFAULT_CATEGORIES } from '../utils/constants'

const DataContext = createContext(null)

const col = (uid, name) => collection(db, 'users', uid, name)
const settingsRef = (uid) => doc(db, 'users', uid, 'settings', 'preferences')

const DEFAULT_SETTINGS = { budgets: {}, savingsTargets: {}, categoryBudgets: {} }

export function DataProvider({ children }) {
  const { user } = useAuth()
  const uid = user?.uid

  const [accounts, setAccounts] = useState([])
  const [categories, setCategories] = useState([])
  const [transactions, setTransactions] = useState([])
  const [settings, setSettings] = useState(DEFAULT_SETTINGS)
  const [loading, setLoading] = useState(true)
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
      setSettings(DEFAULT_SETTINGS)
      setLoading(false)
      return
    }
    setLoading(true)
    const subs = [
      onSnapshot(col(uid, 'accounts'), (snap) =>
        setAccounts(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      ),
      onSnapshot(col(uid, 'categories'), (snap) =>
        setCategories(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      ),
      onSnapshot(settingsRef(uid), (snap) =>
        setSettings(snap.exists() ? { ...DEFAULT_SETTINGS, ...snap.data() } : DEFAULT_SETTINGS),
      ),
      onSnapshot(query(col(uid, 'transactions'), orderBy('date', 'desc')), (snap) => {
        setTransactions(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
        setLoading(false)
      }),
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
          ...rest,
          date: date ? Timestamp.fromDate(new Date(date)) : Timestamp.now(),
          createdAt: serverTimestamp(),
        }),
      deleteTransaction: (id) => deleteDoc(doc(db, 'users', uid, 'transactions', id)),
      // Budgets & savings goals (merged into a single preferences doc).
      updateSettings: (data) => setDoc(settingsRef(uid), data, { merge: true }),
    }),
    [uid],
  )

  const value = {
    accounts,
    categories,
    transactions,
    settings,
    loading,
    currency,
    setCurrency,
    ...api,
  }

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData() {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useData must be used within DataProvider')
  return ctx
}
