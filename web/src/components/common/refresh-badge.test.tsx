import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { RefreshBadge } from './refresh-badge'

describe('RefreshBadge', () => {
  it('provides a real manual refresh control', async () => {
    const onRefresh = vi.fn()
    const user = userEvent.setup()

    render(
      <RefreshBadge isFetching={false} lastSynced="2026-01-01T00:00:00Z" onRefresh={onRefresh} />,
    )

    await user.click(screen.getByRole('button', { name: 'Refresh data' }))
    expect(onRefresh).toHaveBeenCalledTimes(1)
  })

  it('disables the manual refresh control while a request is in flight', () => {
    render(<RefreshBadge isFetching onRefresh={vi.fn()} />)

    expect(screen.getByRole('button', { name: 'Refresh data' })).toBeDisabled()
    expect(screen.getByText('Refreshing')).toBeInTheDocument()
  })
})
