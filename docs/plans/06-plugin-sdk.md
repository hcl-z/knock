# 6. 插件 SDK、CLI 与热更新开发

## 目标

给插件作者一套对标 Raycast 与 uTools 的开发体验：

- **统一 SDK（`knock-sdk`）**：插件对 NSH 和宿主能力的唯一公共入口，按子路径分发：`knock-sdk`（上下文、结果与效果、宿主 API、事件、运行时原语）、`knock-sdk/ui`（对 NSH 组件与 `nsh/base` 控件的包装，统一命名与默认样式）、`knock-sdk/storage`（存储与路径）。插件不直接 import `nsh` / `nsh/base`；暂不向插件提供内置图标集。
- **独立 CLI（`knock`）**：`knock init` 创建插件项目，`knock build` 打包出可安装的 zip，`knock dev` 启动本地热更新开发。插件是独立项目，不需要 clone 仓库或跑仓库脚本。
- **本地热更新开发**：`knock dev` 监听源码，保存后自动重建，Knock 自动加载并在约 1 秒内刷新正在运行的插件视图；构建错误和 `console` 日志回到终端。

同时保持现有边界：插件运行在 NSH 沙箱 AppView 里，只拿到 manifest 声明的 capability；不开放 Node.js、npm 包和任意子进程。

## 对标：Raycast 与 uTools

- **Raycast**：`package.json` 清单 + TypeScript/React。命令分 view / no-view / menu-bar；`@raycast/api` 提供组件（List、Detail、Form、Grid、ActionPanel、MenuBarExtra）和 API（Toast/HUD/Alert、Clipboard、LocalStorage、Cache、environment、launchCommand、OAuth、AI Tools）；`@raycast/utils` 提供 hooks；`ray develop` 热重载并在终端显示日志。
- **uTools**：`plugin.json` 的 `features` 描述触发（`cmds` 关键字、`regex`、`over`、`img`、`files`、`window`、`mainPush`），插件是网页，`window.utools` 提供窗口、子输入框、剪贴板、系统 shell、通知、屏幕、模拟输入、dbStorage/db 文档数据库、动态 features、redirect、定时任务、AI 工具、ubrowser、FFmpeg/Sharp；`preload.js` 里可以用 Node；开发者工具提供开发模式调试。

Knock 的对应物：界面底层是 NSH 组件，由 `knock-sdk/ui` 统一包装分发；宿主能力走「结果效果（effect）+ host RPC + NSH capability」，由 `knock-sdk` 包装；清单是 `plugin.json`；开发用独立 CLI `knock`（`init` / `build` / `dev`）；分发走 `knock-plugins` 市场仓库。

### 能力对照

「现状」指当前仓库；「方案」只写要补的机制。

#### 命令与清单

| 能力 | Raycast | uTools | 现状 | 方案 |
| --- | --- | --- | --- | --- |
| 命令模式 | view / no-view / menu-bar | 网页 + 事件 | view / no-view / menu-bar / service，另有 widgets | 保持 |
| 命令元数据 | title、subtitle、description、icon、keywords、disabledByDefault | cmds + description + icon | 同左（无 platforms） | 加 `platforms` 平台过滤 |
| 参数 arguments | 最多 3 个：text/password/dropdown | 无（自取 subInput） | text/password/dropdown/checkbox/file/directory | 表单里给 file/directory 加选择按钮 |
| 偏好 preferences | textfield/password/checkbox/dropdown/appPicker/file/directory | 无（自己存） | text/password/dropdown/checkbox/file/directory，宿主设置页渲染 | 加 `appPicker`（从已装 App 选） |
| 定时/后台 | interval（no-view、menu-bar） | requestSchedule | schedule + service + 调度器 | 保持（后台默认关见方案 7） |
| 命令间调用 | launchCommand + context | redirect | 无 | effect `run` + `launchContext` |
| 动态命令信息 | updateCommandMetadata(subtitle) | setFeature / removeFeature | 无 | effect `metadata` 更新 subtitle；动态增删命令阶段 4 |
| Deeplink | raycast://extensions/... | 无 | 无 | 阶段 4：`knock://run/<插件>/<命令>?arguments=` |
| 平台过滤 | platforms | features.platform | 无 | manifest `platforms`，不匹配的命令不索引不运行 |
| 初始化与构建 | Create Extension + `ray` CLI | 开发者工具 | 无（插件源码与构建脚本混在市场仓库） | CLI `knock init` / `knock build` |
| 本地热更新 | `ray develop` | 开发模式 | 无（改完重新构建、安装 zip、重载插件） | CLI `knock dev` + 宿主开发连接，见下文 |

#### 触发与上下文

| 能力 | Raycast | uTools | 现状 | 方案 |
| --- | --- | --- | --- | --- |
| 关键字/拼音 | keywords | cmds（含拼音首字母） | keywords + 拼音匹配 | 保持 |
| 正则 / 任意文本 | 无 | regex / over | text trigger（pattern、min/maxLength） | 保持 |
| 文件/目录 | 无（走参数/选中项） | files（类型、扩展名、数量） | files trigger（类型、扩展名、正则） | 加数量 min/max 与 exclude |
| 图片 | 无 | img | image trigger | 保持 |
| 活动窗口 | 无 | window（应用 + 标题正则） | window trigger 已声明，未匹配 | 宿主匹配前台应用与窗口标题（原生） |
| 剪贴板文件/图片 | Clipboard / getSelectedFinderItems | getCopiedFiles / over | 启动器已读剪贴板文件并显示复制路径与文件触发（方案 1） | SDK `readFiles()` 包装 `Clipboard.readFiles` |
| 选中文本 | getSelectedText | autocopy / hideMainWindowPasteText | 无 | 原生 macOS 读选中文本，host RPC `context.selectedText`，能力 `selection` |
| 访达选中项 | getSelectedFinderItems | 无 | 无 | 原生 macOS（Finder 脚本/AX），能力 `selection` |
| 前台应用/窗口 | getFrontmostApplication | window trigger | Focus 模块已有前台应用（方案 2） | host RPC `context.frontApp` / `context.frontWindow` |
| 搜索框实时结果 | 无 | mainPush / onMainPush | 无 | 阶段 4 |
| 全局快捷键 | 无 | 设置页 + 超级面板 | 只有启动器全局快捷键 | 阶段 4 可选 |

#### 界面与交互

界面底层仍是 NSH 组件；`knock-sdk/ui` 把 NSH 原语和 `nsh/base` 控件包一层再分发：组件名与 NSH 保持一致（`View`、`Text`、`List`、`Input`、`Button`、`Select`、`Switch`、`Checkbox`、`DatePicker`、`Markdown` 等），补上宿主风格的默认样式和统一主题 token；不做高层页面/列表套件。

| 能力 | Raycast | uTools | 现状 / 方案 |
| --- | --- | --- | --- |
| 列表 | List：Section、Accessory、EmptyView、Loading、分页、搜索栏、筛选下拉 | 自己写 | `knock-sdk/ui` 再导出 NSH `List`（虚拟化）+ `Input`；搜索、选中、空状态由插件组合 |
| 详情 | Detail：Markdown、Metadata | 自己写 | `Scroll` + `Markdown`（包装 `nsh/base` `TextView`）；元信息用 `View`/`Text` |
| 表单 | Form 全字段、校验 | 自己写 | `knock-sdk/ui` 包装 `Input`、`Checkbox`、`Select`、`Switch`、`DatePicker`；校验自己写 |
| 网格 | Grid | 自己写 | `View` 布局 + `Scroll` / `List` |
| 动作面板 | ActionPanel + 内置 Action | 自己写 | NSH `keymap`（由 `knock-sdk` 再导出）绑快捷键 + 底部提示条；宿主 `⌘K` 操作面板提供命令级动作 |
| 导航 | useNavigation push/pop | 自己写 | 插件用 `signal` 管理页面状态与返回按钮；`Esc` 关闭命令视图 |
| Toast / HUD / 确认 | showToast、showHUD、confirmAlert | showNotification、自己写 | effect `toast` + 宿主 toast；新增 effect `hud`；`confirm` 用 `nsh/base` 的 `AlertDialog.show` |
| 菜单栏 | MenuBarExtra | 无 | menu-bar 命令返回 `{ title, icon, menu }`；宿主渲染托盘菜单，点击发事件 |
| 图片/静态资源 | Icon、Color、Image、import 资源 | 自备 | NSH 支持 TSX 静态 import（图片/SVG/字体/音视频，打包成 `asset:/`）；SDK 经 `knock-sdk/ui` 分发 `Image` 与 `theme`，暂不提供内置图标集（插件用 emoji、文字或自带 SVG/PNG 资源） |
| 小组件 | Widget 模板 | 无 | 保留自定义 TSX widget，同样用 `knock-sdk/ui` |

#### 宿主 API 与系统

| 能力 | Raycast | uTools | 现状 | 方案 |
| --- | --- | --- | --- | --- |
| 剪贴板 | copy/paste/read/readText，文本/文件/HTML，offset 0..5 | copyText/copyFile/copyImage/getCopiedFiles/hideMainWindowPaste* | Clipboard 文本/图片；effect `paste`（方案 2） | `knock-sdk` 的剪贴板 API；文件写剪贴板补原生；`paste` 走 effect；不支持历史偏移读取（插件自己记） |
| 打开/显示/回收站 | open、showInFinder、trash | shellOpenExternal/OpenPath/ShowItemInFolder/TrashItem | host RPC `reveal`（仅 macOS `open -R`）、`openUrl`、`nsh/desktop.openPath`、`moveToTrash` | SDK `open`/`showInFinder`/`openUrl`/`trash`；`reveal` 跨平台 |
| 文件对话框 | Form.FilePicker | showOpenDialog / showSaveDialog | Picker.pickFiles/pickFolder/pickImages；`nsh/desktop.pickSavePath` | SDK 包装；参数表单加选择按钮 |
| 系统通知 | 无（HUD） | showNotification | Notifications（notifications 能力） | SDK 包装 |
| 打开偏好设置 | openExtensionPreferences / openCommandPreferences | 自己写 | 宿主有插件设置视图 | effect `openSettings` |
| 应用列表/图标 | getApplications、getDefaultApplication、getFrontmostApplication | getFileIcon、getNativeId | Apps 原生模块（宿主自己用） | host RPC `apps.list` / `apps.icon` / `files.icon`，能力 `apps` |
| 系统信息 | environment | getPath、isMacOS、isDark、isDev、getAppVersion | process.platform、os.platform、colorScheme、process.dataDir/cacheDir | SDK `environment` + `paths`；用户/账号不做 |
| 插件窗口与子输入框 | closeMainWindow、popToRoot、搜索栏 | hideMainWindow、showMainWindow、setExpandHeight、outPlugin、getWindowType、createBrowserWindow、setSubInput、subInputFocus | 启动器内嵌视图；effect close/closeLauncher；无高度/分离窗口/宿主子输入框 | SDK `closeView`/`closeLauncher`；子输入框用 `Input`；分离窗口与自定义高度不做 |
| 内嵌浏览器 | BrowserExtension（需装浏览器扩展） | ubrowser | NSH `WebView`（webview 能力） | manifest 加 `webview` 能力映射；阶段 4 封装 |
| 屏幕/光标/模拟键鼠 | 无 | captureDisplay、screenCapture、screenColorPick、simulateKeyboardTap/Mouse* | `screen` 能力 + host RPC + macOS 原生 `Screen` 模块 + SDK `screen` API | 已实现：显示器/光标、截屏、取色、模拟键鼠（`screen` 子项授权；仅 macOS） |
| 窗口管理 | WindowManagement（Pro，仅 macOS） | createBrowserWindow | 插件可声明 `windows` 能力（已翻译给 NSH） | 阶段 4 可选，先不封装 |
| 子进程 / 脚本 | runAppleScript、runPowerShellScript | preload Node、sharp、FFmpeg | 无 | 不做 Node/npm；阶段 4 可选 `process` 白名单能力 |

#### 存储与数据

| 能力 | Raycast | uTools | 现状 | 方案 |
| --- | --- | --- | --- | --- |
| 键值存储 | LocalStorage（string/number/boolean） | dbStorage | NSH Storage（string KV，5MB，按插件隔离） | `knock-sdk/storage` 的 `storage`：JSON 封装、命名空间 |
| 缓存 | Cache（磁盘 LRU，默认 10MB，namespace） | 自己写 | 无 | `PluginCache`（数据目录文件 + LRU + TTL + subscribe） |
| 文档数据库 | 无（自己用 SQLite） | db / dbDoc（1MB 文档、`_rev`、10MB 附件） | 无 | `PluginDatabase`（JSON 文件落 `${dataDir}`，`_id/_rev`，附件存文件） |
| 文件目录 | supportPath | getPluginLocalDataPath / TempPath | process.dataDir / cacheDir + fs 能力 | `paths`；`storage` 能力自动放行 `${dataDir}` 读写 |
| 安全存储 | password 偏好存本地加密库 | 无 | `secureStorage` 能力已声明；password 偏好存独立文件但未加密 | host RPC `secureStorage.*` 走系统钥匙串；password 偏好写入安全存储（阶段 4） |
| OAuth | 内置 PKCE + 回调服务 | 自己实现 | 无 | 不内置回调服务；文档给设备码/手动粘贴方案；阶段 4 可选 |

#### 事件、生命周期与 AI

| 能力 | Raycast | uTools | 现状 | 方案 |
| --- | --- | --- | --- | --- |
| 生命周期 | launchType、background | onPluginReady / onPluginEnter / onPluginOut / onScheduleTrigger | 插件收不到事件 | SDK `onEvent`：enter/ready/show/hide/background/schedule/menu（方案 7 + host 事件通道） |
| 菜单栏交互 | MenuBarExtra items | 无 | 无 | host 事件 `menu` |
| AI 工具 | tools、AI.ask、MCP、skills、modelProvider | tools + registerTool、ai()、MCP | manifest 与协议层已有 tools/resources/mcp/skills，未接界面 | 宿主接入 AI Agent 时沿用 manifest；SDK 提供类型与确认协议（阶段 4） |

### 覆盖判断

- 常用能力的大多数可由「CLI（init / build / dev）+ `knock-sdk` 分层入口 + NSH 组件包装」覆盖：清单驱动的搜索与触发、列表/表单/详情（`knock-sdk/ui`）、快捷键、剪贴板、打开/显示/回收站、文件对话框、选中文本/前台应用、存储/缓存/文档库、菜单栏菜单、命令间调用、生命周期事件、本地热更新。
- 明确不做：Node.js / preload / npm 包、任意非白名单子进程、文件拖拽 `startDrag`、uTools 账号/支付/云同步、Raycast Store 与 Pro AI 模型、浏览器扩展读标签、Toast 动作按钮、内置 OAuth 回调服务、窗口管理。屏幕截图、取色与模拟键鼠通过需显式申请的高风险 `screen` 能力提供（阶段 5 追加）。

## SDK：knock-sdk

### 包与仓库结构

主仓库 `hcl-z/knock` 是 monorepo，同时放主应用、SDK（TSX nshm 包 `knock-sdk`）和 CLI（npm 包 `knock-plugin-cli`，命令 `knock`）。`nsh add github:` 只认仓库根的 `nsh.json`，所以根是 SDK 包，主应用在 `app/`；CLI 发布时只打包 `cli/`。

```text
knock/
  nsh.json                SDK 包：name knock-sdk、version、nsh、exports（见下）
  app/                    主应用（nsh.json、App.tsx、lib/、ext/、测试）
  cli/                    CLI 包：package.json（name knock-plugin-cli、bin knock）
    src/                  init / build / dev
    templates/basic/      init 模板
  website/                插件开发文档站
  docs/                   架构文档与方案
  sdk/src/
    index.ts              根入口：再导出 protocol / host / context / clipboard / events / runtime
    protocol.ts           PluginResult / PluginEffect / PluginError / PluginInput / ok / fail / report / runNoView
    host.ts               showToast / showHUD / confirm / closeView / closeLauncher / openPluginSettings / launchCommand / updateCommandMetadata / open / openUrl / openPath / showInFinder / trash / pick* / showNotification
    context.ts            commandContext / getPreferenceValues / getArguments / environment / getSelectedText / getSelectedFinderItems / getFrontmostApplication / getFrontmostWindow / getApplications
    clipboard.ts          copyText / copyImage / copyFiles / readText / readImage / readFiles / paste
    events.ts             onEvent
    runtime.ts            再导出 signal / computed / resource / effect / mount / keymap
    ui.tsx                对 NSH 原语与 nsh/base 控件的包装 + theme token
    storage.ts            storage / PluginCache / PluginDatabase / secureStorage / paths
```

`nsh.json` 的 `exports`：

```json
{
  "name": "knock-sdk",
  "version": "0.1.0",
  "nsh": ">=0.10",
  "exports": {
    "knock-sdk": "sdk/src/index.ts",
    "knock-sdk/ui": "sdk/src/ui.tsx",
    "knock-sdk/storage": "sdk/src/storage.ts"
  }
}
```

### 入口与命名

| 入口 | 内容 | 适用场景 |
| --- | --- | --- |
| `knock-sdk` | 命令上下文、结果与效果、宿主 API（反馈、窗口/命令、系统、剪贴板、上下文读取）、事件、运行时原语（`signal`、`computed`、`resource`、`effect`、`mount`、`keymap`） | 所有命令；no-view 命令通常只需要它 |
| `knock-sdk/ui` | 对 NSH 原语与 `nsh/base` 控件的包装：`View`、`Text`、`Image`、`Scroll`、`List`、`Input`、`TextArea`、`Button`、`Checkbox`、`Select`、`Switch`、`DatePicker`、`Markdown`、`AlertDialog`；`theme` token | view 命令、widget |
| `knock-sdk/storage` | `storage`、`PluginCache`、`PluginDatabase`、`secureStorage`、`paths` | 持久化与文件 |

- 插件不直接 import `nsh` / `nsh/base`；组件与宿主 API 从 `knock-sdk` 的三个入口来，资源用 TSX 静态 import（见下文「静态资源」）。底层仍是 NSH，组件 props 与 NSH 保持一致，额外提供宿主风格的默认样式。
- SDK 是编译期依赖，打包进每个插件的 bundle，宿主不加载 SDK。SDK 新增纯 TSX 能力不需要宿主升级；依赖新宿主能力的 API 在旧宿主上返回结构化错误。
- `protocol.ts` 与宿主 `lib/plugins/types.ts` 保持同一份协议形状；宿主解析 effect 用白名单，不认识的字段忽略。

### knock-sdk/ui 包装层

`knock-sdk/ui` 不做高层页面/列表套件，只做「薄包装 + 统一默认样式 + 主题 token」：

| 组件 | 底层 | 包装内容 |
| --- | --- | --- |
| `View`、`Image`、`Scroll` | NSH 同名组件 | 直接再导出（`Scroll` 默认 `flex: 1`） |
| `Text` | NSH `Text` | 默认 `color: theme.colors.text`、`fontSize: 14`，传入 `style` 覆盖 |
| `List` | NSH `List` | 默认 `flex: 1`、`estimatedItemSize: 56`；其余 props 透传 |
| `Input` / `TextArea` | `nsh/base` `Input` | 统一背景、圆角、内边距、placeholder 与 caret 颜色；`TextArea` 是 `multiline` 预设 |
| `Button` | `nsh/base` `Button` | 变体 `primary` / `secondary` / `ghost` / `danger`，尺寸 `sm` / `md`，宿主风格默认样式 |
| `Checkbox`、`Switch`、`Select`、`DatePicker` | `nsh/base` 同名控件 | 统一标签、尺寸与间距；props 透传 |
| `Markdown` | `nsh/base` `TextView` | `source` 传入 Markdown 文本 |
| `AlertDialog` | `nsh/base` `AlertDialog` | 再导出，供自定义确认框 |
| `theme` | 常量 | 颜色、字号、圆角、间距 token（与宿主视觉一致） |

- 组件体仍只运行一次，动态数据用 `signal` 并在 JSX 绑定里读取（NSH 规则不变）。
- 包装层只改变默认样式与命名，不隐藏 NSH 能力：需要特殊布局或样式时直接传 `style` / `class`。

### 静态资源（assets）

- **作者写法**：在 TSX 里静态 import 资源。`nsh build` 会把它复制到输出的 `assets/` 下，并把 import 重写成 `asset:/<路径>`：
  - 图片（png/jpg/jpeg/gif/webp/heic/svg）默认导出 `ImageAsset`：`{ url: "asset:/img/logo.png", size: { width, height } }`，直接传给 `Image` 的 `src`；栅格图带 `@2x` 等密度后缀时自动附带多份并按屏幕选择；SVG 按 width/height 或 viewBox 定尺寸。
  - 任意文件加 `?url` 后缀（如 `import dataUrl from './data.json?url'`）导出 `asset:/…` 字符串，可给 `fetch` 或其它接 URL 的组件。
  - 字体（ttf/otf/woff/woff2）默认导出字体族名（用于 `fontFamily`）；音频/视频（wav/m4a/aac/mp3/mp4/mov/m4v/webm）默认导出 URL 字符串。
  - 类型由 nsh 生成的 `.nsh/types/nsh/assets.d.ts` 提供，`nsh check` 直接识别。
- **打包布局**：每个入口单独 `nsh build` 会产出自己的 `assets/`（路径相对入口目录）。`knock build` 把每个入口的资源放进 zip 的 `assets/<entryKey>/…`，避免不同入口同名资源冲突：

  ```text
  plugin.json
  bundles/<命令名>.js
  bundles/widget-<name>.js
  bundles/resources.js
  assets/<命令名>/img/logo.png
  assets/widget-<name>/…
  assets/resources/…
  ```

  entryKey 规则：命令用命令名，widget 用 `widget-<name>`，资源用 `resources`。
- **宿主运行时**：`buildConfig` 与 widget 配置增加 `assetsDir`（安装版：插件版本目录下的 `assets/<entryKey>`）或 `assetsUrl`（开发版：`http://127.0.0.1:<port>/assets/<entryKey>/`）。`MiniApp` 在 `load` 前用 `nsh_platform_macos::AssetBase` 设置 `AppView::set_asset_base`（`Directory` / `Http`），`asset:/` 就能解析到该入口的资源目录。`asset:` 资源不需要插件 capability；`data:` / `blob:` 同样可用；网络图片走 `network.hosts`；`file:` 或绝对路径读本地文件需要 `fs.read` 覆盖。
- **开发模式**：`knock dev` 监听资源文件变化并递增 revision；开发服务提供 `GET /assets/<entryKey>/<path>`（带 token）；`assetsUrl` 里带 revision（如 `/r/<revision>/assets/<entryKey>/`）避免图片缓存拿到旧图。
- **动态文件**：用户选择或运行中生成的文件不属于静态资源；写入 `${dataDir}` 后用 `data:` URL（小图/预览，现有插件做法）或 `file:` 路径（需 `fs.read`）显示。
- **限制**：zip 安装上限 2000 个条目、解压后 32MB，资源计入；大图注意解码内存（QuickJS 堆 256MB，图片解码在原生侧）。

### 协议与上下文

- `commandContext()` 在现有字段上增加 `launchContext`（来自 effect `run` 或 deeplink 的上下文）；`getPreferenceValues<T>()`、`getArguments<T>()` 提供泛型读取；`environment` 提供插件 id、命令名、模式、平台、外观、版本、数据目录。
- 错误模型：沿用 `PluginError`，错误码在现有基础上加 `unsupported`。SDK 把 NSH 错误映射成插件错误：`ERR_ACCESS_DENIED` → `capability-denied`，`ERR_FEATURE_UNAVAILABLE_ON_PLATFORM` → `unsupported`，`ERR_NSH_HOST_ERROR` → `failed`，其余 → `failed`。
- 所有宿主 API 失败都抛 `PluginError`（不是裸字符串），文档列出每个 API 的 capability 要求与错误码。

### 上下文输入（trigger → input）

- 关键词只用于搜索（`commands[].keywords`、插件 `keywords`）；删除 `keyword` 触发器类型和 `triggers` 数组。
- 每条命令最多一个 `trigger`（单对象）：`text`（正则/长度）、`files`（文件类型/扩展名/数量）、`image`、`window`。触发器的声明与业务入口一一对应；需要多种上下文时声明多条命令，可以共用同一个 `entry`；结果行显示 `trigger.label ?? command.title`。
- 运行时 `context.input` 直接是输入值：text → `string`，files → `TriggerFile[]`，image → `ImageInput`，window → `WindowInput`；普通搜索或 `launchCommand` 启动时为 `null`。`commandContext<TInput>()` 泛型收窄 `input`，入口不再按触发器类型分支。
- 宿主：manifest schema 与 `validate.ts` 校验单 `trigger`；触发匹配按命令的 `trigger` 判断；`buildConfig` 的参数改为传 `input`；移除 `keywordsOf` 的关键字合并和 `commandsForTrigger` 遗留，补单测。

### 结果效果（宿主执行）

现有：`close`、`closeLauncher`、`restoreFocus`、`paste`、`toast`。新增字段由 Shell 的 `applyPluginEffect` 执行，不改原生：

| 字段 | 行为 |
| --- | --- |
| `hud: { title, message? }` | 轻提示：启动器可见时显示 toast 后隐藏；隐藏时发系统通知或悬浮提示（按平台降级） |
| `openSettings: true` | 关闭当前视图并打开该插件的设置视图 |
| `run: { pluginId?, command, arguments?, context?, background? }` | 关闭当前视图并运行另一条命令；`context` 放进新命令的 `launchContext` |
| `metadata: { subtitle?: string \| null }` | 更新该命令在启动器结果里的副标题 |
| `notify: { title, body, id? }` | 宿主代发系统通知（插件有 notifications 能力也可直接用 Notifications） |

- `run` 与 `close` 同时出现时先关当前视图再运行目标；目标不存在返回 `not-found`。
- menu-bar 命令的返回 `value` 扩展为 `{ title?, icon?, tooltip?, menu?: MenuBarItem[] }`，不在 effect 里。
- 解析层只认白名单字段并校验类型；测试覆盖新旧字段混用。

### 受控宿主 API

| API | 行为 | 通道 | 需要的 capability | 平台/降级 |
| --- | --- | --- | --- | --- |
| `showToast(options)` | 启动器上弹提示（title/message/tone） | effect `toast` | 无 | 全平台 |
| `showHUD(title, options?)` | 底部轻提示并关闭启动器 | effect `hud` | 无 | 无悬浮窗时降级为通知 |
| `confirm(options)` | 系统确认框，返回 boolean | `nsh/base` `AlertDialog.show` | 无 | 不可用时抛 `unsupported` |
| `closeView()` / `popToRoot()` | 关闭命令视图，回启动器 | effect `close` | 无 | 全平台 |
| `closeLauncher(options?)` | 关闭视图并隐藏启动器（可带 restoreFocus） | effect `closeLauncher` | 无 | 全平台 |
| `paste(content, options?)` | 写剪贴板后关闭并粘贴回前一个应用 | Clipboard + effect `paste` | clipboard | 合成粘贴仅 macOS，其他平台退化为复制+关闭并提示 |
| `copyText` / `copyImage` / `copyFiles` | 写剪贴板文本/图片/文件 | NSH Clipboard / 原生写文件 | clipboard | 文件写剪贴板需补原生 |
| `readText` / `readImage` / `readFiles` | 读剪贴板 | NSH Clipboard | clipboard | 全平台 |
| `open(target)` / `openUrl(url)` / `openPath(path)` | 打开链接或路径 | NSH `openUrl` / `nsh/desktop.openPath` | openUrl / fs.read | 全平台 |
| `showInFinder(path)` / `reveal(path)` | 在文件管理器中显示 | host RPC `reveal` | host: ["reveal"] | 跨平台实现 |
| `trash(paths)` | 移到回收站 | `nsh/desktop.moveToTrash` | fs.write | 全平台 |
| `openPluginSettings()` | 打开插件设置页 | effect `openSettings` | 无 | 全平台 |
| `launchCommand(options)` | 运行另一条命令 | effect `run` | 无 | 跨插件需目标存在 |
| `updateCommandMetadata({ subtitle })` | 更新命令副标题 | effect `metadata` | 无 | 全平台 |
| `getSelectedText()` | 读当前选中文本 | host RPC `context.selectedText` | selection | macOS 首期 |
| `getSelectedFinderItems()` | 读访达选中项 | host RPC `context.finderItems` | selection | macOS 首期 |
| `getFrontmostApplication()` / `getFrontmostWindow()` | 前台应用与窗口 | host RPC `context.frontApp` / `frontWindow` | selection | macOS 首期，其余返回空 |
| `getApplications()` | 已安装 App 列表 | host RPC `apps.list` | apps | 复用 Apps 原生模块 |
| `pickFiles` / `pickFolder` / `pickImages` / `pickSavePath` | 文件/目录/图片/保存路径选择 | NSH Picker / `nsh/desktop.pickSavePath` | picker | 全平台 |
| `showNotification(options)` | 系统通知 | NSH Notifications | notifications | 全平台 |
| `secureStorage.get/set/delete` | 密钥存取 | host RPC `secureStorage.*` | secureStorage | 系统钥匙串，阶段 4 |
| `onEvent(name, handler)` | 订阅宿主事件 | `host.on` | 无 | 见事件表 |

宿主事件：

| 事件 | 时机 | 数据 |
| --- | --- | --- |
| `enter` / `ready` | 命令开始运行 / 首帧完成 | 无 |
| `show` / `hide` | 启动器显示 / 隐藏（view 命令） | 无 |
| `background` | 后台/调度运行开始 | `{ schedule?: string }` |
| `menu` | 托盘菜单里该插件菜单项被点击 | `{ id }` |
| `schedule` | 定时任务触发 | `{ id }` |

### 存储（knock-sdk/storage）

- **`storage`**：NSH Storage 的 JSON 封装。`getItem`/`setItem`/`removeItem`/`allItems`/`clear`，值支持 string/number/boolean/对象/数组，键按插件隔离；容量沿用 NSH Storage 的 5MB。
- **`PluginCache`**：`new PluginCache({ namespace, capacity = 10MB, ttl })`，磁盘 LRU，数据放 `${cacheDir}`；`get`/`has`/`set`/`remove`/`clear`/`subscribe`。
- **`PluginDatabase`**：uTools `db` 风格文档库，JSON 文件落在 `${dataDir}`。`put`/`get`/`remove`/`allDocs`/`bulkDocs`、`putAttachment`/`getAttachment`，文档带 `_id` 与 `_rev` 做冲突检测，单文档上限 1MB，附件上限 10MB（只能新建不能覆盖）。
- **`secureStorage`**：`get`/`set`/`delete` 走系统钥匙串；`password` 偏好也写入安全存储，宿主在启动参数里把解析后的值传给插件。
- **权限**：声明 `storage` 能力时，宿主自动把 `${dataDir}` 读写加入 NSH fs 能力；cache/database 不需要再声明 fs。
- **并发**：view 与 service 同时写库时用 `_rev` 检测冲突；小状态跨命令同步沿用 NSH Storage 的 `change` 事件。

## CLI：knock

独立 npm 包 `knock-plugin-cli`，命令名 `knock`，不依赖任何仓库的克隆：

```bash
npm install -g knock-plugin-cli

knock init my-plugin --id com.example.myplugin --title "My Plugin"
cd my-plugin
knock build          # 产出 dist/<id>.zip，用于安装/发布
knock dev            # 本地热更新开发
```

### knock init

- 从 CLI 内置模板生成独立插件项目：

  ```text
  my-plugin/
    plugin.json        清单
    nsh.json / nsh.lock  依赖：knock-sdk（github 源）
    tsconfig.json
    .gitignore
    README.md
    src/
      index.tsx        view 命令入口
      run.ts           no-view 命令入口
  ```

- 调用 `nsh add github:hcl-z/knock` 把 `knock-sdk` 加进依赖。
- 检测 `nsh` 是否安装；缺失时提示安装方式并退出。
- 选项：`--id`、`--title`、`--template`（默认 `basic`）；没有传的字段交互式询问或用默认值。

### knock build

- 读取当前目录的 `plugin.json`，按命令/小组件/资源入口逐个调用 `nsh build <entry> -o <tmp>/<entryKey>`；同时收集每个入口产出的 `assets/`。
- 打包 `dist/<id>.zip`：`plugin.json` + `bundles/<命令名>.js`（widget 为 `bundles/widget-<name>.js`，resources 为 `bundles/resources.js`）+ `assets/<entryKey>/…`，格式与市场包一致（stored 无压缩、UTF-8 文件名）。
- 输出 zip 路径、大小与 sha256 哈希（路径 + `\0` + 内容 + `\0` 排序拼接后 sha256，与 Knock 安装校验一致）。
- 选项：`--out <dir>`（默认 `dist`）、`--json`。

## 本地开发与热更新（knock dev）

### 目标体验

1. 插件项目里运行 `knock dev`，终端打印开发服务地址与「等待 Knock 连接」。
2. Knock 自动发现开发中的插件（不需要安装、不需要重启），在插件列表里标记为「开发中」。
3. 打开命令视图；修改 `src/` 保存后，CLI 自动重建，Knock 自动刷新当前视图（约 1 秒内看到新界面）。
4. 构建错误、`console.log` 与运行时错误显示在终端；构建失败时保留上一版继续运行。
5. 可以同时开多个 `knock dev`（不同插件）；退出 CLI 后 Knock 自动移除开发插件，若已安装正式版则恢复正式版。

### CLI 侧

- **监听与重建**：监听 `src/**`（含图片等资源文件）与 `plugin.json`（防抖约 150ms），复用 `knock build` 的构建逻辑；每次成功构建递增 `revision`。构建失败时保留上一次成功的 bundle，记录 `error`。
- **本地开发服务**：启动 HTTP 服务，只监听 `127.0.0.1` 的随机端口，生成一次性 token（每次 `knock dev` 不同）。接口（请求需带 `x-knock-token` 或 `?token=`）：
  - `GET /state` → `{ revision, pluginId, manifestHash, error }`：供 Knock 轮询，体积很小；
  - `GET /manifest` → `plugin.json` 文本；
  - `GET /bundles` → `{ [key]: source }`（命令名、`widget:<name>`、`resources`），只在 revision 变化时拉取；
  - `GET /assets/<entryKey>/<path>` → 入口的静态资源文件（供 `AssetBase::Http` 读取）；
  - `POST /log` → 接收 Knock 转发的插件日志/错误，CLI 打印。
- **会话登记**：启动后写入 `~/.knock/dev/<pluginId>.json`：`{ pluginId, url, token, pid, startedAt }`；退出或异常结束时删除（启动时清理 pid 不存在的残留文件）。Knock 通过这个目录发现开发中的插件，CLI 不需要知道 Knock 的数据目录。
- **终端输出**：连接状态、构建结果（耗时/大小）、错误堆栈、插件日志（带命令名与时间）。

### Knock 宿主侧

- **发现**：新模块 `lib/shell/dev.ts` 轮询 `~/.knock/dev/*.json`（约 700ms 一次；启动器显示时立即检查一次）。只接受 `http://127.0.0.1:<port>` 或 `http://localhost:<port>` 的地址。
- **连接与加载**：读 `/state`，revision 变化时拉取 `/manifest` 与 `/bundles`，按正常 manifest 校验（同样的 schema、id、路径与能力校验）后构造内存中的 `LoadedPlugin`（`source: 'dev'`），与已安装插件合并：同 id 时开发版覆盖正式版，并在插件列表/设置里标记「开发中」。不写入插件目录，不参与市场与卸载清理。
- **热更新**：
  - 当前运行中的命令属于该插件：用新 bundle 更新 `running().config`（nonce 递增）重新加载 MiniApp，视图回到首帧（VM 重新加载，组件状态清空；需要保留的状态写 `storage`）。
  - 该插件有 service：先停旧服务再启新服务；menu-bar 命令重新运行；已打开的 widget 递增 nonce 刷新。
  - 命令、关键词、触发器、偏好定义变化时重建命令索引与调度任务（复用 `loadPlugins` 的索引/托盘/调度刷新逻辑，只是数据源换成开发插件）。
- **构建错误**：`/state.error` 非空时保留上一版运行，同时 toast/状态提示构建失败；错误详情在终端看。
- **日志回传**：MiniApp 新增 host RPC `log`（与 `result` 一样自动放行）；SDK 在加载时包装 `console.log/warn/error`（有 `log` 通道时才转发，失败静默忽略）。Shell 收到后转发到对应开发会话的 `POST /log`；非开发插件只写宿主日志。命令超时/未捕获错误也转发。
- **断开**：会话文件消失或连续轮询失败时移除开发插件；若当前视图是该插件的命令则关闭视图并提示；同 id 的正式版恢复生效。
- **安全**：只连 loopback、token 来自用户目录的会话文件；开发插件同样经过 manifest 校验并受 capability 沙箱约束；不自动安装、不跨重启保留。

### 限制与取舍

- 热更新只重载 TSX bundle，不改宿主原生代码；插件不支持 Rust 扩展，所以不需要重新编译。
- 视图状态会清空（QuickJS VM 重建）；用 `storage` 保存草稿或列表状态可以获得接近无缝的体验。
- 构建失败时继续运行上一版，避免改坏代码后插件直接消失。
- 开发服务只监听本机回环地址，token 每次会话不同；不暴露到局域网。

## 界面：直接用 NSH（经 knock-sdk/ui 分发）

- 插件入口是普通 TSX：从 `knock-sdk/ui` 取 `View`、`Text`、`Image`、`Scroll`、`List`、`Input`、`Button`、`Select`、`Switch`、`Checkbox`、`DatePicker`、`Markdown` 等组件；从 `knock-sdk` 取 `signal`、`computed`、`effect`、`mount`、`keymap`。图片等资源用 TSX 静态 import（见「静态资源」）。
- 组件包装保持 NSH 的响应式规则：组件体只运行一次，signal 在 JSX 绑定里读取，列表用 `List` 的 `each` 和访问器参数。
- 视觉风格（颜色、圆角、间距）默认用 `theme` token，插件可用 `style` / `class` 覆盖。

## 宿主侧改动

1. **协议层**：`lib/plugins/types.ts` 扩展 `PluginEffect`（hud/openSettings/run/metadata/notify）与菜单栏结果值；`lib/plugins/result.ts` 白名单解析；补单测。
2. **Shell 命令**：`applyPluginEffect` 处理新效果；`onMiniResult` 处理 hud；`launchCommand` 支持 `launchContext`；menu-bar 结果应用到托盘菜单；`buildConfig` 的 params 增加 `context`。
3. **能力翻译**：`lib/plugins/nsh-caps.ts` 增加 `storage` → `${dataDir}` fs 根、`webview` 映射、`selection`/`apps` 只走 host RPC、`host` 自动加入 `log`；`lib/plugins/capabilities.ts` 加新能力的标签、风险、说明与后台可用性；市场权限展示同步。
4. **manifest 与校验**：`plugin-manifest.schema.json` 和 `lib/plugins/validate.ts` 把 `commands[].triggers` 改为单对象 `trigger` 并移除 `keyword` 类型，加 `appPicker` 字段类型、`platforms`、files trigger 数量与 exclude、host RPC 白名单、新 capability。
5. **表单控件**：`lib/shell/components.tsx` 的 `FieldControl` 给 file/directory 加选择按钮，新增 appPicker（从 App 列表选）；参数表单和插件设置页共用。
6. **菜单栏与托盘**：`lib/shell/background.tsx` 的托盘菜单渲染插件的 `menu` 项（含子菜单、勾选、禁用、快捷键）；点击发 host 事件；`applyMenuBarResult` 支持动态标题/图标/菜单。
7. **开发模式**：新增 `lib/shell/dev.ts`（会话发现、轮询、加载开发插件、热重载、日志转发）；`App.tsx` 启动时开始轮询；设置页显示开发插件与断开入口；`MiniApp` 新增 `log` host RPC（Rust 侧发出事件，Shell 转发给开发服务）。
8. **原生模块**（`ext/plugins-native`）：`MiniApp` 注册新 host RPC：`reveal` 跨平台、`context.selectedText` / `context.finderItems` / `context.frontApp` / `context.frontWindow`（macOS AX/Finder 脚本）、`clipboard.writeFiles`、`apps.list` / `apps.icon`（复用 Apps 模块）、`secureStorage.*`（系统钥匙串）、`log`；新增命令把宿主事件推给插件（`HostChannel.send`）。macOS 辅助功能权限缺失时返回 `unsupported`，不弹错误。
9. **事件通道**：`lib/shell` 按方案 7 发 `enter`/`ready`/`show`/`hide`/`background`/`schedule` 事件，按需加 `menu`。
10. **静态资源**：`loader` 暴露插件版本目录；`buildConfig` / widget 配置带 `assetsDir` 或 `assetsUrl`；`MiniApp`（Rust）用 `AssetBase` + `AppView::set_asset_base` 在加载前设置资源根。

## 文档、模板与示例

- **文档**：`website/`（VitePress 站点）作为插件开发文档：CLI（init/build/dev 与热更新）、manifest 字段、命令模式、触发器、SDK 分层入口与 `knock-sdk/ui` 组件、静态资源、宿主 API、能力与权限、平台差异、迁移指南、构建与发布。
- **模板**：`templates/basic/` 内置在 CLI 包里，`init` 复制生成：一个 view 命令（`knock-sdk/ui` 的 `List` + `Input` + 快捷键，含一张静态 import 的图片）、一个 no-view 命令（`runNoView` + toast + 复制）、一个偏好与触发器。
- **示例迁移**：剪贴板历史改用 `knock-sdk` 与 `knock-sdk/ui`，作为回归样本；TinyPNG 保持复杂界面样本。
- **架构文档同步**：落地后更新 `docs/plugins.md`（SDK、CLI、host API、effect 与能力扩展）、`docs/background-and-native.md`（新 host RPC、事件通道、原生模块）、`docs/shell.md`（effect、菜单栏菜单、开发模式）、`docs/data.md`（storage 自动授权 `${dataDir}`、`~/.knock/dev` 会话文件）。

## 分阶段

1. **CLI 基础与 knock-sdk**：建 `knock-plugin` 工具仓库；`knock-sdk` 按三个入口分发（根、`ui`、`storage`）；`knock-sdk/ui` 包装 NSH 组件；CLI 实现 `knock init` 与 `knock build`（含按入口打包 `assets/`）；基础宿主 API（toast/close/confirm/copy/paste/open/reveal/openSettings/launchCommand）；上下文的单 `trigger` 与 `context.input`（宿主校验、匹配与文档同步）；静态资源的宿主加载（`AssetBase`）；文档站与示例；迁移剪贴板历史。
2. **本地热更新开发**：`knock dev` 开发服务（watch、重建、会话文件、`/state` `/manifest` `/bundles` `/assets` `/log`）；宿主 `lib/shell/dev.ts`（发现、加载开发插件、视图/服务/菜单栏/小组件热重载、断开恢复、开发资源 base）；`log` host RPC 与 SDK `console` 转发；设置页「开发中」标记与断开。
3. **宿主协议与 API 增强**：effect `hud`/`openSettings`/`run`/`metadata`/`notify`、菜单栏菜单与动态 subtitle、`launchContext`、宿主事件与生命周期、参数表单文件选择与 appPicker、`platforms` 过滤。
4. **上下文与原生能力**：`selection` 能力与原生读取（选中文本、访达选中项、前台窗口）、window 触发匹配、剪贴板文件写入、`apps` 能力、`reveal` 跨平台。
5. **存储与高级能力（已落地）**：`PluginCache`、`PluginDatabase`、钥匙串安全存储、`webview` 与 `process`（含 `env`）能力及 SDK 包装、deeplink、插件管理的 AI 协议声明展示、CLI `publish`；追加 `screen` 能力（显示器、光标、截屏、取色、模拟键鼠）。

## 验收

- 在任意空目录执行 `knock init my-plugin` 得到可构建项目，`knock build` 得到 `dist/<id>.zip`，不依赖任何仓库克隆。
- 项目自动引入 `knock-sdk`，按文档从 `knock-sdk` / `knock-sdk/ui` / `knock-sdk/storage` import 后能构建并在 Knock 里从 zip 安装运行；TSX 里 `import logo from './logo.png'` 的资源能在插件视图显示，zip 里带 `assets/<entryKey>/…`，`knock dev` 下换图保存后视图刷新。
- `knock dev` 启动后 Knock 自动出现开发插件；修改源码保存后约 1 秒内当前视图刷新；构建错误与 `console.log` 出现在终端；退出 CLI 后开发插件消失。
- 用模板能在 5 分钟内得到一个带搜索、列表、动作、偏好、触发的插件（界面用 `knock-sdk/ui`）。
- 对照表里阶段 1–4 的常用能力有对应实现与文档；至少用剪贴板历史、JSON 工具、TinyPNG 和一个使用选中文本/窗口触发的示例验证。
- 未声明 capability 调用宿主 API 返回 `capability-denied`；平台不支持返回 `unsupported`；错误码写进文档。
- 旧插件不改能运行；`nsh build`、`nsh test` 通过。

## 风险与取舍

- **SDK 包装层**：`knock-sdk/ui` 只做薄包装与默认样式，不做高层套件；避免限制插件样式，同时保证插件不直接依赖 NSH 内部细节、命名统一。底层 NSH 能力变化时由 SDK 适配。
- **不向插件提供内置图标集**：插件先用 emoji、文字或自带的 SVG/PNG 资源（静态 import）解决图标需求；主体继续用 `nsh-icon` / `nsh-icon-lucide`，不做额外的 TSX 图标包。后续确有需要时再评估独立图标包。
- **静态资源随插件包分发**：资源由 `nsh build` 输出到 `assets/`，`knock build` 按入口命名空间打进 zip；宿主通过 `AssetBase` 挂载目录或开发服务 URL。资源文件计入 zip 上限（2000 条 / 32MB）；大文件/用户文件走 `${dataDir}`。
- **CLI 依赖**：CLI 需要本机有 `nsh` 才能构建（init 会检查并提示）；CLI 通过 npm 分发，Node 24+。
- **热更新限制**：重载会清空视图状态；构建失败保留旧版本；不支持热更宿主原生代码。
- **仓库分工**：`knock-plugin` 放 SDK 与 CLI，`knock-plugins` 放市场索引与插件包；插件项目独立，不需要 clone 任一仓库来开发。
- **沙箱边界**：不提供 Node.js/preload、npm 包和任意子进程；uTools 依赖 Node 的插件需要改写。阶段 5 的 `process` 白名单能力是高风险的显式选择，默认不提供。
- **平台差异**：选中文本、访达选中项、合成粘贴、钥匙串等 macOS 先做，其他平台返回 `unsupported`。
- **协议演进**：SDK 打包进插件，协议只加字段、宿主解析用白名单；依赖新宿主能力时旧宿主返回错误而不是静默失败。
- **权限模型**：每个新宿主 API 都对应 manifest capability，市场权限页展示；host RPC 名称白名单，不能任意调用。
- **资源限制**：QuickJS 堆 256MB、Storage 5MB；大文件和大数据走 `${dataDir}` 文件与 `PluginDatabase`，列表用 NSH `List` 虚拟化。
- **不做**：uTools 账号/支付/云同步、Raycast Store 与 Pro AI 模型、浏览器扩展读取标签页、内置 OAuth 回调服务。屏幕截图、取色与模拟键鼠由 `screen` 能力 gated（默认关闭，安装前强提示）。

## 需要先验证

对应 [`tech-verification.md`](./tech-verification.md) 新增条目：

- 根 `nsh.json` 作为 TSX nshm 包被 `nsh add github:` 解析；多个子路径 exports（`knock-sdk/ui` 等）在 `nsh build` 与 `nsh check` 下都能正确解析。
- 插件 `AppView` 通过 `AssetBase::Directory` / `AssetBase::Http`（`AppView::set_asset_base`）能正确加载 `asset:/…` 资源；`nsh build` 产出的 `assets/` 与 `asset:/` 引用在 `knock build`、`knock dev` 下都能解析（`nsh build` 产物已确认：`assets/<相对路径>` 与 `ImageAsset { url: "asset:/…", size }`）。
- 宿主轮询 `~/.knock/dev/*.json` 并 `fetch` 本地开发服务（`127.0.0.1` 已在网络白名单）；`refreshRunning` 递增 nonce 重新加载 MiniApp 的热重载行为。
- MiniApp 的 `log` host RPC 与 SDK `console` 转发链路（插件日志回到终端）。
- 宿主通过 `HostChannel.send` 把事件推到插件 `host.on`（菜单栏菜单、生命周期事件）。
- `AlertDialog.show`、`Picker`、`WebView` 在沙箱插件 AppView 里按 capability 可用。
- macOS 辅助功能/自动化读取选中文本、窗口标题、访达选中项的授权与降级。
- 插件 AppView 的 `process` 能力白名单是否可按需授权（阶段 5 前）。
