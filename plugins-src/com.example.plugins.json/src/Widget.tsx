import { mount, Text, View } from 'nsh'
import { commandContext } from '../../../lib/plugin-sdk'

const context = commandContext()

function Widget() {
  return (
    <View style={{ flex: 1, padding: 16, gap: 8, backgroundColor: '#ffffff' }}>
      <Text style={{ fontSize: 14, fontWeight: 600, color: '#1d1d1f' }}>JSON 工具</Text>
      <Text style={{ fontSize: 12, color: '#8a8a90' }}>{context.preferences.indent ? `缩进 ${context.preferences.indent} 空格` : 'Format JSON'}</Text>
    </View>
  )
}

mount(Widget)
