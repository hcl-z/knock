import { expect, test } from 'nsh/test'
import { planHotkeys, validateHotkey } from './hotkey-plan'

test('plans launcher and command hotkeys', () => {
  const plan = planHotkeys(
    ['⌥', 'Space'],
    {
      'a:run': ['⌘', '⇧', 'V'],
      'b:open': ['⌘', 'O'],
    },
    ['a:run', 'b:open', 'c:unset'],
    'mod+shift+space',
    { 'a:run': '运行', 'b:open': '打开' },
  )
  expect(plan.launcher).toBe('alt+space')
  expect(plan.launcherError).toBe('')
  expect(plan.entries).toEqual([
    { id: 'a:run', shortcut: 'mod+shift+v' },
    { id: 'b:open', shortcut: 'mod+o' },
  ])
  expect(plan.errors).toEqual({})
})

test('reports invalid, reserved, duplicate and conflicting hotkeys with owners', () => {
  const plan = planHotkeys(
    ['⌥', 'Space'],
    {
      'a:run': ['⌘', '⇧', 'V'],
      'b:dup': ['⌘', '⇧', 'V'],
      'c:launcher': ['⌥', 'Space'],
      'd:actions': ['⌘', 'K'],
      'e:bad': ['⌘'],
      'f:bad2': ['⌘', 'A', 'B'],
    },
    ['a:run', 'b:dup', 'c:launcher', 'd:actions', 'e:bad', 'f:bad2'],
    'mod+shift+space',
    { 'a:run': '运行', 'b:dup': '重复命令', 'c:launcher': '启动器命令' },
  )
  expect(plan.entries).toEqual([{ id: 'a:run', shortcut: 'mod+shift+v' }])
  expect(plan.errors).toEqual({
    'b:dup': '已被「运行」使用',
    'c:launcher': '已被「全局快捷键」使用',
    'd:actions': '已被「操作面板」使用',
    'e:bad': '快捷键无效',
    'f:bad2': '快捷键无效',
  })
})

test('falls back to the default launcher shortcut when invalid or reserved', () => {
  const invalid = planHotkeys(['⌘'], {}, [], 'mod+shift+space')
  expect(invalid.launcher).toBe('mod+shift+space')
  expect(invalid.launcherError).toBe('快捷键无效')

  const reserved = planHotkeys(['⌘', 'K'], { 'a:run': ['⌘', '⇧', 'K'] }, ['a:run'], 'mod+shift+space')
  expect(reserved.launcher).toBe('mod+shift+space')
  expect(reserved.launcherError).toBe('已被「操作面板」使用')
  expect(reserved.entries).toEqual([{ id: 'a:run', shortcut: 'mod+shift+k' }])
})

test('validates candidate hotkeys against own conflicts and reserved shortcuts', () => {
  const commands = ['a:run', 'b:open']
  const hotkeys = { 'a:run': ['⌘', '⇧', 'V'] }
  const titles = { 'a:run': '运行', 'b:open': '打开' }
  expect(validateHotkey(['⌥', 'Space'], 'launcher', ['⌘', '⇧', 'Space'], hotkeys, commands)).toBeNull()
  expect(validateHotkey(['⌘', 'K'], 'launcher', ['⌘', '⇧', 'Space'], hotkeys, commands)).toBe('已被「操作面板」使用')
  expect(validateHotkey(['⌘', 'Q'], 'launcher', ['⌘', '⇧', 'Space'], hotkeys, commands)).toBeNull()
  expect(validateHotkey(['⌘', '⇧', 'V'], 'launcher', ['⌘', '⇧', 'Space'], hotkeys, commands, 'mod+shift+space', titles)).toBe('已被「运行」使用')
  expect(validateHotkey(['⌘', '⇧', 'Space'], { id: 'b:open' }, ['⌘', '⇧', 'Space'], hotkeys, commands)).toBe('已被「全局快捷键」使用')
  expect(validateHotkey(['⌘', '⇧', 'V'], { id: 'b:open' }, ['⌘', '⇧', 'Space'], hotkeys, commands, 'mod+shift+space', titles)).toBe('已被「运行」使用')
  expect(validateHotkey(['⌥', 'Shift', 'J'], { id: 'b:open' }, ['⌘', '⇧', 'Space'], hotkeys, commands)).toBeNull()
  expect(validateHotkey(['⌘'], { id: 'b:open' }, ['⌘', '⇧', 'Space'], hotkeys, commands)).toBe('快捷键无效')
  // same command can keep its own shortcut
  expect(validateHotkey(['⌘', '⇧', 'V'], { id: 'a:run' }, ['⌘', '⇧', 'Space'], hotkeys, commands)).toBeNull()
})
