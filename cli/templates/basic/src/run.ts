import { copyText, getPreferenceValues, ok, runNoView } from 'knock-sdk'

void runNoView(async () => {
  const prefs = getPreferenceValues<{ greeting?: string }>()
  const text = prefs.greeting || 'Hello from Knock'
  await copyText(text)
  return ok(`已复制：${text}`)
})
