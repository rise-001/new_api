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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useIsAdmin } from '@/hooks/use-admin'
import { toIntlLocale } from '@/i18n/languages'
import { api } from '@/lib/api'
import { requireServerSuccess } from '@/lib/server-error-message'

interface Withdrawal {
  id: number
  user_id: number
  cents: number
  account?: string
  real_name?: string
  status: 'pending' | 'processing' | 'paid' | 'rejected'
  receipt?: string
  reviewer_id: number
}
interface CashWallet {
  balance: { earned: number; available: number; daily_remaining: number }
  percent: number
  rows: Withdrawal[]
}
const statusLabels = {
  pending: 'Pending',
  processing: 'Processing payout',
  paid: 'Payout sent',
  rejected: 'Payout rejected',
} as const

function createWithdrawalRequestId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID()
  }

  const bytes = new Uint8Array(16)
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes)
  } else {
    for (let index = 0; index < bytes.length; index++) {
      bytes[index] = Math.floor(Math.random() * 256)
    }
  }

  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export function ReferralCash(props: { userId: number; enabled: boolean }) {
  const { t, i18n } = useTranslation()
  const admin = useIsAdmin()
  const client = useQueryClient()
  const [view, setView] = useState<'withdraw' | 'review' | null>(null)
  const [page, setPage] = useState(1)
  const [requestId, setRequestId] = useState('')
  const [receipts, setReceipts] = useState<Record<number, string>>({})
  const currency = new Intl.NumberFormat(toIntlLocale(i18n.language), {
    style: 'currency',
    currency: 'CNY',
  })
  const money = (cents: number) => currency.format(cents / 100)
  const queryKey = ['referral-cash', props.userId]
  const wallet = useQuery({
    queryKey,
    queryFn: async () =>
      requireServerSuccess(
        (await api.get<{ data: CashWallet }>('/api/user/referral-cash')).data
      ).data,
  })
  const queue = useQuery({
    queryKey: [...queryKey, 'review', page],
    enabled: admin && view === 'review',
    queryFn: async () =>
      requireServerSuccess(
        (
          await api.get<{ data: Withdrawal[] }>('/api/user/referral-payouts', {
            params: { p: page, page_size: 15 },
          })
        ).data
      ).data,
  })
  const mutation = useMutation({
    mutationFn: async (input: {
      path: string
      body: Record<string, unknown>
    }) => requireServerSuccess((await api.post(input.path, input.body)).data),
    onSuccess: async (_, input) => {
      if (input.path === '/api/user/referral-cash') setView(null)
      await client.invalidateQueries({ queryKey })
    },
  })
  const balance = wallet.data?.balance
  const maxCents = balance
    ? Math.min(balance.available, balance.daily_remaining)
    : 0
  return (
    <section className='space-y-3 border-t pt-3 lg:col-span-3'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div>
          <h4 className='font-semibold'>{t('Referral commission')}</h4>
          {wallet.data && (
            <p className='text-muted-foreground text-xs'>
              {t('Earn {{percent}}% on referred users’ CNY top-ups.', {
                percent: wallet.data.percent,
              })}
            </p>
          )}
        </div>
        <div className='flex flex-wrap items-center gap-2'>
          <Button
            size='sm'
            variant='outline'
            onClick={() => {
              setRequestId(createWithdrawalRequestId())
              setView('withdraw')
            }}
          >
            {t('Alipay withdrawals')}
          </Button>
          {admin && (
            <Button
              size='sm'
              variant='outline'
              onClick={() => {
                setPage(1)
                setView('review')
              }}
            >
              {t('Review withdrawals')}
            </Button>
          )}
        </div>
      </div>
      {balance && (
        <p className='text-sm tabular-nums'>
          {t('Available commission')}{' '}
          <strong>{money(balance.available)}</strong> · {t('Total Earned')}{' '}
          {money(balance.earned)}
        </p>
      )}
      <Dialog
        open={view === 'withdraw'}
        onOpenChange={(open) => {
          if (!open) setView(null)
        }}
        title={t('Alipay withdrawals')}
      >
        {balance && (
          <div className='space-y-4'>
            <p className='text-sm'>
              {t('Available commission')}{' '}
              <strong>{money(balance.available)}</strong> ·{' '}
              {t('Remaining today')} {money(balance.daily_remaining)}
            </p>
            <form
              className='grid gap-3'
              onSubmit={(event) => {
                event.preventDefault()
                const fields = new FormData(event.currentTarget)
                const amount = Number(fields.get('amount'))
                if (!Number.isFinite(amount) || amount <= 0) return
                mutation.mutate({
                  path: '/api/user/referral-cash',
                  body: {
                    request_id: requestId,
                    account: fields.get('account'),
                    real_name: fields.get('name'),
                    cents: Math.round(amount * 100),
                  },
                })
              }}
            >
              <Label htmlFor='alipay-account'>
                {t('Alipay account (phone or email)')}
              </Label>
              <Input
                id='alipay-account'
                name='account'
                maxLength={254}
                required
              />
              <Label htmlFor='alipay-name'>
                {t('Alipay account holder name')}
              </Label>
              <Input id='alipay-name' name='name' maxLength={100} required />
              <Label htmlFor='payout-amount'>
                {t('Withdrawal amount (CNY)')}
              </Label>
              <Input
                id='payout-amount'
                type='number'
                name='amount'
                min='0.01'
                max={maxCents / 100}
                step='0.01'
                required
              />
              <Button
                type='submit'
                disabled={!props.enabled || maxCents <= 0 || mutation.isPending}
              >
                {t('Submit withdrawal')}
              </Button>
            </form>
            {!!wallet.data?.rows.length && (
              <ul className='divide-y'>
                {wallet.data.rows.map((row) => (
                  <li
                    key={row.id}
                    className='flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm'
                  >
                    <span>
                      #{row.id} · {money(row.cents)}
                    </span>
                    <span>
                      {t(statusLabels[row.status])} {row.receipt}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Dialog>
      <Dialog
        open={view === 'review'}
        onOpenChange={(open) => {
          if (!open) setView(null)
        }}
        title={t('Review withdrawals')}
      >
        {queue.isLoading && <p>{t('Loading...')}</p>}
        {queue.data?.length === 0 && <p>{t('No data available')}</p>}
        <ul className='divide-y'>
          {queue.data?.map((row) => {
            const update = (status: string) =>
              mutation.mutate({
                path: `/api/user/referral-payouts/${row.id}`,
                body: { status, receipt: receipts[row.id]?.trim() },
              })
            return (
              <li key={row.id} className='space-y-2 py-3 text-sm'>
                <p>
                  #{row.id} · {t('User ID')} {row.user_id} ·{' '}
                  <strong>{money(row.cents)}</strong> ·{' '}
                  {t(statusLabels[row.status])}
                </p>
                {row.status === 'pending' && (
                  <Button
                    size='sm'
                    disabled={
                      !props.enabled ||
                      row.user_id === props.userId ||
                      mutation.isPending
                    }
                    onClick={() => update('processing')}
                  >
                    {t('Claim for review')}
                  </Button>
                )}
                {row.status === 'processing' &&
                  row.reviewer_id === props.userId && (
                    <>
                      <p className='break-all'>
                        {row.real_name} · {row.account}
                      </p>
                      <Label htmlFor={`receipt-${row.id}`}>
                        {t('Alipay transaction number')}
                      </Label>
                      <Input
                        id={`receipt-${row.id}`}
                        value={receipts[row.id] ?? ''}
                        onChange={(e) =>
                          setReceipts({ ...receipts, [row.id]: e.target.value })
                        }
                        maxLength={64}
                      />
                      <div className='flex gap-2'>
                        <Button
                          disabled={
                            !props.enabled ||
                            mutation.isPending ||
                            !/^[0-9]{12,64}$/.test(receipts[row.id] ?? '')
                          }
                          onClick={() => update('paid')}
                        >
                          {t('Confirm transfer sent')}
                        </Button>
                        <Button
                          variant='outline'
                          disabled={!props.enabled || mutation.isPending}
                          onClick={() => update('rejected')}
                        >
                          {t('Reject withdrawal')}
                        </Button>
                      </div>
                    </>
                  )}
              </li>
            )
          })}
        </ul>
        <div className='flex gap-2'>
          <Button
            variant='outline'
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            {t('Previous')}
          </Button>
          <Button
            variant='outline'
            disabled={queue.data?.length !== 15}
            onClick={() => setPage(page + 1)}
          >
            {t('Next')}
          </Button>
        </div>
      </Dialog>
    </section>
  )
}
