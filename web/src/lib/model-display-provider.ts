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
import { getLobeIconNames } from '@/lib/lobe-icon'
import { resolveModelProvider } from '@/lib/model-provider'

export type ModelDisplayProvider = {
  name: string
  icon?: string
  label?: string
}
export type ModelAppearance = { vendor?: string; icon?: string }

export const displayIconNames: ReadonlySet<string> = new Set(getLobeIconNames())

// Localized names are only used for display. Keep the provider rules for
// original IDs unchanged in channel management and other parts of the console.
const localizedProviders: [RegExp, string][] = [
  [/通义万相|通義萬相/, 'wan-'],
  [/通义|通義|千问|千問|阿里云|阿里雲|阿里巴巴|alibaba/i, 'qwen'],
  [/深度求索/, 'deepseek'],
  [/豆包|字节跳动|字節跳動|火山引擎/, 'doubao'],
  [/智谱|智譜/, 'zhipu'],
  [/文心|百度/, 'wenxin'],
  [/混元|腾讯|騰訊/, 'hunyuan'],
  [/月之暗面|kimi/i, 'moonshot'],
  [/讯飞|訊飛|星火/, 'iflytek'],
  [/百川/, 'baichuan'],
  [/阶跃星辰|階躍星辰/, 'stepfun'],
  [/海螺/, 'minimax'],
  [/小米|\bmimo\b/i, 'xiaomi'],
  [/可灵|可靈/, 'kling'],
  [/即梦|即夢/, 'jimeng'],
  [/书生浦语|書生浦語/, 'internlm'],
  [/零一万物|零一萬物/, 'yi'],
]

function displayProviderFor(label: string) {
  const family = localizedProviders.find(([pattern]) => pattern.test(label))
  return resolveModelProvider(family?.[1] ?? label)
}

export function resolveDisplayProvider(
  alias: string,
  appearance?: ModelAppearance
): ModelDisplayProvider {
  const vendor = appearance?.vendor?.trim()
  const icon = appearance?.icon?.trim()
  const inferred = displayProviderFor(vendor || alias)
  // Some provider rules request a color variant of a monochrome icon.
  const inferredIcon = inferred?.icon
  const defaultIcon =
    inferredIcon && displayIconNames.has(inferredIcon)
      ? inferredIcon
      : inferredIcon?.replace(/\.Color$/, '')
  return {
    name: vendor || inferred?.name || '',
    icon: icon && displayIconNames.has(icon) ? icon : defaultIcon,
  }
}
