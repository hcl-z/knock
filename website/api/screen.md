# 屏幕与输入

从 `knock-sdk` 导入；读取显示器与光标位置、截屏、取色，以及模拟键盘和鼠标输入。

```ts
import {
  getAllDisplays,
  getPrimaryDisplay,
  getCursorScreenPoint,
  screenCapture,
  captureDisplay,
  screenColorPick,
  simulateKeyboardTap,
  simulateMouseMove,
  simulateMouseClick,
  simulateMouseDoubleClick,
  simulateMouseRightClick,
  simulateMouseDrag,
} from 'knock-sdk'
```

## 速查表

| API | 返回 | 需要 capability | 平台 |
| --- | --- | --- | --- |
| `getAllDisplays()` | `Promise<DisplayInfo[]>` | `screen` | macOS |
| `getPrimaryDisplay()` | `Promise<DisplayInfo \| null>` | `screen` | macOS |
| `getCursorScreenPoint()` | `Promise<{ x, y }>` | `screen` | macOS |
| `screenCapture(options?)` | `Promise<string>` | `screen.capture` | macOS |
| `captureDisplay(display, rect?)` | `Promise<string>` | `screen.capture` | macOS |
| `screenColorPick()` | `Promise<string \| null>` | `screen.colorPick` | macOS |
| `simulateKeyboardTap(key, ...modifiers)` | `Promise<void>` | `screen.input` | macOS |
| `simulateMouseMove(x, y)` | `Promise<void>` | `screen.input` | macOS |
| `simulateMouseClick(x, y, button?)` | `Promise<void>` | `screen.input` | macOS |
| `simulateMouseDoubleClick(x, y)` | `Promise<void>` | `screen.input` | macOS |
| `simulateMouseRightClick(x, y)` | `Promise<void>` | `screen.input` | macOS |
| `simulateMouseDrag(fromX, fromY, toX, toY)` | `Promise<void>` | `screen.input` | macOS |

`getCursorPosition` 是 `getCursorScreenPoint` 的别名。`screen` 能力声明方式：

```json
{
  "capabilities": {
    "screen": { "capture": true, "colorPick": true, "input": true }
  }
}
```

- 只声明 `"screen": {}` 时只能读取显示器信息与光标位置。
- `capture`、`colorPick`、`input` 分别对应截屏、取色、模拟键鼠；未声明的子项返回 `capability-denied`。
- 屏幕能力在后台运行（`service` / `schedule` / `background: true`）时不可用。
- 其他平台目前返回 `unsupported`。

## 坐标与显示器

- 光标、鼠标事件使用**全局屏幕坐标**：主显示器左上角为 `(0, 0)`，向右、向下为正。
- `DisplayInfo.bounds` 与 `workArea` 是全局屏幕坐标；`workArea` 扣除了菜单栏和 Dock。
- `screenCapture` / `captureDisplay` 的 `rect` 是**相对目标显示器左上角的点（points）**；省略时截取整个显示器。

```ts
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
```

## getAllDisplays / getPrimaryDisplay

- **类型**：`() => Promise<DisplayInfo[]>`
- **需要 capability**：`screen`

列出当前激活的显示器，主显示器排在第一位。

```ts
const displays = await getAllDisplays()
const primary = await getPrimaryDisplay()
```

## getCursorScreenPoint

- **类型**：`() => Promise<{ x: number; y: number }>`
- **需要 capability**：`screen`

当前鼠标指针的全局坐标。

```ts
const point = await getCursorScreenPoint()
```

## screenCapture / captureDisplay

- **类型**：
  - `screenCapture(options?: { display?: number; rect?: ScreenRect }) => Promise<string>`
  - `captureDisplay(display: number | DisplayInfo, rect?: ScreenRect) => Promise<string>`
- **需要 capability**：`screen.capture`
- **返回**：PNG 的 data URL（`data:image/png;base64,...`），可直接传给 `Image` 的 `src`

`options.display` 或 `captureDisplay` 的 `display` 是 `DisplayInfo.id`；省略时截取主显示器。

```ts
const displays = await getAllDisplays()
const full = await captureDisplay(displays[0])
const corner = await screenCapture({ display: displays[0].id, rect: { x: 0, y: 0, width: 320, height: 200 } })
```

- **macOS 权限**：需要系统设置里的「屏幕录制」授权；首次调用会请求授权，未授权时抛 `unsupported`。截图体积可能较大，注意只截需要的区域。
- **返回 data URL 会占用内存**：把结果用于 `Image` 或上传前考虑压缩尺寸。

## screenColorPick

- **类型**：`() => Promise<string | null>`
- **需要 capability**：`screen.colorPick`
- **返回**：`#rrggbb` 十六进制颜色；用户取消返回 `null`

打开系统吸管取色器，用户点击屏幕任意位置后返回该点的 sRGB 颜色。取色期间宿主会暂时隐藏启动器窗口，取完或取消后自动恢复。

```ts
const hex = await screenColorPick()
if (hex) await copyText(hex)
```

在 no-view 命令里直接调用即可：

```ts
void runNoView(async () => {
  const hex = await screenColorPick()
  if (!hex) return ok('已取消取色')
  await copyText(hex)
  return ok(`已复制 ${hex}`)
})
```

## simulateKeyboardTap

- **类型**：`(key: string, ...modifiers: KeyboardModifier[]) => Promise<void>`
- **需要 capability**：`screen.input`
- **修饰键**：`'cmd'` / `'command'`、`'shift'`、`'alt'` / `'option'`、`'ctrl'` / `'control'`、`'fn'`
- **按键名**：小写字母与数字（`a`–`z`、`0`–`9`）、标点（`-`、`=`、`[`、`]`、`\`、`;`、`'`、`,`、`.`、`/`、`` ` ``）、`enter` / `return`、`tab`、`space`、`backspace` / `delete`、`escape` / `esc`、`forwarddelete`、`home`、`end`、`pageup`、`pagedown`、`up` / `down` / `left` / `right`、`f1`–`f12`

```ts
await simulateKeyboardTap('c', 'cmd')
await simulateKeyboardTap('enter')
await simulateKeyboardTap('a', 'cmd', 'shift')
```

- **macOS 权限**：需要「辅助功能」授权（与合成粘贴相同）；未授权时请求授权并抛 `unsupported`。
- 组合键按一次按下并抬起发送，不保持按住状态。

## 鼠标模拟

- **需要 capability**：`screen.input`

```ts
await simulateMouseMove(200, 300)
await simulateMouseClick(200, 300)
await simulateMouseClick(200, 300, 'middle')
await simulateMouseDoubleClick(200, 300)
await simulateMouseRightClick(200, 300)
await simulateMouseDrag(200, 300, 500, 300)
```

| API | 说明 |
| --- | --- |
| `simulateMouseMove(x, y)` | 移动指针到全局坐标 `(x, y)` |
| `simulateMouseClick(x, y, button?)` | 在 `(x, y)` 点击；`button` 为 `'left'`（默认）、`'right'`、`'middle'` |
| `simulateMouseDoubleClick(x, y)` | 左键双击 |
| `simulateMouseRightClick(x, y)` | 右键单击 |
| `simulateMouseDrag(fromX, fromY, toX, toY)` | 左键从起点拖到终点，中途分步发送拖动事件 |

- 鼠标事件同样需要「辅助功能」授权；未授权时抛 `unsupported`。
- 这些事件发送到当前系统输入流，会影响前台应用；在自动化类插件里执行前请确认当前焦点和坐标。
