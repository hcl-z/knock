import { mount, signal, Text, View, Scroll, Clipboard } from 'nsh'
import { Input } from 'nsh/base'
import { commandContext } from '../../../lib/plugin-sdk'

const context = commandContext()
const triggeredText = context.trigger?.type === 'text' ? context.trigger.text : ''
const input = signal(String(context.arguments.text ?? '') || triggeredText)
const output = signal('')
const error = signal('')
const indent = signal(Number(context.preferences.indent ?? 2))
const status = signal('')

function run() {
  const src = input().trim()
  status.set('')
  if (!src) {
    output.set('')
    error.set('')
    return
  }
  try {
    output.set(JSON.stringify(JSON.parse(src), null, indent()))
    error.set('')
  } catch (e) {
    output.set('')
    error.set(String(e instanceof Error ? e.message : e))
  }
}

async function pasteInput() {
  try {
    input.set(await Clipboard.readText())
    run()
  } catch (e) {
    status.set(`读取剪贴板失败：${String(e)}`)
  }
}

async function copyOutput() {
  if (!output()) return
  try {
    await Clipboard.writeText(output())
    status.set('已复制结果')
  } catch (e) {
    status.set(`复制失败：${String(e)}`)
  }
}

function compact() {
  const src = input().trim()
  if (!src) return
  try {
    output.set(JSON.stringify(JSON.parse(src)))
    error.set('')
  } catch (e) {
    error.set(String(e instanceof Error ? e.message : e))
  }
}

const C = {
  bg: '#ffffff',
  panel: '#f5f5f7',
  border: '#e4e4e8',
  text: '#1d1d1f',
  dim: '#8a8a90',
  accent: '#3b82f6',
  err: '#dc2626',
  ok: '#059669',
}

function button(label: string, action: () => void, primary = false) {
  return (
    <Text
      onPress={action}
      style={{
        color: primary ? '#ffffff' : C.text,
        fontSize: 12,
        backgroundColor: primary ? C.accent : C.panel,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 6,
      }}
    >
      {label}
    </Text>
  )
}

function Format() {
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, padding: 16, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ color: C.text, fontSize: 16, fontWeight: 600 }}>Format JSON</Text>
        <View style={{ flex: 1 }} />
        {button('粘贴并格式化', () => void pasteInput())}
        {button('清空', () => {
          input.set('')
          output.set('')
          error.set('')
          status.set('')
        })}
        {button(`缩进 ${indent()}`, () => {
          indent.set(indent() === 2 ? 4 : 2)
          run()
        })}
        {button('压缩', compact)}
        {button('复制结果', () => void copyOutput(), true)}
      </View>

      <Input
        multiline
        autoFocus
        value={input()}
        onChange={({ value }) => input.set(value)}
        onKeyPress={({ key }) => {
          if (key === 'Enter') setTimeout(run, 0)
        }}
        placeholder="在此粘贴 JSON，或点「粘贴并格式化」"
        style={{
          height: 160,
          color: C.text,
          fontSize: 13,
          fontFamily: 'Menlo',
          backgroundColor: C.panel,
          borderWidth: 1,
          borderColor: C.border,
          borderRadius: 8,
          padding: 10,
          placeholderColor: C.dim,
        }}
      />
      {error() ? <Text style={{ color: C.err, fontSize: 12 }}>{`✗ ${error()}`}</Text> : null}
      <Scroll style={{ flex: 1, backgroundColor: C.panel, borderRadius: 8, borderWidth: 1, borderColor: C.border }}>
        <View selectable style={{ padding: 10 }}>
          <Text style={{ color: C.text, fontSize: 13, fontFamily: 'Menlo' }}>{output() || ' '}</Text>
        </View>
      </Scroll>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Text style={{ color: C.dim, fontSize: 12 }}>{status()}</Text>
        <View style={{ flex: 1 }} />
        {output() ? (
          <Text style={{ color: C.ok, fontSize: 12 }}>{`${output().split('\n').length} 行，${output().length} 字符`}</Text>
        ) : null}
      </View>
    </View>
  )
}

if (input().trim()) run()

mount(Format)
