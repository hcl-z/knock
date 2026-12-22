import { Scroll, Text, View } from 'nsh'
import { settingsPage } from '../state'
import { C } from '../theme'
import { closeSettings, saveSettings, setDraftValue } from '../settings'
import { ActionButton, FieldControl, ViewHeader } from '../components'

export function SettingsView() {
  const page = settingsPage()
  if (!page) return null
  const manifest = page.plugin.package.manifest
  return (
    <View style={{ flex: 1 }}>
      <ViewHeader
        title={`${manifest.title} 设置`}
        meta={page.plugin.dev ? `${manifest.id} · 开发中` : manifest.id}
        onBack={closeSettings}
      />
      <Scroll style={{ flex: 1 }}>
        <View style={{ paddingHorizontal: 18, paddingVertical: 14, gap: 18 }}>
          {page.scopes.map((scope) => (
            <View style={{ gap: 12 }}>
              <Text style={{ color: C.dim, fontSize: 12, fontWeight: 600 }}>{scope.title}</Text>
              {scope.definitions.map((definition) => (
                <FieldControl
                  definition={definition}
                  value={() => settingsPage()?.draft[scope.key]?.[definition.name] ?? ''}
                  onChange={(value) => setDraftValue(scope.key, definition.name, value)}
                />
              ))}
            </View>
          ))}
          <Text style={{ color: C.err, fontSize: 12 }}>{settingsPage()?.error ?? ''}</Text>
        </View>
      </Scroll>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: C.hairline }}>
        <ActionButton label="取消" onPress={closeSettings} />
        <ActionButton label="保存" primary onPress={() => void saveSettings()} />
      </View>
    </View>
  )
}
