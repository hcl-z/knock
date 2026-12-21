# CLAUDE.md

nsh 桌面插件启动器（macOS / Windows / Linux）：TSX 写 Shell 和界面，Rust 原生扩展提供插件 AppView 和系统 App 发现。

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
| 插件源码（Format JSON / TinyPNG / 剪贴板历史）与市场包构建 | [`docs/market-plugins.md`](./docs/market-plugins.md) |

改了某个机制，同一次改动里同步更新描述它的架构文档。文档写当前结构、职责、流程和边界；不写历史方案、旧实现账本，不堆文件路径和数据类型。

## 约定

- 图标统一用 `nsh-icon` 的 `<Icon>` 和 `nsh-icon-lucide` 的图标常量，不新增本地 SVG、emoji 或手写 base64。
- App 发现走 native `Apps` 模块（vendored `appcatalog`），不要恢复手写的平台扫描；macOS 符号链接遍历修复必须保留。
- 插件权限和入口规则由协议层统一校验，manifest、schema、校验器、类型和测试一起改；插件运行时能力靠 manifest capability 经 NSH 强制执行。
- Shell 共享状态集中在 `lib/shell/state`；模块按 `state → data → background → commands → actions/settings/install/market → components/views → 入口` 的依赖方向引用，组件体只运行一次，signal 读取放在 JSX 绑定里。
- 代码标识符用英文；代码里不加解释性注释，机制写在 `docs/`。
- 改 `plugins-src/` 里插件源码后运行 `bun scripts/build-market.ts` 重新生成 `market/` 下的包和索引。
- 单元测试放在 `test` 对应位置（`lib/**/*.test.ts`），不调用真实模型或外部网络；新机制补对应测试。

## 常用命令

```bash
bun scripts/build-market.ts     # 重新生成市场包（market/）与索引
bun scripts/market-server.ts    # 本地提供 market/ 下载（127.0.0.1:8123）
nsh run --target macos --port 8791  # 开发运行（日志 /tmp/nsh-run.log）
nsh build                       # 构建并做类型检查
nsh check                       # 完整检查（会编译 Rust，尽量少跑）
nsh test                        # 单元测试（假 runtime，确定性）
```
