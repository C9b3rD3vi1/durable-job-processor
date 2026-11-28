import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { TruncatedText } from './truncated-text'

describe('TruncatedText', () => {
  it('exposes the full value to keyboard and screen-reader users', async () => {
    const value = `error-${'x'.repeat(160)}`
    const user = userEvent.setup()

    render(<TruncatedText value={value} />)

    const summary = screen.getByText(/^error-.*…$/)
    expect(summary).toHaveAttribute('aria-label', `Show full text: ${value}`)

    await user.click(summary)

    expect(screen.getByText(value)).toBeVisible()
  })

  it('renders an em dash for absent values', () => {
    render(<TruncatedText value={null} />)
    expect(screen.getByText('—')).toBeInTheDocument()
  })
})
