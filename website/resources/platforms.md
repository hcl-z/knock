# 平台差异

Knock 在 macOS、Windows、Linux 三个桌面平台运行。大多数插件能力跨平台一致；涉及系统界面、辅助功能、钥匙串的能力有平台差异。插件应该用 `environment.platform` 判断平台，并对 `unsupported` 做降级。

```ts
import { environment } from 'knock-sdk'

if (environment.platform === 'macos') {
  // macOS 专有流程
}
```

## 支持情况

| 能力 | macOS | Windows | Linux | 说明 |
| --- | --- | --- | --- | --- |
| view / no-view / menu-bar / service / widget | 支持 | 支持 | 支持 | menu-bar 使用托盘/菜单栏，各平台外观不同 |
| 剪贴板文本、图片、文件列表 | 支持 | 支持 | 支持 | 后台读剪贴板需要 `clipboardWatch` |
| 写文件到剪贴板（`copyFiles`） | 支持 | 规划中 | 规划中 | 其他平台返回 `unsupported` |
| 合成粘贴（`paste`） | 支持 | 规划中 | 规划中 | macOS 需要辅助功能权限；无权限时退化为复制 + 关闭 |
| 选中文本（`getSelectedText`） | 支持 | 不支持 | 不支持 | macOS 需要辅助功能授权；其他平台 `unsupported` |
| 访达选中项（`getSelectedFinderItems`） | 支持 | 不支持 | 不支持 | 仅 macOS |
| 前台应用 / 窗口标题（`getFrontmostApplication` / `getFrontmostWindow`） | 支持 | 部分 | 部分 | 窗口标题仅在 macOS 首期可用 |
| 窗口触发器 | 支持 | 不支持 | 不支持 | 依赖前台窗口信息，`selection` 能力 |
| 在文件管理器中显示（`showInFinder`） | Finder | 资源管理器 | 默认文件管理器 | 跨平台实现 |
| 移到回收站（`trash`） | 废纸篓 | 回收站 | 回收站 | 跨平台 |
| 打开链接 / 打开路径（`openUrl` / `openPath`） | 支持 | 支持 | 支持 | 用系统默认程序 |
| 文件 / 目录 / 图片选择器 | 支持 | 部分 | 部分 | `pickFiles` / `pickFolder` 使用原生面板（macOS 首期），其他平台 `unsupported`；`pickImages` / `pickSavePath` 全桌面端可用 |
| 保存路径选择（`pickSavePath`） | 支持 | 支持 | 支持 | Linux 需要文件选择器门户 |
| 系统通知 | 支持 | 支持 | 支持 | 需要系统通知权限；macOS 未签名构建可能不可用 |
| 应用列表与图标（`getApplications`） | 支持 | 支持 | 支持 | 由宿主 Apps 原生模块提供 |
| 安全存储（`secureStorage`） | Keychain | Credential Manager | libsecret | Linux 无后端时返回 `unsupported` |
| 内嵌 WebView | WKWebView | WebView2 | WebKitGTK | 需要 `webview` 能力；`evaluate` / `sendInput` 支持情况因平台而异 |
| 子进程白名单（`process`，可选） | 支持 | 支持 | 支持 | 默认不开放，需显式申请；`env` 可额外放行环境变量 |
| 屏幕信息与光标位置（`screen`） | 支持 | 不支持 | 不支持 | 仅 `screen` 能力；读取显示器与光标 |
| 屏幕截图（`screen.capture`） | 支持 | 不支持 | 不支持 | macOS 需要「屏幕录制」授权 |
| 屏幕取色（`screen.colorPick`） | 支持 | 不支持 | 不支持 | 系统吸管取色器 |
| 模拟键鼠（`screen.input`） | 支持 | 不支持 | 不支持 | macOS 需要「辅助功能」授权 |

## 平台特有行为

### macOS

- **辅助功能授权**：`paste`（合成 `Cmd+V`）、`getSelectedText`、`getFrontmostWindow`、窗口触发器依赖系统辅助功能权限。没有权限时：
  - `paste` 仍然完成复制、关闭和还焦点，并提示一次授权说明；
  - `getSelectedText` 等抛 `unsupported` 或返回空值，不会崩溃。
- **通知**：未签名的开发构建可能显示不了系统通知，打包签名后正常。
- **菜单栏**：menu-bar 命令显示在菜单栏；`shortcut` 显示为 `⌘` 组合。

### Windows

- 菜单栏命令显示在通知区域（系统托盘）；菜单项快捷键使用 `Ctrl` 组合。
- 合成粘贴、选中文本读取尚未实现，调用返回 `unsupported`；插件可退化为“复制并提示用户手动粘贴”。
- 路径使用盘符（如 `C:\Users\...`），拼路径用 `path.join`，不要手写 `/`。

### Linux

- 菜单栏通过 StatusNotifierItem 显示（GNOME 需要 AppIndicator 扩展）；全局快捷键通过桌面门户注册。
- 合成粘贴在 Wayland 下基本不可用，保持降级。
- `pickSavePath` / `pickFolder` 依赖桌面文件选择器门户；无门户时返回 `unsupported`。
- 安全存储需要 libsecret；没有时用 `storage` 或让用户每次输入。

## 目录与路径

不要硬编码平台目录，用 `paths`（见 [存储](/api/storage#paths)）和 `path.join`：

```ts
import { join } from 'path'
import { paths } from 'knock-sdk/storage'

const file = join(paths.dataDir ?? '', 'notes', 'index.json')
```

| 目录 | 说明 |
| --- | --- |
| `paths.dataDir` | 插件数据目录，按插件 id 隔离，卸载插件时由宿主清理 |
| `paths.cacheDir` | 插件缓存目录，系统可清理 |
| `paths.homeDir` | 用户主目录 |
| `paths.desktop` / `documents` / `downloads` / `temp` | 常用目录 |

## 运行时与性能

- 每个视图是一个独立的 QuickJS 虚拟机：JS 堆约 256MB；单次调用有时间预算；视图节点数上限 200,000。
- 发布构建禁用 `eval` 和动态函数构造；不要运行时拼接代码。
- 列表用 `List`（虚拟化）；大数组不要直接渲染成普通 `View`。
- 组件体只运行一次：动态数据用 signal 并在 JSX 绑定里读取（见 [UI 组件](/components/#响应式约定)）。
- 插件用 `knock build` 构建；headless 测试环境没有真实系统能力，涉及系统 API 的行为要在 Knock 里手动验证。

## 调试

1. 开发时用 `knock dev` 热更新（见 [本地开发与热更新](/guide/dev)）；需要安装包时运行 `knock build` 生成 `dist/<id>.zip`。
2. 在 Knock 的「设置 → 插件」里从 zip 重新安装，或把构建输出覆盖到已安装插件目录后点「重载插件」。
3. 打开启动器运行命令；`console.log` 会写到 Knock 的运行日志。
4. 权限错误看 `PluginError.code`：`capability-denied` 检查 manifest；`unsupported` 检查平台；系统授权问题到系统设置里重新授权。
