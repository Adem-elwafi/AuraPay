import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import TextField from '../ui/TextField'

describe('TextField', () => {
  it('links its label and accepts typing', async () => {
    render(<TextField label="E-mail" hint="Work address" />)
    const input = screen.getByLabelText('E-mail')

    await userEvent.type(input, 'a@b.tn')

    expect(input).toHaveValue('a@b.tn')
    expect(input).toHaveAccessibleDescription('Work address')
  })

  it('announces an error instead of the hint', () => {
    render(<TextField label="E-mail" hint="Work address" error="Required" />)
    const input = screen.getByLabelText('E-mail')

    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('Required')
    expect(screen.queryByText('Work address')).not.toBeInTheDocument()
  })
})
