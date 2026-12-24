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
import { createFileRoute, redirect } from '@tanstack/react-router'
import { z } from 'zod'

import { ConsumptionExports } from '@/features/consumption-exports'
import { Profile } from '@/features/profile'
import { isSidebarModuleEnabled } from '@/lib/nav-modules'
import { statusQueryOptions } from '@/lib/status-query'

const profileSearchSchema = z.object({
  view: z.enum(['profile', 'consumption']).optional(),
})

export const Route = createFileRoute('/_authenticated/profile/')({
  component: RouteComponent,
  validateSearch: profileSearchSchema,
  beforeLoad: async ({ context, search }) => {
    if (search.view !== 'consumption') return
    const status = await context.queryClient.fetchQuery(statusQueryOptions)
    if (!isSidebarModuleEnabled('personal', 'consumption', status)) {
      throw redirect({ to: '/dashboard', replace: true })
    }
  },
})

function RouteComponent() {
  const { view } = Route.useSearch()
  return view === 'consumption' ? <ConsumptionExports /> : <Profile />
}
