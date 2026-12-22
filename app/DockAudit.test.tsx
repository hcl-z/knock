import { expect, open, test } from 'nsh/test'

const OUT = '../.ui-audit'

async function shot(app: { screenshot: (path: string) => Promise<unknown> }, name: string) {
  try {
    await app.screenshot(`${OUT}/${name}`)
  } catch {
    // A headless run draws nothing; the assertions still check the UI.
  }
}

test('dock: the menu button opens the dock', async () => {
  const app = await open('./AuditApp.tsx', { platform: 'macos', width: 880, height: 560 })
  await app.wait(300)
  await shot(app, '40-dock-closed.png')
  expect(app.viewStyle('id:dock-market')?.opacity).toBe(0)

  await app.press('展开菜单')
  await app.wait(900)
  await shot(app, '41-dock-open.png')
  expect(app.viewStyle('id:dock-market')?.opacity).toBe(1)
  expect(app.viewStyle('id:dock-plugins')?.opacity).toBe(1)
  expect(app.viewStyle('id:dock-settings')?.opacity).toBe(1)
})

test('dock: the menu button closes the dock', async () => {
  const app = await open('./AuditApp.tsx', { platform: 'macos', width: 880, height: 560 })
  await app.wait(300)
  await app.press('展开菜单')
  await app.wait(900)
  await app.press('收起菜单')
  await app.wait(600)
  await shot(app, '42-dock-closed-again.png')
  expect(app.viewStyle('id:dock-market')?.opacity).toBe(0)
})

test('dock: escape closes the dock', async () => {
  const app = await open('./AuditApp.tsx', { platform: 'macos', width: 880, height: 560 })
  await app.wait(300)
  await app.press('展开菜单')
  await app.wait(900)
  await app.keyboard.press('escape')
  await app.wait(600)
  expect(app.viewStyle('id:dock-market')?.opacity).toBe(0)
})

test('dock: the items sit above the menu button', async () => {
  const app = await open('./AuditApp.tsx', { platform: 'macos', width: 880, height: 560 })
  await app.wait(300)
  await app.press('展开菜单')
  await app.wait(900)
  const market = app.layout('id:dock-market')
  const plugins = app.layout('id:dock-plugins')
  const settings = app.layout('id:dock-settings')
  const button = app.layout('label:展开菜单') ?? app.layout('label:收起菜单')
  expect(market).not.toBeNull()
  expect(plugins).not.toBeNull()
  expect(settings).not.toBeNull()
  expect(button).not.toBeNull()
  // The dock fans upward from the button: the last item is the closest to it.
  if (market && plugins && settings && button) {
    expect(market.y).toBeLessThan(plugins.y)
    expect(plugins.y).toBeLessThan(settings.y)
    expect(settings.y).toBeLessThan(button.y)
  }
})

test('dock: an entry opens the plugin market', async () => {
  const app = await open('./AuditApp.tsx', {
    platform: 'macos',
    width: 880,
    height: 560,
    network: {
      'GET https://raw.githubusercontent.com/hcl-z/knock-plugins/main/marketplace.json*': {
        status: 200,
        body: { version: 1, updatedAt: '2026-12-21T07:44:14.314Z', plugins: [] },
      },
    },
  })
  await app.wait(300)
  await app.press('展开菜单')
  await app.wait(900)
  await app.press('id:dock-market')
  await app.wait(600)
  await shot(app, '43-dock-market.png')
  expect(app.texts()).toContain('插件市场')
  // The dock goes away with the launcher view it belongs to.
  expect(app.viewStyle('id:dock-market')).toBeNull()
})
