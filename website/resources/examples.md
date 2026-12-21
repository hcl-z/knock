# 示例

下面几个示例覆盖常见的插件形态。界面组件从 `knock-sdk/ui` 引入，上下文、宿主 API 与存储从 `knock-sdk` 引入。

## 示例一：剪贴板历史

view 命令展示历史列表，service 在后台记录复制的文本，存储用 `storage`。

`plugin.json`：

```json
{
  "schema": 1,
  "id": "com.example.clipboard",
  "name": "clipboard",
  "title": "剪贴板历史",
  "description": "自动记录复制的文本，随时搜索并再次粘贴",
  "author": "Example",
  "version": "1.0.0",
  "build": 1,
  "icon": "lucide:clipboard-list",
  "categories": ["Utilities"],
  "keywords": ["clipboard", "剪贴板", "历史"],
  "runtime": { "nsh": ">=0.10.0 <0.11.0" },
  "commands": [
    {
      "name": "history",
      "title": "剪贴板历史",
      "subtitle": "查看最近复制的文本",
      "mode": "view",
      "entry": "src/History.tsx",
      "keywords": ["clipboard", "剪贴板", "历史"]
    },
    {
      "name": "watch",
      "title": "剪贴板监听",
      "mode": "service",
      "entry": "src/Service.tsx"
    }
  ],
  "capabilities": {
    "clipboardWatch": true,
    "storage": true
  }
}
```

`src/Service.tsx`：

```tsx
import { readText } from 'knock-sdk'
import { storage } from 'knock-sdk/api/storage'

type Clip = { id: string; text: string; createdAt: number }

let last = ''

setInterval(async () => {
  const text = await readText()
  if (!text || text === last) return
  last = text
  const list = (await storage.getItem<Clip[]>('clips')) ?? []
  const next: Clip[] = [{ id: `${Date.now()}`, text, createdAt: Date.now() }, ...list].slice(0, 60)
  await storage.setItem('clips', next)
}, 600)
```

`src/History.tsx`：

```tsx
import { copyText, keymap, mount, paste, signal } from 'knock-sdk'
import { Input, List, Text, View } from 'knock-sdk/ui'
import type { ListRef } from 'knock-sdk/ui'
import { storage } from 'knock-sdk/api/storage'

type Clip = { id: string; text: string; createdAt: number }

const query = signal('')
const selected = signal(0)
const items = signal<Clip[]>([])
let listRef: ListRef | null = null

function filtered(): Clip[] {
  const q = query().trim().toLowerCase()
  return q ? items().filter((item) => item.text.toLowerCase().includes(q)) : items()
}

function current(): Clip | null {
  return filtered()[selected()] ?? null
}

function move(delta: number) {
  const list = filtered()
  if (list.length === 0) return
  const next = (Math.max(0, Math.min(selected(), list.length - 1)) + delta + list.length) % list.length
  selected.set(next)
  listRef?.scrollToIndex({ index: next, animated: true, viewPosition: 0.4 })
}

async function remove(item: Clip) {
  const next = items().filter((entry) => entry.id !== item.id)
  items.set(next)
  selected.set(Math.max(0, Math.min(selected(), next.length - 1)))
  await storage.setItem('clips', next)
}

function History() {
  keymap.bind('down', () => move(1), { when: 'always' })
  keymap.bind('up', () => move(-1), { when: 'always' })
  keymap.bind('mod+c', () => { const item = current(); if (item) void copyText(item.text) }, { when: 'always' })
  keymap.bind('mod+backspace', () => { const item = current(); if (item) void remove(item) }, { when: 'always' })

  return (
    <View style={{ flex: 1, backgroundColor: '#ffffff' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#e5e5ea' }}>
        <Input
          autoFocus
          value={query()}
          onChange={({ value }) => {
            query.set(value)
            selected.set(0)
          }}
          onSubmit={() => {
            const item = current()
            if (item) void paste(item.text)
          }}
          placeholder="搜索剪贴板历史…"
          style={{ flex: 1, fontSize: 15, backgroundColor: 'transparent', placeholderColor: '#9a9aa0', caretColor: '#1d1d1f' }}
        />
        <Text style={{ fontSize: 12, color: '#9a9aa0' }}>{`${filtered().length} 条`}</Text>
      </View>

      {filtered().length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <Text style={{ fontSize: 14, color: '#6e6e73' }}>还没有记录</Text>
          <Text style={{ fontSize: 12, color: '#9a9aa0' }}>复制文本后会自动出现在这里</Text>
        </View>
      ) : (
        <List
          ref={(node) => { listRef = node }}
          each={filtered()}
          keyExtractor={(item) => item.id}
          estimatedItemSize={56}
          style={{ flex: 1 }}
          contentStyle={{ paddingHorizontal: 8, paddingVertical: 6 }}
        >
          {(item, index) => (
            <View
              onPress={() => {
                selected.set(index())
                void paste(item().text)
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                paddingHorizontal: 12,
                paddingVertical: 9,
                borderRadius: 10,
                backgroundColor: selected() === index() ? '#e8f1ff' : 'transparent',
              }}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontSize: 14, color: '#1d1d1f', numberOfLines: 1, textOverflow: 'ellipsis' }}>
                  {item().text}
                </Text>
                <Text style={{ fontSize: 11, color: '#9a9aa0' }}>
                  {new Date(item().createdAt).toLocaleTimeString()}
                </Text>
              </View>
              <Text
                onPress={() => void copyText(item().text)}
                style={{ fontSize: 12, color: '#6e6e73', padding: 6 }}
              >
                复制
              </Text>
              <Text
                onPress={() => void remove(item())}
                style={{ fontSize: 12, color: '#9a9aa0', padding: 6 }}
              >
                删除
              </Text>
            </View>
          )}
        </List>
      )}

      <View style={{ flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#e5e5ea' }}>
        <Text style={{ fontSize: 11, color: '#9a9aa0' }}>↑↓ 选择 · 回车粘贴 · ⌘C 复制 · ⌘⌫ 删除</Text>
      </View>
    </View>
  )
}

void storage.getItem<Clip[]>('clips').then((saved) => {
  if (Array.isArray(saved)) items.set(saved)
})

mount(History)
```

## 示例二：格式化 JSON

文本触发 + 偏好 + view 命令 + 同名工具命令。

`plugin.json`（节选）：

```json
{
  "preferences": [
    {
      "name": "indent",
      "title": "缩进空格数",
      "type": "dropdown",
      "data": [
        { "title": "2 空格", "value": "2" },
        { "title": "4 空格", "value": "4" }
      ],
      "default": "2"
    }
  ],
  "commands": [
    {
      "name": "format",
      "title": "Format JSON",
      "mode": "view",
      "entry": "src/Format.tsx",
      "keywords": ["json", "format", "格式化"],
      "triggers": [
        { "type": "text", "match": { "pattern": "^\\s*[\\[{]", "minLength": 2 }, "label": "格式化 JSON" }
      ]
    },
    {
      "name": "format-clipboard",
      "title": "Format Clipboard JSON",
      "mode": "no-view",
      "entry": "src/FormatClipboard.ts",
      "keywords": ["json", "clipboard", "剪贴板"],
      "timeout": "10s"
    }
  ],
  "tools": {
    "format-clipboard": {
      "description": "格式化剪贴板里的 JSON 并写回",
      "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false },
      "outputSchema": { "type": "string" }
    }
  },
  "capabilities": {
    "clipboard": true,
    "tools": true
  }
}
```

`src/FormatClipboard.ts`：

```ts
import { runNoView, ok, fail, readText, copyText } from 'knock-sdk'

void runNoView(async (context) => {
  const text = (await readText()).trim()
  if (!text) return fail('invalid-arguments', '剪贴板里没有文本')
  try {
    const indent = Number(context.preferences.indent ?? 2)
    await copyText(JSON.stringify(JSON.parse(text), null, indent))
    return ok('已格式化并写回剪贴板')
  } catch {
    return fail('invalid-output', '剪贴板里不是合法 JSON')
  }
})
```

`src/Format.tsx`：

```tsx
import { commandContext, copyText, mount, showToast, signal } from 'knock-sdk'
import { Input, Scroll, Text, View } from 'knock-sdk/ui'

const context = commandContext()
const triggered = context.trigger?.type === 'text' ? context.trigger.text : ''
const input = signal(triggered)
const output = signal('')
const error = signal('')

function format() {
  const src = input().trim()
  if (!src) {
    output.set('')
    error.set('')
    return
  }
  try {
    output.set(JSON.stringify(JSON.parse(src), null, Number(context.preferences.indent ?? 2)))
    error.set('')
  } catch (e) {
    output.set('')
    error.set(String(e instanceof Error ? e.message : e))
  }
}

function Format() {
  return (
    <View style={{ flex: 1, backgroundColor: '#ffffff', padding: 16, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ fontSize: 16, fontWeight: 600 }}>Format JSON</Text>
        <View style={{ flex: 1 }} />
        <Text
          onPress={() => {
            if (!output()) return
            void copyText(output()).then(() => showToast('已复制结果'))
          }}
          style={{ fontSize: 12, color: '#ffffff', backgroundColor: '#3b82f6', borderRadius: 6, paddingHorizontal: 10, paddingVertical: 5 }}
        >
          复制结果
        </Text>
      </View>

      <Input
        multiline
        autoFocus
        value={input()}
        onChange={({ value }) => {
          input.set(value)
          format()
        }}
        placeholder="在此粘贴 JSON"
        style={{ height: 160, fontSize: 13, fontFamily: 'Menlo', backgroundColor: '#f5f5f7', borderWidth: 1, borderColor: '#e4e4e8', borderRadius: 8, padding: 10, placeholderColor: '#9a9aa0' }}
      />

      {error() ? <Text style={{ fontSize: 12, color: '#dc2626' }}>{`✗ ${error()}`}</Text> : null}

      <Scroll style={{ flex: 1, backgroundColor: '#f5f5f7', borderRadius: 8, borderWidth: 1, borderColor: '#e4e4e8' }}>
        <View selectable style={{ padding: 10 }}>
          <Text style={{ fontSize: 13, fontFamily: 'Menlo', color: '#1d1d1f' }}>{output() || ' '}</Text>
        </View>
      </Scroll>
    </View>
  )
}

if (input().trim()) format()
mount(Format)
```

## 示例三：选中文本转大写

no-view 命令，读取选中文本并粘贴回去（需要 `selection` 与 `clipboard`）。

`plugin.json`（节选）：

```json
{
  "commands": [
    {
      "name": "uppercase",
      "title": "选中文本转大写",
      "mode": "no-view",
      "entry": "src/Uppercase.ts",
      "keywords": ["uppercase", "大写"],
      "timeout": "10s"
    }
  ],
  "capabilities": {
    "selection": true,
    "clipboard": true
  }
}
```

`src/Uppercase.ts`：

```ts
import { runNoView, ok, fail, getSelectedText, paste } from 'knock-sdk'

void runNoView(async () => {
  try {
    const text = await getSelectedText()
    if (!text.trim()) return fail('not-found', '没有选中的文本')
    await paste(text.toUpperCase())
    return ok(null)
  } catch (error) {
    return fail('not-found', '没有选中的文本，或未授予辅助功能权限')
  }
})
```

## 示例四：菜单栏命令与定时任务

menu-bar 命令返回托盘标题与菜单；schedule 定时刷新。

`plugin.json`（节选）：

```json
{
  "commands": [
    {
      "name": "menu-status",
      "title": "同步状态",
      "mode": "menu-bar",
      "entry": "src/Menu.ts",
      "timeout": "5s",
      "schedule": { "interval": "5m", "concurrency": "drop" }
    }
  ],
  "capabilities": {
    "network": { "hosts": ["api.example.com"] },
    "schedule": true
  }
}
```

`src/Menu.ts`：

```ts
import { runNoView, ok, onEvent, launchCommand } from 'knock-sdk'

void runNoView(async (context) => {
  const action = context.arguments.menuAction
  if (action === 'sync') {
    await syncNow()
  }
  const status = await readStatus()
  return ok({
    title: status.pending > 0 ? `待同步 ${status.pending}` : '已同步',
    menu: [
      { id: 'sync', title: '立即同步' },
      { type: 'separator' },
      { id: 'open', title: '打开列表' },
    ],
  })
})

onEvent('menu', async ({ id }) => {
  if (id === 'sync') await syncNow()
  if (id === 'open') await launchCommand({ command: 'list' })
})
```

## 下一步

- 查看完整字段：[插件清单](/config/plugin-json)
- 界面写法与控件：[UI 组件 knock-sdk/ui](/components/)
- 构建并发布：[构建与发布](/guide/publish)
