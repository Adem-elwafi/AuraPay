import { describe, expect, it } from 'vitest'
import { db, getCurrentOwnerId } from '../db'
import { authenticateLocalAccount, registerLocalAccount, toLocalToken } from '../localAuth'

const input = { username: 'amira', email: 'Amira@Example.com', password: 's3cret-pass' }

describe('local accounts', () => {
  it('stores a salted hash and creates an empty wallet', async () => {
    const account = await registerLocalAccount(input)

    expect(account.email).toBe('amira@example.com')
    expect(account.passwordHash).toMatch(/^pbkdf2:/)
    expect(account.passwordHash).not.toContain(input.password)
    await expect(db.wallet.get(account.accountNumber)).resolves.toMatchObject({
      balance: 0,
      ownerId: `local:${account.id}`,
    })
  })

  it('rejects a duplicate username or e-mail', async () => {
    await registerLocalAccount(input)

    await expect(registerLocalAccount({ ...input, username: 'AMIRA', email: 'a@b.tn' })).rejects.toThrow()
    await expect(registerLocalAccount({ ...input, username: 'other' })).rejects.toThrow()
  })

  it('authenticates by username or e-mail and rejects a wrong password', async () => {
    const account = await registerLocalAccount(input)

    await expect(authenticateLocalAccount('amira', input.password)).resolves.toMatchObject({ id: account.id })
    await expect(authenticateLocalAccount('amira@example.com', input.password)).resolves.not.toBeNull()
    await expect(authenticateLocalAccount('amira', 'wrong')).resolves.toBeNull()
  })
})

describe('getCurrentOwnerId', () => {
  it('derives the owner from the session', async () => {
    expect(getCurrentOwnerId()).toBe('anon')

    localStorage.setItem('token', 'sw-demo-session')
    expect(getCurrentOwnerId()).toBe('demo')

    const account = await registerLocalAccount(input)
    localStorage.setItem('token', toLocalToken(account))
    expect(getCurrentOwnerId()).toBe(`local:${account.id}`)
  })
})
