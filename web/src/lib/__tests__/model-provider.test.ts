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
import { describe, expect, it } from 'vitest'

import {
  displayIconNames,
  resolveDisplayProvider,
} from '../model-display-provider'
import { resolveModelProvider } from '../model-provider'

describe('resolveDisplayProvider', () => {
  it.each([
    ['通义千问 Plus', 'Qwen', 'Qwen.Color'],
    ['深度求索 R1', 'DeepSeek', 'DeepSeek.Color'],
    ['豆包 1.5 Pro', 'Doubao', 'Doubao.Color'],
    ['智譜 GLM-4', 'Zhipu', 'Zhipu.Color'],
    ['Kimi K2', 'Moonshot', 'Moonshot'],
    ['小米 MiMo', 'MiMo', 'XiaomiMiMo'],
    ['可灵视频', 'Kling', 'Kling.Color'],
    ['即梦', 'Jimeng', 'Jimeng.Color'],
  ])('matches %s to its provider and installed icon', (name, vendor, icon) => {
    expect(resolveDisplayProvider(name)).toEqual({ name: vendor, icon })
    expect(displayIconNames.has(icon)).toBe(true)
  })

  it('supports individual overrides and ignores unregistered icon keys', () => {
    expect(resolveDisplayProvider('deee', { vendor: '阿里云' })).toEqual({
      name: '阿里云',
      icon: 'Qwen.Color',
    })
    expect(resolveDisplayProvider('豆包', { icon: 'Wan' })).toEqual({
      name: 'Doubao',
      icon: 'Wan',
    })
    expect(resolveDisplayProvider('dess', { icon: 'unknown.Color' })).toEqual({
      name: '',
      icon: undefined,
    })
  })
})

describe('resolveModelProvider', () => {
  it('maps the Cloudflare clef family', () => {
    for (const model of [
      'clef',
      'clef:27b',
      'clef:latest',
      'clef:cloud',
      'clef:27b-cloud',
    ]) {
      expect(resolveModelProvider(model)).toMatchObject({
        name: 'Cloudflare',
        icon: 'Cloudflare.Color',
      })
    }
  })

  it('maps NVIDIA families that do not carry the nvidia prefix', () => {
    for (const model of [
      'nv-embed-v1',
      'nv-rerankqa-mistral-4b-v3',
      'riva-translate-4b-instruct-v2',
      'parakeet-tdt-0.6b-v2',
      'canary-1b-v2',
      'nemoretriever-parse',
    ]) {
      expect(resolveModelProvider(model)).toMatchObject({
        name: 'NVIDIA',
        icon: 'Nvidia.Color',
      })
    }
  })

  it('keeps existing matches', () => {
    expect(resolveModelProvider('deepseek-chat')).toMatchObject({
      name: 'DeepSeek',
    })
    expect(resolveModelProvider('gpt-4o')).toMatchObject({ name: 'OpenAI' })
    expect(resolveModelProvider('glm-5.3')).toMatchObject({ name: 'Zhipu' })
    expect(resolveModelProvider('nvidia/llama-3.3-70b-instruct')).toMatchObject(
      { name: 'NVIDIA' }
    )
  })

  it('returns null for unknown models', () => {
    expect(resolveModelProvider('totally-unknown-model')).toBeNull()
  })
})
