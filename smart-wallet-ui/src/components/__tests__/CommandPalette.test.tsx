import { QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { TransactionResponse } from '../../api/types'
import { LanguageProvider } from '../../context/LanguageContext'
import { PreferencesProvider } from '../../context/PreferencesContext'
import { createQueryClient } from '../../core/query'
import { useUiStore } from '../../core/store'
import { ThemeProvider } from '../../theme/ThemeProvider'
import CommandPalette from '../CommandPalette'

const listAllMock = vi.fn()

vi.mock('../../core/repository', () => ({
  resolveSessionMode: () => 'demo',
  getRepository: () => ({
    transactions: {
      listAll: listAllMock,
    },
  }),
}))

const base = { timestamp: '2026-06-12T12:00:00', senderAccountNumber: null, recipientAccountNumber: null }
const history: TransactionResponse[] = [
  { ...base, id: 1, type: 'DEBIT', amount: 45.25, category: 'ALIMENTATION', description: 'Courses Carrefour' },
  { ...base, id: 2, type: 'DEBIT', amount: 80, category: 'AUTRE', description: 'Facture STEG' },
]

const renderPalette = () =>
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={['/dashboard']}>
        <ThemeProvider>
          <LanguageProvider>
            <PreferencesProvider>
              <CommandPalette />
            </PreferencesProvider>
          </LanguageProvider>
        </ThemeProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )

/** Opens with Ctrl+K and waits for the mocked history to be listed. */
const openPalette = async () => {
  const user = userEvent.setup()
  renderPalette()
  await user.keyboard('{Control>}k{/Control}')
  await screen.findByRole('option', { name: /Courses Carrefour/ })
  return user
}

const option = (name: RegExp) => screen.queryByRole('option', { name })

beforeEach(() => {
  useUiStore.getState().resetUiStore()
  listAllMock.mockReset().mockResolvedValue(history)
})

describe('CommandPalette', () => {
  it.each([
    ['Ctrl+K', '{Control>}k{/Control}'],
    ['⌘K', '{Meta>}k{/Meta}'],
  ])('opens on %s', async (_label, keys) => {
    const user = userEvent.setup()
    renderPalette()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.keyboard(keys)

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByRole('combobox')).toHaveFocus()
    expect(await screen.findByRole('option', { name: /Facture STEG/ })).toBeInTheDocument()
  })

  it('opens via useUiStore openCommandPalette()', async () => {
    renderPalette()

    act(() => {
      useUiStore.getState().openCommandPalette()
    })

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(await screen.findByRole('option', { name: /Facture STEG/ })).toBeInTheDocument()
  })

  it('filters transactions and quick commands as you type', async () => {
    const user = await openPalette()
    const input = screen.getByRole('combobox')

    await user.type(input, 'steg')
    expect(option(/Facture STEG/)).toBeInTheDocument()
    expect(option(/Courses Carrefour/)).not.toBeInTheDocument()
    expect(option(/Nouvelle dépense/)).not.toBeInTheDocument()

    await user.clear(input)
    await user.type(input, 'depot') // accent-insensitive
    expect(option(/Nouveau dépôt/)).toBeInTheDocument()
    expect(option(/Nouvelle dépense/)).not.toBeInTheDocument()
    expect(option(/Facture STEG/)).not.toBeInTheDocument()
  })

  it('opens quick action in uiStore and closes', async () => {
    const user = await openPalette()

    await user.click(screen.getByRole('option', { name: /Nouvelle dépense/ }))

    expect(useUiStore.getState().quickActionOpen).toBe(true)
    expect(useUiStore.getState().quickActionMode).toBe('expense')
    expect(useUiStore.getState().commandPaletteOpen).toBe(false)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('toggles the theme from emerald to dark', async () => {
    const user = await openPalette()
    expect(document.documentElement.dataset.theme).toBe('emerald')

    await user.click(screen.getByRole('option', { name: /Basculer le thème/ }))

    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('closes on Escape', async () => {
    const user = await openPalette()

    await user.keyboard('{Escape}')

    expect(useUiStore.getState().commandPaletteOpen).toBe(false)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
