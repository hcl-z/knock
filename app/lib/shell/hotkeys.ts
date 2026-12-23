import { appInfo } from 'nsh'
import { GlobalShortcut } from 'nsh/desktop'
import { SHORTCUT, appSettings, hotkeyErrors, log, showLauncher } from './state'
import { commandRecords } from './data'
import { planHotkeys } from './hotkey-plan'

type CommandRunner = (recordId: string) => void

let commandRunner: CommandRunner | null = null
const registered = new Map<string, string>()
let generation = 0
let suspended = false

export function setCommandHotkeyRunner(runner: CommandRunner) {
  commandRunner = runner
}

export function launcherShortcut(): string {
  return planHotkeys(appSettings().hotkey, {}, [], SHORTCUT).launcher
}

function errorKeyOf(key: string): string {
  return key === 'launcher' ? 'launcher' : key.slice('command:'.length)
}

export function suspendHotkeys() {
  if (suspended) return
  suspended = true
  generation += 1
  for (const shortcut of Array.from(registered.keys())) GlobalShortcut.unregister(shortcut)
  registered.clear()
}

export function resumeHotkeys() {
  if (!suspended) {
    syncHotkeys()
    return
  }
  suspended = false
  syncHotkeys()
}

export function syncHotkeys() {
  if (suspended) {
    generation += 1
    return
  }
  const token = ++generation
  const records = commandRecords()
  const plan = planHotkeys(
    appSettings().hotkey,
    appSettings().hotkeys,
    records.map((item) => item.record.id),
    SHORTCUT,
    Object.fromEntries(records.map((item) => [item.record.id, item.record.title])),
  )
  const desired = new Map<string, { key: string; run: () => void }>()
  desired.set(plan.launcher, { key: 'launcher', run: () => showLauncher() })
  for (const entry of plan.entries) {
    const id = entry.id
    desired.set(entry.shortcut, { key: `command:${id}`, run: () => commandRunner?.(id) })
  }

  for (const shortcut of Array.from(registered.keys())) {
    if (!desired.has(shortcut)) {
      GlobalShortcut.unregister(shortcut)
      registered.delete(shortcut)
    }
  }

  hotkeyErrors.set(plan.errors)

  for (const [shortcut, item] of desired) {
    if (registered.get(shortcut) === item.key) continue
    registered.set(shortcut, item.key)
    void GlobalShortcut.register(shortcut, item.run)
      .then((ok) => {
        if (token !== generation) return
        if (!ok) {
          registered.delete(shortcut)
          log(`快捷键 ${shortcut} 被占用`)
          if (!appInfo().development) {
            hotkeyErrors.set({ ...hotkeyErrors(), [errorKeyOf(item.key)]: '被其他应用占用' })
          }
          return
        }
        log(`快捷键 ${shortcut} 已注册`)
      })
      .catch((error) => {
        if (token !== generation) return
        registered.delete(shortcut)
        if (!appInfo().development) {
          hotkeyErrors.set({ ...hotkeyErrors(), [errorKeyOf(item.key)]: `注册失败：${String(error)}` })
        }
      })
  }
}
