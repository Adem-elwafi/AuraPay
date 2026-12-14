import { AxiosError } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../../api/axiosConfig'
import type { TransactionResponse } from '../../../api/types'
import { db } from '../../../lib/db'
import { DEMO_ACCOUNT_NUMBER } from '../../../lib/demoData'
import { registerLocalAccount, toLocalToken } from '../../../lib/localAuth'
import { getDashboardBundle, getDashboardStats } from '../../../services/analytics.service'
import { createDeposit, getTransactionHistory, getTransactionPage } from '../../../services/transaction.service'
import { paginateTransactions } from '../adapters/shared'
import { getRepository, resetRepositoryCache, resolveSessionMode } from '../index'

// The Supabase client is a module constant: swap it for a controllable fake
const cloud = vi.hoisted(() => ({
  configured: false,
  rpc: vi.fn(),
  from: vi.fn(),
  getSession: vi.fn(),
}))

vi.mock('../../../lib/supabase', () => ({
  get isSupabaseConfigured() {
    return cloud.configured
  },
  get supabase() {
    return cloud.configured ? { rpc: cloud.rpc, from: cloud.from, auth: { getSession: cloud.getSession } } : null
  },
}))

/** Chainable stand-in for a PostgREST query builder that records its calls. */
function queryBuilder(result: { data?: unknown; error?: unknown; count?: number | null }) {
  const calls: unknown[][] = []
  const builder: Record<string, unknown> = {}
  for (const method of ['select', 'eq', 'ilike', 'gte', 'lte', 'order', 'or', 'limit', 'insert', 'update', 'upsert', 'delete']) {
    builder[method] = (...args: unknown[]) => {
      calls.push([method, ...args])
      return builder
    }
  }
  builder.maybeSingle = async () => result
  builder.then = (resolve: (value: unknown) => unknown) => resolve({ error: null, ...result })
  return { builder, calls }
}

const tx = (id: string | number, timestamp: string, extra: Partial<TransactionResponse> = {}): TransactionResponse => ({
  id,
  timestamp,
  amount: 10,
  type: 'DEBIT',
  category: 'AUTRE',
  description: `op ${id}`,
  senderAccountNumber: null,
  recipientAccountNumber: null,
  ...extra,
})

const axiosError = (status: number) => new AxiosError('failed', undefined, undefined, undefined, { status } as never)

beforeEach(() => {
  cloud.configured = false
  cloud.rpc.mockReset()
  cloud.from.mockReset()
  cloud.getSession.mockReset()
  resetRepositoryCache()
})

afterEach(() => {
  window.history.replaceState({}, '', '/')
})

describe('resolveSessionMode', () => {
  it('prefers demo, then local, then Supabase, then Spring', () => {
    expect(resolveSessionMode()).toBe('spring')

    cloud.configured = true
    expect(resolveSessionMode()).toBe('supabase')

    localStorage.setItem('token', 'sw-local-abc')
    expect(resolveSessionMode()).toBe('local')

    window.history.replaceState({}, '', '/dashboard?demo=true')
    expect(resolveSessionMode()).toBe('demo')

    window.history.replaceState({}, '', '/')
    localStorage.setItem('token', 'sw-demo-session')
    expect(resolveSessionMode()).toBe('demo')
  })
})

describe('getRepository', () => {
  it('caches the bundle until the mode changes or the cache is reset', () => {
    const spring = getRepository()
    expect(getRepository()).toBe(spring)

    localStorage.setItem('token', 'sw-demo-session')
    const demo = getRepository()
    expect(demo).not.toBe(spring)
    expect(demo.mode).toBe('demo')

    resetRepositoryCache()
    expect(getRepository()).not.toBe(demo)
  })
})

describe('paginateTransactions', () => {
  const sameTime = '2026-03-10T12:00:00.000Z'
  const rows = [
    tx('a', sameTime),
    tx('c', sameTime),
    tx('old', '2026-01-05T12:00:00.000Z', { category: 'CAFE', description: 'Café du Lac' }),
    tx('b', sameTime, { type: 'CREDIT', recipientAccountNumber: 'SW-42' }),
    tx('new', '2026-05-01T12:00:00.000Z'),
  ]
  const ids = (items: TransactionResponse[]) => items.map((item) => item.id)

  it('sorts by timestamp then id, both descending', () => {
    expect(ids(paginateTransactions(rows).items)).toEqual(['new', 'c', 'b', 'a', 'old'])
    expect(ids(paginateTransactions([tx(9, sameTime), tx(10, sameTime)]).items)).toEqual([10, 9])
  })

  it('walks pages across equal timestamps without skipping or repeating', () => {
    const seen: Array<string | number> = []
    let cursor: string | null = null
    do {
      const page = paginateTransactions(rows, { cursor, limit: 2 })
      expect(page.totalCount).toBe(5)
      expect(page.hasMore).toBe(page.nextCursor !== null)
      seen.push(...ids(page.items))
      cursor = page.nextCursor
    } while (cursor)

    expect(seen).toEqual(['new', 'c', 'b', 'a', 'old'])
  })

  it('keeps its position when the cursor row has been removed', () => {
    const first = paginateTransactions(rows, { limit: 2 })
    const rest = paginateTransactions(
      rows.filter((row) => row.id !== 'c'),
      { cursor: first.nextCursor }
    )
    expect(ids(rest.items)).toEqual(['b', 'a', 'old'])
  })

  it('filters by category, type, text and date', () => {
    expect(ids(paginateTransactions(rows, { category: 'CAFE' }).items)).toEqual(['old'])
    expect(ids(paginateTransactions(rows, { type: 'CREDIT' }).items)).toEqual(['b'])
    expect(ids(paginateTransactions(rows, { q: 'café du' }).items)).toEqual(['old'])
    expect(ids(paginateTransactions(rows, { q: 'sw-42' }).items)).toEqual(['b'])
    expect(ids(paginateTransactions(rows, { dateFrom: '2026-05-01' }).items)).toEqual(['new'])
    expect(ids(paginateTransactions(rows, { dateTo: '2026-01-05' }).items)).toEqual(['old'])
  })
})

describe.each(['demo', 'local'] as const)('%s adapter', (mode) => {
  let account: string

  const balance = async () => (await db.wallet.get(account))!.balance

  beforeEach(async () => {
    if (mode === 'demo') {
      localStorage.setItem('token', 'sw-demo-session')
      account = DEMO_ACCOUNT_NUMBER
    } else {
      const local = await registerLocalAccount({ username: 'amel', email: 'amel@example.tn', password: 'pass-1234' })
      localStorage.setItem('token', toLocalToken(local))
      account = local.accountNumber
      await createDeposit({ amount: 100 })
    }
    await getTransactionHistory()
  })

  it('creates, lists, pages and undoes entries', async () => {
    const repo = getRepository()
    const before = await balance()
    const count = (await repo.transactions.listAll()).length

    const expense = await repo.transactions.createExpense({ amount: 1.5, category: 'CAFE', description: 'Express' })
    expect(await balance()).toBeCloseTo(before - 1.5, 3)
    expect((await repo.transactions.listPage({ limit: 1 })).totalCount).toBe(count + 1)

    await repo.transactions.undo(expense.id)
    expect(await balance()).toBe(before)
    expect(await repo.transactions.listAll()).toHaveLength(count)
  })

  it('rejects overdrafts and invalid amounts without writing anything', async () => {
    const repo = getRepository()
    const before = await balance()
    const rows = await db.transactions.count()
    const queued = await db.sync_queue.count()

    await expect(
      repo.transactions.createExpense({ amount: before + 1, category: 'AUTRE', description: '' })
    ).rejects.toThrow('insuffisant')
    await expect(repo.transactions.createDeposit({ amount: 1.0001 })).rejects.toThrow('Montant invalide')
    await expect(repo.transactions.createDeposit({ amount: -5 })).rejects.toThrow('Montant invalide')

    expect(await balance()).toBe(before)
    expect(await db.transactions.count()).toBe(rows)
    expect(await db.sync_queue.count()).toBe(queued)
  })

  it('never lets concurrent debits overdraw', async () => {
    const repo = getRepository()
    const cards = await repo.cards.list()
    if (cards[0]) {
      await repo.cards.update(cards[0].id, { dailyLimit: 10000, monthlyLimit: 20000 })
    }
    const request = { amount: await balance(), category: 'AUTRE', description: 'all' }

    const results = await Promise.allSettled([
      repo.transactions.createExpense(request),
      repo.transactions.createExpense(request),
    ])

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    expect(await balance()).toBe(0)
  })

  it('exposes the wallet, budget, card and contacts', async () => {
    const repo = getRepository()
    expect(await repo.wallet.getCurrentAccountNumber()).toBe(account)

    expect(repo.budgets.getMonthlyLimit()).toBe(2000)
    repo.budgets.setMonthlyLimit(750)
    expect(localStorage.getItem('sw_monthly_budget')).toBe('750')
    expect(repo.budgets.getMonthlyLimit()).toBe(750)

    repo.cards.setFrozen(true)
    expect(repo.cards.isFrozen()).toBe(true)

    await repo.transactions.initiateTransfer({ amount: 1, recipientAccountNumber: 'SW-999', description: 'Loyer' })
    // The newest entry comes first, so the new counterparty is among the three contacts
    const contacts = repo.contacts.listRecentFromHistory(await repo.transactions.listAll())
    expect(contacts.map((contact) => contact.walletId)).toContain('SW-999')
  })

  it('updates transactions and enforces split totals', async () => {
    const repo = getRepository()
    const expense = await repo.transactions.createExpense({ amount: 30, category: 'ALIMENTATION', description: 'Market' })

    const updated = await repo.transactions.update(expense.id, {
      description: 'Carrefour Split',
      notes: 'Courses semaine',
      tags: ['maison', 'courses'],
      splits: [
        { category: 'ALIMENTATION', amount: 20 },
        { category: 'CAFE', amount: 10 },
      ],
    })

    expect(updated.description).toBe('Carrefour Split')
    expect(updated.notes).toBe('Courses semaine')
    expect(updated.tags).toEqual(['maison', 'courses'])
    expect(updated.splits).toHaveLength(2)

    await expect(
      repo.transactions.update(expense.id, {
        splits: [
          { category: 'ALIMENTATION', amount: 20 },
          { category: 'CAFE', amount: 10.001 },
        ],
      })
    ).rejects.toThrow('dépass')
  })

  it('supports category budgets CRUD', async () => {
    const repo = getRepository()
    const created = await repo.budgets.upsert({
      category: 'SANTE',
      monthlyLimit: 300,
      monthYear: '2026-12',
      rollover: true,
    })
    expect(created).toMatchObject({ category: 'SANTE', monthlyLimit: 300, monthYear: '2026-12', rollover: true })

    const updated = await repo.budgets.upsert({
      category: 'SANTE',
      monthlyLimit: 450,
      monthYear: '2026-12',
      rollover: false,
    })
    expect(updated.id).toBe(created.id)
    expect(updated.monthlyLimit).toBe(450)
    expect((await repo.budgets.list('2026-12')).some((b) => b.id === created.id)).toBe(true)

    await repo.budgets.remove(created.id)
    expect((await repo.budgets.list('2026-12')).some((b) => b.id === created.id)).toBe(false)
  })

  it('manages cards and enforces freeze and daily/monthly spend limits', async () => {
    const repo = getRepository()
    const existing = await repo.cards.list()
    const card =
      existing[0] ??
      (await repo.cards.create({ label: 'Main Virtual', dailyLimit: 50, monthlyLimit: 80 }))

    expect(card.maskedPan).toMatch(/^4532 •••• •••• \d{4}$/)

    await repo.cards.update(card.id, { status: 'FROZEN', dailyLimit: 50, monthlyLimit: 80 })
    expect(repo.cards.isFrozen()).toBe(true)
    await expect(
      repo.transactions.createExpense({ amount: 5, category: 'CAFE', description: 'Frozen try' })
    ).rejects.toThrow('Card is frozen')

    await repo.cards.update(card.id, { status: 'ACTIVE', dailyLimit: 50, monthlyLimit: 80 })
    expect(repo.cards.isFrozen()).toBe(false)

    // Exceeds daily limit (50) while within balance
    await expect(
      repo.transactions.createExpense({ amount: 60, category: 'CAFE', description: 'Too high daily' })
    ).rejects.toThrow('Daily card limit exceeded')

    // Test monthly limit independently of daily limit (spend on an earlier day in the same month)
    const now = new Date()
    const otherDay = now.getDate() > 1 ? 1 : 2
    const otherDayIso = new Date(now.getFullYear(), now.getMonth(), otherDay, 12, 0, 0).toISOString()
    const targetDayIso = new Date(
      now.getFullYear(),
      now.getMonth(),
      otherDay === 1 ? now.getDate() : 3,
      12,
      0,
      0
    ).toISOString()

    await repo.cards.update(card.id, { dailyLimit: 5000, monthlyLimit: 5000 })
    await repo.transactions.createExpense({
      amount: 50,
      category: 'CAFE',
      description: 'Earlier in month',
      timestamp: otherDayIso,
    })

    const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    const ownerTxs = await db.transactions.where('ownerId').equals(mode === 'demo' ? 'demo' : (await db.wallet.get(account))!.ownerId!).toArray()
    const monthCardSpend = ownerTxs
      .filter((t) => t.type === 'DEBIT' && t.paymentMethod === 'Carte' && t.timestamp.startsWith(monthPrefix))
      .reduce((sum, t) => sum + Number(t.amount), 0)

    await repo.cards.update(card.id, { dailyLimit: 90, monthlyLimit: Math.ceil(monthCardSpend) + 40 })
    await expect(
      repo.transactions.createExpense({
        amount: 50,
        category: 'CAFE',
        description: 'Too high monthly',
        timestamp: targetDayIso,
      })
    ).rejects.toThrow('Monthly card limit exceeded')
  })

  it('lists wallets, creates FX wallets and performs atomic inter-wallet FX transfers', async () => {
    const repo = getRepository()
    const eurWallet = await repo.wallet.createWallet({
      label: 'Euro Vault',
      currency: 'EUR',
      walletType: 'FX',
      initialBalance: 10,
    })
    expect(eurWallet).toMatchObject({ label: 'Euro Vault', currency: 'EUR', walletType: 'FX', balance: 10 })

    const walletsBefore = await repo.wallet.listWallets()
    const primary = walletsBefore.find((w) => w.accountNumber === account)!
    expect(primary).toBeDefined()

    const txRecord = await repo.wallet.transferBetweenWallets({
      fromWalletId: primary.accountNumber,
      toWalletId: eurWallet.accountNumber,
      amount: 33.5,
      description: 'Convert to EUR',
    })
    expect(txRecord.amount).toBe(33.5)

    const walletsAfter = await repo.wallet.listWallets()
    const updatedPrimary = walletsAfter.find((w) => w.accountNumber === primary.accountNumber)!
    const updatedEur = walletsAfter.find((w) => w.accountNumber === eurWallet.accountNumber)!
    expect(updatedPrimary.balance).toBeCloseTo(primary.balance - 33.5, 3)
    expect(updatedEur.balance).toBe(20) // 10 + (33.5 / 3.35 = 10)
  })

  it('supports Stage 3B beneficiaries, lookup, money requests, savings goals, recurring bills & rules', async () => {
    const repo = getRepository()

    // Lookup directory handle works in both demo and local modes
    const lookedUp = await repo.beneficiaries.lookupRecipient('@yasmine')
    expect(lookedUp).toMatchObject({
      accountNumber: 'SW-8821904412',
      displayName: 'Yasmine Ben Ali',
    })
    expect(await repo.beneficiaries.lookupRecipient('not-a-recipient')).toBeNull()

    // Beneficiaries CRUD + favorite toggle
    const ben = await repo.beneficiaries.create({
      name: 'Sami Gharbi',
      accountNumber: 'SW-11223344',
      handle: 'sami',
    })
    expect(ben.handle).toBe('@sami')
    const benFav = await repo.beneficiaries.toggleFavorite(ben.id)
    expect(benFav.favorite).toBe(true)
    expect((await repo.beneficiaries.list()).some((b) => b.id === ben.id)).toBe(true)
    await repo.beneficiaries.remove(ben.id)

    // Money requests create & respond
    const req = await repo.moneyRequests.create({
      counterpartyAccountNumber: 'SW-8821904412',
      counterpartyName: 'Yasmine Ben Ali',
      amount: 15,
      note: 'Coffee',
    })
    expect(req.status).toBe('PENDING')
    const paidReq = await repo.moneyRequests.respond(req.id, 'PAY')
    expect(paidReq.status).toBe('PAID')

    // Savings goals create, atomic fund & withdraw
    const goal = await repo.savingsGoals.create({
      name: 'Vacances',
      targetAmount: 500,
      initialAmount: 0,
    })
    const balBeforeFund = await balance()
    const funded = await repo.savingsGoals.fund(goal.id, 25)
    expect(funded.currentAmount).toBe(25)
    expect(await balance()).toBeCloseTo(balBeforeFund - 25, 3)

    const withdrawn = await repo.savingsGoals.withdraw(goal.id, 10)
    expect(withdrawn.currentAmount).toBe(15)
    expect(await balance()).toBeCloseTo(balBeforeFund - 15, 3)

    await expect(repo.savingsGoals.withdraw(goal.id, 50)).rejects.toThrow('insuffisant')
    await repo.savingsGoals.remove(goal.id)

    // Recurring bills CRUD
    const bill = await repo.recurringBills.create({
      title: 'STEG',
      provider: 'STEG',
      amount: 80,
      category: 'FACTURES',
      cadence: 'MONTHLY',
      nextDueDate: '2026-12-25',
    })
    expect(bill.active).toBe(true)
    const paused = await repo.recurringBills.toggleActive(bill.id, false)
    expect(paused.active).toBe(false)
    await repo.recurringBills.remove(bill.id)

    // Categorization rules CRUD
    const rule = await repo.rules.create({
      pattern: 'NETFLIX',
      category: 'LOISIRS',
      priority: 15,
    })
    expect(rule.enabled).toBe(true)
    const disabled = await repo.rules.toggleEnabled(rule.id, false)
    expect(disabled.enabled).toBe(false)
    await repo.rules.remove(rule.id)
  })
})

describe('supabase adapter', () => {
  const row = (id: string, timestamp = '2026-03-10T12:00:00+00:00') => ({
    id,
    timestamp,
    amount: '10.000',
    type: 'DEBIT',
    category: 'AUTRE',
    description: id,
  })
  const wallet = { data: { account_number: 'SW-CLOUD', balance: '50.000', currency: 'TND' } }
  const offline = { data: null, error: { code: '', message: 'TypeError: Failed to fetch' } }

  beforeEach(() => {
    cloud.configured = true
    cloud.getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } })
    localStorage.setItem('sw_supabase_uid', 'u1')
  })

  it('pages with a composite keyset and limit + 1', async () => {
    const { builder, calls } = queryBuilder({ data: [row('c'), row('b'), row('a')], count: 3 })
    cloud.from.mockReturnValue(builder)

    const page = await getTransactionPage({ limit: 2, category: 'AUTRE', q: '50%' })

    expect(page.items.map((item) => item.id)).toEqual(['c', 'b'])
    expect(page).toMatchObject({ totalCount: 3, hasMore: true, nextCursor: '2026-03-10T12:00:00+00:00|b' })
    expect(calls).toContainEqual(['limit', 3])
    expect(calls).toContainEqual(['eq', 'category', 'AUTRE'])
    expect(calls).toContainEqual(['ilike', 'description', '%50\\%%'])

    await getTransactionPage({ limit: 2, cursor: page.nextCursor })
    expect(calls).toContainEqual([
      'or',
      'timestamp.lt."2026-03-10T12:00:00+00:00",and(timestamp.eq."2026-03-10T12:00:00+00:00",id.lt."b")',
    ])
  })

  it('returns the dashboard RPC result', async () => {
    const bundle = { stats: { totalRevenues: 7 }, chart: [] }
    cloud.rpc.mockResolvedValue({ data: bundle, error: null })

    expect(await getDashboardBundle()).toEqual(bundle)
    expect(cloud.rpc).toHaveBeenCalledWith('get_dashboard_analytics_rpc', { p_days: 30 })
    expect(cloud.from).not.toHaveBeenCalled()
  })

  it.each(['PGRST202', '42883'])('computes analytics on the client when the RPC is missing (%s)', async (code) => {
    cloud.rpc.mockResolvedValue({ data: null, error: { code, message: 'missing' } })
    const credit = { ...row('x', new Date().toISOString()), type: 'CREDIT' }
    cloud.from.mockImplementation(
      (table: string) => queryBuilder(table === 'wallets' ? wallet : { data: [credit] }).builder
    )

    expect((await getDashboardStats()).totalRevenues).toBe(10)
  })

  it('queues an expense when the network is down and shows it on page 1', async () => {
    cloud.from.mockImplementation(
      (table: string) => queryBuilder(table === 'wallets' ? wallet : { data: [], count: 0 }).builder
    )
    await getRepository().wallet.getCurrentAccountNumber()
    cloud.rpc.mockResolvedValue(offline)

    const repo = getRepository().transactions
    const queued = await repo.createExpense({ amount: 20, category: 'CAFE', description: 'Offline' })

    expect(queued).toMatchObject({ pendingSync: true, amount: 20 })
    expect((await db.wallet.get('SW-CLOUD'))!.balance).toBe(30)
    const [item] = await db.sync_queue.toArray()
    expect(item).toMatchObject({ ownerId: 'cloud:u1', clientUuid: cloud.rpc.mock.calls[0][1].p_id })
    expect((await repo.listPage({ limit: 5 })).items).toEqual([queued])

    await expect(repo.createExpense({ amount: 31, category: 'CAFE', description: '' })).rejects.toThrow('insuffisant')

    await repo.undo(queued.id)
    expect(await db.sync_queue.count()).toBe(0)
    expect(await db.transactions.count()).toBe(0)
  })

  it('never queues a transfer', async () => {
    cloud.rpc.mockResolvedValue(offline)

    await expect(
      getRepository().transactions.initiateTransfer({ amount: 5, recipientAccountNumber: 'SW-1', description: '' })
    ).rejects.toThrow('Connexion requise')
    expect(await db.sync_queue.count()).toBe(0)
  })

  it('surfaces a server refusal instead of queueing it', async () => {
    cloud.from.mockReturnValue(queryBuilder(wallet).builder)
    cloud.rpc.mockResolvedValue({ data: null, error: { code: 'P0001', message: 'Insufficient balance' } })

    await expect(createDeposit({ amount: 5 })).rejects.toThrow('Insufficient balance')
    expect(await db.sync_queue.count()).toBe(0)
  })

  it('handles Stage 3A budgets (with rollover column fallback), cards, wallets and tx update', async () => {
    const repo = getRepository()
    cloud.from.mockImplementation((table: string) => {
      if (table === 'budgets') {
        return {
          select: () => ({
            eq: () => ({
              eq: async () => ({ data: [{ id: 'b1', category: 'CAFE', monthly_limit: 120, month_year: '2026-12', rollover: true }], error: null }),
            }),
          }),
          upsert: (payload: Record<string, unknown>) => ({
            select: () => ({
              maybeSingle: async () =>
                'rollover' in payload
                  ? { data: null, error: { code: 'PGRST204', message: 'Could not find rollover column' } }
                  : { data: { id: 'b1', category: 'CAFE', monthly_limit: 150, month_year: '2026-12' }, error: null },
            }),
          }),
        }
      }
      if (table === 'cards') {
        return queryBuilder({ data: null, error: { code: '42P01', message: 'relation "cards" does not exist' } }).builder
      }
      return queryBuilder(wallet).builder
    })

    const budgets = await repo.budgets.list('2026-12')
    expect(budgets).toEqual([{ id: 'b1', category: 'CAFE', monthlyLimit: 120, monthYear: '2026-12', rollover: true }])

    const savedBudget = await repo.budgets.upsert({ category: 'CAFE', monthlyLimit: 150, monthYear: '2026-12', rollover: true })
    expect(savedBudget.monthlyLimit).toBe(150)

    // Cards fall back cleanly to Dexie when table is not yet deployed
    const createdCard = await repo.cards.create({ label: 'Cloud Fallback' })
    expect(createdCard.label).toBe('Cloud Fallback')
    expect(await repo.cards.list()).toHaveLength(1)

    // update_transaction_rpc
    cloud.rpc.mockResolvedValueOnce({ data: { ...row('tx-1'), notes: 'Updated note' }, error: null })
    const updatedTx = await repo.transactions.update('tx-1', { notes: 'Updated note' })
    expect(cloud.rpc).toHaveBeenCalledWith('update_transaction_rpc', expect.objectContaining({ p_tx_id: 'tx-1', p_notes: 'Updated note' }))
    expect(updatedTx.notes).toBe('Updated note')

    // transfer_between_wallets_rpc
    cloud.rpc.mockResolvedValueOnce({ data: { id: 'tr-1', amount: 10 }, error: null })
    const transferTx = await repo.wallet.transferBetweenWallets({ fromWalletId: 'SW-CLOUD', toWalletId: 'SW-SAV', amount: 10 })
    expect(cloud.rpc).toHaveBeenCalledWith('transfer_between_wallets_rpc', expect.objectContaining({ p_from_wallet_id: 'SW-CLOUD', p_to_wallet_id: 'SW-SAV', p_amount: 10 }))
    expect(transferTx.id).toBe('tr-1')
  })

  it('handles Stage 3B lookup_recipient_rpc, fund_savings_goal_rpc, and missing-table fallbacks', async () => {
    const repo = getRepository()
    cloud.from.mockImplementation((table: string) => {
      if (table === 'wallets') return queryBuilder(wallet).builder
      return queryBuilder({ data: null, error: { code: '42P01', message: `relation "${table}" does not exist` } }).builder
    })

    // lookup_recipient_rpc success
    cloud.rpc.mockResolvedValueOnce({
      data: { account_number: 'SW-8821904412', display_name: 'Yasmine Ben Ali', handle: '@yasmine' },
      error: null,
    })
    const found = await repo.beneficiaries.lookupRecipient('@yasmine')
    expect(cloud.rpc).toHaveBeenCalledWith('lookup_recipient_rpc', { p_identifier: '@yasmine' })
    expect(found).toMatchObject({ accountNumber: 'SW-8821904412', displayName: 'Yasmine Ben Ali' })

    // fund_savings_goal_rpc success
    cloud.rpc.mockResolvedValueOnce({
      data: { id: 'g1', name: 'Urgence', target_amount: 1000, current_amount: 250, currency: 'TND' },
      error: null,
    })
    const goal = await repo.savingsGoals.fund('g1', 50)
    expect(cloud.rpc).toHaveBeenCalledWith('fund_savings_goal_rpc', { p_goal_id: 'g1', p_amount: 50 })
    expect(goal.currentAmount).toBe(250)

    // Missing table falls back cleanly to Dexie
    const createdBill = await repo.recurringBills.create({
      title: 'Topnet',
      amount: 59.9,
      category: 'FACTURES',
      cadence: 'MONTHLY',
      nextDueDate: '2026-12-20',
    })
    expect(createdBill.title).toBe('Topnet')
    expect(await repo.recurringBills.list()).toHaveLength(1)
  })
})

describe('spring adapter', () => {
  const history = [tx(1, '2026-01-01T00:00:00Z'), tx(2, '2026-02-01T00:00:00Z')]

  it('returns the paginated response of the server', async () => {
    const page = { items: history, nextCursor: 'n', totalCount: 9, hasMore: true }
    const get = vi.spyOn(api, 'get').mockResolvedValue({ data: page })

    expect(await getTransactionPage({ limit: 2, q: 'x' })).toEqual(page)
    expect(get).toHaveBeenCalledWith('/v1/transactions', { params: { limit: 2, q: 'x' } })
  })

  it.each([
    ['a 404', () => Promise.reject(axiosError(404))],
    ['a plain array', () => Promise.resolve({ data: history })],
  ])('paginates the history on the client after %s', async (_label, respond) => {
    vi.spyOn(api, 'get').mockImplementation(((url: string) =>
      url === '/v1/transactions' ? respond() : Promise.resolve({ data: history })) as never)

    const page = await getTransactionPage({ limit: 1 })

    expect(page).toMatchObject({ totalCount: 2, hasMore: true })
    expect(page.items[0].id).toBe(2)
  })

  it('filters dates on the client, which the endpoint cannot do', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue({ data: history })

    const page = await getTransactionPage({ dateFrom: '2026-01-15' })

    expect(page.items.map((item) => item.id)).toEqual([2])
    expect(get).toHaveBeenCalledExactlyOnceWith('/v1/transactions/history')
  })

  it('does not hide other errors', async () => {
    vi.spyOn(api, 'get').mockRejectedValue(axiosError(500))
    await expect(getTransactionPage()).rejects.toThrow()
  })

  it('calls Stage 3A endpoints for tx update, budgets, cards and wallets', async () => {
    const repo = getRepository()
    const getSpy = vi.spyOn(api, 'get').mockResolvedValue({ data: [] })
    const postSpy = vi.spyOn(api, 'post').mockResolvedValue({ data: { id: 'c1', label: 'Spring Card' } })
    const putSpy = vi.spyOn(api, 'put').mockResolvedValue({ data: { id: 'b1', category: 'CAFE', monthlyLimit: 90, monthYear: '2026-12', rollover: false } })
    const patchSpy = vi.spyOn(api, 'patch').mockResolvedValue({ data: tx(1, '2026-01-01T00:00:00Z', { notes: 'ok' }) })
    const delSpy = vi.spyOn(api, 'delete').mockResolvedValue({ data: undefined })

    await repo.transactions.update(1, { notes: 'ok' })
    expect(patchSpy).toHaveBeenCalledWith('/v1/transactions/1', { notes: 'ok' })

    await repo.budgets.list('2026-12')
    expect(getSpy).toHaveBeenCalledWith('/v1/budgets', { params: { monthYear: '2026-12' } })

    await repo.budgets.upsert({ category: 'CAFE', monthlyLimit: 90, monthYear: '2026-12' })
    expect(putSpy).toHaveBeenCalledWith('/v1/budgets', { category: 'CAFE', monthlyLimit: 90, monthYear: '2026-12' })

    await repo.budgets.remove('b1')
    expect(delSpy).toHaveBeenCalledWith('/v1/budgets/b1')

    await repo.cards.list()
    expect(getSpy).toHaveBeenCalledWith('/v1/cards')

    await repo.cards.create({ label: 'Spring Card' })
    expect(postSpy).toHaveBeenCalledWith('/v1/cards', { label: 'Spring Card' })

    await repo.cards.update('c1', { status: 'FROZEN' })
    expect(patchSpy).toHaveBeenCalledWith('/v1/cards/c1', { status: 'FROZEN' })
    expect(repo.cards.isFrozen()).toBe(true)

    await repo.wallet.listWallets()
    expect(getSpy).toHaveBeenCalledWith('/v1/wallets')

    await repo.wallet.createWallet({ label: 'EUR', currency: 'EUR', walletType: 'FX' })
    expect(postSpy).toHaveBeenCalledWith('/v1/wallets', { label: 'EUR', currency: 'EUR', walletType: 'FX' })

    await repo.wallet.transferBetweenWallets({ fromWalletId: 'w1', toWalletId: 'w2', amount: 25 })
    expect(postSpy).toHaveBeenCalledWith('/v1/wallets/transfer', { fromWalletId: 'w1', toWalletId: 'w2', amount: 25 })
  })

  it('calls Stage 3B endpoints for beneficiaries, money requests, goals, recurring and rules', async () => {
    const repo = getRepository()
    const getSpy = vi.spyOn(api, 'get').mockResolvedValue({ data: [] })
    const postSpy = vi.spyOn(api, 'post').mockResolvedValue({ data: { id: 'id-1' } })
    const patchSpy = vi.spyOn(api, 'patch').mockResolvedValue({ data: { id: 'id-1', active: false } })
    const delSpy = vi.spyOn(api, 'delete').mockResolvedValue({ data: undefined })

    await repo.beneficiaries.list()
    expect(getSpy).toHaveBeenCalledWith('/v1/beneficiaries')
    await repo.beneficiaries.create({ name: 'Yasmine', accountNumber: 'SW-1' })
    expect(postSpy).toHaveBeenCalledWith('/v1/beneficiaries', { name: 'Yasmine', accountNumber: 'SW-1' })
    await repo.beneficiaries.lookupRecipient('@yasmine')
    expect(getSpy).toHaveBeenCalledWith('/v1/beneficiaries/lookup', { params: { identifier: '@yasmine' } })
    await repo.beneficiaries.toggleFavorite('b1')
    expect(patchSpy).toHaveBeenCalledWith('/v1/beneficiaries/b1/favorite')
    await repo.beneficiaries.remove('b1')
    expect(delSpy).toHaveBeenCalledWith('/v1/beneficiaries/b1')

    await repo.moneyRequests.list()
    expect(getSpy).toHaveBeenCalledWith('/v1/money-requests')
    await repo.moneyRequests.create({ counterpartyAccountNumber: 'SW-1', amount: 20 })
    expect(postSpy).toHaveBeenCalledWith('/v1/money-requests', { counterpartyAccountNumber: 'SW-1', amount: 20 })
    await repo.moneyRequests.respond('mr1', 'PAY')
    expect(postSpy).toHaveBeenCalledWith('/v1/money-requests/mr1/respond', { action: 'PAY' })

    await repo.savingsGoals.list()
    expect(getSpy).toHaveBeenCalledWith('/v1/goals')
    await repo.savingsGoals.create({ name: 'Voyage', targetAmount: 1000 })
    expect(postSpy).toHaveBeenCalledWith('/v1/goals', { name: 'Voyage', targetAmount: 1000 })
    await repo.savingsGoals.fund('g1', 50)
    expect(postSpy).toHaveBeenCalledWith('/v1/goals/g1/fund', { amount: 50 })
    await repo.savingsGoals.withdraw('g1', 20)
    expect(postSpy).toHaveBeenCalledWith('/v1/goals/g1/withdraw', { amount: 20 })
    await repo.savingsGoals.remove('g1')
    expect(delSpy).toHaveBeenCalledWith('/v1/goals/g1')

    await repo.recurringBills.list()
    expect(getSpy).toHaveBeenCalledWith('/v1/recurring')
    await repo.recurringBills.create({ title: 'STEG', amount: 120, category: 'FACTURES', cadence: 'MONTHLY', nextDueDate: '2026-12-20' })
    expect(postSpy).toHaveBeenCalledWith('/v1/recurring', { title: 'STEG', amount: 120, category: 'FACTURES', cadence: 'MONTHLY', nextDueDate: '2026-12-20' })
    await repo.recurringBills.toggleActive('rb1', false)
    expect(patchSpy).toHaveBeenCalledWith('/v1/recurring/rb1', { active: false })
    await repo.recurringBills.remove('rb1')
    expect(delSpy).toHaveBeenCalledWith('/v1/recurring/rb1')

    await repo.rules.list()
    expect(getSpy).toHaveBeenCalledWith('/v1/rules')
    await repo.rules.create({ pattern: 'STEG', category: 'FACTURES' })
    expect(postSpy).toHaveBeenCalledWith('/v1/rules', { pattern: 'STEG', category: 'FACTURES' })
    await repo.rules.toggleEnabled('ru1', false)
    expect(patchSpy).toHaveBeenCalledWith('/v1/rules/ru1', { enabled: false })
    await repo.rules.remove('ru1')
    expect(delSpy).toHaveBeenCalledWith('/v1/rules/ru1')
  })
})
