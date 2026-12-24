/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'

import { STATUS_QUERY_KEY } from '@/lib/status-query'
import { Route as ProfileRoute } from '@/routes/_authenticated/profile'

type ProfileGuard = (args: {
  context: { queryClient: QueryClient }
  search: typeof ProfileRoute.types.fullSearchSchema
}) => Promise<void>

test.each([
  { personal: { consumption: false }, heading: 'Dashboard' },
  { personal: { enabled: false, consumption: true }, heading: 'Dashboard' },
  { personal: { topup: false }, heading: 'Consumption exports' },
])(
  'a direct consumption link opens $heading when personal settings are $personal',
  async ({ personal, heading }) => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
    const queryClient = new QueryClient()
    queryClient.setQueryData(STATUS_QUERY_KEY, {
      SidebarModulesAdmin: JSON.stringify({ personal }),
    })
    const root = createRootRouteWithContext<{ queryClient: QueryClient }>()()
    const auth = createRoute({
      getParentRoute: () => root,
      id: '_authenticated',
    })
    const profile = createRoute({
      getParentRoute: () => auth,
      path: 'profile/',
      validateSearch: ProfileRoute.options.validateSearch,
      beforeLoad: ProfileRoute.options.beforeLoad as ProfileGuard,
      component: ProfileRoute.options.component,
    })
    const dashboard = createRoute({
      getParentRoute: () => auth,
      path: 'dashboard',
      component: () => <h1>Dashboard</h1>,
    })
    const router = createRouter({
      routeTree: root.addChildren([auth.addChildren([profile, dashboard])]),
      context: { queryClient },
      history: createMemoryHistory({
        initialEntries: ['/profile?view=consumption'],
      }),
    })
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    )
    expect(await screen.findByRole('heading', { name: heading })).toBeVisible()
    queryClient.clear()
  }
)
