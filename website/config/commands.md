# 命令配置

每条命令是 `plugin.json` 的 `commands[]` 中的一项，配一个入口文件；入口怎么写取决于 `mode`。

```json
{
  "name": "format",
  "title": "Format JSON",
  "subtitle": "格式化、压缩 JSON",
  "description": "更长的说明",
  "icon": "👋",
  "mode": "view",
  "entry": "src/Format.tsx",
  "keywords": ["json", "format", "格式化"],
  "trigger": { "type": "text", "match": { "pattern": "^\\s*[\\[{]", "minLength": 2 } },
  "arguments": [],
  "preferences": [],
  "schedule": { "interval": "5m", "concurrency": "drop" },
  "timeout": "10s",
  "disabledByDefault": false,
  "platforms": ["macos", "windows", "linux"]
}
```

## name

- **类型**：`string`
- **必填**：是

命令名，小写字母、数字、`-`；插件内不能重复。搜索结果是 `<插件id>:<命令名>`，`launchCommand` 也用它定位命令。

## title

- **类型**：`string`
- **必填**：是

搜索结果里显示的标题。

## subtitle

- **类型**：`string`
- **必填**：否

结果列表副标题；运行时可以用 `updateCommandMetadata({ subtitle })` 更新。

## description

- **类型**：`string`
- **必填**：否

详细描述，也参与搜索匹配。

## icon

- **类型**：`string`
- **必填**：否

命令图标；缺省用插件的 `icon`。

## mode

- **类型**：`'view' | 'no-view' | 'menu-bar' | 'service' | 'widget'`
- **必填**：是

命令的运行方式：

| 模式 | 用途 | 界面 | 生命周期 |
| --- | --- | --- | --- |
| `view` | 在启动器里打开交互界面 | 有（`mount` 一个 TSX 组件） | 打开时加载，按 Esc 或关闭后卸载 |
| `no-view` | 执行一次并返回结果 | 无 | 运行结束或超时后卸载 |
| `menu-bar` | 托盘菜单项，返回标题/图标/菜单 | 无（结果值描述托盘状态） | 启动时运行一次，点击菜单项重新运行 |
| `service` | 插件加载后常驻的后台服务 | 无 | 插件加载时启动，重载/卸载时停止 |
| `widget` | 由 `widgets` 声明，不在 `commands` 里写 | 小组件窗口 | 随小组件打开/刷新重新加载 |

各模式的入口写法与结果见 [结果与错误](/api/results) 与 [示例](/resources/examples)。

## entry

- **类型**：`string`
- **必填**：是

入口文件路径（相对插件根目录），不能以 `/` 开头或包含 `..`。

## keywords

- **类型**：`string[]`
- **必填**：否

搜索关键词；中文会自动支持拼音匹配。关键词只用于搜索，和触发器无关。

## trigger

- **类型**：`Trigger | Trigger[]`（单个对象或数组）
- **必填**：否

上下文触发器，决定命令在什么上下文里出现：`text`、`files`、`image`、`window`。`trigger` 也可以写成数组，同类型触发器按顺序匹配、命中第一个即止；一条命令每次只出现一条触发结果。字段见 [触发器配置](/config/triggers)。

## arguments

- **类型**：`Field[]`
- **必填**：否

运行前在启动器里填写的参数，字段见 [参数与偏好](/config/fields)。

## preferences

- **类型**：`Field[]`
- **必填**：否

命令级偏好，覆盖插件级同名项；字段见 [参数与偏好](/config/fields)。

## schedule

- **类型**：`{ interval: string; concurrency?: 'replace' | 'queue' | 'drop' }`
- **必填**：否
- **默认值**：`concurrency: 'drop'`

定时后台运行（仅 `no-view` / `menu-bar`）：

| 字段 | 说明 |
| --- | --- |
| `interval` | 间隔，`30s`、`15m`、`2h` 这类写法；最短 1 分钟 |
| `concurrency` | 上一次未结束时：`drop` 跳过本次、`replace` 取消旧的、`queue` 排队 |

## timeout

- **类型**：`string`
- **必填**：否
- **默认值**：`30s`

超时时间，格式 `30s`、`5m`、`1h`。超时后宿主停止当前运行并以 `timeout` 错误结束。`service` 不设超时。

## disabledByDefault

- **类型**：`boolean`
- **必填**：否
- **默认值**：`false`

默认停用，由用户在设置里开启。

## platforms

- **类型**：`('macos' | 'windows' | 'linux')[]`
- **必填**：否

只在列出的平台索引和运行；不填为全部平台。
