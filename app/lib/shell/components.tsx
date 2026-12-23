import { cleanup, Image, Scroll, Text, View, keymap, signal } from 'nsh'
import type { JSX, ViewRef } from 'nsh'
import { Input, Select, Slider } from 'nsh/base'
import { findShortcutConflicts, normalizeShortcut, shortcutKeycaps } from '../plugins/actions'
import { isSecurePreference } from '../plugins/preferences'
import type { LoadedPlugin } from '../plugins/loader'
import type { MarketPlugin } from '../plugins/market'
import { renderIcon, type IconName } from '../icons'
import { resolvePluginIcon } from './plugin-icons'
import { C, glass } from './theme'
import {
  actionsOpen,
  apps,
  hotkeyRecording,
  confirmation,
  dockOpen,
  marketBusy,
  marketNotice,
  marketSelected,
  panelSections,
  pluginCenterSelected,
  resetLauncher,
  plugins,
  running,
  settingsPage,
  showToast,
  toast,
  view,
} from './state'
import { currentRow, runRow } from './commands'
import { acceptConfirm, closeConfirm, launcherDockItems, toggleViewActions } from './actions'
import {
  installMarketPlugin,
  installedVersionOf,
  marketListCurrent,
  openMarket,
  selectedMarketEntry,
  selectedMarketPlan,
} from './market'
import { openPluginCenter, pluginCenterSettings, selectedPlugin } from './plugin-center'
import { closeSettings, openGeneralSettings, saveSettings, settingsScopes } from './settings'
import type { FieldDefinition, PanelEntry } from './types'
import { pickFilePaths, pickFolderPath } from './native-extras'
import { uninstall } from './install'
import { UpdatePill } from './update-pill'
import { resumeHotkeys, suspendHotkeys } from './hotkeys'

export function iconView(name: IconName, size = 16, color?: string) {
  return (
    <View
      style={{
        width: 28,
        height: 28,
        borderRadius: 8,
        backgroundColor: C.card,
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: `0 1px 2px ${C.shadow}`,
      }}
    >
      {renderIcon(name, size, color ?? C.text)}
    </View>
  )
}

export function pluginIcon(plugin: LoadedPlugin | null, icon: string | null | undefined) {
  const spec = resolvePluginIcon(plugin, icon)
  if (spec.kind === 'icon') return iconView(spec.name)
  if (spec.kind === 'image') {
    return (
      <View style={{ width: 28, height: 28, borderRadius: 8, overflow: 'hidden', backgroundColor: C.card }}>
        <Image src={spec.src} style={{ width: 28, height: 28, objectFit: 'cover' }} />
      </View>
    )
  }
  return (
    <View
      style={{
        width: 28,
        height: 28,
        borderRadius: 8,
        backgroundColor: C.card,
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: `0 1px 2px ${C.shadow}`,
      }}
    >
      <Text style={{ color: C.text, fontSize: 14, fontWeight: 600 }}>{spec.text}</Text>
    </View>
  )
}

const GRADIENTS = [
  'linear-gradient(135deg, #38bdf8, #2563eb)',
  'linear-gradient(135deg, #34d399, #0d9488)',
  'linear-gradient(135deg, #fb923c, #e11d48)',
  'linear-gradient(135deg, #a78bfa, #c026d3)',
  'linear-gradient(135deg, #facc15, #f59e0b)',
  'linear-gradient(135deg, #22d3ee, #4f46e5)',
  'linear-gradient(135deg, #f87171, #dc2626)',
  'linear-gradient(135deg, #71717a, #18181b)',
]

export function gradientFor(id: string): string {
  const lower = id.toLowerCase()
  if (lower.includes('clipboard')) return 'linear-gradient(135deg, #38bdf8, #2563eb)'
  if (lower.includes('tinypng')) return 'linear-gradient(135deg, #34d399, #0d9488)'
  if (lower.includes('screen') || lower.includes('colorpick')) return 'linear-gradient(135deg, #fb923c, #e11d48)'
  if (lower.includes('json')) return 'linear-gradient(135deg, #71717a, #18181b)'
  let hash = 0
  for (let index = 0; index < id.length; index += 1) hash = (hash * 31 + id.charCodeAt(index)) | 0
  return GRADIENTS[Math.abs(hash) % GRADIENTS.length]
}

export function PluginIconTile(props: {
  plugin: LoadedPlugin | null
  icon: string | null | undefined
  size: number
  gradient?: boolean
  id?: string
}) {
  const spec = resolvePluginIcon(props.plugin, props.icon)
  const radius = Math.round(props.size * 0.26)
  const base = props.gradient
    ? {
        backgroundImage: gradientFor(props.id ?? props.icon ?? 'plugin'),
        color: '#ffffff',
      }
    : {
        backgroundColor: C.card,
        boxShadow: `0 1px 3px ${C.shadow}`,
      }
  const iconColor = props.gradient ? '#ffffff' : C.text
  return (
    <View
      style={{
        width: props.size,
        height: props.size,
        borderRadius: radius,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        overflow: 'hidden',
        ...base,
      }}
    >
      <If
        when={spec.kind === 'image'}
        else={
          <If
            when={spec.kind === 'icon'}
            else={
              <Text style={{ color: iconColor, fontSize: Math.round(props.size * 0.52), fontWeight: 600 }}>
                {spec.kind === 'glyph' ? spec.text : '?'}
              </Text>
            }
          >
            {renderIcon(spec.kind === 'icon' ? spec.name : 'puzzle', Math.round(props.size * 0.52), iconColor, 1.8)}
          </If>
        }
      >
        <Image
          src={spec.kind === 'image' ? spec.src : ''}
          style={{ width: props.size, height: props.size, objectFit: 'cover' }}
        />
      </If>
    </View>
  )
}

export function MarketIconTile(props: { entry: MarketPlugin; size: number }) {
  return <PluginIconTile plugin={null} icon={props.entry.icon ?? null} size={props.size} gradient id={props.entry.id} />
}

export function keycap(key: string, small?: boolean) {
  const height = small ? 20 : 22
  return (
    <View
      style={{
        height,
        minWidth: height,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: C.hairline,
        backgroundColor: C.card,
        paddingHorizontal: small ? 4 : 5,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: C.dim, fontSize: small ? 10 : 11, lineHeight: small ? 12 : 13 }}>{key}</Text>
    </View>
  )
}

export function Keys(props: { keys: string[]; small?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Each of={props.keys} key={(key, index) => `${index}:${key}`}>
        {(key) => keycap(key(), props.small)}
      </Each>
    </View>
  )
}

export function Toggle(props: { checked: () => boolean; onChange: (value: boolean) => void; label?: string }) {
  const height = 22
  const knob = 18
  return (
    <View
      role="switch"
      accessibilityLabel={props.label}
      accessibilityState={{ checked: props.checked() }}
      onPress={() => props.onChange(!props.checked())}
      activeStyle={{ scale: 0.96 }}
      style={{
        width: 38,
        height,
        borderRadius: height / 2,
        flexShrink: 0,
        backgroundColor: props.checked() ? C.accent : C.switchOff,
        transitionProperty: 'background-color',
        transitionDuration: 160,
      }}
    >
      <View
        style={{
          position: 'absolute',
          top: 2,
          left: 2,
          width: knob,
          height: knob,
          borderRadius: knob / 2,
          backgroundColor: '#ffffff',
          boxShadow: '0 1px 3px #00000040',
          translate: props.checked() ? [16, 0] : [0, 0],
          transitionProperty: 'transform',
          transitionDuration: 160,
          transitionTimingFunction: 'ease-out',
        }}
      />
    </View>
  )
}

export function SliderControl(props: {
  value: () => number
  min: number
  max: number
  step?: number
  label?: string
  onChange: (value: number) => void
  onChangeEnd?: (value: number) => void
}) {
  const rail = 4
  const knob = 20
  return (
    <Slider
      value={props.value()}
      min={props.min}
      max={props.max}
      step={props.step ?? 1}
      accessibilityLabel={props.label}
      onChange={({ value }) => props.onChange(value as number)}
      onChangeEnd={({ value }) => props.onChangeEnd?.(value as number)}
      style={{ flex: 1, minWidth: 0, height: 24, justifyContent: 'center' }}
      trackStyle={{ flex: 1, height: 24, justifyContent: 'center' }}
      indicatorStyle={{ height: rail, borderRadius: rail / 2, backgroundColor: C.sliderTrack }}
      rangeStyle={{ height: rail, borderRadius: rail / 2, backgroundColor: C.sliderFill }}
      thumbStyle={{
        width: knob,
        height: knob,
        borderRadius: knob / 2,
        backgroundColor: C.sliderKnob,
        boxShadow: C.sliderKnobShadow,
      }}
    />
  )
}

export function Segmented<T extends string>(props: {
  value: () => T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: 10,
        backgroundColor: C.hover,
        padding: 2,
        gap: 2,
        flexShrink: 0,
      }}
    >
      <Each of={props.options} key={(option) => option.value}>
        {(option) => (
          <View
            role="button"
            accessibilityState={{ selected: props.value() === option().value }}
            onPress={() => props.onChange(option().value)}
            hoverStyle={props.value() === option().value ? undefined : { backgroundColor: C.hover }}
            style={{
              height: 26,
              paddingHorizontal: 12,
              borderRadius: 8,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: props.value() === option().value ? C.card : 'transparent',
              boxShadow: props.value() === option().value ? `0 1px 3px ${C.shadow}` : undefined,
            }}
          >
            <Text
              style={{
                color: props.value() === option().value ? C.text : C.dim,
                fontSize: 13,
                fontWeight: 500,
              }}
            >
              {option().label}
            </Text>
          </View>
        )}
      </Each>
    </View>
  )
}

function modifierLabels(e: { modifiers: { control: boolean; alt: boolean; shift: boolean; platform: boolean } }): string[] {
  const labels: string[] = []
  if (e.modifiers.control) labels.push('⌃')
  if (e.modifiers.alt) labels.push('⌥')
  if (e.modifiers.shift) labels.push('⇧')
  if (e.modifiers.platform) labels.push('⌘')
  return labels
}

function keyLabelOf(e: { key: string; code: string }): string | null {
  const map: Record<string, string> = {
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    Enter: '↵',
    Tab: '⇥',
    Comma: ',',
    Period: '.',
    Slash: '/',
    Semicolon: ';',
    Quote: "'",
    Minus: '-',
    Equal: '=',
  }
  if (e.code === 'Space') return 'Space'
  if (/^Key[A-Z]$/.test(e.code)) return e.code.slice(3)
  if (/^Digit\d$/.test(e.code)) return e.code.slice(5)
  if (/^F\d{1,2}$/.test(e.code)) return e.code
  if (map[e.code]) return map[e.code]
  if (e.key.length === 1) return e.key.toUpperCase()
  return null
}

let activeHotkeyStop: (() => void) | null = null

export function cancelHotkeyRecording() {
  activeHotkeyStop?.()
}

export function HotkeyRecorder(props: {
  value: () => string[]
  onChange: (keys: string[]) => void
  validate?: (keys: string[]) => string | null
  error?: () => string
  placeholder?: string
  testID?: string
}) {
  const recording = signal(false)
  const mods = signal<string[]>([])
  const inputError = signal('')
  let node: ViewRef | null = null
  let errorTimer: ReturnType<typeof setTimeout> | null = null

  const clearErrorTimer = () => {
    if (errorTimer !== null) {
      clearTimeout(errorTimer)
      errorTimer = null
    }
  }

  const flashError = (message: string) => {
    clearErrorTimer()
    inputError.set(message)
    errorTimer = setTimeout(() => {
      errorTimer = null
      inputError.set('')
    }, 1500)
  }

  const stop = () => {
    const wasRecording = recording()
    clearErrorTimer()
    inputError.set('')
    recording.set(false)
    mods.set([])
    node?.blur()
    if (activeHotkeyStop === stop) activeHotkeyStop = null
    if (wasRecording) {
      hotkeyRecording.set(false)
      resumeHotkeys()
    }
  }

  const start = () => {
    clearErrorTimer()
    inputError.set('')
    mods.set([])
    recording.set(true)
    activeHotkeyStop = stop
    hotkeyRecording.set(true)
    suspendHotkeys()
    node?.focus()
  }

  cleanup(() => {
    clearErrorTimer()
    if (activeHotkeyStop === stop) activeHotkeyStop = null
    if (recording()) stop()
  })

  const errorText = () => inputError() || (recording() ? '' : (props.error?.() ?? ''))
  const errorColor = () =>
    inputError().includes('已被') || inputError().includes('冲突') ? C.warn : C.err

  return (
    <View style={{ alignItems: 'flex-end', gap: 4 }}>
      <View
        testID={props.testID}
        ref={(value) => {
          node = value
        }}
        focusable
        captureKeys="all"
        role="button"
        accessibilityLabel={props.value().length > 0 ? props.value().join(' ') : (props.placeholder ?? '录制快捷键')}
        onFocusOut={stop}
        onKeyDown={(event) => {
          if (!recording()) return
          if (event.key === 'Escape') {
            stop()
            return
          }
          const held = modifierLabels(event)
          if ((event.key === 'Backspace' || event.key === 'Delete') && held.length === 0) {
            props.onChange([])
            stop()
            return
          }
          mods.set(held)
          const key = keyLabelOf(event)
          if (!key) return
          if (held.length === 0 && !/^F\d/.test(key)) return
          const candidate = [...held, key]
          const message = props.validate?.(candidate) ?? null
          if (message) {
            flashError(message)
            return
          }
          clearErrorTimer()
          inputError.set('')
          props.onChange(candidate)
          stop()
        }}
        onKeyUp={(event) => {
          if (recording()) mods.set(modifierLabels(event))
        }}
        onPress={() => {
          if (recording()) stop()
          else start()
        }}
        hoverStyle={recording() ? undefined : { backgroundColor: C.hover }}
        style={{
          minHeight: 32,
          minWidth: 116,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 4,
          paddingHorizontal: 8,
          paddingVertical: 4,
          borderRadius: 8,
          borderWidth: 1,
          borderColor: inputError() ? errorColor() : recording() ? C.accent : C.hairline,
          backgroundColor: recording() ? C.accentSoft : C.card,
          flexShrink: 0,
        }}
      >
        <If
          when={recording()}
          else={
            <If
              when={props.value().length > 0}
              else={
                <Text style={{ color: C.faint, fontSize: 13 }}>{props.placeholder ?? '录制快捷键'}</Text>
              }
            >
              <Each of={props.value()} key={(key, index) => `${index}:${key}`}>
                {(key) => keycap(key())}
              </Each>
            </If>
          }
        >
          <If
            when={mods().length > 0}
            else={<Text style={{ color: C.accent, fontSize: 12.5 }}>按下新的快捷键…</Text>}
          >
            <Each of={mods()} key={(key, index) => `${index}:${key}`}>
              {(key) => keycap(key())}
            </Each>
          </If>
        </If>
      </View>
      <If when={errorText() !== ''}>
        <Text style={{ color: errorColor(), fontSize: 11 }}>{errorText()}</Text>
      </If>
    </View>
  )
}

export function SelectControl<T extends string>(props: {
  value: () => T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  width?: number
}) {
  const label = () => props.options.find((option) => option.value === props.value())?.label ?? ''
  return (
    <Select
      value={props.value() as string}
      items={props.options.map((option) => ({ value: option.value as string, title: option.label }))}
      onChange={({ value }) => props.onChange(value as T)}
      trigger={
        <View
          style={{
            minWidth: props.width ?? 104,
            height: 32,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            paddingHorizontal: 10,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: C.hairline,
            backgroundColor: C.card,
          }}
        >
          <Text style={{ color: C.text, fontSize: 13 }}>{label()}</Text>
          {renderIcon('chevron-down', 12, C.faint, 1.8)}
        </View>
      }
      popupStyle={{
        backgroundColor: C.glassSurface,
        borderRadius: 12,
        padding: 4,
        borderWidth: 1,
        borderColor: C.glassEdge,
        boxShadow: `0 8px 24px ${C.shadow}`,
        ...glass('regular'),
      }}
      itemClass="px-3 py-2 rounded-md"
    />
  )
}

export function BackButton(props: { onPress: () => void }) {
  return (
    <View
      role="button"
      onPress={props.onPress}
      hoverStyle={{ backgroundColor: C.card }}
      activeStyle={{ scale: 0.95 }}
      accessibilityLabel="返回 Esc"
      style={{
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        borderWidth: 1,
        borderColor: C.hairline,
        backgroundColor: C.card,
        boxShadow: `0 1px 3px ${C.shadow}`,
      }}
    >
      {renderIcon('chevron-left', 18, C.text, 2)}
    </View>
  )
}

export function PageHeader(props: {
  title: string
  crumb?: string
  onBack?: () => void
  right?: JSX.Element | null
  meta?: string
}) {
  return (
    <View style={{ height: 72, flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20 }}>
      <If when={props.onBack !== undefined}>
        <BackButton onPress={props.onBack ?? (() => {})} />
      </If>
      <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
        <If when={Boolean(props.crumb)}>
          <Text style={{ color: C.faint, fontSize: 15, flexShrink: 0 }}>{`${props.crumb ?? ''} /`}</Text>
        </If>
        <Text
          style={{
            flexShrink: 1,
            minWidth: 0,
            color: C.text,
            fontSize: 20,
            fontWeight: 600,
            letterSpacing: -0.2,
            numberOfLines: 1,
            textOverflow: 'ellipsis',
          }}
        >
          {props.title}
        </Text>
      </View>
      <If when={props.meta !== undefined}>
        <Text style={{ color: C.faint, fontSize: 12, flexShrink: 0 }}>{props.meta ?? ''}</Text>
      </If>
      {props.right ?? null}
    </View>
  )
}

export function SearchField(props: {
  value: () => string
  onChange: (value: string) => void
  placeholder: string
  grow?: boolean
}) {
  return (
    <View
      style={{
        height: 40,
        ...(props.grow ? { flex: 1, minWidth: 0 } : { width: 280, flexShrink: 1, maxWidth: '100%' }),
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 14,
        borderRadius: 12,
        backgroundColor: C.hover,
      }}
    >
      {renderIcon('search', 17, C.faint, 1.9)}
      <Input
        autoFocus
        value={props.value()}
        onChange={({ value }) => props.onChange(value)}
        placeholder={props.placeholder}
        style={{
          flex: 1,
          minWidth: 0,
          color: C.text,
          fontSize: 15,
          backgroundColor: 'transparent',
          placeholderColor: C.faint,
          caretColor: C.text,
        }}
      />
      <If when={props.value() !== ''}>
        {keycap('esc', true)}
      </If>
    </View>
  )
}

type FooterPrimary = { label: string; keys?: string[]; run: () => void }

function footerPrimary(): FooterPrimary | null {
  if (running()) return null
  const currentView = view()
  if (currentView === 'launcher') {
    const row = currentRow()
    if (!row) return null
    return { label: '运行命令', keys: ['↵'], run: () => runRow(row) }
  }
  if (currentView === 'market') {
    if (marketSelected()) {
      const entry = selectedMarketEntry()
      if (!entry) return null
      const busy = marketBusy() === entry.id
      const installed = installedVersionOf(entry.id)
      const plan = selectedMarketPlan()
      if (installed) {
        if (plan?.ok && plan.action === 'update') {
          return { label: busy ? '处理中…' : '更新', keys: ['↵'], run: () => { if (!busy) void installMarketPlugin(entry) } }
        }
        return {
          label: '卸载插件',
          keys: ['↵'],
          run: () =>
            confirmation.set({
              title: '卸载插件',
              message: `确定卸载「${entry.title}」？它的命令、设置和偏好都会移除。`,
              confirmLabel: '卸载',
              onConfirm: () => {
                const plugin = plugins().find((item) => item.package.manifest.id === entry.id)
                if (plugin) void uninstall({ plugin })
              },
            }),
        }
      }
      if (!plan || !plan.ok) return null
      return {
        label: busy ? '处理中…' : '获取插件',
        keys: ['↵'],
        run: () => {
          if (!busy) void installMarketPlugin(entry)
        },
      }
    }
    const current = marketListCurrent()
    if (!current) return null
    return {
      label: '查看详情',
      keys: ['↵'],
      run: () => {
        marketNotice.set('')
        marketSelected.set(current.id)
      },
    }
  }
  if (currentView === 'plugins') {
    const plugin = selectedPlugin()
    if (plugin && settingsScopes(plugin).length > 0) {
      return { label: '打开设置', run: pluginCenterSettings }
    }
    return null
  }
  if (currentView === 'settings') {
    const page = settingsPage()
    if (page) return { label: '保存', run: () => void saveSettings() }
    return { label: '完成', keys: ['esc'], run: closeSettings }
  }
  return null
}

function hasPrimary(): boolean {
  return footerPrimary() !== null
}

function primaryLabel(): string {
  return footerPrimary()?.label ?? ''
}

function primaryKeys(): string[] {
  return footerPrimary()?.keys ?? []
}

function runPrimary() {
  footerPrimary()?.run()
}

function footerLeftLabel(): string {
  return dockOpen() ? '收起菜单' : '展开菜单'
}

function footerLeftPress() {
  actionsOpen.set(false)
  dockOpen.set(!dockOpen())
}

export function FooterBar() {
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 100, pointerEvents: 'box-none', zIndex: 40 }}>
      <View
        style={{
          position: 'absolute',
          left: 12,
          right: 12,
          bottom: 12,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
        }}
      >
        <View
          testID="footer-left"
          onPress={footerLeftPress}
          hoverStyle={{ backgroundColor: C.card }}
          activeStyle={{ scale: 0.95 }}
          accessibilityLabel={footerLeftLabel()}
          role="button"
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            borderWidth: 1,
            borderColor: C.glassEdge,
            backgroundColor: C.glassSurface,
            boxShadow: `0 6px 24px ${C.shadow}`,
            ...glass('regular'),
            pointerEvents: 'auto',
          }}
        >
          {renderIcon('menu', 19, C.text, 2)}
        </View>
        <UpdatePill />
        <View
          style={{
            height: 44,
            flexShrink: 0,
            flexDirection: 'row',
            alignItems: 'center',
            borderRadius: 22,
            borderWidth: 1,
            borderColor: C.glassEdge,
            backgroundColor: C.glassSurface,
            boxShadow: `0 6px 24px ${C.shadow}`,
            ...glass('regular'),
            paddingHorizontal: 4,
            pointerEvents: 'auto',
          }}
        >
          <If when={hasPrimary()}>
            <View
              role="button"
              accessibilityLabel={primaryLabel()}
              onPress={runPrimary}
              hoverStyle={{ backgroundColor: C.hover }}
              activeStyle={{ scale: 0.96 }}
              style={{
                height: 36,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                paddingHorizontal: 12,
                borderRadius: 18,
              }}
            >
              <Text style={{ color: C.text, fontSize: 14, fontWeight: 500 }}>{primaryLabel()}</Text>
              <Each of={primaryKeys()} key={(key) => key}>
                {(key) => keycap(key())}
              </Each>
            </View>
            <View style={{ width: 1, height: 16, backgroundColor: C.hairline }} />
          </If>
          <View
            role="button"
            accessibilityLabel="操作"
            onPress={() => toggleViewActions()}
            hoverStyle={{ backgroundColor: C.hover }}
            activeStyle={{ scale: 0.96 }}
            style={{
              height: 36,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              paddingHorizontal: 12,
              borderRadius: 18,
              backgroundColor: actionsOpen() ? C.hover : 'transparent',
            }}
          >
            <Text style={{ color: C.text, fontSize: 14, fontWeight: 500 }}>操作</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              {keycap('⌘')}
              {keycap('K')}
            </View>
          </View>
        </View>
      </View>
    </View>
  )
}

export function Footer() {
  return null
}

export function MenuButton() {
  return (
    <View
      onPress={() => {
        actionsOpen.set(false)
        dockOpen.set(!dockOpen())
      }}
      activeStyle={{ scale: 0.95 }}
      accessibilityLabel={dockOpen() ? '收起菜单' : '展开菜单'}
      role="button"
      accessibilityState={{ expanded: dockOpen() }}
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        borderWidth: 1,
        borderColor: C.glassEdge,
        backgroundColor: C.glassSurface,
        boxShadow: `0 6px 24px ${C.shadow}`,
        ...glass('regular'),
      }}
    >
      {renderIcon('menu', 19, C.text, 2)}
    </View>
  )
}

type NavItem = { id: string; title: string; keys?: string[]; icon: IconName; danger?: boolean; run: () => void }

function navigationItems(): NavItem[] {
  return [
    { id: 'launcher', title: '搜索与命令', keys: ['⌘', '1'], icon: 'search', run: () => resetLauncher() },
    { id: 'market', title: '插件市场', keys: ['⌘', '2'], icon: 'store', run: openMarket },
    { id: 'plugins', title: '插件管理', keys: ['⌘', '3'], icon: 'puzzle', run: openPluginCenter },
    { id: 'settings', title: '设置', keys: ['⌘', ','], icon: 'settings', run: openGeneralSettings },
  ]
}

function MenuPanel(props: {
  title: string
  side: 'left' | 'right'
  items: NavItem[]
  index: () => number
  onIndex: (value: number) => void
  onClose: () => void
}) {
  const current = () => Math.min(props.index(), Math.max(props.items.length - 1, 0))
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 30 }}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} onPress={props.onClose} />
      <View
        onPress={() => {}}
        style={{
          position: 'absolute',
          bottom: 66,
          ...(props.side === 'left' ? { left: 12 } : { right: 12 }),
          width: 300,
          backgroundColor: C.glassSurface,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: C.glassEdge,
          paddingHorizontal: 6,
          paddingTop: 4,
          paddingBottom: 4,
          overflow: 'hidden',
          boxShadow: `0 20px 50px ${C.shadow}`,
          ...glass('regular'),
        }}
      >
        <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 4 }}>
          <Text style={{ color: C.dim, fontSize: 12, fontWeight: 600 }}>{props.title}</Text>
        </View>
        <Scroll scrollbar={false} style={{ maxHeight: 252 }}>
          <View style={{ gap: 2 }}>
            <Each of={props.items} key={(item) => item.id}>
              {(item, position) => (
                <View
                  role="button"
                  accessibilityLabel={item().keys ? `${item().title} ${item().keys!.join(' ')}` : item().title}
                  onPress={() => {
                    props.onClose()
                    item().run()
                  }}
                  onMouseMove={() => {
                    if (props.index() !== position()) props.onIndex(position())
                  }}
                  hoverStyle={{ backgroundColor: C.hover }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                    height: 36,
                    paddingHorizontal: 10,
                    borderRadius: 10,
                    backgroundColor: current() === position() ? C.hover : 'transparent',
                  }}
                >
                  {renderIcon(item().icon, 16, item().danger ? C.err : C.dim, 1.8)}
                  <Text style={{ flex: 1, color: item().danger ? C.err : C.text, fontSize: 14 }}>{item().title}</Text>
                  <If when={(item().keys?.length ?? 0) > 0}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <Each of={item().keys ?? []} key={(key, keyIndex) => `${keyIndex}:${key}`}>
                        {(key) => keycap(key(), true)}
                      </Each>
                    </View>
                  </If>
                </View>
              )}
            </Each>
          </View>
        </Scroll>
      </View>
    </View>
  )
}

export function NavigationMenu() {
  const index = signal(0)
  const items = navigationItems()
  keymap.bind('down', () => {
    if (!dockOpen()) return
    index.set((Math.min(index(), items.length - 1) + 1) % items.length)
  }, { when: 'always' })
  keymap.bind('up', () => {
    if (!dockOpen()) return
    index.set((Math.min(index(), items.length - 1) - 1 + items.length) % items.length)
  }, { when: 'always' })
  keymap.bind('enter', () => {
    if (!dockOpen()) return
    const item = items[Math.min(index(), Math.max(items.length - 1, 0))]
    if (!item) return
    dockOpen.set(false)
    item.run()
  })
  return (
    <MenuPanel
      title="导航"
      side="left"
      items={items}
      index={index}
      onIndex={(value) => index.set(value)}
      onClose={() => dockOpen.set(false)}
    />
  )
}

export const SHORTCUT_CONFLICT_LABELS: Record<string, string> = {
  invalid: '快捷键无效',
  reserved: '快捷键冲突',
  duplicate: '快捷键重复',
}

export function ActionsPanel() {
  const sections = panelSections()
  const entries = sections.flatMap((section) => section.entries)
  const conflicts = findShortcutConflicts(entries)
  const conflictFor = new Map<PanelEntry, string>()
  for (const conflict of conflicts) {
    const entry = entries[conflict.index]
    if (entry) conflictFor.set(entry, SHORTCUT_CONFLICT_LABELS[conflict.reason] ?? '快捷键冲突')
  }
  entries.forEach((entry) => {
    if (!entry.shortcut || conflictFor.has(entry)) return
    const keystroke = normalizeShortcut(entry.shortcut)
    if (!keystroke) return
    keymap.bind(
      keystroke,
      () => {
        actionsOpen.set(false)
        entry.run()
      },
      { when: 'always' },
    )
  })
  const index = signal(0)
  const current = () => Math.min(index(), Math.max(entries.length - 1, 0))
  const run = (entry: PanelEntry) => {
    actionsOpen.set(false)
    entry.run()
  }
  keymap.bind('down', () => {
    if (!actionsOpen()) return
    index.set((Math.min(index(), entries.length - 1) + 1) % entries.length)
  }, { when: 'always' })
  keymap.bind('up', () => {
    if (!actionsOpen()) return
    index.set((Math.min(index(), entries.length - 1) - 1 + entries.length) % entries.length)
  }, { when: 'always' })
  keymap.bind('enter', () => {
    if (!actionsOpen()) return
    const item = entries[current()]
    if (item) run(item)
  })
  return (
    <MenuPanel
      title="操作"
      side="right"
      items={entries.map((entry, position) => ({
        id: `${position}:${entry.title}`,
        title: entry.title,
        keys: entry.keys ?? (entry.shortcut ? shortcutKeycaps(entry.shortcut) : undefined),
        icon: entry.icon ?? 'play',
        danger: entry.danger,
        run: () => run(entry),
      }))}
      index={index}
      onIndex={(value) => index.set(value)}
      onClose={() => actionsOpen.set(false)}
    />
  )
}

export function ConfirmDialog() {
  const dialog = confirmation()
  if (!dialog) return null
  return (
    <View
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#00000040',
        zIndex: 60,
      }}
    >
      <View
        style={{
          width: 380,
          backgroundColor: C.glassSurface,
          borderRadius: 18,
          borderWidth: 1,
          borderColor: C.glassEdge,
          padding: 20,
          gap: 12,
          boxShadow: `0 20px 50px ${C.shadow}`,
          ...glass('regular'),
        }}
      >
        <Text style={{ color: C.text, fontSize: 15, fontWeight: 600 }}>{dialog.title}</Text>
        <Text style={{ color: C.dim, fontSize: 13, lineHeight: 19 }}>{dialog.message}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
          <ActionButton label="取消" onPress={closeConfirm} />
          <ActionButton label={dialog.confirmLabel} primary onPress={acceptConfirm} />
        </View>
      </View>
    </View>
  )
}

export function DevLabel() {
  return (
    <Text style={{ color: C.dev, fontSize: 11, fontWeight: 600, flexShrink: 0 }}>开发中</Text>
  )
}

export function DevDot() {
  return (
    <View
      style={{
        position: 'absolute',
        top: -2,
        right: -2,
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: C.dev,
        borderWidth: 2,
        borderColor: C.card,
      }}
    />
  )
}

export function Toast() {
  const value = toast()
  if (!value) return null
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, bottom: 88, alignItems: 'center', pointerEvents: 'none' }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          backgroundColor: value.tone === 'err' ? C.toastErr : C.toast,
          borderRadius: 999,
          paddingLeft: 10,
          paddingRight: 15,
          paddingVertical: 8,
          boxShadow: `0 8px 24px ${C.shadow}`,
          ...glass('regular'),
        }}
      >
        <View
          style={{
            width: 16,
            height: 16,
            borderRadius: 8,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: value.tone === 'err' ? C.onToastErr + '30' : C.ok,
          }}
        >
          {renderIcon(value.tone === 'err' ? 'x' : 'check', 11, value.tone === 'err' ? C.onToastErr : C.onAccent, 3)}
        </View>
        <Text style={{ color: C.onToast, fontSize: 13 }}>{value.text}</Text>
      </View>
    </View>
  )
}

export function FieldControl(props: {
  definition: FieldDefinition
  value: () => string | boolean
  onChange: (value: string | boolean) => void
  autoFocus?: boolean
  onSubmit?: () => void
}) {
  const definition = props.definition
  const label = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Text style={{ color: C.text, fontSize: 14, fontWeight: 500 }}>{definition.title}</Text>
      {definition.required ? <Text style={{ color: C.err, fontSize: 11 }}>必填</Text> : null}
      {isSecurePreference(definition) ? <Text style={{ color: C.faint, fontSize: 11 }}>安全存储</Text> : null}
    </View>
  )
  const description = definition.description ? (
    <Text style={{ color: C.dim, fontSize: 12.5, lineHeight: 17 }}>{definition.description}</Text>
  ) : null
  if (definition.type === 'checkbox') {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 4 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          {label}
          {description}
        </View>
        <Toggle
          label={definition.title}
          checked={() => props.value() === true}
          onChange={(value) => props.onChange(value)}
        />
      </View>
    )
  }
  if (definition.type === 'dropdown') {
    const options = definition.data ?? []
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          {label}
          {description}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 6, flexShrink: 0 }}>
          <Each of={options} key={(item) => item.value}>
            {(item) => (
              <View
                onPress={() => props.onChange(item().value)}
                style={{
                  paddingHorizontal: 11,
                  paddingVertical: 5,
                  borderRadius: 8,
                  backgroundColor: props.value() === item().value ? C.accent : C.card,
                }}
              >
                <Text style={{ color: props.value() === item().value ? C.onAccent : C.text, fontSize: 13 }}>
                  {item().title}
                </Text>
              </View>
            )}
          </Each>
        </View>
      </View>
    )
  }
  if (definition.type === 'appPicker') {
    const currentValue = () => String(props.value() ?? '')
    const items = () => apps().slice(0, 200).map((app) => ({ value: app.path, title: app.name }))
    const currentTitle = () => {
      const current = currentValue()
      const found = apps().find((app) => app.path === current)
      return found?.name ?? (current || '选择应用…')
    }
    return (
      <View style={{ gap: 6 }}>
        {label}
        {description}
        <Select
          value={currentValue() || null}
          items={items()}
          onChange={({ value }) => props.onChange(value ?? '')}
          trigger={
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                paddingHorizontal: 11,
                paddingVertical: 8,
                borderRadius: 10,
                backgroundColor: C.field,
              }}
            >
              <Text style={{ color: C.text, fontSize: 14 }}>{currentTitle()}</Text>
              <Text style={{ color: C.dim, fontSize: 12 }}>▾</Text>
            </View>
          }
          popupStyle={{
            backgroundColor: C.glassSurface,
            borderRadius: 12,
            padding: 4,
            borderWidth: 1,
            borderColor: C.glassEdge,
            boxShadow: `0 8px 24px ${C.shadow}`,
            ...glass('regular'),
          }}
          itemClass="px-3 py-2 rounded-md"
        />
      </View>
    )
  }
  const pickPath = async () => {
    try {
      const path = definition.type === 'directory' ? await pickFolderPath() : ((await pickFilePaths({ multiple: false }))[0] ?? null)
      if (path) props.onChange(path)
    } catch (error) {
      showToast(error instanceof Error ? error.message : String(error), 'err')
    }
  }
  const pickable = definition.type === 'file' || definition.type === 'directory'
  return (
    <View style={{ gap: 6 }}>
      {label}
      {description}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Input
          autoFocus={props.autoFocus}
          masked={definition.type === 'password'}
          value={String(props.value() ?? '')}
          onChange={({ value }) => props.onChange(value)}
          onSubmit={() => props.onSubmit?.()}
          placeholder={
            definition.placeholder ?? (definition.type === 'file' ? '文件路径' : definition.type === 'directory' ? '目录路径' : '')
          }
          style={{
            flex: 1,
            color: C.text,
            fontSize: 14,
            backgroundColor: C.field,
            borderRadius: 10,
            paddingHorizontal: 11,
            paddingVertical: 8,
            placeholderColor: C.faint,
            caretColor: C.text,
          }}
        />
        <If when={pickable}>
          <View
            onPress={() => void pickPath()}
            style={{ paddingHorizontal: 11, paddingVertical: 8, borderRadius: 10, backgroundColor: C.field }}
          >
            <Text style={{ color: C.text, fontSize: 13 }}>选择…</Text>
          </View>
        </If>
      </View>
    </View>
  )
}

export function ViewHeader(props: { title: string; meta: string; onBack: () => void }) {
  return <PageHeader title={props.title} meta={props.meta} onBack={props.onBack} />
}

export function ActionButton(props: { label: string; primary?: boolean; danger?: boolean; onPress: () => void }) {
  return (
    <View
      onPress={props.onPress}
      hoverStyle={{ opacity: 0.78 }}
      activeStyle={{ scale: 0.97 }}
      accessibilityLabel={props.label}
      role="button"
      style={{
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 10,
        backgroundColor: props.primary ? C.accent : props.danger ? C.errSoft : C.field,
      }}
    >
      <Text
        style={{
          color: props.primary ? C.onAccent : props.danger ? C.err : C.text,
          fontSize: 13,
          fontWeight: props.primary ? 600 : 500,
        }}
      >
        {props.label}
      </Text>
    </View>
  )
}
