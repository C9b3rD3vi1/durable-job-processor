import { createBrowserRouter } from 'react-router-dom'
import { AppShell } from './layout/app-shell'
import {
  AuditLogsPage,
  DeadLetterPage,
  JobDetailsPage,
  JobsPage,
  MetricsPage,
  OverviewPage,
  QueuesPage,
  SettingsPage,
  WorkersPage,
} from './lazy-pages'
import { PlaceholderPage } from '@/pages/PlaceholderPage'

export const router = createBrowserRouter([
  {
    element: <AppShell />,
    children: [
      { index: true, element: <OverviewPage /> },
      { path: 'jobs', element: <JobsPage /> },
      { path: 'jobs/:id', element: <JobDetailsPage /> },
      { path: 'queues', element: <QueuesPage /> },
      { path: 'workers', element: <WorkersPage /> },
      { path: 'dead-letter', element: <DeadLetterPage /> },
      { path: 'metrics', element: <MetricsPage /> },
      { path: 'audit-logs', element: <AuditLogsPage /> },
      { path: 'settings', element: <SettingsPage /> },
      {
        path: '*',
        element: (
          <PlaceholderPage
            title="Not found"
            description="This route does not exist in the dashboard."
            planned={['Return to Overview from the sidebar']}
            backendGaps={[]}
          />
        ),
      },
    ],
  },
])
