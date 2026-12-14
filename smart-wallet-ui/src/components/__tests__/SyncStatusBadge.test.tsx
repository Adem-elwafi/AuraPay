import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { LanguageProvider } from '../../context/LanguageContext'
import { useUiStore } from '../../core/store'
import SyncStatusBadge from '../SyncStatusBadge'

const renderBadge = () =>
  render(
    <LanguageProvider>
      <SyncStatusBadge />
    </LanguageProvider>,
  )

beforeEach(() => {
  useUiStore.getState().resetUiStore()
})

describe('SyncStatusBadge', () => {
  it('shows local mode when no cloud is configured', () => {
    renderBadge()
    expect(screen.getByRole('button')).toHaveTextContent('Mode Local')
  })

  it('opens the sync center on click', async () => {
    renderBadge()
    expect(useUiStore.getState().syncDrawerOpen).toBe(false)

    await userEvent.click(screen.getByRole('button'))

    expect(useUiStore.getState().syncDrawerOpen).toBe(true)
  })
})
