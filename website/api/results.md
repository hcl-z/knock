# 结果与错误

命令通过 `report(result)` 或 `runNoView(handler)` 回传结果。结果形状：

```ts
type PluginResult<T = unknown> =
  | { ok: true; value: T; effect?: PluginEffect }
  | { ok: false; error: PluginError }
```

## ok

- **类型**：`<T>(value: T, effect?: PluginEffect) => PluginResult<T>`
- **需要 capability**：无

构造成功结果。`value` 是字符串时会作为提示文案显示（缺省用命令标题）：

```ts
import { ok } from 'knock-sdk'

return ok('已复制到剪贴板')
return ok(null, { closeLauncher: true })
```

## fail

- **类型**：`(code: PluginErrorCode | string, message: string, extra?: Partial<PluginError>) => PluginResult<never>`
- **需要 capability**：无

构造失败结果；`message` 以错误样式提示：

```ts
return fail('invalid-arguments', '缺少 path 参数')
```

## report

- **类型**：`(result: PluginResult) => Promise<void>`
- **需要 capability**：无

回传结果。view 命令可以在任意时刻多次调用，用来弹提示或触发效果而不关闭视图：

```ts
await report(ok(null, { toast: { text: '已保存' } }))
```

## runNoView

- **类型**：`(handler: (context: PluginCommandContext) => Promise<PluginResult> | PluginResult) => Promise<void>`
- **需要 capability**：无

no-view / menu-bar / service 等无界面入口的包装：执行处理函数并把结果回传给宿主；抛出的异常自动转成 `failed` 错误。

```ts
import { runNoView, ok, fail } from 'knock-sdk'

void runNoView(async (context) => {
  if (!context.arguments.path) return fail('invalid-arguments', '缺少 path')
  return ok('完成')
})
```

## PluginResult 与展示

| 情况 | 宿主行为 |
| --- | --- |
| `ok: true`，`value` 是字符串 | 以 `value` 为文案弹成功提示 |
| `ok: true`，带 `effect.toast` | 用 `effect.toast` 的文案与色调 |
| `ok: false` | 以 `error.message` 弹错误提示 |
| no-view 命令结束 | 关闭对应后台运行；view 命令不关闭 |
| 窗口隐藏时 | 提示同时发系统通知 |
| `effect.close` / `closeLauncher` / `paste` | 关闭视图 / 隐藏启动器 / 粘贴（见下） |

## PluginEffect

结果里可选的效果声明，宿主按白名单解析并执行；不认识的字段会被忽略（旧宿主不报错）。

### close

- **类型**：`boolean`
- **说明**：关闭命令视图，回到启动器搜索框（view 命令）

### closeLauncher

- **类型**：`boolean`
- **说明**：关闭命令视图并隐藏启动器

### hideWindow

- **类型**：`boolean`
- **说明**：隐藏启动器窗口，保留当前视图继续运行（通常配合 `showWindow`）

### showWindow

- **类型**：`boolean`
- **说明**：重新显示并聚焦启动器窗口

### restoreFocus

- **类型**：`boolean`
- **说明**：隐藏后把焦点还给唤起启动器前的应用

### paste

- **类型**：`boolean`
- **说明**：关闭并隐藏启动器、还焦点，然后向目标应用发送一次粘贴（macOS 支持合成按键，其他平台退化）

### toast

- **类型**：`{ text: string; tone?: 'ok' | 'err' }`
- **说明**：用指定文案和色调弹提示，替代默认的结果文案

### hud

- **类型**：`{ title: string; message?: string }`
- **说明**：轻提示：关闭启动器后显示；无悬浮窗时降级为系统通知

### openSettings

- **类型**：`boolean`
- **说明**：关闭当前视图并打开该插件的设置页

### run

- **类型**：`{ pluginId?: string; command: string; arguments?: Record<string, string | boolean>; context?: Record<string, unknown>; background?: boolean }`
- **说明**：关闭当前视图并运行另一条命令；`context` 写入目标命令的 `launchContext`；目标不存在时返回 `not-found`

### metadata

- **类型**：`{ subtitle?: string | null }`
- **说明**：更新该命令在启动器里的副标题（`null` 清除）

### notify

- **类型**：`{ title: string; body?: string; id?: string }`
- **说明**：宿主代发系统通知（有 `notifications` 能力也可直接用 `showNotification`）

## PluginError

失败结果里的错误对象：

```ts
type PluginError = {
  code: PluginErrorCode | (string & {})
  message: string
  pluginId?: string
  commandName?: string
  retryable?: boolean
}
```

后台 API（`/api/host`、`/api/system`、`/api/clipboard`、`/api/storage`）失败时抛出的也是这个形状，可以直接在 `catch` 里判断 `code`。

| 错误码 | 含义 | 常见来源 |
| --- | --- | --- |
| `capability-denied` | 没有声明对应 capability | 底层错误 `ERR_ACCESS_DENIED`、宿主权限检查失败 |
| `unsupported` | 平台或宿主版本不支持 | 底层错误 `ERR_FEATURE_UNAVAILABLE_ON_PLATFORM` |
| `not-found` | 目标不存在 | 找不到路径、没有选中文本、命令不存在 |
| `invalid-arguments` | 参数不合法 | 参数解析、插件自己校验失败 |
| `cancelled` | 用户取消或命令被终止 | 关闭视图、取消操作 |
| `timeout` | 超过 `timeout` 时间 | no-view / menu-bar / 调度运行 |
| `conflict` | 状态冲突 | 文档数据库 `_rev` 不一致 |
| `invalid-output` | 输出不符合约定 | 工具/资源输出校验 |
| `failed` | 其他失败 | 未分类异常 |

SDK 对底层错误的映射：`ERR_ACCESS_DENIED` → `capability-denied`，`ERR_FEATURE_UNAVAILABLE_ON_PLATFORM` → `unsupported`，`ERR_NSH_HOST_ERROR` → `failed`。

```ts
import { PluginError, getSelectedText } from 'knock-sdk'

try {
  await getSelectedText()
} catch (error) {
  const err = error as PluginError
  if (err.code === 'not-found') showToast({ title: '没有选中文本', tone: 'err' })
}
```

## 菜单栏命令的返回值

`menu-bar` 命令的成功结果 `value` 用来描述托盘状态：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `title` | string | 托盘菜单栏上显示的文字（可选） |
| `icon` | string | 图标，包内路径或图片 URL（可选） |
| `tooltip` | string | 悬停提示（可选） |
| `menu` | MenuBarItem[] | 托盘菜单项列表（可选） |

`MenuBarItem` 形状：

| 形状 | 说明 |
| --- | --- |
| `{ id, title, icon?, shortcut?, disabled?, checked? }` | 可点击菜单项 |
| `{ type: 'separator' }` | 分隔线 |
| `{ type: 'section', title?, items }` | 分组 |
| `{ id?, title, icon?, items }` | 子菜单 |

用户点击菜单项时，宿主把 `{ id }` 作为 `menu` 事件发给运行中的命令实例（`onEvent('menu', handler)`）；若实例已结束，则以 `arguments.menuAction = id` 重新运行该命令。
