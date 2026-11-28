import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { clearSessionActivity, recordMutationActivity } from '@/hooks/sessionActivity'
import { renderWithProviders } from '@/test/renderWithProviders'
import { AuditLogsPage } from './AuditLogsPage'

const jobId = '11111111-1111-4111-8111-111111111111'

beforeEach(() => {
  clearSessionActivity()
})

afterEach(() => {
  clearSessionActivity()
})

describe('AuditLogsPage', () => {
  it('shows only real mutation response data and can clear it', async () => {
    recordMutationActivity({
      action: 'cancel',
      jobId,
      jobType: 'report.generate',
      httpStatus: 202,
      observedStatus: 'running',
      cancelRequested: true,
      outcome: 'success',
      errorCode: null,
      message: null,
    })
    recordMutationActivity({
      action: 'replay',
      jobId,
      jobType: 'report.generate',
      httpStatus: 403,
      observedStatus: null,
      cancelRequested: false,
      outcome: 'error',
      errorCode: 'forbidden',
      message: 'operator role is required',
    })
    const user = userEvent.setup()

    renderWithProviders(<AuditLogsPage />, { path: '/audit-logs', route: '/audit-logs' })

    expect(screen.getByText(/This is not a server audit history/)).toBeInTheDocument()
    expect(screen.getByText('HTTP 202')).toBeInTheDocument()
    expect(screen.getByText('Cancel-Requested: true')).toBeInTheDocument()
    expect(screen.getByText('HTTP 403')).toBeInTheDocument()
    expect(screen.getByText('forbidden: operator role is required')).toBeInTheDocument()
    expect(screen.getByText('Running')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Clear local activity/ }))

    expect(await screen.findByText('No local activity')).toBeInTheDocument()
  })
})
