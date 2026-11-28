import {
  Activity,
  BriefcaseBusiness,
  Inbox,
  Layers3,
  LayoutDashboard,
  Menu,
  RefreshCw,
  ScrollText,
  ServerCog,
  Settings2,
  X,
} from 'lucide-react'
import type { ReactElement } from 'react'
import { Suspense, useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useReadiness } from '@/hooks/useHealth'
import { cn } from '@/lib/utils'

const navigation = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/jobs', label: 'Jobs', icon: BriefcaseBusiness, end: false },
  { to: '/queues', label: 'Queues', icon: Layers3, end: false },
  { to: '/workers', label: 'Workers', icon: ServerCog, end: false },
  { to: '/dead-letter', label: 'Dead-letter', icon: Inbox, end: false },
  { to: '/metrics', label: 'Metrics', icon: Activity, end: false },
  { to: '/audit-logs', label: 'Audit logs', icon: ScrollText, end: false },
  { to: '/settings', label: 'Settings', icon: Settings2, end: false },
] as const

function SidebarContent({ onNavigate }: { onNavigate?: () => void }): ReactElement {
  return (
    <div className="flex h-full flex-col bg-zinc-950 text-zinc-300">
      <div className="flex h-16 items-center gap-3 border-b border-zinc-800 px-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500 text-sm font-bold text-white">
          DJ
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-white">Durable Jobs</p>
          <p className="truncate text-xs text-zinc-500">Operations console</p>
        </div>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Main navigation">
        {navigation.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400',
                  isActive
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100',
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {item.label}
            </NavLink>
          )
        })}
      </nav>
      <div className="border-t border-zinc-800 px-5 py-4 text-xs text-zinc-500">
        Backend contract: <span className="font-mono text-zinc-400">/v1/jobs</span>
      </div>
    </div>
  )
}

function HealthPill(): ReactElement {
  const readiness = useReadiness()
  const state = readiness.isPending
    ? { label: 'Checking API', className: 'bg-zinc-100 text-zinc-600' }
    : readiness.isError || readiness.data?.status !== 'ready'
      ? { label: 'API unavailable', className: 'bg-rose-50 text-rose-700' }
      : { label: 'API ready', className: 'bg-emerald-50 text-emerald-700' }

  return (
    <span className="inline-flex items-center gap-2">
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium',
          state.className,
        )}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
        {state.label}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Refresh API readiness"
        onClick={() => void readiness.refetch()}
        disabled={readiness.isFetching}
      >
        <RefreshCw
          className={cn('h-3.5 w-3.5', readiness.isFetching && 'animate-spin')}
          aria-hidden="true"
        />
      </Button>
    </span>
  )
}

function RouteFallback(): ReactElement {
  return (
    <div className="space-y-6" role="status" aria-label="Loading view">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-3 w-full max-w-2xl" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-28 w-full" />
        ))}
      </div>
      <Skeleton className="h-80 w-full" />
      <span className="sr-only">Loading view</span>
    </div>
  )
}

export function AppShell(): ReactElement {
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()

  useEffect(() => {
    if (!mobileOpen) return
    function closeOnEscape(event: KeyboardEvent): void {
      if (event.key === 'Escape') setMobileOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [mobileOpen])

  const current =
    navigation.find((item) =>
      item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to),
    ) ?? navigation[0]

  return (
    <div className="min-h-screen bg-background">
      <a
        href="#main-content"
        className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
        <SidebarContent />
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-zinc-950/60"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-72">
            <SidebarContent onNavigate={() => setMobileOpen(false)} />
          </aside>
          <button
            type="button"
            className="absolute right-4 top-4 rounded-md p-2 text-white"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      ) : null}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b bg-card/95 px-4 backdrop-blur sm:px-6">
          <button
            type="button"
            className="rounded-md p-2 text-muted-foreground hover:bg-muted lg:hidden"
            aria-label="Open navigation"
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">Workspace</p>
            <p className="truncate text-sm font-semibold">{current.label}</p>
          </div>
          <HealthPill />
        </header>
        <main id="main-content" className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <Suspense fallback={<RouteFallback />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  )
}
