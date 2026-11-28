import { useMutation, useQueryClient } from '@tanstack/react-query'
import { requestCancelJob, requestReplayJob } from '@/api/operations'
import { queryKeys } from './queryKeys'

function useInvalidateJobData() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.jobs.all })
    void queryClient.invalidateQueries({ queryKey: queryKeys.overview })
    void queryClient.invalidateQueries({ queryKey: queryKeys.metrics.sources })
  }
}

export function useCancelJob() {
  const invalidate = useInvalidateJobData()
  return useMutation({
    mutationFn: requestCancelJob,
    onSuccess: invalidate,
  })
}

export function useReplayJob() {
  const invalidate = useInvalidateJobData()
  return useMutation({
    mutationFn: requestReplayJob,
    onSuccess: invalidate,
  })
}
