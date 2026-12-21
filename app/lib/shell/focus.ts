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
