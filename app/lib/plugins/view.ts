import { normalizeShortcut } from './actions'
import { parseDuration } from './runtime'
import type {
  ViewAction,
  ViewActionStyle,
  ViewDeclareKind,
  ViewFilter,
  ViewFilterItem,
  ViewSearchBar,
} from './types'

export const VIEW_DECLARE_KINDS: readonly ViewDeclareKind[] = ['searchBar', 'filter', 'actions']

export const VIEW_LIMITS = {
  filterItems: 50,
  filterSections: 5,
  actions: 12,
  title: 40,
  placeholder: 60,
  optionTitle: 40,
  tooltip: 40,
  icon: 200,
  shortcut: 32,
  text: 500,
} as const

export const VIEW_PRIMARY_SHORTCUT = 'enter'
export const VIEW_SECONDARY_SHORTCUT = 'mod+enter'
/** 输入框自己要用、不能被动作抢走的键。 */
export const VIEW_TEXT_INPUT_SHORTCUTS = ['mod+a', 'mod+c', 'mod+x', 'mod+v', 'mod+z', 'mod+shift+z'] as const
export const VIEW_RESERVED_SHORTCUTS = [
  'mod+k',
  'mod+shift+r',
  'mod+,',
  'mod+u',
  'escape',
  'mod+shift+space',
]

/** 允许不带修饰键的动作快捷键；`escape` 与编辑键归宿主。 */
export const VIEW_BARE_KEYS = new Set([
  'enter',
  'tab',
  'up',
  'down',
  'left',
  'right',
  'pageup',
  'pagedown',
  'home',
  'end',
])

/** `normalizeShortcut` 不接受无修饰键，这里补上白名单里的裸键。 */
export function normalizeViewShortcut(shortcut: string): string | null {
  const raw = shortcut.trim().toLowerCase()
  if (!raw) return null
  if (raw.includes('+')) return normalizeShortcut(raw)
  return VIEW_BARE_KEYS.has(raw) ? raw : null
}

export type ViewParse<T> = { ok: true; value: T | null } | { ok: false }

export type ViewDeclareResult =
  | { ok: true; kind: 'searchBar'; rev: number; value: ViewSearchBar | null }
  | { ok: true; kind: 'filter'; rev: number; value: ViewFilter | null }
  | { ok: true; kind: 'actions'; rev: number; value: ViewAction[] | null }
  | { ok: false; message: string }

export type ViewActionBinding = { index: number; keystroke: string; implicit: boolean }

export type ViewActionConflict = {
  index: number
  shortcut: string
  reason: 'invalid' | 'reserved' | 'duplicate'
}

function recordOf(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function clip(value: string, max: number): string {
  return value.length > max ? value.slice(0, max) : value
}

/** 字段缺省返回 `undefined`，非法返回 `null`。 */
function optionalText(record: Record<string, unknown>, key: string, max: number): string | null | undefined {
  const value = record[key]
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (!text) return null
  return clip(text, max)
}

function requiredText(record: Record<string, unknown>, key: string, max: number): string | null {
  const value = optionalText(record, key, max)
  return value === undefined ? null : value
}

function optionalBoolean(record: Record<string, unknown>, key: string): boolean | null | undefined {
  const value = record[key]
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'boolean') return null
  return value
}

export function parseViewSearchBar(value: unknown): ViewParse<ViewSearchBar> {
  if (value === null) return { ok: true, value: null }
  const record = recordOf(value)
  if (!record) return { ok: false }
  const bar: ViewSearchBar = {}
  const placeholder = optionalText(record, 'placeholder', VIEW_LIMITS.placeholder)
  if (placeholder === null) return { ok: false }
  if (placeholder !== undefined) bar.placeholder = placeholder
  if (record.text !== undefined && record.text !== null) {
    if (typeof record.text !== 'string') return { ok: false }
    bar.text = clip(record.text, VIEW_LIMITS.text)
  }
  const loading = optionalBoolean(record, 'loading')
  if (loading === null) return { ok: false }
  if (loading !== undefined) bar.loading = loading
  const keys = optionalBoolean(record, 'keys')
  if (keys === null) return { ok: false }
  if (keys !== undefined) bar.keys = keys
  if (record.throttle !== undefined && record.throttle !== null) {
    if (typeof record.throttle !== 'string') return { ok: false }
    if (parseDuration(record.throttle) === null) return { ok: false }
    bar.throttle = record.throttle.trim()
  }
  return { ok: true, value: bar }
}

export function parseViewFilter(value: unknown): ViewParse<ViewFilter> {
  if (value === null) return { ok: true, value: null }
  const record = recordOf(value)
  if (!record) return { ok: false }
  const tooltip = requiredText(record, 'tooltip', VIEW_LIMITS.tooltip)
  if (tooltip === null) return { ok: false }
  const current = optionalText(record, 'value', VIEW_LIMITS.optionTitle)
  if (current === null) return { ok: false }
  if (!Array.isArray(record.items)) return { ok: false }
  const items: ViewFilterItem[] = []
  const sections = new Set<string>()
  for (const entry of record.items.slice(0, VIEW_LIMITS.filterItems)) {
    const item = recordOf(entry)
    if (!item) return { ok: false }
    const itemValue = requiredText(item, 'value', VIEW_LIMITS.optionTitle)
    const title = requiredText(item, 'title', VIEW_LIMITS.optionTitle)
    if (itemValue === null || title === null) return { ok: false }
    const icon = optionalText(item, 'icon', VIEW_LIMITS.icon)
    if (icon === null) return { ok: false }
    let section = optionalText(item, 'section', VIEW_LIMITS.optionTitle)
    if (section === null) return { ok: false }
    if (section !== undefined && !sections.has(section) && sections.size >= VIEW_LIMITS.filterSections) {
      section = undefined
    }
    if (section !== undefined) sections.add(section)
    items.push({
      value: itemValue,
      title,
      ...(icon !== undefined ? { icon } : {}),
      ...(section !== undefined ? { section } : {}),
    })
  }
  return { ok: true, value: { tooltip, ...(current !== undefined ? { value: current } : {}), items } }
}

export function parseViewActions(value: unknown): ViewParse<ViewAction[]> {
  if (value === null) return { ok: true, value: null }
  if (!Array.isArray(value)) return { ok: false }
  const actions: ViewAction[] = []
  for (const entry of value.slice(0, VIEW_LIMITS.actions)) {
    const item = recordOf(entry)
    if (!item) return { ok: false }
    const title = requiredText(item, 'title', VIEW_LIMITS.title)
    if (title === null) return { ok: false }
    const icon = optionalText(item, 'icon', VIEW_LIMITS.icon)
    const shortcut = optionalText(item, 'shortcut', VIEW_LIMITS.shortcut)
    const section = optionalText(item, 'section', VIEW_LIMITS.title)
    if (icon === null || shortcut === null || section === null) return { ok: false }
    let style: ViewActionStyle | undefined
    if (item.style !== undefined && item.style !== null) {
      if (item.style !== 'regular' && item.style !== 'destructive') return { ok: false }
      style = item.style
    }
    const disabled = optionalBoolean(item, 'disabled')
    if (disabled === null) return { ok: false }
    actions.push({
      title,
      ...(icon !== undefined ? { icon } : {}),
      ...(style !== undefined ? { style } : {}),
      ...(shortcut !== undefined ? { shortcut } : {}),
      ...(section !== undefined ? { section } : {}),
      ...(disabled !== undefined ? { disabled } : {}),
    })
  }
  return { ok: true, value: actions }
}

export function parseViewDeclare(params: unknown): ViewDeclareResult {
  const record = recordOf(params)
  if (!record) return { ok: false, message: '声明必须是对象' }
  const kind = record.kind
  if (kind !== 'searchBar' && kind !== 'filter' && kind !== 'actions') {
    return { ok: false, message: '未知的声明类型' }
  }
  const rev = record.rev
  if (typeof rev !== 'number' || !Number.isInteger(rev) || rev <= 0) {
    return { ok: false, message: 'rev 必须是正整数' }
  }
  if (kind === 'searchBar') {
    const parsed = parseViewSearchBar(record.value)
    return parsed.ok ? { ok: true, kind, rev, value: parsed.value } : { ok: false, message: '搜索框声明不合法' }
  }
  if (kind === 'filter') {
    const parsed = parseViewFilter(record.value)
    return parsed.ok ? { ok: true, kind, rev, value: parsed.value } : { ok: false, message: '筛选器声明不合法' }
  }
  const parsed = parseViewActions(record.value)
  return parsed.ok ? { ok: true, kind, rev, value: parsed.value } : { ok: false, message: '动作声明不合法' }
}

/**
 * 动作快捷键：前两个可用动作缺省拿 `↵` / `⌘↵`；与宿主保留键、彼此重复或无法解析的不注册。
 */
export function resolveViewActionShortcuts(
  actions: ViewAction[],
  reserved: string[] = VIEW_RESERVED_SHORTCUTS,
): { bindings: ViewActionBinding[]; conflicts: ViewActionConflict[] } {
  const blocked = new Set(
    reserved.map(normalizeViewShortcut).filter((item): item is string => item !== null),
  )
  const seen = new Set<string>()
  const bindings: ViewActionBinding[] = []
  const conflicts: ViewActionConflict[] = []
  let order = 0
  actions.forEach((action, index) => {
    if (action.disabled) return
    const implicit = order === 0 ? VIEW_PRIMARY_SHORTCUT : order === 1 ? VIEW_SECONDARY_SHORTCUT : undefined
    order += 1
    const declared = action.shortcut ?? implicit
    if (!declared) return
    const keystroke = normalizeViewShortcut(declared)
    if (!keystroke) {
      conflicts.push({ index, shortcut: declared, reason: 'invalid' })
      return
    }
    if (blocked.has(keystroke)) {
      conflicts.push({ index, shortcut: declared, reason: 'reserved' })
      return
    }
    if (seen.has(keystroke)) {
      conflicts.push({ index, shortcut: declared, reason: 'duplicate' })
      return
    }
    seen.add(keystroke)
    bindings.push({ index, keystroke, implicit: action.shortcut === undefined })
  })
  return { bindings, conflicts }
}
