# Knock

用 nsh（Rust + TSX）构建的桌面插件启动器（macOS / Windows / Linux）。无边框、固定在屏幕中间的弹出窗口，搜索 App 和插件命令；插件是独立的 TSX bundle，由 Rust native host 为每个命令创建 `AppView` 加载。

安装包在 [GitHub Releases](https://github.com/hcl-z/knock/releases) 下载。

## 界面

| 启动器 | 搜索 |
| --- | --- |
| <img src="docs/screenshots/launcher.png" width="420" alt="启动器" /> | <img src="docs/screenshots/search.png" width="420" alt="搜索" /> |
| **Dock 菜单** | **深色模式** |
| <img src="docs/screenshots/dock.png" width="420" alt="Dock 菜单" /> | <img src="docs/screenshots/dark.png" width="420" alt="深色模式" /> |

## 当前能力

- 无头弹出窗口（`kind="popup"`、`frame="none"`、隐藏标题栏、透明背景、固定居中、不可拖动）。
- 点击窗口外或切换 App 时窗口自动隐藏；`⌘⇧Space` 或菜单栏图标重新打开。进程用 `application.quitMode: "explicit"` 常驻。
- 搜索框 + 建议/命令/App 分组列表，方向键选择，回车运行，⌘K 操作面板。
- 插件包：一个 `plugin.json` 声明多个命令，每个命令一个 `bundles/<命令名>.js`。
- view 命令：在启动器里嵌入插件界面，Esc 返回列表。
- no-view 命令：后台运行，结果通过 host 通道回到启动器并弹出提示。
- 命令参数：命令声明了 `arguments` 时，运行前先填参数表单，回车提交；必填、默认值、下拉和勾选项由表单校验。
- 插件偏好：⌘K →「插件设置…」打开设置页，插件级和命令级分开配置，命令级覆盖插件级。普通偏好存在 `preferences.json`，`password` 类型单独存在 `secure.json`。
- Action 面板：`Action` 类型（打开链接、打开路径、Finder 中显示、复制、调用命令、导航到设置或参数表单、刷新、确认）由 Shell 统一执行；面板显示快捷键并绑定，重复或占用保留键的快捷键标记冲突且不绑定；卸载插件等有副作用的动作先弹确认框。
- 插件 capability 由 manifest 声明，翻译成 nsh capability JSON 后交给运行时强制执行。
- 跨平台系统 App 搜索与启动（`lib/apps/` + `plugins-native` 的 `Apps` 模块）：App 发现由 `appcatalog` crate 完成（vendored 在 `ext/vendor/appcatalog`，修了 macOS 符号链接 bundle 中断遍历的问题；macOS 扫描标准应用目录并过滤 `CoreServices` 系统代理，Linux 解析 XDG `.desktop`，Windows 扫描开始菜单 `.lnk`）；macOS 和 Windows 图标以 64px PNG 缓存在 `app-icons/`，Linux 图标走 freedesktop 图标主题；Linux 用 `gio launch`/`gtk-launch` 启动，macOS/Windows 用 `openPath`；App 列表按拼音排序。
- 结果列表用 nsh 虚拟化 `List` 渲染，只创建视口附近的条目，方向键选择时自动滚动到可见位置。
- 插件市场：应用不内置插件；插件源码、打包好的 zip 和市场索引在独立仓库 [`hcl-z/knock-plugins`](https://github.com/hcl-z/knock-plugins)，应用从该仓库的 `marketplace.json` 拉取索引并缓存，安装时从仓库下载 zip。
- 文件搜索：Rust 原生并行索引主目录，字符位图预过滤 + 打分排序，主窗口搜索时在结果末尾展示「文件」分组。
- 用户插件目录扫描、安装插件目录、卸载、重载。
- 搜索：标题/关键词/描述/触发词子序列匹配 + 中文全拼与首字母匹配，最近使用和频率排序，命令 / 插件 / App 分组，结果行显示权限摘要。
- 触发器：文本正则 + 长度、文件扩展名/类型/路径正则、图片（拖入文件或剪贴板图片），用户选中后才把 trigger 数据传给插件；`files` 触发器要求声明 `fs.read`。
- 后台与原生：`schedule` 定时任务（replace/queue/drop 并发、失败上限、网络约束）、`menu-bar` 命令（托盘菜单 + 动态标题/图标）、`widgets` 小组件（panel 窗口 + 定时刷新）、插件 `windows` capability。
- 设置窗口：独立「设置」窗口（侧栏分区 + 分组卡片），通用设置持久化到 `app-settings.json`，可改插件偏好。
- 本地安装：目录或 zip，路径穿越拦截、manifest 校验、sha256、staging + rename 原子替换；多版本目录 + `current.json` 指针，支持回滚。
- 市场：索引从 `https://raw.githubusercontent.com/hcl-z/knock-plugins/main/marketplace.json` 拉取并缓存到 `market-cache.json`（失败回退缓存），搜索/详情/权限展示/安装与更新；有 `trust.json` 时安装前校验发布者签名、撤销列表和审核状态。

## 仓库结构

monorepo：根 `nsh.json` 是 `knock-sdk` nshm 包（`sdk/`），主应用在 `app/`，插件 CLI 在 `cli/`，插件开发文档站在 `website/`。

## 运行

需要 nsh 0.10.0 nightly，在主应用目录里运行：

```bash
cd app
nsh run --target macos --port 8791
```

应用数据默认在：

```text
~/Library/Application Support/com.example.nshplugins/
```

插件安装目录是其中的 `plugins/<插件 id>/`，偏好存在 `preferences.json`，密码类偏好存在 `secure.json`，使用记录在 `usage.json`，启动器设置在 `app-settings.json`，市场索引缓存在 `market-cache.json`，信任配置在 `trust.json`，App 图标缓存在 `app-icons/`。

开发日志：

```bash
tr -d '\000' < /tmp/nsh-run.log | tr '\r' '\n'
```

## 检查

```bash
cd app
nsh check
nsh test
```

插件 SDK 与 CLI：

```bash
node cli/bin/knock.mjs --help
```

## 插件包格式

```text
<插件 id>/
├── plugin.json
└── bundles/
    ├── <命令名>.js
    └── ...
```

manifest 字段和约束见 [`plugin-manifest.schema.json`](./plugin-manifest.schema.json)，运行时校验在 `lib/plugins/validate.ts`。

```json
{
  "schema": 1,
  "id": "com.example.plugins.json",
  "name": "json",
  "title": "Format JSON",
  "description": "格式化、压缩 JSON",
  "author": "Example",
  "version": "1.0.0",
  "build": 1,
  "icon": "{ }",
  "categories": ["Developer Tools"],
  "runtime": { "nsh": ">=0.10.0 <0.11.0" },
  "preferences": [
    {
      "name": "indent",
      "title": "缩进空格数",
      "type": "dropdown",
      "data": [{ "title": "2 空格", "value": "2" }, { "title": "4 空格", "value": "4" }],
      "default": "2"
    }
  ],
  "commands": [
    {
      "name": "format",
      "title": "Format JSON",
      "mode": "view",
      "entry": "src/Format.tsx",
      "arguments": [{ "name": "text", "title": "初始 JSON", "type": "text" }],
      "preferences": [
        { "name": "indent", "title": "缩进空格数", "type": "dropdown", "data": [{ "title": "2 空格", "value": "2" }, { "title": "4 空格", "value": "4" }], "default": "2" }
      ]
    },
    { "name": "format-clipboard", "title": "Format Clipboard JSON", "mode": "no-view", "entry": "src/FormatClipboard.tsx" }
  ],
  "capabilities": { "clipboard": true }
}
```

命令入口从 `knock-sdk` 读上下文并回报结果：

```ts
import { ok, readText, runNoView } from 'knock-sdk'

void runNoView(async () => {
  const text = await readText()
  return ok(`剪贴板有 ${text.length} 个字符`)
})
```

view 命令用 `commandContext()` 读参数和偏好，用 `knock-sdk/ui` 和 `mount` 写界面。

## 项目结构

| 路径 | 作用 |
| --- | --- |
| `App.tsx` | 启动器入口：窗口、快捷键、启动流程 |
| `lib/shell/` | Shell 各模块：`state`（状态/常量）、`data`（插件与偏好数据）、`background`（后台/托盘/菜单栏/小组件）、`commands`（搜索匹配与命令执行）、`results`（结果列表）、`components`、`actions`、`install`、`market`、`settings`、`types`、`views/`（启动器/参数/设置/市场视图） |
| `lib/apps/index.ts` | App 发现入口：调 native `Apps.list()`、拼音排序、启动 |
| `lib/icons.tsx` | 图标映射与渲染（`nsh-icon` + `nsh-icon-lucide`） |
| `lib/settings-window.tsx`、`lib/app-settings.ts` | 独立设置窗口与通用设置持久化 |
| `lib/plugins/` | 插件协议层：类型、校验、capability、命令索引、扫描、运行时 |
| `ext/plugins-native/src/mini.rs` | Rust `MiniApp` native component |
| `ext/plugins-native/src/apps.rs` | Rust `Apps` 模块：appcatalog 发现 App、图标缓存 |
| `ext/vendor/appcatalog/` | vendored `appcatalog`（含 macOS 符号链接遍历修复） |
| `nsh.json` | 应用级 capability 和 native dependency |
| `plugin-manifest.schema.json` | 插件 manifest schema |
| `PLUGIN_PLATFORM_DESIGN.md` | 插件平台设计 |

## 插件仓库

插件源码快照、作者构建好的产物（`packages/<插件 id>.zip`）和插件市场索引（`marketplace.json`）在独立仓库 [`hcl-z/knock-plugins`](https://github.com/hcl-z/knock-plugins)。市场仓库不从源码构建插件：每个插件在自己的项目里用 `knock build` 构建（SDK 版本由该项目的 `nsh.lock` 锁定），通过 `knock publish` 提交；CI 校验包内容与源码 manifest 一致后生成 `marketplace.json`。SDK 与 CLI 在本仓库根目录与 `cli/`。

## 当前限制

- macOS 已实测；Windows/Linux 的 App 发现、图标和启动代码已接入（`appcatalog`、`freedesktop-icons`、`windows-icons`），但还没有真机验证。
- 插件运行在宿主进程内，`AppView` 不是进程级沙箱。
- 市场索引和插件包都从 GitHub 仓库 `knock-plugins` 下载，需要 nsh.json 的 network 授权（`raw.githubusercontent.com`）。
- 信任校验已接入市场安装流程；AI 工具、MCP / Skill、资源提供器的协议层与测试已覆盖，插件管理详情会展示声明的条目，宿主 AI Agent 执行层尚未接入。
- helper 进程只是风险标记，还没有真正拆进程执行。

## 架构文档

- [`docs/README.md`](./docs/README.md)：架构文档索引（总览、Shell、搜索与触发器、后台与原生、插件平台、App 发现、数据与权限）。
