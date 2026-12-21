import { signal } from 'nsh'
import type { ListRef } from 'nsh'
import type { LoadedPlugin } from '../plugins/loader'
import { emptyTrustConfig, type TrustConfig } from '../plugins/trust'
import type { MarketIndex } from '../plugins/market'
import { emptyPreferenceStore, type PreferenceStores } from '../plugins/preferences'
import type { UsageStore } from '../plugins/usage'
import { DEFAULT_APP_SETTINGS, type AppSettings } from '../app-settings'
import type { SuggestController, SuggestState } from '../plugins/suggestions'
import type { TriggerFile } from '../plugins/types'
import type { AppEntry } from '../apps'
import type { ArgumentForm, Confirmation, MiniRef, PanelSection, RunningCommand, SettingsPage } from './types'
import process from 'process'
import { join } from 'path'

export const C = {
  glass: '#ffffff59',
  row: '#ffffffa6',
  rowActive: '#ffffffd9',
  pill: '#fffffff2',
  hairline: '#00000014',
  text: '#1d1d1f',
  dim: '#6e6e73',
  faint: '#9a9aa0',
  accent: '#3b82f6',
  ok: '#059669',
  err: '#dc2626',
}

export const WINDOW_WIDTH = 880
export const WINDOW_HEIGHT = 560
export const SHORTCUT = 'mod+shift+space'

export const visible = signal(true)

export function showLauncher() {
  query.set('')
  selected.set(0)
  actionsOpen.set(false)
  panelSections.set([])
  confirmation.set(null)
  argumentForm.set(null)
  settingsPage.set(null)
  droppedFiles.set([])
  view.set('launcher')
  visible.set(true)
  refs.suggestController?.update('clipboard')
}

export function hideLauncher() {
  droppedFiles.set([])
  visible.set(false)
}

export const plugins = signal<LoadedPlugin[]>([])
export const issues = signal<string[]>([])
export const apps = signal<AppEntry[]>([])
export const query = signal('')
export const selected = signal(0)
export const running = signal<RunningCommand | null>(null)
export const actionsOpen = signal(false)
export const panelSections = signal<PanelSection[]>([])
export const confirmation = signal<Confirmation | null>(null)
export const view = signal<'launcher' | 'arguments' | 'settings' | 'market'>('launcher')
export const marketIndex = signal<MarketIndex | null>(null)
export const marketError = signal('')
export const marketQuery = signal('')
export const marketSelected = signal<string | null>(null)
export const marketBusy = signal<string | null>(null)
export const marketNotice = signal('')
export const trustConfig = signal<TrustConfig>(emptyTrustConfig())
export const argumentForm = signal<ArgumentForm | null>(null)
export const settingsPage = signal<SettingsPage | null>(null)
export const preferenceStores = signal<PreferenceStores>({ normal: emptyPreferenceStore(), secure: emptyPreferenceStore() })
export const usage = signal<UsageStore>({})
export const appSettings = signal<AppSettings>({ ...DEFAULT_APP_SETTINGS })
export const droppedFiles = signal<TriggerFile[]>([])
export const suggestions = signal<SuggestState>({ query: '', items: [], page: 0, hasMore: false, loading: false, error: null })
export const toast = signal<{ text: string; tone: 'ok' | 'err' } | null>(null)
export const dataRoot = process.dataDir
export const pluginsRoot = dataRoot ? join(dataRoot, 'plugins') : null
export const preferencesFile = dataRoot ? join(dataRoot, 'preferences.json') : null
export const securePreferencesFile = dataRoot ? join(dataRoot, 'secure.json') : null
export const usageFile = dataRoot ? join(dataRoot, 'usage.json') : null
export const appSettingsFile = dataRoot ? join(dataRoot, 'app-settings.json') : null

export const refs: { resultsList: ListRef | null; miniRef: MiniRef | null; suggestController: SuggestController | null } = {
  resultsList: null,
  miniRef: null,
  suggestController: null,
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
