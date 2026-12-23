export const RESERVED_SHORTCUTS = ['mod+k', 'mod+shift+space']

const MODIFIER_ALIASES: Record<string, string> = {
  mod: 'mod',
  cmd: 'mod',
  command: 'mod',
  meta: 'mod',
  super: 'mod',
  win: 'mod',
  ctrl: 'ctrl',
  control: 'ctrl',
  alt: 'alt',
  option: 'alt',
  opt: 'alt',
  shift: 'shift',
}

const MODIFIER_ORDER = ['mod', 'ctrl', 'alt', 'shift']
const DISPLAY_MODIFIER_ORDER = ['ctrl', 'alt', 'shift', 'mod']
const MODIFIER_LABELS: Record<string, string> = { mod: '⌘', ctrl: '⌃', alt: '⌥', shift: '⇧' }
const KEY_LABELS: Record<string, string> = {
  enter: '↵',
  escape: '⎋',
  space: 'Space',
  tab: '⇥',
  backspace: '⌫',
  delete: '⌦',
  insert: 'Ins',
  up: '↑',
  down: '↓',
  left: '←',
  right: '→',
  pageup: '⇞',
  pagedown: '⇟',
  home: '↖',
  end: '↘',
  plus: '+',
  minus: '-',
}

const NAMED_KEYS = new Set([
  'plus',
  'minus',
  'space',
  'enter',
  'escape',
  'tab',
  'backspace',
  'delete',
  'insert',
  'up',
  'down',
  'left',
  'right',
  'home',
  'end',
  'pageup',
  'pagedown',
])

const PUNCTUATION_KEYS = new Set([',', '.', '/', ';', "'", '[', ']', '\\', '`', '=', '-'])

function normalizeKey(key: string): string | null {
  if (NAMED_KEYS.has(key)) return key
  if (/^f([1-9]|1[0-9]|2[0-4])$/.test(key)) return key
  if (/^[a-z0-9]$/.test(key)) return key
  if (PUNCTUATION_KEYS.has(key)) return key
  return null
}

export function normalizeShortcut(shortcut: string): string | null {
  const parts = shortcut
    .trim()
    .toLowerCase()
    .split('+')
    .map((part) => part.trim())
  if (parts.length === 1) {
    const single = normalizeKey(parts[0] ?? '')
    return single && /^f([1-9]|1[0-9]|2[0-4])$/.test(single) ? single : null
  }
  const key = normalizeKey(parts.pop() ?? '')
  if (!key) return null
  const modifiers = new Set<string>()
  for (const part of parts) {
    const modifier = MODIFIER_ALIASES[part]
    if (!modifier) return null
    modifiers.add(modifier)
  }
  if (modifiers.size === 0) return null
  return [...MODIFIER_ORDER.filter((item) => modifiers.has(item)), key].join('+')
}

export function formatShortcut(shortcut: string): string {
  const normalized = normalizeShortcut(shortcut)
  if (!normalized) return shortcut
  const parts = normalized.split('+')
  const key = parts.pop() ?? ''
  const held = new Set(parts)
  const modifiers = DISPLAY_MODIFIER_ORDER.filter((part) => held.has(part))
    .map((part) => MODIFIER_LABELS[part])
    .join('')
  const label = KEY_LABELS[key] ?? key.toUpperCase()
  return `${modifiers}${label}`
}

export function shortcutKeycaps(shortcut: string): string[] {
  const parts = shortcut.trim().toLowerCase().split('+')
  if (parts.length === 1) {
    const key = parts[0]
    return [KEY_LABELS[key] ?? key.toUpperCase()]
  }
  const normalized = normalizeShortcut(shortcut)
  if (!normalized) return [shortcut]
  const normalizedParts = normalized.split('+')
  const key = normalizedParts.pop() ?? ''
  const held = new Set(normalizedParts)
  const modifiers = DISPLAY_MODIFIER_ORDER.filter((part) => held.has(part)).map((part) => MODIFIER_LABELS[part])
  return [...modifiers, KEY_LABELS[key] ?? key.toUpperCase()]
}

const KEYS_TO_MODIFIER: Record<string, string> = {
  '⌘': 'mod',
  '⌃': 'ctrl',
  '⌥': 'alt',
  '⇧': 'shift',
  cmd: 'mod',
  command: 'mod',
  meta: 'mod',
  super: 'mod',
  win: 'mod',
  mod: 'mod',
  ctrl: 'ctrl',
  control: 'ctrl',
  alt: 'alt',
  option: 'alt',
  opt: 'alt',
  shift: 'shift',
}

const KEYS_TO_KEY: Record<string, string> = {
  space: 'space',
  '↵': 'enter',
  enter: 'enter',
  '⇥': 'tab',
  tab: 'tab',
  '↑': 'up',
  up: 'up',
  '↓': 'down',
  down: 'down',
  '←': 'left',
  left: 'left',
  '→': 'right',
  right: 'right',
  '⌫': 'backspace',
  backspace: 'backspace',
  '⌦': 'delete',
  delete: 'delete',
  '⎋': 'escape',
  escape: 'escape',
  insert: 'insert',
  '↖': 'home',
  home: 'home',
  '↘': 'end',
  end: 'end',
  '⇞': 'pageup',
  pageup: 'pageup',
  '⇟': 'pagedown',
  pagedown: 'pagedown',
}

export function keysToShortcut(keys: string[]): string | null {
  if (!Array.isArray(keys) || keys.length === 0) return null
  const mods = new Set<string>()
  let key: string | null = null
  for (const raw of keys) {
    const value = raw.trim()
    if (!value) continue
    const lower = value.toLowerCase()
    const modifier = KEYS_TO_MODIFIER[value] ?? KEYS_TO_MODIFIER[lower]
    if (modifier) {
      mods.add(modifier)
      continue
    }
    if (key !== null) return null
    const mapped = KEYS_TO_KEY[lower]
    if (mapped) {
      key = mapped
      continue
    }
    if (/^[a-z0-9]$/.test(lower) || PUNCTUATION_KEYS.has(lower) || /^f([1-9]|1[0-9]|2[0-4])$/.test(lower)) {
      key = lower
      continue
    }
    return null
  }
  if (!key) return null
  const modifiers = MODIFIER_ORDER.filter((part) => mods.has(part))
  return normalizeShortcut([...modifiers, key].join('+'))
}

export type ShortcutConflictReason = 'invalid' | 'reserved' | 'duplicate'

export type ShortcutConflict = {
  index: number
  title: string
  shortcut: string
  reason: ShortcutConflictReason
}

export function findShortcutConflicts(
  entries: { title: string; shortcut?: string }[],
  reserved: string[] = RESERVED_SHORTCUTS,
): ShortcutConflict[] {
  const blocked = new Set(reserved.map(normalizeShortcut).filter((item): item is string => item !== null))
  const seen = new Set<string>()
  const conflicts: ShortcutConflict[] = []
  entries.forEach((entry, index) => {
    if (!entry.shortcut) return
    const normalized = normalizeShortcut(entry.shortcut)
    if (!normalized) {
      conflicts.push({ index, title: entry.title, shortcut: entry.shortcut, reason: 'invalid' })
      return
    }
    if (blocked.has(normalized)) {
      conflicts.push({ index, title: entry.title, shortcut: entry.shortcut, reason: 'reserved' })
      return
    }
    if (seen.has(normalized)) {
      conflicts.push({ index, title: entry.title, shortcut: entry.shortcut, reason: 'duplicate' })
      return
    }
    seen.add(normalized)
  })
  return conflicts
}
