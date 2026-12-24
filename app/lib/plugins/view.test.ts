import { expect, test } from 'nsh/test'
import { hostRpcsFor } from './nsh-caps'
import { parseMenuBarResult } from './result'
import {
  VIEW_LIMITS,
  normalizeViewShortcut,
  parseViewActions,
  parseViewDeclare,
  parseViewFilter,
  parseViewSearchBar,
  resolveViewActionShortcuts,
} from './view'

test('parseViewSearchBar validates, clips, and accepts null', () => {
  expect(parseViewSearchBar(null)).toEqual({ ok: true, value: null })
  expect(parseViewSearchBar('bad')).toEqual({ ok: false })
  expect(parseViewSearchBar({ throttle: 'not-a-duration' })).toEqual({ ok: false })
  expect(parseViewSearchBar({ loading: 'yes' })).toEqual({ ok: false })

  const longPlaceholder = 'a'.repeat(VIEW_LIMITS.placeholder + 20)
  const parsed = parseViewSearchBar({
    placeholder: `  ${longPlaceholder}  `,
    text: 'hello',
    loading: true,
    throttle: '120ms',
    keys: false,
  })
  expect(parsed).toEqual({
    ok: true,
    value: {
      placeholder: 'a'.repeat(VIEW_LIMITS.placeholder),
      text: 'hello',
      loading: true,
      throttle: '120ms',
      keys: false,
    },
  })
})

test('parseViewFilter enforces item and section quotas', () => {
  expect(parseViewFilter(null)).toEqual({ ok: true, value: null })
  expect(parseViewFilter({ items: [] })).toEqual({ ok: false })

  const items = Array.from({ length: 60 }, (_, index) => ({
    value: `v${index}`,
    title: `Option ${index}`,
    section: `Section ${index % 8}`,
  }))
  const parsed = parseViewFilter({ tooltip: '类型', value: 'v0', items })
  expect(parsed.ok).toBe(true)
  if (!parsed.ok || !parsed.value) return
  expect(parsed.value.items.length).toBe(VIEW_LIMITS.filterItems)
  const sections = new Set(parsed.value.items.map((item) => item.section).filter(Boolean))
  expect(sections.size).toBe(VIEW_LIMITS.filterSections)
})

test('parseViewActions enforces quotas and style whitelist', () => {
  expect(parseViewActions(null)).toEqual({ ok: true, value: null })
  expect(parseViewActions([{ title: 'Bad', style: 'primary' }])).toEqual({ ok: false })

  const list = Array.from({ length: 20 }, (_, index) => ({
    title: `Action ${index}`,
    style: index === 0 ? 'destructive' : 'regular',
  }))
  const parsed = parseViewActions(list)
  expect(parsed.ok).toBe(true)
  if (!parsed.ok || !parsed.value) return
  expect(parsed.value.length).toBe(VIEW_LIMITS.actions)
  expect(parsed.value[0]?.style).toBe('destructive')
})

test('parseViewDeclare checks kind and positive integer rev', () => {
  expect(parseViewDeclare({ kind: 'unknown', rev: 1, value: null }).ok).toBe(false)
  expect(parseViewDeclare({ kind: 'searchBar', rev: 0, value: null }).ok).toBe(false)
  expect(parseViewDeclare({ kind: 'searchBar', rev: 1.5, value: null }).ok).toBe(false)
  expect(parseViewDeclare({ kind: 'searchBar', rev: 1, value: { placeholder: 'Search' } })).toEqual({
    ok: true,
    kind: 'searchBar',
    rev: 1,
    value: { placeholder: 'Search' },
  })
})

test('resolveViewActionShortcuts assigns primary/secondary and reports conflicts', () => {
  const { bindings, conflicts } = resolveViewActionShortcuts([
    { title: 'Disabled', disabled: true },
    { title: 'Open' },
    { title: 'Copy' },
    { title: 'Conflict Reserved', shortcut: 'mod+k' },
    { title: 'Conflict Duplicate', shortcut: 'mod+enter' },
    { title: 'Conflict Invalid', shortcut: 'a' },
    { title: 'Custom', shortcut: 'mod+d' },
  ])

  expect(bindings).toEqual([
    { index: 1, keystroke: 'enter', implicit: true },
    { index: 2, keystroke: 'mod+enter', implicit: true },
    { index: 6, keystroke: 'mod+d', implicit: false },
  ])
  expect(conflicts).toEqual([
    { index: 3, shortcut: 'mod+k', reason: 'reserved' },
    { index: 4, shortcut: 'mod+enter', reason: 'duplicate' },
    { index: 5, shortcut: 'a', reason: 'invalid' },
  ])
  expect(normalizeViewShortcut('Tab')).toBe('tab')
  expect(normalizeViewShortcut('x')).toBeNull()
})

test('hostRpcsFor only grants view.declare to foreground view mode', () => {
  expect(hostRpcsFor({}, false, 'view')).toContain('view.declare')
  expect(hostRpcsFor({}, true, 'view')).not.toContain('view.declare')
  expect(hostRpcsFor({}, false, 'no-view')).not.toContain('view.declare')
  expect(hostRpcsFor({}, false, 'menu-bar')).not.toContain('view.declare')
  expect(hostRpcsFor({}, false, 'service')).not.toContain('view.declare')
})

test('parseMenuBarResult supports section, separator, and tooltip', () => {
  const parsed = parseMenuBarResult({
    tooltip: 'Status',
    menu: [
      { section: 'Group A' },
      { id: 'item1', title: 'Item 1', tooltip: 'Item hint' },
      { separator: true },
      { id: 'item2', title: 'Item 2' },
    ],
  })
  expect(parsed).toEqual({
    tooltip: 'Status',
    menu: [
      { section: 'Group A' },
      { id: 'item1', title: 'Item 1', tooltip: 'Item hint' },
      { separator: true },
      { id: 'item2', title: 'Item 2' },
    ],
  })
})
