import { signal } from 'nsh'
import type { InputRef, ListRef, ViewRef } from 'nsh'
import { Window } from 'nsh/desktop'
import type { WindowRef } from 'nsh/desktop'
import { stat as fsStat } from 'fs/promises'
import type { LoadedPlugin } from '../plugins/loader'
import { emptyTrustConfig, type TrustConfig } from '../plugins/trust'
import type { MarketIndex } from '../plugins/market'
import { emptyPreferenceStore, type PreferenceStores } from '../plugins/preferences'
import type { UsageStore } from '../plugins/usage'
import { DEFAULT_APP_SETTINGS, type AppSettings } from '../app-settings'
import type { ImageInput, TriggerFile, ViewAction, ViewFilter, ViewSearchBar, WindowInput } from '../plugins/types'
import type { AppEntry } from '../apps'
import type { ArgumentForm, Confirmation, MiniRef, PanelSection, RunningCommand, SettingsPage } from './types'
import { imageTypeOf, pathFromFileUrl } from './paths'
import { activeTarget, capturePreviousApp, currentFrontAppName, restorePreviousApp, windowFor } from './focus'
import process from 'process'
import { join } from 'path'

export const WINDOW_WIDTH = 940
export const WINDOW_HEIGHT = 640
export const SHORTCUT = 'mod+shift+space'

export const visible = signal(true)

let dismissSuppressCount = 0

export function isDismissSuppressed(): boolean {
  return dismissSuppressCount > 0
}

export async function withDismissSuppressed<T>(fn: () => Promise<T>): Promise<T> {
  dismissSuppressCount += 1
  try {
    return await fn()
  } finally {
    dismissSuppressCount = Math.max(0, dismissSuppressCount - 1)
  }
}

export function resetLauncher() {
  query.set('')
  selected.set(0)
  actionsOpen.set(false)
  dockOpen.set(false)
  panelSections.set([])
  confirmation.set(null)
  argumentForm.set(null)
  settingsPage.set(null)
  droppedFiles.set([])
  clipboardFiles.set([])
  pastedImage.set(null)
  pastedText.set(null)
  view.set('launcher')
  clearViewBars()
  pluginCenterQuery.set('')
  pluginCenterSelected.set(null)
  marketTab.set('discover')
  marketCategory.set('全部')
  marketListSelected.set(0)
}

export function showLauncher() {
  capturePreviousApp()
  const target = activeTarget()
  const window = target ? windowFor(target.pid) : null
  frontWindow.set(window ?? (target?.name ? { application: target.name, title: '' } : null))
  frontAppName.set(target?.name ?? currentFrontAppName())
  visible.set(true)
  launcherWindow()?.show()
  launcherWindow()?.focus()
}

export function dismissLauncher() {
  visible.set(false)
  restorePreviousApp()
}

export function hideLauncher() {
  visible.set(false)
  resetLauncher()
  frontAppName.set('')
  frontWindow.set(null)
  restorePreviousApp()
}

function launcherWindow(): WindowRef | null {
  return Window.get('main') ?? refs.mainWindow
}

export function hideLauncherWindow() {
  launcherWindow()?.hide()
}

export function showLauncherWindow() {
  launcherWindow()?.focus()
}

export async function filesFromUris(uris: string[], types?: string[]): Promise<TriggerFile[]> {
  const files: TriggerFile[] = []
  for (let index = 0; index < uris.length; index += 1) {
    const path = pathFromFileUrl(uris[index])
    if (!path) continue
    const info = await fsStat(path).catch(() => null)
    const name = path.split('/').filter(Boolean).pop() ?? path
    files.push({ path, name, type: types?.[index] || imageTypeOf(name), isDirectory: info?.isDirectory() === true })
  }
  return files
}

export const plugins = signal<LoadedPlugin[]>([])
export const devPlugins = signal<LoadedPlugin[]>([])
export const issues = signal<string[]>([])
export const apps = signal<AppEntry[]>([])
export const query = signal('')
export const selected = signal(0)
export const running = signal<RunningCommand | null>(null)
export const actionsOpen = signal(false)
export const panelSections = signal<PanelSection[]>([])
export const dockOpen = signal(false)
export const confirmation = signal<Confirmation | null>(null)
export const view = signal<'launcher' | 'arguments' | 'settings' | 'market' | 'plugins'>('launcher')
export type SettingsTab = 'general' | 'appearance' | 'hotkeys' | 'plugins' | 'about'
export const settingsTab = signal<SettingsTab>('general')
export const marketIndex = signal<MarketIndex | null>(null)
export const marketLoading = signal(false)
export const marketError = signal('')
export const marketQuery = signal('')
export const marketSelected = signal<string | null>(null)
export const marketTab = signal<'discover' | 'installed'>('discover')
export const marketCategory = signal('全部')
export const marketListSelected = signal(0)
export const marketBusy = signal<string | null>(null)
export const marketNotice = signal('')
export const pluginCenterQuery = signal('')
export const pluginCenterSelected = signal<string | null>(null)
export const trustConfig = signal<TrustConfig>(emptyTrustConfig())
export const argumentForm = signal<ArgumentForm | null>(null)
export const settingsPage = signal<SettingsPage | null>(null)
export const preferenceStores = signal<PreferenceStores>({ normal: emptyPreferenceStore(), secure: emptyPreferenceStore() })
export const usage = signal<UsageStore>({})
export const commandSubtitles = signal<Record<string, string | null>>({})
export const appSettings = signal<AppSettings>({ ...DEFAULT_APP_SETTINGS })
export const hotkeyErrors = signal<Record<string, string>>({})
export const hotkeyRecording = signal(false)
export const droppedFiles = signal<TriggerFile[]>([])
export const clipboardFiles = signal<TriggerFile[]>([])
export const frontAppName = signal('')
export const frontWindow = signal<WindowInput | null>(null)
export const pastedImage = signal<ImageInput | null>(null)
export const pastedText = signal<string | null>(null)
export const viewSearchBar = signal<ViewSearchBar | null>(null)
export const viewFilter = signal<ViewFilter | null>(null)
export const viewActions = signal<ViewAction[]>([])
export const viewFilterOpen = signal(false)
export const viewSearchText = signal('')
export const viewSearchFocused = signal(false)

export function clearViewBars() {
  viewSearchBar.set(null)
  viewFilter.set(null)
  viewActions.set([])
  viewFilterOpen.set(false)
  viewSearchText.set('')
  viewSearchFocused.set(false)
}
export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'uptodate'
  | 'available'
  | 'downloading'
  | 'ready'
  | 'installing'
  | 'restarting'
  | 'error'
export type UpdateRelease = {
  version: string
  size: string
  date: string
  notes: string[]
  url: string
  canInstall: boolean
}
export const updatePhase = signal<UpdatePhase>('idle')
export const updateProgress = signal(0)
export const updateError = signal('')
export const updateNotesOpen = signal(false)
export const updateCurrentVersion = signal('')
export const updateRelease = signal<UpdateRelease | null>(null)
export const toast = signal<{ text: string; tone: 'ok' | 'err' } | null>(null)
export const dataRoot = process.dataDir
export const pluginsRoot = dataRoot ? join(dataRoot, 'plugins') : null
export const preferencesFile = dataRoot ? join(dataRoot, 'preferences.json') : null
export const securePreferencesFile = dataRoot ? join(dataRoot, 'secure.json') : null
export const usageFile = dataRoot ? join(dataRoot, 'usage.json') : null
export const appSettingsFile = dataRoot ? join(dataRoot, 'app-settings.json') : null

export const refs: {
  resultsList: ListRef | null
  miniRef: MiniRef | null
  mainWindow: WindowRef | null
  searchInput: InputRef | null
  viewSearchInput: InputRef | null
  updatePill: ViewRef | null
  miniRefs: Record<string, MiniRef>
} = {
  resultsList: null,
  miniRef: null,
  mainWindow: null,
  searchInput: null,
  viewSearchInput: null,
  updatePill: null,
  miniRefs: {},
}

export let toastTimer: ReturnType<typeof setTimeout> | null = null

export function showToast(text: string, tone: 'ok' | 'err' = 'ok') {
  toast.set({ text, tone })
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => toast.set(null), 2400)
}

export function log(text: string) {
  console.log(`[launcher] ${text}`)
}
