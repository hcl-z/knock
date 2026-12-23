# CLAUDE.md

Knock：nsh 桌面插件启动器（macOS / Windows / Linux）。TSX 写 Shell 和界面，Rust 原生扩展提供插件 AppView 和系统 App 发现。

仓库是 monorepo：

- 根目录：`knock-sdk` 的 nshm 包（`nsh.json` + `sdk/src/`）；根 `nsh.json` 必须是 SDK 包，插件用 `nsh add github:hcl-z/knock` 引入
- `app/`：主应用（`nsh.json`、`App.tsx`、`lib/`、`ext/`、单测都在这里）
- `cli/`：`knock-plugin-cli`（`knock init` / `knock build` / `knock dev`）
- `website/`、`docs/`：插件开发文档站与架构文档

下面表格里的路径都相对 `app/`，命令也要在 `app/` 里运行。

## 开始工作前先读架构文档

必读 [`docs/overview.md`](./docs/overview.md) 和 [`docs/README.md`](./docs/README.md) 的索引，再按任务读对应主题：

| 你在改什么 | 先读 |
| --- | --- |
| 启动器窗口、状态、视图切换、结果列表、快捷键、动作面板 | [`docs/shell.md`](./docs/shell.md) |
| 搜索排序、匹配、拼音、拖放/文本/图片触发、参数表单、使用记录 | [`docs/search-and-triggers.md`](./docs/search-and-triggers.md) |
| 命令运行、MiniApp 边界、调度、托盘/菜单栏、小组件、原生扩展 | [`docs/background-and-native.md`](./docs/background-and-native.md) |
| manifest、校验、capability、插件加载、安装/版本/市场/信任 | [`docs/plugins.md`](./docs/plugins.md) |
| 系统 App 发现、图标、启动、跨平台适配 | [`docs/apps.md`](./docs/apps.md) |
| 文件索引、快照、搜索评分、主窗口文件分组 | [`docs/files.md`](./docs/files.md) |
| 数据目录、持久化、权限边界 | [`docs/data.md`](./docs/data.md) |

改了某个机制，同一次改动里同步更新描述它的架构文档。文档写当前结构、职责、流程和边界；不写历史方案、旧实现账本，不堆文件路径和数据类型。

## 约定

- 图标统一用 `nsh-icon` 的 `<Icon>` 和 `nsh-icon-lucide` 的图标常量，不新增本地 SVG、emoji 或手写 base64。
- App 发现走 native `Apps` 模块（vendored `appcatalog`），不要恢复手写的平台扫描；macOS 符号链接遍历修复必须保留。
- 插件权限和入口规则由协议层统一校验，manifest、schema、校验器、类型和测试一起改；插件运行时能力靠 manifest capability 经 NSH 强制执行。
- Shell 共享状态集中在 `lib/shell/state`；模块按 `state → data → background → commands → actions/settings/install/market → components/views → 入口` 的依赖方向引用，组件体只运行一次，signal 读取放在 JSX 绑定里。
- 代码标识符用英文；代码里不加解释性注释，机制写在 `docs/`。
- 本机性能有限：避免触发重型编译（`cargo build`、`nsh run` 重建 macOS host、`nsh check` 等会跑 rustc 的操作），需要时先问人；验证优先用 `nsh test --target macos`（预编译 runtime，几秒出截图）。
- 插件源码与市场包在独立仓库 `hcl-z/knock-plugins`，本仓库只保留市场客户端。
- 单元测试放在 `test` 对应位置（`lib/**/*.test.ts`），不调用真实模型或外部网络；新机制补对应测试。

## nsh 知识来源

nsh 的 API、元素、模块、样式键等知识一律从 nsh MCP（`https://mcp.nsh.dev`，工具 `mcp__nsh__docs`）查询，不凭记忆回答；本仓 `.nsh/types/nsh/*.d.ts` 与 MCP 文档版本不一致时，以 `.nsh/types` 为准并注明差异。

## 常用命令

```bash
cd app
nsh run --target macos --port 8791  # 开发运行（日志 /tmp/nsh-run.log）
nsh build                       # 构建并做类型检查
nsh check                       # 完整检查（会编译 Rust，尽量少跑）
nsh test                        # 单元测试（假 runtime，确定性）
```

CLI 与文档站：

```bash
node cli/bin/knock.mjs --help   # knock CLI（Node 24+）
npm --prefix website run dev    # 文档站本地预览
```
