# 能力与权限

插件跑在 Knock 沙箱里：编译后的插件能做什么，由 manifest 的 `capabilities` 决定。没声明的能力一律不可用；调用时得到 `capability-denied` 错误，而不是静默失败。

```json
{
  "capabilities": {
    "clipboard": true,
    "storage": true,
    "network": { "hosts": ["api.example.com", "*.example.com"] },
    "fs": { "read": ["${homeDir}"], "write": ["${homeDir}", "${dataDir}"] },
    "host": ["reveal"]
  }
}
```

- 布尔型能力写 `true` 表示申请；不需要的能力直接省略（或写 `false`）。
- 对象型能力（`network`、`fs`、`windows`、`webview`）必须写清楚范围，范围外的请求会被拒绝。
- 插件市场安装时会展示申请的权限标签与风险等级；中等和高风险能力会要求用户确认。
- 首次使用某些能力（如 `clipboard`、`host`、`selection`）时，系统可能弹出授权提示。
- 静态 import 的资源（`asset:`）不需要 capability；网络图片需要 `network` 覆盖域名，`file:` 本地图片需要 `fs.read` 覆盖路径（见 [静态资源](/components/assets)）。

## clipboard

- **类型**：`boolean`
- **风险**：低
- **后台可用**：否

读写剪贴板文本与图片。对应 API：[剪贴板](/api/clipboard) 的 `copyText`、`copyImage`、`copyFiles`、`readText`、`readImage`、`readFiles`、`paste`。

## clipboardWatch

- **类型**：`boolean`
- **风险**：中
- **后台可用**：是

后台持续读剪贴板（剪贴板历史类插件）。自动包含 `clipboard` 的权限；声明后 `service` 等后台命令才能读剪贴板。

## picker

- **类型**：`boolean`
- **风险**：低
- **后台可用**：否

让用户选择文件、目录、图片、保存路径。对应 `pickFiles`、`pickFolder`、`pickImages`、`pickSavePath` 。

## storage

- **类型**：`boolean`
- **风险**：低
- **后台可用**：是

插件自己的键值存储与数据目录。对应 [存储](/api/storage) 的 `storage`、`PluginCache`、`PluginDatabase`；声明后自动授权 `${dataDir}` 读写，不需要额外写 `fs`。

## secureStorage

- **类型**：`boolean`
- **风险**：中
- **后台可用**：是

系统钥匙串存取密钥、Token。对应 `secureStorage`；`password` 偏好的值也存在这里。

## notifications

- **类型**：`boolean`
- **风险**：低
- **后台可用**：是

发送系统通知。对应 `showNotification` 。

## openUrl

- **类型**：`boolean`
- **风险**：低
- **后台可用**：否

用默认程序打开 URL。对应 `openUrl`、`open`（URL）。

## network

- **类型**：`{ hosts: string[] }`
- **风险**：中
- **后台可用**：是

访问声明的网络主机，作用于 `fetch`、每一跳重定向、远程图片/音视频、`Image.getSize`。

```json
{
  "network": {
    "hosts": ["api.example.com", "*.example.com", "localhost:8080"]
  }
}
```

`hosts` 支持精确主机、`*.example.com` 通配子域名（不含 `example.com` 本身）和 `host:port`。当前 manifest 只支持 `hosts`，更细的路径/方法控制暂未开放。

## fs

- **类型**：`{ read?: Root[]; write?: Root[] }`
- **风险**：中
- **后台可用**：是

读写声明的目录。对应 `fs/promises`、`openPath`、`trash`；文件触发器（`files`）要求声明 `fs.read`。

| 根 | 含义 |
| --- | --- |
| `${dataDir}` | 插件自己的数据目录（按插件 id 隔离） |
| `${pluginDir}` | 插件安装目录（只读用途） |
| `${homeDir}` | 用户主目录 |
| `${cacheDir}` | 插件自己的缓存目录 |

```json
{
  "fs": { "read": ["${homeDir}"], "write": ["${homeDir}", "${dataDir}", "${cacheDir}"] }
}
```

## host

- **类型**：`('reveal' | 'openPath' | 'openUrl')[]`
- **风险**：中
- **后台可用**：否

宿主 RPC 白名单：

| RPC | 对应 SDK | 说明 |
| --- | --- | --- |
| `reveal` | `showInFinder(path)` | 在文件管理器中显示文件（跨平台） |
| `openPath` | `openPath(path)` | 备用；SDK 默认走系统打开接口 |
| `openUrl` | `openUrl(url)` | 备用；SDK 默认走系统打开接口 |

宿主内部还会自动加入 `result`（回传结果）与 `log`（开发日志转发），不需要在 manifest 里写。

## windows

- **类型**：`{ kinds: ('normal' | 'panel' | 'menu-bar')[] }`
- **风险**：低
- **后台可用**：否

打开插件窗口（`Window`）。

## selection

- **类型**：`boolean`
- **风险**：中
- **后台可用**：否

读取当前前台应用、窗口标题、选中文本和访达选中项。对应 `getSelectedText`、`getSelectedFinderItems`、`getFrontmostApplication`、`getFrontmostWindow` 与 window 触发器。读取的是启动器唤起前的应用；macOS 通过 Accessibility（AXUIElement）读取选中文本与窗口标题，需要辅助功能授权，访达选中项用 Finder 脚本查询；其他平台返回 `unsupported`。

## apps

- **类型**：`boolean`
- **风险**：低
- **后台可用**：否

读取已安装应用列表与图标。对应 `getApplications` 与 `appPicker` 偏好；列表与图标来自 Shell 已加载的 App 索引，图标以 data URL 返回。

## webview

- **类型**：`{ hosts?: string[]; input?: boolean }`
- **风险**：中
- **后台可用**：否

在插件视图里用 `WebView` 显示网页（翻译为 NSH `webview` 能力）。

```json
{
  "webview": { "hosts": ["example.com", "*.example.com"], "input": false }
}
```

- 不声明 `hosts` 时只能显示内联 HTML 与 `about:blank`。
- `input: true` 允许向网页发送可信输入（自动化类插件），默认关闭。
- `webview` 只能在 view 命令里使用。

## schedule

- **类型**：`boolean`
- **风险**：中
- **后台可用**：是

按间隔后台运行命令（manifest `schedule`）。

## tools

- **类型**：`boolean`
- **风险**：中
- **后台可用**：否

向 AI Agent 暴露工具（manifest `tools`）。

## resources

- **类型**：`boolean`
- **风险**：低
- **后台可用**：是

通过 `plugin://` 提供只读资源（manifest `resources`）。

## skills

- **类型**：`boolean`
- **风险**：中
- **后台可用**：是

向 AI Agent 提供 Skill 文档（manifest `skills`）。

## mcp

- **类型**：`boolean`
- **风险**：高
- **后台可用**：否

声明并连接 MCP 服务器（manifest `mcp`）。

## process

- **类型**：`{ execute: string[]; env?: string[] }`
- **风险**：高
- **后台可用**：否

按白名单运行子进程（可选，默认不提供）：

```json
{
  "process": { "execute": ["ffmpeg"], "env": ["MY_TOKEN"] }
}
```

- 只能执行白名单里的可执行文件，不能执行 shell 命令；子进程环境变量只有最小集合，`env` 列出额外允许读取的变量名。
- 声明该能力的插件属于高风险，市场安装时强提醒。
- 平台不支持或未开启时返回 `unsupported`。

## screen

- **类型**：`{ capture?: boolean; colorPick?: boolean; input?: boolean }`
- **风险**：按子项浮动（`input` 为高，`capture` / `colorPick` 为中，仅显示器与光标信息为低）
- **后台可用**：否

读取显示器与光标位置，以及按子项开启屏幕截图、取色和模拟键鼠输入。对应 [屏幕与输入](/api/screen)。

```json
{
  "screen": { "capture": true, "colorPick": true, "input": true }
}
```

- 声明 `screen` 即允许 `getAllDisplays`、`getPrimaryDisplay`、`getCursorScreenPoint`。
- `capture` 允许 `screenCapture` / `captureDisplay`，macOS 需要「屏幕录制」授权。
- `colorPick` 允许 `screenColorPick`。
- `input` 允许 `simulateKeyboardTap` 与 `simulateMouse*`，macOS 需要「辅助功能」授权。
- 目前仅 macOS 支持，其他平台返回 `unsupported`。

## 后台运行时的权限

- 标记「后台可用：否」的能力在 `service`、`schedule`、`menu-bar` 后台运行以及 `background: true` 时会被收回，调用返回 `capability-denied`。
- 需要持续读剪贴板的 service 要声明 `clipboardWatch`，而不是 `clipboard`。
- 后台可用能力：`clipboardWatch`、`storage`、`secureStorage`、`notifications`、`network`、`fs`、`schedule`、`resources`、`skills`。

## 权限失败示例

```ts
import { copyText, showToast } from 'knock-sdk'

try {
  await copyText('hello')
} catch (error) {
  const err = error as { code?: string; message?: string }
  if (err.code === 'capability-denied') {
    showToast({ title: '需要在 plugin.json 声明 clipboard 能力', tone: 'err' })
  }
}
```

| 错误码 | 何时出现 |
| --- | --- |
| `capability-denied` | manifest 没声明能力、范围不覆盖（如网络域名/目录不在列表里）、后台运行但能力不允许后台 |
| `unsupported` | 平台或宿主版本不支持该能力（如非 macOS 的 `selection`、缺少钥匙串后端） |
| `not-found` | 目标资源不存在（文件、命令、选中文本） |

## 资源限制

- 每个视图是一个 QuickJS 虚拟机：堆内存约 256MB，单次调用有时间预算，单个视图节点数上限 200,000。
- 发布构建会禁用 `eval` 与动态代码构造；不要依赖运行时拼代码。
- Storage 约 5MB；大文件写 `${dataDir}`。
- 后台/调度命令有 `timeout`（默认 30 秒）；service 不设超时但要避免忙等。
