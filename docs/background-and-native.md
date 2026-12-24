# 后台与原生扩展

这一层负责把插件代码真正跑起来，并接到托盘、菜单栏、小组件和系统原生 API 上。

## MiniApp 边界（Rust 原生组件）

- `plugins-native` 提供 `MiniApp` 原生组件，内部持有一个 NSH `AppView`。
- 启动时把配置传给原生组件：插件 bundle 源码、capability JSON、应用 ID、插件目录、nonce、静态资源根（安装版 `assetsDir` 或开发版 `assetsUrl`）、启动事件列表、参数（插件 ID、命令名、模式、参数、偏好、input、launchContext、是否后台、环境信息）。
- 加载前用 `AssetBase::Directory` / `AssetBase::Http` 调用 `AppView::set_asset_base`，插件里 `asset:/…` 的资源解析到该入口的资源目录或开发服务。
- 宿主侧 host RPC：`result` 回传运行结果；`log` 转发插件日志（原生组件发出 `log` 事件）；`event` 命令把宿主事件经 `HostChannel::send` 推给插件 `host.on`；其余 Knock 宿主 API（`reveal`、`knock.run`、`view.declare`、`picker.*`、`context.*`、`apps.*`、`secureStorage.*`、`clipboard.writeFiles`、`screen.*`）由 Rust 的通用桥接转发给 Shell：MiniApp 发出 `rpc` 事件（`{ id, method, params }`），Shell 的 `lib/shell/host-bridge` 处理并回 `rpc-reply` 命令，Rust 保存的 `HostCall` 再以 `{ ok, value | error }` 信封 resolve。NSH 仍按插件 manifest 翻译的 `capabilities.host` 白名单拦截未授权 RPC（`view.declare` 仅下发给前台 `view` 模式命令）。
- 下发的事件：`enter`（加载时）、`background`/`schedule`（后台与调度运行加载时）、`menu`（托盘菜单项点击）、`show`/`hide`（App 视图可见性变化，发给运行中的 view 命令）、`search`/`filter`/`action`/`key`（命令视图外壳交互回传，带 `rev` 序号）；`ready` 由 SDK 在 `mount` 后的下一轮事件循环本地派发。
- 原生模块：`Dialogs`（NSOpenPanel 选文件/目录返回绝对路径）、`Keychain`（系统钥匙串 get/set/delete/deleteService，按 service 批量清理只用于卸载）、`Pasteboard.writeFiles`（文件写剪贴板）；`Focus` 提供 `trusted`、`requestTrust`（AXIsProcessTrustedWithOptions 弹出辅助功能授权提示）、`selectedText`/`selectedTextFor`、`frontWindow`/`windowFor`（AXUIElement 读取选中文本与窗口标题）和 `finderItems`（Finder 脚本读取选中项）；`Screen` 提供 `displays`（NSScreen + CGDisplay）、`cursor`（CGEvent 光标位置）、`capture`（CGDisplayCreateImage，按 rect 在像素空间裁剪并用 NSBitmapImageRep 编码 PNG data URL）、`colorPick`（NSColorSampler 系统吸管，返回 sRGB 十六进制）和 `keyboardTap` / `mouseMove` / `mouseClick` / `mouseDrag`（CGEvent 发送，需要辅助功能授权）。Shell 的 host bridge 在 macOS 调用这些模块，其他平台返回 `unsupported`。
- 支持停止命令；修改配置会先停掉旧实例再加载新 bundle；前台运行时刷新（nonce 递增）会重新加载。

## 结果与效果

- 插件通过 host RPC `result` 回传结果：成功是 `{ ok: true, value, effect? }`，失败是 `{ ok: false, error }`。
- `effect` 是可选的效果声明，由协议层的解析函数过滤（不认识的字段直接忽略，旧插件行为不变）：
  - `close`：关闭命令视图，启动器留在原地、焦点回到搜索框；
  - `closeLauncher`：关闭命令视图并隐藏启动器；
  - `hideWindow` / `showWindow`：只隐藏 / 重新显示并聚焦启动器窗口，保留当前视图继续运行；
  - `restoreFocus`：隐藏后把焦点还给前一个应用；
  - `paste`：关闭并隐藏启动器、还焦点，然后发一次合成 Cmd+V；
  - `toast`：用指定文案和色调弹提示，替代默认的“结果值文案”；
  - `hud`：轻提示，启动器可见时弹 toast 后隐藏，隐藏时发系统通知；
  - `openSettings`：关闭当前视图并打开该插件设置页；
  - `run`：关闭当前视图并运行另一条命令（可带参数、context 作为目标的 `launchContext`、后台运行）；
  - `metadata`：更新该命令在启动器结果里的副标题（`null` 清除）；
  - `notify`：宿主代发系统通知。
- Shell 收到结果后先弹提示（窗口隐藏时另发系统通知），再按效果关视图、隐藏启动器、还焦点、发粘贴。
- 合成粘贴需要辅助功能权限（CoreGraphics 的 `CGPreflightPostEventAccess`）。没有权限时不发送按键，只完成“复制 + 关闭 + 还焦点”，并提示一次（toast + 系统通知）；提示每个应用生命周期只出一次。

## 焦点还原

- `Focus` 原生模块（`plugins-native`，仅 macOS 有实现，其余平台返回空/失败）提供四件事：读当前前台应用（pid、bundle id、名字、是否是自己）、按 pid 激活应用、检查能否发送合成按键、发送一次 Cmd+V。
- 启动器显示时记录当前前台应用（前台不是自己时才记录）；隐藏启动器时若当前前台仍是自己，就激活记录的应用。用户在别处点击导致的失焦不抢焦点（此时前台已是别的应用）。
- 打开 App、文件或小组件前会抑制这一次还焦点，让系统把焦点交给新打开的东西。
- 失焦隐藏只收起窗口并还焦点，保留窗口现场供下次显示恢复；显式关闭（Esc）、效果 `closeLauncher`/`paste` 和打开文件/App/小组件后走 `hideLauncher`，先重置查询、选中、上下文、视图与草稿再还焦点。

## 命令运行

- **view 命令**：启动器内进入命令视图，嵌入 MiniApp 显示插件界面；结果事件显示 toast；按 Esc 返回列表并停止 MiniApp。
- **no-view / menu-bar 命令**：不显示界面，在隐藏的 MiniApp 里运行；结果通过 toast 显示，窗口隐藏时同时发系统通知；超时后自动关闭。
- **后台运行区**：主窗口根部有一个不可见的容器，渲染所有后台/调度/菜单栏运行的 MiniApp（注册 ref 供宿主发事件）；结果到达后完成对应运行（超时或取消也会走同一完成路径）。后台/调度运行在加载时收到 `background` 事件，调度运行另收 `schedule` 事件。
- **常驻服务**：声明为 service 的命令在插件加载完成后启动，渲染在单独的隐藏容器里，不设超时、不产生搜索结果；插件重载时先停旧服务再启新服务，应用退出时清空。服务与同插件的视图命令共享同一插件存储。

## 调度、托盘、菜单栏与小组件

- **调度器**：扫描声明了 schedule 的 no-view / menu-bar 命令，按间隔创建任务；任务有超时、并发策略、失败上限；有网络能力需求的命令在网络不可用或受限时跳过。
- **托盘**：托盘菜单依次是「打开启动器」（显示当前配置的全局快捷键）、「检查更新…」（有可用更新时多一行「发现新版本 vX」，点了打开启动器看更新胶囊）、「设置… / 插件市场… / 插件管理…」、各菜单栏命令（显示动态标题，可带子菜单/勾选/禁用/快捷键）、各小组件入口、「关于 Knock vX (build)」、「重启 Knock」和退出；开发运行（`appInfo().development`）使用独立的琥珀橙色图标（`assets/icon-dev.png`）、`Knock (Dev)` tooltip 及关于菜单 `dev` 标识以便与正式版区分；菜单栏命令返回的标题/图标/tooltip/菜单树更新写回托盘状态，点击菜单项把 `menu` 事件（`{ id }`）发给对应命令或常驻 service。
- **菜单栏命令**：插件加载后立即运行一次；托盘菜单点击或动作再次触发。
- **小组件**：插件声明 widget 后，以独立 panel 窗口打开；每个小组件有自己的刷新间隔，定时递增 nonce 让 MiniApp 重新加载；配置中包含 widget 命令的偏好与 widget 模式的能力。
- 插件重载时：取消旧调度、重建任务、刷新托盘、重新启动菜单栏命令；应用退出时释放调度器并取消所有后台运行。
- 插件列表由已安装插件与开发插件合并（同 id 开发版覆盖）；被禁用（`app-settings.json` 的 `disabledPlugins`）的插件不参与搜索、调度、托盘、菜单栏命令、service 和小组件，已打开的对应视图/小组件会关闭。合并后统一刷新调度、托盘、菜单栏命令、service，当前运行中的 view 命令若插件或 bundle 变化则递增 nonce 重载，插件被移除时关闭视图并提示，已打开小组件递增 nonce 刷新。
- 全局快捷键与命令快捷键由快捷键管理器统一注册：启动器快捷键与命令级快捷键共用 `GlobalShortcut`，设置变更、插件启停或卸载后重新计算占用与冲突并反注册失效快捷键；录制快捷键期间先反注册全部快捷键并暂停窗口内快捷键，录制结束后重新同步。

## 原生扩展与第三方库

- Rust 扩展只放真正需要系统 API 或原生组件的逻辑：`MiniApp` 封装 `AppView` 生命周期；`Apps` 模块封装跨平台 App 发现与图标；`Files` 模块做文件索引；`Focus` 模块做前台应用、合成粘贴与辅助功能状态（macOS）；`Dialogs`、`Keychain`、`Pasteboard`、`Screen` 提供文件选择、钥匙串、剪贴板文件与屏幕/输入能力（macOS 首期）。
- 图标通过 `nsh-icon` / `nsh-icon-lucide` 两个 nshm 包提供：`nsh-icon` 提供渲染组件，`nsh-icon-lucide` 只导出用到的 Lucide 图标数据，打包时按引用裁剪。
- App 发现依赖 vendored 的 `appcatalog`（见 [`apps.md`](./apps.md) 和 [`plugins.md`](./plugins.md) 中的构建说明）。
