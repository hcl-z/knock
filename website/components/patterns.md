# 界面写法

这一页是常见界面的组合示例：搜索 + 列表、详情页、表单、快捷键。组件 API 见 [组件与主题](/components/)、[布局与内容](/components/layout)、[表单控件](/components/form)、[内容与弹层](/components/content)。

## 搜索 + 列表

```tsx
import { copyText, keymap, mount, paste, signal } from 'knock-sdk'
import { Input, List, Text, View } from 'knock-sdk/ui'
import type { ListRef } from 'knock-sdk/ui'

type Entry = { id: string; title: string; text: string }

const query = signal('')
const selected = signal(0)
const entries = signal<Entry[]>([])
let listRef: ListRef | null = null

function filtered(): Entry[] {
  const q = query().trim().toLowerCase()
  return q ? entries().filter((item) => item.title.toLowerCase().includes(q)) : entries()
}

function move(delta: number) {
  const list = filtered()
  if (list.length === 0) return
  const next = (Math.max(0, Math.min(selected(), list.length - 1)) + delta + list.length) % list.length
  selected.set(next)
  listRef?.scrollToIndex({ index: next, animated: true, viewPosition: 0.4 })
}

function current(): Entry | null {
  return filtered()[selected()] ?? null
}

function ClipboardList() {
  keymap.bind('down', () => move(1), { when: 'always' })
  keymap.bind('up', () => move(-1), { when: 'always' })
  keymap.bind(
    'mod+c',
    () => {
      const item = current()
      if (item) void copyText(item.text)
    },
    { when: 'always' },
  )

  return (
    <View style={{ flex: 1 }}>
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
          placeholder="搜索…"
          style={{ flex: 1, backgroundColor: 'transparent' }}
        />
        <Text style={{ fontSize: 12, color: '#9a9aa0' }}>{`${filtered().length} 条`}</Text>
      </View>

      {filtered().length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <Text style={{ fontSize: 14, color: '#6e6e73' }}>没有匹配项</Text>
          <Text style={{ fontSize: 12, color: '#9a9aa0' }}>换个关键词试试</Text>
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
                gap: 12,
                paddingHorizontal: 12,
                paddingVertical: 9,
                borderRadius: 10,
                backgroundColor: selected() === index() ? '#e8f1ff' : 'transparent',
              }}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontSize: 14, numberOfLines: 1, textOverflow: 'ellipsis' }}>{item().title}</Text>
                <Text style={{ fontSize: 12, color: '#9a9aa0', numberOfLines: 1, textOverflow: 'ellipsis' }}>{item().text}</Text>
              </View>
              <Text
                onPress={() => void copyText(item().text)}
                style={{ fontSize: 12, color: '#6e6e73', padding: 6 }}
              >
                复制
              </Text>
            </View>
          )}
        </List>
      )}

      <View style={{ flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#e5e5ea' }}>
        <Text style={{ fontSize: 11, color: '#9a9aa0' }}>↑↓ 选择 · 回车粘贴 · ⌘C 复制</Text>
      </View>
    </View>
  )
}

mount(ClipboardList)
```

要点：

- 选中项用 `signal` 保存，行背景读 `selected() === index()`；键盘移动时调用 `listRef.scrollToIndex`。
- 行内再放可点击按钮（复制、删除）时，内层 `onPress` 不会触发外层行的 `onPress`。
- 列表变化后把 `selected` 收敛到有效范围。

## 详情页与多级页面

没有专门的导航组件：用 `signal` 保存当前页面/选中项，渲染对应内容；返回按钮自己画。`Esc` 由宿主处理，直接关闭命令视图。

```tsx
import { showInFinder, signal } from 'knock-sdk'
import { Button, Markdown, Scroll, Text, View } from 'knock-sdk/ui'

type Item = { id: string; title: string; markdown: string; path: string }

const active = signal<Item | null>(null)

function Detail(props: { item: Item }) {
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#e5e5ea' }}>
        <Button variant="ghost" size="sm" onPress={() => active.set(null)}>返回</Button>
        <Text style={{ fontSize: 13, fontWeight: 600 }}>{props.item.title}</Text>
        <View style={{ flex: 1 }} />
        <Button variant="secondary" size="sm" onPress={() => void showInFinder(props.item.path)}>在文件管理器中显示</Button>
      </View>
      <Scroll style={{ flex: 1 }}>
        <View style={{ padding: 18 }}>
          <Markdown source={props.item.markdown} />
        </View>
      </Scroll>
    </View>
  )
}
```

需要在详情页里直接关闭命令视图时，调用 `closeView()`（见 [反馈与窗口](/api/host#closeview)）。

## 表单

```tsx
import { closeView, copyText, showToast, signal } from 'knock-sdk'
import { Button, Checkbox, Input, Select, Switch, Text, View } from 'knock-sdk/ui'

const name = signal('')
const token = signal('')
const mode = signal('fast')
const enabled = signal(true)
const error = signal('')

function Settings() {
  async function submit() {
    if (!token().trim()) {
      error.set('请填写 Token')
      return
    }
    error.set('')
    await copyText(token())
    showToast('已保存')
    await closeView()
  }

  return (
    <View style={{ flex: 1, padding: 18, gap: 14 }}>
      <View style={{ gap: 6 }}>
        <Text style={{ fontSize: 13, fontWeight: 600 }}>名称</Text>
        <Input value={name()} onChange={({ value }) => name.set(value)} placeholder="例如：默认" />
      </View>

      <View style={{ gap: 6 }}>
        <Text style={{ fontSize: 13, fontWeight: 600 }}>Token</Text>
        <Input
          masked
          value={token()}
          onChange={({ value }) => token.set(value)}
          onSubmit={() => void submit()}
          placeholder="粘贴 Token"
        />
        {error() ? <Text style={{ fontSize: 12, color: '#dc2626' }}>{error()}</Text> : null}
      </View>

      <View style={{ gap: 6 }}>
        <Text style={{ fontSize: 13, fontWeight: 600 }}>模式</Text>
        <Select
          value={mode()}
          onChange={({ value }) => value && mode.set(value)}
          items={[
            { title: '快速', value: 'fast' },
            { title: '完整', value: 'full' },
          ]}
        />
      </View>

      <Checkbox checked={enabled()} onChange={({ checked }) => enabled.set(checked)} label="启用" />
      <Switch checked={enabled()} onChange={({ checked }) => enabled.set(checked)} label="自动同步" />

      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
        <Button variant="secondary" onPress={() => void closeView()}>取消</Button>
        <Button variant="primary" onPress={() => void submit()}>保存</Button>
      </View>
    </View>
  )
}
```

## 快捷键与提示条

```tsx
keymap.bind('mod+p', () => togglePin(current()), { when: 'always' })
keymap.bind('mod+backspace', () => remove(current()), { when: 'always' })
```

- `when: 'always'`：输入框获得焦点时也触发；需要输入框正常输入的字符不要加。
- 底部放一行提示文字：`↑↓ 选择 · 回车粘贴 · ⌘P 置顶 · ⌘⌫ 删除`。
- 宿主自己的操作面板用 `⌘K` 打开，提供命令级动作（打开设置、重载、卸载等）。

## 性能

- 长列表用 `List`，不要用 `View` 直接渲染几百行。
- 大图用 `Image` 的尺寸约束，不要一次解码多张原图。
- 重计算放到异步或缓存里（见 [存储](/api/storage)）；视图运行在 256MB 堆的沙箱里，单次调用有时间预算。
