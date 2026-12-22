import { callHost, thrownError } from './protocol'

export type ScreenRect = { x: number; y: number; width: number; height: number }

export type DisplayInfo = {
  id: number
  primary: boolean
  bounds: ScreenRect
  workArea: ScreenRect
  pixelWidth: number
  pixelHeight: number
  scaleFactor: number
  name?: string
}

export type ScreenPoint = { x: number; y: number }

export type KeyboardModifier = 'cmd' | 'command' | 'shift' | 'alt' | 'option' | 'ctrl' | 'control' | 'fn'

export type MouseButton = 'left' | 'right' | 'middle'

export type CaptureOptions = {
  display?: number
  rect?: ScreenRect
}

export async function getAllDisplays(): Promise<DisplayInfo[]> {
  const result = await callHost<{ displays?: DisplayInfo[] }>('screen.displays', {})
  return Array.isArray(result?.displays) ? result.displays : []
}

export async function getPrimaryDisplay(): Promise<DisplayInfo | null> {
  const list = await getAllDisplays()
  return list.find((item) => item.primary) ?? list[0] ?? null
}

export async function getCursorScreenPoint(): Promise<ScreenPoint> {
  const result = await callHost<{ point?: ScreenPoint }>('screen.cursor', {})
  return result?.point ?? { x: 0, y: 0 }
}

export const getCursorPosition = getCursorScreenPoint

export async function screenCapture(options: CaptureOptions = {}): Promise<string> {
  const result = await callHost<{ dataUrl?: string }>('screen.capture', {
    ...(options.display !== undefined ? { display: options.display } : {}),
    ...(options.rect ? { rect: options.rect } : {}),
  })
  if (typeof result?.dataUrl !== 'string' || !result.dataUrl) {
    throw thrownError({ code: 'failed', message: '屏幕截图失败' })
  }
  return result.dataUrl
}

export async function captureDisplay(display: number | DisplayInfo, rect?: ScreenRect): Promise<string> {
  const id = typeof display === 'number' ? display : display.id
  return screenCapture({ display: id, ...(rect ? { rect } : {}) })
}

export async function screenColorPick(): Promise<string | null> {
  const result = await callHost<{ hex?: string | null }>('screen.colorPick', {})
  return typeof result?.hex === 'string' ? result.hex : null
}

export async function simulateKeyboardTap(key: string, ...modifiers: KeyboardModifier[]): Promise<void> {
  if (!key.trim()) throw thrownError({ code: 'invalid-arguments', message: '缺少按键名称' })
  await callHost('screen.keyboardTap', { key, modifiers })
}

export async function simulateMouseMove(x: number, y: number): Promise<void> {
  await callHost('screen.mouseMove', { x, y })
}

export async function simulateMouseClick(x: number, y: number, button: MouseButton = 'left'): Promise<void> {
  await callHost('screen.mouseClick', { x, y, button, count: 1 })
}

export async function simulateMouseDoubleClick(x: number, y: number): Promise<void> {
  await callHost('screen.mouseClick', { x, y, button: 'left', count: 2 })
}

export async function simulateMouseRightClick(x: number, y: number): Promise<void> {
  await callHost('screen.mouseClick', { x, y, button: 'right', count: 1 })
}

export async function simulateMouseDrag(fromX: number, fromY: number, toX: number, toY: number): Promise<void> {
  await callHost('screen.mouseDrag', { fromX, fromY, toX, toY })
}
