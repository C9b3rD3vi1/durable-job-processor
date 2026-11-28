import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api/client'
import { ErrorState } from './error-state'

describe('ErrorState', () => {
  it('shows code, status and message for API errors', () => {
    render(
      <ErrorState
        error={
          new ApiError('job not found', {
            status: 404,
            code: 'job_not_found',
          })
        }
      />,
    )

    expect(screen.getByText(/job_not_found \(404\): job not found/)).toBeInTheDocument()
  })

  it('offers a retry action when requested', () => {
    const onRetry = vi.fn()
    render(<ErrorState error={new Error('offline')} onRetry={onRetry} />)
    screen.getByRole('button', { name: 'Retry' }).click()
    expect(onRetry).toHaveBeenCalledOnce()
  })
})
