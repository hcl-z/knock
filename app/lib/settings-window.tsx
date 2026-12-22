import { colorScheme, signal, Text, View, Scroll } from 'nsh'
import type { JSX } from 'nsh'
import { Input } from 'nsh/base'
import { Window } from 'nsh/desktop'
import { renderIcon, type IconName } from './icons'
import { pickFilePaths, pickFolderPath } from './shell/native-extras'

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

type SettingsPalette = {
  window: string
  sidebar: string
  sidebarActive: string
  sidebarHover: string
  searchBg: string
  card: string
  text: string
  dim: string
  faint: string
  hairline: string
  accent: string
  accentText: string
  danger: string
  dangerBg: string
  warning: string
  tile: string
  tileInactive: string
  tileText: string
  tileTextInactive: string
}

const LIGHT_SETTINGS: SettingsPalette = {
  window: '#ffffff',
  sidebar: '#f2f2f5',
  sidebarActive: '#ffffff',
  sidebarHover: '#00000008',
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
  tile: '#ffffff',
  tileInactive: '#d9d9de',
  tileText: '#1d1d1f',
  tileTextInactive: '#5b5b60',
}

const DARK_SETTINGS: SettingsPalette = {
  window: '#1c1c1e',
  sidebar: '#141416',
  sidebarActive: '#2c2c2e',
  sidebarHover: '#ffffff0f',
  searchBg: '#2c2c2e',
  card: '#252527',
  text: '#f5f5f7',
  dim: '#a1a1a6',
  faint: '#7d7d85',
  hairline: '#3a3a3c',
  accent: '#4d94ff',
  accentText: '#ffffff',
  danger: '#ff6961',
  dangerBg: '#ff69612b',
  warning: '#f5a524',
  tile: '#2c2c2e',
  tileInactive: '#38383a',
  tileText: '#f5f5f7',
  tileTextInactive: '#a1a1a6',
}

const S: SettingsPalette = {
  get window() {
    return colorScheme() === 'dark' ? DARK_SETTINGS.window : LIGHT_SETTINGS.window
  },
  get sidebar() {
    return colorScheme() === 'dark' ? DARK_SETTINGS.sidebar : LIGHT_SETTINGS.sidebar
  },
  get sidebarActive() {
    return colorScheme() === 'dark' ? DARK_SETTINGS.sidebarActive : LIGHT_SETTINGS.sidebarActive
  },
  get sidebarHover() {
    return colorScheme() === 'dark' ? DARK_SETTINGS.sidebarHover : LIGHT_SETTINGS.sidebarHover
  },
  get searchBg() {
    return colorScheme() === 'dark' ? DARK_SETTINGS.searchBg : LIGHT_SETTINGS.searchBg
  },
  get card() {
    return colorScheme() === 'dark' ? DARK_SETTINGS.card : LIGHT_SETTINGS.card
  },
  get text() {
    return colorScheme() === 'dark' ? DARK_SETTINGS.text : LIGHT_SETTINGS.text
  },
  get dim() {
    return colorScheme() === 'dark' ? DARK_SETTINGS.dim : LIGHT_SETTINGS.dim
  },
  get faint() {
    return colorScheme() === 'dark' ? DARK_SETTINGS.faint : LIGHT_SETTINGS.faint
  },
  get hairline() {
    return colorScheme() === 'dark' ? DARK_SETTINGS.hairline : LIGHT_SETTINGS.hairline
  },
  get accent() {
    return colorScheme() === 'dark' ? DARK_SETTINGS.accent : LIGHT_SETTINGS.accent
  },
  get accentText() {
    return colorScheme() === 'dark' ? DARK_SETTINGS.accentText : LIGHT_SETTINGS.accentText
  },
  get danger() {
    return colorScheme() === 'dark' ? DARK_SETTINGS.danger : LIGHT_SETTINGS.danger
  },
  get dangerBg() {
    return colorScheme() === 'dark' ? DARK_SETTINGS.dangerBg : LIGHT_SETTINGS.dangerBg
  },
  get warning() {
    return colorScheme() === 'dark' ? DARK_SETTINGS.warning : LIGHT_SETTINGS.warning
  },
  get tile() {
    return colorScheme() === 'dark' ? DARK_SETTINGS.tile : LIGHT_SETTINGS.tile
  },
  get tileInactive() {
    return colorScheme() === 'dark' ? DARK_SETTINGS.tileInactive : LIGHT_SETTINGS.tileInactive
  },
  get tileText() {
    return colorScheme() === 'dark' ? DARK_SETTINGS.tileText : LIGHT_SETTINGS.tileText
  },
  get tileTextInactive() {
    return colorScheme() === 'dark' ? DARK_SETTINGS.tileTextInactive : LIGHT_SETTINGS.tileTextInactive
  },
}

function iconTile(name: IconName, active: boolean) {
  return (
    <View
      style={{
        width: 28,
        height: 28,
        borderRadius: 7,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: active ? S.accent : S.tileInactive,
      }}
    >
      {renderIcon(name, 16, active ? S.accentText : S.tileTextInactive)}
    </View>
  )
}

function groupButton(label: string, kind: 'primary' | 'danger' | 'warning', onPress: () => void) {
  return (
    <View
      onPress={onPress}
      hoverStyle={{ opacity: 0.85 }}
      style={{
        paddingHorizontal: 14,
        paddingVertical: 7,
        borderRadius: 8,
        backgroundColor: kind === 'primary' ? S.accent : kind === 'danger' ? S.danger : S.warning,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontSize: 13, fontWeight: 500, color: kind === 'warning' ? S.text : S.accentText }}>
        {label}
      </Text>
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
        hoverStyle={{ opacity: 0.7 }}
        accessibilityLabel={field.title}
        role="checkbox"
        accessibilityState={{ checked: field.value() === true }}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          paddingHorizontal: 4,
          paddingVertical: 8,
        }}
      >
        <View
          style={{
            width: 18,
            height: 18,
            borderRadius: 5,
            borderWidth: 1,
            borderColor: field.value() === true ? S.accent : S.hairline,
            backgroundColor: field.value() === true ? S.accent : S.window,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {field.value() === true ? renderIcon('check', 12, S.accentText) : null}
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
                  backgroundColor: option().value === field.value() ? S.accent : S.window,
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
  const pickPath = async () => {
    try {
      const path = field.kind === 'directory' ? await pickFolderPath() : ((await pickFilePaths({ multiple: false }))[0] ?? null)
      if (path) onChange?.(groupKey, field.name, path)
    } catch {}
  }
  const pickable = field.kind === 'file' || field.kind === 'directory'
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 13, fontWeight: 600, color: S.text }}>{field.title}</Text>
      {field.description ? <Text style={{ fontSize: 12, color: S.faint }}>{field.description}</Text> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Input
          masked={field.kind === 'password'}
          value={String(field.value() ?? '')}
          onChange={({ value }) => onChange?.(groupKey, field.name, value)}
          placeholder={field.placeholder ?? (field.kind === 'file' ? '文件路径' : field.kind === 'directory' ? '目录路径' : field.kind === 'appPicker' ? '应用路径' : '')}
          style={{
            flex: 1,
            fontSize: 13,
            color: S.text,
            backgroundColor: S.window,
            borderWidth: 1,
            borderColor: S.hairline,
            borderRadius: 8,
            paddingHorizontal: 10,
            paddingVertical: 7,
            placeholderColor: S.faint,
            caretColor: S.text,
          }}
        />
        <If when={pickable}>
          <View
            onPress={() => void pickPath()}
            style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: S.card }}
          >
            <Text style={{ fontSize: 13, color: S.text }}>选择…</Text>
          </View>
        </If>
      </View>
    </View>
  )
}

function groupCard(group: SettingsGroup, onChange?: (groupKey: string, name: string, value: string | boolean) => void) {
  return (
    <View style={{ gap: 10 }}>
      <Text style={{ fontSize: 13, fontWeight: 600, color: S.text }}>{group.title}</Text>
      <View
        style={{
          backgroundColor: S.card,
          borderRadius: 12,
          paddingHorizontal: 16,
          paddingVertical: 6,
          gap: 2,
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
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
            <Each of={group.actions} key={(action) => action.label}>
              {(action) => <View>{groupButton(action().label, action().kind ?? 'primary', action().onPress)}</View>}
            </Each>
          </View>
        ) : null}
        {group.note ? <Text style={{ fontSize: 12, color: S.faint, marginTop: 10 }}>{group.note}</Text> : null}
      </View>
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
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: S.window }}>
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
                  hoverStyle={{ backgroundColor: S.sidebarHover }}
                  accessibilityLabel={section().title}
                  role="button"
                  accessibilityState={{ selected: section().key === activeSection()?.key }}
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
                        color: S.text,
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
      <View style={{ flex: 1, backgroundColor: S.window }}>
        <View
          style={{
            gap: 2,
            paddingHorizontal: 20,
            paddingTop: 16,
            paddingBottom: 12,
            borderBottomWidth: 1,
            borderBottomColor: S.hairline,
          }}
        >
          <Text style={{ fontSize: 19, fontWeight: 700, color: S.text }}>{activeSection()?.title ?? model.title}</Text>
          {activeSection()?.subtitle ? (
            <Text style={{ fontSize: 12, color: S.dim }}>{activeSection()?.subtitle}</Text>
          ) : null}
        </View>
        <Scroll style={{ flex: 1 }}>
          <View style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 28, gap: 18 }}>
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
