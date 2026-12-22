import { mount, View } from 'nsh'
import { Window } from 'nsh/desktop'
import { discoverManifest } from './lib/plugins/discover'
import type { LoadedPlugin } from './lib/plugins/loader'
import { applyPluginList } from './lib/shell/background'
import { devPlugins, plugins, usage, WINDOW_HEIGHT, WINDOW_WIDTH } from './lib/shell/state'
import { C } from './lib/shell/theme'
import { App } from './lib/shell/app-view'

const clipboardManifest = {
  schema: 1,
  id: 'com.example.plugins.clipboard',
  name: 'clipboard',
  title: '剪贴板历史',
  description: '自动记录复制的文本和图片，随时搜索并再次复制',
  author: 'Example',
  version: '1.0.0',
  build: 1,
  icon: 'lucide:clipboard-list',
  categories: ['Utilities'],
  keywords: ['clipboard', '剪贴板', '历史', 'history', '粘贴'],
  runtime: { nsh: '>=0.10.0 <0.11.0' },
  commands: [
    {
      name: 'history',
      title: '剪贴板历史',
      subtitle: '查看最近复制的文本和图片',
      description: '搜索剪贴板历史，点击或回车即可再次复制',
      icon: 'lucide:clipboard-list',
      mode: 'view',
      entry: 'src/History.tsx',
      keywords: ['clipboard', '剪贴板', 'history', '历史'],
    },
    {
      name: 'watch',
      title: '剪贴板监听',
      mode: 'service',
      entry: 'src/Service.tsx',
    },
  ],
  capabilities: { clipboardWatch: true, storage: true },
}

const jsonManifest = {
  schema: 1,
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
  runtime: { nsh: '>=0.10.0 <0.11.0' },
  preferences: [
    {
      name: 'indent',
      title: '缩进空格数',
      type: 'dropdown',
      data: [
        { title: '2 空格', value: '2' },
        { title: '4 空格', value: '4' },
      ],
      default: '2',
      description: '插件默认缩进',
    },
  ],
  commands: [
    {
      name: 'format',
      title: 'Format JSON',
      mode: 'view',
      entry: 'src/Format.tsx',
      keywords: ['json', 'format', '格式化'],
      arguments: [
        { name: 'text', title: '初始 JSON', type: 'text', placeholder: '留空则打开后在界面里输入' },
      ],
      trigger: { type: 'text', match: { pattern: '^\\s*[\\[{]', minLength: 2 }, label: '格式化 JSON' },
    },
    {
      name: 'format-clipboard',
      title: 'Format Clipboard JSON',
      mode: 'no-view',
      entry: 'src/FormatClipboard.tsx',
      keywords: ['json', 'clipboard', '剪贴板'],
      timeout: '10s',
    },
  ],
  capabilities: { clipboard: true, tools: true },
}

const tinypngManifest = {
  schema: 1,
  id: 'com.example.plugins.tinypng',
  name: 'tinypng',
  title: 'TinyPNG 压缩图片',
  description: '用 TinyPNG 批量压缩 PNG / JPEG / WebP / AVIF / JXL 图片，可转换格式并覆盖原图',
  author: 'Example',
  version: '1.0.0',
  build: 1,
  icon: '🖼',
  categories: ['Utilities', 'Photos'],
  keywords: ['tinypng', 'compress', 'image', '压缩图片', '图片压缩'],
  runtime: { nsh: '>=0.10.0 <0.11.0' },
  commands: [
    {
      name: 'compress',
      title: '压缩图片',
      subtitle: '批量压缩并可覆盖原图',
      mode: 'view',
      entry: 'src/TinyPng.tsx',
      keywords: ['tinypng', 'compress', '压缩'],
      trigger: { type: 'image', label: '压缩图片' },
    },
  ],
  capabilities: {
    network: { hosts: ['tinypng.com', '*.tinypng.com'] },
    fs: { read: ['${homeDir}', '${dataDir}'], write: ['${homeDir}', '${dataDir}'] },
    picker: true,
    clipboard: true,
    openUrl: true,
    storage: true,
    host: ['reveal'],
  },
}

const BUNDLE = 'export default function View() { return null }'

function seedPlugin(value: unknown): LoadedPlugin | null {
  const discovered = discoverManifest(value, {
    manifestPath: '/audit/plugin.json',
    source: 'market',
    installedAt: 1760000000000,
  })
  if (!discovered.plugin) return null
  const bundles: Record<string, string> = {}
  for (const command of discovered.plugin.manifest.commands) bundles[command.name] = BUNDLE
  return { package: discovered.plugin, dir: '/audit', bundles }
}

const seeded = [clipboardManifest, jsonManifest, tinypngManifest]
  .map(seedPlugin)
  .filter((plugin): plugin is LoadedPlugin => plugin !== null)

devPlugins.set(seeded)
plugins.set(seeded)
usage.set({
  'com.example.plugins.json:format': { count: 12, lastUsedAt: 1760000000000 },
  'com.example.plugins.clipboard:history': { count: 5, lastUsedAt: 1759000000000 },
})
applyPluginList()

mount(() => (
  <Window
    id="main"
    kind="popup"
    frame="none"
    titleBar={{ style: 'hidden' }}
    transparent
    shadow={true}
    resizable={false}
    open={true}
    closeOnBlur={false}
    closeOnPress={false}
    closeOnEscape={false}
    defaultSize={{ width: WINDOW_WIDTH, height: WINDOW_HEIGHT }}
    defaultPosition="center"
    movable={false}
  >
    <View
      style={{
        flex: 1,
        borderRadius: 22,
        borderCurve: 'continuous',
        overflow: 'hidden',
        backgroundColor: C.glass,
        backdropFilter: 'blur(50px) saturate(180%)',
      }}
    >
      <App />
    </View>
  </Window>
))
