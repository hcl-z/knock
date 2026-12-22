import { expect, open, test } from 'nsh/test'
import type { App } from 'nsh/test'

const OUT = '../.ui-audit'

async function shot(app: App, name: string) {
  try {
    await app.screenshot(`${OUT}/${name}`)
  } catch {
    // A headless run draws nothing; the assertions below still check the UI.
  }
}

test('launcher: idle state', async () => {
  const app = await open('./AuditApp.tsx', { platform: 'macos', width: 880, height: 560 })
  await app.wait(300)
  await shot(app, '01-launcher-idle.png')
  expect(app.texts()).toContain('操作')
  expect(app.texts()).toContain('运行命令')
})

test('launcher: query filters to commands', async () => {
  const app = await open('./AuditApp.tsx', { platform: 'macos', width: 880, height: 560 })
  await app.wait(300)
  await app.type('id:search-input', 'json')
  await app.wait(400)
  await shot(app, '02-launcher-query.png')
  expect(app.texts()).toContain('命令')
  expect(app.texts()).toContain('Format Clipboard JSON')
})

test('launcher: actions panel on a command row', async () => {
  const app = await open('./AuditApp.tsx', { platform: 'macos', width: 880, height: 560 })
  await app.wait(300)
  await app.keyboard.press('down')
  await app.wait(150)
  await app.keyboard.press('mod+k')
  await app.wait(300)
  await shot(app, '03-launcher-actions.png')
  expect(app.texts()).toContain('插件市场…')
  expect(app.texts()).toContain('当前项')
})

test('launcher: dark appearance', async () => {
  const app = await open('./AuditApp.tsx', {
    platform: 'macos',
    width: 880,
    height: 560,
    colorScheme: 'dark',
  })
  await app.wait(300)
  await shot(app, '04-launcher-dark.png')
  expect(app.texts()).toContain('操作')
})

test('launcher: empty state', async () => {
  const app = await open('./AuditApp.tsx', { platform: 'macos', width: 880, height: 560 })
  await app.wait(300)
  await app.type('id:search-input', 'zzzzzznotfound')
  await app.wait(400)
  await shot(app, '05-launcher-empty.png')
  expect(app.texts()).toContain('没有匹配的结果')
})

test('market: list and detail', async () => {
  const app = await open('./AuditApp.tsx', {
    platform: 'macos',
    width: 880,
    height: 560,
    network: {
      'GET https://raw.githubusercontent.com/hcl-z/knock-plugins/main/marketplace.json*': {
        status: 200,
        body: {
          version: 1,
          updatedAt: '2026-12-21T07:44:14.314Z',
          plugins: [
            {
              id: 'com.example.plugins.clipboard',
              name: 'clipboard',
              title: '剪贴板历史',
              description: '自动记录复制的文本和图片，随时搜索并再次复制',
              author: 'Example',
              version: '1.0.0',
              build: 1,
              icon: 'lucide:clipboard-list',
              categories: ['Utilities'],
              keywords: ['clipboard', '剪贴板', '历史'],
              permissions: ['剪贴板监控', '插件存储'],
              downloadUrl: 'https://raw.githubusercontent.com/hcl-z/knock-plugins/main/packages/com.example.plugins.clipboard.zip',
              hash: 'cc1bf223748955b8b55ce28addc190a36bb355ed4bda20259bd7657d7b110083',
              size: 24159,
              minRuntime: '>=0.10.0 <0.11.0',
            },
            {
              id: 'com.example.plugins.json',
              name: 'json',
              title: 'Format JSON',
              description: '格式化、压缩 JSON，并把剪贴板里的 JSON 整理好写回去',
              author: 'Example',
              version: '1.0.0',
              build: 1,
              icon: '{ }',
              categories: ['Developer Tools'],
              keywords: ['json', 'format', '格式化'],
              permissions: ['剪贴板', 'AI 工具'],
              downloadUrl: 'https://raw.githubusercontent.com/hcl-z/knock-plugins/main/packages/com.example.plugins.json.zip',
              hash: '91f407d3b290028e27fdecf1c28cf72c0a8eb768ed69112bffb58a858c91693a',
              size: 14837,
              minRuntime: '>=0.10.0 <0.11.0',
            },
          ],
        },
      },
    },
  })
  await app.wait(300)
  await app.keyboard.press('mod+k')
  await app.press('插件市场…')
  await app.waitFor('text:Format JSON', { timeout: 8000 })
  await shot(app, '06-market-list.png')
  await app.press('Format JSON')
  await app.waitFor('text:所需权限', { timeout: 5000 })
  await shot(app, '07-market-detail.png')
  expect(app.texts()).toContain('所需权限')
})

test('plugin center: list and detail', async () => {
  const app = await open('./AuditApp.tsx', { platform: 'macos', width: 880, height: 560 })
  await app.wait(300)
  await app.keyboard.press('mod+k')
  await app.press('插件管理…')
  await app.wait(400)
  await shot(app, '08-plugins-list.png')
  expect(app.texts()).toContain('3 个插件')
  await app.press('剪贴板历史')
  await app.wait(400)
  await shot(app, '09-plugins-detail.png')
  expect(app.texts()).toContain('所需权限')
})

test('argument form', async () => {
  const app = await open('./AuditApp.tsx', { platform: 'macos', width: 880, height: 560 })
  await app.wait(300)
  await app.type('id:search-input', 'json')
  await app.wait(400)
  await app.press('Format JSON >> nth=0')
  await app.wait(500)
  await shot(app, '10-argument-form.png')
  expect(app.texts()).toContain('初始 JSON')
})
