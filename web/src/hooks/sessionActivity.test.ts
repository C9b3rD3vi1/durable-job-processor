import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  clearSessionActivity,
  recordMutationActivity,
  useSessionActivity,
  type SessionActivityInput,
} from './sessionActivity'

const input: SessionActivityInput = {
  action: 'cancel',
  jobId: '11111111-1111-4111-8111-111111111111',
  jobType: 'report.generate',
  httpStatus: 202,
  observedStatus: 'running',
  cancelRequested: true,
  outcome: 'success',
  errorCode: null,
  message: null,
}

beforeEach(() => {
  clearSessionActivity()
})

afterEach(() => {
  clearSessionActivity()
})

describe('session activity store', () => {
  it('records only supplied mutation response data', () => {
    const { result } = renderHook(() => useSessionActivity())

    act(() => recordMutationActivity(input))

    expect(result.current).toHaveLength(1)
    expect(result.current[0]).toMatchObject(input)
    expect(result.current[0].recordedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    expect(sessionStorage.getItem('djp.session.activity.v1')).toContain('"httpStatus":202')
  })

  it('clears the browser-session log', () => {
    const { result } = renderHook(() => useSessionActivity())
    act(() => recordMutationActivity(input))
    expect(result.current).toHaveLength(1)

    act(() => clearSessionActivity())

    expect(result.current).toEqual([])
    expect(sessionStorage.getItem('djp.session.activity.v1')).toBe('[]')
  })
})
