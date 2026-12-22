import { Image, Scroll, Text, View, keymap } from 'nsh'
import { Input, Select } from 'nsh/base'
import { findShortcutConflicts, formatShortcut, normalizeShortcut } from '../plugins/actions'
import { isSecurePreference } from '../plugins/preferences'
import type { LoadedPlugin } from '../plugins/loader'
import { renderIcon, type IconName } from '../icons'
import { resolvePluginIcon } from './plugin-icons'
import { C, UC } from './theme'
import { actionsOpen, apps, confirmation, dockOpen, panelSections, showToast, toast } from './state'
import { currentRow } from './commands'
import { acceptConfirm, closeConfirm, launcherDockItems } from './actions'
import type { FieldDefinition, PanelEntry } from './types'
import { pickFilePaths, pickFolderPath } from './native-extras'

export function iconView(name: IconName, size = 16, color?: string) {
  return (
    <View
      style={{
        width: 28,
        height: 28,
        borderRadius: 7,
        backgroundColor: C.field,
        alignItems: 'center',
        justifyContent: 'center',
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
      <View style={{ width: 28, height: 28, borderRadius: 7, overflow: 'hidden', backgroundColor: C.field }}>
        <Image src={spec.src} style={{ width: 28, height: 28, objectFit: 'cover' }} />
      </View>
    )
  }
  return (
    <View
      style={{
        width: 28,
        height: 28,
        borderRadius: 7,
        backgroundColor: C.field,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: C.text, fontSize: 14, fontWeight: 600 }}>{spec.text}</Text>
    </View>
  )
}

export function keycap(key: string) {
  return (
    <View
      style={{
        height: 18,
        minWidth: 18,
        borderRadius: 5,
        borderWidth: 1,
        borderColor: UC.kbdBorder,
        backgroundColor: UC.kbdBg,
        paddingHorizontal: 5,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: UC.sub, fontSize: 9, lineHeight: 9 }}>{key}</Text>
    </View>
  )
}

export function Footer() {
  const row = currentRow()
  return (
    <View
      style={{
        height: 40,
        flexShrink: 0,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 17,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: UC.capsuleBorder,
        backgroundColor: UC.barBg,
        boxShadow: `0 6px 24px ${UC.capsuleShadow}`,
      }}
    >
      {row ? (
        <>
          <Text style={{ color: UC.title, fontSize: 12, fontWeight: 500 }}>运行命令</Text>
          {keycap('↵')}
        </>
      ) : null}
      <Text style={{ marginLeft: row ? 3 : 0, color: UC.title, fontSize: 12, fontWeight: 500 }}>操作</Text>
      {keycap('⌘')}
      {keycap('K')}
    </View>
  )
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
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        borderWidth: 1,
        borderColor: UC.capsuleBorder,
        backgroundColor: UC.barBg,
        boxShadow: `0 6px 24px ${UC.capsuleShadow}`,
      }}
    >
      {renderIcon('menu', 17, UC.title)}
    </View>
  )
}

const DOCK_ITEM = 44
const DOCK_GAP = 8
const DOCK_STEP = DOCK_ITEM + DOCK_GAP
const DOCK_OPEN_MS = 400
const DOCK_CLOSE_MS = 200
const DOCK_OPEN_STAGGER = 100
const DOCK_CLOSE_STAGGER = 50
const DOCK_EASE = 'cubic-bezier(0.5, 0, 0.5, 1)'

export function Dock() {
  const items = launcherDockItems()
  const count = items.length
  return (
    <View
      style={{
        position: 'absolute',
        left: 10,
        bottom: 60,
        width: DOCK_ITEM,
        height: count * DOCK_STEP - DOCK_GAP,
        pointerEvents: dockOpen() ? 'auto' : 'none',
      }}
    >
      <Each of={items} key={(item) => item.key}>
        {(item, index) => {
          const order = count - 1 - index()
          return (
            <View
              testID={`dock-${item().key}`}
              onPress={() => {
                dockOpen.set(false)
                item().run()
              }}
              hoverStyle={{ opacity: 0.8 }}
              activeStyle={{ scale: 0.94 }}
              accessibilityLabel={item().title}
              role="button"
              style={{
                position: 'absolute',
                left: 0,
                bottom: order * DOCK_STEP,
                width: DOCK_ITEM,
                height: DOCK_ITEM,
                borderRadius: DOCK_ITEM / 2,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: C.pill,
                boxShadow: `0 4px 16px ${C.shadow}`,
                opacity: dockOpen() ? 1 : 0,
                transform: `translateY(${dockOpen() ? 0 : order * DOCK_STEP}px)`,
                transitionProperty: 'opacity, transform',
                transitionDuration: dockOpen() ? DOCK_OPEN_MS : DOCK_CLOSE_MS,
                transitionDelay: dockOpen() ? order * DOCK_OPEN_STAGGER : index() * DOCK_CLOSE_STAGGER,
                transitionTimingFunction: DOCK_EASE,
              }}
            >
              {renderIcon(item().icon, 20, C.text)}
            </View>
          )
        }}
      </Each>
    </View>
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
  return (
    <View
      style={{
        position: 'absolute',
        left: 14,
        bottom: 60,
        width: 300,
        backgroundColor: C.pill,
        borderRadius: 14,
        padding: 6,
        gap: 2,
        boxShadow: `0 10px 30px ${C.shadow}`,
      }}
    >
      {sections.map((section) => (
        <View style={{ gap: 2 }}>
          {section.title ? (
            <Text style={{ color: C.dim, fontSize: 11, fontWeight: 600, paddingHorizontal: 10, paddingTop: 6 }}>
              {section.title}
            </Text>
          ) : null}
          {section.entries.map((entry) => {
            const conflict = conflictFor.get(entry)
            return (
              <View
                onPress={() => {
                  actionsOpen.set(false)
                  entry.run()
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  paddingHorizontal: 10,
                  paddingVertical: 7,
                  borderRadius: 8,
                }}
              >
                <Text style={{ flex: 1, color: C.text, fontSize: 13 }}>{entry.title}</Text>
                {conflict ? (
                  <Text style={{ color: C.err, fontSize: 11 }}>{conflict}</Text>
                ) : entry.shortcut ? (
                  <Text style={{ color: C.dim, fontSize: 11 }}>{formatShortcut(entry.shortcut)}</Text>
                ) : null}
              </View>
            )
          })}
        </View>
      ))}
    </View>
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
      }}
    >
      <View
        style={{
          width: 380,
          backgroundColor: C.pill,
          borderRadius: 16,
          padding: 20,
          gap: 12,
          boxShadow: `0 20px 50px ${C.shadow}`,
        }}
      >
        <Text style={{ color: C.text, fontSize: 15, fontWeight: 600 }}>{dialog.title}</Text>
        <Text style={{ color: C.dim, fontSize: 13 }}>{dialog.message}</Text>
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
        borderColor: C.pill,
      }}
    />
  )
}

export function Toast() {
  const value = toast()
  if (!value) return null
  return (
    <View
      style={{ position: 'absolute', left: 0, right: 0, bottom: 64, alignItems: 'center' }}
    >
      <View
        style={{
          backgroundColor: value.tone === 'err' ? C.toastErr : C.toast,
          borderRadius: 10,
          paddingHorizontal: 14,
          paddingVertical: 8,
        }}
      >
        <Text style={{ color: value.tone === 'err' ? C.onToastErr : C.onToast, fontSize: 13 }}>{value.text}</Text>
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
      <Text style={{ color: C.text, fontSize: 13, fontWeight: 600 }}>{definition.title}</Text>
      {definition.required ? <Text style={{ color: C.err, fontSize: 11 }}>必填</Text> : null}
      {isSecurePreference(definition) ? <Text style={{ color: C.faint, fontSize: 11 }}>安全存储</Text> : null}
    </View>
  )
  const description = definition.description ? (
    <Text style={{ color: C.dim, fontSize: 12 }}>{definition.description}</Text>
  ) : null
  if (definition.type === 'checkbox') {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 2 }}>
        <View
          onPress={() => props.onChange(!props.value())}
          accessibilityLabel={definition.title}
          role="checkbox"
          accessibilityState={{ checked: props.value() === true }}
          style={{
            width: 18,
            height: 18,
            borderRadius: 5,
            borderWidth: 1,
            borderColor: props.value() ? C.accent : C.hairline,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: props.value() ? C.accent : C.field,
          }}
        >
          {props.value() ? renderIcon('check', 12, C.onAccent) : null}
        </View>
        <View style={{ gap: 2 }}>
          {label}
          {description}
        </View>
      </View>
    )
  }
  if (definition.type === 'dropdown') {
    const options = definition.data ?? []
    return (
      <View style={{ gap: 6 }}>
        {label}
        {description}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Each of={options} key={(item) => item.value}>
            {(item) => (
              <View
                onPress={() => props.onChange(item().value)}
                style={{
                  paddingHorizontal: 10,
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
                paddingHorizontal: 10,
                paddingVertical: 7,
                borderRadius: 8,
                backgroundColor: C.field,
              }}
            >
              <Text style={{ color: C.text, fontSize: 14 }}>{currentTitle()}</Text>
              <Text style={{ color: C.dim, fontSize: 12 }}>▾</Text>
            </View>
          }
          popupStyle={{
            backgroundColor: C.pill,
            borderRadius: 10,
            padding: 4,
            boxShadow: `0 8px 24px ${C.shadow}`,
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
            borderRadius: 8,
            paddingHorizontal: 10,
            paddingVertical: 7,
            placeholderColor: C.faint,
            caretColor: C.text,
          }}
        />
        <If when={pickable}>
          <View
            onPress={() => void pickPath()}
            style={{ paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, backgroundColor: C.field }}
          >
            <Text style={{ color: C.text, fontSize: 13 }}>选择…</Text>
          </View>
        </If>
      </View>
    </View>
  )
}

export function ViewHeader(props: { title: string; meta: string; onBack: () => void }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 18,
        paddingTop: 16,
        paddingBottom: 12,
      }}
    >
      <View
        onPress={props.onBack}
        hoverStyle={{ opacity: 0.6 }}
        accessibilityLabel="返回 Esc"
        role="button"
        style={{ flexShrink: 0 }}
      >
        {renderIcon('arrow-left', 19, C.dim)}
      </View>
      <Text
        style={{ flex: 1, minWidth: 0, color: C.text, fontSize: 20, fontWeight: 500, numberOfLines: 1, textOverflow: 'ellipsis' }}
      >
        {props.title}
      </Text>
      <Text style={{ color: C.faint, fontSize: 12, numberOfLines: 1, flexShrink: 0 }}>
        {props.meta}
      </Text>
    </View>
  )
}

export function ActionButton(props: { label: string; primary?: boolean; danger?: boolean; onPress: () => void }) {
  return (
    <View
      onPress={props.onPress}
      hoverStyle={{ opacity: 0.75 }}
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
