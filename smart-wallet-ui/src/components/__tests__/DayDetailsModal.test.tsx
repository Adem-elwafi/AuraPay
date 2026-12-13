import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { DisplayTransaction } from '../../api/types'
import { LanguageProvider } from '../../context/LanguageContext'
import { PreferencesProvider } from '../../context/PreferencesContext'
import { DayDetailsModal, type DayDetailsModalProps } from '../DayDetailsModal'

const ME = 'SW-1111111111'
const OTHER = 'SW-2222222222'
const at = (day: number) => new Date(2026, 5, day, 12).toISOString()

const base = { category: null, description: null, senderAccountNumber: null, recipientAccountNumber: null }
const transactions: DisplayTransaction[] = [
  // incoming P2P: a DEBIT from the sender's point of view
  { ...base, id: 1, type: 'DEBIT', amount: 300.5, timestamp: at(12), senderAccountNumber: OTHER, recipientAccountNumber: ME },
  // deposit, as the local and Spring paths record it
  { ...base, id: 2, type: 'CREDIT', amount: 20, timestamp: at(12), recipientAccountNumber: ME },
  { ...base, id: 3, type: 'DEBIT', amount: 45.25, timestamp: at(12), senderAccountNumber: ME, description: 'Courses' },
  // another day: must not be counted
  { ...base, id: 4, type: 'DEBIT', amount: 999, timestamp: at(13), senderAccountNumber: ME },
]

const modal = (props: Partial<DayDetailsModalProps> = {}) => (
  <LanguageProvider>
    <PreferencesProvider>
      <DayDetailsModal
        isOpen
        onClose={() => {}}
        dateStr="2026-06-12"
        transactions={transactions}
        currentAccountNumber={ME}
        {...props}
      />
    </PreferencesProvider>
  </LanguageProvider>
)

const card = (label: string) => screen.getByText(label).parentElement

describe('DayDetailsModal', () => {
  it('survives being toggled closed and open (rules of hooks)', () => {
    const { rerender } = render(modal({ isOpen: false }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    for (const isOpen of [true, false, true]) {
      rerender(modal({ isOpen }))
      expect(screen.queryAllByRole('dialog')).toHaveLength(isOpen ? 1 : 0)
    }
  })

  it("shows the day's exact inflow, outflow and net in TND", () => {
    render(modal())

    expect(card('Entrées')).toHaveTextContent('+320,500 DT')
    expect(card('Sorties')).toHaveTextContent('-45,250 DT')
    expect(card('Net du jour')).toHaveTextContent('+275,250 DT')
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
  })

  it('closes on Escape', async () => {
    const onClose = vi.fn()
    render(modal({ onClose }))

    await userEvent.keyboard('{Escape}')

    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
