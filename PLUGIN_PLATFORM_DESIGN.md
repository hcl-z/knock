# 插件平台设计

## 目标

本项目从“能加载 TSX bundle 的启动器 demo”演进为一个面向开发者的桌面插件平台。平台同时吸收 Raycast 的命令、视图、动作、偏好、后台任务和扩展能力，以及 uTools 的关键词触发、文件/图片/窗口匹配、生命周期、Preload、插件设置和 AI 工具能力。

NSH 额外提供原生 TSX 视图、跨平台元素、Rust native component、原生 Host RPC 和 capability 控制。平台的核心单位不是一个插件页面，而是一个插件提供的一组可被启动器调度的能力。

## 设计结论

### 插件提供多个入口

一个插件可以同时提供：

- 一个或多个启动命令。
- 搜索建议和动态结果。
- 文件、目录、图片、文本、URL 和活动窗口触发器。
- 视图命令。
- 无界面后台命令。
- 菜单栏项目。
- 小组件。
- AI 工具。
- 资源提供器。
- 设置页和账号连接。
- 快捷动作。

插件仍然只安装一次。启动器索引的是入口 `entry`，不是只索引插件本身。

### 默认先做命令平台

第一阶段实现命令、视图、动作、偏好、存储、剪贴板、文件选择、通知、网络和插件间调用。菜单栏、小组件、AI 工具、资源提供器和窗口匹配作为同一模型上的后续入口，不另起一套插件格式。

### 能力和入口分离

入口描述“什么时候可以运行”。Capability 描述“运行后可以做什么”。例如：

- 文件触发器需要 `fs.read`，但不自动获得任意目录写入。
- 菜单栏命令可以没有视图，但若要网络刷新仍需 `network`。
- AI 工具需要声明输入输出 schema，但不自动拥有网络或文件权限。
- 活动窗口触发器只提供经过脱敏的窗口元数据。

### demo 归档

当前 Format JSON、TinyPNG 和 Raycast 风格启动器只作为运行时验证样例，不作为正式插件 API 设计。正式平台使用新的 manifest、入口模型和 SDK 设计。现有 demo 保留在历史目录或独立归档分支，避免继续把临时字段当成公共协议。

## 开发者可选能力

## 1. 命令

命令是插件平台的基本入口。一个插件可声明多个命令，每个命令有自己的标题、图标、关键词、参数、偏好和运行模式。

```json
{
  "name": "search-repositories",
  "title": "Search Repositories",
  "subtitle": "Search GitHub repositories",
  "description": "Search repositories and open them in a browser",
  "icon": "search.png",
  "mode": "view",
  "keywords": ["github", "repo", "代码库"],
  "entry": "src/commands/search.tsx",
  "arguments": [],
  "preferences": []
}
```

支持的模式：

| 模式 | 作用 | 是否创建视图 |
| --- | --- | --- |
| `view` | 打开插件视图，支持导航、搜索和动作 | 是 |
| `no-view` | 执行一次后台任务并返回反馈 | 否 |
| `menu-bar` | 提供菜单栏项目和菜单动作 | 视平台能力 |
| `widget` | 提供可放置的小组件 | 后续实现 |

命令应当可以从启动器搜索、快捷键、其他插件、系统触发器和 AI 工具调用。

## 2. 搜索和触发器

入口可以声明多个触发条件。

### 关键词触发

关键词触发适合常规命令：

```json
{ "type": "keyword", "value": "json", "label": "JSON 工具" }
```

启动器负责：

- 标题和副标题匹配。
- 关键词匹配。
- 中文拼音和首字母匹配。
- 最近使用排序。
- 使用频率排序。
- 来源和权限摘要显示。

### 文本触发

```json
{
  "type": "text",
  "match": { "pattern": "^https?://", "minLength": 8 },
  "label": "处理链接"
}
```

文本内容只在用户主动选择触发时传给插件。后台索引不保存原始文本。

### 文件和目录触发

```json
{
  "type": "files",
  "fileType": "file",
  "extensions": ["png", "jpg", "webp"],
  "label": "压缩图片"
}
```

文件触发器提供临时的只读文件引用。插件需要声明 `fs.read` 才能读取内容，保存结果需要另行声明 `fs.write`。

### 图片触发

支持剪贴板图片、拖放图片和系统图片选择器。图片默认以临时资源引用传递，插件不能因为声明图片触发器而读取整个剪贴板历史。

### 活动窗口触发

```json
{
  "type": "window",
  "match": { "applications": ["Safari", "Google Chrome"], "title": "GitHub" },
  "label": "提取页面内容"
}
```

窗口触发器只提供应用标识、窗口标题和允许的上下文，不提供键盘记录、窗口截图或任意进程内存访问。

### 动态结果

入口可以在用户输入时返回建议结果：

```ts
export async function suggest(context: SuggestContext): Promise<Suggestion[]> {
  return search(context.query, context.abortSignal)
}
```

必须支持取消、节流、分页、加载状态和错误状态。用户输入变化后，旧请求的结果不能覆盖新请求。

## 3. 视图能力

NSH 插件视图由 TSX 编写，使用原生元素而不是 WebView。第一版提供：

- `View`、`Text`、`Image`、`Scroll`。
- `Input` 和搜索输入。
- `List`、`Grid`、`Detail`、`Form`。
- 导航栈和页面返回。
- 原生文件选择和保存。
- 图片预览。
- 拖放目标。
- 加载、空状态、错误状态和刷新状态。
- 深色模式、动态字号和无障碍属性。

建议 SDK 提供平台级组件：

```tsx
<PluginList
  searchBarPlaceholder="搜索仓库"
  isLoading={results.loading()}
  onSearch={search}
>
  <PluginList.Section title="结果">
    <PluginList.Item
      id={repo.id}
      title={repo.name}
      subtitle={repo.description}
      actions={<ActionPanel>...</ActionPanel>}
    />
  </PluginList.Section>
</PluginList>
```

`PluginList` 是 SDK 组件，不改变 NSH 原生元素的基础能力。

## 4. Action 系统

动作是插件体验的核心。用户可以通过回车、右键、快捷键、菜单栏或动作面板执行动作。

内置动作：

- 打开 URL。
- 打开文件或目录。
- 在 Finder 中显示。
- 复制文本、链接或图片。
- 粘贴并处理。
- 刷新。
- 删除、归档、收藏。
- 推送下一页。
- 导航到页面。
- 调用另一个命令。
- 显示确认对话框。
- 显示表单。

动作定义：

```ts
const actions = [
  Action.open({ title: "打开仓库", url: repo.htmlUrl }),
  Action.copy({ title: "复制 SSH 地址", value: repo.sshUrl }),
  Action.run({
    title: "克隆仓库",
    shortcut: "cmd+shift+c",
    command: "clone-repository",
    context: { url: repo.cloneUrl }
  })
]
```

动作必须由插件声明或由 SDK 构造，禁止通过字符串拼接执行 shell 命令。

## 5. 参数和表单

命令支持启动前参数：

- `text`。
- `password`。
- `dropdown`。
- `checkbox`。
- `file`。
- `directory`。
- `date`，后续实现。

命令也可以打开交互式表单：

```json
{
  "name": "query",
  "title": "查询词",
  "type": "text",
  "required": true,
  "placeholder": "输入查询词"
}
```

密码、令牌和 OAuth 凭据不进入普通 `Storage`，必须使用 `SecureStorage`。

## 6. 偏好、存储和缓存

### Preferences

偏好是用户可见的插件配置：

- 文本。
- 密码。
- 勾选框。
- 下拉框。
- App 选择器。
- 文件和目录。

偏好可以在插件级、命令级和小组件级定义。命令覆盖同名插件偏好。

### Storage

Storage 保存结构化的插件配置和少量状态，按插件 id 隔离。

### SecureStorage

SecureStorage 保存：

- API Key。
- OAuth token。
- 刷新 token。
- 私钥引用。

插件只能读取自己的密钥。日志和错误消息必须自动脱敏。

### Cache

Cache 保存可丢弃的数据：

- API 查询结果。
- 缩略图。
- 分页游标。
- 搜索索引。

缓存有大小上限、过期时间和清理策略，不能作为用户数据存储。

## 7. 后台任务和调度

`no-view` 命令可以被：

- 用户主动调用。
- 快捷键调用。
- 定时器调用。
- 菜单栏刷新调用。
- 其他插件调用。
- 系统登录或唤醒事件调用。

后台任务必须声明：

```json
{
  "mode": "no-view",
  "schedule": { "interval": "15m" },
  "timeout": "30s"
}
```

后台任务有：

- AbortSignal。
- 超时。
- 并发策略：`replace`、`queue`、`drop`。
- 网络失败重试上限。
- 电量和网络状态约束。

桌面端先实现 `interval`，系统登录、唤醒和网络变化后续实现。

## 8. 菜单栏和小组件

### 菜单栏

菜单栏入口可以展示：

- 当前状态。
- 最近结果。
- 快捷动作。
- 打开主视图。
- 退出或暂停同步。

菜单栏命令不应依赖一个常驻大视图。数据刷新使用后台命令和缓存。

### 小组件

小组件声明固定尺寸和刷新频率：

```json
{
  "name": "daily-summary",
  "kind": "widget",
  "sizes": ["small", "medium"],
  "refresh": "10m",
  "entry": "src/widgets/daily-summary.tsx"
}
```

小组件必须限制资源和网络刷新频率，避免影响电量和系统性能。

## 9. 插件间调用

插件可以调用另一个已安装命令，但必须使用稳定的插件 id 和命令 id：

```ts
await commands.launch({
  plugin: "com.example.git",
  command: "clone",
  arguments: { url }
})
```

跨插件调用策略：

- 用户发起调用默认允许。
- 后台调用需要目标插件声明可被调用。
- 输入和输出按 JSON schema 校验。
- 不共享内部 signal、文件路径和密钥。
- 目标插件卸载或版本不兼容时返回结构化错误。

## 10. 系统整合

SDK 逐步提供：

- 剪贴板文本、图片和文件。
- 系统通知、Toast、HUD 和错误提示。
- 默认浏览器打开 URL。
- Finder 显示和打开路径。
- App 启动和 App 选择器。
- 窗口管理：前置、聚焦、调整大小，需单独 capability。
- 快捷键。
- 文件拖放。
- 屏幕和窗口上下文，默认关闭。
- 本地网络和 HTTP 请求。
- OAuth 浏览器流程。

不默认提供：

- 任意 shell。
- 键盘记录。
- 屏幕持续录制。
- 任意进程注入。
- 读取其他插件数据。
- 读取所有文件。

## 11. AI 工具和 Agent 能力

插件可以声明 AI 可调用工具：

```json
{
  "tools": {
    "search_repositories": {
      "description": "Search repositories by keyword",
      "inputSchema": {
        "type": "object",
        "properties": {
          "query": { "type": "string" }
        },
        "required": ["query"],
        "additionalProperties": false
      },
      "outputSchema": {
        "type": "object",
        "properties": {
          "items": { "type": "array" }
        },
        "required": ["items"]
      }
    }
  }
}
```

工具调用必须：

- 校验 JSON schema。
- 有超时和取消。
- 显示调用来源。
- 对有副作用的动作要求用户确认。
- 将网络、文件、系统操作分别计入 capability。
- 不允许工具通过参数绕过 Host RPC 白名单。

后续可以支持：

- 插件自带 MCP server。
- 插件自带 Agent Skill。
- 工具和命令复用同一执行入口。
- 工具结果转成列表、详情或表单 UI。

## 12. 资源提供器

资源提供器允许插件按 URI 提供资源：

```text
plugin://com.example.notes/note/123
```

用途：

- 详情页资源。
- AI 上下文。
- 跨插件引用。
- 快速预览。

资源读取是只读、可取消、按 capability 授权的接口。不能直接暴露插件内部数据库。

## 13. 生命周期

```text
Installed
  → Enabled
  → Discovered
  → Loading
  → Ready
  → Running
  → Suspended
  → Stopping
  → Disabled
  → Failed
```

事件：

- `onInstall`：只用于初始化数据结构，不能偷偷执行网络副作用。
- `onEnable`：注册索引和调度。
- `onLaunch`：命令开始运行。
- `onSuspend`：视图隐藏或后台化。
- `onStop`：取消任务并释放资源。
- `onUpdate`：迁移插件数据。
- `onUninstall`：清理安装文件，数据默认保留。

生命周期事件不能代替 capability。每个事件仍按当前运行入口的权限执行。

## 14. Manifest 总体结构

```json
{
  "schema": 1,
  "id": "com.example.git-tools",
  "name": "Git Tools",
  "title": "Git Tools",
  "description": "Search and manage repositories",
  "author": "Example",
  "version": "1.0.0",
  "icon": "assets/icon.png",
  "categories": ["Developer Tools"],
  "keywords": ["git", "github", "repo"],
  "runtime": { "nsh": ">=0.10.0 <0.11.0" },
  "commands": [
    {
      "name": "search",
      "title": "Search Repositories",
      "mode": "view",
      "entry": "src/commands/search.tsx",
      "keywords": ["repo"],
      "triggers": [{ "type": "keyword", "value": "repo" }],
      "arguments": [],
      "preferences": []
    },
    {
      "name": "sync",
      "title": "Sync Repositories",
      "mode": "no-view",
      "entry": "src/commands/sync.ts",
      "schedule": { "interval": "15m" }
    }
  ],
  "widgets": [],
  "tools": {},
  "resources": { "entry": "src/resources/index.ts" },
  "preferences": [],
  "capabilities": {
    "clipboard": true,
    "network": { "hosts": ["api.github.com"] },
    "secureStorage": true,
    "fs": { "read": ["${dataDir}"], "write": ["${dataDir}"] },
    "host": ["openUrl"]
  }
}
```

## 15. Capability 分组

| 分组 | 示例 | 风险 |
| --- | --- | --- |
| `ui` | windows、notifications、quickLook | 低到中 |
| `data` | storage、cache、secureStorage | 中 |
| `files` | picker、fs.read、fs.write | 中到高 |
| `network` | hosts、localNetwork | 中 |
| `system` | openUrl、launchApp、windowManagement | 中到高 |
| `automation` | shell、accessibility、appleScript | 高，默认关闭 |
| `ai` | tools、mcp、modelProvider | 取决于下游能力 |

高风险能力必须在安装和首次使用时展示，并支持逐项关闭。

## 16. 宿主实现分层

### Shell TSX

负责搜索、入口列表、导航、动作面板、权限展示、设置页、市场页和错误反馈。

### Rust Host

负责 AppView、插件生命周期、Host RPC、权限解析、路径校验、后台调度、菜单栏和系统窗口。

### SDK

负责稳定的 TSX 组件、命令上下文、动作、存储、网络、文件、通知、工具和资源接口。

### Service

负责索引、下载、hash 校验、版本切换、回滚、日志和插件市场元数据。

## 17. 版本路线

### P0：协议设计

- 固定 manifest schema。
- 固定 command、trigger、action、preference 和 capability 类型。
- 定义执行上下文和错误模型。
- 将当前 demo 标记为 legacy sample。

### P1：命令核心

- 多命令 manifest。
- `view` 和 `no-view`。
- 参数、偏好、Storage、Cache。
- List、Detail、Form、ActionPanel。
- 插件间调用。

### P2：系统触发器

- 文本、文件、图片、目录触发。
- 动态建议。
- 剪贴板和拖放。
- 通知和系统打开能力。

### P3：后台和原生扩展

- interval 调度。
- 菜单栏。
- 小组件。
- OAuth。
- 窗口管理。
- 资源提供器。

### P4：AI 扩展

- 工具 schema。
- 工具确认。
- MCP。
- Skill。
- 资源上下文。

### P5：分发和安全

- zip 安装。
- hash 校验。
- 版本回滚。
- 发布者签名。
- 审核和撤销。
- 高风险插件 helper 进程隔离。

## 18. 任务切分

### 设计与协议

- 定义 manifest TypeScript 类型和 JSON Schema。
- 定义 `CommandContext`、`TriggerContext`、`Action`、`PluginError`。
- 定义 capability registry 和风险等级。
- 定义执行状态机。

### 核心运行时

- 重写 Rust `MiniApp` 为按 command 创建实例。
- 增加错误事件、取消和停止确认。
- 建立统一 Host RPC registry。
- 建立插件数据、缓存和密钥目录。
- 实现插件间命令调用。

### Shell

- 多命令索引和触发器索引。
- 搜索排序、动态建议和最近使用。
- ActionPanel、权限面板和错误页。
- Form、Detail、List 基础组件。
- 插件设置页。

### SDK

- `@nsh/plugin` 包。
- 命令上下文。
- Actions。
- Preferences、Storage、Cache、SecureStorage。
- Clipboard、Picker、Notifications、System。
- Tools、Resources 和调度 API。

### 工具链

- `nsh plugin init`。
- `nsh plugin check`。
- `nsh plugin build`。
- `nsh plugin pack`。
- `nsh plugin install`。
- `nsh plugin dev`。

### 真实插件验证

按能力矩阵开发：

1. JSON 工具：view、form、clipboard、actions。
2. 图片压缩：files、network、storage、fs、notifications。
3. GitHub：dynamic search、OAuth、pagination、detail、cross-command。
4. 剪贴板工具：text trigger、clipboard、menu bar。
5. AI 工具：tool schema、confirmation、resource provider。

每个插件只验证一种新增能力，避免再次用一个 demo 同时掩盖多个问题。

## 19. 非目标

第一版不做：

- 任意 uTools 插件零改动运行。
- 任意 shell 执行默认开放。
- 插件自带任意原生二进制并自动执行。
- 通过 WebView 复制完整 Electron 权限模型。
- 复杂云端账号和插件支付系统。
- 没有 capability 的隐式系统访问。

## 20. 参考资料

- [Raycast Manifest](https://developers.raycast.com/information/manifest)
- [Raycast API Reference](https://developers.raycast.com/api-reference)
- [Raycast Arguments](https://developers.raycast.com/information/arguments)
- [Raycast Preferences](https://developers.raycast.com/api-reference/preferences)
- [Raycast User Actions](https://developers.raycast.com/api-reference/user-actions)
- [Raycast List](https://developers.raycast.com/api-reference/user-interface/list)
- [Raycast Command API](https://developers.raycast.com/api-reference/command)
- [uTools plugin.json](https://www.u-tools.cn/docs/development/plugin-json.html)
- [uTools Plugin Architecture](https://www.u-tools.cn/docs/development/plugin-architecture.html)
- [uTools Getting Started](https://u.tools/docs/developer/basic/getting-started.html)
- [uTools API](https://www.u-tools.cn/docs/development/api.html)
