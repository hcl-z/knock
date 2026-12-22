# 上下文与运行时

从 `knock-sdk` 导入：命令上下文、参数与偏好读取、环境信息，以及再导出的运行时原语。

## commandContext

- **类型**：`<TInput = PluginInput>() => PluginCommandContext<TInput>`
- **需要 capability**：无

启动命令时宿主传入的参数。在入口模块顶层调用一次即可：

```ts
import { commandContext } from 'knock-sdk'

const context = commandContext()
// context.pluginId、context.commandName、context.mode、context.arguments、
// context.preferences、context.input、context.background、context.launchContext
```

带泛型时 `input` 按声明的触发器类型收窄；命令声明了多个不同类型的触发器时 `input` 是它们的联合类型（`PluginInput`），需要在代码里按类型判断（见 [触发器配置](/config/triggers#读取输入)）：

```ts
const text = commandContext<string>().input ?? ''
const files = commandContext<TriggerFile[]>().input ?? []
```

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `pluginId` | string | 插件 id |
| `commandName` | string | 命令名；widget 为 `widget:<name>` |
| `mode` | string | `view` / `no-view` / `menu-bar` / `service` / `widget` |
| `arguments` | `Record<string, string \| boolean>` | 参数值 |
| `preferences` | `Record<string, string \| boolean>` | 偏好值（命令级覆盖插件级） |
| `input` | `TInput \| null`（默认 `PluginInput`） | 触发器带来的输入：text 为 `string`、files 为 `TriggerFile[]`、image 为 `ImageInput`、window 为 `WindowInput`；普通搜索或 `launchCommand` 启动时为 `null`，见 [触发器配置](/config/triggers#读取输入) |
| `background` | boolean | 是否后台/定时运行 |
| `launchContext` | `Record<string, unknown>` | 另一条命令通过 `launchCommand` 传来的上下文 |

## getPreferenceValues

- **类型**：`<T extends Record<string, string | boolean>>() => T`
- **需要 capability**：无

读取合并后的偏好值（插件级 + 命令级）：

```ts
const prefs = getPreferenceValues<{ indent: string; autoCopy: boolean }>()
```

## getArguments

- **类型**：`<T extends Record<string, string | boolean>>() => T`
- **需要 capability**：无

读取命令参数值：

```ts
const args = getArguments<{ path?: string }>()
```

## environment

- **类型**：只读对象
- **需要 capability**：无

启动时确定的环境信息：

```ts
import { environment } from 'knock-sdk'

environment.pluginId      // 'com.example.hello'
environment.commandName   // 'hello'
environment.mode          // 'view'
environment.background    // false
environment.launchType    // 'user' | 'background' | 'menu' | 'trigger' | 'run' | 'deeplink'
environment.platform      // 'macos' | 'windows' | 'linux'
environment.appearance    // 'light' | 'dark'
environment.isDevelopment // false
environment.version       // Knock 版本，如 '1.0.0'
environment.dataDir       // 插件数据目录
environment.cacheDir      // 插件缓存目录
environment.homeDir       // 用户主目录
```

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `pluginId` / `commandName` / `mode` / `background` | string / boolean | 同 `commandContext()` |
| `launchType` | string | 启动来源：用户搜索、后台、菜单栏、触发、命令调用、deeplink |
| `platform` | `'macos' \| 'windows' \| 'linux'` | 当前平台 |
| `appearance` | `'light' \| 'dark'` | 系统外观 |
| `isDevelopment` | boolean | 是否开发构建 |
| `version` | string | Knock 版本 |
| `dataDir` / `cacheDir` / `homeDir` | string | 目录（读写需 `fs` / `storage` 能力） |

## signal

- **类型**：`<T>(value: T) => Signal<T>`（再导出 `signal`）

响应式状态：`count()` 读取，`count.set(v)` / `count.update(fn)` 写入。

```ts
import { signal } from 'knock-sdk'

const query = signal('')
query.set('json')
```

## computed

- **类型**：`<T>(fn: () => T) => Accessor<T>`（再导出 `computed`）

派生值，依赖的 signal 变化时重算。

## resource

- **类型**：`<T>(fetcher, options?) => Resource<T>`（再导出 `resource`）

异步数据源；配合 `Loading` / `ErrorBoundary` 或在 JSX 里读取状态。

## effect

- **类型**：`(fn: () => void | (() => void)) => void`（再导出 `effect`）

依赖变化时执行的副作用，返回的函数在清理时调用。

## mount

- **类型**：`<P extends object>(app: Component<P>, props?: P) => () => void`（再导出 `mount`）

挂载 view 命令的根组件：

```tsx
import { mount } from 'knock-sdk'
import { Text } from 'knock-sdk/ui'

function Hello() {
  return <Text>Hello</Text>
}

mount(Hello)
```

## keymap

- **类型**：`Keymap`（再导出 `keymap`）

快捷键绑定：

```ts
import { keymap } from 'knock-sdk'

keymap.bind('down', () => move(1), { when: 'always' })
keymap.bind('mod+p', () => togglePin(current()), { when: 'always' })
```

`keymap.bind(keystroke, handler, options)` 返回取消绑定的函数；选项：

| 选项 | 说明 |
| --- | --- |
| `when` | `'always'`：输入框聚焦时也触发；`'notEditing'`：输入框聚焦时不触发；默认按平台规则（输入框自己用的键不触发） |
| `repeat` | 按住时重复触发（默认 false） |
| `passThrough` | 触发后让按键继续传递（默认消费按键） |

快捷键写法：`mod`（macOS 为 Command，其他平台 Ctrl）、`cmd`、`ctrl`、`alt`、`shift` 加键名（`a`–`z`、数字、`enter`、`escape`、`backspace`、`up`、`down` 等）。
