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
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'

import { ReferralCash } from '../referral-cash'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  useAuthStore.setState(useAuthStore.getInitialState(), true)
})

function renderWallet(role: number) {
  useAuthStore.getState().auth.setUser({
    id: 4,
    username: 'member',
    role,
    quota: 0,
    used_quota: 0,
    request_count: 0,
  })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  vi.spyOn(api, 'get').mockImplementation(async (path) => ({
    data: {
      success: true,
      data:
        path === '/api/user/referral-cash'
          ? {
              percent: 5,
              balance: {
                earned: 25000,
                available: 25000,
                daily_remaining: 10000,
              },
              rows: [],
            }
          : [
              {
                id: 9,
                user_id: 8,
                reviewer_id: 4,
                status: 'processing',
                cents: 1200,
                real_name: 'Recipient',
                account: 'cash@example.com',
              },
            ],
    },
  }))
  render(
    <QueryClientProvider client={client}>
      <ReferralCash enabled userId={4} />
    </QueryClientProvider>
  )
  return userEvent.setup()
}

it('limits a member’s request to the remaining daily allowance and sends integer cents', async () => {
  const user = renderWallet(1)
  const post = vi
    .spyOn(api, 'post')
    .mockResolvedValue({ data: { success: true } })
  expect(
    screen.queryByRole('button', { name: 'Review withdrawals' })
  ).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Alipay withdrawals' }))
  const amount = await screen.findByRole('spinbutton')
  expect(amount).toHaveAttribute('max', '100')
  await user.type(
    screen.getByLabelText('Alipay account (phone or email)'),
    'cash@example.com'
  )
  await user.type(
    screen.getByLabelText('Alipay account holder name'),
    'Recipient'
  )
  await user.type(amount, '12.34')
  await user.click(screen.getByRole('button', { name: 'Submit withdrawal' }))
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith('/api/user/referral-cash', {
      account: 'cash@example.com',
      real_name: 'Recipient',
      cents: 1234,
      request_id: expect.any(String),
    })
  )
})

it('creates a valid request ID when randomUUID is unavailable', async () => {
  vi.stubGlobal('crypto', {
    getRandomValues: (values: Uint8Array) => values.fill(1),
  } as unknown as Crypto)
  const user = renderWallet(1)
  const post = vi
    .spyOn(api, 'post')
    .mockResolvedValue({ data: { success: true } })

  await user.click(screen.getByRole('button', { name: 'Alipay withdrawals' }))
  await user.type(
    screen.getByLabelText('Alipay account (phone or email)'),
    'cash@example.com'
  )
  await user.type(
    screen.getByLabelText('Alipay account holder name'),
    'Recipient'
  )
  await user.type(await screen.findByRole('spinbutton'), '12.34')
  await user.click(screen.getByRole('button', { name: 'Submit withdrawal' }))

  await waitFor(() => {
    expect(post).toHaveBeenCalledWith(
      '/api/user/referral-cash',
      expect.objectContaining({
        request_id: expect.stringMatching(
          /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
        ),
      })
    )
  })
})

it('requires a transaction number before the reviewing admin can record a payment', async () => {
  const user = renderWallet(10)
  const post = vi
    .spyOn(api, 'post')
    .mockResolvedValue({ data: { success: true } })
  await user.click(screen.getByRole('button', { name: 'Review withdrawals' }))
  const paid = await screen.findByRole('button', {
    name: 'Confirm transfer sent',
  })
  expect(paid).toBeDisabled()
  await user.type(
    screen.getByLabelText('Alipay transaction number'),
    '202611300001'
  )
  await user.click(paid)
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith('/api/user/referral-payouts/9', {
      status: 'paid',
      receipt: '202611300001',
    })
  )
})
