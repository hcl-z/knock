import { expect, open, test } from 'nsh/test'

const OUT = '../.ui-audit'

async function shot(app: { screenshot: (path: string) => Promise<unknown> }, name: string) {
  try {
    await app.screenshot(`${OUT}/${name}`)
  } catch {
    // 无头运行不出图，断言仍然检查界面
  }
}

test('navigation menu: the menu button opens quick navigation', async () => {
  const app = await open('./AuditApp.tsx', { platform: 'macos', width: 940, height: 640 })
  await app.wait(300)
  await shot(app, '40-menu-closed.png')
  expect(app.texts()).not.toContain('导航')

  await app.press('展开菜单')
  await app.wait(250)
  await shot(app, '41-menu-open.png')
  expect(app.texts()).toContain('导航')
  expect(app.texts()).toContain('设置')
  expect(app.texts()).toContain('插件市场')
})

test('navigation menu: the menu button closes the menu', async () => {
  const app = await open('./AuditApp.tsx', { platform: 'macos', width: 940, height: 640 })
  await app.wait(300)
  await app.press('展开菜单')
  await app.wait(250)
  await app.press('收起菜单')
  await app.wait(250)
  await shot(app, '42-menu-closed-again.png')
  expect(app.texts()).not.toContain('导航')
})

test('navigation menu: escape closes the menu', async () => {
  const app = await open('./AuditApp.tsx', { platform: 'macos', width: 940, height: 640 })
  await app.wait(300)
  await app.press('展开菜单')
  await app.wait(250)
  await app.keyboard.press('escape')
  await app.wait(250)
  expect(app.texts()).not.toContain('导航')
})

test('navigation menu: an entry opens the plugin market', async () => {
  const app = await open('./AuditApp.tsx', {
    platform: 'macos',
    width: 940,
    height: 640,
    network: {
      'GET https://raw.githubusercontent.com/hcl-z/knock-plugins/main/marketplace.json*': {
        status: 200,
        body: { version: 1, updatedAt: '2026-12-21T07:44:14.314Z', plugins: [] },
      },
    },
  })
  await app.wait(300)
  await app.press('展开菜单')
  await app.wait(250)
  await app.press('插件市场')
  await app.wait(600)
  await shot(app, '43-menu-market.png')
  expect(app.texts()).not.toContain('导航')
  expect(app.texts()).toContain('全部插件')
})
