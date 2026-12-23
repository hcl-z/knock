import { mount, View } from 'nsh'
import { Window } from 'nsh/desktop'
import { WINDOW_HEIGHT, WINDOW_WIDTH } from './lib/shell/state'
import { C } from './lib/shell/theme'
import { App } from './lib/shell/app-view'
import { seedAudit } from './AuditSeed'

seedAudit()

mount(() => (
  <Window
    id="main"
    kind="popup"
    frame="none"
    titleBar={{ style: 'hidden' }}
    transparent
    shadow={true}
    resizable={false}
    open={true}
    closeOnBlur={false}
    closeOnPress={false}
    closeOnEscape={false}
    defaultSize={{ width: WINDOW_WIDTH, height: WINDOW_HEIGHT }}
    defaultPosition="center"
    movable={false}
  >
    <View
      style={{
        flex: 1,
        borderRadius: 22,
        borderCurve: 'continuous',
        overflow: 'hidden',
        backgroundColor: C.glass,
        backdropFilter: 'blur(50px) saturate(180%)',
      }}
    >
      <App />
    </View>
  </Window>
))
