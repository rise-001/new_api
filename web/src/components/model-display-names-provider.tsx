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
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'

import { ModelDisplayNamesContext } from '@/hooks/use-model-display-names'
import { api } from '@/lib/api'
import { requireServerSuccess } from '@/lib/server-error-message'
import { useAuthStore } from '@/stores/auth-store'

const emptyNames: ReadonlyMap<string, string> = new Map()

// Only the model square and usage logs need these labels. Subscribe once per
// page so a large table does not create one query observer per row.
export function ModelDisplayNamesProvider(props: { children: ReactNode }) {
  const userId = useAuthStore((state) => state.auth.user?.id)
  const { data, isError } = useQuery({
    queryKey: ['model-display-names', userId],
    queryFn: async () => {
      // An HTTP failure for optional labels must not trigger the application's
      // full-page error redirect while the underlying models or logs are usable.
      const response = await api
        .get<{ success: boolean; data: Record<string, string> }>(
          '/api/model-display-names'
        )
        .catch(() => null)
      if (!response) return emptyNames
      return new Map(Object.entries(requireServerSuccess(response.data).data))
    },
    retry: false,
    refetchOnWindowFocus: true,
    meta: { errorToast: false },
  })

  return (
    <ModelDisplayNamesContext
      value={isError ? emptyNames : (data ?? emptyNames)}
    >
      {props.children}
    </ModelDisplayNamesContext>
  )
}
