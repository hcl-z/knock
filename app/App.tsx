import { Clipboard, keymap, mount, platform, View } from 'nsh'
import { Window } from 'nsh/desktop'
import { createSuggestController } from './lib/plugins/suggestions'
import type { PluginResult } from './lib/plugins/types'
import {
  C,
  WINDOW_WIDTH,
  WINDOW_HEIGHT,
  actionsOpen,
  appSettings,
  confirmation,
  hideLauncher,
  marketSelected,
  pluginCenterSelected,
  readClipboardFiles,
  refs,
  running,
  showToast,
  suggestions,
  view,
  visible,
} from './lib/shell/state'
import { completeBackgroundRun, installShellHooks, loadPlugins, backgroundRuns, serviceRuns, WidgetHost } from './lib/shell/background'
import { loadAppSettings, loadApps, loadPreferenceStores, loadUsage } from './lib/shell/data'
import { closeMarket, loadTrustConfig } from './lib/shell/market'
import { closeSettings } from './lib/shell/settings'
import { closePluginCenter } from './lib/shell/plugin-center'
import { closeArgumentForm, closeRunning, moveSelection } from './lib/shell/commands'
import { closeConfirm, commandPanelSections, openActions, toggleLauncherActions } from './lib/shell/actions'
import { ConfirmDialog } from './lib/shell/components'
import { ArgumentFormView } from './lib/shell/views/argument'
import { CommandView, Launcher } from './lib/shell/views/launcher'
import { MarketView } from './lib/shell/views/market'
import { PluginsView } from './lib/shell/views/plugins'
import { SettingsView } from './lib/shell/views/settings'
import { initFiles } from './lib/shell/files'
import { startDevWatch } from './lib/shell/dev'
import { forwardPluginLog } from './lib/shell/logs'
import { MiniApp } from './lib/shell/native'

function App() {
  keymap.bind(
    'down',
    () => {
      if (!running() && view() === 'launcher' && !actionsOpen()) moveSelection(1)
    },
    { when: 'always' },
  )
  keymap.bind(
    'up',
    () => {
      if (!running() && view() === 'launcher' && !actionsOpen()) moveSelection(-1)
    },
    { when: 'always' },
  )
  keymap.bind(
    'escape',
    () => {
      if (confirmation()) closeConfirm()
      else if (actionsOpen()) actionsOpen.set(false)
      else if (running()) closeRunning()
      else if (view() === 'arguments') closeArgumentForm()
      else if (view() === 'settings') closeSettings()
      else if (view() === 'market') {
        if (marketSelected()) marketSelected.set(null)
        else closeMarket()
      }
      else if (view() === 'plugins') {
        if (pluginCenterSelected()) pluginCenterSelected.set(null)
        else closePluginCenter()
      }
      else hideLauncher()
    },
    { when: 'always' },
  )
  keymap.bind('mod+k', () => {
    const current = running()
    if (current) {
      if (actionsOpen()) actionsOpen.set(false)
      else openActions(commandPanelSections(current))
      return
    }
    if (view() === 'launcher') toggleLauncherActions()
  })
  return (
    <View style={{ flex: 1 }}>
      {running() ? (
        <CommandView />
      ) : view() === 'arguments' ? (
        <ArgumentFormView />
      ) : view() === 'settings' ? (
        <SettingsView />
      ) : view() === 'market' ? (
        MarketView()
      ) : view() === 'plugins' ? (
        <PluginsView />
      ) : (
        <Launcher />
      )}
      {confirmation() ? <ConfirmDialog /> : null}
      {serviceRuns().length > 0 ? (
        <View
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: 1,
            height: 1,
            overflow: 'hidden',
            opacity: 0,
            pointerEvents: 'none',
          }}
        >
          {serviceRuns().map((run) => (
            <MiniApp
              config={run.config}
              onResult={() => {}}
              onLog={(data) => forwardPluginLog(run.plugin, run.commandName, data)}
              style={{ width: 1, height: 1 }}
              ref={(node) => {
                if (node) refs.miniRefs[`service:${run.key}`] = node
                else delete refs.miniRefs[`service:${run.key}`]
              }}
            />
          ))}
        </View>
      ) : null}
      {backgroundRuns().length > 0 ? (
        <View
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: 1,
            height: 1,
            overflow: 'hidden',
            opacity: 0,
            pointerEvents: 'none',
          }}
        >
          {backgroundRuns().map((run) => (
            <MiniApp
              config={run.config}
              onResult={(data) => completeBackgroundRun(run.key, data as PluginResult)}
              onLog={(data) => forwardPluginLog(run.plugin, run.commandName, data)}
              style={{ width: 1, height: 1 }}
              ref={(node) => {
                if (node) refs.miniRefs[run.key] = node
                else delete refs.miniRefs[run.key]
              }}
            />
          ))}
        </View>
      ) : null}
    </View>
  )
}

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
    <WidgetHost />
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
  } catch (error) {
    showToast(String(error), 'err')
  }
})()
