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
import * as z from 'zod'

import {
  displayIconNames,
  type ModelAppearance,
} from '@/lib/model-display-provider'

import { safeJsonParse } from '../utils/json-parser'
import { isObjectRecord } from '../utils/json-validators'

const appearanceOverride = z.object({
  vendor: z.string().optional(),
  icon: z.string().optional(),
})
const appearanceSchema = z.array(z.tuple([z.string(), appearanceOverride]))

export const modelDisplaySchema = z
  .object({
    enabled: z.boolean(),
    appearance: appearanceSchema,
    mapping: z.string().transform((draft, ctx) => {
      const raw = draft.trim() || '{}'
      const parsed = safeJsonParse(raw, { silent: true })
      if (!isObjectRecord(parsed)) {
        ctx.addIssue({
          code: 'custom',
          message: 'Model mapping must be a valid JSON object',
        })
        return z.NEVER
      }
      const mapping = new Map<string, string>()
      for (const [key, value] of Object.entries(parsed)) {
        if (typeof value !== 'string' || !key.trim() || !value.trim()) {
          ctx.addIssue({
            code: 'custom',
            message: 'Enter a model ID and a display name for each row.',
          })
          return z.NEVER
        }
        mapping.set(key.trim(), value.trim())
      }
      // JSON.parse silently merges duplicate keys. Count separators outside
      // quoted strings in this flat object, including keys lost during trimming.
      const fields = raw.replaceAll(/"(?:[^"\\]|\\.)*"/g, '').match(/:/g)
      if ((fields?.length ?? 0) !== mapping.size) {
        ctx.addIssue({
          code: 'custom',
          message: 'Duplicate source model mappings are not allowed',
        })
        return z.NEVER
      }
      return JSON.stringify(Object.fromEntries(mapping))
    }),
  })
  .superRefine(({ mapping, appearance }, ctx) => {
    const ids = JSON.parse(mapping)
    for (const [id, { icon }] of appearance) {
      if (
        Object.hasOwn(ids, id) &&
        icon?.trim() &&
        !displayIconNames.has(icon.trim())
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['appearance'],
          message: 'Select an icon from the list.',
        })
        return
      }
    }
  })

export function serializeModelDisplayConfig(
  config: z.output<typeof modelDisplaySchema>
) {
  const mapping = JSON.parse(config.mapping)
  const appearance = new Map<string, ModelAppearance>()
  for (const [id, value] of config.appearance) {
    if (!Object.hasOwn(mapping, id)) continue
    const vendor = value.vendor?.trim() || undefined
    const icon = value.icon?.trim() || undefined
    if (vendor || icon) appearance.set(id, { vendor, icon })
  }
  return JSON.stringify({
    enabled: config.enabled,
    mapping,
    appearance: appearance.size ? Object.fromEntries(appearance) : undefined,
  })
}

export function getModelDisplayDefaults(value: string) {
  const config = safeJsonParse(value, { silent: true })
  if (!isObjectRecord(config) || !isObjectRecord(config.mapping)) {
    return { enabled: false, mapping: '{}', appearance: [] }
  }
  // Keep IDs out of form paths, including names containing dots and brackets.
  const appearance = appearanceSchema.safeParse(
    isObjectRecord(config.appearance) ? Object.entries(config.appearance) : []
  )
  return {
    enabled: config.enabled === true,
    mapping: JSON.stringify(config.mapping),
    appearance: appearance.data ?? [],
  }
}
