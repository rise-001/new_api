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
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, expect, test, vi } from 'vitest'

import { api } from '@/lib/api'

import { SettingsPageProvider } from '../../components/settings-page-context'
import { GlobalSettingsCard } from '../global-settings-card'
import { getModelDisplayDefaults } from '../model-display-schema'

function GlobalSettingsFixture(props: { config: string }) {
  const [actions, setActions] = useState<HTMLDivElement | null>(null)
  return (
    <SettingsPageProvider actionsContainer={actions}>
      <div ref={setActions} />
      <GlobalSettingsCard
        defaultValues={{
          model_display: getModelDisplayDefaults(props.config),
          global: {
            pass_through_request_enabled: false,
            thinking_model_blacklist: '[]',
            chat_completions_to_responses_policy: '{}',
          },
          general_setting: {
            ping_interval_enabled: false,
            ping_interval_seconds: 60,
          },
        }}
      />
    </SettingsPageProvider>
  )
}

function renderSettings(config = '') {
  const put = vi
    .spyOn(api, 'put')
    .mockResolvedValue({ data: { success: true } })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <GlobalSettingsFixture config={config} />
    </QueryClientProvider>
  )
  return {
    user: userEvent.setup(),
    put,
    toggle: screen.getByRole('switch', {
      name: 'Use custom model display names',
    }),
    save: screen.getByRole('button', { name: 'Save Changes' }),
  }
}

afterEach(() => vi.restoreAllMocks())

test('saves vendor and icon overrides for one alias and drops overrides for deleted models', async () => {
  const { user, put, save } = renderSettings(
    '{"enabled":true,"mapping":{"qwen.v1":"通义","old":"旧模型"},"appearance":{"old":{"vendor":"旧厂商"}}}'
  )
  const details = screen.getAllByRole('button', { name: /Vendor and icon/ })[0]
  expect(details).toHaveAttribute('aria-expanded', 'false')
  await user.click(details)
  fireEvent.change(screen.getByRole('textbox', { name: 'Vendor Name' }), {
    target: { value: ' 示例厂商 ' },
  })
  const icon = screen.getByRole('combobox', { name: 'Icon' })
  fireEvent.change(icon, { target: { value: 'MissingIcon' } })
  await user.click(save)
  expect(await screen.findByText('Select an icon from the list.')).toBeVisible()
  expect(put).not.toHaveBeenCalled()
  fireEvent.change(icon, { target: { value: 'Qwen.Color' } })
  await user.click(screen.getAllByRole('button', { name: 'Delete' })[1])
  await user.click(save)
  await waitFor(() =>
    expect(put).toHaveBeenCalledWith('/api/option/', {
      key: 'model_display.config',
      value:
        '{"enabled":true,"mapping":{"qwen.v1":"通义"},"appearance":{"qwen.v1":{"vendor":"示例厂商","icon":"Qwen.Color"}}}',
    })
  )
})

test('clearing the overrides restores automatic vendor and icon detection', async () => {
  const { user, put, save } = renderSettings(
    '{"enabled":true,"mapping":{"model":"通义"},"appearance":{"model":{"vendor":"示例厂商","icon":"Qwen.Color"}}}'
  )
  await user.click(screen.getByRole('button', { name: /Vendor and icon/ }))
  await user.clear(screen.getByDisplayValue('示例厂商'))
  await user.click(screen.getByRole('button', { name: 'Clear' }))
  await user.click(save)
  await waitFor(() =>
    expect(put).toHaveBeenCalledWith('/api/option/', {
      key: 'model_display.config',
      value: '{"enabled":true,"mapping":{"model":"通义"}}',
    })
  )
})

test('starts disabled and saves the toggle with the trimmed display names in a single option', async () => {
  const { user, put, toggle, save } = renderSettings()
  expect(toggle).not.toBeChecked()
  await user.click(toggle)
  await user.click(screen.getByRole('button', { name: 'Add Row' }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Original model ID' }), {
    target: { value: ' qwen:plus ' },
  })
  fireEvent.change(screen.getByRole('textbox', { name: 'Display Name' }), {
    target: { value: ' 通义千问 ' },
  })
  await user.click(save)
  await waitFor(() => expect(put).toHaveBeenCalledOnce())
  expect(put).toHaveBeenCalledWith('/api/option/', {
    key: 'model_display.config',
    value: '{"enabled":true,"mapping":{"qwen:plus":"通义千问"}}',
  })
})

test('rejects incomplete or duplicate rows and preserves the saved mappings when disabled', async () => {
  const { user, put, toggle, save } = renderSettings(
    '{"enabled":true,"mapping":{"qwen":"通义"}}'
  )
  expect(toggle).toBeChecked()
  await user.click(toggle)
  await user.click(screen.getByRole('button', { name: 'Add Row' }))
  await user.click(save)
  expect(
    await screen.findByText('Enter a model ID and a display name for each row.')
  ).toBeVisible()
  fireEvent.change(
    screen.getAllByRole('textbox', { name: 'Original model ID' })[1],
    { target: { value: ' qwen ' } }
  )
  fireEvent.change(
    screen.getAllByRole('textbox', { name: 'Display Name' })[1],
    {
      target: { value: '千问' },
    }
  )
  await user.click(save)
  expect(
    await screen.findByText('Duplicate source model mappings are not allowed')
  ).toBeVisible()
  expect(put).not.toHaveBeenCalled()
  await user.click(screen.getAllByRole('button', { name: 'Delete' })[1])
  await user.click(save)
  await waitFor(() =>
    expect(put).toHaveBeenCalledWith('/api/option/', {
      key: 'model_display.config',
      value: '{"enabled":false,"mapping":{"qwen":"通义"}}',
    })
  )
})

test('keeps invalid bulk edits visible and round-trips valid JSON through the visual editor', async () => {
  const { user, put, save } = renderSettings()
  await user.click(screen.getByRole('button', { name: 'JSON Mode' }))
  const json = screen.getByRole('textbox', { name: 'JSON' })
  const visual = screen.getByRole('button', { name: 'Visual Mode' })
  for (const value of ['[', '[]', '{"model":1}', '{"qwen":"a","qwen":"b"}']) {
    fireEvent.input(json, { target: { value } })
    await user.click(save)
    expect(visual).toBeDisabled()
    expect(json).toHaveAttribute('aria-invalid', 'true')
    expect(json).toHaveValue(value)
    expect(put).not.toHaveBeenCalled()
  }
  const mapping = '{"__proto__":"模型:一","qwen":"通义"}'
  fireEvent.input(json, { target: { value: mapping } })
  await waitFor(() => expect(visual).toBeEnabled())
  expect(json).not.toHaveAttribute('aria-invalid', 'true')
  await user.click(visual)
  expect(screen.getByDisplayValue('__proto__')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'JSON Mode' }))
  expect(screen.getByRole('textbox', { name: 'JSON' })).toHaveValue(
    JSON.stringify(JSON.parse(mapping), null, 2)
  )
  await user.click(save)
  await waitFor(() =>
    expect(put).toHaveBeenCalledWith('/api/option/', {
      key: 'model_display.config',
      value: `{"enabled":false,"mapping":${mapping}}`,
    })
  )
})
