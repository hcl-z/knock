import { mount, UrlScheme, View } from 'nsh'
import { Window } from 'nsh/desktop'
import {
  WINDOW_WIDTH,
  WINDOW_HEIGHT,
  appSettings,
  dismissLauncher,
  isDismissSuppressed,
  refs,
  showToast,
  visible,
} from './lib/shell/state'
import { C, glass } from './lib/shell/theme'
import { installShellHooks, loadPlugins, refreshLaunchAtLogin, WidgetHost } from './lib/shell/background'
import { loadAppSettings, loadApps, loadPreferenceStores, loadUsage } from './lib/shell/data'
import { loadTrustConfig } from './lib/shell/market'
import { initFiles } from './lib/shell/files'
import { startDevWatch } from './lib/shell/dev'
import { handleMiniRpc } from './lib/shell/host-bridge'
import { handleDeeplink } from './lib/shell/commands'
import { App } from './lib/shell/app-view'
import { cancelHotkeyRecording } from './lib/shell/components'
import { checkForUpdates } from './lib/shell/updates'

mount(() => (
  <>
    <Window
      id="main"
    kind="popup"
    taskbar={false}
    frame="none"
    titleBar={{ style: 'hidden' }}
    transparent
    shadow={true}
    resizable={false}
    open={visible()}
    onOpenChange={({ open }) => visible.set(open)}
    closeOnBlur={false}
    onFocusChange={({ focused }) => {
      if (!focused) cancelHotkeyRecording()
      if (!focused && !isDismissSuppressed() && appSettings().dismissOnBlur) dismissLauncher()
    }}
    ref={(win) => {
      refs.mainWindow = win
      win.center()
      win.focus()
    }}
    defaultSize={{ width: WINDOW_WIDTH, height: WINDOW_HEIGHT }}
    defaultPosition="center"
    movable={false}
    closeOnPress={false}
    closeOnEscape={false}
  >
    <View
      style={{
        flex: 1,
        borderRadius: 22,
        borderCurve: 'continuous',
        overflow: 'hidden',
        backgroundColor: C.glass,
        ...glass('regular'),
      }}
    >
      <App />
    </View>
  </Window>
    <WidgetHost onRpc={handleMiniRpc} />
  </>
))

void (async () => {
  try {
    installShellHooks()
    initFiles()
    await Promise.all([loadPlugins(), loadPreferenceStores(), loadUsage(), loadAppSettings(), loadTrustConfig(), loadApps()])
    void refreshLaunchAtLogin()
    startDevWatch()
    if (appSettings().autoUpdate) void checkForUpdates()
    UrlScheme.on('open', ({ url }) => handleDeeplink(url))
  } catch (error) {
    showToast(String(error), 'err')
  }
})()
