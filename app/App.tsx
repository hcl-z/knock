import { Clipboard, mount, UrlScheme, platform, View } from 'nsh'
import { Window } from 'nsh/desktop'
import { createSuggestController } from './lib/plugins/suggestions'
import {
  WINDOW_WIDTH,
  WINDOW_HEIGHT,
  appSettings,
  hideLauncher,
  readClipboardFiles,
  refs,
  running,
  showToast,
  suggestions,
  visible,
} from './lib/shell/state'
import { C } from './lib/shell/theme'
import { installShellHooks, loadPlugins, WidgetHost } from './lib/shell/background'
import { loadAppSettings, loadApps, loadPreferenceStores, loadUsage } from './lib/shell/data'
import { loadTrustConfig } from './lib/shell/market'
import { initFiles } from './lib/shell/files'
import { startDevWatch } from './lib/shell/dev'
import { handleMiniRpc } from './lib/shell/host-bridge'
import { handleDeeplink } from './lib/shell/commands'
import { App } from './lib/shell/app-view'

mount(() => (
  <>
    <Window
      id="main"
    kind="popup"
    frame="none"
    titleBar={{ style: 'hidden' }}
    transparent
    shadow={true}
    resizable={false}
    open={visible()}
    onOpenChange={({ open }) => visible.set(open)}
    closeOnBlur={false}
    onFocusChange={({ focused }) => {
      if (!focused && !running() && appSettings().dismissOnBlur) hideLauncher()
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
        backdropFilter: 'blur(50px) saturate(180%)',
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
    refs.suggestController = createSuggestController(
      async ({ signal }) => {
        if (!platform.desktop) return { items: [] }
        try {
          const has = await Clipboard.hasImage()
          if (signal.aborted) return { items: [] }
          return { items: has ? [{ id: 'clipboard-image', title: '剪贴板图片' }] : [] }
        } catch {
          return { items: [] }
        }
      },
      { throttleMs: 80, onState: (state) => suggestions.set(state) },
    )
    refs.suggestController.update('clipboard')
    installShellHooks()
    initFiles()
    void readClipboardFiles()
    await Promise.all([loadPlugins(), loadPreferenceStores(), loadUsage(), loadAppSettings(), loadTrustConfig(), loadApps()])
    startDevWatch()
    UrlScheme.on('open', ({ url }) => handleDeeplink(url))
  } catch (error) {
    showToast(String(error), 'err')
  }
})()
