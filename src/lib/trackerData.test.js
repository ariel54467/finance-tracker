import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getDocsFromServer, writeBatch } from 'firebase/firestore'
import { exportTracker, resetTracker } from './trackerData'
import { DEFAULT_CATEGORIES } from '../utils/constants'

vi.mock('firebase/firestore', () => ({
  collection: (_, ...path) => path.join('/'),
  doc: (target, ...path) => path.length ? path.join('/') : target + '/generated',
  Timestamp: { now: () => 123 },
  waitForPendingWrites: vi.fn(),
  getDocFromServer: async () => ({ data: () => ({ budgets: { USD: 500 } }) }),
  getDocsFromServer: vi.fn(),
  writeBatch: vi.fn(),
}))

const commits = []
const db = {}
function records(path, count = 1) {
  return {
    docs: Array.from({ length: count }, (_, i) => ({
      id: String(i),
      ref: path + '/' + i,
      data: () => ({ currency: i % 2 ? 'USD' : 'NTD' }),
    })),
  }
}

beforeEach(() => {
  vi.stubGlobal('navigator', { onLine: true })
  commits.length = 0
  vi.clearAllMocks()
  getDocsFromServer.mockImplementation(async (path) => records(path))
  writeBatch.mockImplementation(() => {
    const changes = []
    return {
      delete: (ref) => changes.push({ remove: ref }),
      set: (ref, value, options) => changes.push({ ref, value, options }),
      commit: async () => commits.push(changes),
    }
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('tracker data controls', () => {
  it('exports the entire signed-in ledger with original ids and preferences, without writes', async () => {
    getDocsFromServer.mockResolvedValueOnce(records('users/a/transactions', 620))
    const data = await exportTracker(db, 'a')
    expect(data.transactions).toHaveLength(620)
    expect(data.transactions[619]).toEqual({ id: '619', currency: 'USD' })
    expect(data.settings.budgets.USD).toBe(500)
    expect(data.goals).toHaveLength(1)
    expect(data.debts).toHaveLength(1)
    expect(writeBatch).not.toHaveBeenCalled()
  })

  it('resets only the current tracker and replaces preferences and defaults in one small commit', async () => {
    await resetTracker(db, 'a', 'NTD')
    expect(commits).toHaveLength(1)
    const changes = commits[0]
    expect(changes.filter((op) => op.remove).map((op) => op.remove).sort()).toEqual(
      ['accounts', 'categories', 'debts', 'funds', 'goals', 'recurring', 'transactions']
        .map((name) => 'users/a/' + name + '/0'),
    )
    expect(changes.filter((op) => op.ref?.startsWith('users/a/accounts/')).map((op) => op.value.name))
      .toEqual(['Cash', 'Bank'])
    expect(changes.filter((op) => op.ref?.startsWith('users/a/categories/')))
      .toHaveLength(DEFAULT_CATEGORIES.length)
    expect(changes.at(-1)).toEqual({
      ref: 'users/a/settings/preferences', value: { currencies: ['NTD'] }, options: {},
    })
  })

  it('clears older records across multiple batches and seeds only at the end', async () => {
    getDocsFromServer.mockResolvedValueOnce(records('users/a/transactions', 1001))
    await resetTracker(db, 'a', 'USD')
    expect(commits).toHaveLength(3)
    expect(commits.every((batch) => batch.length <= 500)).toBe(true)
    expect(commits.slice(0, -1).flat().every((op) => op.remove)).toBe(true)
    expect(new Set(commits.flat().map((op) => op.remove).filter(Boolean)).size).toBe(1007)
  })

  it('aborts before deleting anything if one collection cannot be read', async () => {
    getDocsFromServer.mockRejectedValueOnce(new Error('unavailable'))
    await expect(resetTracker(db, 'a', 'USD')).rejects.toThrow('unavailable')
    expect(writeBatch).not.toHaveBeenCalled()
  })

  it('rejects anonymous and offline requests before touching Firestore', async () => {
    await expect(resetTracker(db, null, 'USD')).rejects.toThrow()
    vi.stubGlobal('navigator', { onLine: false })
    await expect(resetTracker(db, 'a', 'USD')).rejects.toThrow()
    await expect(exportTracker(db, 'a')).rejects.toThrow()
    expect(getDocsFromServer).not.toHaveBeenCalled()
    expect(writeBatch).not.toHaveBeenCalled()
  })
})
