import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { LanguageProvider } from '../../context/LanguageContext'
import SyncStatusBadge from '../SyncStatusBadge'

const renderBadge = () =>
  render(
    <LanguageProvider>
      <SyncStatusBadge />
    </LanguageProvider>,
  )

describe('SyncStatusBadge', () => {
  it('shows local mode when no cloud is configured', () => {
    renderBadge()
    expect(screen.getByRole('button')).toHaveTextContent('Mode Local')
  })

  it('opens the sync center on click', async () => {
    const listener = vi.fn()
    window.addEventListener('open-sync-center', listener)
    renderBadge()

    await userEvent.click(screen.getByRole('button'))

    expect(listener).toHaveBeenCalledTimes(1)
    window.removeEventListener('open-sync-center', listener)
  })
})
