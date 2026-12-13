import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { MAX_SYNC_ATTEMPTS, syncEngine } from '../syncEngine'

const cloud = vi.hoisted(() => ({ rpc: vi.fn(), getUser: vi.fn(), from: vi.fn(), upsert: vi.fn() }))

vi.mock('../../lib/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: { rpc: cloud.rpc, from: cloud.from, auth: { getUser: cloud.getUser } },
}))

const enqueue = () => syncEngine.enqueueTransaction({ amount: 7.5, type: 'DEBIT' })

const queuedItem = async () => (await db.sync_queue.toArray())[0]

beforeEach(() => {
  localStorage.setItem('sw_supabase_uid', 'user-1')
  cloud.rpc.mockReset().mockResolvedValue({ data: { id: 'remote-1' }, error: null })
  cloud.getUser.mockReset().mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null })
  cloud.upsert.mockReset()
  cloud.from.mockReset().mockReturnValue({ upsert: cloud.upsert })
  // Only the debounce timer is faked: fake-indexeddb needs the real scheduler.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  return () => {
    vi.clearAllTimers()
    vi.useRealTimers()
    syncEngine.setSimulatedOffline(false)
    vi.clearAllTimers()
  }
})

describe('syncEngine', () => {
  it('pushes a queued transaction once, keyed by its clientUuid', async () => {
    const tx = await enqueue()

    await syncEngine.triggerSync()
    await syncEngine.triggerSync()

    expect(cloud.rpc).toHaveBeenCalledTimes(1)
    expect(cloud.rpc).toHaveBeenCalledWith(
      'record_transaction_rpc',
      expect.objectContaining({ p_id: tx.clientUuid, p_amount: 7.5 }),
    )
    expect(await db.sync_queue.count()).toBe(0)
    await expect(db.transactions.get(tx.id!)).resolves.toMatchObject({ syncStatus: 'synced', remoteId: 'remote-1' })
  })

  it('keeps the queue untouched while offline', async () => {
    syncEngine.setSimulatedOffline(true)
    await enqueue()

    await syncEngine.triggerSync()

    expect(cloud.rpc).not.toHaveBeenCalled()
    expect(syncEngine.getSnapshot()).toMatchObject({ isOnline: false, pendingCount: 1 })
  })

  it('marks an item failed after the maximum attempts, then recovers on retry', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    cloud.rpc.mockResolvedValue({ data: null, error: { message: 'boom' } })
    const tx = await enqueue()

    for (let i = 0; i < MAX_SYNC_ATTEMPTS + 1; i++) await syncEngine.triggerSync()

    expect(cloud.rpc).toHaveBeenCalledTimes(MAX_SYNC_ATTEMPTS)
    expect(syncEngine.getSnapshot()).toMatchObject({ pendingCount: 0, failedCount: 1 })
    await expect(db.transactions.get(tx.id!)).resolves.toMatchObject({ syncStatus: 'failed' })

    cloud.rpc.mockResolvedValue({ data: { id: 'remote-2' }, error: null })
    await syncEngine.retryAllFailed()

    expect(syncEngine.getSnapshot()).toMatchObject({ pendingCount: 0, failedCount: 0 })
    await expect(db.transactions.get(tx.id!)).resolves.toMatchObject({ syncStatus: 'synced' })
  })

  it('never queues demo-mode transactions', async () => {
    localStorage.setItem('token', 'sw-demo-session')

    const tx = await enqueue()

    expect(tx.syncStatus).toBe('synced')
    expect(await db.sync_queue.count()).toBe(0)
  })

  it("isolates one owner's queue from another on the same device", async () => {
    const tx = await enqueue()
    expect(await syncEngine.refreshPendingCount()).toBe(1)

    localStorage.setItem('sw_supabase_uid', 'user-2')
    cloud.getUser.mockResolvedValue({ data: { user: { id: 'user-2' } }, error: null })

    expect(await syncEngine.refreshPendingCount()).toBe(0)
    await syncEngine.triggerSync()

    expect(cloud.rpc).not.toHaveBeenCalled()
    expect(cloud.from).not.toHaveBeenCalled()
    // user-1's entry is untouched and waits for its owner to come back
    await expect(queuedItem()).resolves.toMatchObject({ ownerId: 'cloud:user-1', clientUuid: tx.clientUuid, attempts: 0 })
  })

  it('refuses to sync without an authenticated Supabase user', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    cloud.getUser.mockResolvedValue({ data: { user: null }, error: null })
    const tx = await enqueue()

    await syncEngine.triggerSync()

    // Nothing is written, so no row can ever be created with user_id: null
    expect(cloud.rpc).not.toHaveBeenCalled()
    expect(cloud.from).not.toHaveBeenCalled()
    expect(cloud.upsert).not.toHaveBeenCalled()
    await expect(queuedItem()).resolves.toMatchObject({ attempts: 1, lastError: expect.stringContaining('Cloud') })
    expect(syncEngine.getSnapshot()).toMatchObject({ pendingCount: 1, lastError: expect.stringContaining('Cloud') })
    await expect(db.transactions.get(tx.id!)).resolves.toMatchObject({ syncStatus: 'pending' })
  })

  it('retryItem resets the attempts of a failed item and syncs it', async () => {
    const tx = await enqueue()
    const { id } = await queuedItem()
    await db.sync_queue.update(id!, { attempts: MAX_SYNC_ATTEMPTS, lastError: 'boom' })
    await db.transactions.update(tx.id!, { syncStatus: 'failed' })

    await syncEngine.retryItem(id!)

    expect(cloud.rpc).toHaveBeenCalledTimes(1)
    expect(await db.sync_queue.count()).toBe(0)
    await expect(db.transactions.get(tx.id!)).resolves.toMatchObject({ syncStatus: 'synced' })
  })

  it('discardItem drops the queue entry without ever sending it', async () => {
    const tx = await enqueue()
    const { id } = await queuedItem()

    await syncEngine.discardItem(id!)
    await syncEngine.triggerSync()

    expect(cloud.rpc).not.toHaveBeenCalled()
    expect(await db.sync_queue.count()).toBe(0)
    expect(syncEngine.getSnapshot()).toMatchObject({ pendingCount: 0, failedCount: 0 })
    await expect(db.transactions.get(tx.id!)).resolves.toMatchObject({ syncStatus: 'failed' })
  })

  it('replays a lost response with the same p_id and never mutates the balance itself', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    cloud.rpc.mockResolvedValueOnce({ data: null, error: { message: 'network timeout' } })
    await db.wallet.put({ id: 'SW-1', ownerId: 'cloud:user-1', balance: 100, currency: 'TND', updatedAt: '2026-01-01' })
    const tx = await enqueue()

    await syncEngine.triggerSync()
    await syncEngine.triggerSync()

    expect(cloud.rpc).toHaveBeenCalledTimes(2)
    for (const [name, args] of cloud.rpc.mock.calls) {
      expect(name).toBe('record_transaction_rpc')
      expect(args).toMatchObject({ p_id: tx.clientUuid })
    }
    // The ledger RPC is the only writer: no direct table access, no local balance change
    expect(cloud.from).not.toHaveBeenCalled()
    await expect(db.wallet.get('SW-1')).resolves.toMatchObject({ balance: 100 })
    expect(await db.transactions.count()).toBe(1)
  })
})
