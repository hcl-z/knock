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
  expect(app.texts()).toContain('+ 前往插件市场获取更多')
})

test('settings: appearance', async () => {
  const app = await open('./AuditSettings.tsx', { platform: 'macos', width: 880, height: 620 })
  await app.wait(300)
  await app.press('外观')
  await app.wait(250)
  await app.press('浅色')
  await app.wait(250)
  await shot(app, '13-settings-appearance.png')
  expect(app.texts()).toContain('行高')
})

test('settings: hotkeys', async () => {
  const app = await open('./AuditSettings.tsx', { platform: 'macos', width: 880, height: 620 })
  await app.wait(300)
  await app.press('快捷键')
  await app.wait(300)
  await shot(app, '14-settings-hotkeys.png')
  expect(app.texts()).toContain('命令快捷键')
})

test('settings: about', async () => {
  const app = await open('./AuditSettings.tsx', { platform: 'macos', width: 880, height: 620 })
  await app.wait(300)
  await app.press('关于')
  await app.wait(300)
  await shot(app, '15-settings-about.png')
  expect(app.texts()).toContain('复制诊断信息')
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
