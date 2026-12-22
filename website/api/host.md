# 反馈与窗口

从 `knock-sdk` 导入；这些 API 都不需要 capability，所有函数返回 Promise。失败时抛带 `code` 的 `PluginError`（见 [结果与错误](/api/results#pluginerror)）。

```ts
import { showToast, closeLauncher } from 'knock-sdk'
```

## showToast

- **类型**：`(options: string | { title?: string; message?: string; tone?: 'ok' | 'err' }) => Promise<void>`
- **需要 capability**：无

在启动器上弹轻提示，不关闭当前视图。

| 参数 | 说明 |
| --- | --- |
| `title` / 字符串 | 提示主文案 |
| `message` | 补充文案（可选） |
| `tone` | `'ok'`（默认）或 `'err'` |

```ts
showToast('已保存')
showToast({ title: '保存失败', message: error.message, tone: 'err' })
```

## showHUD

- **类型**：`(title: string, options?: { message?: string; tone?: 'ok' | 'err' }) => Promise<void>`
- **需要 capability**：无

关闭启动器后在底部显示轻提示；没有悬浮窗可用时降级为系统通知。

```ts
await showHUD('已复制到剪贴板')
```

## confirm

- **类型**：`(options: ConfirmOptions) => Promise<boolean>`
- **需要 capability**：无

弹出系统确认框（`AlertDialog`），确认返回 `true`，取消或关闭返回 `false`。

| 参数 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `title` | string | 必填 | 标题 |
| `message` | string | — | 说明 |
| `confirmLabel` | string | `确定` | 确认按钮文案 |
| `cancelLabel` | string | `取消` | 取消按钮文案 |
| `destructive` | boolean | `false` | 确认按钮使用危险样式 |

```ts
if (await confirm({ title: '清空历史？', message: '这个操作无法撤销。', destructive: true, confirmLabel: '清空' })) {
  await clearAll()
}
```

系统确认框不可用时抛 `unsupported`；需要插件内自定义弹窗时自己用 `View` 画浮层。

## closeView

- **类型**：`() => Promise<void>`
- **需要 capability**：无

关闭当前命令视图，回到启动器搜索框。

```ts
await closeView()
```

## popToRoot

- **类型**：`() => Promise<void>`
- **需要 capability**：无

`closeView()` 的别名。

## closeLauncher

- **类型**：`(options?: { restoreFocus?: boolean; toast?: string; tone?: 'ok' | 'err' }) => Promise<void>`
- **需要 capability**：无

关闭命令视图并隐藏启动器。

| 参数 | 说明 |
| --- | --- |
| `restoreFocus` | 把焦点还给唤起启动器前的应用 |
| `toast` | 关闭前显示的提示文案（可选） |
| `tone` | 提示色调 |

```ts
await closeLauncher()
await closeLauncher({ restoreFocus: true })
await closeLauncher({ toast: '完成', tone: 'ok' })
```

## hideWindow

- **类型**：`() => Promise<void>`
- **需要 capability**：无

隐藏启动器窗口，但保持当前命令视图和插件继续运行；适合取色、截屏等需要让出屏幕的操作。与 `closeLauncher` 不同，它不会关闭视图。

```ts
await hideWindow()
const hex = await screenColorPick()
await showWindow()
```

## showWindow

- **类型**：`() => Promise<void>`
- **需要 capability**：无

重新显示并聚焦之前用 `hideWindow` 隐藏的启动器窗口，保留当前视图。

```ts
await showWindow()
```

## openPluginSettings

- **类型**：`() => Promise<void>`
- **需要 capability**：无

关闭当前视图，打开 Knock 设置里的该插件设置页。

## launchCommand

- **类型**：`(options: LaunchCommandOptions) => Promise<void>`
- **需要 capability**：无

运行另一条命令（本插件或其他插件）；当前视图会先关闭。

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `command` | string | 目标命令名（必填） |
| `pluginId` | string | 目标插件 id；省略时是本插件 |
| `arguments` | Record<string, string \| boolean> | 目标命令参数 |
| `context` | Record<string, unknown> | 传给目标命令 `commandContext().launchContext` 的任意 JSON |
| `background` | boolean | 不打开界面，后台运行（仅对 no-view / menu-bar 有意义） |

```ts
await launchCommand({ command: 'detail', arguments: { id: '42' }, context: { from: 'list' } })
```

目标命令不存在时抛 `not-found`；参数校验失败抛 `invalid-arguments`。`launchCommand` 先向宿主校验目标，再关闭当前视图并启动目标。

## updateCommandMetadata

- **类型**：`(metadata: { subtitle: string | null }) => Promise<void>`
- **需要 capability**：无

更新当前命令在启动器里的副标题；传 `null` 清除。

```ts
await updateCommandMetadata({ subtitle: '上次同步：2 分钟前' })
```
