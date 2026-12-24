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
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'

import { ModelDisplayNamesProvider } from '@/components/model-display-names-provider'
import { api } from '@/lib/api'
import { createAppQueryClient } from '@/lib/query-client'

import { ModelCard } from '../components/model-card'
import { ModelDetailsDrawer } from '../components/model-details'
import { PricingTable } from '../components/pricing-table'
import { filterAndSortModels } from '../lib/filters'
import type { PricingModel } from '../types'

vi.mock('@visactor/react-vchart', () => ({ VChart: () => null }))

const model: PricingModel = {
  id: 1,
  model_name: 'qwen-plus',
  icon: 'Qwen.Color',
  vendor_name: 'Alibaba',
  vendor_icon: 'Alibaba.Color',
  vendor_description: 'Original vendor description',
  quota_type: 0,
  model_ratio: 1,
  completion_ratio: 1,
  enable_groups: ['default'],
  supported_endpoint_types: ['openai'],
}
const alias = '通义千问 Plus'
const displayNames = new Map([[model.model_name, alias]])
const mappedDisplay = {
  success: true,
  data: { 'qwen-plus': alias },
  appearance: {
    'qwen-plus': { vendor: '自定义厂商', icon: 'DeepSeek.Color' },
  },
}

it('updates the card name, vendor and logo together while using the original ID for copying and navigation', async ({
  onTestFinished,
}) => {
  const navigateToError = vi.fn()
  const client = createAppQueryClient(navigateToError)
  const get = vi
    .spyOn(api, 'get')
    .mockResolvedValueOnce({ data: mappedDisplay })
    .mockRejectedValueOnce({ response: { status: 500 } })
  onTestFinished(() => {
    get.mockRestore()
    client.clear()
  })
  const user = userEvent.setup()
  const onClick = vi.fn()
  render(
    <QueryClientProvider client={client}>
      <ModelDisplayNamesProvider>
        <ModelCard model={model} onClick={onClick} />
      </ModelDisplayNamesProvider>
    </QueryClientProvider>
  )
  expect(await screen.findByRole('heading', { name: alias })).toHaveAttribute(
    'title',
    alias
  )
  expect(get).toHaveBeenCalledWith('/api/model-display-names')
  expect(screen.getByText('自定义厂商')).toBeVisible()
  expect(await screen.findByTitle('DeepSeek')).toBeInTheDocument()
  expect(screen.queryByTitle('Qwen')).not.toBeInTheDocument()
  expect(screen.queryByText('Alibaba')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Copy model ID' }))
  expect(await navigator.clipboard.readText()).toBe('qwen-plus')
  await user.click(screen.getByRole('button', { name: 'Details' }))
  expect(onClick).toHaveBeenCalledWith('qwen-plus')
  await act(() => client.invalidateQueries())
  expect(
    await screen.findByRole('heading', { name: 'qwen-plus' })
  ).toBeVisible()
  expect(screen.getByText('Alibaba')).toBeVisible()
  expect(await screen.findByTitle('Qwen')).toBeInTheDocument()
  expect(navigateToError).not.toHaveBeenCalled()
})

it('shows a custom provider and the alias initial when no logo matches and restores the original appearance when disabled', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } })
  vi.spyOn(api, 'get')
    .mockResolvedValueOnce({
      data: { success: true, data: { 'qwen-plus': 'deee' } },
    })
    .mockResolvedValueOnce({ data: { success: true, data: {} } })
  render(
    <QueryClientProvider client={client}>
      <ModelDisplayNamesProvider>
        <ModelCard model={model} onClick={vi.fn()} />
        <PricingTable models={[model]} onModelClick={vi.fn()} />
      </ModelDisplayNamesProvider>
    </QueryClientProvider>
  )
  expect(await screen.findByRole('heading', { name: 'deee' })).toBeVisible()
  expect(screen.getAllByText('D')).toHaveLength(2)
  expect(screen.getAllByText('Custom')).toHaveLength(2)
  expect(screen.queryByTitle('Qwen')).not.toBeInTheDocument()
  expect(screen.queryByText('Alibaba')).not.toBeInTheDocument()
  await act(() => client.invalidateQueries())
  expect(
    await screen.findByRole('heading', { name: 'qwen-plus' })
  ).toBeVisible()
  expect(screen.getAllByText('Alibaba', { ignore: 'svg title' })).toHaveLength(
    2
  )
  await waitFor(() => expect(screen.getAllByTitle('Qwen')).toHaveLength(2))
})

it('selects the original model from an aliased row and leaves unmapped names visible', async () => {
  const user = userEvent.setup()
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } })
  vi.spyOn(api, 'get').mockResolvedValueOnce({ data: mappedDisplay })
  const onModelClick = vi.fn()
  const other = { ...model, id: 2, model_name: 'qwen-plus-latest' }
  render(
    <QueryClientProvider client={client}>
      <ModelDisplayNamesProvider>
        <PricingTable models={[model, other]} onModelClick={onModelClick} />
      </ModelDisplayNamesProvider>
    </QueryClientProvider>
  )
  expect(await screen.findByText('自定义厂商')).toBeVisible()
  await waitFor(() => expect(screen.getAllByTitle('DeepSeek')).toHaveLength(2))
  expect(screen.getByText('Alibaba', { ignore: 'svg title' })).toBeVisible()
  expect(screen.getByText('qwen-plus-latest')).toBeVisible()
  await user.click(screen.getByText(alias))
  expect(onModelClick).toHaveBeenCalledWith('qwen-plus')
})

it('uses the alias for the drawer title and the original ID for copying and API examples', async () => {
  const user = userEvent.setup()
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } })
  vi.spyOn(api, 'get').mockResolvedValueOnce({ data: mappedDisplay })
  client.setQueryData(['status'], {
    HeaderNavModules: JSON.stringify({
      pricing: { overviewMetricsAdminOnly: true },
    }),
  })
  render(
    <QueryClientProvider client={client}>
      <ModelDisplayNamesProvider>
        <ModelDetailsDrawer
          open
          onOpenChange={vi.fn()}
          model={model}
          endpointMap={{ openai: { path: '/v1/chat/completions' } }}
          groupRatio={{ default: 1 }}
          usableGroup={{ default: { desc: '', ratio: 1 } }}
          autoGroups={[]}
          priceRate={1}
          usdExchangeRate={1}
          tokenUnit='M'
        />
      </ModelDisplayNamesProvider>
    </QueryClientProvider>
  )
  expect(await screen.findByRole('dialog', { name: alias })).toBeVisible()
  expect(screen.getByRole('heading', { level: 1, name: alias })).toBeVisible()
  expect(screen.getAllByText('自定义厂商')).toHaveLength(2)
  expect(await screen.findByTitle('DeepSeek')).toBeInTheDocument()
  expect(
    screen.queryByText('Original vendor description')
  ).not.toBeInTheDocument()
  expect(screen.queryByText('Alibaba')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Copy model ID' }))
  expect(await navigator.clipboard.readText()).toBe('qwen-plus')
  await user.click(screen.getByRole('tab', { name: 'API' }))
  await user.click(await screen.findByRole('button', { name: 'Copy code' }))
  expect(await navigator.clipboard.readText()).toContain('"model": "qwen-plus"')
})

it('searches both names and IDs, orders by display name and preserves the raw models', () => {
  const other = { ...model, id: 2, model_name: 'qwen-max' }
  const filters = {
    displayProviders: new Map([[model.model_name, { name: '自定义厂商' }]]),
    displayNames: new Map([
      ...displayNames,
      [other.model_name, '通义千问 Ultra'],
    ]),
    search: '千问',
    vendor: 'all',
    group: 'all',
    quotaType: 'all',
    endpointType: 'all',
    tag: 'all',
    sortBy: 'name',
  }
  const models = [other, model]
  expect(filterAndSortModels(models, filters)).toEqual([model, other])
  expect(
    filterAndSortModels(models, { ...filters, search: 'QWEN-MAX' })
  ).toEqual([other])
  expect(filterAndSortModels(models, { ...filters, search: '自定义' })).toEqual(
    [model]
  )
  expect(
    filterAndSortModels(models, { ...filters, search: 'Alibaba' })
  ).toEqual([other])
  expect(
    filterAndSortModels(models, { ...filters, vendor: '自定义厂商' })
  ).toEqual([model])
  expect(
    filterAndSortModels(models, { ...filters, displayNames: new Map() })
  ).toEqual([])
})
