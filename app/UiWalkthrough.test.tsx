import { expect, open, test } from 'nsh/test'
import type { App } from 'nsh/test'

const OUT = '../.ui-audit/walkthrough'

const MARKET_INDEX = {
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
    {
      id: 'com.example.plugins.tinypng',
      name: 'tinypng',
      title: 'TinyPNG 压缩图片',
      description: '用 TinyPNG 批量压缩 PNG / JPEG / WebP / AVIF / JXL 图片，可转换格式并覆盖原图',
      author: 'Example',
      version: '1.0.0',
      build: 1,
      icon: '🖼',
      categories: ['Utilities', 'Photos'],
      keywords: ['tinypng', 'compress', 'image', '压缩图片'],
      permissions: ['网络访问', '文件访问', '剪贴板'],
      downloadUrl: 'https://raw.githubusercontent.com/hcl-z/knock-plugins/main/packages/com.example.plugins.tinypng.zip',
      hash: '9e8893f8e59ab60538aa7cbddc33749a1b410179472b146380beb1c5b3e3252c',
      size: 358830,
      minRuntime: '>=0.10.0 <0.11.0',
    },
  ],
}

const NETWORK = {
  'GET https://raw.githubusercontent.com/hcl-z/knock-plugins/main/marketplace.json*': {
    status: 200,
    body: MARKET_INDEX,
  },
}

async function shot(app: App, name: string) {
  try {
    await app.screenshot(`${OUT}/${name}`)
  } catch {
    // 无头运行不出图，断言仍然检查界面
  }
}

async function openAudit(options: Record<string, unknown> = {}) {
  return open('./AuditApp.tsx', { platform: 'macos', width: 940, height: 640, ...options })
}

test('walkthrough: launcher, actions panel and navigation menu', async () => {
  const app = await openAudit()
  await app.wait(300)
  await shot(app, '01-launcher.png')

  await app.keyboard.press('mod+k')
  await app.wait(250)
  await shot(app, '02-launcher-actions.png')
  await app.keyboard.press('escape')
  await app.wait(200)

  await app.press('展开菜单')
  await app.wait(250)
  await shot(app, '03-launcher-navigation.png')
  await app.keyboard.press('escape')
  await app.wait(150)

  await app.type('id:search-input', 'json')
  await app.wait(300)
  await shot(app, '04-launcher-query.png')
  expect(app.texts()).toContain('命令')
})

test('walkthrough: launcher empty', async () => {
  const app = await openAudit()
  await app.wait(300)
  await app.type('id:search-input', 'zzzzzznotfound')
  await app.wait(300)
  await shot(app, '05-launcher-empty.png')
  expect(app.texts()).toContain('没有匹配的结果')
})

test('walkthrough: dark appearance', async () => {
  const app = await openAudit({ colorScheme: 'dark' })
  await app.wait(300)
  await shot(app, '06-launcher-dark.png')
  expect(app.texts()).toContain('操作')
})

test('walkthrough: plugin store list and detail tabs', async () => {
  const app = await openAudit({ network: NETWORK })
  await app.wait(300)
  await app.keyboard.press('mod+p')
  await app.waitFor('text:剪贴板历史', { timeout: 8000 })
  await app.wait(200)
  await shot(app, '07-store-list.png')

  await app.press('剪贴板历史 >> nth=0')
  await app.waitFor('text:所需权限', { timeout: 5000 })
  await app.wait(250)
  await shot(app, '08-store-detail-about.png')

  await app.press('命令 (2)')
  await app.wait(250)
  await shot(app, '09-store-detail-commands.png')

  await app.press('更新日志')
  await app.wait(250)
  await shot(app, '10-store-detail-changelog.png')
})

test('walkthrough: settings tabs', async () => {
  const app = await open('./AuditSettings.tsx', { platform: 'macos', width: 940, height: 640 })
  await app.wait(300)
  await shot(app, '11-settings-general.png')

  await app.press('外观')
  await app.wait(250)
  await app.press('浅色')
  await app.wait(250)
  await shot(app, '12-settings-appearance.png')

  await app.press('快捷键')
  await app.wait(250)
  await shot(app, '13-settings-hotkeys.png')

  await app.press('插件')
  await app.wait(250)
  await shot(app, '14-settings-plugins.png')

  await app.press('关于')
  await app.wait(250)
  await shot(app, '15-settings-about.png')
})

test('walkthrough: plugin settings and plugin center', async () => {
  const app = await openAudit()
  await app.wait(300)
  await app.type('id:search-input', 'json')
  await app.wait(300)
  await app.keyboard.press('mod+k')
  await app.wait(250)
  await app.press('插件设置…')
  await app.wait(300)
  await shot(app, '16-plugin-settings.png')

  const center = await openAudit()
  await center.wait(300)
  await center.keyboard.press('mod+k')
  await center.wait(250)
  await center.press('插件管理')
  await center.wait(350)
  await shot(center, '17-plugins-list.png')
  await center.press('剪贴板历史')
  await center.wait(350)
  await shot(center, '18-plugins-detail.png')
})
