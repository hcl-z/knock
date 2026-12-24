import { cleanup, effect, keymap, setColorScheme, View } from 'nsh'
import type { PluginResult } from '../plugins/types'
import {
  actionsOpen,
  appSettings,
  confirmation,
  dockOpen,
  hideLauncher,
  hotkeyRecording,
  marketQuery,
  marketSelected,
  pluginCenterQuery,
  pluginCenterSelected,
  plugins,
  refs,
  resetLauncher,
  running,
  showLauncher,
  updateNotesOpen,
  view,
  viewActions,
  viewFilter,
  viewFilterOpen,
  viewSearchBar,
  viewSearchFocused,
  viewSearchText,
  visible,
} from './state'
import {
  viewActionKeystroke,
  viewActionShortcuts,
  viewActionTriggered,
  viewKeyForwarded,
  viewSearchChanged,
} from './view-bars'
import { checkForUpdates, closeUpdateNotes, runUpdatePrimaryAction } from './updates'
import { completeBackgroundRun, backgroundRuns, refreshTray, serviceRuns, trayActions } from './background'
import { syncHotkeys } from './hotkeys'
import { closeMarket, openMarket } from './market'
import { closeSettings, openGeneralSettings } from './settings'
import { closePluginCenter, openPluginCenter } from './plugin-center'
import { closeArgumentForm, closeRunning, moveSelection, onMiniResult } from './commands'
import { closeConfirm, toggleViewActions } from './actions'
import {
  ActionsPanel,
  cancelHotkeyRecording,
  CommandFooter,
  ConfirmDialog,
  FooterBar,
  NavigationMenu,
  Toast,
  ViewFilterPanel,
} from './components'
import { ArgumentFormView } from './views/argument'
import { CommandView, Launcher } from './views/launcher'
import { MarketView } from './views/market'
import { PluginsView } from './views/plugins'
import { SettingsView } from './views/settings'
import { forwardPluginLog } from './logs'
import { handleMiniRpc } from './host-bridge'
import { MiniApp } from './native'

function NoViewRun() {
  const current = running()
  if (!current) return null
  return (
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
      <MiniApp
        config={current.config}
        onResult={onMiniResult}
        onLog={(data) => forwardPluginLog(current.plugin, current.record.command.name, data)}
        onRpc={(data) =>
          handleMiniRpc(current.plugin, current.record.command.name, data, (reply) =>
            refs.miniRef?.command('rpc-reply', reply),
          )
        }
        style={{ width: 1, height: 1 }}
        ref={(node) => {
          refs.miniRef = node ?? null
        }}
      />
    </View>
  )
}

trayActions.settings = openGeneralSettings
trayActions.market = openMarket
trayActions.plugins = openPluginCenter
trayActions.checkUpdate = () => {
  resetLauncher()
  showLauncher()
  void checkForUpdates(true)
}

export function App() {
  effect(() => {
    refreshTray()
  })
  effect(() => {
    appSettings()
    plugins()
    syncHotkeys()
  })
  effect(() => {
    setColorScheme(appSettings().theme)
  })
  effect(() => {
    const current = running()
    const isVisible = visible()
    if (!current) return
    refs.miniRef?.command('event', { name: isVisible ? 'show' : 'hide', data: null })
  })
  effect(() => {
    if (hotkeyRecording()) return
    const offs = [
      keymap.bind(
        'down',
        () => {
          if (!running() && view() === 'launcher' && !actionsOpen()) moveSelection(1)
        },
        { when: 'always' },
      ),
      keymap.bind(
        'up',
        () => {
          if (!running() && view() === 'launcher' && !actionsOpen()) moveSelection(-1)
        },
        { when: 'always' },
      ),
      keymap.bind(
        'escape',
        () => {
          if (updateNotesOpen()) closeUpdateNotes()
          else if (confirmation()) closeConfirm()
          else if (actionsOpen()) actionsOpen.set(false)
          else if (dockOpen()) dockOpen.set(false)
          else if (viewFilterOpen()) viewFilterOpen.set(false)
          else if (running() && viewSearchBar() && viewSearchText() !== '') viewSearchChanged('')
          else if (running()) closeRunning()
          else if (view() === 'arguments') closeArgumentForm()
          else if (view() === 'settings') closeSettings()
          else if (view() === 'market') {
            if (marketQuery() !== '') marketQuery.set('')
            else if (marketSelected()) marketSelected.set(null)
            else closeMarket()
          }
          else if (view() === 'plugins') {
            if (pluginCenterQuery() !== '') pluginCenterQuery.set('')
            else if (pluginCenterSelected()) pluginCenterSelected.set(null)
            else closePluginCenter()
          }
          else hideLauncher()
        },
        { when: 'always' },
      ),
      keymap.bind('mod+k', () => {
        toggleViewActions()
      }),
      keymap.bind('mod+1', () => {
        if (running()) return
        resetLauncher()
      }),
      keymap.bind('mod+2', () => {
        if (running()) return
        openMarket()
      }),
      keymap.bind('mod+3', () => {
        if (running()) return
        openPluginCenter()
      }),
      keymap.bind('mod+p', () => {
        if (running()) return
        openMarket()
      }),
      keymap.bind('mod+,', () => {
        if (running()) return
        openGeneralSettings()
      }),
      keymap.bind(
        'mod+u',
        () => {
          runUpdatePrimaryAction()
        },
        { when: 'always' },
      ),
    ]
    cleanup(() => {
      for (const off of offs) off()
    })
  })
  effect(() => {
    if (hotkeyRecording()) return
    const current = running()
    if (!current || current.noView) return
    const offs: (() => void)[] = []
    if (viewSearchBar() && viewSearchBar()?.keys !== false) {
      for (const key of ['up', 'down', 'tab'] as const) {
        offs.push(
          keymap.bind(
            key,
            () => {
              if (!viewSearchFocused() || actionsOpen() || confirmation() || viewFilterOpen() || dockOpen()) return
              viewKeyForwarded(key)
            },
            { when: 'always' },
          ),
        )
      }
    }
    const { bindings } = viewActionShortcuts()
    for (const binding of bindings) {
      const effective = viewActionKeystroke(binding.keystroke)
      if (!effective) continue
      offs.push(
        keymap.bind(
          effective,
          () => {
            if (actionsOpen() || confirmation() || viewFilterOpen() || dockOpen()) return
            if (effective === 'enter' && viewSearchFocused()) return
            viewActionTriggered(binding.index)
          },
          { when: 'always' },
        ),
      )
    }
    cleanup(() => {
      for (const off of offs) off()
    })
  })
  return (
    <View style={{ flex: 1 }}>
      {running() !== null && !running()!.noView ? (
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
      {hotkeyRecording() ? (
        <View
          testID="hotkey-cancel-overlay"
          accessibilityLabel="取消快捷键录制"
          style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 45 }}
          onPress={cancelHotkeyRecording}
        />
      ) : null}
      {running() === null && view() !== 'arguments' ? <FooterBar /> : null}
      {running() !== null && !running()!.noView && (viewSearchBar() !== null || viewFilter() !== null || viewActions().length > 0) ? (
        <CommandFooter />
      ) : null}
      {running() !== null && !running()!.noView && viewFilterOpen() ? <ViewFilterPanel /> : null}
      {running() === null && view() !== 'arguments' && dockOpen() ? <NavigationMenu /> : null}
      {actionsOpen() ? <ActionsPanel /> : null}
      <Toast />
      {confirmation() ? <ConfirmDialog /> : null}
      {running()?.noView ? <NoViewRun /> : null}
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
              onRpc={(data) =>
                handleMiniRpc(run.plugin, run.commandName, data, (reply) =>
                  refs.miniRefs[`service:${run.key}`]?.command('rpc-reply', reply),
                )
              }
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
              onRpc={(data) =>
                handleMiniRpc(run.plugin, run.commandName, data, (reply) =>
                  refs.miniRefs[run.key]?.command('rpc-reply', reply),
                )
              }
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
