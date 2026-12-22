import { effect, keymap, View } from 'nsh'
import type { PluginResult } from '../plugins/types'
import {
  actionsOpen,
  confirmation,
  dockOpen,
  hideLauncher,
  marketSelected,
  pluginCenterSelected,
  refs,
  resetLauncher,
  running,
  showLauncher,
  updateNotesOpen,
  view,
  visible,
} from './state'
import { checkForUpdates, closeUpdateNotes, runUpdatePrimaryAction } from './updates'
import { completeBackgroundRun, backgroundRuns, refreshTray, serviceRuns, trayActions } from './background'
import { closeMarket, openMarket } from './market'
import { closeSettings, openGeneralSettings } from './settings'
import { closePluginCenter, openPluginCenter } from './plugin-center'
import { closeArgumentForm, closeRunning, moveSelection, onMiniResult } from './commands'
import { closeConfirm, commandPanelSections, openActions, toggleLauncherActions } from './actions'
import { ConfirmDialog } from './components'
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
    const current = running()
    const isVisible = visible()
    if (!current) return
    refs.miniRef?.command('event', { name: isVisible ? 'show' : 'hide', data: null })
  })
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
      if (updateNotesOpen()) closeUpdateNotes()
      else if (confirmation()) closeConfirm()
      else if (actionsOpen()) actionsOpen.set(false)
      else if (dockOpen()) dockOpen.set(false)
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
  keymap.bind(
    'mod+u',
    () => {
      runUpdatePrimaryAction()
    },
    { when: 'always' },
  )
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
