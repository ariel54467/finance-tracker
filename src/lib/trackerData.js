import {
  collection, doc, getDocFromServer, getDocsFromServer, Timestamp,
  waitForPendingWrites, writeBatch,
} from 'firebase/firestore'
import { defaultAccounts, DEFAULT_CATEGORIES } from '../utils/constants'

// Explicit allowlist. Never touch authentication, another user or unrelated data.
const collections = ['transactions', 'recurring', 'debts', 'funds', 'goals', 'accounts', 'categories']
const preferences = (db, uid) => doc(db, 'users', uid, 'settings', 'preferences')

export function addDefaults(batch, db, uid, currency, options = {}) {
  const createdAt = Timestamp.now()
  function seed(name, records) {
    const target = collection(db, 'users', uid, name)
    for (const record of records) batch.set(doc(target), { ...record, createdAt })
  }
  seed('accounts', defaultAccounts(currency))
  seed('categories', DEFAULT_CATEGORIES)
  batch.set(preferences(db, uid), { currencies: [currency] }, options)
}

// Always read from the server, including records outside the active currency or
// missing a date. A partial offline cache can't be used for export or deletion.
async function readTracker(db, uid) {
  if (!uid || navigator.onLine === false) throw new Error('Connect and sign in first.')
  await waitForPendingWrites(db)
  const entries = await Promise.all(collections.map(async (name) => {
    const snapshot = await getDocsFromServer(collection(db, 'users', uid, name))
    return [name, snapshot.docs]
  }))
  return Object.fromEntries(entries)
}

export async function exportTracker(db, uid) {
  const records = await readTracker(db, uid)
  const settings = await getDocFromServer(preferences(db, uid))
  const data = { version: 1, exportedAt: new Date().toISOString(), settings: settings.data() || {} }
  for (const [name, docs] of Object.entries(records)) {
    data[name] = docs.map((d) => ({ ...d.data(), id: d.id }))
  }
  return data
}

export async function resetTracker(db, uid, currency) {
  const records = await readTracker(db, uid)
  // Delete the setup last, alongside the replacement defaults. Small resets
  // take one atomic commit. Larger ones can safely be retried after interruption.
  const docs = Object.values(records).flat()
  const batchSize = 450
  for (let start = 0; ; start += batchSize) {
    const batch = writeBatch(db)
    for (const d of docs.slice(start, start + batchSize)) batch.delete(d.ref)
    const last = start + batchSize >= docs.length
    if (last) addDefaults(batch, db, uid, currency)
    await batch.commit()
    if (last) return
  }
}
