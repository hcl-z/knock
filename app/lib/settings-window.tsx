import { signal, Text, View, Scroll } from 'nsh'
import type { JSX } from 'nsh'
import { Input } from 'nsh/base'
import { Window } from 'nsh/desktop'
import { renderIcon, type IconName } from './icons'

export type SettingsSection = {
  key: string
  title: string
  subtitle?: string
  icon?: IconName
}

export type SettingsFieldKind = 'text' | 'password' | 'dropdown' | 'checkbox' | 'file' | 'directory' | 'appPicker'

export type SettingsField = {
  name: string
  title: string
  kind: SettingsFieldKind
  description?: string
  placeholder?: string
  options?: { title: string; value: string }[]
  value: () => string | boolean
}

export type SettingsGroup = {
  key: string
  title: string
  subtitle?: string
  fields: SettingsField[]
  actions?: { label: string; onPress: () => void; kind?: 'primary' | 'danger' | 'warning' }[]
  note?: string
}

export type SettingsModel = {
  title: string
  sections: SettingsSection[]
  groups: SettingsGroup[]
  searchPlaceholder?: string
  initialSection?: string
  onFieldChange?: (groupKey: string, name: string, value: string | boolean) => void
}

const S = {
  sidebar: '#f2f2f5',
  sidebarActive: '#ffffff',
  sidebarText: '#1d1d1f',
  searchBg: '#e4e4e8',
  card: '#f2f2f5',
  text: '#1d1d1f',
  dim: '#6e6e73',
  faint: '#8a8a90',
  hairline: '#d6d6da',
  accent: '#0a66ff',
  accentText: '#ffffff',
  danger: '#e5484d',
  dangerBg: '#fee2e2',
  warning: '#f5a524',
  disabled: '#a1a1a6',
}

function iconTile(name: IconName, active: boolean) {
  return (
    <View
      style={{
        width: 30,
        height: 30,
        borderRadius: 7,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: active ? '#ffffff' : '#d9d9de',
      }}
    >
      {renderIcon(name, 16, active ? '#1d1d1f' : '#5b5b60')}
    </View>
  )
}

function groupButton(label: string, kind: 'primary' | 'danger' | 'warning', onPress: () => void) {
  const bg = kind === 'primary' ? S.accent : kind === 'danger' ? S.danger : '#f5a524'
  const fg = kind === 'warning' ? '#1d1d1f' : S.accentText
  return (
    <View
      onPress={onPress}
      hoverStyle={{ opacity: 0.85 }}
      style={{
        paddingHorizontal: 14,
        paddingVertical: 7,
        borderRadius: 8,
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontSize: 13, fontWeight: 500, color: fg }}>{label}</Text>
    </View>
  )
}

function SettingsFieldControl(props: {
  field: SettingsField
  groupKey: string
  onChange?: (groupKey: string, name: string, value: string | boolean) => void
}): JSX.Element {
  const field = props.field
  const groupKey = props.groupKey
  const onChange = props.onChange
  if (field.kind === 'checkbox') {
    return (
      <View
        onPress={() => onChange?.(groupKey, field.name, field.value() !== true)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 }}
      >
        <View
          style={{
            width: 18,
            height: 18,
            borderRadius: 5,
            borderWidth: 1,
            borderColor: field.value() === true ? S.accent : S.hairline,
            backgroundColor: field.value() === true ? S.accent : '#ffffff',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {field.value() === true ? renderIcon('check', 12, '#ffffff') : null}
        </View>
        <View style={{ gap: 2, flex: 1 }}>
          <Text style={{ fontSize: 14, color: S.text }}>{field.title}</Text>
          {field.description ? <Text style={{ fontSize: 12, color: S.faint }}>{field.description}</Text> : null}
        </View>
      </View>
    )
  }
  if (field.kind === 'dropdown') {
    const options = field.options ?? []
    return (
      <View style={{ gap: 6 }}>
        <Text style={{ fontSize: 13, fontWeight: 600, color: S.text }}>{field.title}</Text>
        {field.description ? <Text style={{ fontSize: 12, color: S.faint }}>{field.description}</Text> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Each of={options} key={(option) => option.value}>
            {(option) => (
              <View
                onPress={() => onChange?.(groupKey, field.name, option().value)}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderRadius: 8,
                  backgroundColor: option().value === field.value() ? S.accent : '#ffffff',
                  borderWidth: option().value === field.value() ? 0 : 1,
                  borderColor: S.hairline,
                }}
              >
                <Text style={{ fontSize: 13, color: option().value === field.value() ? S.accentText : S.text }}>
                  {option().title}
                </Text>
              </View>
            )}
          </Each>
        </View>
      </View>
    )
  }
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 13, fontWeight: 600, color: S.text }}>{field.title}</Text>
      {field.description ? <Text style={{ fontSize: 12, color: S.faint }}>{field.description}</Text> : null}
      <Input
        masked={field.kind === 'password'}
        value={String(field.value() ?? '')}
        onChange={({ value }) => onChange?.(groupKey, field.name, value)}
        placeholder={field.placeholder ?? (field.kind === 'file' ? '文件路径' : field.kind === 'directory' ? '目录路径' : field.kind === 'appPicker' ? '应用路径' : '')}
        style={{
          fontSize: 13,
          color: S.text,
          backgroundColor: '#ffffff',
          borderWidth: 1,
          borderColor: S.hairline,
          borderRadius: 8,
          paddingHorizontal: 10,
          paddingVertical: 7,
          placeholderColor: S.faint,
          caretColor: S.text,
        }}
      />
    </View>
  )
}

function groupCard(group: SettingsGroup, onChange?: (groupKey: string, name: string, value: string | boolean) => void) {
  return (
    <View
      style={{
        backgroundColor: S.card,
        borderRadius: 12,
        paddingHorizontal: 18,
        paddingVertical: 14,
        gap: 12,
      }}
    >
      <Each of={group.fields} key={(field) => field.name}>
        {(field) => (
          <View>
            <SettingsFieldControl field={field()} groupKey={group.key} onChange={onChange} />
          </View>
        )}
      </Each>
      {group.actions && group.actions.length > 0 ? (
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 2 }}>
          <Each of={group.actions} key={(action) => action.label}>
            {(action) => <View>{groupButton(action().label, action().kind ?? 'primary', action().onPress)}</View>}
          </Each>
        </View>
      ) : null}
      {group.note ? <Text style={{ fontSize: 12, color: S.faint }}>{group.note}</Text> : null}
    </View>
  )
}

export function SettingsWindowContent(props: { model: SettingsModel }): JSX.Element {
  const model = props.model
  const active = signal(model.initialSection ?? model.sections[0]?.key ?? '')
  const query = signal('')
  const filtered = () => {
    const text = query().trim().toLowerCase()
    if (!text) return model.sections
    return model.sections.filter((section) => {
      if (section.title.toLowerCase().includes(text)) return true
      if (section.subtitle?.toLowerCase().includes(text)) return true
      return model.groups
        .filter((group) => group.key === section.key)
        .some((group) => group.title.toLowerCase().includes(text))
    })
  }
  const activeSection = () => {
    const list = filtered()
    return list.find((section) => section.key === active()) ?? list[0] ?? null
  }

  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: '#ffffff' }}>
      <View
        style={{
          width: 268,
          backgroundColor: S.sidebar,
          paddingHorizontal: 12,
          paddingTop: 14,
          paddingBottom: 12,
          gap: 8,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            backgroundColor: S.searchBg,
            borderRadius: 9,
            paddingHorizontal: 10,
            paddingVertical: 7,
          }}
        >
          {renderIcon('search', 14, S.dim)}
          <Input
            value={query()}
            onChange={({ value }) => query.set(value)}
            placeholder={model.searchPlaceholder ?? '搜索设置'}
            style={{
              flex: 1,
              fontSize: 13,
              color: S.text,
              backgroundColor: 'transparent',
              placeholderColor: S.dim,
              caretColor: S.text,
            }}
          />
        </View>
        <Scroll style={{ flex: 1 }} scrollbar={false}>
          <View style={{ gap: 2 }}>
            <Each of={filtered()} key={(section) => section.key}>
              {(section) => (
                <View
                  onPress={() => active.set(section().key)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                    paddingHorizontal: 8,
                    paddingVertical: 7,
                    borderRadius: 8,
                    backgroundColor: section().key === activeSection()?.key ? S.sidebarActive : 'transparent',
                  }}
                >
                  {iconTile(section().icon ?? 'settings', section().key === activeSection()?.key)}
                  <View style={{ gap: 1, flex: 1 }}>
                    <Text
                      style={{
                        fontSize: 14,
                        fontWeight: section().key === activeSection()?.key ? 600 : 400,
                        color: S.sidebarText,
                      }}
                    >
                      {section().title}
                    </Text>
                    {section().subtitle ? <Text style={{ fontSize: 11, color: S.dim }}>{section().subtitle}</Text> : null}
                  </View>
                </View>
              )}
            </Each>
          </View>
        </Scroll>
      </View>
      <View style={{ flex: 1, backgroundColor: '#ffffff' }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            paddingHorizontal: 20,
            paddingTop: 16,
            paddingBottom: 10,
          }}
        >
          <Text style={{ fontSize: 20, fontWeight: 700, color: S.text }}>{activeSection()?.title ?? model.title}</Text>
          {activeSection()?.subtitle ? <Text style={{ fontSize: 12, color: S.dim }}>{activeSection()?.subtitle}</Text> : null}
        </View>
        <Scroll style={{ flex: 1 }}>
          <View style={{ paddingHorizontal: 20, paddingBottom: 28, gap: 14 }}>
            <If
              when={activeSection() !== null}
              else={<Text style={{ fontSize: 13, color: S.faint }}>没有匹配的设置</Text>}
            >
              <Each
                of={model.groups.filter((group) => group.key === activeSection()?.key)}
                key={(group) => group.key}
              >
                {(group) => <View>{groupCard(group(), model.onFieldChange)}</View>}
              </Each>
            </If>
          </View>
        </Scroll>
      </View>
    </View>
  )
}

export function openSettingsWindow(model: SettingsModel): void {
  Window.open(() => <SettingsWindowContent model={model} />, {
    id: 'settings',
    kind: 'normal',
    title: model.title,
    defaultSize: { width: 880, height: 620 },
    defaultPosition: 'center',
    resizable: true,
  })
}
