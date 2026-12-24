import { iconNameOf, type IconName } from '../icons'
import { shortcutKeycaps } from '../plugins/actions'
import { parseDuration } from '../plugins/runtime'
import type { ViewAction, ViewDeclareKind } from '../plugins/types'
import {
  parseViewDeclare,
  resolveViewActionShortcuts,
  VIEW_PRIMARY_SHORTCUT,
  VIEW_TEXT_INPUT_SHORTCUTS,
  type ViewActionBinding,
  type ViewActionConflict,
} from '../plugins/view'
import {
  clearViewBars,
  refs,
  running,
  viewActions,
  viewFilter,
  viewFilterOpen,
  viewSearchBar,
  viewSearchText,
} from './state'
import type { PanelEntry, PanelSection } from './types'

export type ViewDeclareOutcome = { ok: true } | { ok: false; code: string; message: string }

const revs: Record<ViewDeclareKind, number> = { searchBar: 0, filter: 0, actions: 0 }
let searchTimer: ReturnType<typeof setTimeout> | null = null
let pendingSearch: string | null = null

function sendViewEvent(name: string, data: Record<string, unknown>) {
  refs.miniRef?.command('event', { name, data })
}

function clearSearchTimer() {
  if (searchTimer !== null) {
    clearTimeout(searchTimer)
    searchTimer = null
  }
}

export function resetViewBars() {
  clearSearchTimer()
  pendingSearch = null
  revs.searchBar = 0
  revs.filter = 0
  revs.actions = 0
  clearViewBars()
}

export function applyViewDeclare(pluginId: string, commandName: string, params: unknown): ViewDeclareOutcome {
  const current = running()
  if (!current || current.record.pluginId !== pluginId || current.record.command.name !== commandName) {
    return { ok: false, code: 'not-found', message: '没有正在运行的视图命令' }
  }
  if (current.noView || current.record.mode !== 'view') {
    return { ok: false, code: 'capability-denied', message: '只有视图命令可以声明外壳' }
  }
  const parsed = parseViewDeclare(params)
  if (!parsed.ok) return { ok: false, code: 'invalid-arguments', message: parsed.message }
  if (parsed.rev <= revs[parsed.kind]) return { ok: true }
  revs[parsed.kind] = parsed.rev
  if (parsed.kind === 'searchBar') {
    viewSearchBar.set(parsed.value)
    if (parsed.value === null) {
      clearSearchTimer()
      pendingSearch = null
      viewSearchText.set('')
      viewFilterOpen.set(false)
    } else if (parsed.value.text !== undefined) {
      clearSearchTimer()
      pendingSearch = null
      viewSearchText.set(parsed.value.text)
    }
    return { ok: true }
  }
  if (parsed.kind === 'filter') {
    viewFilter.set(parsed.value)
    if (parsed.value === null) viewFilterOpen.set(false)
    return { ok: true }
  }
  viewActions.set(parsed.value ?? [])
  return { ok: true }
}

export function viewSearchChanged(text: string) {
  viewSearchText.set(text)
  const bar = viewSearchBar()
  if (!bar) return
  const throttle = bar.throttle ? parseDuration(bar.throttle) : null
  pendingSearch = text
  if (!throttle) {
    clearSearchTimer()
    pendingSearch = null
    sendViewEvent('search', { rev: revs.searchBar, text })
    return
  }
  if (searchTimer !== null) return
  searchTimer = setTimeout(() => {
    searchTimer = null
    const next = pendingSearch
    pendingSearch = null
    if (next === null) return
    sendViewEvent('search', { rev: revs.searchBar, text: next })
  }, throttle)
}

export function viewFilterChanged(value: string) {
  const filter = viewFilter()
  viewFilterOpen.set(false)
  if (filter) viewFilter.set({ ...filter, value })
  sendViewEvent('filter', { rev: revs.filter, value })
}

export function viewActionTriggered(index: number) {
  sendViewEvent('action', { rev: revs.actions, index })
}

export function viewKeyForwarded(key: 'up' | 'down' | 'tab') {
  sendViewEvent('key', { rev: revs.searchBar, key })
}

export function viewActionShortcuts(): { bindings: ViewActionBinding[]; conflicts: ViewActionConflict[] } {
  return resolveViewActionShortcuts(viewActions())
}

export function viewActionKeystroke(keystroke: string): string | null {
  if (!viewSearchBar()) return keystroke
  return (VIEW_TEXT_INPUT_SHORTCUTS as readonly string[]).includes(keystroke) ? null : keystroke
}

export function viewFilterLabel(): string {
  const filter = viewFilter()
  if (!filter) return ''
  return filter.items.find((item) => item.value === filter.value)?.title ?? filter.tooltip
}

export function viewPrimaryAction(): { index: number; title: string; keys: string[] } | null {
  const actions = viewActions()
  const index = actions.findIndex((action) => !action.disabled)
  if (index < 0) return null
  const { bindings } = resolveViewActionShortcuts(actions)
  const bound = bindings.find((item) => item.index === index)?.keystroke
  return {
    index,
    title: actions[index].title,
    keys: shortcutKeycaps(bound ?? VIEW_PRIMARY_SHORTCUT),
  }
}

function actionEntry(action: ViewAction, index: number, keystroke: string | undefined): PanelEntry {
  const icon = action.icon ? iconNameOf(action.icon) : null
  return {
    title: action.title,
    ...(keystroke ? { shortcut: keystroke } : {}),
    icon: (icon ?? 'play') as IconName,
    ...(action.style === 'destructive' ? { danger: true } : {}),
    run: () => viewActionTriggered(index),
  }
}

export function viewActionPanelSections(): PanelSection[] {
  const actions = viewActions()
  if (actions.length === 0) return []
  const { bindings } = resolveViewActionShortcuts(actions)
  const bound = new Map(bindings.map((item) => [item.index, item.keystroke]))
  const groups = new Map<string | null, PanelEntry[]>()
  actions.forEach((action, index) => {
    if (action.disabled) return
    const key = action.section ?? null
    const list = groups.get(key) ?? []
    list.push(actionEntry(action, index, bound.get(index)))
    groups.set(key, list)
  })
  const fallback = running()?.record.pluginName ?? '插件'
  return [...groups].map(([title, entries]) => ({ title: title ?? fallback, entries }))
}
