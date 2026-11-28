import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useEffect } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { ApiError } from '@/api/client'
import { getPollingSettings } from '@/hooks/polling'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5_000,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        if (error instanceof ApiError) {
          if (error.status === 429 || error.status < 500) {
            return false
          }
        }
        return failureCount < 1
      },
    },
    mutations: {
      retry: false,
    },
  },
})

function useVisibilityCatchUp(client: QueryClient): void {
  useEffect(() => {
    if (typeof document === 'undefined') return

    const onVisibilityChange = (): void => {
      if (document.visibilityState !== 'visible') return
      if (getPollingSettings().mode === 'off') return
      void client.refetchQueries({ type: 'active' })
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [client])
}

export function Providers({ children }: { children: ReactNode }): ReactElement {
  useVisibilityCatchUp(queryClient)
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}
