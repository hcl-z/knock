import { Text, View, keymap } from 'nsh'
import { Input, Select } from 'nsh/base'
import { findShortcutConflicts, formatShortcut, normalizeShortcut } from '../plugins/actions'
import { isSecurePreference } from '../plugins/preferences'
import { renderIcon, type IconName } from '../icons'
import { C, actionsOpen, apps, confirmation, panelSections, toast } from './state'
import { currentRow } from './commands'
import { acceptConfirm, closeConfirm, toggleLauncherActions } from './actions'
import type { FieldDefinition, PanelEntry } from './types'

export function iconView(name: IconName, size = 16, color: string = C.text) {
  return (
    <View style={{ width: 28, height: 28, borderRadius: 7, backgroundColor: '#ffffffcc', alignItems: 'center', justifyContent: 'center' }}>
      {renderIcon(name, size, color)}
    </View>
  )
}

export function keycap(key: string) {
  return (
    <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5, borderWidth: 1, borderColor: C.hairline, backgroundColor: '#ffffff' }}>
      <Text style={{ color: C.dim, fontSize: 11 }}>{key}</Text>
    </View>
  )
}

export function hint(label: string, keys: string[]) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Text style={{ color: C.text, fontSize: 13, fontWeight: 500 }}>{label}</Text>
      {keys.map(keycap)}
    </View>
  )
}

export function Footer() {
  const row = currentRow()
  return (
    <View style={{ position: 'absolute', right: 14, bottom: 12, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 16, backgroundColor: C.pill, boxShadow: '0 4px 16px #0000001f' }}>
      {row ? hint('运行命令', ['↵']) : null}
      {hint('操作', ['⌘', 'K'])}
    </View>
  )
}

export function MenuButton() {
  return (
    <View
      onPress={toggleLauncherActions}
      style={{ position: 'absolute', left: 14, bottom: 12, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: C.pill, boxShadow: '0 4px 16px #0000001f' }}
    >
      {renderIcon('menu', 18, C.text)}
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
    <View style={{ position: 'absolute', left: 14, bottom: 60, width: 300, backgroundColor: C.pill, borderRadius: 14, padding: 6, gap: 2, boxShadow: '0 10px 30px #00000033' }}>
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
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8 }}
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
    <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: '#00000040' }}>
      <View style={{ width: 380, backgroundColor: C.pill, borderRadius: 16, padding: 20, gap: 12, boxShadow: '0 20px 50px #00000040' }}>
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

export function Toast() {
  const value = toast()
  if (!value) return null
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, bottom: 64, alignItems: 'center' }}>
      <View style={{ backgroundColor: value.tone === 'err' ? C.err : '#1d1d1f', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 }}>
        <Text style={{ color: '#ffffff', fontSize: 13 }}>{value.text}</Text>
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
      {isSecurePreference(definition) ? <Text style={{ color: C.dim, fontSize: 11 }}>安全存储</Text> : null}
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
          style={{
            width: 18,
            height: 18,
            borderRadius: 5,
            borderWidth: 1,
            borderColor: C.hairline,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: props.value() ? C.accent : '#ffffffcc',
          }}
        >
          {props.value() ? renderIcon('check', 12, '#ffffff') : null}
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
                  backgroundColor: props.value() === item().value ? C.accent : '#ffffffb3',
                }}
              >
                <Text style={{ color: props.value() === item().value ? '#ffffff' : C.text, fontSize: 13 }}>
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
                backgroundColor: '#ffffffcc',
              }}
            >
              <Text style={{ color: C.text, fontSize: 14 }}>{currentTitle()}</Text>
              <Text style={{ color: C.dim, fontSize: 12 }}>▾</Text>
            </View>
          }
          popupStyle={{ backgroundColor: '#ffffff', borderRadius: 10, padding: 4, boxShadow: '0 8px 24px #00000026' }}
          itemClass="px-3 py-2 rounded-md"
        />
      </View>
    )
  }
  return (
    <View style={{ gap: 6 }}>
      {label}
      {description}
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
          color: C.text,
          fontSize: 14,
          backgroundColor: '#ffffffcc',
          borderRadius: 8,
          paddingHorizontal: 10,
          paddingVertical: 7,
          placeholderColor: C.faint,
          caretColor: C.text,
        }}
      />
    </View>
  )
}

export function ViewHeader(props: { title: string; meta: string; onBack: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.hairline }}>
      <View onPress={props.onBack} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        {renderIcon('arrow-left', 12, C.dim)}
        <Text style={{ color: C.dim, fontSize: 12 }}>返回 Esc</Text>
      </View>
      <Text style={{ color: C.text, fontSize: 13, fontWeight: 600 }}>{props.title}</Text>
      <View style={{ flex: 1 }} />
      <Text style={{ color: C.faint, fontSize: 11 }}>{props.meta}</Text>
    </View>
  )
}

export function ActionButton(props: { label: string; primary?: boolean; onPress: () => void }) {
  return (
    <View
      onPress={props.onPress}
      style={{
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 10,
        backgroundColor: props.primary ? C.accent : '#ffffffb3',
      }}
    >
      <Text style={{ color: props.primary ? '#ffffff' : C.text, fontSize: 13, fontWeight: props.primary ? 600 : 500 }}>
        {props.label}
      </Text>
    </View>
  )
}
