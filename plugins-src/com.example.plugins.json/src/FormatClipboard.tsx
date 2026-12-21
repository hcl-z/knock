import { Clipboard } from 'nsh'
import { runNoView } from '../../../lib/plugin-sdk'

void runNoView(async () => {
  const text = (await Clipboard.readText()).trim()
  if (!text) return { ok: false, error: { code: 'invalid-arguments', message: '剪贴板里没有文本' } }
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return { ok: false, error: { code: 'invalid-output', message: '剪贴板里不是合法 JSON' } }
  }
  await Clipboard.writeText(JSON.stringify(value, null, 2))
  return { ok: true, value: '已格式化并写回剪贴板' }
})
