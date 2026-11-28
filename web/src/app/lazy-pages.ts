import { lazy } from 'react'

export const AuditLogsPage = lazy(() =>
  import('@/pages/AuditLogsPage').then((module) => ({ default: module.AuditLogsPage })),
)
export const DeadLetterPage = lazy(() =>
  import('@/pages/DeadLetterPage').then((module) => ({ default: module.DeadLetterPage })),
)
export const JobDetailsPage = lazy(() =>
  import('@/pages/JobDetailsPage').then((module) => ({ default: module.JobDetailsPage })),
)
export const JobsPage = lazy(() =>
  import('@/pages/JobsPage').then((module) => ({ default: module.JobsPage })),
)
export const MetricsPage = lazy(() =>
  import('@/pages/MetricsPage').then((module) => ({ default: module.MetricsPage })),
)
export const OverviewPage = lazy(() =>
  import('@/pages/OverviewPage').then((module) => ({ default: module.OverviewPage })),
)
export const QueuesPage = lazy(() =>
  import('@/pages/QueuesPage').then((module) => ({ default: module.QueuesPage })),
)
export const SettingsPage = lazy(() =>
  import('@/pages/SettingsPage').then((module) => ({ default: module.SettingsPage })),
)
export const WorkersPage = lazy(() =>
  import('@/pages/WorkersPage').then((module) => ({ default: module.WorkersPage })),
)
