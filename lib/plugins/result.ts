import type { PluginEffect } from './types'

function recordOf(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

export function parsePluginEffect(value: unknown): PluginEffect | null {
  const record = recordOf(value)
  if (!record) return null
  const effect: PluginEffect = {}
  if (record.close === true) effect.close = true
  if (record.closeLauncher === true) effect.closeLauncher = true
  if (record.restoreFocus === true) effect.restoreFocus = true
  if (record.paste === true) effect.paste = true
  const toast = recordOf(record.toast)
  if (toast && typeof toast.text === 'string' && toast.text.length > 0) {
    effect.toast = { text: toast.text, tone: toast.tone === 'err' ? 'err' : 'ok' }
  }
  return Object.keys(effect).length > 0 ? effect : null
}
