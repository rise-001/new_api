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
import { ChevronDown } from 'lucide-react'
import { useId } from 'react'
import { useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import type * as z from 'zod'

import { JsonEditor } from '@/components/json-editor'
import { Button } from '@/components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { Combobox } from '@/components/ui/combobox'
import { Field, FieldLabel } from '@/components/ui/field'
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { getLobeIcon } from '@/lib/lobe-icon'
import {
  displayIconNames,
  resolveDisplayProvider,
  type ModelAppearance,
} from '@/lib/model-display-provider'

import {
  SettingsControlGroup,
  SettingsSwitchContent,
  SettingsSwitchItem,
} from '../components/settings-form-layout'
import type { modelDisplaySchema } from './model-display-schema'

const icons = Array.from(displayIconNames, (name) => ({
  label: name,
  value: name,
}))

function ModelAppearanceFields(props: {
  alias: string
  value?: ModelAppearance
  onChange: (value: ModelAppearance) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const icon = props.value?.icon?.trim()
  const invalid = Boolean(icon && !displayIconNames.has(icon))
  const provider = resolveDisplayProvider(props.alias, props.value)
  return (
    <Collapsible className='col-span-full min-w-0'>
      <CollapsibleTrigger
        render={
          <Button
            type='button'
            variant='ghost'
            size='sm'
            className='max-w-full'
          />
        }
      >
        <ChevronDown aria-hidden />
        {t('Vendor and icon')}
        <span className='text-muted-foreground truncate'>
          {provider.name || t('Custom')}
        </span>
      </CollapsibleTrigger>
      <CollapsibleContent className='grid gap-3 p-2 sm:grid-cols-2'>
        <p className='text-muted-foreground col-span-full text-xs'>
          {t(
            'Leave these fields blank to detect the vendor and icon from the display name.'
          )}
        </p>
        <Field>
          <FieldLabel htmlFor={id}>{t('Vendor Name')}</FieldLabel>
          <Input
            id={id}
            placeholder={t('Auto')}
            value={props.value?.vendor ?? ''}
            onChange={(event) =>
              props.onChange({ ...props.value, vendor: event.target.value })
            }
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-icon`}>
            {t('Icon')}
            {provider.icon && (
              <span aria-hidden>{getLobeIcon(provider.icon, 16)}</span>
            )}
          </FieldLabel>
          <div className='flex min-w-0 items-center gap-1'>
            <Combobox
              id={`${id}-icon`}
              options={icons}
              value={props.value?.icon ?? ''}
              allowCustomValue
              searchPlaceholder={t('Search icons or enter an icon key')}
              aria-invalid={invalid}
              className='min-w-0 flex-1'
              onValueChange={(value) =>
                props.onChange({ ...props.value, icon: value ?? '' })
              }
            />
            {props.value?.icon && (
              <Button
                type='button'
                variant='ghost'
                size='sm'
                onClick={() => props.onChange({ ...props.value, icon: '' })}
              >
                {t('Clear')}
              </Button>
            )}
          </div>
        </Field>
      </CollapsibleContent>
      {invalid && (
        <p role='alert' className='text-destructive text-sm'>
          {t('Select an icon from the list.')}
        </p>
      )}
    </Collapsible>
  )
}

export function ModelDisplaySettings() {
  const { t } = useTranslation()
  const form = useFormContext<{
    model_display: z.input<typeof modelDisplaySchema>
  }>()
  const appearance = new Map(
    useWatch({ control: form.control, name: 'model_display.appearance' })
  )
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
                  renderRowDetails={(id, alias) =>
                    id && (
                      <ModelAppearanceFields
                        alias={alias}
                        value={appearance.get(id)}
                        onChange={(value) => {
                          const next = new Map(appearance)
                          next.set(id, value)
                          form.setValue('model_display.appearance', [...next], {
                            shouldDirty: true,
                            shouldValidate: true,
                          })
                        }}
                      />
                    )
                  }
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
