import { nativeModule } from 'nsh'

export type FocusTarget = {
  pid: number
  bundle?: string | null
  name?: string | null
}

type NativeFocus = {
  current(): string
  activate(pid: number): boolean
  canPaste(): boolean
  paste(): boolean
  trusted?: () => boolean
  requestTrust?: () => boolean
  selectedText?: () => string
  selectedTextFor?: (pid: number) => string
  frontWindow?: () => string
  windowFor?: (pid: number) => string
  finderItems?: () => string
}

let nativeFocus: NativeFocus | null = null
try {
  nativeFocus = nativeModule<{ Focus: NativeFocus }>('plugins-native').Focus
} catch {}

let previous: FocusTarget | null = null
let suppressed = false
let pasteNoticeShown = false

function readCurrent(): { target: FocusTarget; self: boolean } | null {
  if (!nativeFocus) return null
  try {
    const raw = nativeFocus.current()
    if (!raw || raw === 'null') return null
    const parsed = JSON.parse(raw) as Record<string, unknown>
    if (!parsed || typeof parsed.pid !== 'number') return null
    return {
      target: {
        pid: parsed.pid,
        bundle: typeof parsed.bundle === 'string' ? parsed.bundle : null,
        name: typeof parsed.name === 'string' ? parsed.name : null,
      },
      self: parsed.self === true,
    }
  } catch {
    return null
  }
}

export function currentFrontAppName(): string {
  const current = readCurrent()
  if (!current || current.self) return ''
  return current.target.name ?? ''
}

export function activeTarget(): FocusTarget | null {
  if (previous) return previous
  const current = readCurrent()
  if (!current || current.self) return null
  return current.target
}

export function accessibilityTrusted(): boolean {
  if (!nativeFocus?.trusted) return false
  try {
    return nativeFocus.trusted() === true
  } catch {
    return false
  }
}

export function requestAccessibilityTrust(): boolean {
  if (!nativeFocus?.requestTrust) return false
  try {
    return nativeFocus.requestTrust() === true
  } catch {
    return false
  }
}

export function selectedTextFor(pid: number): string {
  if (!nativeFocus?.selectedTextFor) return ''
  try {
    return nativeFocus.selectedTextFor(pid) ?? ''
  } catch {
    return ''
  }
}

export type WindowTarget = {
  application: string
  title: string
}

export function windowFor(pid: number): WindowTarget | null {
  if (!nativeFocus?.windowFor) return null
  try {
    const raw = nativeFocus.windowFor(pid)
    if (!raw || raw === 'null') return null
    const parsed = JSON.parse(raw) as Record<string, unknown>
    if (!parsed || typeof parsed !== 'object') return null
    return {
      application: typeof parsed.application === 'string' ? parsed.application : '',
      title: typeof parsed.title === 'string' ? parsed.title : '',
    }
  } catch {
    return null
  }
}

export function finderSelectedPaths(): string[] {
  if (!nativeFocus?.finderItems) return []
  try {
    const raw = nativeFocus.finderItems()
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

export function capturePreviousApp() {
  suppressed = false
  const current = readCurrent()
  if (!current || current.self) return
  previous = current.target
}

export function suppressFocusRestore() {
  suppressed = true
}

export function allowFocusRestore() {
  suppressed = false
}

export function restorePreviousApp() {
  if (suppressed) {
    suppressed = false
    return
  }
  const target = previous
  previous = null
  if (!target || !nativeFocus) return
  const current = readCurrent()
  if (current && !current.self) return
  try {
    nativeFocus.activate(target.pid)
  } catch {}
}

export function canPaste(): boolean {
  if (!nativeFocus) return false
  try {
    return nativeFocus.canPaste() === true
  } catch {
    return false
  }
}

export function sendPaste(): boolean {
  if (!nativeFocus) return false
  try {
    return nativeFocus.paste() === true
  } catch {
    return false
  }
}

export function shouldNoticePaste(): boolean {
  if (pasteNoticeShown) return false
  pasteNoticeShown = true
  return true
}
