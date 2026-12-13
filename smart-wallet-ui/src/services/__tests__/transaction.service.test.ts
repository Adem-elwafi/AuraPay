import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../lib/db'
import { registerLocalAccount, toLocalToken, type LocalAccount } from '../../lib/localAuth'
import {
  createDeposit,
  createExpense,
  getTransactionHistory,
  initiateTransfer,
  undoTransaction,
} from '../transaction.service'

let account: LocalAccount

const balance = async () => (await db.wallet.get(account.accountNumber))?.balance

beforeEach(async () => {
  account = await registerLocalAccount({ username: 'sami', email: 'sami@example.tn', password: 'pass-1234' })
  localStorage.setItem('token', toLocalToken(account))
})

describe('local (offline) transactions', () => {
  it('applies deposits and expenses to the balance and queues them for sync', async () => {
    await createDeposit({ amount: 100 })
    await createExpense({ amount: 0.1, category: 'AUTRE', description: 'Courses' })
    await createExpense({ amount: 0.2, category: 'AUTRE', description: 'Courses' })

    expect(await balance()).toBe(99.7)
    expect(await db.sync_queue.count()).toBe(3)
    expect(await getTransactionHistory()).toHaveLength(3)
  })

  it('refuses to overdraw and leaves no trace', async () => {
    await createDeposit({ amount: 10 })

    await expect(createExpense({ amount: 10.001, category: 'AUTRE', description: 'Courses' })).rejects.toThrow()
    await expect(initiateTransfer({ amount: 11, recipientAccountNumber: 'SW-1', description: 'Loyer' })).rejects.toThrow()

    expect(await balance()).toBe(10)
    expect(await db.transactions.count()).toBe(1)
  })

  it('undo restores the balance and removes the queued item', async () => {
    await createDeposit({ amount: 50 })
    const expense = await createExpense({ amount: 12.345, category: 'AUTRE', description: 'Courses' })

    await undoTransaction(expense.id as string)

    expect(await balance()).toBe(50)
    expect(await db.transactions.count()).toBe(1)
    expect(await db.sync_queue.count()).toBe(1)
  })

  it('does not expose another owner\'s transactions', async () => {
    await db.transactions.add({
      ownerId: 'local:someone-else',
      amount: 5,
      type: 'CREDIT',
      timestamp: new Date().toISOString(),
      localCreatedAt: new Date().toISOString(),
      syncStatus: 'pending',
      clientUuid: 'foreign',
    })

    expect(await getTransactionHistory()).toEqual([])
    await expect(undoTransaction('foreign')).rejects.toThrow()
    expect(await db.transactions.count()).toBe(1)
  })
})
