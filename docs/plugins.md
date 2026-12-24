# 插件平台

插件是一次安装、提供多个入口的包：每个入口可以是命令、触发器、菜单栏项、小组件或资源提供器。Shell 只索引入口，不把插件当成单页应用。

## 插件包模型

- 一个插件包由 manifest、构建后的命令 bundle 和按入口分目录的静态资源（`assets/<entryKey>/…`）组成；插件安装在数据目录的插件目录中。
- 命令模式：view（带界面）、no-view（无界面）、menu-bar（托盘菜单项）、service（插件加载后常驻的后台服务，不出现在搜索结果里）；命令可带参数、偏好、快捷键动作和触发器。
- 命令的 `trigger` 声明它接收哪种上下文输入，可以是单个对象（text / files / image / window）或一组对象（至少一项）；同类型的多个触发器按声明顺序匹配，命中第一个即止，一条命令每次只出现一条触发结果。命中后命令显示在对应触发分组里，运行时把输入值直接放进 `context.input`（`string` / `TriggerFile[]` / `ImageInput` / `WindowInput`，普通搜索为 `null`）；有多个不同类型触发器的命令由插件按输入类型区分。`keywords` 只用于搜索。
- 命令可声明 `platforms` 限定可用平台，不匹配的命令不进入索引；参数与偏好字段类型包含 `text`、`password`、`dropdown`、`checkbox`、`file`、`directory`、`appPicker`。
- 插件可以声明通用偏好、命令级偏好、小组件、资源入口，以及工具 / MCP / Skill 的协议字段。
- manifest 有 JSON schema，运行时再做校验：ID、路径安全、入口存在性、触发规则（trigger 单个或数组、文件数量与排除扩展名、窗口应用列表、文本正则）、平台列表、能力与入口的交叉约束（例如文件触发要求 `fs.read`、窗口触发要求 `selection`、`appPicker` 要求 `apps`、工具要求同名 no-view 命令）。
- manifest 的 `icon` 可以是 emoji/文字、`lucide:<name>`、`data:` 或 `http(s)` 图片地址，或插件包内相对路径的图片资源（如 `assets/<entryKey>/…`）；Shell 在插件加载后把包内资源读成 data URL 缓存（安装版读 `packageDir`，开发版走本地开发服务），结果行、插件管理和市场共用同一套图标渲染，读不到时退回文字占位。
- capability 是运行权限：插件声明自己需要什么，Shell 翻译成 NSH capability JSON，交给运行时按命令模式和前后台强制执行。剪贴板默认只在前后台命令中开放，常驻服务要持续读剪贴板时需声明独立的“剪贴板监控”能力（中等风险，安装时确认）。声明 `storage` 时自动把 `${dataDir}` 与 `${cacheDir}` 的读写加入 NSH fs 能力；`selection`、`apps`、`secureStorage`、`screen` 只通过 host RPC 白名单下发对应 RPC（`screen` 按 `capture` / `colorPick` / `input` 子项放开，显示器与光标信息随能力声明放开）；`webview` 映射到 NSH webview 能力；`process` 映射白名单可执行文件与额外放行的环境变量。

## 协议层职责

`lib/plugins/` 按能力拆分，可独立测试，不依赖界面：

- **发现与加载**：校验 manifest、扫描用户插件目录、汇总问题条目、按 manifest 找到每个命令的 bundle。
- **能力与配置**：把插件 capability 翻译成 NSH 能力；解析参数和偏好；构建命令索引与使用记录排序。
- **触发器与建议**：触发器列表的文本/文件/图片/窗口匹配（每类取第一个命中的触发器）与类型化输入构造；建议控制器的节流、取消、分页。
- **动作与偏好存储**：动作快捷键格式化、冲突检测；普通偏好与安全偏好的作用域存取。
- **运行支撑**：调度器、小组件尺寸/刷新策略/缓存；结果效果（`effect`：关闭视图/隐藏启动器/隐藏或显示窗口/还焦点/粘贴/提示/hud/打开设置/运行另一条命令/更新副标题/系统通知）的解析与白名单过滤；菜单栏返回值（标题/图标/tooltip/菜单树，含 `section` 与 `separator` 非交互节点，返回 `null` 移除）解析；命令视图外壳声明（`searchBar` / `filter` / `actions`）的白名单校验、配额截断与动作快捷键冲突解析。
- **安装与版本**：解析 zip（stored/deflate、路径穿越拦截）、package 规范化、sha256、staging + 备份 + 原子替换；版本目录结构、当前指针、降级拒绝、回滚和旧版本清理。
- **市场与信任**：本地市场索引解析、搜索、下载地址限制、安装计划；信任根/撤销列表/签名/审核状态校验（WebCrypto Ed25519，可注入验证器）。
- **AI 协议层**：工具注册与调用（schema 校验、副作用确认、超时/重试/取消、日志脱敏）、MCP 会话与权限、Skill 文档解析、Resource 索引与缓存，均有单元测试；插件管理详情展示插件声明的工具、MCP 服务器、Skill 与资源入口。宿主 AI Agent 本身尚未接入，实际调用留给后续接入层。

## 插件 SDK 与 CLI

- `knock-sdk` 在主仓库根（`nsh.json` 的 `exports` 分发 `knock-sdk`、`knock-sdk/ui`、`knock-sdk/storage`、`knock-sdk/view`）：根入口提供协议类型、上下文与输入、宿主 API、剪贴板、事件和运行时原语；`knock-sdk/ui` 包装 NSH 与 `nsh/base` 组件并提供 theme token；`knock-sdk/storage` 提供键值存储、磁盘 LRU 缓存、文档数据库、安全存储与路径；`knock-sdk/view` 提供 `searchBar`、`filter`、`actions` 的 `set`/`bind` 声明通道与 `CommonShortcuts`。
- 插件通过 `nsh add github:hcl-z/knock` 引入 SDK，SDK 是编译期依赖打包进插件 bundle，宿主不加载 SDK。`knock init` 会创建 `nsh.json` 并生成 `nsh.lock`；`knock build` / `knock dev` 只在缺少 SDK 配置或 lock 文件时补齐，不覆盖项目已有依赖。SDK 发布版本与仓库发布标签保持一致；设置 `KNOCK_SDK_PATH` 可改为指向本地 SDK 仓库。
- `cli/` 是 npm 包 `knock-plugin-cli`（命令 `knock`）：`init` 生成独立插件项目并引入 SDK；`build` 按命令/小组件/资源入口调用 `nsh build`，把 bundle 与各入口 `assets/` 打包成 stored zip，输出路径、大小与 sha256；`dev` 启动本地开发服务；`publish` 在插件项目里构建后，把源码快照与预构建 zip 写入本地 `knock-plugins` 仓库并可选提交、推送。
- 静态资源在 TSX 里静态 import，`nsh build` 产出 `assets/` 并重写为 `asset:/…`；`knock build` 放进 zip 的 `assets/<entryKey>/`；宿主 `buildConfig` 按安装版传 `assetsDir`、开发版传 `assetsUrl`，`MiniApp` 用 `AssetBase::Directory` / `AssetBase::Http` 设置 `AppView::set_asset_base` 后加载。

## 本地开发（knock dev）

- CLI 监听项目目录（防抖 150ms）重建，构建成功递增 revision；失败保留上一版 bundle 并记录错误。开发服务只监听 `127.0.0.1` 随机端口，每次启动生成 token；接口有 `/state`、`/manifest`、`/bundles`、`/assets/<entryKey>/<path>` 和 `POST /log`，会话登记在 `~/.knock/dev/<pluginId>.json`。
- Shell 的 `lib/shell/dev.ts` 每 700ms 轮询会话文件，只接受 loopback 地址；revision 变化时拉取 manifest 与 bundles，按正常 manifest 校验后构造内存中的开发插件（`source: 'dev'`），同 id 覆盖已安装插件并在结果、命令视图、插件管理里标记「开发中」。不写入插件目录。
- 热更新：当前运行命令属于该插件时用新 bundle 递增 nonce 重新加载视图；重启该插件的 service、菜单栏命令、调度与已打开小组件；构建错误保留上一版并提示。
- 断开：会话文件消失或连续 3 次轮询失败时移除开发插件，当前视图关闭或恢复同 id 正式版；插件管理里可主动断开（保存源码产生新 revision 后重新连接）。
- 日志：`MiniApp` 提供 `log` host RPC 并发出 `log` 事件，Shell 把 view / 后台 / service / 小组件日志转发到开发会话的 `POST /log`，非开发插件写宿主日志。
- 连接提示：开发服务收到 Shell 的第一个请求时在终端打印 `Knock 已连接（<插件 id> rev <版本>）`，5 秒没有请求时打印 `Knock 已断开`；Shell 在开发插件首次连接、热更新和断开时各弹一条 toast（`已连接开发插件：标题`、`开发插件已更新：标题 rev N`、`已断开开发插件：标题`）。

## 插件管理界面

- 启动器操作面板的「插件管理…」打开插件管理视图：搜索已加载插件（含开发中），列表显示版本、开发中标记与命令数；详情展示描述、统计、命令（模式、触发器摘要、关键词、参数/偏好/定时）、小组件、AI 集成（工具 / MCP 服务器 / Skill / 资源入口）与权限列表。
- 详情底部动作：打开设置、回滚、卸载（已安装插件）；断开连接（开发插件）；重载。卸载前弹确认框。
- 设置页「插件」分区提供「插件管理」入口并在说明里列出开发中的插件；命令视图标题栏与插件设置页标题显示「开发中」标记。

## 安装、版本与卸载

- 安装来源：选择目录或 zip 文件；校验通过后写入版本目录（版本号 + build 唯一），更新当前版本指针，再触发插件重载。
- 市场安装先查安装计划（安装 / 更新 / 重装），再校验信任，然后下载、校验哈希、解包安装。
- 回滚切回上一版本指针；卸载删除插件目录，清理该插件的偏好存储（普通与安全偏好）和系统钥匙串里 `knock:<插件 id>` 的条目。
- 插件不能重复安装同名同版本，拒绝降级。

## 市场与信任

- 市场索引从 GitHub 仓库 `hcl-z/knock-plugins` 的 `marketplace.json` 拉取（带时间戳参数避开缓存），成功后缓存到数据目录的 `market-cache.json`，拉取失败回退缓存并提示；打开市场时读取，支持本地搜索、详情、权限列表、已安装版本对比。
- 信任配置来自 `trust.json`：信任根、撤销的包/发布者、是否强制审核。
- 市场安装前的校验顺序：撤销列表 → 审核状态 → 无信任根则跳过签名 → 否则验证包签名；失败时阻止安装并提示原因。
- 风险较高的插件（例如声明 helper 进程）只做标记，尚未真正拆进程。

## 插件仓库

应用不再内置插件。独立仓库 `hcl-z/knock-plugins` 保存插件源码快照（`plugins/<id>/`）、作者构建好的 zip（`packages/<id>.zip`）和市场索引（`marketplace.json`），不在仓库内构建插件：每个插件在自己的项目里用项目自己的 `nsh.lock` 锁定 SDK 版本构建，市场仓库不维护共享 SDK 锁；CI 只校验包内 manifest 与源码一致、各入口 bundle 齐全，然后生成索引。SDK（`knock-sdk`）与 CLI（`knock`）在主仓库根目录与 `cli/`；用户在插件市场里下载安装，与其他插件走同一套校验、安装和权限流程。
