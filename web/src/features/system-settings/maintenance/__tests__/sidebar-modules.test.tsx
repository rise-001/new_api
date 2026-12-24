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
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expect, test, vi } from 'vitest'

import { api } from '@/lib/api'

import { SettingsPageProvider } from '../../components/settings-page-context'
import {
  parseSidebarModulesAdmin,
  serializeSidebarModulesAdmin,
} from '../config'
import { SidebarModulesSection } from '../sidebar-modules-section'

function Fixture(props: { consumption?: boolean }) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  const config = parseSidebarModulesAdmin(
    JSON.stringify({
      personal: { enabled: true, topup: false, consumption: props.consumption },
    })
  )
  return (
    <>
      <div ref={setContainer} />
      <SettingsPageProvider actionsContainer={container}>
        <SidebarModulesSection
          config={config}
          initialSerialized={serializeSidebarModulesAdmin(config)}
        />
      </SettingsPageProvider>
    </>
  )
}

test('turning off the personal area disables the consumption switch without losing its selection', async () => {
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Fixture />
    </QueryClientProvider>
  )
  const section = screen.getByRole('switch', { name: 'Personal area' })
  const toggle = screen.getByRole('switch', { name: 'Consumption exports' })
  toggle.focus()
  await user.keyboard(' ')
  expect(toggle).toHaveAttribute('aria-checked', 'false')
  await user.click(section)
  expect(toggle).toHaveAttribute('aria-disabled', 'true')
  await user.click(section)
  expect(toggle).not.toHaveAttribute('aria-disabled', 'true')
  expect(toggle).toHaveAttribute('aria-checked', 'false')
})

test.each([
  { initial: undefined, checked: true, saved: false },
  { initial: false, checked: false, saved: true },
])(
  'when consumption is $initial, toggling saves $saved and preserves the wallet setting',
  async ({ initial, checked, saved }) => {
    const user = userEvent.setup()
    const put = vi
      .spyOn(api, 'put')
      .mockResolvedValue({ data: { success: true } })
    render(
      <QueryClientProvider client={new QueryClient()}>
        <Fixture consumption={initial} />
      </QueryClientProvider>
    )

    const toggle = screen.getByRole('switch', { name: 'Consumption exports' })
    expect(toggle).toHaveAttribute('aria-checked', String(checked))
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-checked', String(saved))
    await user.click(
      screen.getByRole('button', { name: 'Save sidebar modules' })
    )

    await waitFor(() =>
      expect(put).toHaveBeenCalledWith('/api/option/', {
        key: 'SidebarModulesAdmin',
        value: expect.any(String),
      })
    )
    const request = put.mock.calls[0][1] as { value: string }
    expect(JSON.parse(request.value)).toMatchObject({
      personal: { enabled: true, topup: false, consumption: saved },
    })
  }
)
