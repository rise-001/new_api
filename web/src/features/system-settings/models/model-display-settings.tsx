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
import { useFormContext } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import type * as z from 'zod'

import { JsonEditor } from '@/components/json-editor'
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Switch } from '@/components/ui/switch'

import {
  SettingsControlGroup,
  SettingsSwitchContent,
  SettingsSwitchItem,
} from '../components/settings-form-layout'
import type { modelDisplaySchema } from './model-display-schema'

export function ModelDisplaySettings() {
  const { t } = useTranslation()
  const form = useFormContext<{
    model_display: z.input<typeof modelDisplaySchema>
  }>()
  return (
    <SettingsControlGroup>
      <FormField
        control={form.control}
        name='model_display.enabled'
        render={({ field }) => (
          <SettingsSwitchItem>
            <SettingsSwitchContent>
              <FormLabel>{t('Use custom model display names')}</FormLabel>
              <FormDescription>
                {t(
                  'Show these names in usage logs and the model square. Copies and API requests still use the original model IDs.'
                )}
              </FormDescription>
            </SettingsSwitchContent>
            <FormControl>
              <Switch checked={field.value} onCheckedChange={field.onChange} />
            </FormControl>
          </SettingsSwitchItem>
        )}
      />
      <FormField
        control={form.control}
        name='model_display.mapping'
        render={({ field, fieldState }) => (
          <FormItem>
            <FormDescription>
              {t(
                'Mappings are visible to users when enabled. Do not include sensitive information.'
              )}
            </FormDescription>
            <FormControl>
              <div role='group' aria-label={t('Model Mapping')} tabIndex={-1}>
                <JsonEditor
                  value={field.value}
                  onChange={(value) =>
                    form.setValue(field.name, value, {
                      shouldDirty: true,
                      shouldValidate: true,
                    })
                  }
                  preserveDraftKeys
                  invalid={fieldState.invalid}
                  keyLabel={t('Original model ID')}
                  keyPlaceholder={t('Original model ID')}
                  valueLabel={t('Display Name')}
                  valuePlaceholder={t('Display Name')}
                />
              </div>
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </SettingsControlGroup>
  )
}
