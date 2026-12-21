import { Clipboard, Image, List, Storage, Text, View, keymap, mount, signal } from 'nsh'
import type { ListRef } from 'nsh'
import { Input } from 'nsh/base'
import { ICONS } from './icons'
import { HISTORY_KEY, loadHistory, saveHistory, sortHistory, type ClipItem } from './store'

const C = {
  text: '#1d1d1f',
  dim: '#6e6e73',
  faint: '#9a9aa0',
  hairline: '#e5e5ea',
  row: '#f2f3f5',
  rowActive: '#e8f1ff',
  accent: '#3b82f6',
  ok: '#059669',
  err: '#dc2626',
}

const items = signal<ClipItem[]>([])
const query = signal('')
const selected = signal(0)
const loaded = signal(false)
const flash = signal('')
let flashTimer: ReturnType<typeof setTimeout> | null = null
let listRef: ListRef | null = null

function notify(text: string) {
  flash.set(text)
  if (flashTimer !== null) clearTimeout(flashTimer)
  flashTimer = setTimeout(() => flash.set(''), 1600)
}

function clampSelection(list: ClipItem[]) {
  if (list.length === 0) {
    selected.set(0)
    return
  }
  selected.set(Math.max(0, Math.min(selected(), list.length - 1)))
}

async function refresh() {
  const list = sortHistory(await loadHistory())
  items.set(list)
  loaded.set(true)
  clampSelection(filtered())
}

function matches(item: ClipItem, text: string): boolean {
  if (!text) return true
  if (item.kind === 'text') return (item.text ?? '').toLowerCase().includes(text)
  return '图片 image 截图 screenshot'.includes(text)
}

function filtered(): ClipItem[] {
  const text = query().trim().toLowerCase()
  return items().filter((item) => matches(item, text))
}

function current(): ClipItem | null {
  const list = filtered()
  if (list.length === 0) return null
  return list[Math.max(0, Math.min(selected(), list.length - 1))] ?? null
}

function previewOf(item: ClipItem): string {
  if (item.kind === 'image') return '图片'
  const text = (item.text ?? '').replace(/\s+/g, ' ').trim()
  return text || '（空文本）'
}

function timeLabel(timestamp: number): string {
  const diff = Date.now() - timestamp
  if (diff < 60000) return '刚刚'
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`
  const date = new Date(timestamp)
  const month = date.getMonth() + 1
  const day = date.getDate()
  const hour = String(date.getHours()).padStart(2, '0')
  const minute = String(date.getMinutes()).padStart(2, '0')
  return `${month}/${day} ${hour}:${minute}`
}

function move(delta: number) {
  const list = filtered()
  if (list.length === 0) return
  const next = (Math.max(0, Math.min(selected(), list.length - 1)) + delta + list.length) % list.length
  selected.set(next)
  listRef?.scrollToIndex({ index: next, animated: true, viewPosition: 0.4 })
}

async function writeClipboard(item: ClipItem) {
  if (item.kind === 'image' && item.image) await Clipboard.writeImage(item.image)
  else await Clipboard.writeText(item.text ?? '')
}

async function copyItem(item: ClipItem) {
  const list = await loadHistory()
  const existing = list.find((entry) => entry.id === item.id)
  const updated: ClipItem = existing ? { ...existing, createdAt: Date.now() } : { ...item, createdAt: Date.now() }
  const next = await saveHistory([updated, ...list.filter((entry) => entry.id !== item.id)])
  items.set(next)
  try {
    await writeClipboard(updated)
    notify('已复制')
  } catch {
    notify('复制失败')
  }
}

async function togglePin(item: ClipItem) {
  const list = await loadHistory()
  const next = await saveHistory(list.map((entry) => (entry.id === item.id ? { ...entry, pinned: !entry.pinned } : entry)))
  items.set(next)
  clampSelection(filtered())
}

async function removeItem(item: ClipItem) {
  const list = await loadHistory()
  const next = await saveHistory(list.filter((entry) => entry.id !== item.id))
  items.set(next)
  clampSelection(filtered())
}

async function clearAll() {
  const next = await saveHistory([])
  items.set(next)
  query.set('')
  selected.set(0)
  notify('已清空')
}

function copyCurrent() {
  const item = current()
  if (item) void copyItem(item)
}

function toggleCurrentPin() {
  const item = current()
  if (item) void togglePin(item)
}

function deleteCurrent() {
  const item = current()
  if (item) void removeItem(item)
}

function ClipCell(item: () => ClipItem, index: () => number) {
  return (
    <View
      onPress={() => {
        selected.set(index())
        void copyItem(item())
      }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 10,
        backgroundColor: selected() === index() ? C.rowActive : 'transparent',
      }}
    >
      <If
        when={item().kind === 'image'}
        else={
          <View style={{ width: 42, height: 42, borderRadius: 8, backgroundColor: C.row, alignItems: 'center', justifyContent: 'center' }}>
            <Image src={ICONS.type} style={{ width: 18, height: 18, tintColor: C.dim }} />
          </View>
        }
      >
        <View style={{ width: 42, height: 42, borderRadius: 8, backgroundColor: C.row, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          <Image src={item().image ?? ''} style={{ width: 42, height: 42, objectFit: 'contain' }} />
        </View>
      </If>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={{ fontSize: 14, color: C.text, numberOfLines: 1, textOverflow: 'ellipsis' }}>{previewOf(item())}</Text>
        <Text style={{ fontSize: 11, color: C.faint }}>
          {`${item().pinned ? '已固定 · ' : ''}${timeLabel(item().createdAt)}`}
        </Text>
      </View>
      <View
        onPress={() => void togglePin(item())}
        style={{ width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }}
      >
        <Image src={ICONS.pin} style={{ width: 16, height: 16, tintColor: item().pinned ? C.accent : C.faint }} />
      </View>
      <View
        onPress={() => void removeItem(item())}
        style={{ width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }}
      >
        <Image src={ICONS.trash} style={{ width: 16, height: 16, tintColor: C.faint }} />
      </View>
    </View>
  )
}

function History() {
  keymap.bind(
    'down',
    () => move(1),
    { when: 'always' },
  )
  keymap.bind(
    'up',
    () => move(-1),
    { when: 'always' },
  )
  keymap.bind('mod+p', () => toggleCurrentPin(), { when: 'always' })
  keymap.bind('mod+backspace', () => deleteCurrent(), { when: 'always' })
  return (
    <View style={{ flex: 1, backgroundColor: '#ffffff', position: 'relative' }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: 10,
          borderBottomWidth: 1,
          borderBottomColor: C.hairline,
        }}
      >
        <Image src={ICONS.search} style={{ width: 16, height: 16, tintColor: C.faint }} />
        <Input
          autoFocus
          value={query()}
          onChange={({ value }) => {
            query.set(value)
            selected.set(0)
          }}
          onSubmit={copyCurrent}
          placeholder="搜索剪贴板历史…"
          style={{ flex: 1, color: C.text, fontSize: 15, backgroundColor: 'transparent', placeholderColor: C.faint, caretColor: C.text }}
        />
        <Text style={{ fontSize: 12, color: C.faint }}>{`${items().length} 条`}</Text>
      </View>

      <View style={{ flex: 1 }}>
        <If
          when={filtered().length > 0}
          else={
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <Image src={ICONS.clipboardList} style={{ width: 32, height: 32, tintColor: C.faint }} />
              <Text style={{ fontSize: 14, color: C.dim }}>{items().length === 0 && loaded() ? '还没有剪贴板记录' : '没有匹配的记录'}</Text>
              <Text style={{ fontSize: 12, color: C.faint }}>
                {items().length === 0 && loaded() ? '复制的文本或图片会自动出现在这里' : '换个关键词试试'}
              </Text>
            </View>
          }
        >
          <List
            ref={(node) => {
              listRef = node
            }}
            each={filtered()}
            keyExtractor={(item) => item.id}
            estimatedItemSize={60}
            style={{ flex: 1 }}
            contentStyle={{ paddingHorizontal: 8, paddingTop: 6, paddingBottom: 10 }}
          >
            {(item, index) => ClipCell(item, index)}
          </List>
        </If>
      </View>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingHorizontal: 16,
          paddingVertical: 10,
          borderTopWidth: 1,
          borderTopColor: C.hairline,
        }}
      >
        <Text style={{ fontSize: 11, color: C.faint }}>↑↓ 选择 · 回车复制 · ⌘P 固定 · ⌘⌫ 删除</Text>
        <View style={{ flex: 1 }} />
        <View
          onPress={() => void clearAll()}
          hoverStyle={{ backgroundColor: '#fee2e2' }}
          style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: C.row }}
        >
          <Text style={{ fontSize: 12, color: C.err }}>清空</Text>
        </View>
      </View>

      {flash() ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 56, alignItems: 'center' }}>
          <View style={{ backgroundColor: '#1d1d1f', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 7 }}>
            <Text style={{ fontSize: 12, color: '#ffffff' }}>{flash()}</Text>
          </View>
        </View>
      ) : null}
    </View>
  )
}

void refresh()
Storage.on('change', (change) => {
  if (!change.key || change.key === HISTORY_KEY) void refresh()
})
mount(History)
