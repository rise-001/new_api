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

import { safeJsonParse } from '../utils/json-parser'
import { isObjectRecord } from '../utils/json-validators'

export const modelDisplaySchema = z.object({
  enabled: z.boolean(),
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

export function getModelDisplayDefaults(value: string) {
  const config = safeJsonParse(value, { silent: true })
  if (!isObjectRecord(config) || !isObjectRecord(config.mapping)) {
    return { enabled: false, mapping: '{}' }
  }
  return {
    enabled: config.enabled === true,
    mapping: JSON.stringify(config.mapping),
  }
}
