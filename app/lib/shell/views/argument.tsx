import { Scroll, Text, View } from 'nsh'
import { argumentForm } from '../state'
import { C } from '../theme'
import { closeArgumentForm, setArgumentValue, submitArgumentForm } from '../commands'
import { ActionButton, FieldControl, ViewHeader } from '../components'

export function ArgumentFormView() {
  const form = argumentForm()
  if (!form) return null
  const definitions = form.record.command.arguments ?? []
  const firstInput = definitions.find((definition) => definition.type !== 'checkbox' && definition.type !== 'dropdown')?.name
  return (
    <View style={{ flex: 1 }}>
      <ViewHeader title={form.record.title} meta={form.record.pluginName} onBack={closeArgumentForm} />
      <Scroll style={{ flex: 1 }}>
        <View style={{ paddingHorizontal: 18, paddingVertical: 14, gap: 14 }}>
          {definitions.map((definition) => (
            <FieldControl
              definition={definition}
              autoFocus={definition.name === firstInput}
              onSubmit={submitArgumentForm}
              value={() => argumentForm()?.values[definition.name] ?? ''}
              onChange={(value) => setArgumentValue(definition.name, value)}
            />
          ))}
          <Text style={{ color: C.err, fontSize: 12 }}>{argumentForm()?.error ?? ''}</Text>
        </View>
      </Scroll>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: C.hairline }}>
        <ActionButton label="取消" onPress={closeArgumentForm} />
        <ActionButton label="运行" primary onPress={submitArgumentForm} />
      </View>
    </View>
  )
}
