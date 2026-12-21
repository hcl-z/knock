import { commandContext, copyText, getPreferenceValues, keymap, mount, showToast, signal } from 'knock-sdk'
import { Image, Input, List, Text, View, theme } from 'knock-sdk/ui'
import logo from './logo.svg'

const context = commandContext()
const prefs = getPreferenceValues<{ greeting?: string }>()
const query = signal('')
const selected = signal(0)

function filtered(): string[] {
  const text = query().trim().toLowerCase()
  const items = [prefs.greeting || '你好', '打开 knock-sdk/ui', '按回车复制', '按 ↑↓ 选择']
  if (!text) return items
  return items.filter((item) => item.toLowerCase().includes(text))
}

function current(): string {
  const items = filtered()
  return items[Math.max(0, Math.min(selected(), items.length - 1))] ?? ''
}

function move(delta: number) {
  const count = filtered().length
  if (count === 0) return
  selected.set((Math.max(0, Math.min(selected(), count - 1)) + delta + count) % count)
}

async function copyCurrent() {
  const text = current()
  if (!text) return
  await copyText(text)
  await showToast(`已复制：${text}`)
}

function Row(item: () => string, index: () => number) {
  return (
    <View
      onPress={() => {
        selected.set(index())
        void copyCurrent()
      }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: theme.radii.md,
        backgroundColor: selected() === index() ? theme.colors.surface : 'transparent',
      }}
    >
      <Text style={{ fontSize: theme.fontSizes.md }}>{item()}</Text>
    </View>
  )
}

function App() {
  keymap.bind('down', () => move(1), { when: 'always' })
  keymap.bind('up', () => move(-1), { when: 'always' })
  return (
    <View style={{ flex: 1, padding: 16, gap: 12, backgroundColor: theme.colors.background }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Image src={logo} style={{ width: 28, height: 28 }} />
        <Text style={{ fontSize: theme.fontSizes.xl, fontWeight: 700 }}>{context.commandName === 'hello' ? 'Hello' : context.commandName}</Text>
      </View>
      <Input
        autoFocus
        value={query()}
        onChange={({ value }) => {
          query.set(value)
          selected.set(0)
        }}
        onSubmit={() => void copyCurrent()}
        placeholder="搜索示例项…"
      />
      <List
        each={filtered()}
        keyExtractor={(item) => item}
        estimatedItemSize={44}
        style={{ flex: 1 }}
        empty={<Text style={{ color: theme.colors.dim, padding: 12 }}>没有匹配项</Text>}
      >
        {(item, index) => Row(item, index)}
      </List>
      <Text style={{ color: theme.colors.faint, fontSize: theme.fontSizes.sm }}>
        {context.input ? `输入：${typeof context.input === 'string' ? context.input : '上下文'}` : '↑↓ 选择 · 回车复制'}
      </Text>
    </View>
  )
}

mount(App)
