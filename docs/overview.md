# 系统总览

Knock 是 nsh 桌面插件启动器（macOS / Windows / Linux）。启动器本身是一个 NSH 应用：TSX 写界面和流程，Rust 提供原生组件和系统能力；插件是独立的 TSX bundle，由宿主为每个命令创建 `AppView` 加载。

仓库是一个 monorepo：根目录是 `knock-sdk` nshm 包（`sdk/`），`app/` 是主应用（本组文档里的模块路径都相对它），`cli/` 是 `knock` 插件 CLI，`website/` 是插件开发文档站。

## 分层

```text
启动器 Shell（TSX）
  ├─ lib/shell：状态、视图、命令执行、后台任务、动作、设置、市场
  ├─ lib/plugins：插件协议层（manifest、校验、能力翻译、索引、安装、版本、市场、信任）
  ├─ lib/apps + lib/icons：系统 App 入口、图标
  └─ lib/settings-window：独立设置窗口
          │
          ▼
plugins-native（Rust）
  ├─ MiniApp native component：加载插件 TSX bundle
  ├─ Apps native module：跨平台 App 发现与图标
  ├─ Files native module：文件索引与毫秒级搜索
  ├─ Focus native module：前台应用、激活、合成粘贴与辅助功能（macOS）
  └─ Screen native module：显示器、光标、截屏、取色与模拟键鼠（macOS）
          │
          ▼
NSH 运行时：窗口、托盘、快捷键、能力检查、插件 AppView
```

第三方代码：`nsh-icon` / `nsh-icon-lucide` 提供图标组件和图标数据；`appcatalog` 以 vendored 形式放在 `ext/vendor`，负责三端 App 发现。

## 运行时边界

- Shell 与插件代码都运行在 NSH 的 TSX 运行时里，只能做 `nsh.json` 声明过的能力：文件读写、进程执行、网络、剪贴板、选择器、通知等。
- 插件运行时能力来自插件 manifest 的 capability 声明，由 Shell 翻译成 NSH capability JSON，按命令模式（view / no-view / menu-bar / widget）和是否后台执行交给 `AppView` 强制执行。
- `plugins-native` 是宿主可信的原生代码，不受 capability 限制：它负责把插件 bundle 装进 `AppView`、转发结果，以及调用系统 API 取 App 列表和图标、文件索引和焦点。
- 原生组件与 TSX 之间通过 props 和事件通信；插件通过 host RPC 把结果回传启动器。

## 启动流程

1. 挂载主窗口（无边框弹出窗口，不进任务栏；macOS 以 accessory 策略运行，不显示 Dock 图标与菜单栏，靠全局快捷键和托盘唤起）和小组件宿主，注册全局快捷键与托盘。
2. 并行加载：插件（用户插件目录）、偏好存储、使用记录、通用设置、信任配置、系统 App 列表。
3. 插件加载完成后：重建命令索引相关的调度任务、刷新托盘菜单、启动菜单栏命令。
4. 启动器窗口首次显示时搜索框自动聚焦；隐藏只改可见性，进程常驻。

## 主要流程

- **搜索运行**：输入 → 匹配命令、触发器、插件、App，并按文件名搜索本机文件 → 生成分组结果 → 选中运行。拖入文件、粘贴的文件和图片作为上下文参与匹配；默认打开时不读取剪贴板、不自动触发。有参数的命令先填参数表单；view 命令进入命令视图；no-view 命令在隐藏的 MiniApp 里运行并回传结果。
- **后台与系统整合**：带 schedule 的命令由调度器周期性触发；菜单栏命令把结果标题/图标同步到托盘；widget 在独立 panel 窗口里定时刷新；service 命令随插件加载常驻，作为插件后台服务运行（例如剪贴板监听）。
- **插件安装**：目录或 zip → 校验 manifest 与路径 → 计算哈希 → staging 后原子替换到版本目录 → 更新当前版本指针；支持回滚与卸载。
- **市场**：读取本地市场索引 → 列表/详情/权限 → 安装前做信任校验（信任根、签名、撤销、审核状态）→ 下载、校验哈希、安装。

## 项目结构

| 区域 | 作用 |
| --- | --- |
| 根入口 | 主窗口、全局快捷键、启动流程、视图切换 |
| `app/lib/shell/` | 启动器 Shell 的模块化实现，见 [`shell.md`](./shell.md) |
| `app/lib/plugins/` | 插件协议与运行时支撑，见 [`plugins.md`](./plugins.md) |
| `app/lib/apps/` | 调 native App 列表、排序与启动，见 [`apps.md`](./apps.md) |
| `app/lib/icons.tsx` | 图标名称映射与统一渲染（nsh-icon） |
| `app/lib/settings-window.tsx`、`app/lib/app-settings.ts` | 独立设置窗口与通用设置 |
| `app/ext/plugins-native/` | Rust 原生扩展：MiniApp、Apps、Files、Focus、Screen、Dialogs、Keychain、Pasteboard |
| `app/ext/vendor/appcatalog/` | vendored 的 App 发现库（带 macOS 符号链接遍历修复） |
| `sdk/`、`cli/` | 插件 SDK（`knock-sdk`）与 CLI（`knock`） |
| `website/`、`docs/` | 插件开发文档站与本组架构文档 |
