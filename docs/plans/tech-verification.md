# 技术验证

实现前要确认的机制。已验证的标「已确认」并给出结论，未验证的写清验证方法和它影响哪个方案。

| 编号 | 问题 | 验证方法 | 影响 |
| --- | --- | --- | --- |
| V1 | `AppView` 有没有不卸载就隐藏的接口 | 查 `nsh-platform-macos` 的 `AppView` API 与 `nsh-engine` 的运行时 | 方案 7（已放弃视图热缓存，结论：没有 pause/resume，隐藏即 unload） |
| V2 | 宿主能不能主动给插件推事件 | `HostChannel.send` 已存在（`nsh-engine` 的 `host_channel.rs`），`host.on` 在 TSX 侧可监听 | 方案 7 生命周期事件（已确认可行） |
| V3 | 插件能不能写自己的数据目录 | 常驻 service 模式下 `fs` 能力是否放行；`${dataDir}` 在 service 与 view 里是否同一个目录 | 方案 5 存储拆分 |
| V4 | 能不能给窗口开保存对话框 | 查 `nsh-core` 的文件对话框 API | 方案 8（已确认：选文件/目录可用；nsh 0.10 的 `nsh/desktop` 提供 `pickSavePath`） |
| V5 | 辅助功能权限与合成按键 | `nsh` 的 accessibility 只有 `announce` / `setAccessibilityFocus`，发合成 Cmd+V 必须走原生 CGEvent | 方案 2 粘贴回前一应用（只能 macOS，且要用户授权） |
| V6 | 组合输入期间各平台的行为 | `onCompositionChange` 的 `composing` 标记在 macOS 上是否可靠；提交文本是否先于组合结束到达 | 方案 3 IME |
| V7 | 能否给子进程发额外二进制 | `nsh package` 的产物布局与 `ext/plugins-native` 的分发方式 | 方案 4 helper 进程（已降级为不做） |
| V8 | `Input` 的 `pasteBehavior` 与 `onPaste` 的文件/图片字段 | `pasteBehavior="report"` 时 `onPaste` 是否带 `files` / `uris` | 方案 1 粘贴上下文 |
| V9 | 宿主能否向运行中的插件推事件 | 在 MiniApp 的 Rust 侧调用 `HostChannel.send`；插件 `host.on` 订阅并实测 | 方案 6 菜单栏菜单、生命周期事件 |
| V10 | `AlertDialog.show`、`Picker`、`WebView` 在沙箱插件 AppView 里是否按 capability 可用 | 在插件 bundle 里调用并检查返回与错误码 | 方案 6 确认框、表单文件选择、内嵌浏览器 |
| V11 | macOS 读选中文本、窗口标题、访达选中项的授权与降级 | 原生 AX / Finder 脚本试读，未授权时看错误 | 方案 6 `selection` 能力与 window trigger |
| V12 | 根 `nsh.json` 作为 TSX nshm 被 `nsh add github:` 解析；多子路径 exports（`knock-sdk/ui` 等）在 `nsh build` 与 `nsh check` 下可用 | 本地 `--path` 验证多 exports 与构建；推送到 GitHub 后 `nsh add github:` 试装 | 方案 6 SDK 包分发 |
| V13 | 插件 AppView 的 `process` 能力白名单能否按需授权 | 声明 `process.execute` 并运行白名单命令 | 方案 6 阶段 5 可选能力 |
| V14 | 宿主轮询 `~/.knock/dev/*.json`、`fetch` 本地开发服务（127.0.0.1）并热重载当前视图；MiniApp 的 `log` host RPC 能把插件 console 日志转回终端 | 起一个假开发服务，在 Knock 里改 revision 观察视图刷新；插件 console.log 看终端输出 | 方案 6 `knock dev` 热更新 |
| V15 | 插件 `AppView` 设置 `AssetBase::Directory` / `AssetBase::Http` 后 `asset:/…` 资源可加载；`nsh build` 产出的 `assets/` 与 `asset:/` 引用在 MiniApp 里解析正常 | 在 `MiniApp` 配置里传 `assetsDir` / `assetsUrl` 并用 `set_asset_base`；用一个 import 图片的插件在安装版与 `knock dev` 下验证 | 方案 6 静态资源 |
| V16 | 屏幕 API：显示器/光标/截屏/取色/模拟键鼠在 macOS 的授权、坐标与降级 | 用 `Screen` 原生模块在 Knock 里手动验证；屏幕录制授权、辅助功能授权、未授权时的 `unsupported` | 方案 6 `screen` 能力 |
| V17 | 宿主 `Input` 与原生 `AppView` 之间能否来回切换焦点 | 在命令视图里加一个宿主 `Input`，用 ref 抢焦点与让焦点，观察 MiniApp 是否失焦、能否还回去；查 `AppView` 有无 focus API | 方案 10（全案前提） |
| V18 | 按键转发是否可行 | 搜索框持焦时按 `up` / `down` / `tab` / `↵`，看是否被 `Input` 吞掉；MiniApp 持焦时宿主 `keymap.bind` 能否截获 | 方案 10 按键转发 |
| V19 | 插件首次声明前后的头部形态切换是否闪动 | 渲染标题头 → 收到第一次 `view.declare` 切到输入框形态，观察是否有可见跳动；试等 `ready` 事件再切 | 方案 10 首帧 |
| V20 | 命令视图加底栏后 MiniApp 内容是否被压住 | 渲染 `CommandFooter` 后量 MiniApp 可用高度，用 flex 布局的插件验证不裁切 | 方案 10 底栏 |
| V21 | `MenuPanel` 的 `NavItem.icon` 能否吃 `resolvePluginIcon` 的三态结果 | `renderIcon` 目前只接宿主 `IconName`；试传 `{ kind: 'image', src }` 与 `{ kind: 'glyph', text }` | 方案 10 筛选器弹层与 ⌘K 插件段 |
| V22 | 高频输入下 `rev` 往返是否可靠 | 连续输入时交错发 `view.declare` 与 `search` / `key` 事件，检查插件是否丢弃过期 `rev`、动作是否打到错的闭包 | 方案 10 线协议 |
| V23 | 原生托盘菜单是否支持分隔线与分组标题 | 查托盘原生 API 的菜单项类型；试渲染不可点击的分组标题与分隔线 | 方案 10 托盘增量（`alternate` 依赖 macOS Sonoma+ 的 ⌥ 变体，支持再定） |

## 已确认的结论

- **V1**：`AppView` 只有 `load` / `stop`，没有 pause/resume。隐藏视图必然卸载，保留状态只能靠自己缓存数据。
- **V2**：`HostChannel.send` 存在，可向运行中的插件推事件；TSX 侧用 `host.on` 订阅。宿主→插件事件通道可行。
- **V4**：文件对话框可选文件/目录/图片；`nsh/desktop` 另有 `pickSavePath`，可以弹保存路径选择。
- **V5**：合成按键要自己写原生模块并申请辅助功能权限，只能做 macOS 首期，且必须能优雅降级。
- **V12**（部分）：TSX nshm 包（顶层 `nsh.json` + 多子路径 `exports`）经 `nsh add --path`、`nsh build`、`nsh check` 已验证可用；GitHub 拉取待验证。
- **V15**（部分）：`nsh build` 对静态 import 的资源会输出 `assets/<相对入口目录的路径>`，bundle 里写成 `asset:/…`，图片导出 `ImageAsset { url, size }`；宿主侧 `AppView::set_asset_base` 与 `AssetBase::Directory` / `AssetBase::Http` API 已在 nsh 0.10 源码确认，待接入 MiniApp 后实测。
- **V16**（待手动验证）：`Screen` 原生模块已实现（NSScreen/CGDisplay/CGEvent/NSColorSampler），host bridge 按 `screen.capture` / `colorPick` / `input` 放开 RPC；未授权返回 `unsupported`。自动化测试无法覆盖系统授权弹窗与真实截屏，需要在 Knock 里手动走一遍。
