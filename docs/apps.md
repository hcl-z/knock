# App 发现与启动

启动器列出系统上已安装的桌面 App，支持拼音搜索、真实图标和跨平台启动。

## 结构

```text
Shell（lib/apps）
  加载 App 列表 → 拼音排序 → 搜索匹配 → 展示图标 → 触发启动
        │
        ▼
native Apps 模块（plugins-native, Rust）
  发现第三方库 appcatalog（vendored）
  图标获取（平台各自实现）→ 64px PNG 缓存
        │
        ▼
平台差异
  macOS：appcatalog 扫描标准应用目录 + application_icon / NSWorkspace 兜底
  Linux：XDG .desktop + freedesktop 图标主题，gio/gtk-launch 启动
  Windows：开始菜单快捷方式 + windows-icons 提取图标，openPath 启动
```

## 发现

- 由 native 模块统一发现，按 `appcatalog::applications()` 取系统注册的 App；macOS 过滤掉 CoreServices 系统代理和 Network Applications，只保留用户可见的 App 目录。
- macOS 上 `appcatalog` 以 vendored 形式放在 `ext/vendor`，并修补了符号链接 App 会中断目录遍历的问题（否则 Safari 之后的 App 全部丢失）；升级或替换依赖时注意保留这个修复。
- 返回给 Shell 的每条 App 包含展示名、注册路径（`.app` / `.desktop` / `.lnk`）、身份标识、图标路径或 data URL，以及 Linux 需要的启动命令链。
- 身份标识取自 `appcatalog` 的 identities：优先 bundle id（macOS）、desktop id（Linux）、可执行文件路径（Windows），都没有时省略；Shell 用身份标识做条目 key，拿不到时退回注册路径。
- Shell 侧不关心平台细节：只负责拼音排序、搜索匹配和展示。

## 图标

- macOS：优先用 `appcatalog` 按 bundle id 渲染 64px 位图；查不到（例如未注册的符号链接 App，如 aTrust）时用 NSWorkspace 按路径绘制 64px 兜底；编码为 PNG 写入数据目录的图标缓存。
- Linux：解析 freedesktop 图标主题找到图标文件路径，直接交给界面加载。
- Windows：用 windows-icons 从可执行文件或资源提取 48px 图标并缓存为 PNG。
- 缓存文件按 App 注册路径命名并带尺寸后缀；没有数据目录时退回内联 data URL。图标缓存可整目录删除，下次启动自动重建。
- 界面加载图标失败或缺失时退回首字母占位块。

## 启动

- macOS / Windows：对注册路径调用 `openPath`（`.app` 包或开始菜单快捷方式）。
- Linux：按 native 返回的命令链尝试 `gio launch`（桌面文件）和 `gtk-launch`（desktop id），都不可用时再退回 `openPath`。
- 启动命令通过 `nsh.json` 的进程执行能力授权（仅 `gio`、`gtk-launch`）。

## 现状与注意

- macOS 路径已实测；Windows / Linux 的代码路径已接好但尚未真机验证。
- 不要恢复手写的平台扫描逻辑：发现统一走 native 模块和 vendored `appcatalog`，图标缺失优先改原生侧实现。
- 图标和 App 列表按 App 变化自然更新：每次启动重新发现，图标命中缓存。
