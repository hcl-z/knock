import { effect } from 'nsh'
import { onEvent } from './events'
import { callHost, type JsonValue } from './protocol'

export type ViewSearchBar = {
  placeholder?: string
  text?: string
  loading?: boolean
  throttle?: string
  keys?: boolean
  onChange?: (text: string) => void
  onKey?: (key: 'up' | 'down' | 'tab') => void
}

export type ViewFilterItem = {
  value: string
  title: string
  icon?: string
  section?: string
}

export type ViewFilter = {
  tooltip: string
  value?: string
  items: ViewFilterItem[]
  onChange?: (value: string) => void
}

export type ViewAction = {
  title: string
  icon?: string
  style?: 'regular' | 'destructive'
  shortcut?: string
  section?: string
  disabled?: boolean
  onAction?: () => void
}

export const CommonShortcuts = {
  Open: 'enter',
  Copy: 'mod+c',
  Save: 'mod+s',
  Refresh: 'mod+r',
  Remove: 'mod+backspace',
  Edit: 'mod+e',
  MoveUp: 'mod+shift+up',
  MoveDown: 'mod+shift+down',
} as const

let listenersAttached = false
let searchRev = 0
let filterRev = 0
let actionsRev = 0

let searchChangeHandler: ((text: string) => void) | undefined
let searchKeyHandler: ((key: 'up' | 'down' | 'tab') => void) | undefined
let filterChangeHandler: ((value: string) => void) | undefined
let actionHandlers: ((() => void) | undefined)[] = []

function ensureListeners() {
  if (listenersAttached) return
  listenersAttached = true
  onEvent<{ rev?: number; text?: string }>('search', (payload) => {
    if (!payload || payload.rev !== searchRev || typeof payload.text !== 'string') return
    searchChangeHandler?.(payload.text)
  })
  onEvent<{ rev?: number; key?: 'up' | 'down' | 'tab' }>('key', (payload) => {
    if (!payload || payload.rev !== searchRev || !payload.key) return
    searchKeyHandler?.(payload.key)
  })
  onEvent<{ rev?: number; value?: string }>('filter', (payload) => {
    if (!payload || payload.rev !== filterRev || typeof payload.value !== 'string') return
    filterChangeHandler?.(payload.value)
  })
  onEvent<{ rev?: number; index?: number }>('action', (payload) => {
    if (!payload || payload.rev !== actionsRev || typeof payload.index !== 'number') return
    actionHandlers[payload.index]?.()
  })
}

async function declare(kind: 'searchBar' | 'filter' | 'actions', rev: number, value: JsonValue): Promise<void> {
  await callHost('view.declare', { kind, rev, value })
}

export const searchBar = {
  async set(value: ViewSearchBar | null): Promise<void> {
    ensureListeners()
    const rev = ++searchRev
    searchChangeHandler = value?.onChange
    searchKeyHandler = value?.onKey
    if (!value) {
      await declare('searchBar', rev, null)
      return
    }
    const payload: Record<string, JsonValue> = {}
    if (value.placeholder !== undefined) payload.placeholder = value.placeholder
    if (value.text !== undefined) payload.text = value.text
    if (value.loading !== undefined) payload.loading = value.loading
    if (value.throttle !== undefined) payload.throttle = value.throttle
    if (value.keys !== undefined) payload.keys = value.keys
    await declare('searchBar', rev, payload)
  },
  bind(fn: () => ViewSearchBar | null): () => void {
    const dispose = effect(() => {
      void searchBar.set(fn())
    })
    return () => {
      dispose()
      void searchBar.set(null)
    }
  },
}

export const filter = {
  async set(value: ViewFilter | null): Promise<void> {
    ensureListeners()
    const rev = ++filterRev
    filterChangeHandler = value?.onChange
    if (!value) {
      await declare('filter', rev, null)
      return
    }
    const payload: Record<string, JsonValue> = {
      tooltip: value.tooltip,
      items: value.items.map((item) => ({
        value: item.value,
        title: item.title,
        ...(item.icon !== undefined ? { icon: item.icon } : {}),
        ...(item.section !== undefined ? { section: item.section } : {}),
      })),
    }
    if (value.value !== undefined) payload.value = value.value
    await declare('filter', rev, payload)
  },
  bind(fn: () => ViewFilter | null): () => void {
    const dispose = effect(() => {
      void filter.set(fn())
    })
    return () => {
      dispose()
      void filter.set(null)
    }
  },
}

export const actions = {
  async set(value: ViewAction[] | null): Promise<void> {
    ensureListeners()
    const rev = ++actionsRev
    if (!value) {
      actionHandlers = []
      await declare('actions', rev, null)
      return
    }
    actionHandlers = value.map((item) => item.onAction)
    const payload: JsonValue = value.map((item) => ({
      title: item.title,
      ...(item.icon !== undefined ? { icon: item.icon } : {}),
      ...(item.style !== undefined ? { style: item.style } : {}),
      ...(item.shortcut !== undefined ? { shortcut: item.shortcut } : {}),
      ...(item.section !== undefined ? { section: item.section } : {}),
      ...(item.disabled !== undefined ? { disabled: item.disabled } : {}),
    }))
    await declare('actions', rev, payload)
  },
  bind(fn: () => ViewAction[] | null): () => void {
    const dispose = effect(() => {
      void actions.set(fn())
    })
    return () => {
      dispose()
      void actions.set(null)
    }
  },
}
