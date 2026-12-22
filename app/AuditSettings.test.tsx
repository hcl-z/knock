import { expect, open, test } from 'nsh/test'
import type { App } from 'nsh/test'

const OUT = '../.ui-audit'

async function shot(app: App, name: string) {
  try {
    await app.screenshot(`${OUT}/${name}`)
  } catch {
    // 无头运行不出图，断言仍然检查界面
  }
}

test('settings: general', async () => {
  const app = await open('./AuditSettings.tsx', { platform: 'macos', width: 880, height: 620 })
  await app.wait(300)
  await shot(app, '11-settings-general.png')
  expect(app.texts()).toContain('通用')
})

test('settings: plugins', async () => {
  const app = await open('./AuditSettings.tsx', { platform: 'macos', width: 880, height: 620 })
  await app.wait(300)
  await app.press('插件')
  await app.wait(300)
  await shot(app, '12-settings-plugins.png')
  expect(app.texts()).toContain('重载插件')
})

test('settings: usage', async () => {
  const app = await open('./AuditSettings.tsx', { platform: 'macos', width: 880, height: 620 })
  await app.wait(300)
  await app.press('使用记录')
  await app.wait(300)
  await shot(app, '13-settings-usage.png')
  expect(app.texts()).toContain('还没有使用记录')
})

test('settings: about', async () => {
  const app = await open('./AuditSettings.tsx', { platform: 'macos', width: 880, height: 620 })
  await app.wait(300)
  await app.press('关于')
  await app.wait(300)
  await shot(app, '14-settings-about.png')
  expect(app.texts().some((text) => text.includes('数据目录'))).toBe(true)
})

test('settings: dark', async () => {
  const app = await open('./AuditSettings.tsx', {
    platform: 'macos',
    width: 880,
    height: 620,
    colorScheme: 'dark',
  })
  await app.wait(300)
  await shot(app, '15-settings-dark.png')
  expect(app.texts()).toContain('通用')
})
