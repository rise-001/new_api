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
import { useMemo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import {
  ModelDisplayNamesContext,
  ModelDisplayProvidersContext,
} from '@/hooks/use-model-display-names'
import { api } from '@/lib/api'
import {
  resolveDisplayProvider,
  type ModelAppearance,
  type ModelDisplayProvider,
} from '@/lib/model-display-provider'
import { requireServerSuccess } from '@/lib/server-error-message'
import { useAuthStore } from '@/stores/auth-store'

type ModelDisplayResponse = {
  success: boolean
  data: Record<string, string>
  appearance?: Record<string, ModelAppearance>
}

// Only the model square and usage logs need these labels. Subscribe once per
// page so a large table does not create one query observer per row.
export function ModelDisplayNamesProvider(props: { children: ReactNode }) {
  const { t } = useTranslation()
  const userId = useAuthStore((state) => state.auth.user?.id)
  const { data, isError } = useQuery({
    queryKey: ['model-display-names', userId],
    queryFn: async () => {
      // An HTTP failure for optional labels must not trigger the application's
      // full-page error redirect while the underlying models or logs are usable.
      const response = await api
        .get<ModelDisplayResponse>('/api/model-display-names')
        .catch(() => null)
      return response ? requireServerSuccess(response.data) : null
    },
    retry: false,
    refetchOnWindowFocus: true,
    meta: { errorToast: false },
  })

  const { names, providers } = useMemo(() => {
    const names = new Map<string, string>()
    const providers = new Map<string, ModelDisplayProvider>()
    if (!isError && data?.data) {
      for (const [id, alias] of Object.entries(data.data)) {
        const provider = resolveDisplayProvider(alias, data.appearance?.[id])
        names.set(id, alias)
        if (!provider.name) provider.label = t('Custom')
        providers.set(id, provider)
      }
    }
    return { names, providers }
  }, [data, isError, t])

  return (
    <ModelDisplayNamesContext value={names}>
      <ModelDisplayProvidersContext value={providers}>
        {props.children}
      </ModelDisplayProvidersContext>
    </ModelDisplayNamesContext>
  )
}
